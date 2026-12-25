// The visitor's own games, kept in this browser and nowhere else: the hearts, the lists, and whether a game is wanted,
// owned, being played or finished. One document, `atlas-library`:
//   { schema, games: [{ k, name, pic, fav, l, s, on, at }], lists: [name, …], copy: { n, day, later } }
//   k     "u/<Wikidata item>" for a game on several platforms, else "<platform>/<id>"
//   fav   1 for a heart, `l` the list it is in (none: the first); s: one of STATES, on: the platforms it is owned on
//   at    the day it was put there (days since 1970); copy: changes since the last file saved, its day, and the day
//         before which nothing is said of it
// A newer `schema` reads as empty and is never written over: what is done then holds for this visit.
// This module stands alone (no core.js): a game's page (game.js) reads the library too.
export const STATES = ["playing", "owned", "wanted", "finished"];
const LIB_KEY = "atlas-library", LIB_SCHEMA = 1, LIB_LISTS = 12;
export const LIB_MOST = 20000;
export const LIB_CHANGED = "atlas-library";       // the event sent to the document when something changes
export const dayNow = () => Math.floor(Date.now() / 864e5);
export const goodKey = (k) => typeof k === "string" && /^(u|[a-z0-9-]+)\/[^/\s]{1,80}$/.test(k);
export const listWords = (l) => [...new Set((Array.isArray(l) ? l : []).filter((x) => typeof x === "string" && x && x.length <= 24))].slice(0, LIB_LISTS);

let libDoc = null, libClosed = false, libStamp = 0, libByKey = null;
function readLibrary() {
  if (libDoc) return libDoc;
  let doc = null;
  try { doc = JSON.parse(localStorage.getItem(LIB_KEY) || "null"); } catch (e) { /* no storage, or not ours: empty */ }
  libClosed = !!doc && doc.schema > LIB_SCHEMA;
  const ok = doc && doc.schema === LIB_SCHEMA ? doc : {};
  libDoc = { ...ok, schema: LIB_SCHEMA, games: (Array.isArray(ok.games) ? ok.games : []).filter((g) => g && goodKey(g.k)), lists: listWords(ok.lists), copy: ok.copy && typeof ok.copy === "object" ? ok.copy : { n: 0 } };
  return libDoc;
}
// Whether it was kept for the next visit.
function writeLibrary(next) {
  libDoc = next;
  libByKey = null;
  libStamp++;
  let done = false;
  if (!libClosed) try { localStorage.setItem(LIB_KEY, JSON.stringify(next)); done = true; } catch (e) { /* full, or refused: for this visit */ }
  document.dispatchEvent(new Event(LIB_CHANGED));
  return done;
}
// The favourites had two keys of their own until 2026-12-25: taken here once, then erased (this goes after 2027-06-30,
// plans/atlas/suivi.md of the workbench).
function moveOld() {
  let favs, names;
  try { favs = localStorage.getItem("atlas-favs"); names = localStorage.getItem("atlas-lists"); } catch (e) { return; }
  if (favs === null && names === null) return;
  const parsed = (text) => { try { const v = JSON.parse(text); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
  const now = readLibrary(), have = new Set(now.games.map((g) => g.k));
  if (libClosed) return;
  // (`s` and `n` were a favourite's state and note of long ago, in other words than ours)
  const old = parsed(favs).filter((f) => f && goodKey(f.k) && !have.has(f.k)).map(({ s, n, ...f }) => ({ ...f, fav: 1 }));
  if (writeLibrary({ ...now, games: now.games.concat(old), lists: listWords(now.lists.concat(parsed(names))), copy: { ...now.copy, n: (now.copy.n || 0) + old.length } })) {
    try { localStorage.removeItem("atlas-favs"); localStorage.removeItem("atlas-lists"); } catch (e) { /* next time */ }
  }
}
moveOld();
// What the visitor marked in the comparison of a game's versions, which is gone (this line goes after 2027-06-30,
// plans/atlas/suivi.md of the workbench).
try { localStorage.removeItem("atlas-picks"); } catch (e) { /* no storage */ }
// Another tab changed it.
window.addEventListener("storage", (e) => { if (e.key === LIB_KEY || e.key === null) { libDoc = libByKey = null; libStamp++; document.dispatchEvent(new Event(LIB_CHANGED)); } });

export const library = () => readLibrary().games;
// Whether what is kept is a later version's: nothing here may stand for the visitor's games then.
export const libraryClosed = () => { readLibrary(); return libClosed; };
export const listsKept = () => readLibrary().lists;
export const copyNow = () => readLibrary().copy;
// A number that changes when the library does.
export const libraryStamp = () => libStamp;
// A game of the library by any of the keys it may be kept with.
export function gameOf(keys) {
  libByKey = libByKey || new Map(library().map((g) => [g.k, g]));
  for (const k of keys) if (libByKey.has(k)) return libByKey.get(k);
  return null;
}
// The platforms a game is owned on, for "Where to play".
export const ownedOn = (keys) => { const g = gameOf(keys); return g && g.s && g.s !== "wanted" ? g.on || [] : []; };
const worthKeeping = (g) => g.fav || STATES.includes(g.s);
// The games as they should be; one with neither a heart nor a state is no longer there. `changes`: how many of them a
// file saved before does not have.
export function keepLibrary(games, changes = 1) {
  const now = readLibrary();
  return writeLibrary({ ...now, games: games.filter(worthKeeping).slice(-LIB_MOST), copy: { ...now.copy, n: Math.max(0, (now.copy.n || 0) + changes) } });
}
export const keepListNames = (names) => writeLibrary({ ...readLibrary(), lists: listWords(names) });
export const keepCopy = (copy) => writeLibrary({ ...readLibrary(), copy });

// One game changed: `change` over what is kept of it. `null` for a field takes it away. A game kept with one of `keys`
// takes the first, its own today: a game comes to other platforms.
export function setGame(keys, change) {
  const old = gameOf(keys), next = { ...old, ...change, k: keys[0] };
  if (!old) next.at = dayNow();
  for (const f of Object.keys(next)) if (next[f] === null || next[f] === undefined || next[f] === "") delete next[f];
  const list = library().slice(), at = old ? list.indexOf(old) : -1;
  if (at < 0) list.push(next); else list[at] = next;
  keepLibrary(list);
}

// Games brought from elsewhere, joined to `list`: nothing the visitor marked is lost. A state gives way to a later one
// only (wanted, owned, being played, finished); the platforms and the hearts add up. { games, added, changed }.
export const LIB_ORDER = ["wanted", "owned", "playing", "finished"];
export function joinLibrary(list, more) {
  const at = new Map(list.map((g, i) => [g.k, i])), games = list.slice();
  let added = 0, changed = 0;
  for (const m of more) {
    if (!goodKey(m.k) || !worthKeeping(m)) continue;
    const i = at.get(m.k);
    if (i === undefined) { at.set(m.k, games.length); games.push({ ...m, at: m.at || dayNow() }); added++; continue; }
    const g = games[i], s = LIB_ORDER.indexOf(m.s) > LIB_ORDER.indexOf(g.s) ? m.s : g.s, on = [...new Set([...(g.on || []), ...(m.on || [])])];
    const next = { ...g, name: g.name || m.name || "", ...(s ? { s } : {}), ...(on.length ? { on } : {}), ...(g.fav || m.fav ? { fav: 1 } : {}), ...(g.l || m.l ? { l: g.l || m.l } : {}) };
    if (JSON.stringify(next) !== JSON.stringify(g)) { games[i] = next; changed++; }
  }
  return { games, added, changed };
}

// The keys some games have today (a Map, old key to new): those that came to other platforms since they were kept.
export function renameGames(moved) {
  const old = library().filter((g) => moved.has(g.k));
  if (old.length) keepLibrary(joinLibrary(library().filter((g) => !moved.has(g.k)), old.map((g) => ({ ...g, k: moved.get(g.k) }))).games, 0);
}

// The library as a file, to keep or to read elsewhere (docs/data-files.md, "A visitor's library").
export function libraryFile(address, games = library(), lists = listsKept()) {
  return { schema: 1, format: "atlas-library", day: new Date().toISOString().slice(0, 10), ...(lists.length ? { lists } : {}),
    games: games.map((g) => ({ name: g.name || "", key: g.k, ...(g.s ? { status: g.s } : {}), favorite: !!g.fav, ...(g.l ? { list: g.l } : {}), ...(g.on && g.on.length ? { platforms: g.on } : {}), url: address(g.k) })) };
}
export function libraryTable(address) {
  // A cell that starts like a formula is written as text, or a spreadsheet would run it.
  const cell = (v) => { const s = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v; return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s; };
  const rows = library().map((g) => [g.name || "", g.s || "", g.fav ? "yes" : "no", g.l || "", (g.on || []).join(" "), g.k, address(g.k)]);
  return `\uFEFF${[["name", "status", "favorite", "list", "platforms", "key", "url"], ...rows].map((r) => r.map(cell).join(",")).join("\r\n")}\r\n`;
}

// Whether to speak of a copy: when a fair number of changes are in no file, and not again before `later`. Safari erases
// what a site keeps after seven days of use without a visit, unless the site is on the home screen: said earlier there.
// (On an iPhone every browser is Safari's engine.)
export const isSafari = (ua = navigator.userAgent) => (/iphone|ipad/i.test(ua) || /^((?!chrome|chromium|edg|android).)*safari/i.test(ua)) && !navigator.standalone;
export const copyDue = (copy = copyNow(), safari = isSafari()) => (copy.n || 0) >= (safari ? 8 : 25) && dayNow() >= (copy.later || 0);
// Asks the browser to keep it when it makes room (Firefox would ask the visitor: not asked there).
export function askToKeep() {
  if (navigator.storage && navigator.storage.persist && !/firefox|fxios/i.test(navigator.userAgent)) navigator.storage.persist().catch(() => {});
}
