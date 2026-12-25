// A game as a tile, a card or a row, what is drawn on them (trend, critics, score, bars), their entrance, the lean
// toward the pointer and a click on a result. It imports none of the screens, which all draw with it: whichever is
// loaded first, it is ready before them.
import { LANG, MOTION, NOTION, el, icon, iconOf, labelOf, num, results, t } from "./core.js";
import { drawnTile, namedCover } from "./land.js";
import { STORE_PICTURES, cover, proxied, tileOrigins } from "./media.js";

// The list a sheet was opened from (sheetnav.js), and the picture that grows into the sheet's (show.js).
export const TRAIL = "atlas-trail";
export let flying = null;
export const setFlying = (v) => { flying = v; };

export function nameOf(id, name, platform) {
  return name ? el("span", { class: "name", text: name })
    : el("span", { class: "name none" }, el("code", { text: id }), el("small", { text: t("x_no_name") }));
}

// A tile for a game: Steam's header where the id is a Steam app's (a fixed name on the store's server, through
// wsrv.nl), else a cover drawn by the page. No sheet is fetched for it: a shard of sheets is some 160 kB.
// The other platforms' rows may name a picture (tools/site_data.py `picture()`): "s<app>" Steam's header of the
// same game, "i<id>" IGDB's cover (vertical: its top kept), "g<name>" GOG's own cover.
export function tileOrigin(kind, ref, pic) {
  if (kind === "steam" && /^\d+$/.test(ref)) return STORE_PICTURES.steam(ref, "header.jpg");
  const k = (pic || "")[0], n = (pic || "").slice(1);
  if (k === "s" && /^\d+$/.test(n)) return STORE_PICTURES.steam(n, "header.jpg");
  if (k === "i" && /^\w+$/.test(n)) return `https://images.igdb.com/igdb/image/upload/t_cover_big/${n}.jpg`;
  if (k === "g" && /^[\w.]+$/.test(n)) return STORE_PICTURES.gog(ref, n);
  return null;
}

export function tile(kind, ref, name, pic) {
  const cls = "tile";
  const draw = () => drawnTile({ id: ref, name }, cls);
  const origin = tileOrigin(kind, ref, pic);
  if (!origin) return draw();
  const [w, h] = [320, 150];
  const img = el("img", { src: proxied(origin, w, h) + (pic && pic[0] === "i" ? "&a=top" : ""), alt: "", loading: "lazy", decoding: "async",
    referrerpolicy: "no-referrer", width: String(w), height: String(h), "data-o": origin, "data-top": pic && pic[0] === "i" ? "1" : null });
  const figure = el("figure", { class: `cover ${cls}` }, img);
  img.addEventListener("error", () => figure.replaceWith(draw()));
  return figure;
}

export let cards = false;           // lists as cards with a picture rather than rows (kept in the browser)
export const setCards = (v) => { cards = v; };
try { cards = localStorage.getItem("atlas-cards") === "1"; } catch (e) { /* no storage: rows */ }

// A game as a card: its picture, its name, its figures.
// `extra`: { shared: ["g:farm", …] the notions it has in common with the sheet's game, badge: the platform's name }.
const INV = Object.fromEntries(Object.entries(NOTION).map(([k, v]) => [v, k]));
function sharedLine(shared) {
  const items = (shared || []).map((x) => {
    const at = x.indexOf(":"), kind = INV[x.slice(0, at)], value = x.slice(at + 1);
    return kind ? el("span", { class: "mini" }, iconOf(kind, value), labelOf(kind, value)) : null;
  }).filter(Boolean);
  return items.length ? el("span", { class: "shared", role: "group", "aria-label": t("x_in_common") }, ...items) : null;
}
export function card(href, kind, ref, name, meta, pic, extra) {
  const e = extra || {};
  return el("a", { class: "card", href }, tile(kind, ref, name, pic),
    e.badge ? el("span", { class: "pbadge", text: e.badge }) : null, sharedLine(e.shared),
    nameOf(ref, name), el("span", { class: "meta" }, ...meta));
}

// A game as a line of a list, the same on every screen: its cover, its name with a line about it, and at the end what it
// is there for. `i`: its star, when it has one.
export const line = (href, cov, name, about, end = [], i = null) => el("a", { class: "ks-row", href, "data-i": i === null ? null : String(i) }, cov,
  el("span", { class: "ks-t" }, typeof name === "string" ? el("span", { class: "name", text: name }) : name, about ? el("small", { text: about }) : null), ...end);
// The same in a screen's list, as a line or, when the visitor asked for pictures, as its cover on a wall.
export const listed = (href, cov, said, about, figure, i = null) => el("li", {}, cards
  ? el("a", { class: "ks-wall", href, "data-i": i === null ? null : String(i) }, cov, el("span", { class: "ks-t" }, said, about ? el("small", { text: about }) : null), figure) : line(href, cov, said, about, [figure], i));
export function row(platform, id, name, { about = "", figure = null, pic = "" }) {
  return listed(`#${platform}/game/${encodeURIComponent(id)}`, cover(tileOrigins(platform, id, pic), () => namedCover(id, name || id)), nameOf(id, name, platform), about, figure);
}
// The figure at the end of a line: what the list is sorted by.
const FIGURES = { popular: "x_score", atlas: "x_atlas_score", trending: "x_trend", critics: "x_critics", year: "x_release" };
export const figureOf = (kind, v) => (kind === "trending" ? el("span", { class: "ks-n up", title: t("x_trend") }, icon("i-ui-arrow-up"), `${num(v)} %`)
  : el("span", { class: "ks-n", title: t(FIGURES[kind]) }, kind === "year" ? String(v) : num(v)));

export function trend(v) {
  if (!v) return null;
  return el("span", { class: v > 0 ? "trend up" : "trend down", title: t("x_trend") },
    icon(v > 0 ? "i-ui-arrow-up" : "i-ui-arrow-down"), `${num(Math.abs(v))} %`);
}

// The critics' average as a badge, its colour from its value.
export function crit(v) {
  return v ? el("span", { class: `crit ${v >= 85 ? "high" : v >= 70 ? "mid" : "low"}`, title: t("x_critics_help") }, el("small", { text: t("x_critics") }), String(v)) : null;
}

export function score(v) {
  return el("span", { class: "score", title: t("x_score") }, el("span", { class: "bar" }, el("i", { "data-w": String(v) })), String(v));
}

// Bars drawn without style attributes (the Content-Security-Policy): a
// width from data-w, set by script, which the CSP allows.
// Set two frames after the bars are in the page, so they grow from nothing (explorer.css's transition; none when the
// visitor asks for less motion).
export function bars(root) {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    for (const i of root.querySelectorAll("i[data-w]")) i.style.width = `${Math.max(2, Math.min(100, +i.dataset.w))}%`;
  }));
  stagger(root);
}

// The first rows of a list come in one after the other (a delay each, as a custom property the CSP allows).
function stagger(root) {
  const items = root.matches && root.matches(".results") ? root.children : [];
  for (let i = 0; i < Math.min(items.length, 40); i++) items[i].style.setProperty("--i", String(i));
}

// A figure counts up to its value (the value at once when the visitor asks for less motion).
export function countUp(root) {
  for (const e of root.querySelectorAll("[data-count]")) {
    const to = +e.dataset.count, digits = +(e.dataset.digits || 0);
    const fmt = new Intl.NumberFormat(LANG, { minimumFractionDigits: digits, maximumFractionDigits: digits });
    if (!MOTION.matches) { e.textContent = fmt.format(to); continue; }
    const start = performance.now(), span = 900;
    const step = (now) => {
      const k = Math.min(1, (now - start) / span), eased = 1 - Math.pow(1 - k, 3);
      e.textContent = fmt.format(to * eased);
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
}

// A sheet's or the figures' sections rise into view as they are scrolled to (with motion only).
const seen = "IntersectionObserver" in window ? new IntersectionObserver((entries) => {
  for (const en of entries) if (en.isIntersecting) { en.target.classList.add("seen"); seen.unobserve(en.target); }
}, { rootMargin: "0px 0px -8% 0px" }) : null;
export function reveal(root) {
  if (!seen || !MOTION.matches) return;
  for (const e of root.querySelectorAll(":scope section, :scope .cols > * > section")) { e.classList.add("unveil"); seen.observe(e); }
}
// A card or a platform's tile leans toward the pointer and catches a glint of light (a fine pointer that hovers, and
// only for visitors who have not asked for less motion): the custom properties are read by explorer.css.
const FINE = window.matchMedia("(hover: hover) and (pointer: fine)");
document.addEventListener("pointermove", (e) => {
  if (!MOTION.matches || !FINE.matches || !e.target.closest) return;
  const c = e.target.closest(".cardgrid a.card, .byplat li.plat");
  if (!c) return;
  const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
  const k = c.matches(".plat") ? 3 : 7;
  c.style.setProperty("--ry", `${((x - 0.5) * 2 * k).toFixed(2)}deg`);
  c.style.setProperty("--rx", `${((0.5 - y) * 2 * k).toFixed(2)}deg`);
  c.style.setProperty("--mx", `${(x * 100).toFixed(1)}%`);
  c.style.setProperty("--my", `${(y * 100).toFixed(1)}%`);
});
document.addEventListener("pointerout", (e) => {
  const c = e.target.closest && e.target.closest(".cardgrid a.card, .byplat li.plat");
  if (c && !c.contains(e.relatedTarget)) for (const v of ["--rx", "--ry", "--mx", "--my"]) c.style.removeProperty(v);
});

// A game pressed in a list: its picture grows into the sheet's, and the list is kept for the sheet's pager and the way
// back (sheetnav.js). `links`: the list's, in order; `pic`: the picture that flies.
const SHEET_LINK = /^#(game|[\w-]+\/game)\//;
export function depart(links, pic, n) {
  const rows = links.slice(0, 400).map((x) => [x.getAttribute("href"), ((x.querySelector(".name") || x).textContent || "").trim()]);
  if (pic && document.startViewTransition) { pic.style.setProperty("view-transition-name", "game-pic"); setFlying(pic); }
  try { sessionStorage.setItem(TRAIL, JSON.stringify({ hash: location.hash, y: Math.round(window.scrollY), n, rows })); } catch (err) { /* no storage: no trail */ }
}
export const plainClick = (e, a) => a && !(e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey) && SHEET_LINK.test(a.getAttribute("href"));
results.addEventListener("click", (e) => {
  const a = e.target.closest && e.target.closest("a[href^='#']");
  if (!plainClick(e, a)) return;
  depart([...results.querySelectorAll("a[href^='#']")].filter((x) => SHEET_LINK.test(x.getAttribute("href"))), a.querySelector(".g-cov, figure, img"), results.children.length);
});
