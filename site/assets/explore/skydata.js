// The sky's games (tools/sky.py describes the files): the stars' columns, the names by page, and which games the visitor
// asks for. No drawing here: the first page of the explorer (skyhome.js) and its scenes (sky.js…) read the same model.
import { get, keyOf, num, t } from "./core.js";
import { LENGTHS, lengthKey, minutesOf } from "./length.js";
import { FAMILIES, membersOf } from "./platforms.js";
import { fits, near } from "./names.js";

export const NO_DAY = -32768;
export const DAY_MS = 864e5;
// `week` and `soon`: the stars of these two places, in their order; `rise`: how much more the week's are read, in %;
// `mates`: those that come after the first of their series.
export const sky = { stars: null, week: null, soon: null, rise: new Map(), mates: new Set(), n: 0, page: 5000, names: [], folded: [], beside: [], aka: [], pics: [], refs: [], today: Math.floor(Date.now() / DAY_MS) };

export function column(text, Kind) {
  const raw = atob(text), bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);     // Uint8Array.from() takes ten times as long
  return new Kind(bytes.buffer);
}
export const yearOfDay = (d) => new Date(d * DAY_MS).getUTCFullYear();
// The first and the last year of a stretch of days.
export const spanOf = ([a, b]) => [yearOfDay(a + 20), yearOfDay(b - 20)];
export const dayOfYear = (y, month = 0) => Date.UTC(y, month, 1) / DAY_MS;

// The stars: { day, precision, renown, trend, platforms, genres } (a column each, best known first), and `at`, the day each is drawn at. A date known to the month or the year alone is spread over it, instead of a heap on its first day.
let starsRead = null;
export function readStars() {
  starsRead = starsRead || get("x/sky.json").then((d) => {
    const s = { platforms: d.platforms, genres: d.genres, sets: { platforms: d.sets.platforms }, generated: d.generated };
    s.day = column(d.stars.day, Int16Array);
    for (const k of ["precision", "renown", "trend"]) s[k] = column(d.stars[k], Uint8Array);
    s.platformsOf = column(d.stars.platforms, Uint16Array);
    s.timed = d.timed || 0;
    // A store writes "this quarter" as its last day: a crowd on one day to come is spread over the weeks before it.
    const crowd = new Map();
    for (const d of s.day) if (d >= sky.today) crowd.set(d, (crowd.get(d) || 0) + 1);
    const SPREAD = [0, 28, 360];
    s.at = new Float32Array(s.day.length);
    for (let i = 0; i < s.at.length; i++) {
      const v = s.day[i], over = !s.precision[i] && v >= sky.today && crowd.get(v) > 24 ? -24 : SPREAD[s.precision[i]];
      s.at[i] = v === NO_DAY ? NO_DAY : v + over * ((i * 0.7548776) % 1);
    }
    sky.n = d.games;
    sky.page = d.page;
    sky.stars = s;
    return s;
  }, (e) => { starsRead = null; throw e; });
  return starsRead;
}

// Their genres (x/sky/genres.json), as a column and its sets more: read when one is asked for, being as heavy as the stars.
let genresRead = null;
export function readGenres() {
  genresRead = genresRead || Promise.all([get("x/sky/genres.json"), readStars()]).then(([d, s]) => { s.sets.genres = d.sets; s.genresOf = column(d.stars, Uint16Array); })
    .catch((e) => { genresRead = null; throw e; });
  return genresRead;
}
// The columns that what is asked needs. Without the times, the visitor's own games still show.
export const columnsFor = ({ genre, length, place }) => Promise.all([genre ? readGenres() : null, length || place === "mine" ? readTimes().catch((e) => { if (length) throw e; }) : null]);
export const columnsThere = ({ genre, length }) => !!sky.stars && (!genre || !!sky.stars.genresOf) && (!length || !!sky.stars.lengths || !sky.stars.timed);

// How long they take (x/sky/times.json), as two columns more, `lengths` and `answers`: read when a length is asked for or
// the visitor's own games are opened, not with the first screen.
let timesRead = null;
export function readTimes() {
  timesRead = timesRead || readStars().then(async (s) => {
    if (!s.timed) return;
    const d = await get("x/sky/times.json"), lengths = new Uint8Array(sky.n), answers = new Uint8Array(sky.n);
    let i = -1;
    d.after.forEach((n, k) => { i += n + 1; lengths[i] = d.length[k]; answers[i] = d.answers[k]; });
    Object.assign(s, { lengths, answers });
  }).catch((e) => { timesRead = null; throw e; });
  return timesRead;
}

export const call = (i, ref, name, pic, beside) => { sky.refs[i] = ref; sky.names[i] = name; sky.pics[i] = pic || ""; sky.folded[i] = keyOf(name); if (beside) sky.beside[i] = beside; };

// Whether words name an edition of a game: each starts a word of the two names, and one at least a word of the edition's own.
const wordsOf = (text) => text.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
export function editionAsked(words, name, label) {
  const own = wordsOf(keyOf(label)), game = wordsOf(name), asked = wordsOf(words), starts = (all, w) => all.some((x) => x.startsWith(w));
  return asked.some((w) => starts(own, w) && !starts(game, w)) && asked.every((w) => starts(own, w) || starts(game, w));
}
// What a row says beside its game (`beside`: its editions' own names, or how many games a bundle has): the edition the words
// asked name, else how many there are. `name`: the game's, folded.
export function besideText(beside, words = "", name = "") {
  if (!beside || !beside.length) return beside > 0 ? t("x_ed_bundle", { n: num(beside) }) : "";
  return (words.trim() && beside.find((l) => editionAsked(keyOf(words), name, l))) || (beside.length === 1 ? t("x_ed_one") : t("x_ed_n", { n: num(beside.length) }));
}

// The games of the week and the ones to come, with their names: one small file. The ones to come go month by month, the
// best known first; a date known to its year alone comes after that year's months.
export const monthOf = (i) => {
  const [day, precision] = dayFor(i), d = new Date(day * DAY_MS);
  return d.getUTCFullYear() * 100 + (precision === 2 ? 99 : d.getUTCMonth());
};
// The day of a star and how well it is known; where it is to come on the platform asked, though out elsewhere, its day there.
let ownDays = new Map(), placesOf = null;
export const dayFor = (i) => ownDays.get(i) || [sky.stars.day[i], sky.stars.precision[i]];
// `choice`: a platform, a shop, a family or a few platforms, whose own week and own releases these are; "" for all the games.
export function readPlaces(choice = "") {
  const mine = placesOf = choice, several = choice.includes("."), files = choice ? choice.split(".").map((c) => `x/on/${c.replace(":", "-")}.json`) : ["x/sky/places.json"];
  const read = files.map((file) => get(file).catch((e) => { if (several) return { week: [], soon: [], series: 0 }; throw e; }));     // one of a few may have no game there
  return Promise.all([...read, readStars()]).then((all) => {
    const d = several ? joinPlaces(all.slice(0, -1)) : all[0];
    if (mine !== placesOf) return;            // another was asked while this one was read
    for (const [i, ref, name, pic] of d.week.concat(d.soon)) call(i, ref, name, pic);
    ownDays = new Map(d.soon.filter((r) => r.length > 4).map((r) => [r[0], [r[4], r[5]]]));
    sky.rise = new Map(d.week.map((r) => [r[0], r[4]]));
    sky.week = d.week.map((r) => r[0]);
    sky.mates = new Set(sky.week.slice(d.series));
    sky.soon = d.soon.map((r) => r[0]).filter((i) => dayFor(i)[0] >= sky.today).sort((x, y) => monthOf(x) - monthOf(y) || x - y);
  });
}

// The places of a few platforms as one's: each game once, the most risen first (a series' first before its others), a game to
// come at the first of its days there.
export function joinPlaces(all) {
  const once = (rows, better) => { const at = new Map(); for (const r of rows) if (!at.has(r[0]) || better(r, at.get(r[0]))) at.set(r[0], r); return [...at.values()]; };
  const rising = (part) => once(all.flatMap(part), () => false).sort((a, b) => b[4] - a[4] || a[0] - b[0]);
  const first = rising((d) => d.week.slice(0, d.series)), have = new Set(first.map((r) => r[0]));
  const others = rising((d) => d.week.slice(d.series)).filter((r) => !have.has(r[0]));
  return { series: first.length, week: first.concat(others), soon: once(all.flatMap((d) => d.soon), (a, b) => a.length > 4 && b.length > 4 && a[4] < b[4]) };
}

// The names, a page at a time: the first is the best known games.
const pages = new Map();
let every = null;
export const readEvery = () => { every = every || readStars().then(() => Promise.all(Array.from({ length: pageCount() }, (_, p) => readNames(p)))).catch((e) => { every = null; throw e; }); return every; };
export function readNames(page) {
  if (!pages.has(page)) {
    const p = get(`x/sky/${page}.json`).then((d) => {
      d.games.forEach(([ref, name, pic, beside], k) => {
        call(page * sky.page + k, ref, name, pic, beside);
      });
      if (!sky.stars) sky.n = Math.max(sky.n, (page + 1) * sky.page - sky.page + d.games.length);
    });
    p.catch(() => pages.delete(page));
    pages.set(page, p);
  }
  return pages.get(page);
}
// The stars of these sheets (a Set of refs), page after page until all are found: `found(i, ref)` for each, `more()` after
// a page that had some.
// A game kept as its one platform's ("wii/Q123") is found as well once it has a sheet of all its platforms ("Q123").
export const bareRef = (ref) => ref.replace(/^[^/]+\/(?=Q\d+$)/, "");
export async function findRefs(wanted, found, more) {
  const left = new Set([...wanted].map(bareRef));
  for (let page = 0; left.size && page < pageCount(); page++) {
    await readNames(page);
    const before = left.size;
    for (let i = page * sky.page; i < (page + 1) * sky.page && i < sky.n; i++) if (left.delete(bareRef(sky.refs[i]))) found(i, sky.refs[i]);
    if (left.size < before) more();
  }
}
export const namesFor = (ids) => Promise.all([...new Set(ids.map((i) => Math.floor(i / sky.page)))].map(readNames));
export const pageCount = () => Math.max(1, Math.ceil(sky.n / sky.page));

// What a choice stands for in a column: a genre's number, a platform's, or those of all a family's.
const numbersOf = (kind, value) => (kind === "platforms" ? membersOf(value) : [value]).map((v) => sky.stars[kind].indexOf(v)).filter((k) => k >= 0);

// The time of a star, in minutes, 0 when no one says; and whether each value of its column is of the length asked for (none, while the times are not read).
export const timeOf = (i) => (i >= 0 && sky.stars && sky.stars.lengths ? minutesOf(sky.stars.lengths[i]) : 0);
const asLong = (length) => (length && sky.stars ? Array.from({ length: 256 }, (_, v) => !!sky.stars.lengths && lengthKey(minutesOf(v)) === length) : null);
const longOf = (i) => (sky.stars.lengths ? sky.stars.lengths[i] : 0);

// The games asked for, in the order they are listed: { order, match } (`match`: 1 for a star that stays lit). A search
// reads the names there are; it is asked again as the others come. The best known first, a name that starts with the
// words before one that has them inside. `among`: these games only, listed in their order.
// (`rank`: [star, how well it answers the words], as they are listed.)
export function choose({ q = "", platform = "", genre = "", length = "", among = null }, close = false) {
  const s = sky.stars, n = sky.n, match = new Uint8Array(n), words = q.trim() && keyOf(q), order = [], rank = [];
  const kept = (kind, value) => {
    if (!value || !s) return null;
    if (!s.sets[kind]) return [];           // not read yet: none is known to have it
    const wanted = numbersOf(kind, value);
    return s.sets[kind].map((set) => set.some((k) => wanted.includes(k)));
  };
  const okP = kept("platforms", platform), okG = kept("genres", genre), okL = asLong(length);
  for (let k = 0; k < (among ? among.length : n); k++) {
    const i = among ? among[k] : k;
    if ((okP && !okP[s.platformsOf[i]]) || (okG && !(s.genresOf && okG[s.genresOf[i]])) || (okL && !okL[longOf(i)])) continue;
    if (words) {
      const name = sky.folded[i];
      if (name === undefined) continue;
      let fit = fits(words, name);
      if (fit === null && ((Array.isArray(sky.beside[i]) && sky.beside[i].some((l) => editionAsked(words, name, l))) || (sky.aka[i] && sky.aka[i].some((l) => fits(words, keyOf(l)) !== null)) || (close && near(words, name)))) fit = -25;
      if (fit === null) continue;
      rank.push([i, (s ? s.renown[i] : 100 - i / 50) + fit]);
    } else order.push(i);
    match[i] = 1;
  }
  rank.sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  return { match, rank, order: words ? rank.map(([i]) => i) : order };
}

// How many games each platform or genre has, the other filters kept: [[value, games]], the most first; with the platforms,
// each family's ("family:<id>"), a game on several of its platforms counted once.
export function counts(kind, state) {
  const s = sky.stars, other = kind === "platforms" ? "genres" : "platforms";
  const want = kind === "platforms" ? state.genre : state.platform, wanted = want ? numbersOf(other, want) : null;
  const ok = wanted && s.sets[other].map((set) => set.some((k) => wanted.includes(k))), per = new Uint32Array(s.sets[kind].length), out = s[kind].map((v) => [v, 0]);
  const { among } = state, okL = asLong(state.length);
  for (let k = 0; k < (among ? among.length : sky.n); k++) { const i = among ? among[k] : k; if ((!ok || ok[s[`${other}Of`][i]]) && !(okL && !okL[longOf(i)])) per[s[`${kind}Of`][i]]++; }
  s.sets[kind].forEach((set, k) => { for (const v of set) out[v][1] += per[k]; });
  if (kind === "platforms") for (const { value } of FAMILIES) {
    const mine = value ? numbersOf(kind, value) : [];
    if (mine.length) out.push([value, s.sets[kind].reduce((n, set, k) => n + (set.some((v) => mine.includes(v)) ? per[k] : 0), 0)]);
  }
  return out.filter((r) => r[1]).sort((a, b) => b[1] - a[1]);
}
// How many games have each length, the other filters kept: [[key, games]], from the shortest.
export const lengthCounts = (state) => { const { order } = choose({ ...state, length: "" }), per = new Map(); for (const i of order) { const k = lengthKey(timeOf(i)); per.set(k, (per.get(k) || 0) + 1); } return LENGTHS.filter(([k]) => per.get(k)).map(([k]) => [k, per.get(k)]); };
