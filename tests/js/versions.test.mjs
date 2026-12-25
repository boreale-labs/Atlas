// Which version to pick (explore/versions.js): what each store says, what is not known, and what the visitor marked.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { load } from "./load.mjs";

const cases = JSON.parse(readFileSync(new URL("../versions.json", import.meta.url)));
const platforms = cases.map((c) => c.platform);
const asked = (picks, tag = "fr", rows = platforms) => load().api.weigh(rows, picks, tag);
const row = (w, ask) => w.rows.find((r) => r.ask === ask)?.said;

test("versions: the sheet's entries give the facts of the game's data file (tools/game_pages.py reads the same cases)", () => {
  const { api } = load();
  for (const { entry, platform } of cases) assert.deepEqual(api.factsOf(entry, platform.name, platform.release), platform, entry.p);
});

test("versions: the best known first, and the ones nothing is known of apart", () => {
  const { known, silent } = load().api.versionsOf(platforms);
  assert.deepEqual(known.map((p) => [p.id, p.year]), [["steam", "2024"], ["switch", "2025"], ["gog", "2024"], ["xbox", "2024"]]);
  assert.deepEqual(silent.map((p) => p.id), ["ps5"]);
});

test("versions: the Microsoft Store speaks for the Xbox consoles, from the first of their days", () => {
  const xbox = platforms.find((p) => p.id === "xbox"), consoles = [{ id: "xboxseries", name: "Xbox Series", release: "2022-01-02" }, { id: "xboxone", name: "Xbox One", release: "2019-03-01" }];
  const { known, silent } = load().api.versionsOf([...consoles, xbox]);
  assert.deepEqual([known.map((p) => [p.id, p.year]), silent], [[["xbox", "2019"]], []]);
  assert.equal(load().api.versionsOf(consoles).silent.length, 2, "without the store they are there, and nothing is known of them");
});

test("versions: yes, not listed and unknown are three answers", () => {
  const w = asked(["texts", "voices", "couch", "online", "handheld", "mac", "sub", "cloud", "crossplay", "achievements"]);
  const by = (ask) => Object.fromEntries(w.columns.map((c, i) => [c.p.id, row(w, ask)[i]]));
  assert.deepEqual(by("texts"), { steam: true, switch: null, gog: false, xbox: null }, "the Switch's list is the American shop's: no French there is no answer");
  assert.deepEqual(by("voices"), { steam: false, switch: null, gog: null, xbox: null });
  assert.deepEqual(by("couch"), { steam: true, switch: true, gog: false, xbox: null });
  assert.deepEqual(by("online"), { steam: true, switch: null, gog: false, xbox: true });
  assert.deepEqual(by("handheld"), { steam: true, switch: true, gog: null, xbox: false });
  assert.deepEqual(by("mac"), { steam: false, switch: false, gog: true, xbox: false });
  assert.deepEqual(by("sub"), { steam: null, switch: null, gog: null, xbox: true }, "the subscriptions of the other stores are not known");
  assert.deepEqual(by("achievements"), { steam: true, switch: null, gog: false, xbox: null }, "the Microsoft Store often leaves them out");
  assert.deepEqual(by("crossplay"), { steam: false, switch: null, gog: null, xbox: true });
});

test("versions: a language is the visitor's own, region and script told apart", () => {
  const two = [{ id: "steam", languages: ["pt-BR", "zh-Hans"] }, { id: "gog", languages: ["pt", "zh"] }];
  for (const [tag, want] of [["pt-BR", [true, true]], ["pt", [true, true]], ["pt-PT", [false, true]], ["zh-Hant", [false, true]], ["zh-Hans", [true, true]], ["de", [false, false]]]) {
    const w = asked(["texts"], tag, two);
    assert.deepEqual(two.map((p) => row(w, "texts")[w.columns.findIndex((c) => c.p.id === p.id)]), want, tag);
  }
});

test("versions: the ones with the most of what is marked come first, and a tie is said as one", () => {
  assert.deepEqual(asked([]).best, [], "nothing marked, no version is put forward");
  assert.deepEqual(asked([]).columns.map((c) => c.p.id), ["steam", "switch", "gog", "xbox"]);
  const both = asked(["couch"]);
  assert.deepEqual([both.best.map((p) => p.id), both.most, both.asked], [["steam", "switch"], 1, 1]);
  const mac = asked(["mac"]);
  assert.deepEqual([mac.columns[0].p.id, mac.best.map((p) => p.id)], ["gog", ["gog"]]);
  const none = asked(["voices"], "ko");
  assert.deepEqual([none.best, none.most, none.asked], [[], 0, 1], "none has it for sure: none is the best");
  assert.equal(asked(["something later"]).asked, 0, "a mark this version of the site does not know counts for nothing");
});

test("versions: a row that tells nothing apart is not one, unless it is asked", () => {
  const same = [{ id: "steam", systems: ["windows", "mac"], features: ["cloud"] }, { id: "gog", systems: ["windows", "mac"], features: ["cloud"] }];
  assert.deepEqual([asked([], "en", same).rows, asked([], "en", same).same], [[], ["mac", "cloud"]]);
  assert.deepEqual(asked(["mac"], "en", same).rows.map((r) => r.ask), ["mac"]);
  assert.deepEqual(asked(["linux"], "en", same).rows, [{ ask: "linux", said: [false, false], on: true }], "asked, it is answered, were it by no");
});

test("versions: the marks stay in this browser, whole ones only, and a newer form of them is left alone", () => {
  const kept = (w) => JSON.parse(w.localStorage.getItem("atlas-picks"));
  const { api, window: w } = load({ storage: { "atlas-picks": { schema: 1, picks: ["couch", 5], later: "x" } } });
  assert.deepEqual(api.picksNow(), ["couch"]);
  api.pickVersionBy("mac");
  api.pickVersionBy("couch");
  assert.deepEqual(kept(w), { schema: 1, picks: ["mac"], later: "x" }, "an unknown field stays");
  for (const bad of ["{not json", [], { schema: 1, picks: "couch" }, null]) assert.deepEqual(load({ storage: { "atlas-picks": bad } }).api.picksNow(), []);
  const newer = { schema: 2, picks: { couch: 3 } }, next = load({ storage: { "atlas-picks": newer } });
  assert.deepEqual(next.api.picksNow(), []);
  next.api.pickVersionBy("couch");
  assert.deepEqual(next.api.picksNow(), ["couch"], "the marks hold for this visit");
  assert.deepEqual(kept(next.window), newer, "and what was there is not written over");
});

test("where to play: compared beside it, a version's reviews and subscriptions are said there; one known alone is said to be", () => {
  const { window: w } = load({ platforms: ["steam", "gog", "ps5"], texts: { x_reviews: "{n} reviews", x_vs_few: "one store alone" } });
  const [steam, gog, , , ps5] = cases.map((c) => ({ ...c.entry, release: 20240514 })), notes = (es, apart) => w.__ATLAS_TEST__.api.whereToPlay(es, null, "", apart).textContent;
  assert.match(notes([steam, gog]), /48,210 reviews/);
  assert.doesNotMatch(notes([steam, gog], true), /reviews/);
  assert.match(notes([steam, ps5]), /one store alone/);
  assert.doesNotMatch(notes([steam, gog], true), /one store alone/);
});
