// The way from one game to another (pathfind.js), a series and its visitor (seriesnext.js), and a series found by its name
// (seriesfind.js). The games are made up.
import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";
import { findWay, pathGraph, sameWay, wear } from "../../site/assets/explore/pathfind.js";

// 0, 1, 2: a series; 2, 3: a studio's; 3 like 4, and 0 like 5 like 4; 6 alone.
const graph = pathGraph({ games: 7, series: [["Moss", "Q10", [0, 1, 2]]], studios: [["Fern Studio", [2, 3]]], notions: ["g:caves", "t:dark"], near: [[[5, 0]], [], [], [[4, 0, 1]], [[5, 1]], [], []] });

test("path: the lightest way, each game with what ties it to the one before", () => {
  const way = findWay(graph, 0, 3);
  assert.deepEqual(way.map((w) => w.star), [0, 2, 3]);
  assert.deepEqual(way.map((w) => w.by && w.by.kind), [null, "s", "d"]);
  assert.equal(way[1].by.id, "Q10");
  assert.deepEqual(findWay(graph, 4, 3)[1].by.what, ["g:caves", "t:dark"], "a tie said once goes both ways");
});

test("path: another way once the first is worn, the same when there is one only, none for a game tied to nothing", () => {
  const worn = new Map(), first = findWay(graph, 0, 4, worn);
  assert.deepEqual(first.map((w) => w.star), [0, 5, 4]);
  let next = first;
  for (let k = 0; k < 4 && sameWay(next, first); k++) { wear(worn, next); next = findWay(graph, 0, 4, worn); }
  assert.deepEqual(next.map((w) => w.star), [0, 2, 3, 4]);
  assert.equal(findWay(graph, 0, 6), null);
});

test("path: a game that is in no tie starts from those its sheet names", () => {
  assert.equal(findWay(graph, [[6, {}], [2, {}]], 3)[0].star, 2);
});

const GAMES = [
  { key: "steam/1", id: "Q1", name: "Moss", released: "2001", renown: 60, platforms: { steam: "1" } },
  { key: "steam/2", name: "Moss 2", released: "2004-05", renown: 70, platforms: { steam: "2", gog: "22" } },
  { key: "steam/3", name: "Moss Pinball", released: "2005", renown: 5, platforms: { steam: "3" } },
  { key: "steam/4", name: "Moss 3", released: "2008", renown: 50, platforms: { steam: "4" } },
  { key: "steam/5", name: "Moss Trilogy", released: "2010", renown: 80, bundle: true, platforms: { steam: "5" } },
  { key: "steam/6", id: "Q6", name: "Moss", released: "2020", renown: 65, remake_of: { id: "Q1", name: "Moss" }, platforms: { steam: "6" } },
  { key: "steam/7", name: "Moss 4", released: "2030-01-01", renown: 90, platforms: { steam: "7" } },
  { key: "steam/8", name: "Moss Online", renown: 60, platforms: { steam: "8" } }];
const after = (...keys) => { const { api } = load({ storage: { "atlas-library": { schema: 1, games: keys.map((k) => ({ k, s: "finished" })) } } }); const { g, kind } = api.nextOf(GAMES, "2026-12-25"); return [g && g.key, kind]; };

test("series: what comes next", () => {
  assert.deepEqual(after(), ["steam/2", "first"], "the best known that is out, not a bundle");
  assert.deepEqual(after("steam/1"), ["steam/2", "next"]);
  assert.deepEqual(after("gog/22"), ["steam/4", "next"], "kept by another of its platforms; the little-known one waits");
  assert.deepEqual(after("steam/1", "steam/2", "steam/4"), ["steam/3", "next"], "the remake of a finished game is not proposed");
  assert.deepEqual(after("steam/1", "steam/2", "steam/3", "steam/4"), [null, "over"]);
});

test("series: the ones begun, by how far", () => {
  const { api } = load({ storage: { "atlas-library": { schema: 1, games: [{ k: "steam/1", s: "finished" }, { k: "gog/9", s: "finished" }, { k: "steam/5", s: "owned" }] } } });
  const series = { Q1: ["steam/1", "steam/5", "steam/6"], Q2: ["steam/8 gog/9", "steam/7"], Q3: ["steam/5"], Q4: ["steam/1"] };
  assert.deepEqual(api.startedOf(series), [["Q2", 1, 2], ["Q1", 1, 3]]);
  assert.deepEqual(api.startedOf({ Q4: series.Q4 }, true), [["Q4", 1, 1]]);
});

test("series: found by the start of its words, the whole name first", () => {
  const { api } = load(), all = ["Amber Lantern", "Lantern", "The Moss"].map((name) => ({ name, folded: name.toLowerCase() })), names = (q) => api.seriesNamed(all, q).map((l) => l.name);
  assert.deepEqual(names("lantern"), ["Lantern", "Amber Lantern"]);
  assert.deepEqual(names("mos"), ["The Moss"]);
  assert.deepEqual(names("an"), []);
  assert.deepEqual(names("tern"), []);
});

test("series: the stars of its sky stay in it, left to right", () => {
  const { api } = load(), stars = api.placed(GAMES);
  assert.equal(stars.length, 7);
  assert.ok(stars.every((s, i) => s.x >= 5 && s.x <= 95 && s.y >= 20 && s.y <= 75 && (!i || s.x > stars[i - 1].x)));
});
