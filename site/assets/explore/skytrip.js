// What the scenes over the years share (sky.js, peaks.js): the clock that asks for a frame only while something moves,
// the journey (the finger, the wheel, the keys, and where they take the years on screen), and the line of the years.
import { LANG, t } from "./core.js";
import { DAY_MS, dayOfYear, sky, yearOfDay } from "./skydata.js";

export const STILL = window.matchMedia("(prefers-reduced-motion: reduce)"), DAWN = window.matchMedia("(prefers-color-scheme: light)");
export const FIRST = dayOfYear(1970), LAST = dayOfYear(yearOfDay(sky.today) + 3), WHOLE = [dayOfYear(1975), sky.today + 560];
export const REST = 20000;     // how long the air moves once nobody touches the page
export const between = (v, low, high) => Math.min(high, Math.max(low, v));
export const settle = (p) => 1 - (1 - p) ** 3, glide = (p) => (p < 0.5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2);

// `paint(now)` draws the scene, true when it wants the next frame too; `woken()` when something asks for a frame;
// `paced(now, busy)` after each. The moves are by name: a new one takes the place of the old.
export function clockOf({ paint, woken, paced }) {
  const moves = new Map();
  let dirty = true, asked = 0, on = false;
  function wake() { dirty = true; if (woken) woken(); if (!asked && on) asked = requestAnimationFrame(frame); }
  function frame(now) {
    asked = 0;
    for (const [key, m] of [...moves]) {
      const p = m.ms ? between((now - m.from) / m.ms, 0, 1) : 1;
      m.step(m.how(p));
      dirty = true;
      if (p >= 1 && moves.get(key) === m) { moves.delete(key); if (m.done) m.done(); }
    }
    if (dirty) { dirty = false; if (paint(now)) dirty = true; }
    const busy = moves.size > 0 || dirty;
    if (paced) paced(now, busy);
    if (busy && on && !asked) asked = requestAnimationFrame(frame);
  }
  return {
    moves, wake,
    move(key, ms, step, how = settle, done) { moves.set(key, { from: performance.now(), ms: STILL.matches ? 0 : ms, step, how, done }); wake(); },
    run(yes) { on = yes; if (yes) wake(); else { cancelAnimationFrame(asked); asked = 0; } },
  };
}

// The journey over `stage`. `scene` says where its things are: box() { left, right, shore }, home() the years "all" are,
// near() true when that is a part of them, nearest(x, y, reach) the game there (-1: none), spot(i) its place,
// point(i) marks it, and, if it has more to press than games, over(x, y) and press(x, y): true when something is there.
export function tripOver(stage, host, clock, scene, signal) {
  const { moves, move, wake } = clock, listen = (type, f, more) => stage.addEventListener(type, f, { signal, ...more });
  let view = [...WHOLE], telling = 0;
  const X = (d) => { const b = scene.box(); return b.left + ((d - view[0]) / (view[1] - view[0])) * (b.right - b.left); };
  const dayAt = (x) => { const b = scene.box(); return view[0] + ((x - b.left) / (b.right - b.left)) * (view[1] - view[0]); };
  const daysAPixel = () => { const b = scene.box(); return (view[1] - view[0]) / (b.right - b.left); };
  const isWhole = () => view[1] - view[0] > (WHOLE[1] - WHOLE[0]) * 0.985;
  const tell = () => { clearTimeout(telling); telling = setTimeout(() => { if (!signal.aborted) host.moved(isWhole() ? null : [...view]); }, 160); };
  function bound([a, b]) {
    const whole = WHOLE[1] - WHOLE[0], size = between(b - a, 60, whole), start = between((a + b) / 2 - size / 2, WHOLE[0], WHOLE[1] - size);
    return [start, start + size];
  }
  function fly(to, ms = 900, told = true) {
    const [a, b] = bound(to), [a0, b0] = view, w0 = b0 - a0, w1 = b - a, m0 = (a0 + b0) / 2, m1 = (a + b) / 2;
    move("view", ms, (p) => {
      const w = Math.exp(Math.log(w0) + (Math.log(w1) - Math.log(w0)) * p), k = Math.abs(w1 - w0) < 1 ? p : (w - w0) / (w1 - w0), m = m0 + (m1 - m0) * k;
      view = [m - w / 2, m + w / 2];
    }, glide, told ? tell : null);
  }
  const jump = (to) => { moves.delete("view"); view = bound(to); wake(); tell(); };
  function zoom(by, x = (scene.box().left + scene.box().right) / 2, ms = 350) {
    const d = dayAt(x), to = [d - (d - view[0]) * by, d + (view[1] - d) * by];
    if (ms) fly(to, ms); else jump(to);
  }

  /* ---- The finger, the mouse, the keys. */
  const fingers = new Map();
  let gone = 0, speed = 0, pinch = 0, edge = 0, atTime = 0, looking = 0;
  const place = (e) => { const r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const ours = (e) => !e.target.closest("a, button, input, .ks-panel");
  function look(i, touch) { scene.point(i); const [x, y] = i < 0 ? [0, 0] : scene.spot(i); host.peek(i, x, y, touch); }
  listen("pointerdown", (e) => {
    if (!ours(e) || e.button) return;
    fingers.set(e.pointerId, e);
    moves.delete("throw");
    if (fingers.size === 1) { gone = 0; edge = stage.getBoundingClientRect().left; }
    speed = 0; pinch = 0; atTime = e.timeStamp;
  });
  listen("pointermove", (e) => {
    const old = fingers.get(e.pointerId);
    if (!old) {
      if (e.pointerType !== "mouse" || looking) return;
      looking = requestAnimationFrame(() => {
        looking = 0;
        if (signal.aborted || (e.target.closest && e.target.closest(".ks-peek"))) return;
        const mine = ours(e), i = mine ? scene.nearest(...place(e), 16) : -1, more = !!scene.over && scene.over(...(mine && i < 0 ? place(e) : [-1, -1]));
        stage.classList.toggle("hit", i >= 0 || more);
        if (i !== scene.pointed() && (i >= 0 || mine)) look(i, false);
      });
      return;
    }
    fingers.set(e.pointerId, e);
    const all = [...fingers.values()];
    if (all.length === 2) {
      const wideNow = Math.max(24, Math.abs(all[0].clientX - all[1].clientX));
      if (pinch) zoom(pinch / wideNow, (all[0].clientX + all[1].clientX) / 2 - edge, 0);
      pinch = wideNow; gone = 99;
      return;
    }
    const dx = e.clientX - old.clientX;
    gone += Math.abs(dx) + Math.abs(e.clientY - old.clientY) * 0.5;
    if (gone < 6) return;
    if (!stage.hasPointerCapture(e.pointerId)) stage.setPointerCapture(e.pointerId);
    stage.classList.add("drag");
    const days = daysAPixel();
    jump([view[0] - dx * days, view[1] - dx * days]);
    speed = speed * 0.6 + (dx / Math.max(1, e.timeStamp - atTime)) * 0.4;
    atTime = e.timeStamp;
  });
  function lift(e) {
    if (!fingers.delete(e.pointerId)) return;
    pinch = 0;
    if (fingers.size) return;
    stage.classList.remove("drag");
    if (e.type !== "pointerup") return;
    if (gone < 6) {
      const [x, y] = place(e), touch = e.pointerType !== "mouse", i = scene.nearest(x, y, touch ? 26 : 16), { left, right, shore } = scene.box();
      if (y > shore - 4) { zoom(0.4, between(x, left, right), 700); return; }
      if (i < 0 && scene.press && scene.press(x, y)) return;
      if (i >= 0 && !touch) host.open(i); else look(i, touch);
    } else if (Math.abs(speed) > 0.15 && e.timeStamp - atTime < 60) {
      const v = speed;
      let done = 0;
      move("throw", STILL.matches ? 1 : 900, (p) => { const go = v * 260 * (p - done) * daysAPixel(); done = p; view = bound([view[0] - go, view[1] - go]); }, settle, tell);
    }
  }
  listen("pointerup", lift);
  listen("pointercancel", lift);
  listen("pointerleave", (e) => { if (e.pointerType === "mouse" && !fingers.size) { stage.classList.remove("hit"); if (scene.over) scene.over(-1, -1); look(-1, false); } });
  // The wheel scrolls the page as anywhere; sideways it travels, and with Ctrl (a pinch on a touchpad) it zooms.
  listen("wheel", (e) => {
    if (!ours(e)) return;
    const side = Math.abs(e.deltaX) > Math.abs(e.deltaY);
    if (!side && !e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const days = daysAPixel() * e.deltaX;
    if (e.ctrlKey || e.metaKey) zoom(Math.exp(between(e.deltaY, -60, 60) * 0.008), place(e)[0], 0); else jump([view[0] + days, view[1] + days]);
  }, { passive: false });
  listen("keydown", (e) => {
    if (e.target !== stage || e.ctrlKey || e.metaKey || e.altKey) return;
    const far = (view[1] - view[0]) * 0.2;
    const to = { ArrowLeft: () => fly([view[0] - far, view[1] - far], 300), ArrowRight: () => fly([view[0] + far, view[1] + far], 300),
      "+": () => zoom(0.6), "=": () => zoom(0.6), "-": () => zoom(1.7), 0: () => fly(scene.home()), Home: () => fly(scene.home()) }[e.key];
    if (to) { e.preventDefault(); to(); }
  });
  signal.addEventListener("abort", () => { clearTimeout(telling); stage.classList.remove("hit", "drag"); });
  return {
    X, dayAt, fly, zoom, view: () => view, start(to) { view = bound(to); },
    years: (range) => (range ? fly(range) : fly(scene.home(), 900, !scene.near())),
  };
}

/* ---- The line of the years, and what is written in a scene. */
export function writerOf(pen, phone) {
  const widths = new Map(), labels = new Map();
  const monthly = new Intl.DateTimeFormat(LANG, { month: "short", year: "2-digit", timeZone: "UTC" }), yearly = new Intl.DateTimeFormat(LANG, { year: "numeric", timeZone: "UTC" });
  // A mark's words, written once: a formatter a frame cost more than all the stars.
  const label = (d, months) => { const k = months ? d : `y${d}`; if (!labels.has(k)) labels.set(k, (months ? monthly : yearly).format(d * DAY_MS)); return labels.get(k); };
  const wide = (s, font) => { const k = font + s; if (!widths.has(k)) { pen.font = font; widths.set(k, pen.measureText(s).width); } return widths.get(k); };
  function years({ view, box, X, ink, warm, light }) {
    pen.lineJoin = "round"; pen.lineWidth = 5; pen.strokeStyle = "rgba(243,247,252,.6)";
    const span = (view[1] - view[0]) / 365.25, step = [1 / 12, 0.25, 0.5, 1, 2, 5, 10, 20].find((s) => span / s <= (box.right - box.left) / (phone() ? 66 : 90)) || 20;
    pen.textBaseline = "alphabetic";
    pen.fillStyle = `rgba(${ink},.3)`;
    pen.fillRect(box.left, box.shore - 1, box.right - box.left, 1.5);
    const y0 = Math.floor(yearOfDay(view[0]) / Math.max(1, step)) * Math.max(1, step), now = X(sky.today), font = "500 14px Figtree, sans-serif", word = t("x_sky_today");
    const half = wide(word, "600 14px Figtree, sans-serif") / 2, nowAt = between(now, box.left + half, box.right + 8 - half), nowShown = now > box.left && now < box.right + 4;
    pen.font = font;
    pen.textAlign = "center";
    for (let k = 0; k < 400; k++) {
      const d = dayOfYear(y0, Math.round(k * step * 12)), x = X(d);
      if (d > view[1]) break;
      if (x < box.left + 4 || x > box.right - 4) continue;
      pen.fillStyle = `rgba(${ink},.5)`;
      pen.fillRect(x - 0.5, box.shore - 5, 1, 9);
      const text = label(d, step < 1), room = wide(text, font) / 2;
      if ((nowShown && Math.abs(x - nowAt) < room + half + 10) || x < box.left + room || x > box.right - room) continue;
      pen.fillStyle = `rgba(${ink},.9)`;
      if (light) pen.strokeText(text, x, box.shore + 22);
      pen.fillText(text, x, box.shore + 22);
    }
    if (!nowShown) return;
    pen.fillStyle = `rgb(${warm})`;
    pen.fillRect(now - 1, box.shore - 1, 2, 9);
    pen.font = "600 14px Figtree, sans-serif";
    if (light) pen.strokeText(word, nowAt, box.shore + 22);
    pen.fillText(word, nowAt, box.shore + 22);
  }
  return { wide, years, forget: () => widths.clear() };
}
