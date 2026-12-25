// The explorer's modules (site/assets/explore/) as the browser links them: main.js reaches every module, imports every
// name from a module that exports it (the import fails otherwise), and draws a view without a script error. (explore.test.mjs runs the
// pure helpers on the modules joined into one script, because jsdom does not run module scripts.)
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { JSDOM } from "jsdom";
import { moduleOrder } from "./load.mjs";

const DIR = fileURLToPath(new URL("../../site/assets/explore/", import.meta.url));
const FILES = readdirSync(DIR).filter((f) => f.endsWith(".js")).sort();

test("every module is reached from main.js", () => {
  assert.deepEqual(moduleOrder("main.js", true).sort(), FILES);
});

test("no module grows past 450 lines", () => {
  for (const f of FILES) assert.ok(readFileSync(DIR + f, "utf8").split("\n").length <= 450, `${f} is past 450 lines: split it`);
});

test("main.js links and opens a view", async () => {
  const dom = new JSDOM('<!doctype html><html lang="en"><body data-root=""><script id="x-strings" type="application/json">{"_platforms":{"switch":"s"},"_names":{}}</script></body></html>',
    { url: "https://atlas.test/explore/#switch/popular", pretendToBeVisual: true });
  const w = dom.window;
  const ids = [...new Set(FILES.flatMap((f) => [...readFileSync(DIR + f, "utf8").matchAll(/(?:\$|getElementById)\("([\w-]+)"\)/g)].map((m) => m[1])).concat(["platform", "genre", "length", "years"].map((k) => `ks-${k}`)))];
  for (const id of ids) if (id !== "x-strings") w.document.body.insertAdjacentHTML("beforeend", id === "ks-q" ? `<input id="${id}">` : `<div id="${id}"><svg><use href=""/></svg><ul></ul><summary></summary><span></span></div>`);
  w.document.body.insertAdjacentHTML("beforeend", '<a class="skip" href="#x-status"></a>');
  w.fetch = () => Promise.reject(new Error("offline"));
  w.matchMedia = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} });
  const names = ["window", "document", "localStorage", "sessionStorage", "location", "history", "HTMLElement", "Node", "Event", "MutationObserver", "getComputedStyle", "requestAnimationFrame", "matchMedia", "fetch"];
  // The globals stay for the rest of this file (it runs in a process of its own): the views draw after the await.
  for (const n of names) Object.defineProperty(globalThis, n, { value: n === "window" ? w : w[n], configurable: true, writable: true });
  const errors = [];
  w.addEventListener("error", (e) => errors.push(e.error || e.message));
  await import(pathToFileURL(DIR + "main.js").href);
  await new Promise((r) => setTimeout(r, 100));
  assert.deepEqual(errors, []);
  assert.ok(w.document.getElementById("x-status"), "the page is there");
});

test("the releases: the week asked, the platforms and the genre, how many each platform has", async () => {
  const { mondayOf, isoDay, weekIn, releasesOn, perPlace } = await import(pathToFileURL(`${DIR}releases.js`).href);
  const day = (text) => Date.parse(`${text}T00:00:00Z`) / 864e5, from = day("2026-09-07"), to = day("2027-01-03"), today = day("2026-11-04");
  assert.equal(isoDay(mondayOf(today)), "2026-11-02");
  assert.equal(isoDay(mondayOf(day("2026-11-08"))), "2026-11-02");
  for (const [asked, monday] of [["", "2026-11-02"], ["2026-11-12", "2026-11-09"], ["2026-02-31x", "2026-11-02"], ["2026-13-45", "2026-11-02"], ["1999-01-01", "2026-09-07"], ["2040-01-01", "2026-12-28"]]) {
    assert.equal(isoDay(weekIn(asked, today, from, to)), monday, asked);
  }
  const all = [{ day: today, i: 0, on: ["steam", "gog"] }, { day: today, i: 1, on: ["switch"] }, { day: today + 2, i: 0, on: ["switch"] }];
  assert.deepEqual(releasesOn(all, ["switch"], null).map((r) => r.i), [1, 0]);
  assert.deepEqual(releasesOn(all, null, [1, 0]).map((r) => r.day - today), [0, 2]);
  const per = perPlace(all, [["family:pc", ["steam", "gog"]], ["steam.switch", ["steam", "switch"]]]);
  assert.deepEqual([...per].sort(), [["family:pc", 1], ["gog", 1], ["steam", 1], ["steam.switch", 2], ["switch", 2]]);
});

test("my devices: only the Bridge's page that was opened is heard, and only what it may say", async () => {
  const { devicesMessage } = await import(pathToFileURL(`${DIR}devices.js`).href);
  const page = {}, state = "n5Yw0Kq2Zr8Tb1Lx7cVd3f", url = "https://bridge.example.org", now = { url, page, state };
  const data = { schema: 1, lantern: "site-list", state, step: "kept", token: null, past: [], list: null };
  const read = (more = {}, event = {}) => devicesMessage({ origin: url, source: page, data: { ...data, ...more }, ...event }, now);
  assert.deepEqual(read(), { step: "kept", token: null, past: [], list: null });
  assert.deepEqual(read({ token: "b", past: ["a", 5], list: { schema: 9 }, later: 1 }), { step: "kept", token: "b", past: ["a"], list: { schema: 9 } });
  assert.deepEqual(read({ step: "done", token: "c" }), { step: "done", token: "c" });
  for (const more of [{ schema: 2 }, { lantern: "titles" }, { state: "x" }, { step: "keep" }, { token: 5 }, { token: "" }, { list: [] }, { list: "x" }, { step: "done", token: null }]) assert.equal(read(more), null, JSON.stringify(more));
  for (const event of [{ origin: "https://other.example.org" }, { source: {} }, { source: null }, { data: null }]) assert.equal(read({}, event), null, JSON.stringify(event));
});
