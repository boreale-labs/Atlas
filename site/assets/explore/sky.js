// The sky, one of the scenes the explorer's first page can open on (skyhome.js loads the one asked, after its list): a
// star a game, further right the newer, higher the better known, an aurora over the years many came out, and the shore
// as the line of time. It draws only when something moves.
//
// What every scene is: `openScene(stage, host)` gives { show(choice, years), years(range), point(i), zoom(by), play(on), redraw() }.
//   show    the games lit: `choice` is choose()'s (skydata.js); `years` [from, to] or null for all of them. The place
//           (skyplaces.js) may ask for more: `near` opens on its games' years, or on `span`; `tall` uses the height for
//           games hardly known yet; `trails` (Map: star, %) a trail under those that rise; `path` stars joined in order;
//           `bright` stars that glint
//   years   goes to these years; point: marks a game's place (-1: none); zoom: fewer years (under 1) or more
//   play    false while the scene is not on screen; redraw: more names are there
// and it tells `host`: free() the part of the stage nothing lies on, moved(range) when the visitor travels,
// peek(i, x, y, touch) a game under the pointer (-1: none), open(i).
import { $, LANG, el, t } from "./core.js";
import { svgEl } from "./land.js";
import { DAY_MS, NO_DAY, dayOfYear, sky, yearOfDay } from "./skydata.js";
import { auroraDrawing, starDrawing } from "./skygl.js";
import { marksDrawing } from "./skymarks.js";

const STILL = window.matchMedia("(prefers-reduced-motion: reduce)"), DAWN = window.matchMedia("(prefers-color-scheme: light)");
const FIRST = dayOfYear(1970), LAST = dayOfYear(yearOfDay(sky.today) + 3), WHOLE = [dayOfYear(1975), sky.today + 560], BINS = 512;
const REST = 20000, SETTLE = 4000;     // how long the aurora drifts once nobody touches the page, the last seconds slower and slower
const between = (v, low, high) => Math.min(high, Math.max(low, v));
const settle = (p) => 1 - (1 - p) ** 3, glide = (p) => (p < 0.5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2);
const STRIP = { ratio: 350 / 1920, shore: 300 / 466 };        // tools/draw_shore.py's picture

// The observatory of the site's home page (tools/site_home.py), its telescope apart: it turns to the star pointed at.
function observatory() {
  const p = (cls, d) => svgEl("path", { class: cls, d });
  const scope = svgEl("g", { class: "ks-scope" }, p("s-window", "M588 422 583 366a62 62 0 0 1 34 5L600 422Z"), p("s-build", "M584 420V330h17v90Z"));
  return [svgEl("svg", { class: "ks-obs", viewBox: "430 330 240 160", "aria-hidden": "true" },
    svgEl("circle", { class: "ks-lamp", cx: 588, cy: 418, r: 70 }),
    p("s-build", "M438 488V450l6-6h104v44Z"), p("s-window", "M456 456h13v15h-13zm24 0h13v15h-13zm24 0h13v15h-13z"),
    p("s-build", "M530 488v-60h116v60Z"), p("s-build-2", "M524 428a64 64 0 0 1 128 0Z"), scope,
    p("s-build", "M520 425h136v8H520Z"), p("s-window", "M610 488v-24a8 8 0 0 1 16 0v24Z")), scope];
}

export function openScene(stage, host) {
  const S = sky.stars, n = sky.n, phone = () => (W || stage.clientWidth) < 900;
  const canvas = (cls) => el("canvas", { class: cls, "aria-hidden": "true" });
  const veil = canvas("ks-aurora"), points = canvas("ks-stars"), under = canvas("ks-marks"), over = canvas("ks-over"), land = el("div", { class: "ks-land", "aria-hidden": "true" });
  const sun = el("div", { class: "ks-dawn", "aria-hidden": "true" }), [tower, scope] = observatory();
  $("ks-scene").replaceChildren(veil, sun, under, points, land, tower, over);
  // A game known by a few alone stands somewhere in the low sky, not on one of a few lines (renown is a whole number).
  const chance = (i, k) => { const c = Math.sin(i * k) * 43758.5453; return c - Math.floor(c); }, height = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const v = S.renown[i], u = chance(i, 12.9898);
    // A game to come that nobody reads yet has all the low sky, or a thousand of them would be a line behind the mountains.
    if (S.day[i] >= sky.today && v < 4) height[i] = 0.3 + v + 9 * u * u;
    else height[i] = S.day[i] === NO_DAY ? -999 : Math.max(0.2, v + (v < 28 ? (u + chance(i, 78.233) - 1) * Math.min(6.5, v + 1.5) * (1 - Math.max(0, v - 9) / 21) : u - 0.5));
  }
  let stars = null, aurora = null, W = 0, H = 0, dpr = 1, slow = false, playing = false, dirty = true, frameAsked = 0, driftAsked = 0;
  let box = null, view = [...WHOLE], choice = null, known = [], was = null, pointed = -1, many = new Float32Array(BINS), few = 0, mixed = 1, seen = 1e6, raised = 1, grown = 1;
  const pen = over.getContext("2d"), marks = marksDrawing(under);

  /* ---- One clock: a frame is asked only while something moves. */
  const moves = new Map(), paces = [];
  let last = 0;
  function move(key, ms, step, how = settle, done) {
    moves.set(key, { from: performance.now(), ms: STILL.matches ? 0 : ms, step, how, done });
    wake();
  }
  function wake() { dirty = true; stir(); if (!frameAsked && playing) frameAsked = requestAnimationFrame(frame); }
  function frame(now) {
    frameAsked = 0;
    for (const [key, m] of [...moves]) {
      const p = m.ms ? between((now - m.from) / m.ms, 0, 1) : 1;
      m.step(m.how(p));
      dirty = true;
      if (p >= 1 && moves.get(key) === m) { moves.delete(key); if (m.done) m.done(); }
    }
    if (dirty && box) { dirty = false; drawStars(); drawMarks(now); const fading = drawNames(); standLand(); if (moves.size) drawAurora(now); if (fading) dirty = true; }
    // A device that cannot keep up draws fewer pixels, and its aurora stays still. Not judged on the first seconds,
    // when the page is still loading: play() gives it another chance.
    if (seen < 1e6) paces.length = 0;
    else if (!slow && last && now - last < 400 && paces.push(now - last) === 24) { slow = paces.sort((a, b) => a - b)[12] > 40; if (slow) resize(true); paces.length = 0; }
    last = moves.size || dirty ? now : 0;
    if (moves.size || dirty) frameAsked = requestAnimationFrame(frame);
  }
  // The curtains drift some fifteen times a second, which is enough for what is that slow; never while the page is hidden,
  // the scene off the screen or paused, nor when the visitor asks for less motion. Left alone for REST, they slow down and
  // stand still, and nothing is drawn any more: a finger, a scroll or a key sets them going from where they were.
  let air = 40, airAt = 0, stirred = performance.now(), asleep = true;
  const calm = (now) => between((REST - (now - stirred)) / SETTLE, 0, 1);
  function blow(now) { air += (between(now - airAt, 0, 100) / 1000) * calm(now); airAt = now; }
  function drift() {
    clearTimeout(driftAsked);
    asleep = !playing || slow || STILL.matches || host.paused() || !calm(performance.now());
    if (asleep) return;
    if (!moves.size) requestAnimationFrame((now) => { drawAurora(now); if (box && marks.alive(choice)) drawMarks(now); });
    driftAsked = setTimeout(drift, 66);
  }
  function stir() { stirred = performance.now(); if (asleep && playing) drift(); }

  /* ---- Where things stand. */
  const X = (d) => box.left + ((d - view[0]) / (view[1] - view[0])) * (box.right - box.left);
  const Y = (v) => box.base - Math.pow(Math.max(0, v) / 100, 0.85) * (box.base - box.top) * raised;
  const dayAt = (x) => view[0] + ((x - box.left) / (box.right - box.left)) * (view[1] - view[0]);
  const fine = () => Math.min(window.devicePixelRatio || 1, slow ? 1.5 : 2);
  function resize(again) {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    const free = host.free(), small = phone(), shore = h - (small ? 34 : 118);
    const next = { left: free.left, right: free.right, top: free.top, base: shore - (small ? 26 : 70), shore };
    if (!again && w === W && h === H && box && box.right === next.right && box.top === next.top) return;
    W = w; H = h; box = next;
    dpr = Math.min(window.devicePixelRatio || 1, slow ? 1 : 2);
    // The names stay sharp on a slow device: they cost it little.
    points.width = Math.round(W * dpr); points.height = Math.round(H * dpr);
    over.width = Math.round(W * fine()); over.height = Math.round(H * fine());
    under.width = under.height = 0;      // sized when a place has marks to draw
    veil.width = Math.ceil(W / 3); veil.height = Math.ceil(H / 3);
    wake();
    drawAurora(0);
  }
  function standLand() {
    const w = Math.max(W * 1.15, 760), h = w * STRIP.ratio, k = phone() ? 0.34 : 0.62;
    // The mountains, far away, follow the journey a little: the strip slides, which paints nothing again.
    land.style.height = `${h}px`;
    land.style.transform = `translate(${(-between(((view[0] + view[1]) / 2 - FIRST) / (LAST - FIRST), 0, 1) * 140).toFixed(1)}px,${box.shore - h * STRIP.shore}px)`;
    sun.style.transform = `translate(${between(X(sky.today), -400, W + 400)}px,${box.shore}px) scale(4)`;
    tower.style.width = `${240 * k}px`;
    tower.style.transform = `translate(${box.right - 226 * k}px,${box.shore - 157 * k}px)`;
    let turn = -38;
    if (pointed >= 0) turn = between(Math.atan2(X(S.at[pointed]) - (box.right - 68 * k), box.shore - 60 * k - Y(height[pointed])) * 180 / Math.PI, -78, 60);
    scope.style.transform = `rotate(${turn.toFixed(1)}deg)`;
  }

  /* ---- The stars and the aurora. */
  const dawn = () => (DAWN.matches ? 1 : 0);
  function drawStars() {
    if (!stars) return;
    const small = phone();
    stars.draw({ from: view[0], to: view[1], w: W, h: H, box: { ...box, top: box.base - (box.base - box.top) * raised }, dpr, mixed, seen, few, dawn: dawn(), size: small ? 0.62 : 1, dense: small ? 0.5 : 1,
      zoom: between(Math.pow((WHOLE[1] - WHOLE[0]) / (view[1] - view[0]), 0.3), 1, 3) });
  }
  function drawMarks(now) {
    if (!choice) return;
    if (marks.alive(choice) && !under.width) { under.width = Math.round(W * fine()); under.height = Math.round(H * fine()); }
    if (now) blow(now);
    marks.draw(choice, { w: W, h: H, dpr: fine(), box, small: phone(), dawn: DAWN.matches, time: STILL.matches ? null : air, grown: seen < sky.today ? 0 : grown,
      at: (i) => [X(S.at[i]), Y(height[i])], renown: S.renown });
  }
  function drawAurora(now) {
    if (now) blow(now);
    if (aurora && box) aurora({ from: view[0], to: view[1], w: W, box, shore: box.shore, ceiling: phone() ? 20 : 90, first: FIRST, last: LAST, many, seen, time: STILL.matches ? 40 : air, dawn: dawn() });
  }
  function light() {
    stars = starDrawing(points, S.at, height);
    aurora = auroraDrawing(veil, BINS);
    if (stars && choice) stars.light(choice.match, choice.match);
  }
  // A phone takes the drawing back from a page left in the background, then gives it again.
  for (const c of [points, veil]) {
    c.addEventListener("webglcontextlost", (e) => { e.preventDefault(); if (c === points) stars = null; else aurora = null; });
    c.addEventListener("webglcontextrestored", () => { light(); wake(); drawAurora(0); });
  }

  /* ---- The shore's years and the best known games' names. */
  const tags = new Map(), widths = new Map(), labels = new Map();
  const monthly = new Intl.DateTimeFormat(LANG, { month: "short", year: "2-digit", timeZone: "UTC" }), yearly = new Intl.DateTimeFormat(LANG, { year: "numeric", timeZone: "UTC" });
  // A mark's words, written once: a formatter a frame cost more than all the stars.
  const label = (d, months) => { const k = months ? d : `y${d}`; if (!labels.has(k)) labels.set(k, (months ? monthly : yearly).format(d * DAY_MS)); return labels.get(k); };
  const cut = (s, most) => (s.length > most ? `${s.slice(0, most - 1).trimEnd()}…` : s);
  const wide = (s, font) => { const k = font + s; if (!widths.has(k)) { pen.font = font; widths.set(k, pen.measureText(s).width); } return widths.get(k); };
  function drawYears(ink, warm, light) {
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
  // A name keeps its place while it fits, so that none blinks along the way; then each part of the sky gets its best
  // known games, so that it reads from one end to the other. True while a name is coming or going.
  function drawNames() {
    pen.setTransform(fine(), 0, 0, fine(), 0, 0);
    pen.clearRect(0, 0, W, H);
    const day = dawn(), ink = day ? "14,26,51" : "238,243,251", small = phone();
    if (!stars && choice) { // no WebGL: the best known as dots
      pen.fillStyle = `rgba(${ink},.8)`;
      for (const i of choice.order.slice(0, 2500)) { const x = X(S.at[i]); if (x > box.left && x < box.right) { const r = 0.6 + S.renown[i] / 45; pen.fillRect(x - r / 2, Y(height[i]) - r / 2, r, r); } }
    }
    drawYears(ink, day ? "122,62,0" : "255,201,131", day);
    if (seen < sky.today || !choice) return false;
    const font = small ? "500 13px Figtree, sans-serif" : "500 14px Figtree, sans-serif", most = small ? 5 : 20, long = small ? 20 : 26, taken = [], keep = new Set();
    if (small) taken.push([box.right - 90, box.shore - 60, W, box.shore]);
    const place = (i) => {
      if (choice.tall && S.renown[i] < 4 && i !== pointed) return;        // named in the sky once somebody waits for it
      const x = X(S.at[i]), y = Y(height[i]);
      if (sky.names[i] === undefined || S.day[i] === NO_DAY || x < box.left || x > box.right || y > box.shore - 20) return;
      const w = wide(cut(sky.names[i], long), font), left = x + 12 + w > box.right, from = left ? x - 11 - w : x + 11, r = [from - 7, y - 11, from + w + 7, y + 11];
      if (from < 4 || r[1] < (small ? box.top - 10 : 0) || taken.some((b) => r[0] < b[2] && r[2] > b[0] && r[1] < b[3] && r[3] > b[1])) return;
      taken.push(r);
      keep.add(i);
      tags.set(i, Object.assign(tags.get(i) || { a: 0 }, { left }));
    };
    if (pointed >= 0) place(pointed);
    for (const i of [...tags.keys()].sort((a, b) => a - b)) if (choice.match[i] && keep.size < most && !keep.has(i)) place(i);
    if (keep.size < most) {
      const parts = Array.from({ length: small ? 4 : 9 }, () => []);
      let room = parts.length * 8;
      for (const i of known) {
        const x = X(S.at[i]);
        if (x < box.left || x >= box.right || sky.names[i] === undefined) continue;
        const part = parts[Math.floor(((x - box.left) / (box.right - box.left)) * parts.length)];
        if (part.length < 8) { part.push(i); if (!--room) break; }
      }
      for (let k = 0; k < 8; k++) for (const i of parts.map((p) => p[k]).filter((v) => v !== undefined).sort((a, b) => a - b)) if (keep.size < most && !keep.has(i)) place(i);
    }
    let fading = false;
    pen.font = font; pen.lineWidth = 4; pen.lineJoin = "round"; pen.strokeStyle = day ? "rgba(240,238,248,.92)" : "rgba(9,22,44,.92)";
    for (const [i, tag] of tags) {
      const to = keep.has(i) ? 1 : 0;
      tag.a = STILL.matches ? to : tag.a + between(to - tag.a, -0.12, 0.08);
      if (Math.abs(tag.a - to) > 0.001) fading = true;
      if (tag.a <= 0) { tags.delete(i); continue; }
      const x = X(S.at[i]), y = Y(height[i]), text = cut(sky.names[i], long);
      pen.globalAlpha = Math.min(1, tag.a);
      pen.textAlign = tag.left ? "right" : "left";
      // Its own patch of sky, so that the stars behind it do not cut the letters.
      const w = wide(text, font), from = tag.left ? x - 11 - w : x + 11;
      pen.fillStyle = day ? "rgba(236,226,238,.62)" : "rgba(9,22,44,.6)";
      pen.beginPath();
      if (pen.roundRect) pen.roundRect(from - 5, y - 9, w + 10, 19, 8); else pen.rect(from - 5, y - 9, w + 10, 19);
      pen.fill();
      pen.strokeText(text, tag.left ? x - 11 : x + 11, y + 4.5);
      pen.fillStyle = `rgb(${ink})`;
      pen.fillText(text, tag.left ? x - 11 : x + 11, y + 4.5);
    }
    pen.globalAlpha = 1;
    if (pointed >= 0 && S.day[pointed] !== NO_DAY) {
      const x = X(S.at[pointed]), y = Y(height[pointed]);
      if (x > box.left - 2 && x < box.right + 2) { pen.strokeStyle = day ? "rgb(0,107,86)" : "rgb(63,224,189)"; pen.lineWidth = 2; pen.beginPath(); pen.arc(x, y, 9, 0, 7); pen.stroke(); }
    }
    return fading;
  }

  /* ---- Travelling. */
  // What "all the years" are for the games lit: a place's own, else the whole sky.
  const home = () => (choice && choice.near ? around(choice) : WHOLE);
  const isWhole = () => view[1] - view[0] > (WHOLE[1] - WHOLE[0]) * 0.985;
  let telling = 0;
  const tell = () => { clearTimeout(telling); telling = setTimeout(() => host.moved(isWhole() ? null : [...view]), 160); };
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
  function zoom(by, x = (box.left + box.right) / 2, ms = 350) {
    const d = dayAt(x), to = [d - (d - view[0]) * by, d + (view[1] - d) * by];
    if (ms) fly(to, ms); else jump(to);
  }
  // Where the games lit are: the whole sky when nothing is asked, else their years.
  function around({ order, span }) {
    if (span) return span;
    if (order.length > n * 0.9) return WHOLE;
    const days = Int16Array.from(order, (i) => S.day[i]).filter((d) => d !== NO_DAY).sort();
    if (!days.length) return WHOLE;
    const a = days[Math.floor(days.length * 0.004)], b = days[Math.ceil(days.length * 0.996) - 1], pad = Math.max(250, (b - a) * 0.07);
    return [a - pad, b + pad];
  }

  /* ---- The finger, the mouse, the keys. */
  const fingers = new Map();
  let gone = 0, speed = 0, pinch = 0, edge = 0, atTime = 0, looking = 0;
  function nearest(x, y, reach) {
    let best = -1, score = Infinity;
    if (!choice || y > box.shore) return -1;
    for (const i of choice.order) {
      const dx = X(S.at[i]) - x;
      if (dx > reach || dx < -reach || S.day[i] === NO_DAY) continue;
      const dy = Y(height[i]) - y;
      if (dy > reach || dy < -reach) continue;
      const far = Math.hypot(dx, dy) - S.renown[i] * 0.16;
      if (far < score) { score = far; best = i; }
    }
    return best;
  }
  const place = (e) => { const r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const ours = (e) => !e.target.closest("a, button, input, .ks-panel");
  function look(i, touch) { point(i); host.peek(i, i < 0 ? 0 : X(S.at[i]), i < 0 ? 0 : Y(height[i]), touch); }
  stage.addEventListener("pointerdown", (e) => {
    if (!ours(e) || e.button) return;
    fingers.set(e.pointerId, e);
    moves.delete("throw");
    if (fingers.size === 1) { gone = 0; edge = stage.getBoundingClientRect().left; }
    speed = 0; pinch = 0; atTime = e.timeStamp;
  });
  stage.addEventListener("pointermove", (e) => {
    const old = fingers.get(e.pointerId);
    if (!old) {
      if (e.pointerType !== "mouse" || looking) return;
      looking = requestAnimationFrame(() => {
        looking = 0;
        if (e.target.closest && e.target.closest(".ks-peek")) return;
        const i = ours(e) ? nearest(...place(e), 16) : -1;
        stage.classList.toggle("hit", i >= 0);
        if (i !== pointed && (i >= 0 || ours(e))) look(i, false);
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
    const days = (view[1] - view[0]) / (box.right - box.left);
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
      const [x, y] = place(e), touch = e.pointerType !== "mouse", i = nearest(x, y, touch ? 26 : 16);
      if (y > box.shore - 4) { zoom(0.4, between(x, box.left, box.right), 700); return; }
      if (i >= 0 && !touch) host.open(i); else look(i, touch);
    } else if (Math.abs(speed) > 0.15 && e.timeStamp - atTime < 60) {
      const v = speed;
      let done = 0;
      move("throw", STILL.matches ? 1 : 900, (p) => { const go = v * 260 * (p - done) * ((view[1] - view[0]) / (box.right - box.left)); done = p; view = bound([view[0] - go, view[1] - go]); }, settle, tell);
    }
  }
  stage.addEventListener("pointerup", lift);
  stage.addEventListener("pointercancel", lift);
  stage.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse" && !fingers.size) { stage.classList.remove("hit"); look(-1, false); } });
  // The wheel scrolls the page as anywhere; sideways it travels, and with Ctrl (a pinch on a touchpad) it zooms.
  stage.addEventListener("wheel", (e) => {
    if (!ours(e)) return;
    const side = Math.abs(e.deltaX) > Math.abs(e.deltaY);
    if (!side && !e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const days = ((view[1] - view[0]) / (box.right - box.left)) * e.deltaX;
    if (e.ctrlKey || e.metaKey) zoom(Math.exp(between(e.deltaY, -60, 60) * 0.008), place(e)[0], 0); else jump([view[0] + days, view[1] + days]);
  }, { passive: false });
  stage.addEventListener("keydown", (e) => {
    if (e.target !== stage || e.ctrlKey || e.metaKey || e.altKey) return;
    const far = (view[1] - view[0]) * 0.2;
    const to = { ArrowLeft: () => fly([view[0] - far, view[1] - far], 300), ArrowRight: () => fly([view[0] + far, view[1] + far], 300),
      "+": () => zoom(0.6), "=": () => zoom(0.6), "-": () => zoom(1.7), 0: () => fly(home()), Home: () => fly(home()) }[e.key];
    if (to) { e.preventDefault(); to(); }
  });

  /* ---- What the first page asks. */
  function point(i) { if (i !== pointed) { pointed = i; wake(); } }
  function show(next, range) {
    was = choice; choice = next;
    under.classList.toggle("ks-front", !!(next.path || next.bright));   // these few are seen whole, over the mountains where they are high
    // The names go to the best known; in a place its games stand in another order than their renown's.
    known = (next.near ? [...next.order].sort((a, b) => a - b) : next.order).slice(0, 3000);
    const raised0 = raised, most = next.tall ? Math.max(1, ...known.slice(0, 1).map((i) => S.renown[i])) : 100;
    const raised1 = next.tall ? between(0.92 / Math.pow(most / 100, 0.85), 1, 3) : 1;
    if (stars) stars.light(was && was.match, next.match);
    const raw = new Float32Array(BINS), from = many.slice(), to = new Float32Array(BINS), few0 = few, few1 = between(1 - (next.order.length - 400) / 9000, 0, 1);
    for (const i of next.order) if (S.day[i] !== NO_DAY) raw[between(Math.floor(((S.at[i] - FIRST) / (LAST - FIRST)) * BINS), 0, BINS - 1)]++;
    let top = 0;
    for (let k = 0; k < BINS; k++) {
      let sum = 0, all = 0;
      for (let j = -24; j <= 24; j++) if (raw[k + j] !== undefined) { const g = Math.exp((-j * j) / 180); sum += raw[k + j] * g; all += g; }
      to[k] = sum / all;
      top = Math.max(top, to[k]);
    }
    for (let k = 0; k < BINS; k++) to[k] = top ? Math.sqrt(to[k] / top) * Math.min(1, (BINS - 1 - k) / 12) : 0;
    mixed = 0;
    move("mixed", 650, (p) => { mixed = p; raised = raised0 + (raised1 - raised0) * p; few = few0 + (few1 - few0) * p; for (let k = 0; k < BINS; k++) many[k] = from[k] + (to[k] - from[k]) * p; });
    grown = 0;
    move("grown", next.path ? 1600 : 1000, (p) => { grown = p; }, glide);
    // The first time, the stars come up in the order the games came out.
    if (!was) {
      view = bound(range || around(next));
      if (!STILL.matches) { seen = FIRST; move("rise", 2200, (p) => { seen = FIRST + (LAST + 600 - FIRST) * p; }, glide, () => { seen = 1e6; drift(); }); }
    } else fly(range || around(next), 900, false);
    if (STILL.matches) requestAnimationFrame(() => drawAurora(0));
  }
  function play(on) {
    playing = on;
    if (on) { if (slow) { slow = false; paces.length = 0; resize(true); } else resize(); airAt = performance.now(); wake(); drift(); } else { cancelAnimationFrame(frameAsked); frameAsked = 0; clearTimeout(driftAsked); last = 0; }
  }
  light();
  new ResizeObserver(() => { if (playing) resize(); }).observe(stage);
  for (const type of ["pointerdown", "pointermove", "wheel", "scroll", "keydown"]) window.addEventListener(type, stir, { passive: true });
  for (const m of [STILL, DAWN]) m.addEventListener("change", () => { wake(); drawAurora(0); drift(); });
  resize();
  const names = Promise.all(["500 14px Figtree", "600 14px Figtree"].map((f) => document.fonts.load(f))).then(() => { widths.clear(); wake(); });
  names.catch(() => {});
  return { show, point, play, zoom, years: (range) => (range ? fly(range) : fly(home(), 900, !(choice && choice.near))), redraw: wake };
}
