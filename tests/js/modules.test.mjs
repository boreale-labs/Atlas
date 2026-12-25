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
