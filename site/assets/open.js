// open/ (site/open.html): a store's link or id, to the game's sheet. The address alone does it (`?steam=620`,
// `?url=<link>`): another site or an app links to a game with the id it has.
import { askedOf, linkHash, parseLink } from "./explore/storelink.js";

const box = document.querySelector(".opener"), form = box.querySelector("form"), said = box.querySelector(".opener-said");
const read = (path) => fetch(box.dataset.base + path).then((r) => { if (!r.ok) throw new Error(`${path}: ${r.status}`); return r.json(); });
async function open(game, replace) {
  said.textContent = "";
  try {
    const hash = game && await linkHash(game, read);
    if (!hash) { said.textContent = box.dataset.none; form.elements.q.focus(); return; }
    // Sent here by a link, a visitor who chose no language on the site gets the browser's, as on the home page.
    const site = window.boreale, theirs = replace && site && !site.lang && /^en/.test(document.documentElement.lang) && site.browser();
    const to = (theirs ? `${box.dataset.base}${theirs}/explore/` : box.dataset.explore) + hash;
    if (replace) location.replace(to); else location.href = to;
  } catch (e) { said.textContent = box.dataset.error; }
}
form.addEventListener("submit", (e) => { e.preventDefault(); if (form.elements.q.value.trim()) open(parseLink(form.elements.q.value)); });
const query = new URLSearchParams(location.search);
if ([...query.keys()].some((k) => !k.startsWith("utm_"))) {
  form.elements.q.value = query.get("url") || [...query.values()][0] || "";
  open(askedOf(query), true);
} else form.elements.q.focus();
