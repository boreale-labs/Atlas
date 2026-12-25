// The head of the explorer's other screens (a platform's games with all the filters, the search by name, the figures,
// the games to play, the path between two games, the lists of favourites): the first page's own scene, places, search
// and filters (stage.js, filterbar.js) as a band, a title in the place of the count, and the screen under it. What the
// screen shows is lit in the scene. A new screen is a line in SCREENS.
import { $, NOTION, PLATFORMS, labelOf, results, t } from "./core.js";
import { browseHref, choiceIn, placeHref, searchHref, skyHref, yearsIn } from "./asked.js";
import { openFilters } from "./controls.js";
import { useBar } from "./filterbar.js";
import { askedAs, choiceName } from "./platforms.js";
import { go } from "./router.js";
import { show } from "./show.js";
import { choose, columnsFor, columnsThere, readStars, sky } from "./skydata.js";
import { lengthIn, lengthName } from "./skylength.js";
import { sayPlaces } from "./skyhome.js";
import { light, onStage, openScene, saysAsked } from "./stage.js";

// `kinds`: the filters; `says`: the words' look tells them as a sentence; `on`: the title is of a platform.
const ALL = ["platform", "genre", "length", "years"];
const SCREENS = {
  browse: { title: "x_browse", kinds: ALL, says: true, on: true },
  browseall: { title: "x_browse", kinds: ALL, says: true },
  search: { title: "x_search", kinds: ALL, says: true, on: true },
  searchall: { title: "x_search", kinds: ALL, says: true },
  stats: { title: "x_stats", kinds: ALL, says: true, on: true },
  statsall: { title: "x_stats", kinds: ALL, says: true },
  playall: { title: "x_play", kinds: ALL, says: true },
  releases: { title: "x_releases", kinds: ["platform", "genre", "length"] },
  path: { title: "x_pa_title", kinds: [] },
  favorites: { title: "x_favorites", kinds: [] },
  compare: { title: "x_compare", kinds: [] },
};
// The screens that have every platform's games under all the filters, by the word of their address (skyHref()).
const OVER = { browseall: "browse", stats: "stats", statsall: "stats", playall: "play", releases: "releases" };
const NOTHING = { place: "all", q: "", platform: "", genre: "", length: "", range: null, among: null };
const searching = (view) => view === "search" || view === "searchall";
let now = { view: "", query: new URLSearchParams(), state: NOTHING }, lights = { order: [], match: null }, filtersOn = 0, title = "";

const isReal = (platform) => PLATFORMS.includes(platform);
// The same list with a filter changed. Another platform keeps what every platform has, not a filter it may not know.
function changed(kind, value) {
  const { view, query, state } = now, over = OVER[view], next = { ...state, [kind === "years" ? "range" : kind]: value };
  if (searching(view)) return searchHref(next.platform, state.q, next);
  if (kind === "platform" && over) return withPlatform(over, query, value);
  // From a platform's list to all of them, a family or a few: the filters go along, but the names its own menus alone may have.
  if (kind === "platform" && !isReal(value)) return withPlatform("browse", new URLSearchParams([...query].filter(([k]) => NOTION[k] || ["year", "years", "sort"].includes(k))), value);
  if (kind === "platform") return browseHref(value, { ...next, sort: query.get("sort") || "" });
  const params = new URLSearchParams(view === "stats" ? [askedAs(state.platform)] : query), own = new URLSearchParams((browseHref(over ? "" : state.platform, next).split("?")[1]) || ""), key = { genre: "genres", length: "length", years: "years" }[kind];
  params.delete(key);
  if (own.get(key)) params.append(key, own.get(key));
  params.delete("quiz");          // another choice, another quiz
  return over ? skyHref(over, params) : `#${state.platform}/browse${params.size ? `?${params}` : ""}`;
}
function withPlatform(view, query, value) {
  const params = new URLSearchParams(query);
  for (const key of ["platform", "family", "quiz"]) params.delete(key);
  if (value) params.append(...askedAs(value));
  return skyHref(view, params);
}
// The same games with all the filters, from a screen that has not their column.
function inBrowse() {
  const params = new URLSearchParams(now.query);
  for (const key of ["quiz", "week"]) params.delete(key);
  return now.view === "stats" ? browseHref(now.state.platform) : skyHref("browse", params);
}
function typed(words) {
  const { view, state } = now, asked = words.trim(), here = searching(view);
  if (asked === state.q || (!asked && !here)) return;
  const to = asked ? searchHref(state.platform, asked, state) : placeHref("all", { ...state, q: "" });
  // The words of one search are one step of the way back.
  if (here && asked) { history.replaceState(history.state, "", to); show(); } else go(to);
}
const rowLinks = () => [...results.querySelectorAll(":scope > li > a")];
const bandBar = {
  get kinds() { return SCREENS[now.view].kinds; },
  wait: 250, state: () => now.state, typed, order: () => choose(now.state).order, first: () => rowLinks()[0],
  set: (kind, value) => go(changed(kind, value)),
  // On a wide screen the filters stand beside the list: the button is a phone's (sky.css).
  fine: () => (now.view.startsWith("browse") ? { text: filtersOn ? `${t("x_filters")} · ${filtersOn}` : t("x_filters"), press: openFilters }
    : searching(now.view) ? { text: t("x_filters"), href: browseHref(now.state.platform, now.state) } : OVER[now.view] ? { text: t("x_filters"), href: inBrowse() } : null),
};
const bandFront = {
  get says() { return !!SCREENS[now.view].says && (!!sky.stars || !saving()); },
  found: () => lights, range: () => now.state.range, asked: () => now.state, links: rowLinks, rows: () => results.children.length,
  moved() {}, platform() {}, relook: sayTitle,
};
const saving = () => !!(navigator.connection && navigator.connection.saveData);

function sayTitle() {
  const { state } = now, told = saysAsked();
  $("ks-count").textContent = title;
  $("ks-line").textContent = [state.q && `“${state.q}”`, ...(told ? [] : [state.platform && choiceName(state.platform), state.genre && labelOf("genres", state.genre), state.length && lengthName(state.length)])].filter(Boolean).join(", ");
}
// What a list found, once it is drawn: its count for a title; `filters`: how many are picked.
// `found`: the games a list lights, as choose() gives them; `among`: those the filters' lists count (null for all);
// `per`: Map(platform or choice, its games here), when a game's own platforms do not say it.
export function sayBand(text, filters = 0, found = null, among = null, per = null) {
  title = text || title;
  filtersOn = filters;
  Object.assign(now.state, { among, per });
  sayTitle();
  useBar(bandBar);
  if (found) lit(found);
}

// The band over a view of the address. `view`: one of SCREENS.
export function openBand({ view, platform, query, arg }) {
  const { title: name, kinds, on } = SCREENS[view];
  const search = searching(view), all = !!OVER[view] && !on, state = { ...NOTHING, platform: on ? platform : search || all ? choiceIn(query) : "", q: search ? arg.trim() : "" };
  if (search || all || view === "browse") Object.assign(state, { genre: query.get(search ? "genre" : "genres") || "", length: lengthIn(query.get("length")), range: yearsIn(query) });
  now = { view, query, state };
  title = t(name);
  filtersOn = 0;
  document.title = `${[title, state.platform && choiceName(state.platform)].filter(Boolean).join(" · ")} · Atlas`;
  onStage(bandFront);
  sayTitle();
  sayPlaces("", kinds.length ? state : NOTHING);
  useBar(bandBar);
  if (!search && !all) lit();
  return state;
}
// The scene is the last thing read, and not by a visitor who saves data.
function lit(found) {
  const { state } = now;
  if (found || columnsThere(state)) {
    lights = Object.assign(found || choose({ ...state, q: "" }), { place: "all", shared: false, platform: state.platform, genre: state.genre, length: state.length, few: searching(now.view) || (!SCREENS[now.view].on && filtersOn > 0) });
    light(state.range);
    openScene();
  } else if (!saving()) (window.requestIdleCallback || setTimeout)(() => readStars().then(() => columnsFor(now.state)).then(() => { if (document.body.classList.contains("x-band")) { useBar(bandBar); lit(); } }, () => {}), { timeout: 1500 });
}
