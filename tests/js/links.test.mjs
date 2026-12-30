// A store's link read as a game (site/assets/explore/storelink.js), and the calendar's file made in the browser (ics.js).
import assert from "node:assert/strict";
import { test } from "node:test";
import { icsOf } from "../../site/assets/explore/ics.js";
import { askedOf, linkHash, parseLink } from "../../site/assets/explore/storelink.js";

test("the links of each store", () => {
  const cases = {
    "https://store.steampowered.com/app/900010/Amber_Lantern/?l=french": ["steam", "900010"],
    "steamcommunity.com/app/900010": ["steam", "900010"],
    "https://steamdb.info/app/900010/": ["steam", "900010"],
    "https://www.protondb.com/app/900010": ["steam", "900010"],
    "https://www.gog.com/en/game/amber_lantern": ["gog", "amber_lantern"],
    "https://store.epicgames.com/fr/p/amber-lantern-3f2a": ["epic", "amber-lantern-3f2a"],
    "https://store.playstation.com/fr-fr/concept/10000001": ["ps", "10000001"],
    "https://store.playstation.com/en-us/product/UP0001-CUSA00001_00-AMBERLANTERN0000": ["ps_product", "UP0001-CUSA00001_00-AMBERLANTERN0000"],
    "https://www.xbox.com/en-US/games/store/amber-lantern/9nkc1z4z92vn/0010": ["xbox", "9NKC1Z4Z92VN"],
    "https://www.wikidata.org/wiki/Q900001": ["wikidata", "Q900001"],
    "https://atlas.boreale.dev/g/Q900001/": ["wikidata", "Q900001"],
    "https://atlas.boreale.dev/fr/explore/#game/Q900001": ["wikidata", "Q900001"],
    "0100a1b2c3d4e000": ["switch", "0100A1B2C3D4E000"], Q900001: ["wikidata", "Q900001"],
  };
  for (const [text, [store, id]] of Object.entries(cases)) assert.deepEqual(parseLink(text), { store, id }, text);
});

test("what is no link is words to search for", () => {
  for (const text of ["", "amber lantern", "Quake", "and/or", "900010", "javascript:alert(1)", "https://example.org/app/900010", "https://store.steampowered.com/", "https://store.steampowered.com/app/abc"]) {
    assert.equal(parseLink(text), null, text);
  }
});

test("where a link leads", async () => {
  const files = { "x/ids/gog.json": { schema: 1, games: { amber_lantern: "Q900001", "old-stone": "gog/77" } }, "x/ids/epic.json": { schema: 2, games: { frost: "Q900004" } } };
  const get = async (path) => files[path];
  assert.equal(await linkHash({ store: "steam", id: "900010" }, get), "#steam/game/900010");
  assert.equal(await linkHash({ store: "gog", id: "Amber_Lantern" }, get), "#game/Q900001");
  assert.equal(await linkHash({ store: "gog", id: "old-stone" }, get), "#gog/game/77");
  assert.equal(await linkHash({ store: "gog", id: "constructor" }, get), "");
  assert.equal(await linkHash({ store: "epic", id: "frost" }, get), "", "a newer schema is read as nothing");
  assert.deepEqual(askedOf(new URLSearchParams("steam=900010&utm_source=x")), { store: "steam", id: "900010" });
  assert.equal(askedOf(new URLSearchParams("steam=<b>")), null);
});

test("a release as a calendar's event", () => {
  const text = icsOf([{ day: "2026-12-31", key: "Q900004", name: "Frost, Harbor; ".repeat(9), url: "https://atlas.boreale.dev/g/Q900004/" }], new Date("2026-11-02T10:00:00.123Z"));
  assert.match(text, /DTSTAMP:20261102T100000Z\r\n/);
  assert.match(text, /DTEND;VALUE=DATE:20270101\r\n/);
  assert.match(text, /SUMMARY:Frost\\, Harbor\\; /);
  assert.ok(text.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75));
});

test("links: a Switch title id of another region opens the game it is a region of", async () => {
  const get = async () => ({ schema: 1, games: { "0100abcd000a0000": "switch/0100ABCD00020000" } });
  assert.equal(await linkHash({ store: "switch", id: "0100ABCD000A0000" }, get), "#switch/game/0100ABCD00020000");
  assert.equal(await linkHash({ store: "switch", id: "0100ABCD00020000" }, get), "#switch/game/0100ABCD00020000");
  assert.equal(await linkHash({ store: "switch", id: "0100ABCD00020000" }, async () => { throw new Error("404"); }), "#switch/game/0100ABCD00020000");
});

test("links: a title id opens a game of the Switch or of the Switch 2, whichever it is asked as", async () => {
  const get = async (path) => ({ "x/ids/switch2.json": { schema: 1, games: { "0400000000aa0000": "Q900007" } } })[path];
  assert.deepEqual(askedOf(new URLSearchParams("switch=0100a1b2c3d4e000")), { store: "switch", id: "0100A1B2C3D4E000" });
  const two = askedOf(new URLSearchParams("switch=0400000000AA0000"));
  assert.equal(two.store, "switch2");
  assert.equal(await linkHash(two, get), "#game/Q900007");
  assert.equal(await linkHash({ store: "switch2", id: "0400000000BB0000" }, get), "");
});
