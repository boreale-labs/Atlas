// The explorer's first page: what is asked of the games, and the list that follows it beside the scene (stage.js). The
// address keeps it (asked.js):
//   #all/home?q=<words>&platform=<id>&genre=<key>&length=<key>&years=<from>-<to>   (`family=<id>`: all of a family's platforms)
// and which place of the sky: #all/home, #all/trending, #all/upcoming, #all/favorites (skyplaces.js), the last one with
// `share=<code>` for a list someone else made, or `in=<part>` for a part of the visitor's games (mygames.js).
// The list and the search work on their own; the scene is asked once the list is drawn. The search and the filters are
// every screen's (filterbar.js); the first page's rows under the scene are home.js's.
import { saySeries } from "./seriesfind.js";
import { browseHref, choiceIn, placeAddress, placeHref, searchHref, yearsIn, yearsText } from "./asked.js";
import { $, MOTION, PLATFORMS, countGames, el, get, keyOf, labelOf, t } from "./core.js";
import { followLink } from "./calendar.js";
import { decodeShare, listJoiner } from "./favs.js";
import { closePick, sayBar, useBar } from "./filterbar.js";
import { homeView } from "./home.js";
import { choiceName, membersOf, storeName } from "./platforms.js";
import { LIB_CHANGED, library } from "./library.js";
import { drawCopy, drawParts, gamesIn, lineOfMine, markOf, mineStamp, minesActs, partIn, starsOf } from "./mygames.js";
import { choose, columnsFor, namesFor, readEvery, readNames, readPlaces, readStars, sky, spanOf } from "./skydata.js";
import { TONIGHT, drawTonight, lengthActs, lengthIn, lengthName, timeFigure, withTimes } from "./skylength.js";
import { allIn, lineIn } from "./skylooks.js";
import { climb, climbedTo, countIn, figureIn, groupIn, lookOf, noteIn, titleIn } from "./skyplaces.js";
import { NARROW, goYears, light, onStage, openScene, peek, point, redraw, saysAsked } from "./stage.js";
import { aboutOf, coverOf, hrefOf, nameAt, refOf, setLoose } from "./starrow.js";
import { depart, line, plainClick } from "./tiles.js";
import { go, setFrom } from "./router.js";

const rows = $("ks-rows"), moreRows = $("ks-more"), listBox = $("ks-panel").querySelector(".ks-list");
// `among`: the place's own games (null: all of them); `loose`: the visitor's that are no star, by the key they are kept with.
const state = { place: "all", share: "", part: "", q: "", platform: "", genre: "", length: "", range: null, among: null, loose: [], games: [] };
let found = { order: [], match: null }, rowsAsked = 0, started = false, atSky = false, listTop = 0, drawing = 0;
const firstRows = () => (NARROW.matches ? 12 : 40);

/* ---- The address. */
function keepAddress() {
  if (!atSky) return;
  const hash = placeHref(state.place, state);
  if (location.hash !== hash && (hash.includes("?") || location.hash || state.place !== "all")) history.replaceState(history.state, "", hash);
}
function readAddress(query) {
  const s = sky.stars, on = choiceIn(query), known = (kind, v) => (!v || (s && !s[kind].includes(v)) ? "" : v);
  return { share: query.get("share") || "", part: partIn(query), q: query.get("q") || "", platform: !s || membersOf(on).some((p) => s.platforms.includes(p)) ? on : "", genre: known("genres", query.get("genre")), length: lengthIn(query.get("length")), range: yearsIn(query) };
}

/* ---- The list. A row's number is its star's; the loose ones count down from -2 (starrow.js). */
const rowOf = (i) => el("li", {}, line(hrefOf(i), coverOf(i), nameAt(i), aboutOf(i, state), [markOf(refOf(i).join("/").replace(/^u\//, ""), state.place === "mine", state.part),
  sky.stars && i >= 0 ? (state.length || state.place === "mine" ? timeFigure(i) : figureIn(state.place, i)) : null], i));
// The rows from the `start`-th on, a heading where a group begins (a search has none: it goes by the name).
function itemsOf(list, start) {
  const group = (k) => (k < 0 || list[k] < 0 || !sky.stars || state.q.trim() ? "" : groupIn(state.place, list[k]));
  return list.slice(start).flatMap((i, k) => { const g = group(start + k); return g && g !== group(start + k - 1) ? [el("li", { class: "ks-group" }, el("h3", { text: g })), rowOf(i)] : [rowOf(i)]; });
}
// The loose ones follow, while nothing is asked that only a star can answer.
const looseRows = () => (state.genre || state.length || state.range ? [] : state.loose.map((f, k) => [f, -2 - k])
  .filter(([f]) => (!state.platform || membersOf(state.platform).includes(f.k.split("/")[0])) && keyOf(f.name || f.k).includes(keyOf(state.q))).map(([, i]) => i));
// A look that says the years itself (skylooks.js) counts the games in them.
const countNow = () => (saysAsked() ? inYears().length + looseRows().length : howMany());
const howMany = () => found.order.length + looseRows().length;
const inYears = () => (state.range && sky.stars ? found.order.filter((i) => sky.stars.at[i] >= state.range[0] && sky.stars.at[i] <= state.range[1]) : found.order);
// A platform with lists of its own; a family, or a shop, is this list alone.
const isPaged = () => PLATFORMS.includes(state.platform);
// A list that starts with the rows there are, as the ones written in the page do, completes them where they stand: a
// name already on the screen stays the same element, so that it is not painted, and counted by the browser, a second time.
const rowKey = (li) => `${li.firstElementChild?.getAttribute("href")} ${li.querySelector(".name")?.textContent}`;
function putRows(items) {
  const have = [...rows.children];
  if (!have.length || !have.every((li, k) => items[k] && li.querySelector(".ks-row") && rowKey(li) === rowKey(items[k]))) { rows.replaceChildren(...items); return; }
  have.forEach((li, k) => {
    const a = li.firstElementChild, [cov, said, ...end] = items[k].firstElementChild.children;
    for (const { name, value } of items[k].firstElementChild.attributes) a.setAttribute(name, value);
    const [old, mine, ...gone] = a.children;
    old.replaceWith(cov);
    if (!sky.stars) return;       // nothing is known yet of what goes under a name and beside it: what is written stays
    [...mine.children].slice(1).forEach((e) => e.remove());
    mine.append(...[...said.children].slice(1));
    for (const e of gone) e.remove();
    a.append(...end);
  });
  rows.append(...items.slice(have.length));
}
async function drawRows(again) {
  const mine = ++drawing, near = inYears().concat(looseRows()), asked = near.slice(0, rowsAsked), words = state.q.trim();
  $("ks-title").textContent = words ? t("x_sky_found") : titleIn(state.place);
  $("ks-note").textContent = near.length ? (state.range ? `${countIn("all", near.length)} · ${yearsText(state.range)}` : NARROW.matches && state.place === "soon" ? "" : state.length ? t("x_tf_note") : noteIn(state.place)) : "";   // the months say it already
  drawActs();
  saySeries(state.place === "all" ? words : "");
  if (asked.some((i) => nameAt(i) === undefined)) {
    try { await namesFor(asked.filter((i) => i >= 0)); } catch (e) { $("ks-note").textContent = t("x_error"); }
    if (mine !== drawing) return;
    redraw();
  }
  const list = asked.filter((i) => nameAt(i) !== undefined), old = again ? [] : links().map((a) => +a.dataset.i);
  // "Show more" adds to what is there; anything else is a new list, from its top.
  if (!again && old.length && old.length < list.length && old.every((i, k) => i === list[k])) rows.append(...itemsOf(list, old.length));
  else if (again || old.length !== list.length || old.some((i, k) => i !== list[k])) { putRows(itemsOf(list, 0)); if (!again) listBox.scrollTop = 0; }
  moreRows.hidden = near.length <= rowsAsked;
  $("ks-none").hidden = near.length > 0;
  $("ks-none").textContent = t(state.place === "mine" && !library().length ? "x_mine_empty" : "x_empty_hint");
  const all = $("ks-all"), paged = isPaged();
  all.hidden = !paged && !words;
  // What a place does not have, the whole sky may.
  if (words && state.place !== "all") { all.href = placeHref("all", { q: words }); all.textContent = `${allIn()} · “${words}”`; return; }
  // Nor does the sky have every name: the games nothing ranks are in the whole search.
  if (words) { all.href = searchHref(state.platform, words, state); all.textContent = t("x_search_full"); return; }
  if (paged) { all.href = browseHref(state.platform, state); all.textContent = `${t("x_empty_browse")} · ${storeName(state.platform)}`; }
}
moreRows.addEventListener("click", async () => {
  const before = links().length;
  rowsAsked += 40;
  await drawRows();
  if (links()[before]) links()[before].focus({ preventScroll: true });
});
// All of them: the short ones. The games to come: their calendar. The visitor's own: their parts, and what can be done with them; someone else's:
// joined to one's own.
function drawActs() {
  const acts = $("ks-acts"), { place, share, part, games } = state, own = place === "mine" && !share, short = place === "all" ? lengthActs(state, inYears()) : [], held = acts.contains(document.activeElement);
  acts.hidden = place !== "soon" && place !== "mine" && !short.length;
  acts.replaceChildren(...(place === "all" ? short : place === "soon" ? [followLink(state.platform)] : own ? minesActs({ part, order: inYears(), among: state.among, games }) : share && games.length ? [listJoiner(share, () => go(placeAddress("mine")))] : []));
  drawTonight(state, inYears);
  if (own) drawParts($("ks-parts"), part, (to) => go(`${placeAddress("mine")}${to ? `?in=${to}` : ""}`)); else $("ks-parts").hidden = true;
  drawCopy($("ks-copy"), own);
  if (held && acts.firstElementChild) acts.firstElementChild.focus({ preventScroll: true });
}

// Under the first page: the rows of the platform asked, when it has a page's worth of its own.
function under() {
  setFrom(isPaged() ? state.platform : "");
  homeView(isPaged() ? state.platform : PLATFORMS.length > 1 ? "all" : PLATFORMS[0]).catch(() => {});
}

/* ---- What is asked: the count, the words under it, the three buttons. */
function sayCount(n) {
  $("ks-q").dataset.audienceFound = n;     // for boreale-site's umami.js: a search that found nothing
  const title = $("ks-count");
  climb(n, started && MOTION.matches && atSky, (v) => { title.textContent = v ? countIn(state.place, v) : t(state.place === "mine" ? "x_place_mine" : "x_nothing"); });
}
function sayAsked() {
  const told = saysAsked(), words = [state.q.trim() && `“${state.q.trim()}”`, ...(told ? [] : [state.platform && choiceName(state.platform), state.genre && labelOf("genres", state.genre), state.length && lengthName(state.length)])].filter(Boolean);
  const said = words.length ? [words.join(", ")] : state.share ? [t("x_fav_shared")] : (state.place === "mine" && lineOfMine(state.part, state.among)) || lineIn(state.place);
  $("ks-line").replaceChildren(...(said.length > 1 ? said.map((text) => el("span", { text })) : said));
  sayPlaces(state.place, state);
  sayBar();
  $("ks-whole").hidden = !state.range;
}
// The ways to the places, on every screen: the one here is marked ("" for a screen that is none), and they keep the
// platform, the genre and the length asked.
export function sayPlaces(here, { platform, genre, length }) {
  for (const a of document.querySelectorAll("[data-place]")) {
    a.setAttribute("href", placeHref(a.dataset.place, { platform, genre, length }));
    if (a.dataset.place === here) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  }
}
// What the scene is told beside the games to light: the place's marks, and what was asked (`few`: some games, by name or
// by place, rather than all of a platform's or a genre's).
const dress = () => Object.assign(found, sky.stars ? lookOf(state.place, found.order) : {}, { place: state.place, shared: !!state.share, platform: state.platform, genre: state.genre, length: state.length, few: !!state.q.trim() || !!state.length || state.place !== "all" });
function ask({ refit = true, tell = true } = {}) {
  found = choose(state);
  // Nothing has the words as typed: the names a slip away from them.
  if (!found.order.length && state.q.trim().length > 3) found = choose(state, true);
  rowsAsked = firstRows();
  peek(-1);
  point(-1);
  dress();
  sayCount(countNow());
  sayAsked();
  keepAddress();
  light(refit ? state.range : state.range || undefined);
  if (tell) $("ks-live").textContent = howMany() ? countIn(state.place, howMany()) : t("x_nothing");
  under();
  return drawRows();
}

/* ---- The search: the names there are answer at once, the others are read at the first letter. */
let allRead = false;
async function searchNow(q, keep) {
  if (q === state.q) return;
  state.q = q;
  if (q.trim() && !keep) state.range = null;
  ask();
  if (!q.trim() || allRead || state.place !== "all") return;
  const panelBox = $("ks-panel");
  panelBox.setAttribute("aria-busy", "true");
  try { await readEvery(); allRead = true; } catch (e) { $("ks-note").textContent = t("x_error"); }
  panelBox.removeAttribute("aria-busy");
  if (state.q === q && atSky) ask();
}
rows.addEventListener("keydown", (e) => {
  if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
  const all = links(), to = all[all.indexOf(e.target.closest("a")) + (e.key === "ArrowDown" ? 1 : -1)];
  e.preventDefault();
  if (to) to.focus(); else if (e.key === "ArrowUp") $("ks-q").focus();
});

/* ---- What the bar and the scene ask of this page (filterbar.js, stage.js). */
function travelled() {
  sayAsked();
  keepAddress();
  rowsAsked = firstRows();
  const n = inYears().length;
  sayCount(countNow());
  $("ks-live").textContent = `${countGames(n)}${state.range ? `, ${yearsText(state.range)}` : ""}`;
  drawRows();
}
function goTo(range) { state.range = range; goYears(range); travelled(); }
// Another platform: a place of the week's or the coming games has its own there.
async function choosePlatform(platform) {
  state.platform = platform;
  if (state.place === "week" || state.place === "soon") {
    sayAsked();
    try { if (!await gather()) return; } catch (e) { $("ks-note").textContent = t("x_error"); }
  }
  ask();
}
const links = () => [...rows.querySelectorAll("a")];
const bar = {
  get kinds() { return state.place === "soon" ? ["platform", "genre", "length"] : ["platform", "genre", "length", "years"]; },
  wait: 140, state: () => state, typed: (q) => searchNow(q), order: () => found.order, first: () => rows.querySelector("a"),
  set(kind, value) { if (kind === "years") goTo(value); else if (kind === "platform") choosePlatform(value); else { state[kind] = value; ask(); } },
  fine: () => ({ text: t("x_filters"), href: browseHref(state.platform, state) }),
};
const front = {
  says: true, found: () => found, range: () => state.range, asked: () => state, links, rows: () => rows.children.length,
  moved(range) { state.range = range; travelled(); }, platform: choosePlatform,
  relook() { if (atSky) { sayAsked(); if (started) sayCount(countNow()); } },
};
rows.addEventListener("click", (e) => { const a = e.target.closest("a"); if (plainClick(e, a)) depart(links(), a.querySelector(".g-cov"), rows.children.length); });
for (const [on, off] of [["pointerover", "pointerleave"], ["focusin", "focusout"]]) {
  rows.addEventListener(on, (e) => { const a = e.target.closest("a"); if (a && e.pointerType !== "touch") point(+a.dataset.i); });
  rows.addEventListener(off, () => point(-1));
}
$("ks-tonight").addEventListener("click", () => withTimes(() => { if (atSky) bar.set("length", TONIGHT); }));
$("ks-whole").addEventListener("click", () => { goTo(null); $("ks-stage").focus({ preventScroll: true }); });

/* ---- The place's games, before they are asked. */
let gathering = 0, keptThen = "";
async function gather() {
  const run = ++gathering;
  Object.assign(state, { among: null, loose: [], games: [] });
  await columnsFor(state);
  setLoose([]);
  if (state.place === "all") return run === gathering;
  if (state.place !== "mine") {
    state.among = [];
    await readPlaces(state.platform);
    if (run === gathering) state.among = sky[state.place];
    return run === gathering;
  }
  keptThen = mineStamp();
  const list = state.share ? decodeShare(state.share) : await gamesIn(state.part), at = [];
  const put = () => { state.among = at.filter((i) => i !== undefined); state.loose = list.filter((f, k) => at[k] === undefined); setLoose(state.loose); };
  if (run !== gathering) return false;
  state.games = list;
  put();
  // The best known are on the first page of names; the others light up as their page is read.
  let waiting = true;
  await new Promise((resolve) => {
    starsOf(list, at, !state.share, () => {
      if (run !== gathering) return;
      put();
      if (waiting) { waiting = false; resolve(); } else if (atSky) ask({ tell: false });
    }).then(resolve, resolve);
  });
  return run === gathering;
}

/* ---- The page: opened, and left for another view. */
let visits = 0, drawn = false;       // `drawn`: the page shows what `state` asks
// The words of an address, asked as if they had been typed: all the names are read for them.
const again = () => { const { q } = state; state.q = ""; searchNow(q, true); };
export async function skyView(query, place) {
  const back = started && !atSky, next = { ...readAddress(query), place }, moved = atSky && place !== state.place;
  atSky = true;
  onStage(front);
  if (back) listBox.scrollTop = listTop;
  const same = started && drawn && (place !== "mine" || keptThen === mineStamp()) && ["place", "share", "part", "q", "platform", "genre", "length"].every((k) => next[k] === state[k]) && String(next.range && spanOf(next.range)) === String(state.range && spanOf(state.range));
  if (same) {
    useBar(bar);
    if (back) { sayAsked(); climbedTo(countNow()); sayCount(countNow()); light(); under(); }
    return;
  }
  Object.assign(state, next);
  drawn = false;
  useBar(bar);
  if (started) {
    // The place is on the screen from its first line, also when the last one's list was scrolled.
    if (moved) window.scrollTo({ top: 0 });
    sayAsked();
    let ready = false;
    try { ready = await gather(); } catch (e) { $("ks-note").textContent = t("x_error"); }
    if (!ready || !atSky) return;
    drawn = true;
    ask();
    if (state.q) again();
    return;
  }
  const visit = ++visits;
  // The page is written with the best known games (build_site.py, first_rows()): something else asked, they go.
  if (place !== "all" || query.toString()) rows.replaceChildren();
  // The names first: the list is there, and the search answers, before the stars are.
  sayAsked();
  if (place !== "all") $("ks-count").textContent = titleIn(place);
  rowsAsked = firstRows();
  const names = readNames(0).then(() => { if (!sky.stars && state.place === "all" && !state.q && !state.platform && !state.genre && !state.length && !state.range) { found = choose(state); drawRows(); } });
  try { await Promise.all([names, readStars()]); } catch (e) {
    if (!sky.names.length) { $("ks-note").textContent = t("x_error"); return; }
  }
  if (visit !== visits || !atSky) return;      // another place, or another screen, was asked while the stars were read
  started = true;
  if (!sky.stars) return;
  Object.assign(state, readAddress(query), { q: $("ks-q").value });
  try { if (!await gather()) return; } catch (e) { $("ks-note").textContent = t("x_error"); }
  if (!atSky) return;
  drawn = true;
  drawing++;
  found = choose(state);
  rowsAsked = firstRows();
  climbedTo(countNow());
  await ask({ tell: false }).then(() => drawRows(true));
  if (state.q) again();
  (window.requestIdleCallback || setTimeout)(() => { openScene(); get("x/sky/places.json").catch(() => {}); }, { timeout: 400 });
}
// The visitor's games changed while they are looked at: a game brought in, a copy saved.
document.addEventListener(LIB_CHANGED, async () => {
  if (!atSky || !started || state.place !== "mine" || state.share) return;
  if (await gather().catch(() => false)) ask({ tell: false });
});
export function leaveSky() {
  if (!atSky) return;
  listTop = listBox.scrollTop;
  atSky = false;
  closePick();
}
