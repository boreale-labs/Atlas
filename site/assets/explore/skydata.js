// The sky's games (tools/sky.py describes the files): the stars' columns, the names by page, and which games the visitor
// asks for. No drawing here: the first page of the explorer (skyhome.js) and its scenes (sky.js…) read the same model.
import { fold, get } from "./core.js";
import { near } from "./search.js";

export const NO_DAY = -32768;
export const DAY_MS = 864e5;
export const sky = { stars: null, n: 0, page: 5000, names: [], folded: [], pics: [], refs: [], today: Math.floor(Date.now() / DAY_MS) };

const column = (text, Kind) => new Kind(Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer);
export const yearOfDay = (d) => new Date(d * DAY_MS).getUTCFullYear();
export const dayOfYear = (y, month = 0) => Date.UTC(y, month, 1) / DAY_MS;

// The stars: { day, precision, renown, trend, platforms, genres } (a column each, best known first), and `at`, the day
// each is drawn at. A date known to the month or the year alone is spread over it, instead of a heap on its first day.
let starsRead = null;
export function readStars() {
  starsRead = starsRead || get("x/sky.json").then((d) => {
    const s = { platforms: d.platforms, genres: d.genres, sets: d.sets, generated: d.generated };
    s.day = column(d.stars.day, Int16Array);
    for (const k of ["precision", "renown", "trend"]) s[k] = column(d.stars[k], Uint8Array);
    for (const k of ["platforms", "genres"]) s[`${k}Of`] = column(d.stars[k], Uint16Array);
    s.at = Float32Array.from(s.day, (v, i) => (v === NO_DAY ? NO_DAY : v + [0, 28, 360][s.precision[i]] * ((i * 0.7548776) % 1)));
    sky.n = d.games;
    sky.page = d.page;
    sky.stars = s;
    return s;
  }, (e) => { starsRead = null; throw e; });
  return starsRead;
}

// The names, a page at a time: the first is the best known games.
const pages = new Map();
export function readNames(page) {
  if (!pages.has(page)) {
    const p = get(`x/sky/${page}.json`).then((d) => {
      d.games.forEach(([ref, name, pic], k) => {
        const i = page * sky.page + k;
        sky.refs[i] = ref; sky.names[i] = name; sky.pics[i] = pic || ""; sky.folded[i] = fold(name);
      });
      sky.n = Math.max(sky.n, sky.names.length);
    });
    p.catch(() => pages.delete(page));
    pages.set(page, p);
  }
  return pages.get(page);
}
export const namesFor = (ids) => Promise.all([...new Set(ids.map((i) => Math.floor(i / sky.page)))].map(readNames));
export const pageCount = () => Math.max(1, Math.ceil(sky.n / sky.page));

// The games asked for, in the order they are listed: { order, match } (`match`: 1 for a star that stays lit). A search
// reads the names there are; it is asked again as the others come. The best known first, a name that starts with the
// words before one that has them inside.
export function choose({ q = "", platform = "", genre = "" }, close = false) {
  const s = sky.stars, n = sky.n, match = new Uint8Array(n), words = fold(q.trim()), order = [], rank = [];
  const kept = (kind, value) => {
    if (!value || !s) return null;
    const number = s[kind].indexOf(value);
    return s.sets[kind].map((set) => set.includes(number));
  };
  const okP = kept("platforms", platform), okG = kept("genres", genre);
  for (let i = 0; i < n; i++) {
    if ((okP && !okP[s.platformsOf[i]]) || (okG && !okG[s.genresOf[i]])) continue;
    if (words) {
      const name = sky.folded[i];
      if (name === undefined) continue;
      const at = name.indexOf(words);
      if (at < 0 && !(close && near(words, sky.names[i]))) continue;
      rank.push([i, (s ? s.renown[i] : 100 - i / 50) + (name === words ? 72 : at === 0 ? 12 : at > 0 && name[at - 1] !== " " ? -25 : 0)]);
    } else order.push(i);
    match[i] = 1;
  }
  return { match, order: words ? rank.sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([i]) => i) : order };
}

// How many games each platform or genre has, the other filter kept: [[value, games]], the most first.
export function counts(kind, state) {
  const s = sky.stars, other = kind === "platforms" ? "genres" : "platforms";
  const want = kind === "platforms" ? state.genre : state.platform, number = want ? s[other].indexOf(want) : -1;
  const ok = s.sets[other].map((set) => number < 0 || set.includes(number)), per = new Uint32Array(s.sets[kind].length), out = s[kind].map((v) => [v, 0]);
  for (let i = 0; i < sky.n; i++) if (ok[s[`${other}Of`][i]]) per[s[`${kind}Of`][i]]++;
  s.sets[kind].forEach((set, k) => { for (const v of set) out[v][1] += per[k]; });
  return out.filter((r) => r[1]).sort((a, b) => b[1] - a[1]);
}
