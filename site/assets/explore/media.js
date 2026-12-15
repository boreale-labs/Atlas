// A game's pictures: covers, the gallery and its viewer, the backdrop and the mood of a sheet.
import { SVG, el, num, sheet, t } from "./core.js";
import { calm } from "./home.js";
import { section } from "./search.js";

// The pictures of a game (tools/tech.py's `img`: the stores' own names for them). The visitor's browser
// never asks a store: it asks wsrv.nl (an image cache and resize service in the European Union), which asks
// the store, hands the picture back resized and sends nothing about the visitor on. Where a game has no
// picture, or one does not load, the page draws a cover (a colour from its name, its first genre's icon).
const PROXY = "https://wsrv.nl/";
export const STORE_PICTURES = {
  steam: (id, name) => `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${id}/${name}`,
  gog: (id, name, shot) => `https://images.gog-statics.com/${name}${shot ? ".jpg" : ""}`,
  xbox: (id, name) => `https://store-images.s-microsoft.com/image/${name}`,
};
// `keep`: never enlarged (wsrv.nl's `we`), a picture smaller than the width comes back at its own.
export const proxied = (origin, width, height, keep) =>
  `${PROXY}?url=${encodeURIComponent(origin)}&w=${width}${height ? `&h=${height}&fit=cover` : ""}${keep ? "&we" : ""}&output=webp&q=75`;

// Which pictures a sheet draws: the first store that has each kind (landscape, vertical, screenshots).
export function pictures(es) {
  const found = { shots: [], backdrops: [] };
  for (const e of es) {
    // Steam's wide library art and logo are at fixed names for the games that have them: a missing one just does not load.
    if (e.p === "steam" && STORE_PICTURES.steam) {
      found.backdrops.push(STORE_PICTURES.steam(e.id, "library_hero.jpg"));
      if (!found.logo) found.logo = STORE_PICTURES.steam(e.id, "logo.png");
    }
    const img = e.tech && e.tech.img, make = STORE_PICTURES[e.p];
    if (!img || !make) continue;
    if (!found.hero && img.h) found.hero = make(e.id, img.h);
    if (!found.poster && img.v) found.poster = make(e.id, img.v);
    if (!found.shots.length && img.s && img.s.length) found.shots = img.s.map((n) => make(e.id, n, true));
  }
  if (found.hero) found.backdrops.push(found.hero);
  // Where no store has a vertical cover, IGDB's (it has one for the consoles' games too).
  // IGDB's artwork is a wide picture too: the backdrop of the games no store has one for (the consoles' games).
  const art = es.find((e) => e.igdb_art);
  if (art) found.backdrops.push(`https://images.igdb.com/igdb/image/upload/t_1080p/${art.igdb_art}.jpg`);
  const igdb = es.find((e) => e.igdb_cover);
  if (!found.poster && igdb) found.poster = `https://images.igdb.com/igdb/image/upload/t_cover_big/${igdb.igdb_cover}.jpg`;
  return found;
}

export const hueOf = (text) => {
  let h = 0;
  for (const c of String(text)) h = (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0;
  return h % 360;
};

// A cover drawn by the page: no tracker, no request, always there.
export function drawnCover(m, extra) {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 460 215");
  svg.setAttribute("preserveAspectRatio", "xMidYMid slice");
  svg.setAttribute("aria-hidden", "true");
  const hue = hueOf(m.qid || m.id || m.name || "");
  const rect = document.createElementNS(SVG, "rect");
  for (const [k, v] of [["width", "460"], ["height", "215"], ["fill", `hsl(${hue} 42% 22%)`]]) rect.setAttribute(k, v);
  svg.append(rect);
  const glow = document.createElementNS(SVG, "circle");
  for (const [k, v] of [["cx", "360"], ["cy", "40"], ["r", "170"], ["fill", `hsl(${(hue + 40) % 360} 60% 38%)`], ["opacity", "0.35"]]) glow.setAttribute(k, v);
  svg.append(glow);
  const genre = m.traits && m.traits.genres && m.traits.genres[0];
  if (genre && document.getElementById(`i-g-${genre}`)) {
    const use = document.createElementNS(SVG, "use");
    for (const [k, v] of [["href", `#i-g-${genre}`], ["x", "290"], ["y", "30"], ["width", "150"], ["height", "150"],
      ["fill", "none"], ["stroke", "currentColor"], ["stroke-width", "1.2"], ["opacity", "0.35"]]) use.setAttribute(k, v);
    svg.append(use);
  }
  return el("figure", { class: `cover drawn${extra ? ` ${extra}` : ""}` }, svg, el("figcaption", { text: m.name || m.id || "" }));
}

export function pictureCover(m, origin, kind) {
  const vertical = kind === "poster";
  const img = el("img", { src: proxied(origin, vertical ? 280 : 920, vertical ? 420 : 430), alt: "", decoding: "async", referrerpolicy: "no-referrer",
    width: vertical ? "140" : "460", height: vertical ? "210" : "215" });
  const figure = el("figure", { class: `cover${vertical ? " poster" : ""}` }, img);
  img.addEventListener("error", () => figure.replaceWith(drawnCover(m, vertical ? "poster" : "")));
  return figure;
}

// A screenshot opens in a dialog on the page (arrows, Escape, a swipe) instead of a new tab; the link still goes
// to the picture for a middle click. Only the opened picture is fetched at its large size.
let viewer = null;
function openViewer(origins, start) {
  if (!viewer) {
    const img = el("img", { alt: "", decoding: "async", referrerpolicy: "no-referrer" });
    const mk = (cls, key, text) => el("button", { type: "button", class: `viewer-btn ${cls}`, "aria-label": t(key), text });
    const prev = mk("prev", "x_prev", "‹"), next = mk("next", "x_next", "›"), close = mk("close", "x_close", "✕");
    const count = el("p", { class: "viewer-count", "aria-live": "polite" });
    const dialog = el("dialog", { class: "viewer" }, img, prev, next, close, count);
    viewer = { dialog, img, count, origins: [], at: 0 };
    const go = (d) => { const n = viewer.origins.length; viewer.at = (viewer.at + d + n) % n; viewerShow(); };
    prev.addEventListener("click", () => go(-1));
    next.addEventListener("click", () => go(1));
    close.addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", (ev) => { if (ev.target === dialog || ev.target === img) dialog.close(); });
    dialog.addEventListener("keydown", (ev) => {
      if (ev.key === "ArrowLeft") go(-1);
      else if (ev.key === "ArrowRight") go(1);
    });
    let x0 = null;
    dialog.addEventListener("pointerdown", (ev) => { x0 = ev.clientX; });
    dialog.addEventListener("pointerup", (ev) => { if (x0 !== null && Math.abs(ev.clientX - x0) > 50) go(ev.clientX < x0 ? 1 : -1); x0 = null; });
    document.body.append(dialog);
  }
  viewer.origins = origins;
  viewer.at = start;
  viewerShow();
  viewer.dialog.showModal();
}

// The picture asked, its place among the others, and the next one fetched ahead so the arrow shows it at once.
function viewerShow() {
  const { origins, at } = viewer, n = origins.length;
  viewer.img.src = proxied(origins[at], 1280);
  viewer.count.textContent = `${num(at + 1)} / ${num(n)}`;
  viewer.dialog.classList.toggle("single", n < 2);
  if (n > 1) {
    const ahead = new Image();
    ahead.referrerPolicy = "no-referrer";
    ahead.src = proxied(origins[(at + 1) % n], 1280);
  }
}

export function gallery(origins) {
  if (!origins.length) return null;
  const strip = el("div", { class: `shots n${Math.min(origins.length, 5)}` });
  origins.forEach((origin, i) => {
    const img = el("img", { src: proxied(origin, i ? 320 : 480, i ? 180 : 270), alt: t("x_screenshot", { n: i + 1 }), loading: i < 2 ? "eager" : "lazy", decoding: "async",
      referrerpolicy: "no-referrer", width: i ? "240" : "360", height: i ? "135" : "203" });
    // On a wide screen the first is large and four more beside it; the last of them says how many are left.
    const link = el("a", { href: proxied(origin, 1280), target: "_blank", rel: "noreferrer noopener", referrerpolicy: "no-referrer", class: i ? "" : "first",
      "data-more": i === 4 && origins.length > 5 ? `+${num(origins.length - 5)}` : null }, img);
    link.addEventListener("click", (ev) => {
      if (ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.button || typeof HTMLDialogElement === "undefined") return;
      ev.preventDefault();
      openViewer(origins, i);
    });
    // A picture that does not come is asked once more a moment later (the image service can answer late, a phone's
    // connection can drop); if it still does not, it goes, and a strip left with none takes its heading with it.
    let again = false;
    img.addEventListener("error", () => {
      // Steam files a newer game's screenshots in a folder of their own (steam/apps/<id>/<hash>/ss_<hash>.jpg): until the
      // build of 2026-11-16 republishes steam-store with the folder in the name, a name without it is tried that way.
      const hashed = origin.replace(/\/apps\/(\d+)\/(ss_([0-9a-f]{40})\.jpg)$/, "/apps/$1/$3/$2");
      if (!again && hashed !== origin) { again = true; origins[i] = hashed; img.src = proxied(hashed, i ? 320 : 480, i ? 180 : 270); link.href = proxied(hashed, 1280); return; }
      if (!again) { again = true; setTimeout(() => { img.src = `${img.src}${img.src.includes("?") ? "&" : "?"}retry=1`; }, 1500); return; }
      link.remove();
      if (!strip.childElementCount) strip.closest("section")?.remove();
    });
    strip.append(link);
  });
  return section(t("x_gallery"), strip);
}

// The wide picture behind the head of a sheet: the first of the candidates that loads, else a vertical cover
// blurred, else nothing (the head then draws its cover). Decorative: no alt, no request without a candidate.
export function backdrop(origins, poster) {
  const layer = el("div", { class: "backdrop", "aria-hidden": "true" });
  const queue = origins.slice();
  let blur = false;
  const img = el("img", { alt: "", decoding: "async", referrerpolicy: "no-referrer", width: "1280", height: "430" });
  const next = () => {
    let origin = queue.shift();
    if (!origin && poster && !blur) { origin = poster; blur = true; layer.classList.add("blurred"); }
    if (!origin) { layer.remove(); return; }
    img.src = proxied(origin, 1280, 430);
  };
  img.addEventListener("load", () => layer.classList.add("ready"));
  img.addEventListener("error", next);
  layer.append(img);
  next();
  return layer;
}

// The sheet's colour from its picture: the picture asked small (32 x 18) with the CORS header wsrv.nl sends, its
// pixels averaged (the vivid ones count most), and the hue kept for a glow behind the head. Nothing happens if the
// picture cannot be read: the sheet keeps its platform's tint.
let moodRun = 0;
export function mood(origin, target) {
  const mine = ++moodRun;
  target.classList.remove("moody");
  if (!origin) return;
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.referrerPolicy = "no-referrer";
  img.addEventListener("load", () => {
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 32;
      canvas.height = 18;
      const g = canvas.getContext("2d", { willReadFrequently: true });
      g.drawImage(img, 0, 0, 32, 18);
      const d = g.getImageData(0, 0, 32, 18).data;
      let r = 0, gr = 0, b = 0, w = 0;
      for (let i = 0; i < d.length; i += 4) {
        const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]);
        const sat = mx ? (mx - mn) / mx : 0, wt = mx > 40 ? sat * sat + 0.01 : 0.001;
        r += d[i] * wt; gr += d[i + 1] * wt; b += d[i + 2] * wt; w += wt;
      }
      r /= w; gr /= w; b /= w;
      const mx = Math.max(r, gr, b), mn = Math.min(r, gr, b);
      if (mx - mn < 12) return;                                  // grey: no colour to take
      const c = mx - mn;
      let h = mx === r ? ((gr - b) / c) % 6 : mx === gr ? (b - r) / c + 2 : (r - gr) / c + 4;
      h = Math.round(((h * 60) + 360) % 360);
      if (mine !== moodRun) return;
      target.style.setProperty("--mood", `hsl(${h} 65% 52%)`);
      target.classList.add("moody");
    } catch (e) { /* the picture could not be read */ }
  });
  img.src = proxied(origin, 32, 18);
}

// The picture behind the head slides up and fades as the page is scrolled (not with reduced motion).
let parallax = 0;
window.addEventListener("scroll", () => {
  if (parallax || calm() || sheet.hidden) return;
  parallax = requestAnimationFrame(() => {
    parallax = 0;
    sheet.style.setProperty("--par", String(Math.min(1, Math.max(0, window.scrollY / 420)).toFixed(3)));
  });
}, { passive: true });

export const toneOf = (v) => (v >= 75 ? "high" : v >= 50 ? "mid" : "low");
