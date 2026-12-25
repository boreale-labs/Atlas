// What a sheet says of a game's platforms: "Where to play" and the facts (explore/sheetparts.js, facts.js).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { load } from "./load.mjs";

const entries = JSON.parse(readFileSync(new URL("../facts.json", import.meta.url))).map((c) => ({ ...c.entry, release: 20240514 }));
const [steam, gog, xbox, , ps5] = entries;

test("where to play: each platform's reviews, subscriptions and Steam Deck, and the visitor's own platforms", () => {
  const { window: w } = load({ platforms: ["steam", "gog", "xbox", "ps5"], texts: { x_reviews: "{n} reviews", x_where_mine: "yours", x_deck_3: "Verified" } });
  const lines = (es, owned = []) => [...w.__ATLAS_TEST__.api.whereToPlay(es, null, "", [], "", () => owned).querySelectorAll("li")].map((li) => {
    for (const x of li.querySelectorAll("[hidden]")) x.remove();
    return li.textContent;
  });
  const all = lines([steam, gog, xbox, ps5], ["gog"]);
  assert.match(all.find((x) => x.startsWith("steam")), /48,210 reviews.*Steam Deck · Verified/);
  assert.match(all.find((x) => x.startsWith("gog")), /yours.*1,204 reviews/);
  assert.match(all.find((x) => x.startsWith("xbox")), /Game Pass/);
  assert.equal(all.filter((x) => x.includes("yours")).length, 1);
  assert.doesNotMatch(lines([steam], ["steam"]).join(), /yours/, "on one platform it goes without saying");
});

test("facts: several on one screen or online is said, counted or not", () => {
  const { api } = load({ texts: { x_players: "Players", x_players_local: "Up to {n} locally", x_m_local: "Split screen", x_m_online: "Online" } });
  const players = (...es) => api.techRows(es, {}).find(([label]) => label === "Players")[1];
  assert.deepEqual(players(steam), ["Up to 4 locally", "Online"]);
  assert.deepEqual(players(xbox), ["Online"]);
  assert.deepEqual(players(gog), []);
});

test("facts: a language is the visitor's own, region and script told apart", () => {
  const { ownLanguage } = load().api;
  for (const [code, tag, is] of [["pt-BR", "pt-BR", true], ["pt-BR", "pt", true], ["pt-BR", "pt-PT", false], ["pt", "pt-PT", true], ["zh-Hans", "zh-Hant", false], ["zh", "zh-Hant", true], ["en", "de", false]]) {
    assert.equal(ownLanguage(code, tag), is, `${code} ${tag}`);
  }
});

test("what was marked to compare versions is taken away", () => {
  assert.equal(load({ storage: { "atlas-picks": { schema: 1, picks: ["mac"] } } }).window.localStorage.getItem("atlas-picks"), null);
});
