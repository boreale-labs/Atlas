// What the visitor keeps in this browser (favourites, lists, recent, compared), the heart, sharing and comparing.
import { toast } from "./chrome.js";
import { $, PLATFORMS, ROOT, el, icon, num, t } from "./core.js";
import { calm } from "./home.js";
import { gameHref } from "./platforms.js";
import { go, route } from "./router.js";

// Favourites: games marked with a heart, kept in this browser only (a key "<platform>/<id>", or "u/<Wikidata item>"
// for a game on several platforms, and its name).
const FAVS = "atlas-favs";
export const favs = () => {
  try {
    const list = JSON.parse(localStorage.getItem(FAVS) || "[]");
    // A status and a note (`s`, `n`) were kept on a favourite until 2026-11; they are dropped as the list is read, so the next write clears them (remove this with the next release).
    return Array.isArray(list) ? list.filter((f) => f && typeof f.k === "string" && f.k.includes("/")).map(({ s, n, ...f }) => f) : [];
  } catch (e) { return []; }
};
// Lists of its own (a name each, 12 at most): a favourite carries the name of the one it is in (`l`), none for the first.
const LISTS = "atlas-lists";
export const listNames = () => {
  try {
    const l = JSON.parse(localStorage.getItem(LISTS) || "[]");
    return Array.isArray(l) ? [...new Set(l.filter((x) => typeof x === "string" && x && x.length <= 24))].slice(0, 12) : [];
  } catch (e) { return []; }
};
export const keepLists = (l) => { try { localStorage.setItem(LISTS, JSON.stringify(l.slice(0, 12))); } catch (e) { /* not kept */ } };
export const keepFavs = (list) => { try { localStorage.setItem(FAVS, JSON.stringify(list.slice(-60))); } catch (e) { /* no storage: nothing kept */ } };
// A shared list in the address (`?share=`): [key, name] pairs as JSON, in base64 the address allows (- and _ for + and /,
// no padding). Read back, what is not a game of a platform the data has is left out (60 at most); a code that is no list
// gives none.
export function encodeShare(list) {
  return btoa(unescape(encodeURIComponent(JSON.stringify(list.map((f) => [f.k, f.name || ""]))))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function decodeShare(code) {
  try {
    const json = decodeURIComponent(escape(atob(code.replace(/-/g, "+").replace(/_/g, "/"))));
    return JSON.parse(json).filter((g) => Array.isArray(g) && typeof g[0] === "string" && /^(u|[a-z0-9-]+)\/[^/\s]+$/.test(g[0]) && (g[0].startsWith("u/") || PLATFORMS.includes(g[0].split("/")[0])))
      .slice(0, 60).map(([k, name]) => ({ k, name: typeof name === "string" ? name.slice(0, 120) : "" }));
  } catch (e) { return []; /* not a list */ }
}
// The list in the address (names and keys, 60 at most), read by whoever opens it: nothing is sent anywhere.
export function listSharer(list, attrs) {
  const b = el("button", { type: "button", ...attrs, text: t("x_fav_share") });
  b.addEventListener("click", async () => {
    const url = `${location.origin}${location.pathname}#all/favorites?share=${encodeShare(list)}`;
    try {
      if (navigator.share) await navigator.share({ title: t("x_place_mine"), url });
      else { await navigator.clipboard.writeText(url); b.textContent = t("x_link_copied"); setTimeout(() => { b.textContent = t("x_fav_share"); }, 1800); }
    } catch (e) { /* cancelled */ }
  });
  return b;
}
// Someone else's list, joined to the visitor's own; `joined()` once it is.
export function listJoiner(code, joined) {
  const b = el("button", { type: "button", text: t("x_fav_shared_add") });
  b.addEventListener("click", () => {
    const list = favs(), have = new Set(list.map((f) => f.k));
    keepFavs(list.concat(decodeShare(code).filter((f) => !have.has(f.k))));
    countFavs();
    joined();
  });
  return b;
}
// The sheets opened last (this browser only): offered when the search box is focused and empty.
const RECENT = "atlas-recent";
export const recents = () => {
  try {
    const list = JSON.parse(localStorage.getItem(RECENT) || "[]");
    return Array.isArray(list) ? list.filter((f) => f && typeof f.k === "string" && f.k.includes("/")) : [];
  } catch (e) { return []; }
};
const sheetKey = (m, es) => (es.length > 1 ? (m.qid ? `u/${m.qid}` : "") : `${es[0].p}/${es[0].id}`);
// The picture a sheet's card can be drawn with later, with nothing fetched for it (tileOrigin): Steam's header of the game
// ("s<app>"), else IGDB's cover ("i<id>"), kept beside a viewed or favourite game's name; "" when the sheet has neither.
function picRefOf(es) {
  const steamApp = es.find((e) => e.p === "steam" && /^\d+$/.test(String(e.id)));
  if (steamApp) return `s${steamApp.id}`;
  const cover = es.find((e) => /^\w+$/.test(e.igdb_cover || ""));
  return cover ? `i${cover.igdb_cover}` : "";
}
export const picOf = (f) => (typeof f.pic === "string" && /^[si]\w{1,40}$/.test(f.pic) ? f.pic : "");
export function noteRecent(m, es) {
  const k = sheetKey(m, es);
  if (!k) return;
  try { localStorage.setItem(RECENT, JSON.stringify(recents().filter((r) => r.k !== k).concat({ k, name: m.name || m.id || "", pic: picRefOf(es) }).slice(-12))); } catch (e) { /* not kept */ }
}
export const favHref = (k) => { const at = k.indexOf("/"); return gameHref(k.slice(0, at), k.slice(at + 1)); };
const favButton = $("x-fav");
export const countFavs = () => {
  const n = favs().length;
  favButton.replaceChildren(t("x_favorites"), n ? el("span", { class: "n", text: num(n) }) : "");
  for (const b of document.querySelectorAll("[data-favs]")) b.textContent = n ? num(n) : "";
};
export function heart(m, es) {
  const k = sheetKey(m, es);
  if (!k) return null;
  const b = el("button", { type: "button", class: "fav fab" }, icon("i-ui-heart"));
  const sync = () => { if (b.isConnected) draw(); else document.removeEventListener("atlas-favs", sync); };
  document.addEventListener("atlas-favs", sync);
  const draw = () => {
    const on = favs().some((f) => f.k === k), label = t(on ? "x_fav_remove" : "x_fav_add");
    b.classList.toggle("on", on);
        b.title = label;
    b.setAttribute("aria-label", label);
  };
  b.addEventListener("click", () => {
    const before = favs(), had = before.some((f) => f.k === k), name = m.name || m.id || "";
    keepFavs(had ? before.filter((f) => f.k !== k) : before.concat({ k, name, pic: picRefOf(es) }));
    draw();
    countFavs();
    if (!had && !calm()) { b.classList.remove("pulse"); void b.offsetWidth; b.classList.add("pulse"); }
    toast(t(had ? "x_fav_removed" : "x_fav_added", { name }), () => { keepFavs(before); draw(); countFavs(); document.dispatchEvent(new Event("atlas-favs")); });
  });
  draw();
  return b;
}

// The sheet's address, shared: the system's sheet where there is one (a phone), else copied; the button says so.
export function share(m) {
  const b = el("button", { type: "button", class: "share fab", "aria-label": t("x_share"), title: t("x_share") }, icon("i-ui-share-2"));
  let timer = 0;
  // A game with a page of its own (tools/game_pages.py) is shared by it: chats and social sites show its picture.
  const link = m.page && /^Q\d+$/.test(m.qid || "") ? new URL(`${ROOT}g/${m.qid}/`, location.href).href : "";
  b.addEventListener("click", async () => {
    const url = link || location.href;
    try {
      if (navigator.share) { await navigator.share({ title: m.name || "", url }); return; }
      await navigator.clipboard.writeText(url);
      b.title = t("x_link_copied");
      b.classList.add("done");
      clearTimeout(timer);
      timer = setTimeout(() => { b.classList.remove("done"); b.title = t("x_share"); }, 1800);
    } catch (e) { /* cancelled, or no clipboard: nothing to say */ }
  });
  return b;
}

// The games picked to compare (this browser only, three at most, what the compare view shows): the button of a sheet
// adds or takes off its game and counts them; from two, its message opens the comparison. Favorites' boxes share it.
export const CMP = "atlas-compare", CMP_MAX = 3;
export const compared = () => {
  try {
    const l = JSON.parse(localStorage.getItem(CMP) || "[]");
    return Array.isArray(l) ? l.filter((f) => f && typeof f.k === "string" && f.k.includes("/")).slice(0, CMP_MAX) : [];
  } catch (e) { return []; }
};
export const keepCompared = (l) => {
  try { localStorage.setItem(CMP, JSON.stringify(l.slice(0, CMP_MAX))); } catch (e) { /* no storage: nothing kept */ }
  document.dispatchEvent(new Event("atlas-compare"));
};
const compareHref = (l) => `#${route().platform}/compare?${new URLSearchParams(l.map((f) => ["g", f.k]))}`;
export function comparer(m, es) {
  const k = sheetKey(m, es);
  if (!k) return null;
  const count = el("span", { class: "n" });
  const b = el("button", { type: "button", class: "cmp fab" }, icon("i-ui-git-compare-arrows"), count);
  const draw = () => {
    const l = compared(), on = l.some((f) => f.k === k), label = t(on ? "x_cmp_remove" : "x_cmp_add");
    b.setAttribute("aria-pressed", String(on));
    count.textContent = l.length ? num(l.length) : "";
    b.title = label;
    b.setAttribute("aria-label", l.length ? `${label} (${num(l.length)})` : label);
  };
  const sync = () => { if (b.isConnected) draw(); else document.removeEventListener("atlas-compare", sync); };
  document.addEventListener("atlas-compare", sync);
  b.addEventListener("click", () => {
    const before = compared(), had = before.some((f) => f.k === k), name = m.name || m.id || "";
    if (!had && before.length >= CMP_MAX) {
      toast(t("x_cmp_full", { n: num(CMP_MAX) }), () => go(compareHref(before)), t("x_compare_n", { n: num(before.length) }));
      return;
    }
    const after = had ? before.filter((f) => f.k !== k) : before.concat({ k, name });
    keepCompared(after);
    if (!had && !calm()) { b.classList.remove("pulse"); void b.offsetWidth; b.classList.add("pulse"); }
    if (!had && after.length >= 2) toast(t("x_cmp_added", { name, n: num(after.length) }), () => go(compareHref(after)), t("x_compare_n", { n: num(after.length) }));
    else toast(t(had ? "x_cmp_removed" : "x_cmp_added", { name, n: num(after.length) }), () => keepCompared(before));
  });
  draw();
  return b;
}
