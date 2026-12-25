// What a series is to the visitor: which of its games are theirs or finished (explore/library.js), which one comes next,
// and where each stands in the series' sky. No drawing here: series.js does it, and the explorer's sheet reads it too.
import { gameOf, library } from "./library.js";

export const keysOfSeries = (g) => [...new Set([g.key, ...(g.also || []), ...Object.entries(g.platforms || {}).map(([p, id]) => `${p}/${id}`)])];
export const seriesState = (g) => (gameOf(keysOfSeries(g)) || {}).s || "";

// The game to play now: the first one out after the last the visitor finished, else the first they left behind; the best
// known when they have finished none. One the series is known for (KNOWN of its best known's renown) goes before one few
// have heard of. Never one that is not out or has no date, a bundle, nor a game they finished under another name (the
// original of a remake, or its remake). { g, kind }: "next", "first", "over" (nothing left), "none".
const KNOWN = 0.4;
export function nextOf(games, today) {
  const done = games.map((g) => seriesState(g) === "finished"), last = done.lastIndexOf(true), ids = new Set(games.filter((g, i) => done[i]).flatMap((g) => [g.id, (g.remake_of || {}).id]).filter(Boolean));
  const left = games.map((g, i) => ({ g, i })).filter(({ g, i }) => !done[i] && !g.bundle && g.released && g.released <= today.slice(0, g.released.length) && !ids.has(g.id) && !(g.remake_of && ids.has(g.remake_of.id)));
  if (last < 0) {
    const best = left.sort((a, b) => (b.g.renown || 0) - (a.g.renown || 0))[0];
    return best ? { g: best.g, kind: "first" } : { g: null, kind: "none" };
  }
  const bar = KNOWN * Math.max(...games.map((g) => g.renown || 0)), known = left.filter(({ g }) => (g.renown || 0) >= bar), after = ({ i }) => i > last;
  const next = known.find(after) || known[0] || left.find(after) || left[0];
  return next ? { g: next.g, kind: "next" } : { g: null, kind: "over" };
}

// The stars of a series' dated games, in % of the drawing: half where the dates fall and half evenly, the best known the
// highest among them.
export function placed(games) {
  const dated = games.filter((g) => g.released), day = (g) => { const [y, m = 1, d = 1] = g.released.split("-").map(Number); return y * 372 + m * 31 + d; };
  if (!dated.length) return [];
  const first = day(dated[0]), span = Math.max(1, day(dated.at(-1)) - first), n = dated.length - 1, known = dated.map((g) => g.renown || 0), low = Math.min(...known), room = Math.max(1, Math.max(...known) - low);
  return dated.map((g, i) => ({ g, x: n ? Math.round(10 * (6 + 88 * (0.5 * (day(g) - first) / span + 0.5 * i / n))) / 10 : 50, y: Math.round(10 * (70 - 44 * ((g.renown || 0) - low) / room)) / 10 }));
}

// The series the visitor has begun and not ended, by x/series.json ({ item: ["key other-key", …] }): [item, how many
// finished, of how many], the furthest first. The keys of one game are one game. `ended`: those they have ended too.
export function startedOf(series, ended = false) {
  const done = new Set(library().filter((g) => g.s === "finished").map((g) => g.k));
  return Object.entries(series).map(([q, games]) => [q, games.filter((ks) => ks.split(" ").some((k) => done.has(k))).length, games.length])
    .filter(([, n, all]) => n && (ended || n < all)).sort((a, b) => b[1] / b[2] - a[1] / a[2] || b[1] - a[1]);
}
