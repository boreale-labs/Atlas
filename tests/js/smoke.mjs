// The explorer opened in a real browser on the built site (python3 tools/build_site.py build <data>, then served):
// its views open without a script error or a failed file of the site's own, and a favourite is kept, shared and read back.
// SITE=http://localhost:8000 node tests/js/smoke.mjs
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const SITE = (process.env.SITE || "http://localhost:8000").replace(/\/$/, "");
const ORIGIN = new URL(SITE).origin;
const ROUTES = ["explore/#switch/browse", "explore/#steam/search/portal", "explore/#all/search/portal", "explore/#steam/stats", "explore/#steam/play", "explore/#all/play", "fr/explore/#all/play?family=nintendo&genres=puzzle", "fr/explore/#all/stats?family=nintendo&years=1990-2009",
  "explore/#all/stats", "explore/#all/releases", "explore/#all/browse", "fr/explore/#all/browse?platform=steam.switch&modes=coop&sort=atlas", "fr/explore/#switch/browse?genres=puzzle", "fr/explore/#steam/browse?years=2010-2019&sort=year", "explore/#steam/favorites"];

// axe-core, pinned in package.json; the page's CSP refuses a script added to it, so the context ignores the CSP for it.
const AXE = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
// The pages that axe reads (WCAG 2.2 A and AA: names, contrasts, targets of 24 px at least) on a desktop and a phone.
const AXE_ROUTES = ["", "status/", "explore/", "explore/#steam/home", "explore/#steam/upcoming", "explore/#switch/browse", "explore/#switch/browse?genres=puzzle&themes=scifi", "explore/#all/browse", "explore/#all/browse?family=nintendo&modes=coop", "explore/#steam/search/portal", "explore/#steam/stats", "explore/#steam/favorites",
  "explore/#game/Q279446", "explore/#steam/game/620", "explore/#game/Q1", "g/Q279446/", "embed/?Q279446", "open/",
  "explore/#all/trending", "explore/#all/upcoming", "explore/#all/favorites", "explore/#all/play", "explore/#all/stats", "explore/#all/releases", "news/", "quiz/", "explore/#all/path?from=Q279446&to=Q17185964", "s/", "s/Q12393/"];

const problems = [];
const watch = (page, label) => {
  page.on("pageerror", (e) => problems.push(`${label}: script error: ${e.message}`));
  // The images come from the stores, which a runner may not reach: only the site's own files and scripts count.
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) problems.push(`${label}: console: ${m.text()}`); });
  page.on("response", (r) => { if (r.url().startsWith(ORIGIN) && r.status() >= 400) problems.push(`${label}: ${r.status()} ${r.url()}`); });
};

const browser = await chromium.launch();
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  watch(page, "page");

  for (const route of ROUTES) {
    await page.goto(`${SITE}/${route}`, { waitUntil: "networkidle" });
    await page.locator("#x-status").waitFor({ state: "attached" });
    if (!/favorites$/.test(route)) await page.locator(":is(#x-results .ks-row, #x-stats section, #x-play section, #x-releases .rel-weeks):visible").first().waitFor();
    assert.ok(await page.locator("body.x-band #ks-count").textContent(), `${route}: its title is over the scene`);
    assert.equal(await page.locator("#ks-q").isVisible(), true, `${route}: the search is there`);
  }

  // The sky (explore/ without an address): the scene opens, the search and the filters bring the list and the address with
  // them, and a sheet's way back finds the list as it was.
  const up = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  watch(up, "sky");
  await up.goto(`${SITE}/explore/`, { waitUntil: "networkidle" });
  await up.locator(".ks-stage.live").waitFor();
  const first = up.locator(".ks-row .name").first(), whole = await up.locator("#ks-count").textContent(), best = await first.textContent();
  await up.locator("#ks-q").fill(best);
  await up.waitForFunction((n) => document.getElementById("ks-count").textContent !== n, whole);
  assert.equal(await first.textContent(), best, "the search finds the game by its name");
  await up.keyboard.press("Escape");
  await up.locator("#ks-platform").click();
  // The platforms by family: a family is a choice, and so is each of its platforms, under its chevron.
  await up.locator(".ks-fam > button").first().click();
  assert.match(up.url(), /#all\/home\?family=pc$/, "the address keeps the family");
  const family = await up.locator("#ks-count").textContent();
  await up.locator("#ks-platform").click();
  await up.locator(".ks-fam .ks-open").first().click();
  await up.locator("#ks-fam-pc button").first().click();
  assert.match(up.url(), /#all\/home\?platform=[\w-]+$/, "the address keeps the platform");
  await up.waitForFunction((n) => document.getElementById("ks-count").textContent !== n, family);
  await up.locator("#ks-stage").focus();
  await up.keyboard.press("+");
  await up.waitForURL(/&years=\d{4}-\d{4}$/);
  const asked = up.url(), listed = await up.locator(".ks-row").count();
  await up.locator(".ks-row").nth(1).click();
  await up.locator(".g-who h1").waitFor();
  await up.goBack();
  await up.locator(".ks-row").first().waitFor();
  assert.equal(up.url(), asked, "back to what was asked");
  assert.equal(await up.locator(".ks-row").count(), listed, "and to its list");
  // The sky's places: each has its games and its address, by a click or the keyboard, and keeps the platform.
  await up.goto(`${SITE}/explore/#all/home?platform=steam`, { waitUntil: "networkidle" });
  for (const [place, view] of [["week", "trending"], ["soon", "upcoming"]]) {
    await up.locator(`.ks-places [data-place=${place}]`).focus();
    await up.keyboard.press("Enter");
    await up.waitForURL((url) => url.hash === `#all/${view}?platform=steam`);
    await up.locator(`.ks-row .ks-n.${place === "week" ? "up" : "when"}`).first().waitFor();
    assert.equal(await up.locator(".ks-places [aria-current]").getAttribute("data-place"), place, `${place} is the current place`);
  }
  assert.ok(await up.locator(".ks-group h3").count() > 0, "the games to come go by month");
  await up.goBack();
  await up.locator(".ks-row .ks-n.up").first().waitFor();
  await up.locator(".ks-places [data-place=mine]").click();
  await up.locator("#ks-none").waitFor();
  assert.equal(await up.locator(".ks-row").count(), 0, "no star of one's own yet, and it says how to have one");
  // Short games for tonight: one press, the address follows, each row says its time, and a game's sheet draws it.
  await up.goto(`${SITE}/explore/#all/home`, { waitUntil: "networkidle" });
  await up.locator("#ks-tonight", { hasText: "Short games for tonight" }).click();
  await up.waitForURL(/#all\/home\?length=evening$/);
  await up.locator("#ks-length.on").waitFor();
  assert.ok(await up.locator(".ks-row").count() > 0, "there are short games");
  assert.equal(await up.locator(".ks-row:not(:has(.ks-n.time))").count(), 0, "each says how long it takes");
  const tonight = await up.locator("#ks-live").textContent();
  await up.goto(`${SITE}/explore/#game/Q279446`);
  await up.locator(".tf .tf-land dd").first().waitFor();
  assert.equal(await up.locator(".tf .tf-land dd").count(), 3);
  assert.equal(await up.locator(".tf-by a[href^='https://www.igdb.com/games/']").count(), 1, "IGDB.com is credited, with a link");
  // Another look over the same games: chosen by its button, it keeps what is asked, and is there again at the next visit.
  await up.goto(`${SITE}/explore/#all/home?genre=puzzle`, { waitUntil: "networkidle" });
  await up.locator(".ks-stage.live").waitFor();
  // The count climbs from the short games' to its own: read once it is the one the page tells a screen reader, which is
  // said at once, however slow the machine.
  await up.waitForFunction((was) => {
    const now = document.getElementById("ks-count").textContent;
    return now !== was && now === document.getElementById("ks-live").textContent;
  }, tonight);
  const games = await up.locator("#ks-count").textContent();
  await up.locator("#ks-look").click();
  await up.locator(".ks-pick-look li:nth-child(2) button").click();
  await up.locator(".ks-stage.live[data-look=peaks]").waitFor();
  assert.equal(await up.locator("#ks-count").textContent(), games, "another look keeps the games asked");
  assert.match(up.url(), /#all\/home\?genre=puzzle$/, "and the address");
  await up.goto(`${SITE}/explore/`);
  await up.reload({ waitUntil: "networkidle" });
  await up.locator(".ks-stage.live[data-look=peaks]").waitFor();
  await up.waitForTimeout(4000);                 // the mountains are up
  // A press on a mountain asks for its platform, and one on the open sky for them all again.
  const { x, y, width } = await up.locator("#ks-stage").boundingBox(), foot = await up.locator("#ks-stage").evaluate((s) => s.clientHeight - 118);
  await up.mouse.click(x + width * 0.42, y + foot - 12);
  await up.waitForURL(/#all\/home\?platform=[\w-]+$/);
  await up.waitForTimeout(1500);
  await up.mouse.click(x + width * 0.3, y + foot * 0.45);
  await up.waitForURL((url) => !url.hash.includes("platform"));
  await up.locator("#ks-look").click();
  await up.locator(".ks-pick-look li:nth-child(1) button").click();
  await up.locator(".ks-stage.live[data-look=sky]").waitFor();
  // The sentence: its words are the filters, the address follows them, and the button just used keeps the focus.
  await up.goto(`${SITE}/explore/#all/home?genre=puzzle`);
  await up.locator("#ks-genre.on").waitFor();
  await up.locator("#ks-look").click();
  await up.locator(".ks-pick-look li:nth-child(3) button").click();
  await up.locator(".ks-stage.live[data-look=words] .ks-words").waitFor();
  assert.equal(await up.locator(".ks-words").textContent(), "I'm looking for a puzzle game from any year on any platform.");
  assert.deepEqual(await Promise.all(["platform", "genre", "years", "length"].map((k) => up.locator(`#ks-${k}`).isVisible())), [false, false, false, false], "the sentence stands for the filters' buttons");
  for (const [kind, name] of [["Platform", /Steam/], ["Year", /2010/]]) {
    await up.locator(`.ks-word[data-none=${kind}]`).click();
    if (kind === "Platform") await up.locator("[aria-controls=ks-fam-pc]").click();
    await up.locator(kind === "Platform" ? "#ks-fam-pc button" : ".ks-pick li button", { hasText: name }).first().click();
    await up.waitForFunction((k) => document.activeElement.matches(`.ks-word[data-none=${k}]`), kind);
  }
  assert.equal(await up.locator(".ks-words").textContent(), "I'm looking for a puzzle game from the 2010s on Steam.");
  assert.match(up.url(), /#all\/home\?platform=steam&genre=puzzle&years=2010-2019$/, "the address says the same");
  // The sentence says the length too, and it goes with the visitor to the platform's own list, with all the filters. Among the few games whose time tests/playtime.json has.
  await up.goto(`${SITE}/explore/#all/home?platform=steam&genre=puzzle&length=evening&years=2000-2009`);
  await up.waitForFunction(() => document.querySelector(".ks-words").textContent === "I'm looking for a puzzle game from the 2000s on Steam, to finish in one evening.");
  await up.locator("#ks-fine").click();
  await up.waitForURL(/#steam\/browse\?/);
  await up.locator("#x-results .ks-row").first().waitFor();
  assert.equal(await up.locator(".ks-words").textContent(), "I'm looking for a puzzle game from the 2000s on Steam, to finish in one evening.");
  await up.locator(".ks-word[data-none=Length]").click();
  await up.locator(".ks-pick li button").first().click();
  await up.waitForURL((url) => url.hash.startsWith("#steam/browse?") && !url.hash.includes("length"));
  assert.equal(await up.locator(".ks-words").textContent(), "I'm looking for a puzzle game from the 2000s on Steam.");
  await up.locator(".ks-places [data-place=all]").click();
  await up.goto(`${SITE}/explore/#all/home?platform=steam&genre=puzzle&years=2010-2019`);
  await up.locator(".ks-card").first().waitFor();
  assert.equal(await up.locator(".ks-card .name").first().textContent(), await up.locator(".ks-row .name").first().textContent(), "the best known answer stands first on the shore");
  await up.locator(".ks-card").first().click();
  await up.locator(".g-who h1").waitFor();
  await up.goBack();
  await up.locator(".ks-words").waitFor();
  await up.locator("#ks-look").click();
  await up.locator(".ks-pick-look li:nth-child(1) button").click();
  await up.locator(".ks-stage.live[data-look=sky]").waitFor();
  assert.equal(await up.locator(".ks-words, .ks-cards").count(), 0, "it leaves nothing behind");
  // Every other screen has the same scene as a band, the same places, search and filters: a platform chosen on one stays there.
  for (const view of ["stats", "play"]) {
    await up.locator(`.top a[href$="#all/${view}"]`).first().click();
    await up.locator(`body.x-band #x-${view}`).waitFor();
    assert.ok((await up.locator("#ks-stage").boundingBox()).height < 340, `the scene is a band over ${view}`);
    await up.locator("#ks-platform").click();
    const family = up.locator("[aria-controls=ks-fam-pc]");       // open when one of its platforms is the one asked
    if (await family.getAttribute("aria-expanded") === "false") await family.click();
    await up.locator("#ks-fam-pc button", { hasText: "Steam" }).first().click();
    await up.waitForURL((url) => (view === "stats" ? url.hash === "#steam/stats" : /^#all\/play\?platform=steam&quiz=[\w-]+$/.test(url.hash)));
  }
  // The releases: a week leads to another, the platform chosen stays, and a filter keeps the week.
  await up.locator('.top a[href$="#all/releases"]').first().click();
  await up.locator(".rel-weeks [aria-current]").waitFor();
  const weekShown = await up.locator(".rel-head strong").textContent();
  await up.locator(".rel-way[data-go=prev]").click();
  await up.waitForFunction((was) => document.querySelector(".rel-head strong").textContent !== was, weekShown);
  assert.match(up.url(), /#all\/releases\?week=\d{4}-\d\d-\d\d$/, "the address says the week");
  assert.equal(await up.evaluate(() => document.activeElement.dataset.go), "prev", "the button pressed keeps the focus");
  await up.locator("#ks-platform").click();
  await up.locator(".ks-fam > button").first().click();
  await up.waitForURL((url) => /^#all\/releases\?week=[\d-]+&family=pc$/.test(url.hash));
  await up.goto(`${SITE}/explore/#steam/stats`, { waitUntil: "networkidle" });
  await up.locator("#ks-q").fill("portal");
  await up.waitForURL((url) => url.hash === "#steam/search/portal");
  await up.locator("#x-results .ks-row").first().waitFor();
  await up.locator("#ks-platform").click();
  await up.locator(".ks-pick li button").first().click();
  await up.waitForURL((url) => url.hash === "#all/search/portal");
  // Every name, a game once: each row another sheet, its platforms on it; the filters stay with the words, and their lists
  // count what the words find.
  await up.locator("#x-results .ks-row[data-i]").first().waitFor();
  await up.waitForFunction(() => document.getElementById("x-status").textContent === "");
  const lines = await up.locator("#x-results > li > a").evaluateAll((all) => all.map((a) => a.getAttribute("href")));
  assert.equal(new Set(lines).size, lines.length, "a game has one line");
  assert.match(await up.locator("#x-results .ks-row small").first().textContent(), /, /, "with its platforms");
  await up.locator("#ks-genre").click();
  const kind = up.locator(".ks-pick li button").nth(1), told = +(await kind.locator("small").textContent()).replace(/\D/g, "");
  assert.ok(told > 0 && told <= lines.length, "a filter's list counts the games found");
  await kind.click();
  await up.waitForURL((url) => /^#all\/search\/portal\?genre=\w+$/.test(url.hash));
  await up.waitForFunction((n) => document.querySelectorAll("#x-results > li > a").length === n, told);
  await up.locator("#ks-platform").click();
  await up.locator("[aria-controls=ks-fam-nintendo]").waitFor();
  await up.keyboard.press("Escape");
  await up.goto(`${SITE}/explore/#all/search/portal?family=pc&years=2000-2009`);
  await up.waitForFunction(() => { const all = [...document.querySelectorAll("#x-results > li:not(.skeleton) small")]; return all.length && all.every((s) => /^200\d/.test(s.textContent)); });
  // The first page leads there with what is asked.
  await up.goto(`${SITE}/explore/#all/home?q=portal&genre=puzzle`);
  await up.locator("#ks-all[href='#all/search/portal?genre=puzzle']").waitFor();
  // An address of before the sky had it: a platform's lists are its places.
  for (const [old, now] of [["#switch/popular", "#all/home?platform=switch"], ["#steam/trending", "#all/trending?platform=steam"], ["#steam/upcoming", "#all/upcoming?platform=steam"]]) {
    await up.goto(`${SITE}/explore/${old}`);
    await up.waitForURL((url) => url.hash === now);
    await up.locator(".ks-row").first().waitFor();
  }
  // Every filter over every platform: each value narrows, of the platforms one is enough, and the filters of a platform's
  // list go along. The numbers told are the games there are.
  const listOf = () => up.evaluate(() => +document.getElementById("ks-count").textContent.replace(/\D/g, ""));
  const settled = (n) => up.waitForFunction((k) => +document.getElementById("ks-count").textContent.replace(/\D/g, "") === k, n);
  const boxOf = (kind, value) => up.locator(`#x-facets li:has(input[data-kind=${kind}])`, { hasText: value }).first();
  const toldBy = async (li) => +(await li.locator(".n").textContent()).replace(/\D/g, "");
  await up.goto(`${SITE}/explore/#steam/browse?genres=puzzle&modes=coop`);
  await up.locator("#x-results .ks-row").first().waitFor();
  await up.locator("#ks-platform").click();
  await up.locator(".ks-pick li button").first().click();
  await up.waitForURL((url) => url.hash === "#all/browse?genres=puzzle&modes=coop");
  await up.locator("#x-results .ks-row").first().waitFor();
  await up.waitForFunction(() => /\d/.test(document.getElementById("ks-count").textContent));
  const allThere = await listOf();
  await up.locator("#x-facets details:has(.ico use[href$='i-k-platform']) summary").click();
  const pc = boxOf("platform", "Steam"), told1 = await toldBy(pc);
  assert.ok(told1 > 0 && told1 <= allThere, "a platform's number is that of its games among those found");
  await pc.locator("input").check();
  await settled(told1);
  const more1 = await toldBy(boxOf("platform", "Nintendo Switch"));
  await boxOf("platform", "Nintendo Switch").locator("input").check();
  await up.waitForURL((url) => /platform=(steam\.switch|switch\.steam)/.test(url.hash));
  await up.waitForFunction((n) => +document.getElementById("ks-count").textContent.replace(/\D/g, "") >= n, told1);
  const both1 = await listOf();
  assert.ok(both1 >= Math.max(told1, more1) && both1 <= told1 + more1, "one of the two platforms is enough, a game on both counts once");
  // "My platforms": said once, one press after, and the address names them.
  await up.goto(`${SITE}/explore/#all/browse`);
  await up.locator(".chip.idea").first().waitFor();
  await up.locator("#ks-platform").click();
  await up.locator(".ks-own button").first().click();
  for (const p of ["switch", "steam"]) await up.locator(`.ks-mine input[value=${p}]`).check();
  await up.locator(".ks-done").click();
  await up.waitForURL((url) => /^#all\/browse\?platform=(steam\.switch|switch\.steam)$/.test(url.hash));
  await up.goto(`${SITE}/explore/#all/home`);
  await up.locator(".ks-row").first().waitFor();
  await up.locator("#ks-platform").click();
  await up.locator(".ks-own button").first().click();
  await up.waitForURL((url) => /^#all\/home\?platform=(steam\.switch|switch\.steam)$/.test(url.hash));
  await up.context().close();
  // On a phone the sky leaves the first screen to the games; nothing is wider than the window.
  for (const [width, height, look] of [[390, 664, "sky"], [320, 568, "sky"], [390, 664, "peaks"], [320, 568, "peaks"], [390, 664, "words"], [320, 568, "words"]]) {
    const small = await (await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true })).newPage();
    watch(small, `${look} ${width}`);
    await small.addInitScript((name) => localStorage.setItem("atlas-look", name), look);
    await small.goto(`${SITE}/fr/explore/`, { waitUntil: "networkidle" });
    const bar = (await small.locator(".bottombar:visible").boundingBox()).y, rows = await small.locator(".ks-row").evaluateAll((all) => all.slice(0, 5).map((r) => r.getBoundingClientRect().bottom));
    assert.ok(rows.filter((y) => y <= bar).length >= (height > 600 ? 3 : 1), `games on the first screen of ${width}x${height}: ${rows.map(Math.round)} over ${Math.round(bar)}`);
    assert.equal(await small.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0, `the ${look} are no wider than ${width}`);
    for (const place of ["week", "soon"]) {
      await small.locator(`.bottombar:visible [data-place=${place}]`).click();
      await small.locator(`.ks-row .ks-n.${place === "week" ? "up" : "when"}`).first().waitFor();
      assert.ok((await small.locator(".ks-row").first().boundingBox()).y < bar, `${place}: a game on the first screen of ${width}x${height}`);
      assert.equal(await small.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0, `${place} is no wider than ${width}`);
    }
    await small.context().close();
  }

  // The other screens on a phone, in each look: a game, or a figure, on the first screen, and nothing wider than the window.
  for (const [width, height, look] of [[390, 664, "sky"], [320, 568, "peaks"], [320, 568, "words"]]) {
    const small = await (await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true })).newPage();
    watch(small, `band ${look} ${width}`);
    await small.addInitScript((name) => localStorage.setItem("atlas-look", name), look);
    for (const route of ["#steam/browse", "#all/browse", "#steam/search/portal", "#steam/stats", "#all/stats", "#steam/play", "#all/releases"]) {
      await small.goto(`${SITE}/fr/explore/?${route.slice(1)}${route}`, { waitUntil: "networkidle" });   // a page of its own, not the one before with another address
      const bar = (await small.locator(".bottombar:visible").boundingBox()).y, content = small.locator(":is(#x-results .ks-row, .fig, .quiz header, .rel-weeks):visible").first();
      await content.waitFor();
      assert.ok((await content.boundingBox()).y < bar, `${route}: something of it on the first screen of ${width}x${height}, ${look}`);
      assert.equal(await small.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0, `${route} is no wider than ${width}, ${look}`);
    }
    await small.goto(`${SITE}/fr/explore/#steam/browse`, { waitUntil: "networkidle" });
    await small.locator("#ks-fine").click();
    await small.locator("#x-browse.open #x-filters-close").click();
    await small.locator("#x-browse.open").waitFor({ state: "detached" });
    await small.context().close();
  }

  // The project page's search opens every platform at once: the button says none.
  const fresh = await (await browser.newContext()).newPage();
  await fresh.goto(`${SITE}/`, { waitUntil: "networkidle" });
  await fresh.locator(".finder input").fill("portal");
  await fresh.locator(".finder button").click();
  await fresh.locator("#x-results li").first().waitFor();
  assert.equal(await fresh.locator("#ks-platform.on").count(), 0, "no platform is asked");
  await fresh.context().close();

  // Names and targets: every button and link of the explorer has a name (the hidden ones too), and axe finds nothing
  // against WCAG 2.2 AA (target size 24 px, contrast, names) on the pages of the site, wide and on a phone.
  await page.goto(`${SITE}/explore/#switch/browse`, { waitUntil: "networkidle" });
  const unnamed = await page.evaluate(() => [...document.querySelectorAll("button, [role=button], a[href], select, input:not([type=hidden])")]
    .filter((e) => !(e.getAttribute("aria-label") || e.getAttribute("aria-labelledby") || e.title || (e.textContent || "").trim() || (e.labels && e.labels.length)))
    .map((e) => e.outerHTML.slice(0, 100)));
  assert.deepEqual(unnamed, [], "every control has a name");
  for (const [width, height] of [[1280, 900], [390, 844]]) {
    const axed = await (await browser.newContext({ viewport: { width, height }, bypassCSP: true, reducedMotion: "reduce" })).newPage(); // no fade: a page half faded reads lighter than it is
    watch(axed, `axe ${width}`);
    for (const route of AXE_ROUTES) {
      await axed.goto(`${SITE}/${route}`, { waitUntil: "networkidle" });
      await axed.waitForTimeout(600);
      await axed.evaluate(AXE);
      const found = await axed.evaluate((tags) => window.axe.run(document, { runOnly: { type: "tag", values: tags } })
        .then((r) => r.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(", ")}`)), AXE_TAGS);
      assert.deepEqual(found, [], `axe ${width}px ${route || "/"}`);
    }
    await axed.evaluate(() => localStorage.setItem("atlas-look", "peaks"));
    await axed.goto(`${SITE}/explore/`);
    await axed.reload({ waitUntil: "networkidle" });
    await axed.locator(".ks-stage.live[data-look=peaks]").waitFor();
    await axed.locator("#ks-look").click();
    await axed.evaluate(AXE);
    const inPeaks = await axed.evaluate((tags) => window.axe.run(document, { runOnly: { type: "tag", values: tags } }).then((r) => r.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(", ")}`)), AXE_TAGS);
    assert.deepEqual(inPeaks, [], `axe ${width}px the mountains, their looks open`);
    await axed.evaluate(() => localStorage.setItem("atlas-look", "words"));
    await axed.reload({ waitUntil: "networkidle" });
    await axed.locator(".ks-stage.live[data-look=words] .ks-words").waitFor();
    await axed.evaluate(AXE);
    const inWords = await axed.evaluate((tags) => window.axe.run(document, { runOnly: { type: "tag", values: tags } }).then((r) => r.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(", ")}`)), AXE_TAGS);
    assert.deepEqual(inWords, [], `axe ${width}px the sentence`);
  }

  // A sheet, on a phone: the game fills the page and nothing is wider than the window, whatever the address it came by;
  // the platform's view keeps the sheet, the search is behind the menu, and the way back is one step.
  const phone = await (await browser.newContext({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true })).newPage();
  watch(phone, "phone sheet");
  await phone.goto(`${SITE}/explore/#steam/popular`, { waitUntil: "networkidle" });
  const [qid, game] = Object.entries(await (await phone.request.get(`${SITE}/x/u/0.json`)).json()).find(([, u]) => u.platforms.length > 1);
  await phone.goto(`${SITE}/explore/#${game.platforms[0].p}/game/${game.platforms[0].id}`, { waitUntil: "networkidle" });
  await phone.waitForURL((url) => url.href.endsWith(`#game/${qid}`), { timeout: 10000 });   // a platform's address goes to the game's one sheet
  await phone.locator(".g-who h1").waitFor();
  assert.equal(await phone.locator(".g-who h1").textContent(), game.name);
  assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0, "the sheet is no wider than a small phone");
  await phone.locator(".g-rel a:not([target])").first().click();
  await phone.locator(".g-rel a[aria-current]").waitFor();
  assert.match(phone.url(), new RegExp(`#game/${qid}\\?p=[\\w-]+$`), "one platform's view has its address");
  await phone.locator(".g-dots").click();
  await phone.locator(".g-tools .fab").first().click();
  assert.ok(await phone.locator("dialog[open] input").isVisible(), "the menu's search opens the palette");
  await phone.keyboard.press("Escape");
  await phone.locator(".g-back").click();
  await phone.locator(".ks-row, #x-results li").first().waitFor();
  await phone.goto(`${SITE}/explore/#game/Q1`, { waitUntil: "networkidle" });
  await phone.locator(".g-who h1", { hasText: "on the map" }).waitFor();
  assert.ok(await phone.locator(".g-back").isVisible(), "a game that is not there has its way back");
  await phone.context().close();

  // The quiz of the day, played to its end, then its link opened by someone else: the same games and the score to beat, and
  // the audience's count is told of neither.
  const player = await (await browser.newContext({ viewport: { width: 1280, height: 900 }, permissions: ["clipboard-read", "clipboard-write"] })).newPage(), quiz = player.locator(".quiz");
  watch(player, "the quiz");
  await player.goto(`${SITE}/explore/#all/play`, { waitUntil: "networkidle" });
  await quiz.locator("input").fill("portal 2");
  await quiz.locator("li[role=option]").first().waitFor();
  await player.keyboard.press("Enter");
  await quiz.locator(".q-tried li, .told").first().waitFor();
  await player.reload({ waitUntil: "networkidle" });
  assert.ok(await quiz.locator(".q-tried li, .q-peaks b").count(), "what was tried is still there");
  for (let game = 0; game < 5; game++) {
    for (let clue = 0; clue < 6 && !await quiz.locator(".told").count(); clue++) {
      const before = await quiz.locator(".clues li").count();
      await quiz.locator(".q-ask > button.compare").click();
      await player.waitForFunction((n) => document.querySelector(".told") || document.querySelectorAll(".quiz .clues li").length > n, before);
    }
    await quiz.locator(".told .primary").click();
    await player.waitForFunction(() => !document.querySelector(".quiz .told"));
  }
  assert.equal(await quiz.locator(".q-list li").count(), 5, "the five games are named at the end");
  await quiz.locator(".primary").click();
  await quiz.locator(".q-said:not(:empty)").waitFor();
  const sent = (await player.evaluate(() => navigator.clipboard.readText())).split("\n").pop(), code = sent.split("#")[1];
  assert.match(sent, /\/quiz\/#[\w-]{10,90}$/);
  const friend = await (await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "fr-FR" })).newPage();
  watch(friend, "a quiz sent");
  await friend.goto(sent);
  await friend.waitForURL((url) => url.pathname.endsWith("/fr/explore/") && url.hash === `#all/play?quiz=${code}`);
  await friend.locator(".q-dared").waitFor();
  const counted = await friend.evaluate(() => window.borealeSeen("event", { url: location.href, referrer: `${location.origin}/quiz/${location.hash}` }));
  assert.deepEqual([counted.url, counted.referrer], ["/fr/explore/#all/play", "/quiz/"], "the count is told the screen, not the quiz");
  for (const [hash, screen] of [["#all/home?q=lamp", "#all/home"], ["#switch/browse?genres=lamp", "#switch/browse"], ["#game/Q1?from=x", "#game/Q1"], ["#switch/game/0100ABCD00010000", "#switch/game/0100ABCD00010000"], ["#all/search/lamp", "#all/search"], ["#xbox-og/stats", "#xbox-og/stats"], ["#all/releases?week=2026-11-02&platform=switch", "#all/releases"], ["#lamp", ""], ["", ""]]) {
    await friend.evaluate((to) => history.replaceState(history.state, "", to || location.pathname), hash);
    assert.equal(await friend.evaluate(() => window.atlasSeen("event", { url: "/fr/explore/", referrer: "" }).url), `/fr/explore/${screen}`, `the count of ${hash}`);
  }
  await friend.goto(`${SITE}/explore/#all/play?quiz=AgAA`, { waitUntil: "networkidle" });
  await friend.locator(".quiz input").waitFor();
  await player.context().close();
  await friend.context().close();

  // A game's own page, on a small phone: its data beside it, in the visitor's language, and the way to its sheet. A store's
  // link opens the same game, from `open/` and pasted in the explorer; a game on one platform only has its address too.
  const visitor = await (await browser.newContext({ viewport: { width: 320, height: 640 }, locale: "fr-FR" })).newPage();
  watch(visitor, "a game's page");
  await visitor.goto(`${SITE}/g/Q279446/`, { waitUntil: "networkidle" });
  assert.equal(await visitor.locator("html").getAttribute("lang"), "fr", "a game's page speaks the visitor's language");
  assert.equal(await visitor.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0, "a game's page is no wider than a small phone");
  const data = await (await visitor.request.get(`${SITE}/g/Q279446.json`)).json();
  assert.equal(await visitor.locator("h1").textContent(), data.name);
  await visitor.goto(`${SITE}/open/?steam=${data.ids.steam[0]}`);
  await visitor.waitForURL(/\/fr\/explore\/#game\/Q279446$/, { timeout: 10000 });   // in the browser's language, chosen or not
  await visitor.goto(`${SITE}/open/?epic=no-such-game`, { waitUntil: "networkidle" });
  assert.match(visitor.url(), /open\/\?epic=no-such-game$/, "a link nobody knows stays where one is pasted");
  await visitor.goto(`${SITE}/explore/#all/search/${encodeURIComponent(data.platforms.find((p) => p.id === "steam").store)}`);
  await visitor.waitForURL(/#game\/Q279446$/, { timeout: 10000 });
  const alone = Object.entries(await (await visitor.request.get(`${SITE}/x/q/0.json`)).json())[0];
  await visitor.goto(`${SITE}/explore/#game/${alone[0]}`);
  await visitor.waitForURL(/#\w+\/game\//, { timeout: 10000 });
  await visitor.context().close();

  // Which version to pick: what is marked brings its versions first, is kept for the other games and on the game's own page.
  const compared = Object.entries(await (await page.request.get(`${SITE}/x/u/0.json`)).json()).filter(([, u]) => u.page && ["steam", "gog"].every((p) => u.platforms.some((e) => e.p === p && (e.tech || {}).os)));
  for (const [width, scheme] of [[1280, "light"], [320, "dark"]]) {
    const chooser = await (await browser.newContext({ viewport: { width, height: 800 }, bypassCSP: true, reducedMotion: "reduce", colorScheme: scheme })).newPage();
    watch(chooser, `versions ${width}`);
    await chooser.goto(`${SITE}/explore/#game/${compared[0][0]}`, { waitUntil: "networkidle" });
    const first = chooser.locator(".vs:not(.eds) tbody button").first(), asked = await first.getAttribute("data-ask");
    await first.focus();
    await chooser.keyboard.press("Enter");
    assert.equal(await chooser.evaluate(() => document.activeElement.dataset.ask), asked, "the focus stays on what was marked");
    assert.equal(await chooser.locator(`.vs [data-ask="${asked}"]`).getAttribute("aria-pressed"), "true");
    const counts = await chooser.locator(".vs:not(.eds) .vs-n").allTextContents();
    assert.deepEqual(counts, [...counts].sort().reverse(), "the versions that have it come first");
    const clean = async (where) => {
      await chooser.evaluate(AXE);
      assert.deepEqual(await chooser.evaluate((tags) => window.axe.run(document.querySelector(".vs:not(.eds)"), { runOnly: { type: "tag", values: tags } }).then((r) => r.violations.map((v) => v.id)), AXE_TAGS), [], `axe ${width}px ${where}`);
      assert.equal(await chooser.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0, `${where}: no wider than ${width}`);
    };
    await clean("the versions on a sheet");
    await chooser.goto(`${SITE}/g/${compared[1][0]}/`, { waitUntil: "networkidle" });
    assert.equal(await chooser.locator(`.vs [data-ask="${asked}"]`).getAttribute("aria-pressed"), "true", "asked of every game");
    await clean("the versions on a game's page");
    await chooser.context().close();
  }

  // Which edition to pick: side by side where a store tells them apart, each a link to its own sheet, on a sheet as on a
  // game's page; a bundle names its games; the search says the edition it found a game by.
  const shelves = [];
  for (let n = 0, all = (await (await page.request.get(`${SITE}/x/u/meta.json`)).json()).shards; n < all && shelves.length < 1; n++) {
    for (const [q, u] of Object.entries(await (await page.request.get(`${SITE}/x/u/${n}.json`)).json())) {
      const told = u.page ? ((u.shelf || {}).editions || []).flatMap((e) => e.on.filter((o) => o.adds && o.platform === "gog").map((o) => o.adds.length)) : [];
      if (new Set(told).size > 1) shelves.push([q, u]);
    }
  }
  if (shelves.length) {
    const [q, u] = shelves[0];
    for (const [width, scheme] of [[1280, "light"], [320, "dark"]]) {
      const shelf = await (await browser.newContext({ viewport: { width, height: 800 }, bypassCSP: true, reducedMotion: "reduce", colorScheme: scheme })).newPage();
      watch(shelf, `editions ${width}`);
      for (const at of [`explore/#game/${q}`, `g/${q}/`]) {
        await shelf.goto(`${SITE}/${at}`, { waitUntil: "networkidle" });
        assert.ok(await shelf.locator(".eds tbody tr").count(), `${at}: the editions side by side`);
        await shelf.evaluate(AXE);
        assert.deepEqual(await shelf.evaluate((tags) => window.axe.run(document.querySelector(".eds"), { runOnly: { type: "tag", values: tags } }).then((r) => r.violations.map((v) => v.id)), AXE_TAGS), [], `axe ${width}px the editions, ${at}`);
        assert.equal(await shelf.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0, `${at}: no wider than ${width}`);
      }
      const edition = shelf.locator(".eds thead a").first(), label = await edition.textContent();
      await edition.click();
      await shelf.waitForURL(/explore\/#/);
      await shelf.locator('.eds [aria-current="page"]', { hasText: label }).first().waitFor();
      await shelf.goto(`${SITE}/explore/#gog/search/${encodeURIComponent(`${u.name} ${label}`)}`, { waitUntil: "networkidle" });
      await shelf.locator("#x-results", { hasText: label }).waitFor();
      await shelf.context().close();
    }
  }

  // The game on one's own Bridge: a folded line until there is an address, which stays in this browser; then a plain link.
  const [bridged, onSwitch] = Object.entries(await (await page.request.get(`${SITE}/x/u/0.json`)).json()).find(([, u]) => u.platforms.some((e) => e.p === "switch"));
  for (const width of [1280, 320]) {
    const home = await (await browser.newContext({ viewport: { width, height: 800 }, bypassCSP: true, reducedMotion: "reduce" })).newPage(), asked = [];
    watch(home, `bridge ${width}`);
    home.on("request", (r) => asked.push(r.url()));
    await home.goto(`${SITE}/explore/#game/${bridged}`, { waitUntil: "networkidle" });
    assert.equal(await home.locator(".bridge form").isVisible(), false, "nothing is asked of who has no Bridge");
    await home.locator(".bridge summary").click();
    await home.locator(".bridge input").fill("http://bridge.example.org");
    await home.keyboard.press("Enter");
    assert.match(await home.locator(".bridge [role=alert]").textContent(), /https/, "http is refused, and why");
    await home.evaluate(AXE);
    const clean = () => home.evaluate((tags) => window.axe.run(document.querySelector(".bridge"), { runOnly: { type: "tag", values: tags } }).then((r) => r.violations.map((v) => v.id)), AXE_TAGS);
    assert.deepEqual(await clean(), [], `axe ${width}px the Bridge's address`);
    await home.locator(".bridge input").fill("bridge.example.org/account");
    await home.keyboard.press("Enter");
    const out = home.locator(".bridge a.go");
    const ids = onSwitch.platforms.find((e) => e.p === "switch");
    assert.equal(await out.getAttribute("href"), `https://bridge.example.org/.well-known/lantern-title?platform=switch&title_id=${[ids.id, ...(ids.regions || [])].join(",")}`);
    assert.deepEqual([await out.getAttribute("target"), await out.getAttribute("rel")], ["_blank", "noopener noreferrer"]);
    assert.ok(await out.evaluate((a) => a === document.activeElement), "the focus goes on to the link");
    assert.deepEqual(await clean(), [], `axe ${width}px the Bridge's button`);
    await home.reload({ waitUntil: "networkidle" });
    assert.equal(await home.locator(".bridge b").textContent(), "bridge.example.org", "the address is kept, and said");
    assert.equal(await home.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0, `no wider than ${width}`);
    assert.ok(!home.url().includes("bridge") && !asked.some((u) => u.includes("bridge.example.org")), "it is in no address and no request");

    // The list of its games: a page of the Bridge, made up here, sends it to this window; one that is closed says nothing.
    const has = [ids.id, "0100ABCD00020000"], sends = { value: false };
    await home.context().route("https://bridge.example.org/**", (route) => {
      const q = new URL(route.request().url()).searchParams;
      const message = { schema: 1, lantern: "titles", state: q.get("state"), platform: q.get("platform"), title_ids: has, complete: true };
      return route.fulfill({ contentType: "text/html", body: `<script>${sends.value ? `opener.postMessage({}, "*"); opener.postMessage(${JSON.stringify(message)}, ${JSON.stringify(q.get("origin"))});` : ""} close();</script>` });
    });
    const list = home.locator(".bridge [data-list]"), said = home.locator(".bridge .said");
    assert.equal(await home.locator(".bridge .here").count(), 0, "nothing is said of a server that sent no list");
    await list.click();
    await home.waitForFunction(() => document.querySelector(".bridge .said").textContent !== "");
    await home.waitForFunction(() => document.querySelector(".bridge .said").textContent === "");
    assert.equal(await home.locator(".bridge .here").count(), 0, "a page closed without a word changes nothing");
    sends.value = true;
    await list.click();
    await home.locator(".bridge .here").waitFor();
    assert.deepEqual((await home.evaluate(() => JSON.parse(localStorage.getItem("atlas-bridges")))).bridges[0].games.ids, has);
    assert.ok(await list.evaluate((b) => b === document.activeElement), "the focus stays on the list's button");
    assert.equal(await said.textContent(), "");
    await home.evaluate(AXE);
    assert.deepEqual(await clean(), [], `axe ${width}px a game that is there`);
    assert.equal(await home.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0, `the list, no wider than ${width}`);
    await home.reload({ waitUntil: "networkidle" });
    assert.ok(await home.locator(".bridge .here").isVisible(), "it is remembered");
    assert.ok(!home.url().includes("bridge") && !asked.some((u) => u.includes("bridge.example.org")), "still in no address and no request of the site");
    await home.locator(".bridge .list .quiet").last().click();
    assert.equal(await home.locator(".bridge .here").count(), 0);
    assert.deepEqual(await home.evaluate(() => JSON.parse(localStorage.getItem("atlas-bridges"))), { schema: 1, bridges: [{ url: "https://bridge.example.org" }] }, "the list is erased, the address stays");
    await list.click();
    await home.locator(".bridge .here").waitFor();
    await home.locator(".bridge .card > p .quiet").click();
    await home.locator(".bridge input").fill("https://other.example.org");
    await home.keyboard.press("Enter");
    assert.equal(await home.locator(".bridge .here").count(), 0, "another server's address does not take the list along");
    await home.locator(".bridge .card > p .quiet").click();
    await home.locator(".bridge .acts .quiet").last().click();
    assert.equal(await home.evaluate(() => localStorage.getItem("atlas-bridges")), null, "forgotten");
    await home.locator(".bridge summary").waitFor();
    await home.context().close();
  }

  // A favourite: from a game's sheet, kept across a reload, listed, shared, read back by someone else, removed.
  await page.goto(`${SITE}/explore/#switch/browse`, { waitUntil: "networkidle" });
  await page.locator("#x-results li a").first().click();
  await page.locator("#x-sheet button.fav").waitFor();
  await page.locator("#x-sheet button.fav").click();
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem("atlas-library")).games);
  assert.equal(kept.length, 1, "the heart keeps one favourite");

  await page.reload({ waitUntil: "networkidle" });
  await page.goto(`${SITE}/explore/#switch/favorites`, { waitUntil: "networkidle" });
  assert.equal(await page.locator("#x-results li.fav-item").count(), 1, "the favourite is listed after a reload");

  await page.evaluate(() => { navigator.share = undefined; window.__copied = ""; navigator.clipboard.writeText = async (s) => { window.__copied = s; }; });
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: ORIGIN });
  await page.getByRole("button", { name: /share/i }).first().click();
  await page.waitForFunction(() => window.__copied || false, null, { timeout: 5000 }).catch(() => {});
  const link = await page.evaluate(() => window.__copied || navigator.clipboard.readText());
  assert.match(link, /#all\/favorites\?share=[\w-]+$/, "the shared address carries the list");

  const other = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  watch(other, "shared");
  await other.goto(link.replace(/^https?:\/\/[^/]+/, ORIGIN), { waitUntil: "networkidle" });
  await other.locator(".ks-row").first().waitFor();
  assert.equal(await other.locator(".ks-row").count(), 1, "the shared list opens in the sky for someone else");
  await other.locator("#ks-acts button").click();
  await other.waitForURL((url) => url.hash === "#all/favorites");
  assert.equal(await other.evaluate(() => JSON.parse(localStorage.getItem("atlas-library")).games.length), 1, "and joins their own stars");
  // An address shared before the sky had it goes there too.
  await other.goto(`${SITE}/explore/#switch/favorites?share=!!not-a-list`, { waitUntil: "networkidle" });
  await other.waitForURL((url) => url.hash.startsWith("#all/favorites?share="));
  assert.equal(await other.locator(".ks-row").count(), 0, "a broken code lists nothing");

  // The visitor's own games: a list brought by a file and by a drop, seen in the sky, a state said on a sheet, a file saved.
  for (const viewport of [{ width: 1280, height: 900 }, { width: 375, height: 700 }]) {
    const own = await (await browser.newContext({ viewport, bypassCSP: true })).newPage(), wide = viewport.width > 900;
    watch(own, `library ${viewport.width}`);
    await own.goto(`${SITE}/explore/#all/favorites`, { waitUntil: "networkidle" });
    await own.locator("#ks-acts button").first().click();
    const list = JSON.stringify({ rgOwnedApps: [620, 400, 999999999], rgWishlist: [413150] });
    if (wide) await own.setInputFiles(".lib-box input[type=file]", { name: "userdata.json", mimeType: "application/json", buffer: Buffer.from(list) });
    else {
      await own.keyboard.press("Escape");
      await own.locator(".lib-box").waitFor({ state: "detached" });
      await own.evaluate((text) => { const d = new DataTransfer(); d.items.add(new File([text], "userdata.json")); document.body.dispatchEvent(new DragEvent("drop", { dataTransfer: d, bubbles: true, cancelable: true })); }, list);
    }
    await own.locator(".lib-count").waitFor();
    await own.addScriptTag({ content: AXE });
    const seen = await own.evaluate(async (tags) => (await window.axe.run(".lib-box", { runOnly: tags })).violations.map((v) => `${v.id}: ${v.nodes[0].target}`), AXE_TAGS);
    assert.deepEqual(seen, [], "the dialog reads well");
    await own.locator(".lib-acts .go").click();
    await own.locator(".ks-row").nth(2).waitFor();
    assert.deepEqual(await own.evaluate(() => JSON.parse(localStorage.getItem("atlas-library")).games.map((g) => g.s).sort()), ["owned", "owned", "wanted"]);
    assert.ok(await own.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "nothing wider than the screen");
    assert.deepEqual(await own.evaluate(async (tags) => (await window.axe.run("#ks-panel", { runOnly: tags })).violations.map((v) => `${v.id}: ${v.nodes[0].target}`), AXE_TAGS), [], "nor the place");
    await own.locator("#ks-parts button").last().click();
    await own.waitForURL((url) => url.hash === "#all/favorites?in=wanted");
    await own.locator(".ks-row").nth(1).waitFor({ state: "detached" });
    await own.locator(".ks-row").first().click();
    await own.locator(".g-keep").click();
    await own.locator('.lib-states button[aria-pressed="false"]').first().click();
    await own.keyboard.press("Escape");
    assert.ok(await own.evaluate(() => JSON.parse(localStorage.getItem("atlas-library")).games.some((g) => g.s === "playing")), "the sheet says it is being played");
    await own.goto(`${SITE}/explore/#all/favorites`);
    await own.locator("#ks-acts button").filter({ hasText: /import/i }).click();
    const [file] = await Promise.all([own.waitForEvent("download"), own.locator(".lib-copy .lib-acts button").first().click()]);
    const saved = JSON.parse(readFileSync(await file.path(), "utf8"));
    assert.deepEqual([saved.schema, saved.format, saved.games.length], [1, "atlas-library", 3]);
    await own.context().close();
  }

  // The same games on two devices, by the visitor's own Bridge (its page made up here, docs/site-lists.md of lantern-bridge):
  // nothing goes there before the press; both changed the list, and end with the same one; a page closed says so.
  const shelf = { list: null, version: 0 }, answers = { value: true };
  const device = async (viewport, games) => {
    const own = await (await browser.newContext({ viewport, bypassCSP: true, reducedMotion: "reduce" })).newPage(), asked = [];
    watch(own, `devices ${viewport.width}`);
    own.on("request", (r) => asked.push(r.url()));
    await own.context().route("https://bridge.example.org/**", (route) => {
      const url = new URL(route.request().url()), q = url.searchParams;
      if (url.pathname === "/keep") { shelf.list = route.request().postDataJSON(); return route.fulfill({ body: `v${++shelf.version}` }); }
      const past = Array.from({ length: Math.max(0, shelf.version - 1) }, (_, i) => `v${shelf.version - 1 - i}`);
      const talk = { schema: 1, lantern: "site-list", state: q.get("state") }, to = JSON.stringify(q.get("origin"));
      return route.fulfill({ contentType: "text/html", body: !answers.value || url.pathname !== "/account/site-list/open" ? "<script>close();</script>" : `<script>
        addEventListener("message", async ({ data }) => {
          if (data.step !== "keep" || data.token !== ${JSON.stringify(shelf.version ? `v${shelf.version}` : null)}) return;
          const token = await (await fetch("/keep", { method: "POST", body: JSON.stringify(data.list) })).text();
          opener.postMessage({ ...${JSON.stringify(talk)}, step: "done", token }, ${to}); close();
        });
        opener.postMessage(${JSON.stringify({ ...talk, step: "kept", token: shelf.version ? `v${shelf.version}` : null, past, list: shelf.list })}, ${to});
      </script>` });
    });
    await own.goto(`${SITE}/explore/#all/favorites`, { waitUntil: "networkidle" });
    if (games.length) await own.evaluate((list) => localStorage.setItem("atlas-library", JSON.stringify({ schema: 1, games: list, lists: [], copy: { n: 0 } })), games);
    await own.reload({ waitUntil: "networkidle" });
    const button = own.locator("#ks-acts button").filter({ hasText: /my devices/i }), said = own.locator(".lib-devices .said");
    const mine = () => own.evaluate(() => Object.fromEntries(JSON.parse(localStorage.getItem("atlas-library")).games.map((g) => [g.k, g.s])));
    const share = async () => { await button.click(); await own.locator(".lib-devices .go").click(); await own.locator(".toast").waitFor(); await own.locator(".lib-box").waitFor({ state: "detached" }); };
    const change = (edit) => own.evaluate(`(() => { const doc = JSON.parse(localStorage.getItem("atlas-library")); doc.games = (${edit})(doc.games); localStorage.setItem("atlas-library", JSON.stringify(doc)); })()`).then(() => own.reload({ waitUntil: "networkidle" }));
    const clean = async (what) => {
      await own.locator(".lib-devices .go").waitFor();
      await own.evaluate(AXE);
      assert.deepEqual(await own.evaluate((tags) => window.axe.run(".lib-box", { runOnly: tags }).then((r) => r.violations.map((v) => `${v.id}: ${v.nodes[0].target}`)), AXE_TAGS), [], `axe ${viewport.width}px ${what}`);
      assert.ok(await own.evaluate(() => { const b = document.querySelector(".lib-body"); return b.scrollWidth <= b.clientWidth; }), `${what}: no wider than ${viewport.width}`);
    };
    await button.click();
    await clean("the Bridge's address, asked");
    await own.locator(".lib-devices input").fill("bridge.example.org");
    await own.keyboard.press("Enter");
    await clean("the Bridge, never shared with");
    assert.ok(!asked.some((u) => u.includes("bridge.example.org")), "nothing is asked of the Bridge before the press");
    return { own, share, mine, change, clean, said, button };
  };
  const steam = (id, s) => ({ k: `steam/${id}`, name: `Game ${id}`, s, on: ["steam"] });
  const desk = await device({ width: 1280, height: 900 }, [steam(620, "owned"), steam(400, "owned")]);
  answers.value = false;
  await desk.own.locator(".lib-devices .go").click();
  await desk.own.waitForFunction(() => /closed/.test(document.querySelector(".lib-devices .said").textContent));
  assert.equal(shelf.version, 0, "a page closed keeps nothing");
  answers.value = true;
  await desk.own.keyboard.press("Escape");
  await desk.share();
  assert.deepEqual(shelf.list.games.map((g) => [g.key, g.status]), [["steam/620", "owned"], ["steam/400", "owned"]]);
  const pocket = await device({ width: 320, height: 640 }, []);
  await pocket.own.keyboard.press("Escape");
  await pocket.share();
  assert.deepEqual(await pocket.mine(), { "steam/620": "owned", "steam/400": "owned" }, "a device without a game takes them all");
  await pocket.change('(games) => games.filter((g) => g.k !== "steam/400")');
  await desk.change('(games) => games.map((g) => (g.k === "steam/620" ? { ...g, s: "finished" } : g))');
  await pocket.button.click();
  await pocket.clean("the Bridge, changes since");
  await pocket.own.keyboard.press("Escape");
  await pocket.share();
  await desk.share();
  assert.deepEqual(await desk.mine(), { "steam/620": "finished" }, "a game taken off on the phone goes from here, what was changed here stays");
  await pocket.share();
  assert.deepEqual(await pocket.mine(), { "steam/620": "finished" });
  await pocket.own.locator(".toast button").click();
  assert.deepEqual(await pocket.mine(), { "steam/620": "owned" }, "undone");
  assert.ok(!pocket.own.url().includes("bridge"), "the Bridge is in no address");
  for (const d of [desk, pocket]) await d.own.context().close();

  await page.locator("#x-results li.fav-item button, #x-results li.fav-item .remove").first().click();
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("atlas-library")).games.length), 0, "the favourite is removed");
} finally {
  await browser.close();
}

if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log("explorer smoke: ok");
