// The quiz's link and the day's games (site/assets/explore/quizcode.js), the figures of the sky's games (skystats.js).
import assert from "node:assert/strict";
import { test } from "node:test";
import { QUIZ_SCHEMA, dayRefs, decodeQuiz, encodeQuiz, pointsAt, quizDay, skyline, total } from "../../site/assets/explore/quizcode.js";
import { bestAndGems, byYear, eras, headline, topValues } from "../../site/assets/explore/skystats.js";

const REFS = ["Q279446", "steam/900010", "Q5", "wii/Q123", "Q136551000"];

test("a quiz comes back from its link as it was sent", () => {
  assert.deepEqual(decodeQuiz(encodeQuiz({ refs: REFS })), { day: 0, refs: REFS, points: null });
  const code = encodeQuiz({ day: 20812, refs: REFS, points: [5, 0, 3, 1, 4] });
  assert.match(code, /^[\w-]+$/, "it needs no escape in an address");
  assert.deepEqual(decodeQuiz(code), { day: 20812, refs: REFS, points: [5, 0, 3, 1, 4] });
});

test("what is no quiz reads as none", () => {
  const code = encodeQuiz({ refs: REFS }), bytes = Buffer.from(code, "base64url");
  const as = (change) => { const b = Buffer.from(bytes); change(b); return decodeQuiz(b.toString("base64url")); };
  assert.equal(as((b) => { b[0] = QUIZ_SCHEMA + 1; }), null, "a later schema");
  assert.equal(as((b) => { b[2] = 99; }), null, "too many games");
  assert.equal(decodeQuiz(bytes.subarray(0, 9).toString("base64url")), null, "cut short");
  for (const bad of ["", "%%%", "AQAA", encodeQuiz({ refs: ["Q1", "Q1"] }), encodeQuiz({ refs: ["steam/<b>/x"] })]) assert.equal(decodeQuiz(bad), null, bad);
  assert.equal(decodeQuiz(encodeQuiz({ refs: ["Q1"], points: [9] })).points, null, "points past the most are none");
  assert.deepEqual(decodeQuiz(`${encodeQuiz({ refs: ["Q1"], points: [5] })}AAAA`).refs, ["Q1"], "what a later version adds is left aside");
});

test("the day's games are the same for everyone, and hardly change with the data", () => {
  const pool = Array.from({ length: 400 }, (_, i) => `Q${i + 1}`), day = quizDay(Date.UTC(2026, 11, 25, 23, 59));
  const five = dayRefs(pool, day);
  assert.deepEqual(five, dayRefs(pool.slice().reverse(), day), "whatever their order");
  assert.equal(new Set(five).size, 5);
  assert.notDeepEqual(five, dayRefs(pool, day + 1));
  assert.deepEqual(dayRefs(pool.filter((r) => r !== five[2]), day).slice(0, 4), five.filter((r) => r !== five[2]), "one that leaves takes only its place");
});

test("the points", () => {
  assert.deepEqual([1, 2, 5, 9].map(pointsAt), [5, 4, 1, 1]);
  assert.equal(total([5, 0, 3]), 8);
  assert.equal(skyline([0, 5]), "▁█");
});

test("the figures of the games asked for", () => {
  const critics = [90, 0, 60, 95], renown = [80, 50, 40, 10], ids = [0, 1, 2, 3], mask = [1, 1, 0, 1], years = [1994, 0, 1996, 2030];
  assert.deepEqual(headline(ids, critics, renown), { games: 4, critics: { n: 3, mean: 81.7, hist: [0, 0, 0, 0, 0, 0, 1, 0, 0, 2] }, renown: { mean: 45 } });
  assert.equal(headline([], critics, renown).critics.mean, null);
  const { years: rows, byYear: tops } = byYear(ids, (i) => years[i], critics, 2026);
  assert.deepEqual(rows, [[1994, 1, 90], [1995, 0, null], [1996, 1, 60]], "a year with none is there; one without a date or to come is not");
  assert.deepEqual([...tops], [[1994, [0]], [1996, [2]]]);
  const values = [["a", 9], ["b", 2]];
  assert.deepEqual(topValues(values, [[0, 1, 3], [2, 3]], mask, critics), [["a", 3, 92.5], ["b", 1, 95]]);
  assert.deepEqual(topValues(values, [[0, 1, 3], [2, 3]], mask, critics, true), [["a", 3, 92.5]], "of a list cut short, only those no other can pass");
  assert.deepEqual(bestAndGems(ids, critics, renown).best, [0]);
});

test("what set a decade apart: the genres more common then than in all the years", () => {
  const n = 200, ids = Array.from({ length: n }, (_, i) => i), yearOf = (i) => (i < 100 ? 1995 : 2005), mask = ids.map(() => 1);
  const have = [ids.filter((i) => i < 60), ids, ids.filter((i) => i >= 100 && i % 2 === 0), [0]];
  assert.deepEqual(eras(ids, yearOf, [["racing"], ["action"], ["puzzle"], ["rare"]], have, mask, 2026), [[1990, 100, [["racing", 0.6, 2]]], [2000, 100, [["puzzle", 0.5, 2]]]]);
});
