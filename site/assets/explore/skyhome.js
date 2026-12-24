// The explorer's first page: the scene (sky.js), and beside it what finds a game, which every scene shares: the search,
// the platform, the genre, the years, and the list that follows them. The address keeps what is asked:
//   #all/home?q=<words>&platform=<id>&genre=<key>&years=<from>-<to>
// The list and the search work on their own; the scene is asked once the list is drawn (`SCENES`, one a look).
import { $, LANG, el, icon, iconOf, labelOf, num, t, ymd } from "./core.js";
import { namedCover } from "./land.js";
import { cover, tileOrigins } from "./media.js";
import { gameHref, shortName, storeName } from "./platforms.js";
import { NO_DAY, choose, counts, dayOfYear, namesFor, pageCount, readNames, readStars, sky, yearOfDay } from "./skydata.js";
import { MOTION, depart, plainClick } from "./tiles.js";
import { go } from "./router.js";

const SCENES = { sky: () => import("./sky.js") };
const stage = $("ks-stage"), box = $("ks-q"), rows = $("ks-rows"), moreRows = $("ks-more"), panelBox = $("ks-panel"), peekBox = $("ks-peek"), pause = $("ks-pause");
const NARROW = window.matchMedia("(max-width: 899px)");
const state = { q: "", platform: "", genre: "", range: null };
let found = { order: [], match: null }, scene = null, opening = null, shown = 0, rowsAsked = 0, started = false, atSky = false, listTop = 0, drawing = 0;
const firstRows = () => (NARROW.matches ? 12 : 40);

/* ---- The address. */
const spanOf = ([a, b]) => [yearOfDay(a + 20), yearOfDay(b - 20)];
const yearsText = (range) => { const [a, b] = spanOf(range); return a === b ? String(a) : `${a}–${b}`; };
function keepAddress() {
  if (!atSky) return;
  const q = new URLSearchParams();
  if (state.q.trim()) q.set("q", state.q.trim());
  if (state.platform) q.set("platform", state.platform);
  if (state.genre) q.set("genre", state.genre);
  if (state.range) q.set("years", spanOf(state.range).join("-"));
  const text = q.toString(), hash = text ? `#all/home?${text}` : "#all/home";
  if (location.hash !== hash && (text || location.hash)) history.replaceState(history.state, "", hash);
}
function readAddress(query) {
  const y = /^(\d{4})-(\d{4})$/.exec(query.get("years") || ""), s = sky.stars, known = (kind, v) => (!v || (s && !s[kind].includes(v)) ? "" : v);
  return { q: query.get("q") || "", platform: known("platforms", query.get("platform")), genre: known("genres", query.get("genre")),
    range: y && +y[1] <= +y[2] ? [dayOfYear(+y[1]), dayOfYear(+y[2] + 1)] : null };
}

/* ---- The list. */
const refOf = (i) => { const ref = sky.refs[i], at = ref.indexOf("/"); return at < 0 ? ["u", ref] : [ref.slice(0, at), ref.slice(at + 1)]; };
const hrefOf = (i) => gameHref(...refOf(i));
const coverOf = (i) => { const [kind, id] = refOf(i); return cover(tileOrigins(kind, id, sky.pics[i]), () => namedCover(sky.refs[i], sky.names[i])); };
// "2018 · Switch, Steam + 3"; a game to come says its day.
function aboutOf(i) {
  const s = sky.stars;
  if (!s) return "";
  const on = s.sets.platforms[s.platformsOf[i]].map((k) => shortName(s.platforms[k])), d = s.day[i];
  const date = new Date(d * 864e5), when = d === NO_DAY ? "" : d > sky.today && !s.precision[i]
    ? ymd(date.getUTCFullYear() * 10000 + (date.getUTCMonth() + 1) * 100 + date.getUTCDate()) : String(yearOfDay(d));
  return [when, on.length > 3 ? `${on.slice(0, 2).join(", ")} + ${num(on.length - 2)}` : on.join(", ")].filter(Boolean).join(" · ");
}
function rowOf(i) {
  const a = el("a", { class: "ks-row", href: hrefOf(i), "data-i": String(i) }, coverOf(i), el("span", { class: "ks-t" }, el("span", { class: "name", text: sky.names[i] }), el("small", { text: aboutOf(i) })),
    sky.stars ? el("span", { class: "ks-n", title: t("x_score") }, String(sky.stars.renown[i])) : null);
  return el("li", {}, a);
}
const inYears = () => (state.range && sky.stars ? found.order.filter((i) => sky.stars.at[i] >= state.range[0] && sky.stars.at[i] <= state.range[1]) : found.order);
async function drawRows(again) {
  const mine = ++drawing, near = inYears(), asked = near.slice(0, rowsAsked);
  $("ks-title").textContent = state.q.trim() ? t("x_sky_found") : t("x_popular");
  $("ks-note").textContent = near.length ? (state.range ? `${near.length === 1 ? t("x_count_one") : t("x_count", { n: num(near.length) })} · ${yearsText(state.range)}` : `${t("x_score")} / 100`) : "";
  if (asked.some((i) => sky.names[i] === undefined)) {
    try { await namesFor(asked); } catch (e) { $("ks-note").textContent = t("x_error"); }
    if (mine !== drawing) return;
    if (scene) scene.redraw();
  }
  const list = asked.filter((i) => sky.names[i] !== undefined), old = again ? [] : [...rows.children].map((li) => +li.firstElementChild.dataset.i);
  // "Show more" adds to what is there; anything else is a new list, from its top.
  if (!again && old.length && old.length < list.length && old.every((i, k) => i === list[k])) rows.append(...list.slice(old.length).map(rowOf));
  else if (again || old.length !== list.length || old.some((i, k) => i !== list[k])) { rows.replaceChildren(...list.map(rowOf)); if (!again) panelBox.querySelector(".ks-list").scrollTop = 0; }
  moreRows.hidden = near.length <= rowsAsked;
  $("ks-none").hidden = near.length > 0;
  const facets = new URLSearchParams(state.genre ? [["genres", state.genre]] : []).toString(), all = $("ks-all");
  all.hidden = !state.platform;
  if (state.platform) { all.href = `#${state.platform}/browse${facets ? `?${facets}` : ""}`; all.textContent = `${t("x_empty_browse")} · ${storeName(state.platform)}`; }
}
moreRows.addEventListener("click", async () => {
  const from = rows.children.length;
  rowsAsked += 40;
  await drawRows();
  if (rows.children[from]) rows.children[from].firstElementChild.focus({ preventScroll: true });
});

/* ---- What is asked: the count, the words under it, the three buttons. */
let counting = 0;
function sayCount(n) {
  const title = $("ks-count"), say = (v) => { title.textContent = v === 0 ? t("x_nothing") : v === 1 ? t("x_count_one") : t("x_count", { n: num(v) }); };
  cancelAnimationFrame(counting);
  if (!started || !MOTION.matches || !atSky || shown === n || !n) { shown = n; say(n); return; }
  const from = shown, start = performance.now();
  shown = n;
  const step = (now) => {
    const p = Math.min(1, (now - start) / 600);
    say(p < 1 ? Math.max(2, Math.round(from + (n - from) * (1 - (1 - p) ** 3))) : n);
    if (p < 1) counting = requestAnimationFrame(step);
  };
  counting = requestAnimationFrame(step);
}
function sayAsked() {
  const words = [state.q.trim() && `“${state.q.trim()}”`, state.platform && storeName(state.platform), state.genre && labelOf("genres", state.genre)].filter(Boolean);
  $("ks-line").replaceChildren(...(words.length ? [words.join(", ")] : [el("span", { text: t("x_sky_line") }), el("span", { text: t("x_sky_short") })]));
  for (const [id, on, text] of [["ks-platform", state.platform, storeName(state.platform)], ["ks-genre", state.genre, labelOf("genres", state.genre)], ["ks-years", state.range, state.range && yearsText(state.range)]]) {
    const b = $(id);
    b.firstElementChild.textContent = on ? text : b.dataset.none;
    b.classList.toggle("on", !!on);
    b.setAttribute("aria-label", on ? `${b.dataset.none}: ${text}` : b.dataset.none);
  }
  $("ks-whole").hidden = !state.range;
}
function ask({ refit = true, tell = true } = {}) {
  found = choose(state);
  // Nothing has the words as typed: the names a slip away from them.
  if (!found.order.length && state.q.trim().length > 3) found = choose(state, true);
  rowsAsked = firstRows();
  if (scene) { peek(-1); scene.point(-1); }
  sayCount(found.order.length);
  sayAsked();
  keepAddress();
  if (scene) scene.show(found, refit ? state.range : state.range || undefined);
  if (tell) $("ks-live").textContent = found.order.length === 1 ? t("x_count_one") : t("x_count", { n: num(found.order.length) });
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
  if (!q.trim() || every === true) return;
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
  const li = e.target.closest("li"), to = li && (e.key === "ArrowDown" ? li.nextElementSibling : li.previousElementSibling);
  e.preventDefault();
  if (to) to.firstElementChild.focus(); else if (e.key === "ArrowUp") box.focus();
});

/* ---- The platform, the genre and the years: a list each, in a dialog. */
let sheetBox = null;
function pick(kind, button) {
  if (!sky.stars) return;
  const find = el("input", { type: "search", autocomplete: "off", spellcheck: "false", placeholder: t("x_plat_find"), "aria-label": t("x_plat_find") });
  const list = el("ul", {}), close = el("button", { type: "button", class: "ks-close", "aria-label": t("x_close") }, icon("i-ui-x"));
  const dialog = sheetBox = el("dialog", { class: "ks-pick", "aria-label": button.dataset.none },
    el("div", { class: "ks-pick-head" }, el("h2", { text: button.dataset.none }), close), kind === "platform" ? find : null, list);
  const line = (value, name, count, on, ico) => {
    const b = el("button", { type: "button", "aria-pressed": String(on), autofocus: on ? "" : null }, ico || null, el("span", { text: name }), count === null ? null : el("small", { text: num(count) }));
    b.addEventListener("click", () => { dialog.close(); if (kind === "years") { state.range = value; if (scene) scene.years(value); travelled(); } else { state[kind] = value; ask(); } });
    return el("li", {}, b);
  };
  if (kind === "years") {
    const s = sky.stars, per = new Map();
    for (const i of found.order) if (s.day[i] !== NO_DAY) { const y = Math.floor(yearOfDay(s.day[i]) / 10) * 10; per.set(y, (per.get(y) || 0) + 1); }
    const now = state.range && yearsText(state.range);
    list.append(line(null, t("x_all_years"), found.order.length, !state.range), ...[...per].filter(([y]) => y >= 1970).sort((a, b) => b[0] - a[0]).map(([y, n]) => {
      const range = [dayOfYear(y), dayOfYear(y + 10)];
      return line(range, yearsText(range), n, now === yearsText(range));
    }));
  } else {
    const all = counts(`${kind}s`, state), name = (v) => (kind === "platform" ? storeName(v) : labelOf("genres", v));
    list.append(line("", kind === "platform" ? t("x_search_all") : t("x_all_genres"), null, !state[kind]),
      ...all.map(([v, n]) => line(v, name(v), n, state[kind] === v, kind === "genre" ? iconOf("genres", v) : null)));
    find.addEventListener("input", () => { const q = find.value.trim().toLocaleLowerCase(LANG); for (const li of list.children) li.hidden = !!q && !li.textContent.toLocaleLowerCase(LANG).includes(q); });
  }
  close.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener("close", () => { dialog.remove(); sheetBox = null; button.setAttribute("aria-expanded", "false"); button.focus({ preventScroll: true }); });
  document.body.append(dialog);
  // Under its button on a wide screen; from the foot of a phone (sky.css).
  const r = button.getBoundingClientRect(), side = panelBox.getBoundingClientRect();
  dialog.style.setProperty("--x", `${side.left + 14}px`);
  dialog.style.setProperty("--y", `${r.bottom + 8}px`);
  dialog.style.setProperty("--w", `${side.width - 28}px`);
  button.setAttribute("aria-expanded", "true");
  dialog.showModal();
  if (NARROW.matches) list.querySelector("[aria-pressed='true']").focus();
}
for (const [kind, b] of [["platform", $("ks-platform")], ["genre", $("ks-genre")], ["years", $("ks-years")]]) b.addEventListener("click", () => pick(kind, b));

/* ---- The scene. */
function travelled() {
  sayAsked();
  keepAddress();
  rowsAsked = firstRows();
  const n = inYears().length;
  $("ks-live").textContent = `${t("x_count", { n: num(n) })}${state.range ? `, ${yearsText(state.range)}` : ""}`;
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
$("ks-in").addEventListener("click", () => { if (scene) scene.zoom(0.5); });
$("ks-out").addEventListener("click", () => { if (scene) scene.zoom(2); });
$("ks-whole").addEventListener("click", () => { state.range = null; if (scene) scene.years(null); travelled(); stage.focus({ preventScroll: true }); });
function namePause() {
  const top = document.querySelector(".top"), text = top && (host.paused() ? top.dataset.play : top.dataset.pause);
  if (text) { pause.setAttribute("aria-label", text); pause.title = text; }
  pause.hidden = !MOTION.matches || !scene;
}
pause.addEventListener("click", () => { pause.classList.toggle("paused"); namePause(); if (scene) scene.play(true); });
MOTION.addEventListener("change", namePause);
let onScreen = true;
const playNow = () => { if (scene) scene.play(atSky && onScreen && !document.hidden); };
if ("IntersectionObserver" in window) new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; playNow(); }).observe(stage);
document.addEventListener("visibilitychange", playNow);

function openLook() {
  opening = opening || SCENES.sky().then((m) => {
    scene = m.openScene(stage, host);
    stage.classList.add("live");
    namePause();
    playNow();
    scene.show(found, state.range);
  }, () => { opening = null; });
}

/* ---- The page: opened, and left for another view. */
export async function skyView(query) {
  const back = started && !atSky, next = readAddress(query);
  atSky = true;
  if (back) { panelBox.querySelector(".ks-list").scrollTop = listTop; peek(-1); playNow(); }
  const same = started && ["q", "platform", "genre"].every((k) => next[k] === state[k]) && String(next.range && spanOf(next.range)) === String(state.range && spanOf(state.range));
  if (same) return;
  Object.assign(state, next);
  box.value = state.q;
  if (started) { ask(); if (state.q) { state.q = ""; searchNow(); } return; }
  // The names first: the list is there, and the search answers, before the stars are.
  sayAsked();
  rowsAsked = firstRows();
  const names = readNames(0).then(() => { if (!sky.stars && !state.q && !state.platform && !state.genre && !state.range) { found = choose(state); drawRows(); } });
  try { await Promise.all([names, readStars()]); } catch (e) {
    if (!sky.names.length) { $("ks-note").textContent = t("x_error"); return; }
  }
  started = true;
  if (!sky.stars) return;
  Object.assign(state, readAddress(query), { q: box.value });
  drawing++;
  found = choose(state);
  rowsAsked = firstRows();
  shown = found.order.length;
  await ask({ tell: false }).then(() => drawRows(true));
  if (state.q) { state.q = ""; searchNow(); }
  (window.requestIdleCallback || setTimeout)(openLook, { timeout: 400 });
}
export function leaveSky() {
  if (!atSky) return;
  listTop = panelBox.querySelector(".ks-list").scrollTop;
  atSky = false;
  if (sheetBox) sheetBox.close();
  if (scene) scene.play(false);
}
