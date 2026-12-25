// The editions of a game (explore/editions.js) and what a list or the sky says of them.
import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

const edition = (label, adds, platform = "gog") => ({ name: `Moss ${label}`, label, on: [{ platform, id: label, ...(adds ? { adds } : {}) }] });
const texts = { x_ed_one: "1 edition", x_ed_n: "{n} editions", x_ed_bundle: "Bundle of {n} games" };

test("editions: a line for what tells them apart, the most shared first", () => {
  const x = load().api.sideBySide([edition("Deluxe", ["Artbook", "Score"]), edition("Gold", ["score", "Artbook", "Fern", "Reed"]), edition("Plain")], "gog");
  assert.deepEqual(x.columns.map((c) => [c.e.label, c.n]), [["Deluxe", 2], ["Gold", 4]], "one the store says nothing of has no column");
  assert.deepEqual(x.rows.map((r) => [r.name, r.said]), [["Fern", [false, true]], ["Reed", [false, true]]]);
  assert.deepEqual([x.same, x.all, x.whole], [["Artbook", "Score"], 4, 1]);
});

test("editions: no table without two that differ, and none said to have it all when that is not sure", () => {
  const { sideBySide } = load().api;
  assert.equal(sideBySide([edition("Gold", ["Fern"])], "gog"), null);
  assert.equal(sideBySide([edition("Gold", ["Fern"]), edition("Deluxe", ["Fern"])], "gog"), null);
  assert.equal(sideBySide([edition("Gold", ["Fern"]), edition("Deluxe", ["Reed"], "xbox")], "gog"), null, "two stores are not compared");
  assert.equal(sideBySide([edition("Gold", ["Fern"]), edition("Deluxe", ["Reed"])], "gog").whole, -1);
  const long = Array.from({ length: 40 }, (_, i) => `Thing ${i}`);
  assert.equal(sideBySide([edition("Gold", ["Thing 1"]), edition("All", long)], "gog").whole, -1, "a list cut at 40 may hide something");
});

test("editions: a search says the edition it found a game by, else how many there are", () => {
  const { window } = load({ texts }), said = window.__ATLAS_TEST__.api.besideOf([["1", "Moss", 80], ["1", "Moss: Gold", 80, "Gold"], ["2", "Green Bundle", 9, 3], ["3", "Fern", 5]], new Set(["1", "2", "3"]));
  assert.deepEqual({ ...said("1", "Moss: Gold", "Gold") }, { name: "Moss", note: "Gold" });
  assert.deepEqual({ ...said("1", "Moss") }, { name: "Moss", note: "1 edition" });
  assert.deepEqual({ ...said("2", "Green Bundle", 3) }, { name: "Green Bundle", note: "Bundle of 3 games" });
  assert.deepEqual({ ...said("3", "Fern") }, { name: "Fern", note: "" });
});

test("editions: the sky knows a game by its edition's words", () => {
  const { api } = load({ texts });
  assert.equal(api.editionAsked("moss gold", "moss", "Gold Edition"), true);
  assert.equal(api.editionAsked("moss", "moss", "Gold Edition"), false, "the game's own name asks for no edition");
  assert.equal(api.editionAsked("moss silver", "moss", "Gold Edition"), false);
  assert.equal(api.besideText(["Gold Edition", "Deluxe"], "moss gold", "moss"), "Gold Edition");
  assert.equal(api.besideText(["Gold Edition", "Deluxe"]), "2 editions");
  assert.equal(api.besideText(3), "Bundle of 3 games");
  assert.equal(api.besideText([]), "");
});

test("editions: the words of a name are found whatever stands between them", () => {
  const { worded } = load().api;
  assert.equal(worded("moss gold", "Moss: Gold Edition"), true);
  assert.equal(worded("gold mos", "Moss - Gold Edition"), true);
  assert.equal(worded("moss silver", "Moss: Gold Edition"), false);
  assert.equal(worded("moss", "Moss: Gold Edition"), false, "one word is asked for as it is typed");
});
