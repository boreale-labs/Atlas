// The figures of any of the sky's games, worked out in the browser over what "Browse" reads (skybrowse.js): of all of
// them, or of those a question leaves. The same ones a platform's file has (tools/site_data.py `stats()`), in the same
// shape, but for the games, which are stars. No drawing here: stats.js.
// `ids`: the games, best known first; `mask`: 1 for each of them; `values`: [[value, how many games have it]], the most
// common first; `have`: the games of each.
const TOP = 12, YEARS = 30, A_YEAR = 3, FIRST_YEAR = 1975;
const share = (n, of) => (of ? n / of : 0);
export const meanOf = (list) => (list.length ? Math.round(share(list.reduce((a, b) => a + b, 0), list.length) * 10) / 10 : null);

// How many, what the critics say of them and how well known they are.
export function headline(ids, critics, renown) {
  const hist = new Array(10).fill(0), said = [];
  for (const i of ids) if (critics[i]) { said.push(critics[i]); hist[Math.min(9, Math.floor(critics[i] / 10))]++; }
  return { games: ids.length, critics: { n: said.length, mean: meanOf(said), hist }, renown: { mean: meanOf(ids.map((i) => renown[i])) } };
}

// The games by year, up to `now`: { years: [[year, games, critics' mean]], byYear: Map(year, its best known) }. The years
// asked for, whole; of all of them, those since FIRST_YEAR. A year with none is there, so that the years are as far apart.
export function byYear(ids, yearOf, critics, now, span = null) {
  const per = new Map();
  for (const i of ids) { const y = yearOf(i); if (!y || y > now) continue; if (!per.has(y)) per.set(y, []); per.get(y).push(i); }
  const there = [...per.keys()].sort((a, b) => a - b), first = there.find((y) => y >= (span ? span[0] : FIRST_YEAR));
  if (first === undefined) return { years: [], byYear: new Map() };
  const years = Array.from({ length: there.at(-1) - first + 1 }, (_, k) => first + k);
  return {
    years: years.map((y) => { const of = per.get(y) || []; return [y, of.length, meanOf(of.map((i) => critics[i]).filter(Boolean))]; }),
    byYear: new Map(years.filter((y) => per.has(y)).slice(-YEARS).map((y) => [y, per.get(y).slice(0, A_YEAR)])),
  };
}

// The values most of these games have: [[value, games, critics' mean]]. The studios and the publishers of the sky's file
// are the most common ones only (`cut`): one it leaves out has no more games than the last it has, so a value with more
// than that is surely in its place, and the others are not said.
export function topValues(values, have, mask, critics, cut = false, most = TOP) {
  const least = cut && values.length ? values.at(-1)[1] : 0, found = [];
  values.forEach(([value], k) => {
    const mine = have[k].filter((i) => mask[i]);
    if (mine.length > least) found.push([value, mine.length, critics ? meanOf(mine.map((i) => critics[i]).filter(Boolean)) : null]);
  });
  return found.sort((a, b) => b[1] - a[1]).slice(0, most);
}

// The best rated of the well known, and the hidden gems (85 or more, known less than most): as stats() of site_data.py,
// where the choice of the quarters is explained.
export function bestAndGems(ids, critics, renown) {
  const rated = ids.filter((i) => critics[i]), known = rated.map((i) => renown[i]).sort((a, b) => a - b);
  const q = (f) => known[Math.min(known.length - 1, Math.floor(known.length * f))] || 0, [low, half, high] = [q(0.25), q(0.5), q(0.75)];
  return {
    best: rated.filter((i) => renown[i] >= high).sort((a, b) => critics[b] - critics[a] || renown[b] - renown[a] || a - b).slice(0, TOP),
    gems: rated.filter((i) => critics[i] >= 85 && renown[i] >= low && renown[i] < half).sort((a, b) => critics[b] - critics[a] || renown[a] - renown[b] || a - b).slice(0, TOP),
  };
}

// What set each decade apart: [[first year, games, [[genre, its share of them, how many times its share of all the years]]]].
// The genres that were most above their usual share, of those a game in twenty had then.
export function eras(ids, yearOf, genres, have, mask, now) {
  const decade = new Map(), of = (y) => Math.floor(y / 10) * 10, all = new Map();
  for (const i of ids) { const y = yearOf(i); if (y >= FIRST_YEAR - 5 && y <= now) { decade.set(i, of(y)); all.set(of(y), (all.get(of(y)) || 0) + 1); } }
  const found = new Map([...all].filter(([, n]) => n >= 40).map(([d]) => [d, []]));
  genres.forEach(([genre], k) => {
    const per = new Map();
    let whole = 0;
    for (const i of have[k]) if (mask[i] && decade.has(i)) { const d = decade.get(i); per.set(d, (per.get(d) || 0) + 1); whole++; }
    for (const [d, n] of per) {
      const then = share(n, all.get(d)), times = then / share(whole, decade.size);
      if (found.has(d) && then >= 0.05 && times >= 1.1) found.get(d).push([genre, then, times]);
    }
  });
  return [...found].filter(([, list]) => list.length).sort((a, b) => a[0] - b[0]).map(([d, list]) => [d, all.get(d), list.sort((a, b) => b[2] - a[2]).slice(0, 3)]);
}
