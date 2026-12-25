// "Browse" over every platform (#all/browse?platform=<ids>&genres=…&moods=…): the sky's games as browse.js shows a
// platform's, with the same filters. What a kind of filter needs is a file of its own (tools/sift.py), read when the
// visitor opens it or the address asks for it; a game is there once, whatever its platforms.
import { choiceIn, yearsIn } from "./asked.js";
import { get } from "./core.js";
import { LENGTHS, lengthKey } from "./length.js";
import { membersOf } from "./platforms.js";
import { NO_DAY, column, namesFor, readEvery, readGenres, readStars, readTimes, sky, timeOf, yearOfDay } from "./skydata.js";
import { timeFigure } from "./skylength.js";
import { aboutOf, coverOf, hrefOf, nameAt } from "./starrow.js";
import { figureOf, listed } from "./tiles.js";

// The kinds in which a game has one value, or is wanted on any of those picked: one of them is enough.
export const ANY = ["platform", "length", "year"];

// The games (a Uint8Array of `n`, 1 for each that stays) with what is picked: every value, and of a kind of ANY one of its.
// `picks`: [[kind, number], …]; `have[kind][number]`: the games that have it; `but`: a kind left out.
export function sift(n, picks, have, but = "") {
  const hits = new Uint8Array(n), any = new Map();
  let asked = 0;
  // A game is counted once a group, and only if it had all the groups before.
  const group = (lists) => { for (const list of lists) for (const i of list) if (hits[i] === asked) hits[i]++; asked++; };
  for (const [kind, k] of picks) {
    if (kind === but) continue;
    if (ANY.includes(kind)) any.set(kind, [...(any.get(kind) || []), have[kind][k]]); else group([have[kind][k]]);
  }
  for (const lists of any.values()) group(lists);
  for (let i = 0; i < n; i++) hits[i] = hits[i] === asked ? 1 : 0;
  return hits;
}

// A kind's values with how many games have each, and those games: from a column of numbers in `sets`.
function take(b, kind, values, sets, of, order) {
  const at = values.map(() => []);
  for (let i = 0; i < of.length; i++) for (const v of sets[of[i]] || []) at[v].push(i);
  const kept = values.map((v, k) => [v, at[k]]).filter(([, list]) => list.length).sort(order || ((a, b) => b[1].length - a[1].length));
  b.f.facets[kind] = kept.map(([v, list]) => [v, list.length]);
  b.have[kind] = kept.map(([, list]) => list);
  b.index[kind] = new Map(kept.map(([v], k) => [v, k]));
}
const alone = (values) => values.map((_, k) => [k]);
const READ = {
  async platform(b) { const s = sky.stars; take(b, "platform", s.platforms, s.sets.platforms, s.platformsOf); },
  async genres(b) { await readGenres(); const s = sky.stars; take(b, "genres", s.genres, s.sets.genres, s.genresOf); },
  async length(b) {
    await readTimes();
    const keys = LENGTHS.map(([k]) => k);
    take(b, "length", keys, alone(keys), Array.from({ length: sky.n }, (_, i) => keys.indexOf(lengthKey(timeOf(i)))), () => 0);
  },
  async year(b) {
    const years = Array.from(sky.stars.day, (d) => (d === NO_DAY ? 0 : yearOfDay(d))), all = [...new Set(years)].filter(Boolean).sort((x, y) => y - x), at = new Map(all.map((y, k) => [y, k]));
    take(b, "year", all.map(String), alone(all), years.map((y) => (y ? at.get(y) : -1)), () => 0);
  },
};
async function readKind(b, kind) {
  if (READ[kind]) return READ[kind](b);
  const d = await get(`x/sky/by/${kind}.json`);
  return take(b, kind, d.values, d.sets, column(d.stars, Uint16Array), () => 0);
}
let scores = null;
const readScores = () => { scores = scores || get("x/sky/scores.json").then((d) => { for (const k of ["critics", "atlas"]) sky.stars[k] = column(d[k], Uint8Array); }).catch((e) => { scores = null; throw e; }); return scores; };

// What browse.js asks of a platform's list, over the sky. `sky: true` tells it apart.
let skies = null;
export async function skySource() {
  await readStars();
  const reads = new Map();
  skies = skies || {
    platform: "all", sky: true, f: { games: sky.n, pages: 1, facets: {} }, loaded: 1, rows: sky.refs, have: {}, index: {}, boxes: new Map(),
    get n() { return sky.n; },
    // The filters there may be, before any is read: the times are not on every site.
    has: (kind) => kind !== "length" || !!sky.stars.timed,
    load(kind) {
      if (!reads.has(kind)) reads.set(kind, readKind(this, kind).catch((e) => { reads.delete(kind); throw e; }));
      return reads.get(kind);
    },
    // What an address and a sort need before the games are chosen, and what the rows need before they are drawn.
    ready: (kinds, how) => Promise.all([...kinds.map((kind) => skies.load(kind)), how === "critics" || how === "atlas" ? readScores() : null, how === "name" ? readEvery() : null]),
    names: (ids) => namesFor(ids),
    of: (i, how) => (how === "year" ? sky.stars.day[i] : sky.stars[{ popular: "renown", trending: "trend" }[how] || how][i]),
    nameOf: nameAt, hrefOf,
    row(i, how, { platform, long }) {
      const s = sky.stars, day = s.day[i], v = { popular: s.renown[i], trending: s.trend[i], year: day === NO_DAY ? 0 : yearOfDay(day) }[how] ?? s[how][i];
      return listed(hrefOf(i), coverOf(i), nameAt(i), aboutOf(i, { platform }, 4), long && how === "popular" ? timeFigure(i) : v ? figureOf(how, v) : null, i);
    },
  };
  return skies;
}
// The platforms of the address as values picked; those the sky has no game of are none.
export const platformsIn = (query) => { const on = choiceIn(query); return on ? membersOf(on).filter((p) => sky.stars.platforms.includes(p)) : []; };
// The years of the address, as days: a game stays when its own is among them.
export function inSpan(mask, query) {
  const range = yearsIn(query);
  if (range) for (let i = 0; i < mask.length; i++) if (!(sky.stars.day[i] >= range[0] && sky.stars.day[i] < range[1])) mask[i] = 0;
}

// Where to start when nothing is picked: a few ready questions, each a set of filters.
export const IDEAS = [
  ["x_idea_two", "i-m-local", { length: "evening", modes: "local" }],
  ["x_idea_cozy", "i-o-cozy", { length: "weekend", moods: "cozy" }],
  ["x_idea_story", "i-h-story_rich", { length: "long", gameplay: "story_rich" }],
  ["x_idea_pixel", "i-y-pixel_art", { length: "evening", styles: "pixel_art" }],
  ["x_idea_scare", "i-g-horror", { genres: "horror", modes: "coop" }],
];
