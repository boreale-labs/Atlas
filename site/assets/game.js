// A game's page (tools/game_pages.py), which is whole without this script: here its words and dates in the visitor's
// language, the search, the share, copy and calendar buttons.
import { drawHomebrew, homebrewRows } from "./explore/homebrew.js";
import { saveIcs } from "./explore/ics.js";
import { LIB_CHANGED, library, ownedOn } from "./explore/library.js";
import { showEditions } from "./explore/editions.js";
import { lengthView } from "./explore/length.js";
import { node } from "./explore/node.js";
import { dressPage } from "./pagedress.js";
import { pageWords } from "./pagewords.js";

// The codes to use the game elsewhere: its address, its card (embed/), its data. Made here, being buttons to copy: written
// on the page they were a tenth of what all the games' pages weigh.
function useCodes(url, title, item) {
  const site = new URL("../../", url).href, card = Object.assign(document.createElement("iframe"), { src: `${site}embed/?${item}`, width: "420", height: "200", title, loading: "lazy" });
  card.style.border = "0";
  const codes = [["gp_link", "Link", url], ["gp_card", "Card", card.outerHTML], ["gp_data", "Data", `${site}g/${item}.json`]];
  document.querySelector(".gp-use dl").replaceChildren(...codes.map(([key, english, code]) => {
    const row = document.createElement("div"), dt = document.createElement("dt"), dd = document.createElement("dd"), copy = document.createElement("button");
    dt.append(english);
    dt.dataset.t = key;
    dd.append(Object.assign(document.createElement("code"), { tabIndex: 0, textContent: code }), copy);
    Object.assign(copy, { type: "button", className: "gp-copy", textContent: "Copy" }).dataset.t = "use_copy";
    row.append(dt, dd);
    return row;
  }));
}

const STORES = { steam: "Steam", gog: "GOG", xbox: "Xbox" };
const root = "../../", { item, name } = document.body.dataset, all = (q) => document.querySelectorAll(q);
useCodes(document.querySelector('link[rel="canonical"]').href, name, item);
// The editions are compared from the game's data (g/<item>.json), in words the page has not in English either;
// a visitor with a library has their platforms marked from the same file.
const eds = document.querySelector(".eds"), facts = (eds || library().length > 0) && fetch(`../${item}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
const tf = document.querySelector("[data-tf]"), page = await pageWords(root, undefined, !!(eds || tf)), { tag, folder, words, date, say } = page;
dressPage(page, root);
for (const a of all("[data-sheet]")) a.setAttribute("href", `${root}${folder}explore/#game/${item}`);
// How long it takes: the drawing, in the place of the lines.
if (tf && words.x_tf_title) {
  const drawn = lengthView(tf.dataset.tf.split(",").map((v, i) => (i < 4 ? Number(v) : v)), say, tag);
  tf.querySelector("h2").textContent = say("x_tf_title");
  tf.replaceChildren(tf.querySelector("h2"), ...drawn);
}
// The homebrew's words are Bivouac's own, in the visitor's language: the page has them in English.
const hb = folder && document.querySelector("[data-hb]");
if (hb) fetch("../homebrew.json").then((r) => (r.ok ? r.json() : null)).then((doc) => drawHomebrew(hb, homebrewRows(doc, hb.dataset.hb.split(" ").map((x) => x.split(":")), tag, folder), say), () => {});
// The languages by their names, the visitor's own first.
for (const e of all("[data-langs]")) {
  const names = new Intl.DisplayNames([tag], { type: "language" }), own = tag.split("-")[0];
  e.textContent = e.dataset.langs.split(" ").sort((a, b) => (b.split("-")[0] === own) - (a.split("-")[0] === own)).map((code) => { try { return names.of(code); } catch (x) { return code; } }).join(", ");
}
// What a Switch 2 does not start as it is, with the system and the day it is known of.
const held = words.x_sw2_as_of && document.querySelector(".gp-sw2");
if (held) {
  const { day, firmware, system } = held.dataset, line = held.querySelector(".gp-held");
  line.textContent = say(line.dataset.key, { system }, line.textContent);
  held.querySelector(".gp-as-of span").textContent = say("x_sw2_as_of", { firmware, date: date(day) });
}
// The platforms the visitor has it on are marked as theirs.
const rows = [...all(".gp-where [data-on]")];
let keys = [`u/${item}`];
function markMine() {
  const mine = ownedOn(keys);
  for (const li of rows) {
    li.querySelector(".gp-mine")?.remove();
    if (li.dataset.on.split(" ").some((p) => mine.includes(p))) li.querySelector("b").append(node("small", { class: "gp-mine" }, ` ✓ ${say("x_where_mine", null, "yours")}`));
  }
}
if (rows.length > 1) {
  document.addEventListener(LIB_CHANGED, markMine);
  markMine();
}
const data = await facts;
// It may be kept by its id at a store, from the days it was on that one alone.
if (data && data.ids && rows.length > 1) {
  keys = keys.concat(Object.entries(data.ids).flatMap(([p, ids]) => ids.map((id) => `${p}/${id}`)));
  markMine();
}
if (eds && data && data.schema === 1 && data.editions && words.x_ed_hint) {
  eds.replaceChildren();
  const known = new Map(data.platforms.map((p) => [p.id, p.name]));
  showEditions(eds, data.editions, { say, tag, stores: (p) => STORES[p] || known.get(p) || p, link: (at) => `${root}${folder}explore/${at}` });
}
// A day that was to come when the page was made may be out by now: the date alone is always right.
const today = new Date().toISOString().slice(0, 10);
for (const e of all("time")) {
  const iso = e.getAttribute("datetime"), text = date(iso);
  e.textContent = e.hasAttribute("data-soon") && iso > today.slice(0, iso.length) ? say("x_coming", { date: text }, "Coming {date}") : text;
}

// A button that says it is done, then says what it does again.
function done(b, text) {
  const was = b.textContent;
  b.textContent = text;
  b.disabled = true;
  setTimeout(() => { b.textContent = was; b.disabled = false; }, 1800);
}
for (const b of all(".gp-copy")) {
  b.dataset.audience = "copy:id";
  b.hidden = false;
  b.addEventListener("click", async () => {
    const code = b.previousElementSibling;
    try { await navigator.clipboard.writeText(code.textContent); done(b, b.dataset.t === "x_tid_copy" ? say("x_tid_copied", null, "Copied") : say("use_copied", null, "Copied")); }
    catch (e) { getSelection().selectAllChildren(code); }
  });
}
const address = document.querySelector('link[rel="canonical"]').href;
for (const b of all("[data-share]")) {
  b.dataset.audience = "share:game";
  b.hidden = false;
  b.addEventListener("click", async () => {
    try {
      if (navigator.share) await navigator.share({ title: name, url: address });
      else { await navigator.clipboard.writeText(address); done(b, say("x_link_copied", null, "Link copied")); }
    } catch (e) { /* cancelled */ }
  });
}
for (const b of all("[data-ics]")) {
  b.dataset.audience = "calendar:game";
  b.hidden = b.dataset.ics < today;
  b.addEventListener("click", () => saveIcs(name, [{ day: b.dataset.ics, key: item, name, url: address }]));
}
