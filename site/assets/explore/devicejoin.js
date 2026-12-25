// The visitor's games on two devices, made one list again: what each changed since they last agreed, with no drawing.
// `base` is what was agreed then, short: { games: { <key>: "state|heart|platforms|list" }, lists: [name, …] }.
import { LIB_ORDER, STATES, goodKey, joinLibrary, libraryFile, listWords } from "./library.js";

const LIST_SCHEMA = 1, FORMAT = "atlas-library";
const onOf = (g) => [...new Set((Array.isArray(g.on) ? g.on : []))].sort();
const shortOf = (g) => [g.s || "", g.fav ? 1 : "", onOf(g).join(","), g.l || ""].join("|");
export const shortList = (games, lists) => ({ games: Object.fromEntries(games.map((g) => [g.k, shortOf(g)])), lists });
const fromShort = (text) => {
  const [s, fav, on, ...l] = text.split("|");
  return { s, fav: !!fav, on: on ? on.split(",") : [], l: l.join("|") };
};

// What one side has that the other has not: { added, changed, removed }, numbers of games.
export function changesSince(games, then) {
  const now = new Set(games.map((g) => g.k));
  let added = 0, changed = 0;
  for (const g of games) if (!Object.hasOwn(then, g.k)) added++; else if (then[g.k] !== shortOf(g)) changed++;
  return { added, changed, removed: Object.keys(then).filter((k) => !now.has(k)).length };
}

// A set changed on two sides: what both have, and what one has that was not there before.
const joinSets = (was, a, b) => [...new Set([...a, ...b])].filter((x) => (a.includes(x) && b.includes(x)) || !was.includes(x));

// One game both have. A field one side changed is that side's; changed on both, the later state, a heart, this device's list.
function joinGame(was, mine, theirs) {
  const of = (g) => ({ s: g.s || "", fav: !!g.fav, l: g.l || "", on: onOf(g) }), a = of(mine), b = of(theirs);
  const pick = (f, both) => (a[f] === was[f] ? b[f] : b[f] === was[f] ? a[f] : both);
  const s = pick("s", LIB_ORDER.indexOf(b.s) > LIB_ORDER.indexOf(a.s) ? b.s : a.s), on = joinSets(was.on, a.on, b.on);
  const { s: s1, fav: f1, l: l1, on: o1, ...rest } = { ...mine, ...theirs };
  const fav = pick("fav", a.fav || b.fav), l = pick("l", a.l);
  return { ...rest, name: theirs.name || mine.name || "", ...(s ? { s } : {}), ...(s && s !== "wanted" && on.length ? { on } : {}), ...(fav ? { fav: 1 } : {}), ...(l ? { l } : {}) };
}
const NOTHING = fromShort("|||");

// The two lists joined, each { games, lists }. Without a `base` (never shared, another account, a list erased) nothing is
// taken off: only what one side has more is added. Nor when this device has no game left, which is rather a browser
// that forgot. With one, a game taken off on one side goes, unless the other changed it since.
export function joinDevices(base, mine, theirs) {
  if (!base || !mine.games.length) {
    return { games: joinLibrary(mine.games, theirs.games).games, lists: listWords(mine.lists.concat(theirs.lists)) };
  }
  const other = new Map(theirs.games.map((g) => [g.k, g])), games = [];
  const was = (k) => (Object.hasOwn(base.games, k) ? base.games[k] : null);
  for (const g of mine.games) {
    const its = other.get(g.k), then = was(g.k);
    other.delete(g.k);
    if (its) games.push(joinGame(then === null ? NOTHING : fromShort(then), g, its));
    else if (then !== shortOf(g)) games.push(g);
  }
  for (const g of other.values()) if (was(g.k) !== shortOf(g)) games.push(g);
  const some = games.filter((g) => g.fav || STATES.includes(g.s)), used = some.map((g) => g.l).filter(Boolean);
  return { games: some, lists: listWords(joinSets(base.lists, mine.lists, theirs.lists).concat(used)) };
}

// The list as the Bridge keeps it: the file's form (docs/data-files.md, "A visitor's library"), with the picture and the day
// a game was put there. `before`: the document it takes the place of, whose fields Atlas does not know stay.
const dayText = (n) => (Number.isInteger(n) && n > 0 && n < 1e5 ? new Date(n * 864e5).toISOString().slice(0, 10) : "");
export function documentOf({ games, lists }, address, before) {
  const file = libraryFile(address, games, lists), { lists: old, ...rest } = before || {};
  return { ...rest, ...file, games: file.games.map((row, i) => {
    const { k, name, s, fav, l, on, pic, at, ...more } = games[i], day = dayText(at);
    return { ...more, ...row, ...(pic ? { picture: pic } : {}), ...(day ? { added: day } : {}) };
  }) };
}
// What such a document says: { games, lists }; "newer" for one of a later version, "other" for one that is not ours.
export function readDocument(doc) {
  if (!doc) return { games: [], lists: [] };
  if (doc.format !== FORMAT || !Number.isInteger(doc.schema) || !Array.isArray(doc.games)) return "other";
  if (doc.schema > LIST_SCHEMA) return "newer";
  const seen = new Set(), games = [];
  for (const row of doc.games) {
    if (!row || !goodKey(row.key) || seen.has(row.key)) continue;
    seen.add(row.key);
    const { key, name, status, favorite, list, platforms, url, picture, added, ...more } = row;
    const on = (Array.isArray(platforms) ? platforms : []).filter((p) => typeof p === "string" && /^[a-z0-9-]{1,40}$/.test(p));
    const at = typeof added === "string" && /^\d{4}-\d\d-\d\d$/.test(added) ? Date.parse(added) / 864e5 : NaN, [l] = listWords([list]);
    const g = { ...more, k: key, name: typeof name === "string" ? name : "", ...(STATES.includes(status) ? { s: status } : {}), ...(on.length ? { on } : {}),
      ...(favorite === true ? { fav: 1 } : {}), ...(l ? { l } : {}), ...(typeof picture === "string" ? { pic: picture } : {}), ...(at > 0 ? { at } : {}) };
    if (g.fav || g.s) games.push(g);
  }
  return { games, lists: listWords(doc.lists) };
}
