// The releases, week by week (#all/releases?week=<a day of it>&platform=<id>&genres=<key>&length=<key>): the days of a
// week with the games out on each, on every platform or on those asked, and the weeks around it with how many each has.
// Loaded when it is first opened (show.js). The data: x/releases.json (tools/releases.py).
import { choiceIn, placeHref, skyHref } from "./asked.js";
import { sayBand } from "./band.js";
import { leaveBrowse } from "./browse.js";
import { followLink } from "./calendar.js";
import { placeholders } from "./chrome.js";
import { LANG, countGames, el, get, icon, results, sheet, t } from "./core.js";
import { myChoice } from "./myplatforms.js";
import { FAMILIES, membersOf, namedOn } from "./platforms.js";
import { action, setStatus } from "./router.js";
import { releasesBox } from "./show.js";
import { DAY_MS, NO_DAY, call, choose, columnsFor, readStars, sky, yearOfDay } from "./skydata.js";
import { lengthIn } from "./skylength.js";
import { coverOf, hrefOf, nameAt } from "./starrow.js";
import { depart, figureOf, line, plainClick } from "./tiles.js";

// Where a game is by a link or a subscription: the filters have them, no text says it came out there (tools/releases.py).
const SILENT = ["epic", "eaplay"];
const ELSEWHERE = 14;        // days after its first release from which a game says it was out before
const SOON = 60;             // days either side of the week that the scene shows

// Days are counted from 1970-01-01, a Thursday; a week goes from Monday to Sunday.
export const mondayOf = (day) => day - ((day + 3) % 7);
export const isoDay = (day) => new Date(day * DAY_MS).toISOString().slice(0, 10);
// The Monday of the week an address asks for: this one's when it says none, the nearest when it is not held.
export function weekIn(text, today, from, to) {
  const asked = /^\d{4}-\d{2}-\d{2}$/.test(text || "") ? Date.parse(`${text}T00:00:00Z`) / DAY_MS : NaN;
  return mondayOf(Math.min(to, Math.max(from, Number.isNaN(asked) ? today : asked)));
}
// The releases that answer: on one of `wanted` (null for any), and `lit` (1 for a star that has the genre and the length).
export const releasesOn = (all, wanted, lit) => all.filter((r) => (!wanted || r.on.some((p) => wanted.includes(p))) && (!lit || lit[r.i]));
// How many games each platform and each choice of several has among these: a Map; a game with two days in the week is one.
export function perPlace(list, choices) {
  const per = new Map(), add = (key, i) => { if (!per.has(key)) per.set(key, new Set()); per.get(key).add(i); };
  for (const r of list) {
    for (const p of r.on) add(p, r.i);
    for (const [value, ids] of choices) if (ids.some((p) => r.on.includes(p))) add(value, r.i);
  }
  return new Map([...per].map(([key, games]) => [key, games.size]));
}

let read = null;
// { from, to, all: [{ day, i, on }] }, by day, the best known first.
function readReleases() {
  read = read || Promise.all([get("x/releases.json"), readStars()]).then(([d]) => ({ from: d.from, to: d.to, all: d.days.flatMap(([day, rows]) => rows.map(([i, ref, name, pic, on]) => {
    call(i, ref, name, pic);
    return { day, i, on: on.map((k) => d.platforms[k]) };
  })) })).catch((e) => { read = null; throw e; });
  return read;
}

const format = (options) => new Intl.DateTimeFormat(LANG, { timeZone: "UTC", ...options }), dateOf = (day) => new Date(day * DAY_MS);
const rangeOf = (monday) => format({ day: "numeric", month: "long", year: "numeric" }).formatRange(dateOf(monday), dateOf(monday + 6));

function rowOf({ day, i, on }, platform) {
  const first = sky.stars.day[i], { named, more } = namedOn(on.filter((p) => !SILENT.includes(p)), platform, 4);
  const about = [named.join(", ") + (more ? ` + ${more}` : ""), first !== NO_DAY && day - first > ELSEWHERE && yearOfDay(first) < yearOfDay(day) ? t("x_first_out", { date: String(yearOfDay(first)) }) : ""];
  return el("li", {}, line(hrefOf(i), coverOf(i), nameAt(i), about.filter(Boolean).join(" · "), sky.stars.renown[i] ? [figureOf("popular", sky.stars.renown[i])] : [], i));
}
// The weeks there are, each as high as the games it has: the way from one to another.
function weeksOf(list, data, monday, hrefTo) {
  const per = new Map(), now = mondayOf(sky.today), short = format({ day: "numeric", month: "short" });
  for (const r of list) { const m = mondayOf(r.day); if (!per.has(m)) per.set(m, new Set()); per.get(m).add(r.i); }
  const most = Math.max(1, ...[...per.values()].map((s) => s.size)), out = [];
  for (let m = data.from; m <= data.to; m += 7) {
    const n = per.get(m)?.size || 0, bar = el("i", { "aria-hidden": "true" });
    bar.style.setProperty("--h", String(Math.sqrt(n / most)));
    out.push(el("li", {}, el("a", { href: hrefTo(m), "data-go": `w${m}`, "aria-current": m === monday ? "true" : null, class: m === now ? "now" : null, "aria-label": `${n} ${short.format(dateOf(m))}: ${m === now ? `${t("x_place_week")}, ` : ""}${rangeOf(m)}, ${countGames(n)}` },
      bar, el("b", { text: String(n) }), " ", el("small", { text: short.format(dateOf(m)) }))));
  }
  return el("ol", { class: "rel-weeks", "aria-label": t("x_rel_weeks") }, ...out);
}

export async function releasesView(query) {
  const here = location.hash, platform = choiceIn(query), genre = query.get("genres") || "", length = lengthIn(query.get("length"));
  leaveBrowse();
  sheet.hidden = true;
  results.hidden = true;
  // From a week to the next the page stays as it is until the other is there.
  if (!releasesBox.firstElementChild) { setStatus(t("x_loading")); placeholders(releasesBox); }
  const [data] = await Promise.all([readReleases(), columnsFor({ genre, length })]);
  if (location.hash !== here) return;
  const monday = weekIn(query.get("week"), sky.today, data.from, data.to), lit = genre || length ? choose({ genre, length }).match : null;
  const hrefTo = (m) => { const p = new URLSearchParams(query); p.delete("week"); if (m !== mondayOf(sky.today)) p.set("week", isoDay(m)); return skyHref("releases", p); };
  const wanted = platform ? membersOf(platform) : null, inWeek = data.all.filter((r) => mondayOf(r.day) === monday);
  const all = releasesOn(data.all, wanted, lit), list = all.filter((r) => mondayOf(r.day) === monday), order = [...new Set(list.map((r) => r.i))].sort((a, b) => a - b);
  const match = new Uint8Array(sky.n);
  for (const i of order) match[i] = 1;
  const mine = myChoice(), choices = [...FAMILIES.filter((f) => f.value).map((f) => [f.value, f.ids]), ...(mine.includes(".") ? [[mine, membersOf(mine)]] : [])];
  sayBand(t(monday === mondayOf(sky.today) ? "x_rel_this" : "x_releases"), 0, { order, match, rank: [], near: true, span: [monday - SOON, monday + 7 + SOON] },
    [...new Set(releasesOn(inWeek, wanted, null).map((r) => r.i))].sort((a, b) => a - b), perPlace(releasesOn(inWeek, null, lit), choices));
  setStatus("");

  const way = (m, key, ico) => (m >= data.from && m <= data.to ? el("a", { class: "rel-way", href: hrefTo(m), "data-go": key, "aria-label": t(`x_rel_${key}`), title: t(`x_rel_${key}`) }, icon(`i-ui-${ico}`)) : el("span", { class: "rel-way" }));
  const head = el("div", { class: "rel-head" }, way(monday - 7, "prev", "chevron-left"),
    el("p", {}, el("strong", { text: rangeOf(monday) }), el("span", { class: "dim", text: countGames(order.length) })), way(monday + 7, "next", "chevron-left"));
  const long = format({ weekday: "long", day: "numeric", month: "long" }), near = new Intl.RelativeTimeFormat(LANG, { numeric: "auto" });
  const days = [...new Set(list.map((r) => r.day))].map((day) => el("section", { class: day < sky.today ? "rel-day past" : "rel-day" },
    el("h3", {}, el("time", { datetime: isoDay(day), text: long.format(dateOf(day)) }), Math.abs(day - sky.today) < 2 ? el("small", { text: near.format(day - sky.today, "day") }) : null),
    el("ol", {}, ...list.filter((r) => r.day === day).map((r) => rowOf(r, platform)))));
  const plain = skyHref("releases", query.get("week") ? { week: query.get("week") } : {});
  const none = el("div", { class: "rel-none" }, el("p", { text: t("x_rel_none") }), platform || lit ? el("p", { class: "empty-actions" }, action(t("x_clear"), plain)) : null);
  const foot = el("div", { class: "rel-foot" }, el("p", { class: "dim", text: t("x_rel_note") }),
    el("p", {}, followLink(platform), el("a", { href: placeHref("soon", { platform, genre, length }) }, icon("i-ui-calendar"), t("x_upcoming"))));

  const held = releasesBox.contains(document.activeElement) ? document.activeElement.dataset.go : "";
  const weeks = weeksOf(all, data, monday, hrefTo);
  releasesBox.replaceChildren(head, weeks, ...(days.length ? days : [none]), foot);
  releasesBox.hidden = false;
  if (held) (releasesBox.querySelector(`[data-go="${held}"]`) || weeks.querySelector("[aria-current]")).focus({ preventScroll: true });
  // The week shown is in sight among the others, which slide on a phone.
  const on = weeks.querySelector("[aria-current]").parentElement;
  weeks.scrollLeft = on.offsetLeft - (weeks.clientWidth - on.offsetWidth) / 2;
}
releasesBox.addEventListener("click", (e) => {
  const a = e.target.closest("a.ks-row");
  if (plainClick(e, a)) depart([...releasesBox.querySelectorAll("a.ks-row")], a.querySelector(".g-cov"), 0);
});
