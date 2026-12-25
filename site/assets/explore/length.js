// How long a game takes to finish (tools/playtime.py: IGDB's players say it): the lengths a visitor asks for, a time in
// their words, and the drawing of a game's sheet and page: its story, its extras and everything as three summits, the
// longer the higher. It reads nothing and keeps nothing; on the explorer's pages and on those of g/ and s/.
import { node } from "./versions.js";

// The lengths, from the shortest: [key, the minutes it goes up to] (tools/playtime.py, BANDS).
export const LENGTHS = [["evening", 180], ["weekend", 600], ["weeks", 1500], ["month", 3600], ["long", Infinity]];
// Under so many players a time is a hint, and is said to be.
export const SOLID = 3;
const TF_KINDS = ["x_tf_story", "x_tf_extras", "x_tf_all"];
const SVG_NS = "http://www.w3.org/2000/svg";

// The minutes of a byte of x/sky.json (tools/playtime.py, packed): tens of them up to 10 hours, then hours.
export const minutesOf = (v) => (v <= 60 ? v * 10 : (v - 50) * 60);
export const lengthKey = (minutes) => (minutes ? LENGTHS.find(([, end]) => minutes <= end)[0] : "");
// What a game is listed under: its story, else with some extras; 0 when only everything is known.
export const mainTime = (times) => (times ? times[0] || times[1] : 0);

// A time as it is said, on one line: "40 min", "4.5 hr", "38 hr". The players' average is no finer than that.
export function saidTime(minutes, tag) {
  const unit = (name, n) => new Intl.NumberFormat(tag, { style: "unit", unit: name, unitDisplay: "short", maximumFractionDigits: 1 }).format(n).replace(/ /g, "\u00a0");
  if (minutes < 57) return unit("minute", Math.max(5, Math.round(minutes / 5) * 5));
  const hours = minutes / 60;
  return unit("hour", hours < 9.75 ? Math.round(hours * 2) / 2 : Math.round(hours));
}
// The hours of a length: "≤ 3 hr", "3–10 hr", "> 60 hr".
export function saidLength(key, tag) {
  const at = LENGTHS.findIndex(([k]) => k === key), from = at ? LENGTHS[at - 1][1] / 60 : 0, to = LENGTHS[at][1] / 60;
  const hours = (n) => saidTime(n * 60, tag);
  if (!from) return `≤ ${hours(to)}`;
  return to === Infinity ? `> ${hours(from)}` : hours(to).replace(String(to), `${from}–${to}`);
}
// How many players say so, when they are few; "" else.
export const fewText = (answers, say) => (answers > 0 && answers < SOLID ? say(`x_tf_n${answers}`) : "");

// "According to 37 players on IGDB.com", the site's name a link to the game's page there.
function saidBy([, , , players, slug], say, tag) {
  const site = node("a", { href: slug ? `https://www.igdb.com/games/${encodeURIComponent(slug)}` : "https://www.igdb.com/", rel: "noreferrer noopener" }, "IGDB.com ↗");
  const [before, after] = say(players < SOLID ? `x_tf_by_${players}` : "x_tf_by", { n: new Intl.NumberFormat(tag).format(players) }).split("{site}");
  return node("p", { class: "tf-by" }, before, site, after || "", ...(players < SOLID ? [" ", node("span", {}, say("x_tf_few"))] : []));
}

// A summit of its place (parts of its half width and of its height), the face the light is on, its snow. No two are the
// same: a point goes a little aside by its height and by the summit's rank, on every shape that has it.
const SUMMIT = [[-1, 0], [-0.74, 0.2], [-0.58, 0.31], [-0.4, 0.55], [-0.28, 0.64], [-0.13, 0.86], [0, 1], [0.14, 0.84], [0.26, 0.72], [0.4, 0.48], [0.62, 0.3], [0.74, 0.17], [1, 0]];
const LIT_FACE = [[0, 1], [0.14, 0.84], [0.26, 0.72], [0.4, 0.48], [0.62, 0.3], [0.74, 0.17], [1, 0], [0.3, 0], [0.18, 0.13], [0.24, 0.26], [0.06, 0.4], [0.13, 0.53], [-0.02, 0.67], [0.05, 0.8]];
const SNOW = [[-0.13, 0.86], [0, 1], [0.14, 0.84], [0.26, 0.72], [0.17, 0.74], [0.1, 0.67], [0.05, 0.8], [-0.04, 0.75]];
const TF_GROUND = 86;       // where they stand, of a drawing 100 high
export function summits(peaks) {
  const svg = document.createElementNS(SVG_NS, "svg"), wide = 300 / peaks.length;
  const path = (cls, d) => { const e = document.createElementNS(SVG_NS, "path"); e.setAttribute("class", cls); e.setAttribute("d", d); svg.append(e); };
  const aside = (b, k) => (b > 0 && b < 1 ? 0.07 * Math.sin(b * 31 + k * 2.3) : 0);
  const line = (points, { x, half, high, k }) => `M${points.map(([a, b]) => `${(x + (a + aside(b, k)) * half).toFixed(1)} ${(TF_GROUND - b * high).toFixed(1)}`).join("L")}Z`;
  svg.setAttribute("viewBox", "0 0 300 100");
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("aria-hidden", "true");
  path("tf-far", `M0 ${TF_GROUND}V66L22 58L40 63L74 47L96 57L128 51L150 60L186 44L214 56L240 50L268 59L300 48V${TF_GROUND}Z`);
  // The highest first: the lower ones stand before it.
  for (const one of peaks.map((high, k) => ({ x: wide * (k + 0.5), high, k, half: Math.min(78, 34 + high * 0.8) * Math.min(1, 3 / peaks.length) })).sort((a, b) => b.high - a.high)) {
    path("tf-peak", line(SUMMIT, one));
    path("tf-lit", line(LIT_FACE, one));
    path("tf-snow", line(SNOW, one));
  }
  path("tf-near", "M0 100V82L30 85L70 80L118 84L160 81L205 85L250 80L300 84V100Z");
  return svg;
}

// The section's inside, for a sheet and for a page: the summits, what it makes in evenings, who says so. [] without a time.
export function lengthView(times, say, tag) {
  const shown = TF_KINDS.map((key, i) => [key, times ? times[i] : 0]).filter(([, minutes]) => minutes);
  if (!shown.length) return [];
  const most = Math.max(...shown.map(([, minutes]) => minutes)), highs = shown.map(([, minutes]) => 14 + 38 * Math.sqrt(minutes / most));
  const list = node("dl", {}, ...shown.map(([key, minutes], i) => {
    const one = node("div", {}, node("dt", {}, say(key)), node("dd", {}, saidTime(minutes, tag)));
    one.style.setProperty("--up", `${(100 - TF_GROUND + highs[i]).toFixed(1)}%`);
    one.style.setProperty("--k", String(i));
    return one;
  }));
  // What it asks of a player with two hours an evening.
  const evenings = Math.round(shown[0][1] / 120), sum = shown[0][1] <= 150 ? say("x_tf_one") : say("x_tf_evenings", { n: new Intl.NumberFormat(tag).format(Math.max(2, evenings)) });
  return [node("div", { class: `tf-land n${shown.length}` }, summits(highs), list), node("p", { class: "tf-say" }, sum), saidBy(times, say, tag)];
}
