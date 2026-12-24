// The drawn landscape: behind a game that has no wide picture, on the cover of one that has none, and under the sky of
// "Where to play". One set of mountains a game (drawn from its id, always the same), coloured by sheet.css.
import { SVG, el, num, t } from "./core.js";
import { hueOf } from "./media.js";
import { dayOf, shortName } from "./platforms.js";

export const svgEl = (tag, attrs, ...children) => {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs || {})) if (v !== null && v !== undefined) e.setAttribute(k, v);
  e.append(...children);
  return e;
};
// Numbers from 0 to 1 that are always the same for the same seed.
function dice(seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
const at = (n) => n.toFixed(1);

// A range of mountains `w` wide whose summits are about `high` over `y`: a few summits, their slopes broken again and
// again (midpoint displacement), and the faces that look at the light at `sun`.
function range(roll, w, y, high, step, bottom, sun) {
  let pts = [];
  for (let x = -step, up = roll() < 0.5; x < w + step * 2; up = !up) {
    pts.push([x, y - high * (up ? 0.6 + roll() * 0.4 : roll() * 0.3)]);
    x += step * (0.45 + roll() * 0.75);
  }
  for (let turn = 0, rough = 0.17; turn < 3; turn++, rough *= 0.78) {
    pts = pts.flatMap((p, i) => {
      const q = pts[i + 1];
      return q ? [p, [p[0] + (q[0] - p[0]) * (0.4 + roll() * 0.2), (p[1] + q[1]) / 2 + (roll() - 0.5) * 2 * rough * (Math.abs(q[1] - p[1]) + step * 0.12)]] : [p];
    });
  }
  // A face takes the light as deep as it is high, its foot torn.
  let lit = "", face = [];
  const close = () => {
    if (face.length > 2) lit += `M${face.map(([x, v]) => `${at(x)} ${at(v)}`).join("L")}L${face.slice(1, -1).reverse().map(([x, v, d]) => `${at(x)} ${at(v + d)}`).join("L")}Z`;
    face = [];
  };
  pts.forEach(([x, v], i) => {
    const q = pts[Math.min(pts.length - 1, i + 1)], o = pts[Math.max(0, i - 1)];
    const toLight = (q[1] - o[1]) * (x < sun ? 1 : -1) > 0;
    if (toLight) face.push([x, v, Math.max(0, y + high * 0.1 - v) * (0.25 + roll() * 0.6)]); else close();
  });
  close();
  return { body: `M${pts.map(([x, v]) => `${at(x)} ${at(v)}`).join("L")}V${bottom}H${at(pts[0][0])}Z`, lit };
}
// Pines along a slope, in uneven groups.
function pines(roll, w, y, tall) {
  let d = "";
  for (let x = -10; x < w; x += tall * (0.3 + roll() * 0.5)) {
    if (roll() < 0.25) { x += tall * (1 + roll() * 5); continue; }
    const h = tall * (0.5 + roll() * 0.6), r = h * 0.2;
    d += `M${at(x)} ${at(y - h)}l${at(r * 0.7)} ${at(h * 0.45)}h${at(-r * 0.25)}l${at(r * 0.75)} ${at(h * 0.6)}h${at(-r * 2.4)}l${at(r * 0.75)} ${at(-h * 0.6)}h${at(-r * 0.25)}Z`;
  }
  return d;
}

// The wide scene of a sheet's head. The phone sees its middle (`slice`), so the light stands there.
export function landscape(key) {
  const roll = dice(hueOf(key) * 97 + String(key).length + 7), W = 1440, H = 640;
  const sunX = 640 + roll() * 240, sunY = 150 + roll() * 40;
  const far = range(roll, W, 380, 180, 170, H, sunX), mid = range(roll, W, 450, 150, 230, H, sunX), close = range(roll, W, 520, 80, 260, H, sunX);
  const stars = svgEl("g", { class: "l-stars" }, ...Array.from({ length: 70 }, (_, i) =>
    svgEl("circle", { cx: at(roll() * W), cy: at(roll() * 300), r: at(0.7 + roll() * 1.3), class: i % 9 ? null : "l-twinkle" })));
  const veil = (y, h) => {
    let top = "", foot = "";
    for (let x = -80; x <= W + 80; x += 80) {
      const v = y + Math.sin(x / 190 + roll()) * 34 + roll() * 22;
      top += `${top ? "L" : "M"}${x} ${at(v - h * (0.7 + roll() * 0.4))}`;
      foot = `L${x} ${at(v)}${foot}`;
    }
    return `${top}${foot}Z`;
  };
  const grad = (id, cls) => svgEl("linearGradient", { id, x1: 0, y1: 0, x2: 0, y2: 1 }, ...[0, 1, 2].map((n) => svgEl("stop", { offset: `${[0, 72, 100][n]}%`, class: `${cls}-${n}` })));
  return svgEl("svg", { class: "g-land", viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: "xMidYMax slice", "aria-hidden": "true" },
    svgEl("defs", {}, grad("l-sky", "l-sky"), grad("l-veil", "l-veil")),
    svgEl("rect", { width: W, height: H, fill: "url(#l-sky)" }), stars,
    svgEl("g", { class: "l-veils" }, svgEl("path", { d: veil(300, 190), fill: "url(#l-veil)" }), svgEl("path", { d: veil(350, 120), fill: "url(#l-veil)" })),
    svgEl("circle", { class: "l-halo", cx: at(sunX), cy: at(sunY), r: 84 }), svgEl("circle", { class: "l-sun", cx: at(sunX), cy: at(sunY), r: 36 }),
    svgEl("path", { class: "l-1", d: far.body }), svgEl("path", { class: "l-1l", d: far.lit }),
    svgEl("path", { class: "l-2", d: mid.body }), svgEl("path", { class: "l-2l", d: mid.lit }),
    svgEl("path", { class: "l-3", d: `${close.body}${pines(roll, W, 520, 54)}` }));
}

// The cover of a game that has none: its name over a small landscape of its own colour.
export function namedCover(key, name) {
  const roll = dice(hueOf(key) + 11), sun = 34 + roll() * 16, a = range(roll, 60, 58, 20, 26, 80, sun), b = range(roll, 60, 70, 12, 34, 80, sun);
  const word = Math.max(...name.split(/[\s-]/).map((w) => w.length));
  const box = el("span", { class: `g-cov drawn${name.length > 44 || word > 12 ? " xs" : name.length > 22 || word > 9 ? " s" : ""}` },
    svgEl("svg", { viewBox: "0 0 60 80", preserveAspectRatio: "xMidYMax slice", "aria-hidden": "true" },
      svgEl("rect", { width: 60, height: 80, class: "c-0" }), svgEl("circle", { cx: at(sun), cy: 38, r: 4.5, class: "c-sun" }),
      svgEl("path", { class: "c-1", d: a.body }), svgEl("path", { class: "c-1l", d: a.lit }), svgEl("path", { class: "c-2", d: b.body })),
    el("span", { class: "c-name", "aria-hidden": "true", text: name }));
  box.style.setProperty("--ch", String(hueOf(key)));
  return box;
}

// The same, wide: the picture of a tile or a row that has none.
export function drawnTile({ id, name }, cls) {
  const key = id || name || "", roll = dice(hueOf(key) + 11), sun = 150 + roll() * 160;
  const a = range(roll, 460, 160, 70, 110, 215, sun), b = range(roll, 460, 192, 40, 140, 215, sun);
  const box = el("figure", { class: `cover drawn ${cls}` },
    svgEl("svg", { viewBox: "0 0 460 215", preserveAspectRatio: "xMidYMid slice", "aria-hidden": "true" },
      svgEl("rect", { width: 460, height: 215, class: "c-0" }), svgEl("circle", { cx: at(sun), cy: 82, r: 13, class: "c-sun" }),
      svgEl("path", { class: "c-1", d: a.body }), svgEl("path", { class: "c-1l", d: a.lit }), svgEl("path", { class: "c-2", d: b.body })),
    el("figcaption", { text: name || id || "" }));
  box.style.setProperty("--ch", String(hueOf(key)));
  return box;
}

// The small sky of "Where to play": a star a release, further right the later, higher the better known the game is
// there, joined in order. Only when they are more than two months apart: closer, the dates below say it all.
const SKY_GAP = 60;
export function smallSky(list, key) {
  const stars = [];
  for (const { p, day, known } of [...list].sort((x, y) => x.day - y.day)) {
    const d = dayOf(day), same = stars.find((s) => Math.abs(s.d - d) < 8 && Math.abs(s.n - known) < 6);
    if (same) { same.p.push(p); same.n = Math.max(same.n, known); } else stars.push({ d, n: known, p: [p] });
  }
  if (stars.length < 2 || stars[stars.length - 1].d - stars[0].d <= SKY_GAP) return null;
  const box = el("div", { class: "g-sky", "aria-hidden": "true" });
  const pen = document.createElement("canvas").getContext("2d");
  let width = 0;
  const draw = () => {
    const w = box.clientWidth, h = box.clientHeight;
    if (!w || w === width) return;
    width = w;
    box.replaceChildren(drawSky(stars, w, h, key, pen));
  };
  if ("ResizeObserver" in window) new ResizeObserver(draw).observe(box);
  return box;
}
function drawSky(stars, w, h, key, pen) {
  const a = stars[0].d, z = stars[stars.length - 1].d, top = Math.max(...stars.map((s) => s.n)), low = Math.min(...stars.map((s) => s.n));
  const x = (d) => 26 + ((d - a) / (z - a)) * (w - 52), y = (n) => h - 84 - (top - low ? (n - low) / (top - low) : 0.5) * (h - 124);
  const pts = stars.map((s) => [x(s.d), y(s.n)]), used = [], names = [];
  if (pen) pen.font = "600 13px Figtree, sans-serif";
  // Each name where there is room for it beside its star, the best known first; one with none is left to the list below.
  for (const i of stars.map((_, n) => n).sort((p, q) => stars[q].n - stars[p].n)) {
    const s = stars[i], text = s.p.length > 2 ? `${shortName(s.p[0])} + ${num(s.p.length - 1)}` : s.p.map(shortName).join(", ");
    const len = pen ? pen.measureText(text).width : text.length * 7, [px, py] = pts[i];
    const spot = [[px + 11, py + 4.5], [px - 11 - len, py + 4.5], [px - len / 2, py - 13], [px - len / 2, py + 23], [px - 4, py - 13], [px - len + 4, py - 13], [px - 4, py + 23], [px - len + 4, py + 23]]
      .find(([bx, by]) => {
        const r = [bx - 4, by - 13, bx + len + 4, by + 5];
        return r[0] >= 4 && r[2] <= w - 4 && r[1] >= 4 && r[3] <= h - 46
          && !used.some((u) => u[0] < r[2] && u[2] > r[0] && u[1] < r[3] && u[3] > r[1])
          && !pts.some((q, k) => k !== i && q[0] > r[0] - 4 && q[0] < r[2] + 4 && q[1] > r[1] - 4 && q[1] < r[3] + 4);
      });
    if (!spot) continue;
    used.push([spot[0] - 4, spot[1] - 13, spot[0] + len + 4, spot[1] + 5]);
    names.push([i, svgEl("text", { x: at(spot[0]), y: at(spot[1]) }, text)]);
  }
  const roll = dice(hueOf(key) + 3), one = range(roll, w, h - 34, 54, 90, h, w * 0.6), two = range(roll, w, h - 22, 22, 130, h, w * 0.6);
  const years = [], y0 = new Date(a * 86400000).getUTCFullYear(), y1 = new Date(z * 86400000).getUTCFullYear(), step = Math.max(1, Math.ceil((y1 - y0) / (w / 74)));
  for (let v = y0; v <= y1; v += step) {
    const px = Math.max(26, Math.min(w - 26, x(Math.max(a, Math.min(z, Date.UTC(v, 0, 1) / 86400000)))));
    if (!years.length || px - years[years.length - 1][0] > 44) years.push([px, v]);
  }
  const later = (node, i) => { node.style.setProperty("--k", String(i)); return node; };
  return svgEl("svg", { viewBox: `0 0 ${w} ${h}`, width: w, height: h },
    svgEl("path", { class: "k-1", d: one.body }), svgEl("path", { class: "k-1l", d: one.lit }), svgEl("path", { class: "k-2", d: two.body }),
    svgEl("path", { class: "k-line", pathLength: 1, d: `M${pts.map((p) => p.map(at).join(" ")).join("L")}` }),
    ...pts.map(([px, py], i) => later(svgEl("g", {}, svgEl("circle", { class: "k-glow", cx: at(px), cy: at(py), r: 9 }), svgEl("circle", { class: "k-star", cx: at(px), cy: at(py), r: 4.5 })), i)),
    ...names.map(([i, node]) => later(node, i)),
    ...years.map(([px, v]) => svgEl("text", { class: "k-year", x: at(px), y: h - 9 }, String(v))));
}

// The weeks of reading as a curve, its peak marked.
export function readCurve(weeks) {
  const top = Math.max(...weeks, 1), low = Math.min(...weeks) * 0.8, W = 300, H = 70;
  const pts = weeks.map((v, i) => `${at((i * W) / (weeks.length - 1))} ${at(66 - ((v - low) / (top - low || 1)) * 58)}`);
  return svgEl("svg", { class: "g-curve", viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: "none", role: "img",
    "aria-label": t("x_views_curve", { n: num(weeks.length), first: num(weeks[0]), last: num(weeks[weeks.length - 1]) }) },
  svgEl("path", { class: "area", d: `M${pts.join("L")}V${H}H0Z` }), svgEl("path", { class: "line", d: `M${pts.join("L")}` }));
}
