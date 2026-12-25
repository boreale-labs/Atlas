// A game's page (tools/game_pages.py), which is whole without this script: here its words and dates in the visitor's
// language, the search, the share, copy and calendar buttons.
import { drawHomebrew, homebrewRows } from "./explore/homebrew.js";
import { saveIcs } from "./explore/ics.js";
import { ownedOn } from "./explore/library.js";
import { parseLink } from "./explore/storelink.js";
import { showEditions } from "./explore/editions.js";
import { compareVersions } from "./explore/versions.js";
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
// The versions are compared from the game's data (g/<item>.json), in words the page has not in English either.
const vs = document.querySelector(".vs:not(.eds)"), eds = document.querySelector(".eds"), facts = (vs || eds) && fetch(`../${item}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
const { tag, folder, words, date, say } = await pageWords(root, undefined, !!(vs || eds));
if (folder) {
  document.documentElement.lang = tag;
  const nf = new Intl.NumberFormat(tag, { notation: "compact", maximumSignificantDigits: 3 });
  for (const e of all("[data-t]")) if (words[e.dataset.t]) e.textContent = say(e.dataset.t, { n: nf.format(Number(e.dataset.n || 0)) });
  for (const e of all("[data-hint]")) { e.placeholder = say("find_hint"); e.setAttribute("aria-label", say("find_hint")); }
  for (const e of all("[data-store]")) e.setAttribute("aria-label", say("x_open_store", { store: e.dataset.store }));
  for (const a of all("[data-sheet]")) a.setAttribute("href", `${root}${folder}explore/#game/${item}`);
  for (const a of all("[data-at]")) a.setAttribute("href", `${root}${folder}explore/${a.dataset.at}`);
  for (const a of all("[data-home]")) a.setAttribute("href", root + folder);
  for (const a of all("[data-in]")) a.setAttribute("href", root + folder + a.dataset.in);
}
// The homebrew's words are Bivouac's own, in the visitor's language: the page has them in English.
const hb = folder && document.querySelector("[data-hb]");
if (hb) fetch("../homebrew.json").then((r) => (r.ok ? r.json() : null)).then((doc) => drawHomebrew(hb, homebrewRows(doc, hb.dataset.hb.split(" ").map((x) => x.split(":")), tag, folder), say), () => {});
const data = await facts;
if (eds && data && data.schema === 1 && data.editions && words.x_ed_hint) {
  eds.replaceChildren();
  const known = new Map(data.platforms.map((p) => [p.id, p.name]));
  showEditions(eds, data.editions, { say, tag, stores: (p) => STORES[p] || known.get(p) || p, link: (at) => `${root}${folder}explore/${at}` });
}
if (vs && data && data.schema === 1 && words.x_vs_hint) {
  const plain = vs.querySelector("ul"), press = data.critics && data.critics.source !== "Metacritic";
  if (compareVersions(vs, data.platforms, { say, tag, press, owned: () => ownedOn([`u/${item}`, ...Object.entries(data.ids).flatMap(([p, ids]) => ids.map((id) => `${p}/${id}`))]) })) plain.remove();
}
// A day that was to come when the page was made may be out by now: the date alone is always right.
const today = new Date().toISOString().slice(0, 10);
for (const e of all("time")) {
  const iso = e.getAttribute("datetime"), text = date(iso);
  e.textContent = e.hasAttribute("data-soon") && iso > today.slice(0, iso.length) ? say("x_coming", { date: text }, "Coming {date}") : text;
}

document.querySelector(".gp-find").addEventListener("submit", (e) => {
  e.preventDefault();
  const q = e.target.elements.q.value.trim();
  if (parseLink(q)) location.href = `${root}${folder}open/?url=${encodeURIComponent(q)}`;
  else location.href = `${root}${folder}explore/${q ? `#all/search/${encodeURIComponent(q)}` : ""}`;
});

// A button that says it is done, then says what it does again.
function done(b, text) {
  const was = b.textContent;
  b.textContent = text;
  b.disabled = true;
  setTimeout(() => { b.textContent = was; b.disabled = false; }, 1800);
}
for (const b of all(".gp-copy")) {
  b.addEventListener("click", async () => {
    const code = b.previousElementSibling;
    try { await navigator.clipboard.writeText(code.textContent); done(b, say("use_copied", null, "Copied")); }
    catch (e) { getSelection().selectAllChildren(code); }
  });
}
const address = document.querySelector('link[rel="canonical"]').href;
for (const b of all("[data-share]")) {
  b.hidden = false;
  b.addEventListener("click", async () => {
    try {
      if (navigator.share) await navigator.share({ title: name, url: address });
      else { await navigator.clipboard.writeText(address); done(b, say("x_link_copied", null, "Link copied")); }
    } catch (e) { /* cancelled */ }
  });
}
for (const b of all("[data-ics]")) {
  b.hidden = b.dataset.ics < today;
  b.addEventListener("click", () => saveIcs(name, [{ day: b.dataset.ics, key: item, name, url: address }]));
}
