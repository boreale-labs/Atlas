// The router's base: where a view came from, the address of each view, the status line and the empty state.
import { $, PLATFORMS, el, foot, results, status, t } from "./core.js";
import { show } from "./show.js";
import { cards } from "./tiles.js";

// The address, read and written.
// An empty address opens the first page of all the platforms: no platform is kept between visits.
const HOME_KEY = "atlas-platform";
// The key an earlier version kept the last platform in is taken away once, for the visitors who still have it (this
// line goes after 2026-12-31: plans/atlas/suivi.md of the workbench).
try { localStorage.removeItem(HOME_KEY); } catch (e) { /* no storage */ }
// The platform the views that need one show when none is asked: the one looked at last in this visit, at first the first
// of FIRST_VISIT the data has.
export const FIRST_VISIT = ["steam", "switch", "ps5", "xbox", "gog"];
let lastReal = FIRST_VISIT.find((p) => PLATFORMS.includes(p)) || PLATFORMS[0];
export let from = "";               // the platform last shown, which a sheet of all a game's platforms goes back to ("" before any)
export const setFrom = (v) => { from = v; if (v) lastReal = v; };
// The sky's places by their address (`#all/<view>`): the favourites, and a list of them someone shared, are one.
export const PLACES = { home: "all", trending: "week", upcoming: "soon", favorites: "mine" };
const LISTS = ["browse", "search", "game", "stats", "favorites", "compare"];
export function route() {
  const raw = location.hash.slice(1), q = raw.indexOf("?");
  const parts = decodeURIComponent(q < 0 ? raw : raw.slice(0, q)).split("/"), [first, second = ""] = parts;
  const query = new URLSearchParams(q < 0 ? "" : raw.slice(q + 1)), arg = parts.slice(2).join("/"), real = PLATFORMS.includes(first);
  if (first === "all" && second === "search") return { platform: from || lastReal, view: "searchall", arg, query };
  // The games to play are of any choice of games: a platform's address of before is that choice.
  if (real && second === "play") query.set("platform", first);
  if ((first === "all" && ["browse", "stats"].includes(second)) || second === "play") return { platform: from || lastReal, view: `${second}all`, arg: "", query };
  // So are the releases, week by week.
  if (real && second === "releases") query.set("platform", first);
  if ((first === "all" || real) && second === "releases") return { platform: from || lastReal, view: "releases", arg: "", query };
  if (first === "all" && second === "path") return { platform: from || lastReal, view: "path", arg: "", query };
  if (first === "game" && second) return { platform: from || lastReal, view: "ugame", arg: parts.slice(1).join("/"), query };
  const shared = second === "favorites" && query.has("share");
  // A place of the sky: all of it, or a platform's games of it (`#switch`, `#switch/trending` is `#all/trending?platform=switch`,
  // which skyhome.js then writes). An address that says nothing known is the first page.
  if (shared || (first === "all" ? !LISTS.includes(second) || second === "favorites" : !real || !LISTS.includes(second))) {
    if (real && !shared) query.set("platform", first);   // a list someone shared shows whole
    return { platform: "all", view: "home", place: Object.hasOwn(PLACES, second) ? PLACES[second] : "all", arg: "", query };
  }
  // The other views need a platform: "all" there is the one last looked at.
  const platform = real ? first : lastReal;
  setFrom(platform);
  return { platform, view: second, arg, query };
}
export const go = (hash) => { if (location.hash !== hash) location.hash = hash; else show(); };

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
