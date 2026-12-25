// The mountains, another scene of the explorer's first page (what a scene is: sky.js): a platform a mountain, as high at
// each year as many of its games came out then, the genre asked kept. A press on one asks for its games. The games of a
// search, of a place or of the platform asked are lights on it, the better known the higher up its slope.
//
// Heights go by a root of the games (LOW), or Steam alone would be seen; the highest on screen takes the whole height,
// so that nearer the old machines grow. A game counts at its first release, wherever that was: the few that are older
// than the machine make no foothill (FOOT). Flat, one canvas, and drawn only when something moves.
import { $, el, num } from "./core.js";
import { membersOf, shortName } from "./platforms.js";
import { NO_DAY, choose, sky } from "./skydata.js";
import { DAWN, FIRST, LAST, REST, STILL, WHOLE, between, clockOf, glide, settle, tripOver, writerOf } from "./skytrip.js";

const YEAR = 365.25, BIN = YEAR / 4, BINS = Math.ceil((LAST - FIRST) / BIN) + 1, FOOT = 0.02, LOW = 0.45, ROUGH = 1.2;
// `page`: the page's colour (--bg of landscape.css), which the lake ends in.
const NIGHT_LOOK = { far: [78, 146, 166], near: [13, 32, 60], mist: [31, 82, 108], foot: [9, 24, 47], lit: "150,226,226", pick: [63, 224, 189], pickFoot: [17, 104, 96], ink: "238,243,251", warm: "255,201,131",
  halo: "rgba(9,22,44,.85)", light: "255,214,150", page: "#0b1424", veil: 0.2 };
const DAWN_LOOK = { far: [176, 176, 219], near: [76, 92, 150], mist: [240, 211, 219], foot: [150, 152, 199], lit: "255,240,226", pick: [0, 128, 104], pickFoot: [104, 178, 164], ink: "14,26,51", warm: "122,62,0",
  halo: "rgba(246,240,248,.92)", light: "255,250,236", page: "#f3f7fc", veil: 0.2 };
const mix = (a, b, p) => a.map((v, i) => Math.round(v + (b[i] - v) * p)), rgb = (c) => `rgb(${c})`;

// Numbers between -1 and 1, always the same for the same two: from a table, for the ridges ask thousands a frame.
const TABLE = Float32Array.from({ length: 4096 }, (_, k) => { const v = Math.sin(k * 127.1 + 11.7) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; });
const dot = (k, seed) => TABLE[(k * 1597 + seed * 757) & 4095];
// A broken line through them, a point every unit.
function crags(x, seed) { const k = Math.floor(x), a = dot(k, seed); return a + (dot(k + 1, seed) - a) * (x - k); }

// How many of these games each platform has a quarter, softened over a year: [{ p, seed, n, high, bins }], the highest first.
function reliefs({ order }) {
  const S = sky.stars, all = S.platforms.map((p, seed) => ({ p, seed, n: 0, high: 0, bins: new Float32Array(BINS) }));
  const raw = all.map(() => new Float32Array(BINS));
  for (const i of order) {
    const at = S.day[i] === NO_DAY ? -1 : between(Math.floor((S.at[i] - FIRST) / BIN), 0, BINS - 1);
    for (const k of S.sets.platforms[S.platformsOf[i]]) { all[k].n++; if (at >= 0) raw[k][at]++; }
  }
  const soft = Array.from({ length: 13 }, (_, j) => Math.exp(-((j - 6) ** 2) / 8)), sum = soft.reduce((a, v) => a + v, 0);
  all.forEach((m, k) => {
    for (let b = 0; b < BINS; b++) { let v = 0; for (let j = 0; j < 13; j++) v += (raw[k][b + j - 6] || 0) * soft[j]; m.bins[b] = v / sum; }
    m.high = Math.max(...m.bins);
    for (let b = 0; b < BINS; b++) m.bins[b] = Math.max(0, m.bins[b] - m.high * FOOT);
  });
  return all;
}

export function openScene(stage, host) {
  const S = sky.stars, ended = new AbortController(), { signal } = ended, phone = () => (W || stage.clientWidth) < 900 || (H || stage.clientHeight) < 400;
  const canvas = el("canvas", { class: "ks-over", "aria-hidden": "true" }), sun = el("div", { class: "ks-dawn", "aria-hidden": "true" });
  const mists = [1, 2].map((k) => el("div", { class: `ks-mist m${k}`, "aria-hidden": "true" }));
  $("ks-scene").replaceChildren(sun, canvas, ...mists);
  const pen = canvas.getContext("2d"), writer = writerOf(pen, phone), { wide } = writer;
  let W = 0, H = 0, box = null, choice = null, pointed = -1, hovered = -1, playing = false, resting = 0;
  // The mountains as they are drawn (`xs`, `hs`: their ridge, `len` points `step` pixels apart): `bins` on their way to the ones asked, `on` how much of each is there, `pick` how lit.
  const peaks = S.platforms.map((p, seed) => ({ p, seed, count: "", name: shortName(p), bins: new Float32Array(BINS), to: null, on: 0, pick: 0, summit: null, xs: new Float32Array(1024), hs: new Float32Array(1024), len: 0 }));
  let depth = peaks, genre = null, risen = 0, lights = [], lit = 0, shown = [], tags = [], tallest = 1;

  const clock = clockOf({ paint, woken: stir }), { move, wake } = clock;
  let mine = [];           // the mountains asked for: a platform's, or all of a family's
  const trip = tripOver(stage, host, clock, { box: () => box, home, near: () => home() !== WHOLE, nearest, point, pointed: () => pointed, spot, over, press }, signal), { X, dayAt } = trip;

  /* ---- Where things stand. */
  function resize(again) {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    const free = host.free(), small = phone(), shore = h - (small ? 34 : 118), next = { left: free.left, right: free.right, top: free.top + (small ? 14 : 44), shore };
    if (!again && w === W && h === H && box && box.right === next.right && box.top === next.top) return;
    W = w; H = h; box = next;
    const fine = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * fine); canvas.height = Math.round(H * fine);
    pen.setTransform(fine, 0, 0, fine, 0, 0);
    wake();
  }
  // Where a mountain begins, ends and is the highest, so that a frame looks nowhere else.
  function measure(m) {
    m.best = m.from = m.till = -1;
    m.bins.forEach((v, k) => { if (v <= 0) return; if (m.from < 0) m.from = k; m.till = k; if (m.best < 0 || v > m.bins[m.best]) m.best = k; });
  }
  const countAt = (m, d) => { const b = (d - FIRST) / BIN - 0.5, k = Math.floor(b); return k < -1 || k >= BINS ? 0 : (m.bins[k] || 0) + ((m.bins[k + 1] || 0) - (m.bins[k] || 0)) * (b - k); };
  // A mountain comes up in its turn, the oldest first.
  const upOf = (m) => settle(between(risen * 1.7 - between((m.first - FIRST) / (LAST - FIRST), 0, 1) * 0.7, 0, 1));
  const heightOf = (count) => ((count / tallest) ** LOW * (box.shore - box.top)) / ROUGH;
  // The ridge breaks more finely the nearer it is seen.
  const COARSE = [[YEAR * 2.1, 0.16], [YEAR * 0.83, 0.13], [YEAR * 0.31, 0.09], [YEAR * 0.11, 0.06], [YEAR * 0.04, 0.04]];
  let broken = [], brokenAt = 0;
  function ridge(m, d, pace) {
    const count = countAt(m, d);
    if (count <= 0) return 0;
    if (pace !== brokenAt) { brokenAt = pace; broken = COARSE.map(([every, by]) => [every, by * between((every / pace - 2.5) / 6, 0, 1)]).filter(([, by]) => by); }
    let rough = 1;
    for (let k = 0; k < broken.length; k++) rough += crags(d / broken[k][0], m.seed * 8 + k) * broken[k][1];
    return heightOf(count) * rough * upOf(m);
  }

  /* ---- Which mountains: the highest of each part of the years on screen, then the highest. */
  function pickShown() {
    const small = phone(), parts = small ? 5 : 8, most = small ? 8 : 15, best = [];
    const k0 = Math.max(0, Math.floor((dayAt(box.left) - FIRST) / BIN)), k1 = Math.min(BINS - 1, Math.ceil((dayAt(box.right) - FIRST) / BIN));
    tallest = 0.5;
    for (const m of peaks) {
      // Its summit when it is on screen, else the highest of what is.
      let at = m.best >= k0 && m.best <= k1 ? m.best : -1, top = at < 0 ? 0 : m.bins[at];
      if (at < 0) for (let k = Math.max(k0, m.from); k <= Math.min(k1, m.till); k++) if (m.bins[k] > top) { top = m.bins[k]; at = k; }
      if (top > tallest) tallest = top;
      if (top > 0) best.push([m, top, Math.min(parts - 1, Math.floor(((at - k0) / (k1 - k0 + 1)) * parts))]);
    }
    best.sort((a, b) => b[1] - a[1]);
    const keep = new Set(mine.length === 1 ? [peaks[mine[0]]] : best.filter(([m]) => mine.includes(m.seed)).slice(0, most - 2).map(([m]) => m)), had = new Set();
    for (const [m, , part] of best) if (!had.has(part) && keep.size < most) { had.add(part); keep.add(m); }
    for (const [m] of best) if (keep.size < most) keep.add(m);
    return keep;
  }

  /* ---- The drawing. */
  function paint() {
    if (!box || !choice) return false;
    const look = DAWN.matches ? DAWN_LOOK : NIGHT_LOOK, keep = pickShown(), view = trip.view(), pace = (view[1] - view[0]) / (box.right - box.left);
    let fading = false;
    const toward = (now, to) => { const v = STILL.matches ? to : now + between(to - now, -0.09, 0.09); if (Math.abs(v - to) > 0.001) { fading = true; return v; } return to; };
    pen.clearRect(0, 0, W, H);
    if (!DAWN.matches) drawStars();
    // A point every few pixels, at the same days whatever is on screen: the ridges do not shiver as they go by.
    let grid = YEAR / 128;
    while (grid / pace < (phone() ? 4 : 3)) grid *= 2;
    shown = depth.filter((m) => { m.on = toward(m.on, keep.has(m) ? 1 : 0); m.pick = toward(m.pick, mine.includes(m.seed) ? 1 : m.seed === hovered ? 0.35 : 0); return m.on > 0; });
    const from = Math.floor(dayAt(-12) / grid) * grid, until = dayAt(W + 12), others = mine.length ? 0.45 : 0, step = grid / pace;
    shown.forEach((m, k) => {
      const start = Math.max(from, Math.floor((FIRST + (m.from - 1) * BIN) / grid) * grid), end = Math.min(until, FIRST + (m.till + 2) * BIN + grid), x0 = X(start);
      let top = 0, at = 0;
      m.len = 0; m.day = start; m.summit = null;
      for (let d = start, x = x0; d <= end && m.len < 1024; d += grid, x += step) {
        const h = ridge(m, d, pace) * m.on;
        m.xs[m.len] = x; m.hs[m.len++] = h;
        if (h > top && x >= box.left && x <= box.right) { top = h; at = x; }
      }
      if (!m.len) return;
      if (top) m.summit = [at, top];
      drawPeak(m, k / Math.max(1, shown.length - 1), look, others * (1 - m.pick), grid);
    });
    // The ones asked come in front of the others.
    for (const m of shown) if (mine.includes(m.seed) && m.on && m.len) drawPeak(m, 1, look, 0, grid, m.pick);
    drawWater(look);
    if (!host.quiet()) writer.years({ view, box, X, ink: look.ink, warm: look.warm, light: DAWN.matches });
    drawLights(look);
    drawNames(look);
    sun.style.transform = `translate(${between(X(sky.today), -400, W + 400)}px,${box.shore}px) scale(4)`;
    return fading;
  }
  // The night's few stars, always the same, in three lights: drawn once a size of the window.
  let nightly = null;
  function drawStars() {
    if (!nightly || nightly.w !== W || nightly.h !== H) {
      nightly = { w: W, h: H, lights: [0.25, 0.42, 0.6].map((a) => [`rgba(220,235,250,${a})`, new Path2D()]) };
      for (let i = 0; i < (phone() ? 40 : 130); i++) {
        const r = i % 9 ? 0.9 : 1.5;
        nightly.lights[i % 3][1].rect(((dot(i, 7) + 1) / 2) * W, ((dot(i, 11) + 1) / 2) ** 1.4 * (box.shore - 30), r, r);
      }
    }
    for (const [light, dots] of nightly.lights) { pen.fillStyle = light; pen.fill(dots); }
  }
  // Farther is paler, and every foot is in the mist: that is what tells one mountain from the next. Mixed once for each
  // depth and height there is: the colours cost a frame more than the shapes.
  const papers = new Map();
  function paperOf(look, near, dim, top) {
    const key = `${look.page}${near.toFixed(2)}/${dim.toFixed(1)}/${top}/${box.shore}`;
    if (!papers.has(key)) {
      if (papers.size > 400) papers.clear();
      const body = mix(mix(look.far, look.near, near), look.mist, dim * 0.75), foot = mix(mix(look.mist, look.foot, near * 0.8), look.mist, dim);
      const down = (a, b) => { const g = pen.createLinearGradient(0, top, 0, box.shore); g.addColorStop(0, rgb(a)); g.addColorStop(1, rgb(b)); return g; };
      papers.set(key, { plain: down(body, foot), pick: down(look.pick, look.pickFoot), lake: rgb(mix(body, foot, 0.5)) });
    }
    return papers.get(key);
  }
  function drawPeak(m, near, look, dim, grid, there = 1) {
    const { xs, hs, len } = m, base = box.shore, shape = new Path2D();
    let high = 0;
    shape.moveTo(xs[0], base);
    for (let k = 0; k < len; k++) { shape.lineTo(xs[k], base - hs[k]); if (hs[k] > high) high = hs[k]; }
    shape.lineTo(xs[len - 1], base);
    const paper = paperOf(look, near, dim, base - Math.ceil(high / 8) * 8);
    // Its image in the lake, upside down and lower, where there is a lake to see: a phone's is the line of the years.
    if (!phone()) {
      pen.save();
      pen.translate(0, base * 1.45); pen.scale(1, -0.45);
      pen.globalAlpha = 0.5 * m.on * there; pen.fillStyle = there === 1 ? paper.lake : rgb(look.pickFoot);
      pen.fill(shape);
      pen.restore();
    }
    pen.globalAlpha = Math.min(1, m.on * 1.5) * there;
    pen.fillStyle = paper.plain;
    pen.fill(shape);
    if (m.pick) { pen.globalAlpha = m.pick * m.on; pen.fillStyle = paper.pick; pen.fill(shape); }
    // A thin edge of light on the ridge, then the faces that look at today's light, their feet torn.
    pen.globalAlpha = 0.4 * (1 - dim) * m.on * there; pen.strokeStyle = `rgb(${look.lit})`; pen.lineWidth = 1; pen.lineJoin = "round";
    pen.stroke(shape);
    const faces = new Path2D();
    for (let k = 1; k < len; k++) {
      if (hs[k] >= hs[k - 1]) continue;
      const start = k - 1;
      while (k + 1 < len && hs[k + 1] < hs[k]) k++;
      if (hs[start] < 5) continue;
      faces.moveTo(xs[start], base - hs[start]);
      for (let j = start + 1; j <= k; j++) faces.lineTo(xs[j], base - hs[j]);
      for (let j = k - 1; j > start; j--) {
        const deep = Math.min(hs[j] * 0.45, (xs[k] - xs[start]) * 1.5);         // as deep as the face is wide
        faces.lineTo(xs[j], base - hs[j] + deep * (0.75 + 0.35 * crags(m.day / (grid * 1.7) + j / 1.7, m.seed)));
      }
      faces.closePath();
    }
    pen.globalAlpha = (0.2 - 0.1 * dim) * m.on * there;
    pen.fillStyle = `rgb(${look.lit})`;
    pen.fill(faces);
    pen.globalAlpha = 1;
  }
  // The lake takes what is in it down to the page's colour (sky.css).
  function drawWater(look) {
    const deep = H - box.shore;
    const g = pen.createLinearGradient(0, box.shore, 0, H);
    pen.globalAlpha = look.veil; pen.fillStyle = look.page;
    pen.fillRect(0, box.shore, W, deep);
    g.addColorStop(0, `${look.page}00`); g.addColorStop(1, look.page);
    pen.globalAlpha = 1; pen.fillStyle = g;
    pen.fillRect(0, box.shore, W, deep);
  }

  /* ---- The lights: a game asked for, on the highest of its mountains that is there. */
  function drawLights(look) {
    const { light } = look, day = DAWN.matches;
    for (const g of lights) {
      const x = X(S.at[g.i]), h = slope(g.i);
      g.x = x; g.y = box.shore - Math.max(6, h * (0.25 + 0.7 * between(S.renown[g.i] / 95, 0, 1) - 0.12 * g.chance));
      g.seen = x > box.left - 2 && x < box.right + 2;
      if (!g.seen) continue;
      const r = (phone() ? 1.6 : 2.1) + S.renown[g.i] / 60, up = i0(g);
      pen.globalAlpha = up * (day ? 0.5 : 0.22);
      pen.fillStyle = `rgb(${light})`;
      pen.beginPath(); pen.arc(x, g.y, r * 2.6, 0, 7); pen.fill();
      pen.globalAlpha = up;
      if (day) pen.fillStyle = "rgb(122,62,0)";
      pen.beginPath(); pen.arc(x, g.y, r, 0, 7); pen.fill();
    }
    pen.globalAlpha = 1;
    if (pointed < 0) return;
    const [x, y] = spot(pointed);
    if (x < box.left - 2 || x > box.right + 2) return;
    pen.fillStyle = `rgb(${day ? look.warm : light})`;
    pen.beginPath(); pen.arc(x, y, 3.5, 0, 7); pen.fill();
    pen.strokeStyle = day ? "rgb(0,107,86)" : "rgb(255,255,255)"; pen.lineWidth = 2;
    pen.beginPath(); pen.arc(x, y, 9, 0, 7); pen.stroke();
  }
  const i0 = (g) => settle(between(lit * 1.6 - 0.6 * g.chance, 0, 1));
  // A mountain's height at this place of the screen, as it is drawn.
  function under(m, x) {
    const { xs, hs, len } = m;
    if (len < 2 || x < xs[0] || x > xs[len - 1]) return 0;
    const at = (x - xs[0]) / (xs[1] - xs[0]), k = Math.min(len - 2, Math.floor(at));
    return hs[k] + (hs[k + 1] - hs[k]) * (at - k);
  }
  // The highest of a game's mountains at its day, or the one asked: also one too low to be among those drawn.
  function slope(i) {
    const view = trip.view(), pace = (view[1] - view[0]) / (box.right - box.left);
    return Math.max(...S.sets.platforms[S.platformsOf[i]].map((k) => (!mine.length || mine.includes(k) ? ridge(peaks[k], S.at[i], pace) : 0)));
  }
  function spot(i) {
    const g = lights.find((v) => v.i === i);
    if (g) return [g.x, g.y];
    const h = slope(i);
    return [X(S.at[i]), box.shore - Math.max(6, h * (0.25 + 0.7 * between(S.renown[i] / 95, 0, 1)))];
  }

  /* ---- The names: the mountains', on their summits, then the best known lights'. */
  function drawNames(look) {
    if (host.quiet()) { tags = []; return; }
    const small = phone(), font = `600 ${small ? 13 : 15}px Figtree, sans-serif`, light = `500 ${small ? 12 : 14}px Figtree, sans-serif`, taken = [], clash = (r) => taken.some((b) => r[0] < b[2] && r[2] > b[0] && r[1] < b[3] && r[3] > b[1]);
    const write = (text, x, y, f, ink) => { pen.font = f; pen.strokeText(text, x, y); pen.fillStyle = ink; pen.fillText(text, x, y); };
    pen.textBaseline = "alphabetic"; pen.textAlign = "center"; pen.lineJoin = "round"; pen.lineWidth = 4; pen.strokeStyle = look.halo;
    const first = (m) => (mine.includes(m.seed) ? 2 : m.seed === hovered ? 1 : 0);
    tags = [];
    const tall = small ? 17 : 36, tip = small ? 14 : 30;
    for (const m of shown.filter((m) => m.summit && (first(m) || (m.summit[1] > 5 && m.summit[0] > box.left + 6 && m.summit[0] < box.right - 6))).sort((a, b) => first(b) - first(a) || b.summit[1] - a.summit[1])) {
      const { count } = m, w = Math.max(wide(m.name, font), small ? 0 : wide(count, light)) / 2 + 5, x = between(m.summit[0], Math.max(4, box.left - 8) + w, box.right + 8 - w);
      // Over the summit, or higher on a thread when another name is there.
      for (let up = 0; up <= (small ? 17 : 110); up += small ? 17 : 10) {
        const y = box.shore - m.summit[1] - 9 - up, r = [x - w, y - tall, x + w, y + 4];
        if (r[1] < box.top - (small ? 28 : 44)) break;
        if (clash(r)) continue;
        pen.globalAlpha = Math.min(m.on, upOf(m));
        if (up) {        // the thread goes behind the names on its way
          const line = m.summit[0], names = taken.filter((b) => line >= b[0] && line <= b[2]).sort((a, b) => a[1] - b[1]);
          let from = y + 5;
          pen.fillStyle = `rgba(${look.ink},.45)`;
          for (const [, a, , b] of names) if (a > from) { pen.fillRect(line - 0.5, from, 1, a - from); from = b; }
          if (y + up + 7 > from) pen.fillRect(line - 0.5, from, 1, y + up + 7 - from);
        }
        taken.push(r);
        tags.push([m, r]);
        const ink = mine.includes(m.seed) ? (DAWN.matches ? "rgb(0,92,75)" : "rgb(120,240,212)") : `rgb(${look.ink})`;
        write(m.name, x, small ? y : y - tip + 13, font, ink);
        if (!small) write(count, x, y, light, `rgba(${look.ink},.85)`);
        break;
      }
    }
    pen.globalAlpha = lit;
    let left = small ? 3 : 6;
    pen.textAlign = "left";
    for (const g of lights) {
      if (!left) break;
      const name = sky.names[g.i];
      if (!g.seen || name === undefined) continue;
      const text = name.length > 24 ? `${name.slice(0, 23).trimEnd()}…` : name, w = wide(text, light), x = g.x + 10 + w > box.right ? g.x - 10 - w : g.x + 10, r = [x - 4, g.y - 10, x + w + 4, g.y + 10];
      if (x < 4 || g.y > box.shore - 8 || clash(r)) continue;
      taken.push(r); left--;
      write(text, x, g.y + 5, light, `rgb(${look.ink})`);
    }
    pen.globalAlpha = 1;
  }

  /* ---- What is under a finger or the pointer. */
  function nearest(x, y, reach) {
    let best = -1, score = reach;
    for (const g of lights) { const far = g.seen ? Math.hypot(g.x - x, g.y - y) : Infinity; if (far < score) { score = far; best = g.i; } }
    return best;
  }
  function peakAt(x, y) {
    if (!box || y > box.shore || x < 0) return null;
    const tag = tags.find(([, r]) => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3]);
    if (tag) return tag[0];
    for (let k = shown.length - 1; k >= 0; k--) if (under(shown[k], x) >= box.shore - y) return shown[k];
    return null;
  }
  function over(x, y) {
    const m = peakAt(x, y), k = m ? m.seed : -1;
    if (k !== hovered) { hovered = k; wake(); }
    return k >= 0;
  }
  // A press on a mountain asks for its games; on the one asked, or beside them all, for every platform again.
  function press(x, y) {
    const m = peakAt(x, y);
    if (!m && !mine.length) return false;
    point(-1);
    host.peek(-1);
    host.platform(m && !(mine.length === 1 && m.seed === mine[0]) ? m.p : "");
    return true;
  }

  /* ---- What the first page asks. */
  // The years to open on: the platform's own with some of its neighbours', the lights', else all of them.
  function home() {
    if (!choice) return WHOLE;
    let a = Infinity, b = -Infinity;
    const high = Math.max(...mine.map((k) => peaks[k].high));
    if (mine.length) for (const k of mine) (peaks[k].to || []).forEach((v, k) => { if (v > high * 0.03) { a = Math.min(a, FIRST + k * BIN); b = Math.max(b, FIRST + (k + 1) * BIN); } });
    else for (const g of lights) { a = Math.min(a, S.at[g.i]); b = Math.max(b, S.at[g.i]); }
    if (b < a) return WHOLE;
    const size = Math.max(YEAR * 16, (b - a) * 1.5), mid = (a + b) / 2;
    return size > (WHOLE[1] - WHOLE[0]) * 0.8 ? WHOLE : [mid - size / 2, mid + size / 2];
  }
  function show(next, range) {
    const opened = !choice;
    choice = next;
    mine = next.platform ? membersOf(next.platform).map((p) => S.platforms.indexOf(p)).filter((k) => k >= 0) : [];
    pointed = -1;
    if (genre !== next.genre) {
      genre = next.genre;
      const all = reliefs(next.platform || next.few ? choose({ genre }) : next);
      all.forEach((r, k) => Object.assign(peaks[k], { was: peaks[k].bins.slice(), to: r.bins, high: r.high, count: num(r.n), first: FIRST + BIN * Math.max(0, r.bins.findIndex((v) => v > r.high * 0.15)) }));
      // The highest stand at the back.
      depth = [...peaks].sort((a, b) => b.high - a.high);
      const morph = (p) => { for (const m of peaks) for (let k = 0; k < BINS; k++) m.bins[k] = m.was[k] + (m.to[k] - m.was[k]) * p; for (const m of peaks) measure(m); };
      if (opened) { morph(1); move("rise", 1900, (p) => { risen = p; }, glide); } else move("morph", 650, morph);
    }
    // Lights: what was searched or kept, or the platform's best known.
    const most = next.few ? 60 : next.platform ? (phone() ? 12 : 24) : 0;
    lights = [];
    for (const i of next.order) { if (lights.length >= most) break; if (S.day[i] !== NO_DAY) lights.push({ i, chance: (dot(i, 5) + 1) / 2, x: 0, y: 0, seen: false }); }
    lit = 0;
    move("lit", opened ? 2600 : 900, (p) => { lit = opened ? between(p * 2 - 1, 0, 1) : p; });
    if (opened) trip.start(range || home()); else trip.fly(range || home(), 900, false);
  }
  function point(i) { if (i !== pointed) { pointed = i; wake(); } }

  // The mist drifts by itself (sky.css). It waits while anything else moves, or every frame would work out its styles
  // too, and rests like the sky's aurora: after REST without a gesture, or paused.
  const still = (yes) => stage.classList.toggle("ks-rest", yes);
  function stir() {
    clearTimeout(resting);
    still(true);
    if (playing && !host.paused()) resting = setTimeout(() => { still(false); resting = setTimeout(() => still(true), REST); }, 500);
  }
  function play(on) {
    playing = on;
    if (on) resize();
    clock.run(on);
    stir();
  }
  const watch = new ResizeObserver(() => { if (playing) resize(); });
  watch.observe(stage);
  for (const type of ["pointerdown", "pointermove", "wheel", "scroll", "keydown"]) window.addEventListener(type, stir, { passive: true, signal });
  for (const m of [STILL, DAWN]) m.addEventListener("change", wake, { signal });
  resize();
  Promise.all(["500 14px Figtree", "600 14px Figtree"].map((f) => document.fonts.load(f))).then(() => { writer.forget(); wake(); }, () => {});
  return {
    show, point, play, zoom: trip.zoom, years: trip.years, redraw: wake,
    close() { play(false); clearTimeout(resting); still(false); ended.abort(); watch.disconnect(); },
  };
}
