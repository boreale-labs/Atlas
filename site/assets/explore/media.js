// A game's pictures: covers, the gallery and its viewer, the wide picture and the colour of a sheet.
import { SVG, el, num, t } from "./core.js";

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

// Which pictures a sheet draws: wide ones for its head (the first that is large enough is kept), its cover's candidates
// (`wide` for a store's banner, laid across the cover), its screenshots (the first store that has them).
const igdbPicture = (size, name) => `https://images.igdb.com/igdb/image/upload/${size}/${name}.jpg`;
export function pictures(es) {
  const found = { shots: [], wides: [], covers: [] }, banners = [];
  // Steam's wide library art and vertical cover are at fixed names for the games that have them: a missing one just does not load.
  for (const e of es) {
    if (e.p !== "steam") continue;
    found.wides.push(STORE_PICTURES.steam(e.id, "library_hero.jpg"));
    found.covers.push({ url: STORE_PICTURES.steam(e.id, "library_600x900.jpg") });
  }
  const art = es.find((e) => e.igdb_art), igdb = es.find((e) => e.igdb_cover);
  if (art) found.wides.push(igdbPicture("t_1080p", art.igdb_art));
  for (const e of es) {
    const img = e.tech && e.tech.img, make = STORE_PICTURES[e.p];
    if (!img || !make) continue;
    if (img.v) found.covers.push({ url: make(e.id, img.v) });
    if (img.h && e.p !== "steam") found.wides.push(make(e.id, img.h));
    if (img.h) banners.push({ url: make(e.id, img.h), wide: true });
    if (!found.shots.length && img.s && img.s.length) found.shots = img.s.map((n) => make(e.id, n, true));
  }
  if (igdb) found.covers.push({ url: igdbPicture("t_cover_big", igdb.igdb_cover) });
  found.covers.push(...banners);
  if (found.shots.length) found.wides.push(found.shots[0]);
  return found;
}
// The same for a game named on another's sheet, from the picture its row names (tools/site_data.py `picture()`).
export function tileOrigins(kind, ref, pic) {
  const k = (pic || "")[0], n = (pic || "").slice(1), app = kind === "steam" ? ref : k === "s" ? n : "";
  if (/^\d+$/.test(app)) return [{ url: STORE_PICTURES.steam(app, "library_600x900.jpg") }, { url: STORE_PICTURES.steam(app, "header.jpg"), wide: true }];
  if (k === "i" && /^\w+$/.test(n)) return [{ url: igdbPicture("t_cover_big", n) }];
  if (k === "g" && /^[\w.]+$/.test(n)) return [{ url: STORE_PICTURES.gog(ref, n), wide: true }];
  return [];
}
// A vertical cover: the first candidate that loads, else what `draw` gives (a landscape with the name). `big`: a sheet's own.
export function cover(origins, draw, big, ready) {
  const queue = origins.slice(), [w, h] = big ? [400, 534] : [240, 320];
  if (!queue.length) return draw();
  const img = el("img", { alt: "", loading: big ? "eager" : "lazy", decoding: "async", referrerpolicy: "no-referrer", width: String(w), height: String(h) });
  const box = el("span", { class: "g-cov" }, img);
  const next = () => {
    const one = queue.shift();
    if (!one) { box.replaceWith(draw()); return; }
    shownNow = one.url;
    box.classList.toggle("banner", !!one.wide);
    img.src = one.wide ? proxied(one.url, w) : proxied(one.url, w, h);
  };
  img.addEventListener("error", next);
  let shownNow = "";
  img.addEventListener("load", () => { box.classList.add("ready"); if (ready) ready(shownNow); });
  next();
  return box;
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

// The screenshots, a row to slide; one opens large.
export function gallery(origins) {
  if (!origins.length) return null;
  const strip = el("div", { class: "g-shots", role: "group", "aria-label": t("x_gallery"), tabindex: "0" });
  origins.forEach((origin, i) => {
    const img = el("img", { src: proxied(origin, 720, 405), alt: t("x_screenshot", { n: num(i + 1) }), loading: i < 2 ? "eager" : "lazy", decoding: "async",
      referrerpolicy: "no-referrer", width: "720", height: "405" });
    const link = el("a", { href: proxied(origin, 1280), target: "_blank", rel: "noreferrer noopener", referrerpolicy: "no-referrer" }, img);
    link.addEventListener("click", (ev) => {
      if (ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.button || typeof HTMLDialogElement === "undefined") return;
      ev.preventDefault();
      openViewer(origins, i);
    });
    img.addEventListener("load", () => link.classList.add("ready"));
    // A picture that does not come is asked once more a moment later (the image service can answer late, a phone's
    // connection can drop); if it still does not, it goes, and a strip left with none goes too.
    let again = false;
    img.addEventListener("error", () => {
      // Steam files a newer game's screenshots in a folder of their own (steam/apps/<id>/<hash>/ss_<hash>.jpg): until the
      // build of 2026-11-16 republishes steam-store with the folder in the name, a name without it is tried that way.
      const hashed = origin.replace(/\/apps\/(\d+)\/(ss_([0-9a-f]{40})\.jpg)$/, "/apps/$1/$3/$2");
      if (!again && hashed !== origin) { again = true; origins[i] = hashed; img.src = proxied(hashed, 720, 405); link.href = proxied(hashed, 1280); return; }
      if (!again) { again = true; setTimeout(() => { img.src = `${img.src}&retry=1`; }, 1500); return; }
      link.remove();
      if (!strip.childElementCount) strip.closest("section")?.remove();
    });
    strip.append(link);
  });
  return strip;
}

// The wide picture of a sheet's head, over the drawn landscape: the first candidate that is large enough for it (a small
// one would blur), else the landscape stays. A phone asks the middle of the picture at its own shape.
export function headPicture(origins, ready) {
  const queue = origins.slice(), tall = window.innerWidth < 760, [w, h] = tall ? [840, 900] : [1920, 800];
  const img = el("img", { class: "g-art", alt: "", decoding: "async", fetchpriority: "high", referrerpolicy: "no-referrer", width: String(w), height: String(h) });
  const next = () => {
    const origin = queue.shift();
    if (!origin) { img.remove(); return; }
    img.dataset.o = origin;
    img.src = proxied(origin, w, h, true);
  };
  img.addEventListener("error", next);
  img.addEventListener("load", () => {
    if (img.naturalWidth < w * 0.6 || img.naturalHeight < h * 0.6) { next(); return; }
    img.classList.add("ready");
    ready(img.dataset.o);
  });
  next();
  return img;
}

// A sheet's colour from its picture: asked small (32 x 18) with the CORS header wsrv.nl sends, its pixels averaged (the
// vivid ones count most). The hue goes to --h and how vivid it is to --c (sheet.css); a picture that cannot be read
// leaves the game's own, made from its id.
// `rank`: the cover's colour (1, the first asked of a sheet) gives way to the wide picture's (2).
let tintRun = 0, tintRank = 0;
export const tintStart = () => { tintRun++; tintRank = 0; };
export function tint(origin, target, rank) {
  const mine = tintRun, img = new Image();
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
      const mx = Math.max(r, gr, b), c = mx - Math.min(r, gr, b);
      if (mine !== tintRun || rank < tintRank) return;
      tintRank = rank;
      const h = c < 1 ? 220 : mx === r ? ((gr - b) / c) % 6 : mx === gr ? (b - r) / c + 2 : (r - gr) / c + 4;
      target.style.setProperty("--h", String(c < 1 ? 220 : Math.round((h * 60 + 360) % 360)));
      target.style.setProperty("--c", Math.min(1, Math.max(0.12, c / Math.max(mx, 1) * 1.6)).toFixed(2));
    } catch (e) { /* the picture could not be read */ }
  });
  img.src = proxied(origin, 32, 18);
}

export const toneOf = (v) => (v >= 75 ? "high" : v >= 50 ? "mid" : "low");
