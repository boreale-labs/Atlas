// Which view the address asks for and its drawing: the saved views, show() and render().
import { B, V, address, browse, restore, setRestore } from "./browse.js";
import { openBand } from "./band.js";
import { $, MOTION, el, results, rtools, sheet, t } from "./core.js";
import { compareView, favoritesView } from "./favorites.js";
import { game, unified } from "./game.js";
import { roulette } from "./home.js";
import { openLink } from "./links.js";
import { pathBox, pathView } from "./path.js";
import { go, route, setStatus } from "./router.js";
import { findNames } from "./search.js";
import { leaveSky, skyView } from "./skyhome.js";
import { onStage } from "./stage.js";
import { trail } from "./sheetnav.js";
import { cards, flying, setCards, setFlying } from "./tiles.js";

// The figures, the games to play and the releases are loaded when they are first opened: their places are here.
export const statsBox = $("x-stats"), playBox = $("x-play"), releasesBox = $("x-releases"), tipBox = $("x-tip");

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
$("x-random").addEventListener("click", async () => {
  if (!(B && V && V.ids.length)) return;
  window.borealeCount?.("random", "browse");
  const b = B, [one, ...others] = Array.from({ length: 14 }, () => V.ids[Math.floor(Math.random() * V.ids.length)]);
  try { await b.names([one, ...others]); } catch (e) { setStatus(t("x_error")); return; }
  roulette(others.map(b.nameOf), b.nameOf(one), () => go(b.hrefOf(one)));
});

// From a list to a game's sheet, the picture pressed grows into the sheet's (View Transitions, for visitors who have
// not asked for less motion); elsewhere the page changes as ever.
export async function show() {
  const { view } = route(), toSheet = view === "game" || view === "ugame";
  if (!flying || !toSheet || !document.startViewTransition || !MOTION.matches) { setFlying(null); return render(); }
  const pic = flying;
  setFlying(null);
  const move = document.startViewTransition(async () => {
    await render();
    pic.style.removeProperty("view-transition-name");
    const target = sheet.querySelector(".g-who .g-cov");
    if (target) target.style.setProperty("view-transition-name", "game-pic");
  });
  move.finished.finally(() => { const t2 = sheet.querySelector("[style*='game-pic']"); if (t2) t2.style.removeProperty("view-transition-name"); });
}

const tabTitle = document.title;
export async function render() {
  const { platform, view, place, arg, query } = route(), home = $("x-home"), { classList } = document.body;
  document.title = tabTitle;      // a sheet puts its game's name there (sheet.js), a list its own (band.js)
  // A game's sheet is the whole page: the head leaves it to the game (sheet.css). The first page has the scene whole, the
  // other screens have it as a band (sky.css).
  const onSheet = view === "game" || view === "ugame", onSky = view === "home";
  classList.toggle("x-game", onSheet);
  classList.toggle("x-sky", onSky);
  classList.toggle("x-band", !onSky && !onSheet);
  if (!onSky) leaveSky();
  if (onSheet) onStage(null);
  const asked = onSheet || onSky ? null : openBand({ view, platform, query, arg });
  for (const a of document.querySelectorAll(".top a[href*='#all/']")) {
    if (a.getAttribute("href").endsWith(`#all/${view.replace(/all$/, "")}`)) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  }
  if (view === "compare") sheet.classList.remove("g-sheet");
  const tr = trail();
  setRestore(tr && tr.hash === location.hash && !["game", "ugame", "compare", "favorites"].includes(view) ? tr : null);
  statsBox.hidden = !view.startsWith("stats");
  playBox.hidden = view !== "playall";
  releasesBox.hidden = view !== "releases";
  pathBox.hidden = view !== "path";
  if (!onSky) home.hidden = true;
  tipBox.hidden = true;
  rtools.hidden = !["browse", "browseall", "search", "searchall"].includes(view);
  // Each screen counts as a page: an address that changes after its "#" is not seen by the tracker (atlasSeen(), site.js).
  window.umami?.track();
  try {
    if (onSky) skyView(query, place);
    else if (view === "browse" || view === "browseall") await browse(view === "browse" ? platform : "all", query);
    else if (view === "ugame") await unified(arg, query);
    else if (view === "game") await game(platform, arg, query);
    else if (view === "stats" || view === "statsall") await (await import("./stats.js")).statsView(view === "stats" ? platform : "", query);
    else if (view === "playall") await (await import("./play.js")).playView(query);
    else if (view === "releases") await (await import("./releases.js")).releasesView(query);
    else if (view === "path") await pathView(query);
    else if (view === "favorites") await favoritesView(query);
    else if (view === "compare") await compareView(query);
    else if (await openLink(arg)) return;
    else await findNames(asked);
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
  window.borealeCount?.("layout", cards ? "cards" : "list");
  try { localStorage.setItem("atlas-cards", cards ? "1" : "0"); } catch (e) { /* not kept */ }
  syncLayout();
  show();
});
syncLayout();
