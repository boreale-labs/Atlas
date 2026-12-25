// The head of the explorer's other screens (a platform's games with all the filters, the search by name, the figures,
// the games to play, the path between two games, the lists of favourites): the first page's own scene, places, search
// and filters (stage.js, filterbar.js) as a band, a title in the place of the count, and the screen under it. What the
// screen shows is lit in the scene. A new screen is a line in SCREENS.
import { $, NOTION, PLATFORMS, labelOf, results, t } from "./core.js";
import { browseHref, choiceIn, placeHref, searchHref, yearsIn } from "./asked.js";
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
  stats: { title: "x_stats", kinds: ["platform"], on: true },
  play: { title: "x_play", kinds: ["platform"], on: true },
  path: { title: "x_pa_title", kinds: [] },
  favorites: { title: "x_favorites", kinds: [] },
  compare: { title: "x_compare", kinds: [] },
};
const NOTHING = { place: "all", q: "", platform: "", genre: "", length: "", range: null, among: null };
const searching = (view) => view === "search" || view === "searchall";
let now = { view: "", query: new URLSearchParams(), state: NOTHING }, lights = { order: [], match: null }, filtersOn = 0, title = "";

const isReal = (platform) => PLATFORMS.includes(platform);
// The same list with a filter changed. Another platform keeps what every platform has, not a filter it may not know.
function changed(kind, value) {
  const { view, query, state } = now, all = view === "browseall", next = { ...state, [kind === "years" ? "range" : kind]: value };
  if (view === "stats" || view === "play") return `#${value}/${view}`;
  if (searching(view)) return searchHref(next.platform, state.q, next);
  if (kind === "platform" && all) return withPlatform(query, value);
  // From a platform's list to all of them, a family or a few: the filters go along, but the names its own menus alone may have.
  if (kind === "platform" && !isReal(value)) return withPlatform(new URLSearchParams([...query].filter(([k]) => NOTION[k] || ["year", "years", "sort"].includes(k))), value);
  if (kind === "platform") return browseHref(value, { ...next, sort: query.get("sort") || "" });
  const params = new URLSearchParams(query), own = new URLSearchParams((browseHref(all ? "" : state.platform, next).split("?")[1]) || ""), key = { genre: "genres", length: "length", years: "years" }[kind];
  params.delete(key);
  if (own.get(key)) params.append(key, own.get(key));
  const text = params.toString();
  return `#${all ? "all" : state.platform}/browse${text ? `?${text}` : ""}`;
}
function withPlatform(query, value) {
  const params = new URLSearchParams(query);
  for (const key of ["platform", "family"]) params.delete(key);
  if (value) params.append(...askedAs(value));
  return `#all/browse${params.size ? `?${params}` : ""}`;
}
function typed(words) {
  const { view, state } = now, asked = words.trim(), here = searching(view);
  if (asked === state.q || (!asked && !here)) return;
  const to = asked ? searchHref(here || SCREENS[view].on ? state.platform : "", asked, state) : placeHref("all", { ...state, q: "" });
  // The words of one search are one step of the way back.
  if (here && asked) { history.replaceState(history.state, "", to); show(); } else go(to);
}
const rowLinks = () => [...results.querySelectorAll(":scope > li > a")];
const bandBar = {
  get kinds() { return SCREENS[now.view].kinds; },
  get real() { return now.view === "stats" || now.view === "play"; },
  wait: 250, state: () => now.state, typed, order: () => choose(now.state).order, first: () => rowLinks()[0],
  set: (kind, value) => go(changed(kind, value)),
  // On a wide screen the filters stand beside the list: the button is a phone's (sky.css).
  fine: () => (now.view.startsWith("browse") ? { text: filtersOn ? `${t("x_filters")} · ${filtersOn}` : t("x_filters"), press: openFilters }
    : searching(now.view) ? { text: t("x_filters"), href: browseHref(now.state.platform, now.state) } : null),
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
// `found`: the games a list lights, as choose() gives them; `among`: those the filters' lists count (null for all).
export function sayBand(text, filters = 0, found = null, among = null) {
  title = text || title;
  filtersOn = filters;
  now.state.among = among;
  sayTitle();
  useBar(bandBar);
  if (found) lit(found);
}

// The band over a view of the address. `view`: one of SCREENS.
export function openBand({ view, platform, query, arg }) {
  const { title: name, kinds, on } = SCREENS[view];
  const search = searching(view), all = view === "browseall", state = { ...NOTHING, platform: on ? platform : search || all ? choiceIn(query) : "", q: search ? arg.trim() : "" };
  if (search || all || view === "browse") Object.assign(state, { genre: query.get(search ? "genre" : "genres") || "", length: lengthIn(query.get("length")), range: yearsIn(query) });
  now = { view, query, state };
  title = t(name);
  filtersOn = 0;
  document.title = `${[title, on && choiceName(platform)].filter(Boolean).join(" · ")} · Atlas`;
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
    lights = Object.assign(found || choose({ ...state, q: "" }), { place: "all", shared: false, platform: state.platform, genre: state.genre, length: state.length, few: searching(now.view) || (now.view === "browseall" && filtersOn > 0) });
    light(state.range);
    openScene();
  } else if (!saving()) (window.requestIdleCallback || setTimeout)(() => readStars().then(() => columnsFor(now.state)).then(() => { if (document.body.classList.contains("x-band")) { useBar(bandBar); lit(); } }, () => {}), { timeout: 1500 });
}
