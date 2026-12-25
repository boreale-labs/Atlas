// The visitor's games on two devices (devicejoin.js, devices.js): what each changed, joined. The games are made up.
import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { JSDOM } from "jsdom";

const DIR = fileURLToPath(new URL("../../site/assets/explore/", import.meta.url));
const w = new JSDOM('<!doctype html><html lang="en"><body data-root=""><script id="x-strings" type="application/json">{"_platforms":{},"_names":{}}</script></body></html>', { url: "https://atlas.test/explore/" }).window;
for (const n of ["window", "document", "localStorage", "Event"]) Object.defineProperty(globalThis, n, { value: n === "window" ? w : w[n], configurable: true, writable: true });
const { changesSince, documentOf, joinDevices, readDocument, shortList } = await import(pathToFileURL(`${DIR}devicejoin.js`).href);

const owned = (k, more = {}) => ({ k, name: k, s: "owned", on: ["steam"], ...more });
const side = (games, lists = []) => ({ games, lists });
const base = (games, lists = []) => shortList(games, lists);
const keys = (r) => r.games.map((g) => g.k).sort();

test("devices: without a base nothing is taken off, on either side", () => {
  const r = joinDevices(null, side([owned("steam/1"), owned("steam/2", { fav: 1 })], ["Winter"]), side([owned("steam/2", { s: "finished", on: ["gog"] }), owned("steam/3")], ["Summer"]));
  assert.deepEqual(keys(r), ["steam/1", "steam/2", "steam/3"]);
  const two = r.games.find((g) => g.k === "steam/2");
  assert.deepEqual([two.s, two.fav, two.on], ["finished", 1, ["steam", "gog"]]);
  assert.deepEqual(r.lists, ["Winter", "Summer"]);
});

test("devices: a game taken off on one side goes, unless the other changed it since", () => {
  const was = [owned("steam/1"), owned("steam/2"), owned("steam/3"), owned("steam/4")];
  const mine = side([owned("steam/2"), owned("steam/3", { s: "finished" }), owned("steam/4"), owned("steam/5")]);
  const theirs = side([owned("steam/1"), owned("steam/2"), owned("steam/6")]);
  // 1 taken off here, 4 there; 3 taken off there but finished here; 5 and 6 new
  assert.deepEqual(keys(joinDevices(base(was), mine, theirs)), ["steam/2", "steam/3", "steam/5", "steam/6"]);
  assert.deepEqual(keys(joinDevices(base(was), theirs, mine)), ["steam/2", "steam/3", "steam/5", "steam/6"], "whichever device joins");
});

test("devices: both changed one game, field by field", () => {
  const was = owned("steam/1", { on: ["steam", "gog"], fav: 1, l: "Winter" });
  const one = (a, b) => joinDevices(base([was], ["Winter"]), side([a], ["Winter"]), side([b], ["Winter"])).games[0];
  // a state gone back to on one side alone is kept; the heart taken off there goes too
  const r = one({ ...was, s: "wanted", on: undefined }, { ...was, fav: undefined });
  assert.deepEqual([r.s, r.fav, r.on], ["wanted", undefined, undefined]);
  // both changed the state: the later one. A platform taken off here and one added there both hold
  const both = one({ ...was, s: "playing", on: ["steam"] }, { ...was, s: "finished", on: ["steam", "gog", "switch"], l: "Summer" });
  assert.deepEqual([both.s, both.on, both.l], ["finished", ["steam", "switch"], "Summer"]);
  // no heart and no state left: it goes
  assert.equal(joinDevices(base([owned("steam/1", { fav: 1 })]), side([owned("steam/1", { s: undefined, fav: 1 })]), side([owned("steam/1")])).games.length, 0);
});

test("devices: the same games twice change nothing, and both devices end with the same", () => {
  const was = [owned("steam/1"), owned("steam/2")], a = side([owned("steam/1", { s: "playing" })]), b = side([owned("steam/1", { fav: 1 }), owned("steam/2"), owned("steam/3")]);
  const first = joinDevices(base(was), a, b), second = joinDevices(base(first.games), first, first);
  assert.deepEqual(second.games, first.games);
  assert.deepEqual(changesSince(second.games, base(first.games).games), { added: 0, changed: 0, removed: 0 });
  assert.deepEqual(changesSince(first.games, base(was).games), { added: 1, changed: 1, removed: 1 });
});

test("devices: a browser that forgot its games takes none off the others", () => {
  const was = [owned("steam/1"), owned("steam/2")];
  assert.deepEqual(keys(joinDevices(base(was), side([]), side(was))), ["steam/1", "steam/2"]);
});

test("devices: a list taken off goes, one a game is still in stays", () => {
  const was = [owned("steam/1", { l: "Winter" }), owned("steam/2", { l: "Summer" })];
  const mine = side([owned("steam/1"), owned("steam/2")], []), theirs = side([was[0], was[1], owned("steam/3", { l: "Summer" })], ["Winter", "Summer", "Autumn"]);
  assert.deepEqual(joinDevices(base(was, ["Winter", "Summer"]), mine, theirs).lists, ["Autumn", "Summer"]);
});

test("devices: a name with a bar in it, a key like an object's own", () => {
  const g = owned("steam/1", { l: "a|b" });
  assert.deepEqual(joinDevices(base([g], ["a|b"]), side([g], ["a|b"]), side([g], ["a|b"])).games, [g]);
  assert.deepEqual(changesSince([owned("steam/constructor")], {}), { added: 1, changed: 0, removed: 0 });
});

test("devices: the document says it all, keeps what it does not know, and is read back whole", () => {
  const games = [{ k: "u/Q900001", name: "Amber Lantern", s: "playing", fav: 1, l: "Winter", on: ["steam"], pic: "s10", at: 20000, note: "x" }];
  const doc = documentOf(side(games, ["Winter"]), (k) => `https://atlas.test/#${k}`, { schema: 1, format: "atlas-library", lists: ["Old"], later: { a: 1 }, games: [] });
  assert.deepEqual([doc.schema, doc.format, doc.later, doc.lists], [1, "atlas-library", { a: 1 }, ["Winter"]]);
  assert.deepEqual(doc.games, [{ note: "x", name: "Amber Lantern", key: "u/Q900001", status: "playing", favorite: true, list: "Winter", platforms: ["steam"], url: "https://atlas.test/#u/Q900001", picture: "s10", added: "2024-10-04" }]);
  assert.deepEqual(readDocument(JSON.parse(JSON.stringify(doc))), side(games, ["Winter"]));
  assert.ok(!("lists" in documentOf(side(games), String, { schema: 1, lists: ["Old"] })), "nor a list taken off");
});

test("devices: a document of a later version, or of something else, is not read", () => {
  assert.deepEqual(readDocument(null), side([]));
  assert.equal(readDocument({ schema: 2, format: "atlas-library", games: [] }), "newer");
  for (const doc of [{}, { schema: 1, format: "a-list", games: [] }, { schema: "1", format: "atlas-library", games: [] }, { schema: 1, format: "atlas-library" }]) assert.equal(readDocument(doc), "other");
  const row = { key: "steam/1", name: 5, status: "lost", favorite: true, platforms: ["steam", 4, "<b>"], added: "soon", picture: {} };
  assert.deepEqual(readDocument({ schema: 1, format: "atlas-library", games: [null, { key: "bad" }, row, row, { key: "steam/2" }] }).games, [{ k: "steam/1", name: "", on: ["steam"], fav: 1 }]);
});
