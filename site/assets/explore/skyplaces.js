// The sky's places (`PLACES`, router.js): all of it, the week's most read games, the ones to come, the visitor's own (or
// a list someone shared). What each says of itself and of a game, and what it asks the scene to draw over its stars.
import { keptNote } from "./bridge.js";
import { LANG, countGames, el, icon, num, t } from "./core.js";
import { NO_DAY, dayFor, monthOf, sky } from "./skydata.js";

// How many games, in the place's words.
export const countIn = (place, n) => (n === 1 || place === "all" ? countGames(n) : t(`x_${place}_n`, { n: num(n) }));
export const titleIn = (place) => t({ all: "x_popular", week: "x_trending", soon: "x_soon_title", mine: "x_place_mine" }[place]);
export const noteIn = (place) => (place === "all" ? `${t("x_score")} / 100` : place === "mine" ? keptNote() : t(`x_${place}_note`));

// The heading a game stands under in the list: its month, or its series' when the first of it is already there.
export function groupIn(place, i) {
  if (place === "week") return sky.mates.has(i) ? t("x_same_series") : "";
  if (place !== "soon") return "";
  const m = monthOf(i), day = new Date(Date.UTC(Math.floor(m / 100), m % 100 === 99 ? 0 : m % 100, 1));
  return new Intl.DateTimeFormat(LANG, { year: "numeric", month: m % 100 === 99 ? undefined : "long", timeZone: "UTC" }).format(day);
}

// The figure at the end of a game's row: its renown, how much more it is read, or how long until it is out.
let away = null;
export function figureIn(place, i) {
  if (place === "mine") return null;                        // its state is said before (mygames.js)
  if (place === "week") return el("span", { class: "ks-n up", title: t("x_trend") }, icon("i-ui-arrow-up"), `${num(sky.rise.get(i) || 0)} %`);
  if (place !== "soon") return el("span", { class: "ks-n", title: t("x_score") }, num(sky.stars.renown[i]));
  const [day, precision] = dayFor(i);
  if (precision) return null;
  away = away || new Intl.RelativeTimeFormat(LANG, { numeric: "auto", style: "short" });
  const days = day - sky.today;
  return el("span", { class: "ks-n when", text: days < 45 ? away.format(days, "day") : away.format(Math.round(days / 30.4), "month") });
}

// What the scene is asked beside the stars to light (sky.js, "What every scene is").
export function lookOf(place, order) {
  if (place === "week") return { near: true, trails: new Map(order.slice(0, 60).map((i) => [i, sky.rise.get(i) || 0])) };
  if (place === "soon") return { near: true, span: [sky.today - 14, sky.today + 390], tall: true, bright: [...order].sort((a, b) => a - b).slice(0, 14) };
  // (past some sixty the lines are a tangle: the stars alone)
  if (place === "mine") return order.length > 60 ? { near: true } : { near: true, path: order.filter((i) => sky.stars.day[i] !== NO_DAY).sort((a, b) => sky.stars.at[a] - sky.stars.at[b]) };
  return {};
}

// The count goes from the last one to this one in little more than half a second; at once when `moving` is false.
let counting = 0, climbed = 0;
export const climbedTo = (n) => { climbed = n; };
export function climb(n, moving, say) {
  const from = climbed, start = performance.now();
  cancelAnimationFrame(counting);
  climbed = n;
  if (!moving || from === n || !n) { say(n); return; }
  const step = (now) => {
    const p = Math.min(1, (now - start) / 600);
    say(p < 1 ? Math.max(2, Math.round(from + (n - from) * (1 - (1 - p) ** 3))) : n);
    if (p < 1) counting = requestAnimationFrame(step);
  };
  counting = requestAnimationFrame(step);
}
