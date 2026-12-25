// The series a few letters name, for the search of the sky and the Ctrl+K box: their pages are s/<item>/ (tools/series.py).
import { $, ROOT, countGames, el, fold, get, icon } from "./core.js";

let seriesRead = null;
export const readSeries = () => (seriesRead = seriesRead || get("s/index.json").then((d) => d.series.map((l) => ({ ...l, folded: fold(l.name) })), (e) => { seriesRead = null; throw e; }));
export const seriesHref = (q) => `${ROOT}s/${q ? `${q}/` : ""}`;

// The best known first; a word of the name starts like each word typed, and the whole name typed comes before the rest.
export function seriesNamed(all, q, most = 2) {
  const words = fold(q.trim()).split(/\s+/).filter(Boolean);
  if (words.join("").length < 3) return [];
  const fits = all.filter((l) => words.every((w) => l.folded.split(/[^\p{L}\p{N}]+/u).some((x) => x.startsWith(w))) || l.folded.startsWith(words.join(" ")));
  return fits.map((l, i) => [l.folded === words.join(" ") ? -1 : i, l]).sort((a, b) => a[0] - b[0]).slice(0, most).map(([, l]) => l);
}

// Above the games found in the sky: the series of that name, its games in order one press away.
let asked = 0;
export async function saySeries(words) {
  const box = $("ks-series"), mine = ++asked;
  let found = [];
  if (words.length > 2) try { found = seriesNamed(await readSeries(), words); } catch (e) { /* the games are there */ }
  if (mine !== asked) return;
  box.hidden = !found.length;
  box.replaceChildren(...found.map((l) => el("a", { href: seriesHref(l.id) }, icon("i-ui-layers"), el("b", { text: l.name }), el("small", { text: countGames(l.games) }))));
}
