// The explorer's first page: the scene (sky.js), and beside it what finds a game, which every scene shares: the search,
// the platform, the genre, the years, and the list that follows them. The address keeps what is asked:
//   #all/home?q=<words>&platform=<id>&genre=<key>&length=<key>&years=<from>-<to>   (`family=<id>`: all of a family's platforms)
// and which place of the sky: #all/home, #all/trending, #all/upcoming, #all/favorites (skyplaces.js), the last one with
// `share=<code>` for a list someone else made, or `in=<part>` for a part of the visitor's games (mygames.js).
// The list and the search work on their own; the scene is asked once the list is drawn (`LOOKS`, skylooks.js).
import { saySeries } from "./seriesfind.js";
import { $, PLATFORMS, countGames, el, fold, icon, iconOf, labelOf, num, t, ymd } from "./core.js";
import { followLink } from "./calendar.js";
import { decodeShare, favHref, listJoiner, picOf } from "./favs.js";
import { namedCover } from "./land.js";
import { cover, tileOrigins } from "./media.js";
import { askedAs, choiceName, gameHref, membersOf, namedOn, storeName } from "./platforms.js";
import { LIB_CHANGED, library } from "./library.js";
import { drawCopy, drawParts, gamesIn, lineOfMine, markOf, mineStamp, minesActs, partIn } from "./mygames.js";
import { NO_DAY, besideText, choose, counts, dayOfYear, findRefs, namesFor, pageCount, readNames, readPlaces, readStars, sky, spanOf, yearOfDay } from "./skydata.js";
import { TONIGHT, drawTonight, lengthActs, lengthIn, lengthName, lengthRows, timeFigure, timesFor, timesThere, withTimes } from "./skylength.js";
import { LOOKS, allIn, keepLook, lineIn, lookNow } from "./skylooks.js";
import { familyRows, lookRows, openPick, pickBox } from "./skypick.js";
import { climb, climbedTo, countIn, figureIn, groupIn, lookOf, noteIn, titleIn } from "./skyplaces.js";
import { MOTION, depart, plainClick } from "./tiles.js";
import { PLACES, go } from "./router.js";

const stage = $("ks-stage"), box = $("ks-q"), rows = $("ks-rows"), moreRows = $("ks-more"), panelBox = $("ks-panel"), peekBox = $("ks-peek"), pause = $("ks-pause");
const NARROW = window.matchMedia("(max-width: 56.1875em)");
// `among`: the place's own games (null: all of them); `loose`: the visitor's that are no star, by the key they are kept with.
const state = { place: "all", share: "", part: "", q: "", platform: "", genre: "", length: "", range: null, among: null, loose: [], games: [] };
let found = { order: [], match: null }, scene = null, opening = null, rowsAsked = 0, started = false, atSky = false, listTop = 0, drawing = 0;
const firstRows = () => (NARROW.matches ? 12 : 40);

/* ---- The address. */
const yearsText = (range) => { const [a, b] = spanOf(range); return a === b ? String(a) : `${a}–${b}`; };
const placeAddress = (place) => `#all/${Object.keys(PLACES).find((view) => PLACES[view] === place)}`;
function keepAddress() {
  if (!atSky) return;
  const q = new URLSearchParams();
  if (state.q.trim()) q.set("q", state.q.trim());
  if (state.platform) q.set(...askedAs(state.platform));
  if (state.genre) q.set("genre", state.genre);
  if (state.length) q.set("length", state.length);
  if (state.range) q.set("years", spanOf(state.range).join("-"));
  if (state.share) q.set("share", state.share);
  if (state.part) q.set("in", state.part);
  const text = q.toString(), hash = `${placeAddress(state.place)}${text ? `?${text}` : ""}`;
  if (location.hash !== hash && (text || location.hash || state.place !== "all")) history.replaceState(history.state, "", hash);
}
const familyIn = (id) => (id && askedAs(`family:${id}`)[0] === "family" ? `family:${id}` : "");
function readAddress(query) {
  const y = /^(\d{4})-(\d{4})$/.exec(query.get("years") || ""), s = sky.stars, known = (kind, v) => (!v || (s && !s[kind].includes(v)) ? "" : v);
  return { share: query.get("share") || "", part: partIn(query), q: query.get("q") || "", platform: familyIn(query.get("family")) || known("platforms", query.get("platform")), genre: known("genres", query.get("genre")), length: lengthIn(query.get("length")),
    range: y && +y[1] <= +y[2] ? [dayOfYear(+y[1]), dayOfYear(+y[2] + 1)] : null };
}

/* ---- The list. A row's number is its star's; the loose ones count down from -2 (-1 is none). */
const looseAt = (i) => state.loose[-2 - i], nameAt = (i) => (i < 0 ? looseAt(i).name || looseAt(i).k : sky.names[i]);
const refOf = (i) => { const ref = i < 0 ? looseAt(i).k : sky.refs[i], at = ref.indexOf("/"); return at < 0 ? ["u", ref] : [ref.slice(0, at), ref.slice(at + 1)]; };
const hrefOf = (i) => (i < 0 ? favHref(looseAt(i).k) : gameHref(...refOf(i)));
const coverOf = (i) => { const [kind, id] = refOf(i); return cover(tileOrigins(kind, id, i < 0 ? picOf(looseAt(i)) : sky.pics[i]), () => namedCover(i < 0 ? id : sky.refs[i], nameAt(i))); };
// "2018 · Switch, Steam + 3"; a game to come says its day.
function aboutOf(i) {
  const s = sky.stars;
  if (!s || i < 0) return i < 0 && refOf(i)[0] !== "u" ? storeName(refOf(i)[0]) : "";
  const { named, more } = namedOn(s.sets.platforms[s.platformsOf[i]].map((k) => s.platforms[k]), state.platform), d = s.day[i];
  const date = new Date(d * 864e5), when = d === NO_DAY ? "" : d > sky.today && !s.precision[i]
    ? ymd(date.getUTCFullYear() * 10000 + (date.getUTCMonth() + 1) * 100 + date.getUTCDate()) : String(yearOfDay(d));
  return [when, besideText(sky.beside[i], state.q, sky.folded[i]), named.join(", ") + (more ? ` + ${num(more)}` : "")].filter(Boolean).join(" · ");
}
function rowOf(i) {
  const a = el("a", { class: "ks-row", href: hrefOf(i), "data-i": String(i) }, coverOf(i), el("span", { class: "ks-t" }, el("span", { class: "name", text: nameAt(i) }), el("small", { text: aboutOf(i) })),
    markOf(refOf(i).join("/").replace(/^u\//, ""), state.place === "mine", state.part), sky.stars && i >= 0 ? (state.length || state.place === "mine" ? timeFigure(i) : figureIn(state.place, i)) : null);
  return el("li", {}, a);
}
// The rows from the `start`-th on, a heading where a group begins (a search has none: it goes by the name).
function itemsOf(list, start) {
  const group = (k) => (k < 0 || list[k] < 0 || !sky.stars || state.q.trim() ? "" : groupIn(state.place, list[k]));
  return list.slice(start).flatMap((i, k) => { const g = group(start + k); return g && g !== group(start + k - 1) ? [el("li", { class: "ks-group" }, el("h3", { text: g })), rowOf(i)] : [rowOf(i)]; });
}
// The loose ones follow, while nothing is asked that only a star can answer.
const looseRows = () => (state.genre || state.length || state.range ? [] : state.loose.map((f, k) => [f, -2 - k])
  .filter(([f]) => (!state.platform || membersOf(state.platform).includes(f.k.split("/")[0])) && fold(f.name || f.k).includes(fold(state.q.trim()))).map(([, i]) => i));
// A look that says the years itself (skylooks.js) counts the games in them.
const countNow = () => (LOOKS[lookNow()].asks ? inYears().length + looseRows().length : howMany());
const howMany = () => found.order.length + looseRows().length;
const inYears = () => (state.range && sky.stars ? found.order.filter((i) => sky.stars.at[i] >= state.range[0] && sky.stars.at[i] <= state.range[1]) : found.order);
async function drawRows(again) {
  const mine = ++drawing, near = inYears().concat(looseRows()), asked = near.slice(0, rowsAsked), words = state.q.trim();
  $("ks-title").textContent = words ? t("x_sky_found") : titleIn(state.place);
  $("ks-note").textContent = near.length ? (state.range ? `${countIn("all", near.length)} · ${yearsText(state.range)}` : NARROW.matches && state.place === "soon" ? "" : state.length ? t("x_tf_note") : noteIn(state.place)) : "";   // the months say it already
  drawActs();
  saySeries(state.place === "all" ? words : "");
  if (asked.some((i) => nameAt(i) === undefined)) {
    try { await namesFor(asked.filter((i) => i >= 0)); } catch (e) { $("ks-note").textContent = t("x_error"); }
    if (mine !== drawing) return;
    if (scene) scene.redraw();
  }
  const list = asked.filter((i) => nameAt(i) !== undefined), old = again ? [] : links().map((a) => +a.dataset.i);
  // "Show more" adds to what is there; anything else is a new list, from its top.
  if (!again && old.length && old.length < list.length && old.every((i, k) => i === list[k])) rows.append(...itemsOf(list, old.length));
  else if (again || old.length !== list.length || old.some((i, k) => i !== list[k])) { rows.replaceChildren(...itemsOf(list, 0)); if (!again) panelBox.querySelector(".ks-list").scrollTop = 0; }
  moreRows.hidden = near.length <= rowsAsked;
  $("ks-none").hidden = near.length > 0;
  $("ks-none").textContent = t(state.place === "mine" && !library().length ? "x_mine_empty" : "x_empty_hint");
  const facets = new URLSearchParams([["genres", state.genre], ["length", state.length]].filter(([, v]) => v)).toString(), all = $("ks-all");
  const paged = PLATFORMS.includes(state.platform);      // a family, or a shop with no page of its own, is this list
  all.hidden = !paged && !(words && state.place !== "all");
  // What a place does not have, the whole sky may.
  if (words && state.place !== "all") { all.href = `#all/home?${new URLSearchParams([["q", words]])}`; all.textContent = `${allIn()} · “${words}”`; return; }
  if (paged) { all.href = `#${state.platform}/browse${facets ? `?${facets}` : ""}`; all.textContent = `${t("x_empty_browse")} · ${storeName(state.platform)}`; }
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

/* ---- What is asked: the count, the words under it, the three buttons. */
function sayCount(n) {
  const title = $("ks-count");
  climb(n, started && MOTION.matches && atSky, (v) => { title.textContent = v ? countIn(state.place, v) : t(state.place === "mine" ? "x_place_mine" : "x_nothing"); });
}
function sayAsked() {
  const told = LOOKS[lookNow()].asks, words = [state.q.trim() && `“${state.q.trim()}”`, !told && state.platform && choiceName(state.platform), !told && state.genre && labelOf("genres", state.genre), state.length && lengthName(state.length)].filter(Boolean);
  const line = words.length ? [words.join(", ")] : state.share ? [t("x_fav_shared")] : (state.place === "mine" && lineOfMine(state.part, state.among)) || lineIn(state.place);
  $("ks-line").replaceChildren(...(line.length > 1 ? line.map((text) => el("span", { text })) : line));
  // The way to the other places keeps the platform, the genre and the length.
  const kept = new URLSearchParams(["platform", "genre", "length"].filter((k) => state[k]).map((k) => (k === "platform" ? askedAs(state[k]) : [k, state[k]]))).toString();
  for (const a of document.querySelectorAll("[data-place]")) {
    a.setAttribute("href", `${placeAddress(a.dataset.place)}${kept ? `?${kept}` : ""}`);
    if (a.dataset.place === state.place) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  }
  $("ks-years").hidden = state.place === "soon";
  $("ks-length").hidden = !timesThere();
  for (const [id, on, text] of [["ks-platform", state.platform, choiceName(state.platform)], ["ks-genre", state.genre, labelOf("genres", state.genre)], ["ks-length", state.length, lengthName(state.length)], ["ks-years", state.range, state.range && yearsText(state.range)]]) {
    const b = $(id);
    b.firstElementChild.textContent = on ? text : b.dataset.none;
    b.classList.toggle("on", !!on);
    b.setAttribute("aria-label", on ? `${b.dataset.none}: ${text}` : b.dataset.none);
  }
  $("ks-whole").hidden = !state.range;
}
// What the scene is told beside the games to light: the place's marks, and what was asked (`few`: some games, by name or
// by place, rather than all of a platform's or a genre's).
const dress = () => Object.assign(found, sky.stars ? lookOf(state.place, found.order) : {}, { place: state.place, shared: !!state.share, platform: state.platform, genre: state.genre, few: !!state.q.trim() || !!state.length || state.place !== "all" });
function ask({ refit = true, tell = true } = {}) {
  found = choose(state);
  // Nothing has the words as typed: the names a slip away from them.
  if (!found.order.length && state.q.trim().length > 3) found = choose(state, true);
  rowsAsked = firstRows();
  if (scene) { peek(-1); scene.point(-1); }
  dress();
  sayCount(countNow());
  sayAsked();
  keepAddress();
  if (scene) scene.show(found, refit ? state.range : state.range || undefined);
  if (tell) $("ks-live").textContent = howMany() ? countIn(state.place, howMany()) : t("x_nothing");
  return drawRows();
}

/* ---- The search: the names there are answer at once, the others are read at the first letter. */
let typing = 0, every = null;
const readEvery = () => { every = every || Promise.all(Array.from({ length: pageCount() }, (_, p) => readNames(p))).catch((e) => { every = null; throw e; }); return every; };
async function searchNow() {
  const q = box.value;
  if (q === state.q) return;
  state.q = q;
  if (q.trim()) state.range = null;
  ask();
  if (!q.trim() || every === true || state.place !== "all") return;
  panelBox.setAttribute("aria-busy", "true");
  try { await readStars(); await readEvery(); every = true; } catch (e) { $("ks-note").textContent = t("x_error"); }
  panelBox.removeAttribute("aria-busy");
  if (state.q === q && atSky) ask();
}
box.addEventListener("input", () => { clearTimeout(typing); typing = setTimeout(searchNow, 140); });
box.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && box.value) { e.preventDefault(); box.value = ""; searchNow(); }
  if (e.key === "Enter" || e.key === "ArrowDown") {
    e.preventDefault();
    clearTimeout(typing);
    searchNow();
    const a = rows.querySelector("a");
    if (a) a.focus();
  }
});
rows.addEventListener("keydown", (e) => {
  if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
  const all = links(), to = all[all.indexOf(e.target.closest("a")) + (e.key === "ArrowDown" ? 1 : -1)];
  e.preventDefault();
  if (to) to.focus(); else if (e.key === "ArrowUp") box.focus();
});

/* ---- The platform, the genre, the length and the years: a list each, in a dialog. */
let sheetBox = null;
function pick(kind, button) {
  if (!sky.stars && kind !== "look") return;
  const find = el("input", { type: "search", autocomplete: "off", spellcheck: "false", placeholder: t("x_plat_find"), "aria-label": t("x_plat_find") });
  const list = el("ul", {}), dialog = sheetBox = pickBox(button, kind === "platform" ? [find, list] : [list]);
  const line = (value, name, count, on, ico) => {
    const b = el("button", { type: "button", "aria-pressed": String(on), autofocus: on ? "" : null }, ico || null, el("span", { text: name }), count === null ? null : el("small", { text: num(count) }));
    b.addEventListener("click", () => { dialog.close(); if (kind === "years") { state.range = value; if (scene) scene.years(value); travelled(); } else { state[kind] = value; ask(); } });
    return el("li", {}, b);
  };
  if (kind === "look") {
    list.append(...lookRows((name) => { dialog.close(); setLook(name); }));
  } else if (kind === "years") {
    const s = sky.stars, per = new Map();
    for (const i of found.order) if (s.day[i] !== NO_DAY) { const y = Math.floor(yearOfDay(s.day[i]) / 10) * 10; per.set(y, (per.get(y) || 0) + 1); }
    const now = state.range && yearsText(state.range);
    list.append(line(null, t("x_all_years"), found.order.length, !state.range), ...[...per].filter(([y]) => y >= 1970).sort((a, b) => b[0] - a[0]).map(([y, n]) => {
      const range = [dayOfYear(y), dayOfYear(y + 10)];
      return line(range, yearsText(range), n, now === yearsText(range));
    }));
  } else if (kind === "platform") {
    const families = familyRows(new Map(counts("platforms", state)), state.platform, line);
    list.append(line("", t("x_search_all"), null, !state.platform), ...families.rows);
    find.addEventListener("input", () => { list.firstElementChild.hidden = !!find.value.trim(); families.find(find.value); });
  } else if (kind === "length") {
    list.append(...lengthRows(state, line));
  } else {
    list.append(line("", t("x_all_genres"), null, !state.genre), ...counts("genres", state).map(([v, n]) => line(v, labelOf("genres", v), n, state.genre === v, iconOf("genres", v))));
  }
  dialog.addEventListener("close", () => { sheetBox = null; });
  openPick(dialog, button, panelBox, kind === "look");
  if (NARROW.matches) list.querySelector("[aria-pressed='true']").focus();
}
for (const [kind, b] of [["platform", $("ks-platform")], ["genre", $("ks-genre")], ["length", $("ks-length")], ["years", $("ks-years")], ["look", $("ks-look")]]) b.addEventListener("click", () => (kind === "length" ? withTimes(() => atSky && pick(kind, b)) : pick(kind, b)));

/* ---- The scene. */
function travelled() {
  sayAsked();
  keepAddress();
  rowsAsked = firstRows();
  const n = inYears().length;
  sayCount(countNow());
  $("ks-live").textContent = `${countGames(n)}${state.range ? `, ${yearsText(state.range)}` : ""}`;
  drawRows();
}
// A game's card beside its star; at the foot of the sky for a finger, which presses it to open the game.
let peeked = -1;
function peek(i, x, y, touch) {
  if (i === peeked && i >= 0) return;
  peeked = i;
  peekBox.hidden = i < 0;
  if (i < 0) return;
  const draw = () => {
    if (peeked !== i || sky.names[i] === undefined) return;
    peekBox.href = hrefOf(i);
    peekBox.setAttribute("aria-label", `${sky.names[i]}, ${aboutOf(i)}`);
    peekBox.replaceChildren(coverOf(i), el("span", { class: "ks-t" }, el("span", { class: "name", text: sky.names[i] }), el("small", { text: aboutOf(i) })), el("span", { class: "ks-n", text: String(sky.stars.renown[i]) }));
    peekBox.classList.toggle("touch", touch);
    if (touch) return;
    const w = peekBox.offsetWidth, h = peekBox.offsetHeight, free = host.free();
    peekBox.style.setProperty("--x", `${Math.round(x + 18 + w > free.right + 24 ? x - 18 - w : x + 18)}px`);
    peekBox.style.setProperty("--y", `${Math.round(Math.max(76, y - h / 2))}px`);
  };
  peekBox.hidden = sky.names[i] === undefined;
  draw();
  if (peekBox.hidden) namesFor([i]).then(() => { if (peeked === i) { peekBox.hidden = false; draw(); } }, () => {});
}
const links = () => [...rows.querySelectorAll("a")];
const host = {
  // The part of the scene nothing lies on: left of the list on a wide screen, under the count.
  free() {
    const r = stage.getBoundingClientRect(), side = panelBox.getBoundingClientRect(), say = $("ks-say").getBoundingClientRect(), beside = !NARROW.matches;
    return { left: beside ? say.left - r.left : 16, right: beside ? side.left - r.left - 36 : r.width - 16, top: beside ? Math.max(say.bottom - r.top + 28, r.height * 0.25) : say.bottom - r.top + 16 };
  },
  paused: () => pause.classList.contains("paused"),
  moved(range) { state.range = range; travelled(); },
  peek,
  platform(p) { state.platform = p; ask(); },
  pick,
  // A game to stand in the scene: its cover, its name, and what a press on its row does.
  card(i) {
    const a = el("a", { class: "ks-card", href: hrefOf(i), tabindex: "-1", "data-i": String(i) }, coverOf(i), el("span", { class: "ks-mirror" }, coverOf(i)),
      el("span", { class: "ks-t" }, el("span", { class: "name", text: nameAt(i) }), el("small", { text: aboutOf(i).split(" · ")[0] })));
    a.addEventListener("click", (e) => { if (plainClick(e, a)) depart(links(), a.querySelector(".g-cov"), rows.children.length); });
    return a;
  },
  open(i) {
    peek(i, 0, 0, false);
    const at = links().find((a) => +a.dataset.i === i);
    if (sky.names[i] === undefined) return;
    depart(at ? links() : [peekBox], peekBox.querySelector(".g-cov"), rows.children.length);
    go(hrefOf(i));
  },
};
peekBox.addEventListener("click", (e) => { if (plainClick(e, peekBox)) depart([peekBox], peekBox.querySelector(".g-cov"), rows.children.length); });
rows.addEventListener("click", (e) => { const a = e.target.closest("a"); if (plainClick(e, a)) depart(links(), a.querySelector(".g-cov"), rows.children.length); });
for (const [on, off] of [["pointerover", "pointerleave"], ["focusin", "focusout"]]) {
  rows.addEventListener(on, (e) => { const a = e.target.closest("a"); if (a && scene && e.pointerType !== "touch") scene.point(+a.dataset.i); });
  rows.addEventListener(off, () => { if (scene) scene.point(-1); });
}
$("ks-tonight").addEventListener("click", () => withTimes(() => { if (!atSky) return; state.length = TONIGHT; ask(); }));
$("ks-in").addEventListener("click", () => { if (scene) scene.zoom(0.5); });
$("ks-out").addEventListener("click", () => { if (scene) scene.zoom(2); });
$("ks-whole").addEventListener("click", () => { state.range = null; if (scene) scene.years(null); travelled(); stage.focus({ preventScroll: true }); });
function namePause() {
  const top = document.querySelector(".top"), text = top && (host.paused() ? top.dataset.play : top.dataset.pause);
  if (text) { pause.setAttribute("aria-label", text); pause.title = text; }
  pause.hidden = !MOTION.matches || !scene || !!LOOKS[lookNow()].still;
}
pause.addEventListener("click", () => { pause.classList.toggle("paused"); namePause(); if (scene) scene.play(true); });
MOTION.addEventListener("change", namePause);
let onScreen = true;
const playNow = () => { if (scene) scene.play(atSky && onScreen && !document.hidden); };
if ("IntersectionObserver" in window) new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; playNow(); }).observe(stage);
document.addEventListener("visibilitychange", playNow);

function openLook() {
  const name = lookNow();
  opening = opening || LOOKS[name].open().then((m) => {
    if (name !== lookNow()) return;          // another was chosen while this one was read
    scene = m.openScene(stage, host);
    // The scene is built, then it starts: two short tasks rather than one, so that the list answers in between.
    const mine = scene;
    setTimeout(() => {
      if (scene !== mine) return;
      stage.classList.add("live");
      namePause();
      playNow();
      dress();
      scene.show(found, state.range);
    });
  }, () => { opening = null; stage.classList.add("bare"); });
}
// The words and the button of the look chosen. The page is built with the sky's.
function sayLook() {
  const name = lookNow(), l = LOOKS[name], b = $("ks-look");
  stage.dataset.look = name;
  stage.classList.remove("bare");
  stage.tabIndex = l.still ? -1 : 0;
  stage.setAttribute("aria-label", t(l.stage));
  b.setAttribute("aria-label", `${t("x_look")}: ${t(`x_look_${name}`)}`);
  b.replaceChildren(icon(`i-ui-${l.icon}`), el("span", { text: t(`x_look_${name}`) }));
  for (const a of document.querySelectorAll("[data-place=all] span")) a.textContent = allIn();
}
// Another look over the same games: what was asked, the list and the address stay.
function setLook(name) {
  if (name === lookNow()) return;
  keepLook(name);
  sayLook();
  sayAsked();
  if (started) sayCount(countNow());
  peek(-1);
  if (scene) scene.close();
  scene = opening = null;
  stage.classList.remove("live");
  if (started) openLook();
}
sayLook();

/* ---- The place's games, before they are asked. */
let gathering = 0, keptThen = "";
async function gather() {
  const run = ++gathering;
  Object.assign(state, { among: null, loose: [], games: [] });
  await timesFor(state);
  if (state.place === "all") return run === gathering;
  if (state.place !== "mine") {
    state.among = [];
    await readPlaces();
    if (run === gathering) state.among = sky[state.place];
    return run === gathering;
  }
  keptThen = mineStamp();
  const list = state.share ? decodeShare(state.share) : await gamesIn(state.part), at = [], places = new Map(list.map((f, k) => [f.k.replace(/^u\//, ""), k]));
  const put = () => { state.among = at.filter((i) => i !== undefined); state.loose = list.filter((f, k) => at[k] === undefined); };
  if (run !== gathering) return false;
  state.games = list;
  put();
  // The best known are on the first page of names; the others light up as their page is read.
  let waiting = true;
  await new Promise((resolve) => {
    findRefs(places.keys(), (i, ref) => { at[places.get(ref)] = i; }, () => {
      if (run !== gathering) return;
      put();
      if (waiting) { waiting = false; resolve(); } else if (atSky) ask({ tell: false });
    }).then(resolve, resolve);
  });
  return run === gathering;
}

/* ---- The page: opened, and left for another view. */
let visits = 0;
export async function skyView(query, place) {
  const back = started && !atSky, next = { ...readAddress(query), place }, moved = atSky && place !== state.place;
  atSky = true;
  if (back) { panelBox.querySelector(".ks-list").scrollTop = listTop; peek(-1); playNow(); }
  const same = started && (place !== "mine" || keptThen === mineStamp()) && ["place", "share", "part", "q", "platform", "genre", "length"].every((k) => next[k] === state[k]) && String(next.range && spanOf(next.range)) === String(state.range && spanOf(state.range));
  if (same) return;
  Object.assign(state, next);
  box.value = state.q;
  if (started) {
    // The place is on the screen from its first line, also when the last one's list was scrolled.
    if (moved) window.scrollTo({ top: 0 });
    sayAsked();
    let ready = false;
    try { ready = await gather(); } catch (e) { $("ks-note").textContent = t("x_error"); }
    if (!ready) return;
    ask();
    if (state.q) { state.q = ""; searchNow(); }
    return;
  }
  const visit = ++visits;
  // The names first: the list is there, and the search answers, before the stars are.
  sayAsked();
  if (place !== "all") $("ks-count").textContent = titleIn(place);
  rowsAsked = firstRows();
  const names = readNames(0).then(() => { if (!sky.stars && state.place === "all" && !state.q && !state.platform && !state.genre && !state.length && !state.range) { found = choose(state); drawRows(); } });
  try { await Promise.all([names, readStars()]); } catch (e) {
    if (!sky.names.length) { $("ks-note").textContent = t("x_error"); return; }
  }
  if (visit !== visits) return;      // another place was asked while the stars were read
  started = true;
  if (!sky.stars) return;
  Object.assign(state, readAddress(query), { q: box.value });
  try { if (!await gather()) return; } catch (e) { $("ks-note").textContent = t("x_error"); }
  drawing++;
  found = choose(state);
  rowsAsked = firstRows();
  climbedTo(countNow());
  await ask({ tell: false }).then(() => drawRows(true));
  if (state.q) { state.q = ""; searchNow(); }
  (window.requestIdleCallback || setTimeout)(() => { openLook(); readPlaces().catch(() => {}); }, { timeout: 400 });
}
// The visitor's games changed while they are looked at: a game brought in, a copy saved.
document.addEventListener(LIB_CHANGED, async () => {
  if (!atSky || !started || state.place !== "mine" || state.share) return;
  if (await gather().catch(() => false)) ask({ tell: false });
});
export function leaveSky() {
  if (!atSky) return;
  listTop = panelBox.querySelector(".ks-list").scrollTop;
  atSky = false;
  if (sheetBox) sheetBox.close();
  if (scene) scene.play(false);
}
