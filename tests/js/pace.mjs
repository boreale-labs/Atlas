// What the explorer's sky costs a phone, held under a budget, on the built site served:
// SITE=http://localhost:8000 node tests/js/pace.mjs [chromium|webkit] [sky|peaks|words]
// Every look of the first page (skylooks.js) is held to the same.
// A runner has no graphics card, so its frames a second say little: they are printed, never judged. What is judged is
// the same everywhere, or has room to spare: what is loaded, what is kept in memory, the script's work in a frame, and
// that nothing is drawn when nobody looks or moves.
import * as engines from "playwright";
import { appendFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const SITE = (process.env.SITE || "http://localhost:8000").replace(/\/$/, ""), ENGINE = process.argv[2] || "chromium", LOOK = process.argv[3] || "sky", REPORT = process.env.PACE_REPORT === "only";
// Chromium's processor is slowed, for a phone some years old; WebKit has no such switch.
const SLOWER = ENGINE === "chromium" ? 6 : 1;
const BUDGET = {
  "first screen, KB gzipped": 760,
  "scene in memory, MB": 12,
  "script in a frame, ms (median)": SLOWER > 1 ? 6 : 4,
  "longest wait while loading, ms": 350,        // Chromium alone says it
  "drawings a second, left alone": 0,
  "endless animations, left alone": 0,
  "drawings a second, scrolled away": 0,
  "drawings a second, on a game's sheet": 0,
  "endless animations on a game's sheet": 0,
};

// In the page, before its scripts: every frame, drawing and long task is counted.
function watch() {
  const P = window.__pace = { frames: [], drawn: 0, long: [], calls: {} }, raf = window.requestAnimationFrame;
  window.requestAnimationFrame = (f) => raf.call(window, (now) => {
    const start = performance.now(), before = P.drawing;
    f(now);
    const at = P.frames.at(-1), draws = P.drawing - before, ms = performance.now() - start - draws;
    if (at && at.now === now) { at.ms += ms; at.draws += draws; } else P.frames.push({ now, ms, draws });
  });
  // The time in the canvases' own calls is apart: without a graphics card it is the processor that fills the pixels.
  P.drawing = 0;
  for (const kind of [WebGLRenderingContext, CanvasRenderingContext2D]) {
    for (const [name, { value }] of Object.entries(Object.getOwnPropertyDescriptors(kind.prototype))) {
      if (typeof value !== "function" || name === "constructor") continue;
      kind.prototype[name] = function (...a) {
        const start = performance.now(), out = value.apply(this, a), ms = performance.now() - start;
        P.drawing += ms;
        P.calls[name] = (P.calls[name] || 0) + ms;
        return out;
      };
    }
  }
  for (const [kind, name] of [[WebGLRenderingContext, "drawArrays"], [CanvasRenderingContext2D, "clearRect"]]) {
    const draw = kind.prototype[name];
    kind.prototype[name] = function (...a) { P.drawn++; return draw.apply(this, a); };
  }
  try { new PerformanceObserver((l) => P.long.push(...l.getEntries().map((e) => e.duration))).observe({ type: "longtask", buffered: true }); } catch (e) { /* not in WebKit */ }
  // Two fingers that open and close over the sky; made here, so that each frame has its move.
  P.pinch = (ms) => new Promise((done) => {
    const stage = document.getElementById("ks-stage"), r = stage.getBoundingClientRect(), start = performance.now();
    const fingers = (type, wide) => [-1, 1].forEach((side, k) => stage.dispatchEvent(new PointerEvent(type, { pointerId: k + 1, pointerType: "touch",
      isPrimary: !k, clientX: r.width / 2 + side * wide, clientY: r.top + r.height * 0.6, bubbles: true, cancelable: true })));
    fingers("pointerdown", 20);
    P.frames = []; P.calls = {};
    const step = () => {
      const p = (performance.now() - start) / ms;
      if (p >= 1) { fingers("pointercancel", 20); done(P.frames); return; }
      fingers("pointermove", 20 + 130 * (0.5 - 0.5 * Math.cos(p * Math.PI * 6)));
      window.requestAnimationFrame(step);
    };
    step();
  });
}
const at = (list, k) => [...list].sort((a, b) => a - b)[Math.floor((list.length - 1) * k)] || 0;

const browser = await engines[ENGINE].launch(), found = {}, told = {};
try {
  const context = await browser.newContext({ viewport: { width: 402, height: 760 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true, serviceWorkers: "block" });
  const page = await context.newPage(), sizes = [];
  if (SLOWER > 1) await (await context.newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: SLOWER });
  // Weighed as the site is served, whatever serves it here: text gzipped, fonts and pictures as they are.
  page.on("response", (r) => { if (r.url().startsWith(`${SITE}/`) && r.ok()) sizes.push(r.body().then((b) => (/\.(woff2|webp|png|jpg)$/.test(r.url()) ? b.length : gzipSync(b).length), () => 0)); });
  await page.addInitScript(watch);
  await page.addInitScript((look) => localStorage.setItem("atlas-look", look), LOOK);
  const drawings = async (ms = 2000) => {
    const before = await page.evaluate(() => window.__pace.drawn);
    await page.waitForTimeout(ms);
    return ((await page.evaluate(() => window.__pace.drawn)) - before) / (ms / 1000);
  };

  await page.goto(`${SITE}/fr/explore/`);
  await page.locator(".ks-stage.live").waitFor();
  await page.waitForTimeout(5000);
  if (await page.locator("#ks-stage").getAttribute("data-look") !== LOOK) throw new Error(`the look is not ${LOOK}`);
  found["first screen, KB gzipped"] = (await Promise.all(sizes)).reduce((a, v) => a + v, 0) / 1024;
  const long = await page.evaluate(() => window.__pace.long);
  if (SLOWER > 1) found["longest wait while loading, ms"] = Math.max(0, ...long);
  told["drawings a second, before it rests"] = await drawings();

  const frames = await page.evaluate(() => window.__pace.pinch(3000)), apart = frames.slice(1).map((f, i) => f.now - frames[i].now);
  found["script in a frame, ms (median)"] = at(frames.map((f) => f.ms), 0.5);
  told["script in a frame, ms (95 %)"] = at(frames.map((f) => f.ms), 0.95);
  told["canvas calls in a frame, ms (median)"] = at(frames.map((f) => f.draws), 0.5);
  for (const [name, ms] of Object.entries(await page.evaluate(() => window.__pace.calls)).sort((a, b) => b[1] - a[1]).slice(0, 4)) told[`of which ${name}, ms`] = ms / frames.length;
  told["frames a second, without a graphics card"] = 1000 / at(apart, 0.5);
  // The canvases, and the pieces that have a layer of their own, at the screen's pixels: four bytes each.
  found["scene in memory, MB"] = await page.evaluate(() => {
    const stage = document.getElementById("ks-stage"), { width, height } = stage.getBoundingClientRect(), ratio = window.devicePixelRatio;
    let bytes = 0;
    for (const c of document.querySelectorAll("#ks-scene canvas")) bytes += c.width * c.height * 4;
    for (const e of document.querySelectorAll("#ks-scene > :not(canvas)")) {
      if (!e.getClientRects().length) continue;                                   // not there at this size
      const under = parseFloat(getComputedStyle(e, "::after").height) || 0;       // the ground below the mountains
      bytes += (e.clientWidth || width) * ((e.clientHeight || height) + under) * ratio * ratio * 4;
    }
    return bytes / 1048576;
  });

  await page.evaluate(() => window.scrollTo(0, 1500));
  await page.waitForTimeout(2000);
  found["drawings a second, scrolled away"] = await drawings();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(23000);              // REST (sky.js) and some
  found["drawings a second, left alone"] = await drawings();
  found["endless animations, left alone"] = await page.evaluate(() => document.getElementById("ks-scene").getAnimations({ subtree: true }).filter((a) => a.playState === "running").length);
  await page.locator(".ks-row").first().click();
  await page.locator(".g-who h1").waitFor();
  await page.waitForTimeout(1500);
  found["drawings a second, on a game's sheet"] = await drawings();
  found["endless animations on a game's sheet"] = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running" && a.effect.getTiming().iterations === Infinity).length);
} finally {
  await browser.close();
}

const round = (v) => Math.round(v * 10) / 10, over = Object.entries(found).filter(([k, v]) => v > BUDGET[k]);
const lines = [`| ${LOOK}, ${ENGINE}${SLOWER > 1 ? `, ${SLOWER} times slower` : ""} | measured | budget |`, "|---|---|---|",
  ...Object.entries(found).map(([k, v]) => `| ${k} | ${round(v)} | ${BUDGET[k]}${v > BUDGET[k] ? " **over**" : ""} |`), ...Object.entries(told).map(([k, v]) => `| ${k} | ${round(v)} | |`)].join("\n");
console.log(lines);
if (process.env.PACE_JSON) appendFileSync(process.env.PACE_JSON, `${JSON.stringify({ look: LOOK, engine: ENGINE, found, budget: BUDGET, told })}\n`);
if (over.length && !REPORT) process.exit(1);
