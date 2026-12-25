// What finds a game, the same on every screen of the explorer: one search field, and a button for each filter (the
// platform, the genre, the length, the years) that opens its list in a dialog. The screen in front gives a source
// (`useBar`), and a filter changes that screen:
//   kinds               the filters it has, among "platform", "genre", "length", "years"
//   state()             { place, q, platform, genre, length, range, among }: what is asked now
//   set(kind, value)    a filter was chosen
//   typed(words)        the search changed; `wait`: how long after the last key (ms)
//   order()             the games found, whose decades the years' list counts
//   first()             the first game of the list, where the arrow down goes
//   real                only the platforms that have lists of their own, no family (the figures, the games to play)
//   fine()              { text, href } or { text, press }: the button to all the other filters; null for none
import { $, PLATFORMS, el, get, icon, iconOf, labelOf, num, t } from "./core.js";
import { yearsText } from "./asked.js";
import { choiceName } from "./platforms.js";
import { NO_DAY, choose, columnsFor, counts, dayOfYear, readStars, sky, yearOfDay } from "./skydata.js";
import { lengthName, lengthRows, timesThere } from "./skylength.js";
import { chooseMine, mineRow, myChoice } from "./myplatforms.js";
import { familyRows, openPick, pickBox } from "./skypick.js";

const box = $("ks-q"), panelBox = $("ks-panel"), fine = $("ks-fine");
let source = null, open = null, typing = 0;

/* ---- The buttons say what is asked. */
export function sayBar() {
  const state = source.state(), there = (kind) => source.kinds.includes(kind);
  for (const [kind, on, text] of [["platform", state.platform, choiceName(state.platform)], ["genre", state.genre, labelOf("genres", state.genre)],
    ["length", state.length, lengthName(state.length)], ["years", state.range, state.range && yearsText(state.range)]]) {
    const b = $(`ks-${kind}`);
    b.hidden = !there(kind) || (kind === "length" && !timesThere());
    b.firstElementChild.textContent = on ? text : b.dataset.none;
    b.classList.toggle("on", !!on);
    b.setAttribute("aria-label", on ? `${b.dataset.none}: ${text}` : b.dataset.none);
  }
  const more = source.fine();
  fine.hidden = !more;
  fine.classList.toggle("press", !!(more && more.press));
  if (more) fine.lastElementChild.textContent = more.text;
}
fine.addEventListener("click", () => { const { href, press } = source.fine() || {}; if (press) press(); else if (href) location.hash = href; });
// Another screen takes the bar: its words in the field, its filters on the buttons.
export function useBar(next) {
  clearTimeout(typing);
  if (open && next !== source) open.close();
  source = next;
  const { q } = next.state();
  if (box.value.trim() !== q.trim()) box.value = q;
  sayBar();
}

/* ---- The search field. */
box.addEventListener("input", () => { clearTimeout(typing); typing = setTimeout(() => source.typed(box.value), source.wait); });
box.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && box.value) { e.preventDefault(); clearTimeout(typing); box.value = ""; source.typed(""); }
  if (e.key === "Enter" || e.key === "ArrowDown") {
    e.preventDefault();
    clearTimeout(typing);
    source.typed(box.value);
    const a = source.first();
    if (a) a.focus();
  }
});

/* ---- A filter's list. */
// How many games each platform has here. The week's and the coming ones are each platform's own (tools/sky.py): their
// file says how many, for all the genres and lengths.
async function perPlatform(state) {
  if (state.place !== "week" && state.place !== "soon") return new Map(counts("platforms", state));
  const { on } = await get("x/sky/places.json");
  return new Map(Object.entries(on).map(([id, n]) => [id.replace("family-", "family:"), n[state.place === "week" ? 0 : 1]]));
}
// With words asked, the lists count the games they find, when they find some.
function countedOf(state) {
  const found = state.q.trim() && !state.among ? choose({ q: state.q }).order : [];
  return found.length ? { ...state, among: found } : state;
}
export async function pick(kind, button) {
  const mine = source;
  try { await readStars(); await columnsFor({ genre: kind === "genre" || mine.state().genre, length: kind === "length" || mine.state().length }); } catch (e) { $("ks-note").textContent = t("x_error"); return; }
  const state = countedOf(mine.state()), games = kind === "platform" ? await perPlatform(state) : null;
  if (mine !== source || open) return;
  const find = el("input", { type: "search", autocomplete: "off", spellcheck: "false", placeholder: t("x_plat_find"), "aria-label": t("x_plat_find") });
  const list = el("ul", {}), dialog = open = pickBox(button, kind === "platform" ? [find, list] : [list]);
  // A place's figures are for all the genres and lengths: with one asked, the platforms go without.
  const bare = kind === "platform" && (state.place === "week" || state.place === "soon") && (state.genre || state.length);
  const line = (value, name, count, on, ico) => {
    const b = el("button", { type: "button", "aria-pressed": String(on), autofocus: on ? "" : null }, ico || null, el("span", { text: name }), count === null || count === undefined || bare ? null : el("small", { text: num(count) }));
    b.addEventListener("click", () => { dialog.close(); mine.set(kind, value); });
    return el("li", {}, b);
  };
  if (kind === "years") {
    const s = sky.stars, per = new Map(), order = mine.order(), now = state.range && yearsText(state.range);
    for (const i of order) if (s.day[i] !== NO_DAY) { const y = Math.floor(yearOfDay(s.day[i]) / 10) * 10; per.set(y, (per.get(y) || 0) + 1); }
    list.append(line(null, t("x_all_years"), order.length, !state.range), ...[...per].filter(([y]) => y >= 1970).sort((a, b) => b[0] - a[0]).map(([y, n]) => {
      const range = [dayOfYear(y), dayOfYear(y + 10)];
      return line(range, yearsText(range), n, now === yearsText(range));
    }));
  } else if (kind === "platform") {
    if (mine.real) for (const id of games.keys()) if (!PLATFORMS.includes(id)) games.delete(id);
    const families = familyRows(games, state.platform, line, mine.real), own = myChoice(), placed = state.place === "week" || state.place === "soon";
    // The visitor's own first: said the first time, one press after.
    const heads = mine.real ? [] : [line("", t("x_search_all"), null, !state.platform),
      mineRow(line, own ? games.get(own) ?? (placed ? null : choose({ ...state, platform: own }).order.length) : null, state.platform, () => { dialog.close(); chooseMine(button, panelBox, new Set(sky.stars.platforms), (value) => mine.set("platform", value)); })];
    list.append(...heads, ...families.rows);
    find.addEventListener("input", () => { for (const row of heads) row.hidden = !!find.value.trim(); families.find(find.value); });
  } else if (kind === "length") {
    list.append(...lengthRows(state, line));
  } else {
    list.append(line("", t("x_all_genres"), null, !state.genre), ...counts("genres", state).map(([v, n]) => line(v, labelOf("genres", v), n, state.genre === v, iconOf("genres", v))));
  }
  dialog.addEventListener("close", () => { open = null; });
  openPick(dialog, button, panelBox);
  const on = list.querySelector("[aria-pressed='true']");
  if (on && window.matchMedia("(max-width: 56.1875em)").matches) on.focus();
}
export const closePick = () => { if (open) open.close(); };
for (const kind of ["platform", "genre", "length", "years"]) $(`ks-${kind}`).addEventListener("click", () => pick(kind, $(`ks-${kind}`)));
fine.prepend(icon("i-ui-sliders-horizontal") || "");
