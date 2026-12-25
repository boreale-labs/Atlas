// Loads the explorer (site/assets/explore/, ES modules) in jsdom and hands back the pure helpers it exposes
// (`window.__ATLAS_TEST__.api`, set at the foot of main.js when the tests ask for it).
// jsdom does not run module scripts, so the modules are joined into one script in the order the browser would
// evaluate them (each module after the ones it imports), `import` lines dropped and `export` keywords removed. Every
// name is declared once across the modules, so the joined script is the explorer as it was before it was split.
// (The real module graph is run by modules.test.mjs, and in a browser by the smoke test.)
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";

const DIR = fileURLToPath(new URL("../../site/assets/explore/", import.meta.url));
// A scene of the first page is asked for later (skyhome.js): it is not in the joined script.
const LATER = /\bimport\("\.\/([\w-]+\.js)"\)/g;
const IMPORT = /^import\s+(?:[^"']*?\sfrom\s+)?"\.\/([\w-]+\.js)";[ \t]*$/gm;

// The modules in evaluation order: depth first, a module's imports (in the order written) before the module.
// `later`: with the ones loaded on demand.
export function moduleOrder(entry = "main.js", later = false) {
  const seen = new Set(), order = [];
  const visit = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    const src = readFileSync(DIR + file, "utf8");
    for (const m of src.matchAll(IMPORT)) visit(m[1]);
    if (later) for (const m of src.matchAll(LATER)) visit(m[1]);
    order.push(file);
  };
  visit(entry);
  return order;
}

export function bundle() {
  const parts = moduleOrder().map((file) => readFileSync(DIR + file, "utf8")
    .replace(IMPORT, "")
    .replace(/^export (?=(?:async function|function|const|let|var)\b)/gm, ""));
  return `"use strict";\n(function () {\n${parts.join("\n")}\n})();`;
}

const SRC = bundle();
// The ones the script reaches into.
const INNER = {
  "x-layout": '<svg><use href=""/></svg>',
  "x-saved": "<ul></ul>",
  "x-menu": "<summary></summary>",
  "x-mini-plat": "<span></span>",
  "ks-platform": "<span></span>",
  "ks-genre": "<span></span>",
  "ks-years": "<span></span>",
  "ks-length": "<span></span>",
  "ks-fine": "<span></span>",
  "ks-panel": '<div></div><div class="ks-list"></div>',
};

// Every element the script looks up by id exists in the page, so the ids are read from the script itself.
const IDS = [...new Set([...Object.keys(INNER), ...[...SRC.matchAll(/(?:\$|getElementById)\("([\w-]+)"\)/g)].map((m) => m[1])])];
export function load({ platforms = ["switch", "steam", "gog"], hash = "", storage = {}, texts = {}, families = {} } = {}) {
  const strings = { ...texts, _platforms: Object.fromEntries(platforms.map((p) => [p, p])), _names: {}, _families: families };
  const body = IDS.filter((id) => id !== "x-strings").map((id) => (id === "ks-q" ? `<input id="${id}">` : `<div id="${id}">${INNER[id] || ""}</div>`)).join("")
    + '<a class="skip" href="#x-status"></a>';
  const dom = new JSDOM(`<!doctype html><html lang="en"><body data-root="">${body}<script id="x-strings" type="application/json">${JSON.stringify(strings)}</script></body></html>`,
    { url: `https://atlas.test/explore/${hash}`, runScripts: "outside-only", pretendToBeVisual: true });
  const w = dom.window;
  for (const [k, v] of Object.entries(storage)) w.localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v));
  // The data files are not there: every fetch fails, as an offline visit's would.
  w.fetch = () => Promise.reject(new Error("offline"));
  w.matchMedia = w.matchMedia || ((q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }));
  w.__ATLAS_TEST__ = {};
  const errors = [];
  w.addEventListener("error", (e) => errors.push(e.error || e.message));
  w.eval(SRC);
  // What comes out is copied into this realm's own arrays and objects, so deepStrictEqual compares them with ours.
  const api = Object.fromEntries(Object.entries(w.__ATLAS_TEST__.api || {}).map(([k, f]) => [k, (...a) => {
    const r = f(...a);
    const copy = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
    return r && typeof r.then === "function" ? r.then(copy) : copy(r);
  }]));
  return { window: w, api, errors };
}
