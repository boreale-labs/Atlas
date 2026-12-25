// The homebrew made for a game (explore/homebrew.js): what tools/homebrew.py wrote, in the visitor's language.
import test from "node:test";
import assert from "node:assert/strict";
import { homebrewRows } from "../../site/assets/explore/homebrew.js";

const home = "https://homebrew.example.org/";
const doc = { schema: 1, source: { home }, homebrew: {
  lamp: { name: "Paper Lamp", summary: "A lamp", texts: { fr: "Une lampe", "pt-BR": "Uma lâmpada" }, page: `${home}app/lamp/`, consoles: ["switch", "ps5", "later"] },
  bad: { name: "Bad", page: "javascript:alert(1)" } } };

test("homebrew: its words and its page in the visitor's language, in English without", () => {
  const [fr] = homebrewRows(doc, [["lamp", "engine"]], "fr-CA", "fr-ca/");
  assert.deepEqual([fr.summary, fr.page, fr.on], ["Une lampe", `${home}fr-ca/app/lamp/`, ["Switch", "PS5"]]);
  const [de] = homebrewRows(doc, [["lamp", "engine"]], "de", "de/");
  assert.equal(de.summary, "A lamp");
  assert.equal(homebrewRows(doc, [["lamp", "engine"]], "en-US", "")[0].page, `${home}app/lamp/`);
});

test("homebrew: what this page does not know is left out", () => {
  assert.deepEqual(homebrewRows(doc, [["gone", "tool"], ["lamp", "later"], ["bad", "tool"], ["constructor", "tool"]], "en", ""), []);
  assert.deepEqual(homebrewRows({ ...doc, schema: 2 }, [["lamp", "tool"]], "en", ""), []);
  assert.deepEqual(homebrewRows(null, [["lamp", "tool"]], "en", ""), []);
});
