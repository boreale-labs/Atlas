// The explorer (explore/): Atlas's data as tools/site_data.py cut it
// under x/, read from this site, a file when a view needs it and kept for
// the visit. The address says what is shown, so it can be shared:
//   #all/<home|trending|upcoming|favorites>?…  a place of the sky, for all the games or a platform's (skyhome.js)
//   #<platform>/browse?<facet>=<value>&…&sort=<key>
//                                              the games with every value picked, a page at a time
//   #<platform or all>/search/<words>          the games whose name has them
//   #<platform>/game/<id>                      a game's sheet
//   #<platform>/stats                          the platform's figures (x/<platform>/stats.json)
// The texts are the page's (#x-strings, the catalog's x_ keys).
//
// This module (explore/): the page's texts and elements, and the small helpers every screen uses. The entry is
// explore/main.js; each other module is one screen or one concern.

export const $ = (id) => document.getElementById(id);
export const S = JSON.parse($("x-strings").textContent);
export const ROOT = document.body.dataset.root || "";
export const LANG = document.documentElement.lang || "en";
export const PLATFORMS = Object.keys(S._platforms);
export const STORES = {
  steam: (id) => `https://store.steampowered.com/app/${id}/`,
  ps: (id) => `https://store.playstation.com/concept/${id}`,
  xbox: (id) => `https://www.xbox.com/games/store/-/${id}`,
  gog: (id) => `https://www.gog.com/game/${id}`,
  epic: (id) => `https://store.epicgames.com/p/${id}`,
};
// A game's page at its store: GOG's wants the slug, not the number the games are keyed by.
export const storePage = (e) => {
  // PlayStation's entries are Wikidata items: their store page is the concept id the item names.
  if ((e.p === "ps4" || e.p === "ps5") && e.links && e.links.ps && /^\d+$/.test(e.links.ps[0] || "")) return STORES.ps(e.links.ps[0]);
  // An Xbox console's are too: its page is the product made for it.
  if ((e.p === "xboxone" || e.p === "xboxseries") && e.xbox && /^\w+$/.test(e.xbox[0])) return STORES.xbox(e.xbox[0]);
  const key = e.p === "gog" ? e.slug : e.id;
  return STORES[e.p] && key && /^[\w-]+$/.test(key) ? STORES[e.p](key) : null;
};
export const STORE_NAMES = { switch: "Nintendo Switch", steam: "Steam", ps: "PlayStation", ps_product: "PlayStation",
  ps4: "PlayStation 4", ps5: "PlayStation 5", "3ds": "Nintendo 3DS",
  xbox: "Xbox", gog: "GOG", epic: "Epic Games", msstore: "Microsoft Store (PC)", eaplay: "EA Play (PC)" };
export const status = $("x-status"), results = $("x-results"), sheet = $("x-sheet");
export const search = $("ks-q");       // the one search field of every screen (filterbar.js)
export const panel = $("x-browse"), facetBox = $("x-facets"), sortBox = $("x-sort");
export const more = $("x-more"), loadAll = $("x-loadall"), active = $("x-active"), foot = $("x-foot");
export const rtools = $("x-rtools"), filtersTitle = $("x-filters-title"), apply = $("x-apply");
export const scrim = $("x-scrim"), menu = $("x-menu");
// The filters stand in a column from 900px; below, they rise from the bottom of the screen on a button's press.
export const WIDE = window.matchMedia("(min-width: 56.25em)");
// Whether the visitor has not asked for less motion.
export const MOTION = window.matchMedia("(prefers-reduced-motion: no-preference)");
const cache = new Map();

export const t = (key, values) => {
  let s = S[key] || "";
  for (const [k, v] of Object.entries(values || {})) s = s.split(`{${k}}`).join(v);
  return s;
};
export const el = (tag, attrs, ...children) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") e.className = v; else if (k === "text") e.textContent = v; else e.setAttribute(k, v);
  }
  for (const c of children.flat()) if (c !== null && c !== undefined && c !== "") e.append(c);
  return e;
};
const nf = new Intl.NumberFormat(LANG);
export const num = (n) => nf.format(n);
export const fmt1 = new Intl.NumberFormat(LANG, { maximumFractionDigits: 1 });
export const countGames = (n) => (n === 1 ? t("x_count_one") : t("x_count", { n: num(n) }));
// Stores park a game without a date far in the future (9998-12-31, 9999-12-31): that is no date.
export const realDay = (n) => (n && n < 90000000 ? n : 0);
export const ymd = (n) => {
  if (!realDay(n)) return "";
  const s = String(n);
  const d = new Date(Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8)));
  return new Intl.DateTimeFormat(LANG, { dateStyle: "medium", timeZone: "UTC" }).format(d);
};
export const shard = (id, shards) => {
  let h = 0;
  for (const c of id) h = (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0;
  return h % shards;
};
// Most names are plain letters, which need no decomposing: 64,000 of them are folded for the sky's search.
// eslint-disable-next-line no-control-regex
const PLAIN = /^[\x00-\x7f]*$/;
export const fold = (s) => (PLAIN.test(s) ? s : s.normalize("NFD").replace(/[̀-ͯ]/g, "")).toLowerCase();
// A name for finding it, in any script: no accents, case nor signs, "and" for "&", a figure for a Roman one ("Final Fantasy
// VII"), as tools/alike.py's fold(). A name that is all signs stays as it is.
const ROMAN = { ii: 2, iii: 3, iv: 4, vi: 6, vii: 7, viii: 8, ix: 9, xi: 11, xii: 12, xiii: 13, xiv: 14, xv: 15, xvi: 16 };
export const keyOf = (s) => {
  const low = fold(s), bare = /[^a-z0-9 ]/.test(low) ? low.normalize("NFC").replace(/['’`™®©℠]/g, "").replace(/&/g, " and ").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim() : low.trim();
  return bare.replace(/(?<![^ ])[xvi]{2,4}(?![^ ])/g, (w) => ROMAN[w] || w) || low;
};
// The notions the data names once for every source (genres, themes, modes, perspectives, styles, moods,
// gameplay, content, access) have a
// name in the page's language and an icon (x_<letter>_<key>, #i-<letter>-<key>); the other
// values (series, studios, tags) are the sources' own words.
export const NOTION = { genres: "g", themes: "t", modes: "m", perspectives: "p", styles: "y", moods: "o", gameplay: "h", content: "c", access: "a", length: "len" };
export const labelOf = (kind, value) => (NOTION[kind] && S[`x_${NOTION[kind]}_${value}`]) || value;
export const SVG = "http://www.w3.org/2000/svg";
export function icon(id) {
  if (!id || !document.getElementById(id)) return null;
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("class", "ico");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  const use = document.createElementNS(SVG, "use");
  use.setAttribute("href", `#${id}`);
  svg.append(use);
  return svg;
}
export const iconOf = (kind, value) => icon(NOTION[kind] ? `i-${NOTION[kind]}-${value}` : null);
// What the game is, then who made it: the traits fall in two groups, a gap between them.
export const MAKERS_KINDS = new Set(["series", "developers", "publishers"]);
export const BROWSABLE = ["genres", "themes", "modes", "perspectives", "styles", "moods", "gameplay", "content", "access", "series", "developers", "publishers"];
export const chip = (kind, value, href) => el(href ? "a" : "span", href ? { class: "chip", href } : { class: "chip" }, iconOf(kind, value), labelOf(kind, value));

export async function get(path) {
  if (cache.has(path)) return cache.get(path);
  const p = fetch(ROOT + path).then((r) => {
    if (!r.ok) throw new Error(`${path}: ${r.status}`);
    return r.json();
  });
  cache.set(path, p);
  p.catch(() => cache.delete(path));
  return p;
}
