// The router's base: where a view came from, the address of each view, the status line and the empty state.
import { $, PLATFORMS, S, el, foot, results, status, t } from "./core.js";
import { show } from "./show.js";
import { cards } from "./tiles.js";

// The address, read and written.
// An empty address opens the first page of all the platforms: no platform is kept between visits.
const HOME_KEY = "atlas-platform";
// The key an earlier version kept the last platform in is taken away once, for the visitors who still have it (this
// line goes after 2026-12-31: plans/atlas/suivi.md of the workbench).
try { localStorage.removeItem(HOME_KEY); } catch (e) { /* no storage */ }
// The platform the views that need one show when "all" is where the visitor is: the one looked at last in this visit,
// at first the first of FIRST_VISIT the data has (Steam, Switch, PS5, Xbox, GOG) when the data has no "all" page.
export const FIRST_VISIT = ["steam", "switch", "ps5", "xbox", "gog"];
let lastReal = FIRST_VISIT.find((p) => PLATFORMS.includes(p)) || PLATFORMS[0];
export let from = "";               // the platform last shown, which a sheet of all a game's platforms goes back to ("" before any)
export const setFrom = (v) => { from = v; };
// The sky's places by their address (`#all/<view>`): the favourites, and a list of them someone shared, are one.
export const PLACES = { home: "all", trending: "week", upcoming: "soon", favorites: "mine" };
export function route() {
  const raw = location.hash.slice(1), q = raw.indexOf("?");
  const parts = decodeURIComponent(q < 0 ? raw : raw.slice(0, q)).split("/");
  const query = new URLSearchParams(q < 0 ? "" : raw.slice(q + 1));
  if (parts[0] === "all" && parts[1] === "search") return { platform: from || lastReal, view: "searchall", arg: parts.slice(2).join("/"), query };
  if (parts[0] === "all" && parts[1] === "path") return { platform: from || lastReal, view: "path", arg: "", query };
  if (parts[0] === "game" && parts[1]) return { platform: from || lastReal, view: "ugame", arg: parts.slice(1).join("/"), query };
  // The first page of all the platforms: its own address, and what an empty one opens when that was the last.
  if (S._all && ((parts[0] === "all" && (!parts[1] || parts[1] === "home")) || (!PLATFORMS.includes(parts[0]) && parts[0] !== "all"))) {
    return { platform: "all", view: "home", place: "all", arg: "", query };
  }
  if (S._all && Object.hasOwn(PLACES, parts[1] || "") && (parts[0] === "all" || (parts[1] === "favorites" && query.has("share")))) {
    return { platform: "all", view: "home", place: PLACES[parts[1]], arg: "", query };
  }
  // The other views need a platform: "all" there is the one last looked at.
  const platform = PLATFORMS.includes(parts[0]) ? parts[0] : lastReal;
  from = platform;
  lastReal = platform;
  const view = ["home", "browse", "popular", "trending", "upcoming", "search", "game", "stats", "favorites", "compare", "play"].includes(parts[1]) ? parts[1] : parts[1] ? "popular" : "home";
  return { platform, view, arg: parts.slice(2).join("/"), query };
}
export const go = (hash) => { if (location.hash !== hash) location.hash = hash; else show(); };

export function pressed(group, attr, value) {
  const box = $(group);
  let on = null;
  for (const b of box.querySelectorAll("button:not(.layout)")) {
    b.setAttribute("aria-pressed", String(b.dataset[attr] === value));
    if (b.dataset[attr] === value) on = b;
  }
  // On a phone the row scrolls sideways: the button pressed is brought into it (the page itself does not move).
  if (on && box.scrollWidth > box.clientWidth) {
    const r = on.getBoundingClientRect(), g = box.getBoundingClientRect();
    if (r.left < g.left || r.right > g.right) box.scrollLeft += r.left - g.left - (g.width - r.width) / 2;
  }
}

// While a list is read and nothing is on screen yet, grey placeholders hold its place (only after a beat, so a quick
// read does not flash them).
const empty = $("x-empty"), emptyActions = $("x-empty-actions");
let skeletonTimer = 0;
export function setStatus(text) {
  status.textContent = text;
  foot.textContent = "";      // the small print under a list is set after its status, by the view that has one
  empty.hidden = true;
  clearTimeout(skeletonTimer);
  if (text === t("x_loading")) {
    skeletonTimer = setTimeout(() => {
      if (results.hidden || results.querySelector("li:not(.skeleton)")) return;
      results.replaceChildren(...Array.from({ length: cards ? 12 : 8 }, () => el("li", { class: "skeleton", "aria-hidden": "true" }, el("span"))));
    }, 150);
  }
}
// Nothing found: what to try, one press away.
export function nothing(actions) {
  results.replaceChildren();
  emptyActions.replaceChildren(...actions.filter(Boolean));
  empty.hidden = false;
}
export const action = (text, href) => el("a", { class: "chip", href, text });

export function nameOf(id, name, platform) {
  return name ? el("span", { class: "name", text: name })
    : el("span", { class: "name none" }, el("code", { text: id }), el("small", { text: t("x_no_name") }));
}
