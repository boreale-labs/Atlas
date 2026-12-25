// The way from one game to another over x/paths.json (tools/paths.py): games tied by a series, a studio, or what they
// share. No drawing and no page here: path.js does it.

// What a tie weighs: a series is the shortest way, a studio the longest; a little-known game on the way counts more, so
// that a way goes by games one may have heard of. The same tie met again ("another way") weighs AGAIN more.
const BY_SERIES = 1, BY_NOTION = 1.5, BY_STUDIO = 1.7, UNKNOWN = 1.2, AGAIN = 2.5;

// { games, ties: for each game [[star, kind, what], …], hubs: for each game [[kind, index], …], … }. `kind`: "s" a series
// (index in `series`), "d" a studio (in `studios`), "n" notions (`what`: their numbers in `notions`).
export function pathGraph(doc) {
  const ties = Array.from({ length: doc.games }, () => []), hubs = Array.from({ length: doc.games }, () => []);
  doc.near.forEach((row, i) => { for (const [j, ...what] of row) { ties[i].push([j, what]); ties[j].push([i, what]); } });
  doc.series.forEach(([, , stars], k) => { for (const i of stars) hubs[i].push(["s", k]); });
  doc.studios.forEach(([, stars], k) => { for (const i of stars) hubs[i].push(["d", k]); });
  return { games: doc.games, ties, hubs, series: doc.series, studios: doc.studios, notions: doc.notions };
}

// The lightest way: [{ star, by: null | { kind, name, id, what } }, …], null when there is none. `from`, `to`: stars, or
// [[star, by], …] for a game that is in no tie, by which it is reached. `worn`: a Map the ways already shown are kept in.
export function findWay(graph, from, to, worn = new Map()) {
  const starts = Array.isArray(from) ? from : [[from, null]], ends = new Map(Array.isArray(to) ? to : [[to, null]]);
  const cost = new Map(), back = new Map(), done = new Set(), heap = [];
  const push = (d, i) => {
    let k = heap.push([d, i]) - 1;
    for (; k; ) { const up = (k - 1) >> 1; if (heap[up][0] <= heap[k][0]) break; [heap[up], heap[k]] = [heap[k], heap[up]]; k = up; }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      for (let k = 0; ;) {
        const l = 2 * k + 1, r = l + 1, least = [k, l, r].filter((x) => x < heap.length).sort((a, b) => heap[a][0] - heap[b][0])[0];
        if (least === k) break;
        [heap[least], heap[k]] = [heap[k], heap[least]];
        k = least;
      }
    }
    return top;
  };
  for (const [i] of starts) { cost.set(i, 0); push(0, i); }
  let end = -1;
  while (heap.length) {
    const [d, i] = pop();
    if (done.has(i)) continue;
    done.add(i);
    if (ends.has(i)) { end = i; break; }
    const step = (j, weight, by, key) => {
      if (j === i || done.has(j)) return;
      const next = d + weight + (ends.has(j) ? 0 : UNKNOWN * (j / graph.games) + AGAIN * (worn.get(j) || 0)) + AGAIN * (worn.get(key) || 0);
      if (next < (cost.has(j) ? cost.get(j) : Infinity)) { cost.set(j, next); back.set(j, [i, by, key]); push(next, j); }
    };
    for (const [kind, k] of graph.hubs[i]) {
      const [name, id] = kind === "s" ? graph.series[k] : graph.studios[k], stars = kind === "s" ? graph.series[k][2] : graph.studios[k][1];
      for (const j of stars) step(j, kind === "s" ? BY_SERIES : BY_STUDIO, { kind, name, id: kind === "s" ? id : "" }, `${kind}${k}`);
    }
    for (const [j, what] of graph.ties[i]) step(j, BY_NOTION, { kind: "n", what: what.map((n) => graph.notions[n]) }, `${Math.min(i, j)}-${Math.max(i, j)}`);
  }
  if (end < 0) return null;
  const way = [];
  for (let i = end; ;) {
    const from_ = back.get(i);
    way.unshift({ star: i, by: from_ ? from_[1] : null, key: from_ ? from_[2] : "" });
    if (!from_) break;
    i = from_[0];
  }
  return way;
}

// The way just shown weighs more from now on, so that the next one is another. The two ends do not.
export function wear(worn, way) {
  way.forEach(({ star, key }, i) => {
    if (key) worn.set(key, (worn.get(key) || 0) + 1);
    if (i && i < way.length - 1) worn.set(star, (worn.get(star) || 0) + 1);
  });
}
export const sameWay = (a, b) => !!a && !!b && a.length === b.length && a.every((x, i) => x.star === b[i].star);
