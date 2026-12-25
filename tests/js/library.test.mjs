// The visitor's own games: how they are kept (library.js), and the lists they bring (readlist.js). The games are made up.
import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

const kept = (window) => JSON.parse(window.localStorage.getItem("atlas-library"));

test("library: the favourites and lists of before move in once, and their keys are erased", () => {
  const { api, window } = load({ storage: { "atlas-favs": [{ k: "steam/10", name: "Amber Lantern", l: "Winter" }, { k: "bad" }], "atlas-lists": ["Winter"] } });
  assert.equal(window.localStorage.getItem("atlas-favs"), null);
  assert.equal(window.localStorage.getItem("atlas-lists"), null);
  const doc = kept(window);
  assert.equal(doc.schema, 1);
  assert.deepEqual(doc.games, [{ k: "steam/10", name: "Amber Lantern", l: "Winter", fav: 1 }]);
  assert.deepEqual(doc.lists, ["Winter"]);
  assert.equal(api.library().length, 1);
});

test("library: a newer schema reads as empty, and is never written over", () => {
  const newer = { schema: 2, games: [{ k: "steam/10", name: "A", fav: 1 }] };
  const { api, window } = load({ storage: { "atlas-library": newer, "atlas-favs": [{ k: "steam/20", name: "B" }] } });
  assert.deepEqual(api.library(), []);
  api.setGame(["steam/30"], { name: "C", s: "owned" });
  assert.equal(api.library().length, 1, "what is done holds for the visit");
  assert.deepEqual(kept(window), newer);
  assert.ok(window.localStorage.getItem("atlas-favs"), "nor are the old keys lost");
});

test("library: fields it does not know stay; a game without heart nor state leaves", () => {
  const { api, window } = load({ storage: { "atlas-library": { schema: 1, later: { a: 1 }, games: [{ k: "steam/10", name: "A", fav: 1, note: "x" }] } } });
  api.setGame(["u/Q1", "steam/10"], { s: "playing" });
  let doc = kept(window);
  assert.deepEqual(doc.later, { a: 1 });
  assert.deepEqual(doc.games, [{ k: "u/Q1", name: "A", fav: 1, note: "x", s: "playing" }], "kept under its key of today");
  api.setGame(["u/Q1"], { s: null, fav: null });
  doc = kept(window);
  assert.deepEqual(doc.games, []);
});

test("library: a game that came to other platforms takes its key of today, joined to what was kept there", () => {
  const { api, window } = load({ storage: { "atlas-library": { schema: 1, copy: { n: 3 }, games: [{ k: "wii/Q1", name: "A", fav: 1, at: 5 }, { k: "nes/Q2", name: "B", s: "finished" }, { k: "u/Q2", name: "B", fav: 1 }] } } });
  api.renameGames(new Map([["wii/Q1", "u/Q1"], ["nes/Q2", "u/Q2"]]));
  const doc = kept(window);
  assert.deepEqual(doc.games.map(({ k, s, fav }) => [k, s, fav]).sort(), [["u/Q1", undefined, 1], ["u/Q2", "finished", 1]]);
  assert.equal(doc.copy.n, 3, "nothing for a copy to catch up with");
  assert.equal(api.bareRef("wii/Q1"), "Q1");
  assert.equal(api.bareRef("steam/620"), "steam/620");
});

test("library: owned platforms are those of a game that is had, not of one wanted", () => {
  const { api } = load({ storage: { "atlas-library": { schema: 1, games: [{ k: "u/Q1", s: "finished", on: ["steam"] }, { k: "u/Q2", s: "wanted", on: ["gog"] }] } } });
  assert.deepEqual(api.ownedOn(["u/Q1"]), ["steam"]);
  assert.deepEqual(api.ownedOn(["u/Q2"]), []);
  assert.deepEqual(api.ownedOn(["u/Q3"]), []);
});

test("joining a list: a state only moves forward, platforms and hearts add up", () => {
  const { api } = load();
  const mine = [{ k: "u/Q1", name: "A", s: "finished", on: ["steam"] }, { k: "u/Q2", name: "B", s: "wanted" }];
  const { games, added, changed } = api.joinLibrary(mine, [
    { k: "u/Q1", name: "a", s: "owned", on: ["gog"] }, { k: "u/Q2", s: "owned", fav: 1, on: ["steam"] }, { k: "steam/3", name: "C", s: "owned", at: 5 }, { k: "steam/4", name: "nothing said" }]);
  assert.deepEqual([added, changed], [1, 2]);
  assert.deepEqual(games, [{ k: "u/Q1", name: "A", s: "finished", on: ["steam", "gog"] }, { k: "u/Q2", name: "B", s: "owned", fav: 1, on: ["steam"] }, { k: "steam/3", name: "C", s: "owned", at: 5 }]);
  assert.equal(api.joinLibrary(games, [{ k: "u/Q1", s: "owned", on: ["gog"] }]).changed, 0, "the same list twice changes nothing");
});

test("a file saved comes back whole, as JSON and as a table", () => {
  const { api } = load({ storage: { "atlas-library": { schema: 1, lists: ["Winter"], games: [{ k: "u/Q1", name: 'The "Amber", Lantern', fav: 1, l: "Winter", s: "playing", on: ["steam", "switch"] }, { k: "steam/3", name: "=Sum of Us", s: "owned" }] } } });
  const back = api.readList(JSON.stringify(api.libraryFile((k) => `https://atlas.test/g/${k}`)));
  assert.equal(back.kind, "atlas");
  assert.deepEqual(back.items[0], { name: 'The "Amber", Lantern', key: "u/Q1", link: null, state: "playing", fav: true, list: "Winter", on: ["steam", "switch"] });
  assert.equal(back.items[1].fav, false);
  const table = api.libraryTable((k) => `https://atlas.test/g/${k}`);
  assert.match(table, /'=Sum of Us/, "a name is never a formula");
  const rows = api.readList(table);
  assert.equal(rows.items[0].name, 'The "Amber", Lantern');
  assert.deepEqual([rows.items[0].key, rows.items[0].state, rows.items[0].fav, rows.items[0].list, rows.items[0].on], ["u/Q1", "playing", true, "Winter", ["steam", "switch"]]);
  assert.equal(rows.items[1].name, "=Sum of Us");
});

test("reading a list: an older file of favourites, a newer one, what is no list", () => {
  const { api } = load();
  const old = api.readList(JSON.stringify({ schema: 1, games: [{ key: "steam/3", name: "C" }] }));
  assert.equal(old.items[0].fav, true);
  assert.equal(api.readList(JSON.stringify({ schema: 2, format: "atlas-library", games: [] })).kind, "newer");
  for (const bad of ["", "   ", "{broken", '{"a":1}', "[]"]) assert.equal(api.readList(bad), null, bad);
});

test("reading a list: Steam's and GOG's own pages, plain numbers, links and names", () => {
  const { api } = load();
  const steam = api.readList('{"rgOwnedApps":[620,10],"rgWishlist":[70]}');
  assert.equal(steam.kind, "steam");
  assert.deepEqual(steam.items.map((i) => [i.link.id, i.state, i.on]), [["620", "owned", ["steam"]], ["10", "owned", ["steam"]], ["70", "wanted", []]]);
  assert.deepEqual(api.readList('{"owned":[1207658924]}').items[0].link, { store: "gog", id: "1207658924" });
  const lines = api.readList("620\n1207658924\nhttps://store.steampowered.com/app/70/\n- Amber Lantern\n");
  assert.deepEqual(lines.items.map((i) => (i.link ? `${i.link.store}/${i.link.id}` : i.name)), ["steam/620", "gog/1207658924", "steam/70", "Amber Lantern"]);
  assert.equal(api.readList("Amber Lantern\nFrost Harbor", "ma-liste-de-souhaits.txt").state, "wanted");
});

test("reading a list: an export of Pulka, and tables in several languages", () => {
  const { api } = load();
  const pulka = (name, row) => api.readList(JSON.stringify({ schema: 1, title: "Library", subtitle: "1 game", rows: [{ name: "Amber Lantern", title_id: "0100A1B2C3D4E000", ...row }] }), name);
  const had = pulka("library_2026-12-25.json", { version: "1.2.0", dlcs: 2, play_min: 340, last_played: "2026-12-24" }), wished = pulka("wishlist_2026-12-25.json", { installed: false, on_server: true });
  assert.deepEqual([had.items[0].link, had.state], [{ store: "switch", id: "0100A1B2C3D4E000" }, "owned"], "found by its title id, not by its name");
  assert.deepEqual([wished.items[0].name, wished.state], ["Amber Lantern", "wanted"]);
  const fr = api.readList("Titre;Statut;Plateforme\nAmber Lantern;Terminé;PlayStation 5\n\"Frost; Harbor\";En cours;Steam\n");
  assert.deepEqual(fr.items.map((i) => [i.name, i.state, i.on]), [["Amber Lantern", "finished", ["ps5"]], ["Frost; Harbor", "playing", ["steam"]]]);
});

test("finding the games: by number, by link, then by name, to be checked", async () => {
  const { api } = load();
  const files = { "x/ids/steam.json": { schema: 1, games: { 620: "Q1", 70: "Q2" } }, "x/ids/gog.json": { schema: 9, games: { 5: "Q1" } } }, asked = [];
  const atlas = { refs: ["Q1", "Q2", "steam/9", "switch/01aa"], names: ["Amber Lantern", "Frost Harbor", "Twin Peaks of Io", "Twin Peaks of Io"],
    get: async (path) => { asked.push(path); if (!files[path]) throw new Error("absent"); return files[path]; }, others: async () => [["1234", "Little Known"]] };
  const link = (store, id) => ({ name: "", link: { store, id }, on: [], state: "" });
  const out = await api.matchGames([link("steam", "620"), link("steam", "1234"), link("steam", "999"), { name: "FROST HARBOR™", on: [] }, { name: "Twin Peaks of Io", on: ["switch"] }, { name: "Nowhere", on: [] }, { name: "Mine", key: "steam/70", on: [] }], atlas);
  assert.deepEqual(out.found.map((g) => g.k), ["u/Q1", "steam/1234", "u/Q2"], "a key of before takes the one of today");
  assert.deepEqual(out.guessed.map((g) => g.k), ["u/Q2", "switch/01aa"]);
  assert.equal(out.lost.length, 2);
  assert.equal(asked.filter((p) => p === "x/ids/steam.json").length, 1, "each file is asked for once");
});

test("a GOG game with no Wikidata item, found by its number, keeps its name", async () => {
  const { api } = load();
  const get = async () => ({ schema: 1, games: { 1234567890: "gog/1234567890" } });
  const out = await api.matchGames([{ name: "", link: { store: "gog", id: "1234567890" }, on: [], state: "" }], { refs: [], names: [], get, others: async () => [["1234567890", "Old Stone"]] });
  assert.deepEqual(out.found.map((g) => [g.k, g.name]), [["gog/1234567890", "Old Stone"]]);
});

test("a copy is spoken of when many changes are in no file, sooner on Safari, and not before the day put off to", () => {
  const { api } = load(), day = Math.floor(Date.now() / 864e5);
  assert.equal(api.copyDue({ n: 7 }, true), false);
  assert.equal(api.copyDue({ n: 8 }, true), true);
  assert.equal(api.copyDue({ n: 8 }, false), false);
  assert.equal(api.copyDue({ n: 25 }, false), true);
  assert.equal(api.copyDue({ n: 90, later: day + 1 }, true), false);
});
