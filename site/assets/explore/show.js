// Which view the address asks for and its drawing: the saved views, show() and render().
import { B, V, address, browse, restore, setRestore } from "./browse.js";
import { fromAll, pickerOpen, setFromAll, syncPlatform } from "./controls.js";
import { $, el, results, rtools, search, sheet, t } from "./core.js";
import { compareView, favoritesView } from "./favorites.js";
import { game, unified } from "./game.js";
import { homeView, list, roulette } from "./home.js";
import { playView } from "./play.js";
import { openLink } from "./links.js";
import { pathBox, pathView } from "./path.js";
import { from, go, pressed, route, setStatus } from "./router.js";
import { find, findAll } from "./search.js";
import { leaveSky, skyView } from "./skyhome.js";
import { trail } from "./sheetnav.js";
import { playBox, statsBox, statsView, tipBox } from "./stats.js";
import { MOTION, cards, setCards } from "./tiles.js";

// Saved views: a name for a list's filters and sort, kept in this browser only (nothing leaves it).
const VIEWS = "atlas-views";
const savedViews = () => {
  try {
    const list = JSON.parse(localStorage.getItem(VIEWS) || "[]");
    return Array.isArray(list) ? list.filter((v) => v && typeof v.name === "string" && typeof v.p === "string" && typeof v.q === "string") : [];
  } catch (e) { return []; }
};
const keepViews = (list) => { try { localStorage.setItem(VIEWS, JSON.stringify(list.slice(-50))); } catch (e) { /* no storage: nothing kept */ } };
export function renderSaved() {
  const box = $("x-saved"), ul = box.querySelector("ul");
  const mine = savedViews().filter((v) => B && v.p === B.platform);
  ul.replaceChildren(...mine.map((v) => {
    const remove = el("button", { type: "button", class: "x", "aria-label": t("x_remove_view", { name: v.name }), text: "×" });
    remove.addEventListener("click", () => {
      keepViews(savedViews().filter((w) => !(w.p === v.p && w.q === v.q && w.name === v.name)));
      renderSaved();
    });
    return el("li", {}, el("a", { class: "chip", href: `#${v.p}/browse${v.q ? `?${v.q}` : ""}`, text: v.name }), remove);
  }));
  box.hidden = !mine.length;
}
$("x-save").addEventListener("click", () => {
  if (!B) return;
  const name = (window.prompt(t("x_view_name")) || "").trim().slice(0, 60);
  if (!name) return;
  const q = address().split("?")[1] || "";
  keepViews(savedViews().filter((v) => !(v.p === B.platform && v.name === name)).concat({ name, p: B.platform, q }));
  renderSaved();
});
$("x-random").addEventListener("click", () => {
  if (!(B && V && V.ids.length)) return;
  const pick = B.rows[V.ids[Math.floor(Math.random() * V.ids.length)]];
  const others = Array.from({ length: 13 }, () => B.rows[V.ids[Math.floor(Math.random() * V.ids.length)]][1]);
  const platform = B.platform;
  roulette(others, pick[1], () => go(`#${platform}/game/${encodeURIComponent(pick[0])}`));
});

// From a list to a game's sheet, the picture pressed grows into the sheet's (View Transitions, for visitors who have
// not asked for less motion); elsewhere the page changes as ever.
export let flying = null;
export const setFlying = (v) => { flying = v; };
export async function show() {
  const { view } = route(), toSheet = view === "game" || view === "ugame";
  if (!flying || !toSheet || !document.startViewTransition || !MOTION.matches) { flying = null; return render(); }
  const pic = flying;
  flying = null;
  const move = document.startViewTransition(async () => {
    await render();
    pic.style.removeProperty("view-transition-name");
    const target = sheet.querySelector(".g-who .g-cov");
    if (target) target.style.setProperty("view-transition-name", "game-pic");
  });
  move.finished.finally(() => { const t2 = sheet.querySelector("[style*='game-pic']"); if (t2) t2.style.removeProperty("view-transition-name"); });
}

const heading = document.querySelector(".hero-inner h1") || el("h1"), siteTitle = heading.textContent, tabTitle = document.title;
export async function render() {
  const { platform, view, place, arg, query } = route(), home = $("x-home");
  document.title = tabTitle;      // a sheet puts its game's name there (sheet.js)
  // On a sheet the page's own heading folds to a line: the sheet is what is read.
  document.body.classList.toggle("x-on-sheet", view === "game" || view === "ugame" || view === "compare");
  // A game's sheet is the whole page: the header and the controls leave it to the game (sheet.css).
  document.body.classList.toggle("x-game", view === "game" || view === "ugame");
  // The first page of all the platforms opens on the sky (skyhome.js, sky.css).
  const onSky = view === "home" && platform === "all";
  if (!onSky) leaveSky();
  // From one place of the sky to another, what is under it stays.
  const stays = onSky && document.body.classList.contains("x-sky") && !home.hidden && home.dataset.platform === "all";
  document.body.classList.toggle("x-sky", onSky);
  // The figures and the games to play are pages of their own: their name for a title, a platform to pick, no list.
  const own = view === "stats" || view === "play" || view === "path", title = view === "path" ? "x_pa_title" : `x_${view}`;
  document.body.classList.toggle("x-way", view === "path");
  document.body.classList.toggle("x-own", own);
  heading.textContent = own ? t(title) : siteTitle;
  if (view === "path") document.title = `${t(title)} · Atlas`;
  for (const a of document.querySelectorAll(".top a[href*='#all/']")) {
    if (own && a.getAttribute("href").endsWith(`#all/${view}`)) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  }
  if (view === "compare") sheet.classList.remove("g-sheet");
  const tr = trail();
  setRestore(tr && tr.hash === location.hash && !["game", "ugame", "compare", "favorites"].includes(view) ? tr : null);
  statsBox.hidden = view !== "stats";
  playBox.hidden = view !== "play";
  pathBox.hidden = view !== "path";
  if (!stays) home.hidden = true;
  tipBox.hidden = true;
  if (view !== "searchall") setFromAll(false);
  else if (!from) setFromAll(true);          // straight from the project page's search: no platform was looked at
  pressed("x-platforms", "platform", platform);
  syncPlatform(fromAll ? "all" : platform);
  pickerOpen(false);
  // One control for the platform: when the picker already says "All platforms" the scope pill would say it twice.
  $("x-search-all").hidden = platform === "all" || fromAll;
  $("x-search-all").setAttribute("aria-pressed", String(view === "searchall"));
  for (const a of document.querySelectorAll("#x-bottom [data-go]")) {
    if (a.tagName === "A") a.setAttribute("href", `#${a.dataset.go === "favorites" ? "all" : platform}/${a.dataset.go}`);
    const on = a.dataset.go === view || (a.dataset.go === "search" && (view === "search" || view === "searchall"));
    if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  }
  rtools.hidden = !["browse", "popular", "trending", "upcoming", "search", "searchall"].includes(view);
  // The first three of a ranking carry a trophy (explorer.css): a list that says "best" (best known, trending, or Browse
  // sorted by a measure), not one sorted by name or date, nor a search.
  results.classList.toggle("podium", view === "popular" || view === "trending"
    || (view === "browse" && ["popular", "atlas", "trending", "critics"].includes(query.get("sort") || "popular")));
  try {
    if (onSky) { skyView(query, place); if (!stays) await homeView(platform); }
    else if (view === "home") await homeView(platform);
    else if (view === "browse") await browse(platform, query);
    else if (view === "ugame") await unified(arg, query);
    else if (view === "game") await game(platform, arg, query);
    else if (view === "stats") await statsView(platform);
    else if (view === "play") await playView(platform);
    else if (view === "path") await pathView(query);
    else if (view === "favorites") await favoritesView(query);
    else if (view === "compare") await compareView(query);
    else if ((view === "searchall" || view === "search") && await openLink(arg)) return;
    else if (view === "searchall") { if (search.value !== arg) search.value = arg; await findAll(arg); }
    else if (view === "search") { if (search.value !== arg) search.value = arg; await find(platform, arg); }
    else await list(platform, view);
    // Back to a list a sheet was opened from: where it was scrolled.
    if (restore) { const y = restore.y; requestAnimationFrame(() => window.scrollTo(0, y)); }
  } catch (e) {
    setStatus(t("x_error"));
    // Shown to the visitor, and reported as well: in the console, and to the site check's browser, which fails on it.
    // A moment later: Firefox cuts the files being read when the visitor leaves the page, which is no fault, and the
    // wait goes away with the page. Under half a second, which the site check waits for once the network is quiet.
    if (typeof reportError === "function") setTimeout(reportError, 300, e);
  }
}

const layout = document.getElementById("x-layout");
function syncLayout() {
  results.classList.toggle("cards", cards);
  layout.setAttribute("aria-pressed", String(cards));
  layout.querySelector("use").setAttribute("href", cards ? "#i-ui-list" : "#i-ui-layout-grid");
  const label = t(cards ? "x_as_list" : "x_as_cards");
  layout.title = label;
  layout.setAttribute("aria-label", label);
}
layout.addEventListener("click", () => {
  setCards(!cards);
  try { localStorage.setItem("atlas-cards", cards ? "1" : "0"); } catch (e) { /* not kept */ }
  syncLayout();
  show();
});
syncLayout();

document.getElementById("x-platforms").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-platform]");
  if (!b) return;
  const { view } = route();
  const keep = b.dataset.platform === "all" || view === "game" || view === "ugame" || view === "search" || view === "searchall" ? "home" : view;
  go(`#${b.dataset.platform}/${keep}`);
});
document.getElementById("x-views").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-view]");
  if (!b) return;
  search.value = "";
  go(`#${b.dataset.view === "favorites" ? "all" : route().platform}/${b.dataset.view}`);
});
