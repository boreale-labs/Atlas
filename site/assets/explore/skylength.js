// How long a game takes, on the explorer's first page (skyhome.js): the lengths to choose from, the time at the end of a
// game's row, "Short games for tonight", and the one game drawn among many. The times are the stars' (skydata.js).
import { $, LANG, S, el, icon, num, t } from "./core.js";
import { favHref } from "./favs.js";
import { roulette } from "./home.js";
import { LENGTHS, SOLID, fewText, lengthKey, saidLength, saidTime } from "./length.js";
import { gameOf } from "./library.js";
import { go } from "./router.js";
import { lengthCounts, readTimes, sky, timeOf } from "./skydata.js";

export const TONIGHT = LENGTHS[0][0];
const DRAWN_AMONG = 400;      // the best known games one is drawn among
export const timesThere = () => !!(sky.stars && sky.stars.timed);
// The times, where what is asked needs them; without them, the visitor's own games still show.
export const timesFor = ({ length, place }) => (length || place === "mine" ? readTimes().catch((e) => { if (length) throw e; }) : null);
export const withTimes = (then) => readTimes().then(then, () => { $("ks-note").textContent = t("x_error"); });
// A length of the address, "" for one that is none, or when there are no times.
export const lengthIn = (key) => (LENGTHS.some(([k]) => k === key) && (!sky.stars || sky.stars.timed) ? key : "");
export const lengthName = (key) => S[`x_len_${key}`] || key;
// The lengths of the dialog, each with its hours; `line(value, name, count, on, icon)` makes a choice.
export const lengthRows = (state, line) => [line("", t("x_all_lengths"), null, !state.length),
  ...lengthCounts(state).map(([key, n]) => line(key, `${lengthName(key)} · ${saidLength(key, LANG)}`, n, state.length === key, icon("i-ui-hourglass"))), el("li", { class: "ks-source", text: t("x_tf_note") })];

// The time of a game at the end of its row, and how few said so.
export function timeFigure(i) {
  const minutes = timeOf(i);
  if (!minutes) return null;
  const few = fewText(sky.stars.answers[i], t);
  return el("span", { class: "ks-n time", title: t("x_tf_title") }, saidTime(minutes, LANG), few ? el("small", { text: few }) : null);
}

// One game among these stars, by the roulette.
export function pickButton(among) {
  const b = el("button", { type: "button" }, icon("i-ui-dices"), t("x_lib_pick"));
  b.addEventListener("click", () => {
    const any = () => among[Math.floor(Math.random() * among.length)], one = any(), ref = sky.refs[one];
    if (ref) roulette(Array.from({ length: 13 }, () => sky.names[any()]), sky.names[one], () => go(favHref(ref.includes("/") ? ref : `u/${ref}`)));
  });
  return b;
}
// The way to the short games, after the filters: there while no length is asked and some of these games are short (or may be: the times are read at the first press).
export function drawTonight(state, orderOf) {
  const b = $("ks-tonight"), there = timesThere() && state.place === "all" && !state.length && !state.q.trim() && (!sky.stars.lengths || orderOf().some((i) => lengthKey(timeOf(i)) === TONIGHT));
  if (there && !b.querySelector("svg")) b.prepend(icon("i-ui-moon"));
  if (!there && document.activeElement === b) $("ks-length").focus({ preventScroll: true });
  b.hidden = !there;
}
// Over the games of a length: one of them. A game few have timed is not drawn.
export function lengthActs(state, order) {
  if (!timesThere() || !state.length || state.q.trim()) return [];
  const known = order.filter((i) => sky.stars.answers[i] >= SOLID && sky.names[i] !== undefined).slice(0, DRAWN_AMONG);
  return known.length > 2 ? [pickButton(known)] : [];
}

// What is left to finish of the visitor's games: "" when no time of theirs is known.
export function leftToFinish(among) {
  if (!timesThere() || !sky.stars.lengths) return "";
  const open = (among || []).filter((i) => { const g = i >= 0 && sky.refs[i] && gameOf([sky.refs[i].includes("/") ? sky.refs[i] : `u/${sky.refs[i]}`]); return g && (g.s === "owned" || g.s === "playing"); });
  const known = open.filter(timeOf), sum = known.reduce((n, i) => n + timeOf(i), 0);
  return sum ? t("x_tf_mine", { h: saidTime(sum, LANG), k: num(known.length), n: num(open.length) }) : "";
}
