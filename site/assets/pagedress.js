// What the pages written once in English share (a game's, game.js; a series', series.js): their words, their links and
// their search in the visitor's language. `page`: what pageWords() gave.
import { parseLink } from "./explore/storelink.js";

export function dressPage(page, root) {
  const { tag, folder, words, say } = page, all = (q) => document.querySelectorAll(q);
  if (folder) {
    document.documentElement.lang = tag;
    const nf = new Intl.NumberFormat(tag, { notation: "compact", maximumSignificantDigits: 3 });
    for (const e of all("[data-t]")) if (words[e.dataset.t]) e.textContent = say(e.dataset.t, { n: nf.format(Number(e.dataset.n || 0)), p: e.dataset.p });
    for (const e of all("[data-hint]")) { e.placeholder = say("find_hint"); e.setAttribute("aria-label", say("find_hint")); }
    for (const e of all("[data-store]")) e.setAttribute("aria-label", `${say("x_store")}: ${say("x_open_store", { store: e.dataset.store })}`);
    for (const a of all("[data-at]")) a.setAttribute("href", `${root}${folder}explore/${a.dataset.at}`);
    for (const a of all("[data-home]")) a.setAttribute("href", root + folder);
    for (const a of all("[data-in]")) a.setAttribute("href", root + folder + a.dataset.in);
  }
  document.querySelector(".gp-find").addEventListener("submit", (e) => {
    e.preventDefault();
    const q = e.target.elements.q.value.trim();
    if (parseLink(q)) location.href = `${root}${folder}open/?url=${encodeURIComponent(q)}`;
    else location.href = `${root}${folder}explore/${q ? `#all/search/${encodeURIComponent(q)}` : ""}`;
  });
}
