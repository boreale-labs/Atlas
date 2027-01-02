// The sky, one of the scenes the explorer can open on (stage.js loads the one asked, after the list): a
// star a game, further right the newer, higher the better known, an aurora over the years many came out, and the shore
// as the line of time. It draws only when something moves.
//
// What every scene is: `openScene(stage, host)` gives { show(choice, years), years(range), point(i), zoom(by), play(on), redraw(), close() }.
//   show    the games lit: `choice` is choose()'s (skydata.js); `years` [from, to] or null for all of them. The place
//           (skyplaces.js) may ask for more: `near` opens on its games' years, or on `span`; `tall` uses the height for
//           games hardly known yet; `trails` (Map: star, %) a trail under those that rise; `path` stars joined in order;
//           `bright` stars that glint
//   years   goes to these years; point: marks a game's place (-1: none); zoom: fewer years (under 1) or more
//   play    false while the scene is not on screen; redraw: more names are there;
//           close: another scene takes the stage, nothing of this one listens or draws any more
// and it tells `host`: free() the part of the stage nothing lies on, moved(range) when the visitor travels,
// peek(i, x, y, touch) a game under the pointer (-1: none), open(i),
// platform(p) this platform's games, pick(kind, button) the list of a filter, card(i) a game to stand in the scene; quiet()
// is true while the scene is a band over another screen: no names nor years on it.
import { $, el } from "./core.js";
import { svgEl } from "./land.js";
import { NO_DAY, sky } from "./skydata.js";
import { auroraDrawing, starDrawing } from "./skygl.js";
import { marksDrawing } from "./skymarks.js";
import { DAWN, FIRST, LAST, REST, STILL, WHOLE, between, clockOf, glide, tripOver, writerOf } from "./skytrip.js";

const BINS = 512, SETTLE = 4000;     // the aurora's last seconds, slower and slower, before it stands still (REST)
const RISE = 2200;                   // ms for the sky to come up, the oldest games first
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
  const S = sky.stars, n = sky.n, phone = () => (W || stage.clientWidth) < 900 || (H || stage.clientHeight) < 400;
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
  let stars = null, aurora = null, W = 0, H = 0, dpr = 1, slow = false, playing = false, driftAsked = 0;
  let box = null, choice = null, known = [], was = null, pointed = -1, many = new Float32Array(BINS), few = 0, mixed = 1, rising = false, drawnAs = "", raised = 1, grown = 1;
  const pen = over.getContext("2d"), marks = marksDrawing(under), ended = new AbortController(), { signal } = ended;

  /* ---- One clock: a frame is asked only while something moves. */
  const paces = [];
  let last = 0;
  const clock = clockOf({
    woken: () => stir(),
    paint(now) {
      if (!box) return false;
      drawStars(); drawMarks(now);
      const fading = drawNames();
      standLand();
      if (moves.size) drawAurora(now);
      return fading;
    },
    // A device that cannot keep up draws fewer pixels, and its aurora stays still. Not judged on the first seconds,
    // when the page is still loading: play() gives it another chance.
    paced(now, busy) {
      if (rising) paces.length = 0;
      else if (!slow && last && now - last < 400 && paces.push(now - last) === 24) { slow = paces.sort((a, b) => a - b)[12] > 40; if (slow) resize(true); paces.length = 0; }
      last = busy ? now : 0;
    },
  }), { moves, move, wake } = clock;
  const trip = tripOver(stage, host, clock, { box: () => box, home: () => (choice && choice.near ? around(choice) : WHOLE), near: () => !!(choice && choice.near),
    nearest, point, pointed: () => pointed, spot: (i) => [X(S.at[i]), Y(height[i])] }, signal), { X } = trip, writer = writerOf(pen, phone), { wide } = writer;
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
  const Y = (v) => box.base - Math.pow(Math.max(0, v) / 100, 0.85) * (box.base - box.top) * raised;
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
    drawnAs = "";                       // a canvas given a size is blank
    veil.width = Math.ceil(W / 3); veil.height = Math.ceil(H / 3);
    wake();
    drawAurora(0);
  }
  function standLand() {
    const w = Math.max(W * 1.15, 760), h = w * STRIP.ratio, k = phone() ? 0.34 : 0.62;
    // The mountains, far away, follow the journey a little: the strip slides, which paints nothing again.
    land.style.height = `${h}px`;
    const view = trip.view();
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
    const small = phone(), view = trip.view();
    const as = { from: view[0], to: view[1], w: W, h: H, box: { ...box, top: box.base - (box.base - box.top) * raised }, dpr, mixed, seen: 1e6, few, dawn: dawn(), size: small ? 0.62 : 1, dense: small ? 0.5 : 1,
      zoom: host.quiet() && small ? 0.35 + 0.65 * few : between(Math.pow((WHOLE[1] - WHOLE[0]) / (view[1] - view[0]), 0.3), 1, 3) };
    // A canvas keeps what it shows: the stars are drawn again only when they would differ, not for a name that fades in.
    const key = [as.from, as.to, W, H, dpr, mixed, few, as.dawn, as.zoom, as.size, as.box.left, as.box.right, as.box.base, as.box.top, points.width].join();
    if (key === drawnAs) return;
    drawnAs = key;
    stars.draw(as);
  }
  function drawMarks(now) {
    if (!choice) return;
    if (marks.alive(choice) && !under.width) { under.width = Math.round(W * fine()); under.height = Math.round(H * fine()); }
    if (now) blow(now);
    marks.draw(choice, { w: W, h: H, dpr: fine(), box, small: phone(), dawn: DAWN.matches, time: STILL.matches ? null : air, grown: rising ? 0 : grown,
      at: (i) => [X(S.at[i]), Y(height[i])], renown: S.renown });
  }
  function drawAurora(now) {
    if (now) blow(now);
    const view = trip.view();
    if (aurora && box) aurora({ from: view[0], to: view[1], w: W, box, shore: box.shore, ceiling: phone() ? 20 : 90, first: FIRST, last: LAST, many, seen: 1e6, time: STILL.matches ? 40 : air, dawn: dawn() });
  }
  function light() {
    stars = starDrawing(points, S.at, height);
    drawnAs = "";
    aurora = auroraDrawing(veil, BINS);
    if (stars && choice) stars.light(choice.match, choice.match);
  }
  // A phone takes the drawing back from a page left in the background, then gives it again.
  for (const c of [points, veil]) {
    c.addEventListener("webglcontextlost", (e) => { e.preventDefault(); if (c === points) stars = null; else aurora = null; }, { signal });
    c.addEventListener("webglcontextrestored", () => { light(); wake(); drawAurora(0); }, { signal });
  }

  /* ---- The best known games' names. */
  const tags = new Map(), cut = (s, most) => (s.length > most ? `${s.slice(0, most - 1).trimEnd()}…` : s);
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
    if (host.quiet()) return false;
    writer.years({ view: trip.view(), box, X, ink, warm: day ? "122,62,0" : "255,201,131", light: day });
    if (rising || !choice) return false;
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

  // Where the games lit are: the whole sky when nothing is asked, else their years.
  function around({ order, span }) {
    if (span) return span;
    if (order.length > n * 0.9) return WHOLE;
    const days = Int16Array.from(order, (i) => S.day[i]).filter((d) => d !== NO_DAY).sort();
    if (!days.length) return WHOLE;
    const a = days[Math.floor(days.length * 0.004)], b = days[Math.ceil(days.length * 0.996) - 1], pad = Math.max(250, (b - a) * 0.07);
    return [a - pad, b + pad];
  }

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
    drawnAs = "";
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
    move("mixed", was ? 650 : 0, (p) => { mixed = p; raised = raised0 + (raised1 - raised0) * p; few = few0 + (few1 - few0) * p; for (let k = 0; k < BINS; k++) many[k] = from[k] + (to[k] - from[k]) * p; });
    grown = 0;
    move("grown", !was && !next.path ? 0 : next.path ? 1600 : 1000, (p) => { grown = p; }, glide);
    // The first time, the stars come up in the order the games came out.
    if (!was) {
      trip.start(range || around(next));
      if (!STILL.matches) rise();
    } else trip.fly(range || around(next), 900, false);
    if (STILL.matches) requestAnimationFrame(() => drawAurora(0));
  }
  // The stars and the aurora are drawn once and uncovered from the left, the oldest games first: a phone moves a
  // picture it has, instead of drawing every star at each frame.
  function rise() {
    rising = true;
    const uncover = [veil, points].map((c) => c.animate([{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)" }], { duration: RISE, easing: "cubic-bezier(.65,0,.35,1)", fill: "backwards" }));
    uncover[1].finished.then(() => { rising = false; wake(); drift(); }, () => {});
  }
  function play(on) {
    playing = on;
    if (on) { if (slow) { slow = false; paces.length = 0; resize(true); } else resize(); airAt = performance.now(); clock.run(true); drift(); } else { clock.run(false); clearTimeout(driftAsked); last = 0; }
  }
  light();
  const watch = new ResizeObserver(() => { if (playing) resize(); });
  watch.observe(stage);
  for (const type of ["pointerdown", "pointermove", "wheel", "scroll", "keydown"]) window.addEventListener(type, stir, { passive: true, signal });
  for (const m of [STILL, DAWN]) m.addEventListener("change", () => { wake(); drawAurora(0); drift(); }, { signal });
  resize();
  const names = Promise.all(["500 14px Figtree", "600 14px Figtree"].map((f) => document.fonts.load(f))).then(() => { writer.forget(); wake(); });
  names.catch(() => {});
  return {
    show, point, play, zoom: trip.zoom, years: trip.years, redraw: wake,
    close() {
      play(false);
      ended.abort();
      watch.disconnect();
      // A browser keeps a few drawings of this kind at once: these are given back now, not when it finds the time.
      for (const c of [points, veil]) { const gl = c.getContext("webgl"), lose = gl && gl.getExtension("WEBGL_lose_context"); if (lose) lose.loseContext(); }
    },
  };
}
