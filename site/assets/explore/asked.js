// What is asked of the games (a platform or a family, a genre, a length, years, words) as the explorer's addresses say
// it, one way for every screen: the sky's places (#all/home?platform=<id>&genre=<key>&length=<key>&years=<from>-<to>)
// and the lists of a platform (#<platform>/browse?genres=<key>&length=<key>&years=<from>-<to>&…), or of all of them, of a family
// or of a few (#all/browse?platform=<id>.<id>&genres=<key>&…).
import { PLATFORMS } from "./core.js";
import { asChoice, askedAs } from "./platforms.js";
import { PLACES } from "./router.js";
import { dayOfYear, spanOf } from "./skydata.js";

export const placeAddress = (place) => `#all/${Object.keys(PLACES).find((view) => PLACES[view] === place)}`;
// The years are days in the sky ([first, last]) and years in an address and in words.
export const yearsText = (range) => { const [a, b] = spanOf(range); return a === b ? String(a) : `${a}–${b}`; };
export function yearsIn(query) {
  const y = /^(\d{4})-(\d{4})$/.exec(query.get("years") || "");
  return y && +y[1] <= +y[2] ? [dayOfYear(+y[1]), dayOfYear(+y[2] + 1)] : null;
}
const withQuery = (path, pairs) => { const q = new URLSearchParams(pairs.filter(([, v]) => v)).toString(); return q ? `${path}?${q}` : path; };
const spanText = (range) => (range ? spanOf(range).join("-") : "");
export const placeHref = (place, { q = "", platform = "", genre = "", length = "", range = null, share = "", part = "" } = {}) => withQuery(placeAddress(place), [
  ["q", q.trim()], platform ? askedAs(platform) : ["platform", ""], ["genre", genre], ["length", length], ["years", spanText(range)], ["share", share], ["in", part]]);
export const browseHref = (platform, { genre = "", length = "", range = null, sort = "" } = {}) => withQuery(`#${PLATFORMS.includes(platform) ? platform : "all"}/browse`, [
  platform && !PLATFORMS.includes(platform) ? askedAs(platform) : ["platform", ""], ["genres", genre], ["length", length], ["years", spanText(range)], ["sort", sort]]);
// The search of every name has a list a platform, and one of them all, which a family or a shop is a part of.
export function searchHref(platform, words, { genre = "", length = "", range = null } = {}) {
  const real = PLATFORMS.includes(platform);
  return withQuery(`#${real ? platform : "all"}/search/${encodeURIComponent(words.trim())}`, [platform && !real ? askedAs(platform) : ["platform", ""], ["genre", genre], ["length", length], ["years", spanText(range)]]);
}
// The screens over every platform that have all the filters (#all/browse, #all/stats, #all/play), with the same words after
// their "?". The figures of one platform and nothing else are that platform's own (#<platform>/stats).
export function skyHref(view, params) {
  const query = new URLSearchParams(params), text = query.toString(), only = query.get("platform");
  return view === "stats" && query.size === 1 && PLATFORMS.includes(only) ? `#${only}/stats` : `#all/${view}${text ? `?${text}` : ""}`;
}
// The family, the shop, the platform or the few of them an address asks for after its "?".
export const familyIn = (id) => (id && askedAs(`family:${id}`)[0] === "family" ? `family:${id}` : "");
export const choiceIn = (query) => familyIn(query.get("family")) || asChoice((query.get("platform") || "").split("."));
