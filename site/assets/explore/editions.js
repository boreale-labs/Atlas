// A game's editions, under the comparison of its versions and in its look, on the game's sheet and on its page (game.js):
// what each has besides the game, a line a thing, a column an edition, where a store says it of two of them; the others in
// a list. The facts are tools/shelf.py's, the same in a sheet and in g/<item>.json. Stands alone, as versions.js does.
import { node } from "./versions.js";

const LINES = 8, ADDS = 6;
const lowered = (x) => x.toLocaleLowerCase("en");

// The editions a store tells the content of, side by side: { platform, columns: [{ e, on, n }], rows: [{ name, said }],
// same (what all have), all (how many things), whole (the edition that has everything the others have, or null) }, null
// when they are not two, or when nothing tells them apart.
export function sideBySide(editions, platform) {
  const told = editions.map((e) => ({ e, on: e.on.find((o) => o.platform === platform && o.adds) })).filter((c) => c.on);
  const sets = told.map((c) => new Set(c.on.adds.map(lowered))), things = new Map();
  for (const { on } of told) for (const a of on.adds) if (!things.has(lowered(a))) things.set(lowered(a), a);
  const all = [...things].map(([k, name]) => ({ name, said: sets.map((s) => s.has(k)) }));
  const rows = all.filter((r) => !r.said.every(Boolean)).map((r) => ({ ...r, n: r.said.filter(Boolean).length }));
  if (told.length < 2 || !rows.length) return null;
  // What most of them have first: the lines then go down like stairs.
  rows.sort((a, b) => b.n - a.n || a.said.indexOf(true) - b.said.indexOf(true));
  // A store's list may be cut at 40 (tools/relations.py): of one as long nothing is sure.
  const full = sets.findIndex((s) => s.size === things.size), cut = told.some((c) => c.on.adds.length >= 40);
  return { platform, columns: told.map((c, i) => ({ ...c, n: sets[i].size })), rows, same: all.filter((r) => r.said.every(Boolean)).map((r) => r.name),
    all: things.size, whole: full >= 0 && !cut && sets.filter((s) => s.size === things.size).length === 1 ? full : -1 };
}

export const editionHref = (x) => (x.platform ? `#${x.platform}/game/${encodeURIComponent(x.id)}` : `#game/${encodeURIComponent(x.id)}`);
const editionAt = (e) => editionHref(e.id ? { id: e.id } : { platform: e.on[0].platform, id: e.on[0].id });

// The section, in `box`, or false when the game has no edition to name. `say`, `tag`: as for the versions; `stores`: a
// platform's name; `link(address)`: an address of the explorer from here; `here`: "<platform>/<id>" of the sheet, when it is an edition's.
export function showEditions(box, editions, { say, tag, stores, link, here }) {
  if (!editions || !editions.length) return false;
  const list = (names) => new Intl.ListFormat(tag, { type: "conjunction" }).format(names), nf = new Intl.NumberFormat(tag);
  const few = new Intl.NumberFormat(tag, { notation: "compact", maximumSignificantDigits: 3 });
  const tables = [...new Set(editions.flatMap((e) => e.on.map((o) => o.platform)))].map((p) => sideBySide(editions, p)).filter(Boolean);
  const placed = new Set(tables.flatMap((x) => x.columns.map((c) => c.e))), isHere = (e) => e.on.some((o) => `${o.platform}/${o.id}` === here);
  const name = (e) => (isHere(e) ? node("b", { "aria-current": "page" }, e.label) : node("a", { href: link(editionAt(e)), title: e.name }, e.label));
  const rated = (o) => (o.players ? node("span", { title: say("x_review_count", { n: nf.format(o.players.reviews) }) }, `${nf.format(o.players.score)}\u00a0% (${few.format(o.players.reviews)})`) : null);
  box.append(node("h2", {}, say(tables.length ? "x_ed_which" : "x_editions")));

  for (const x of tables) {
    const count = x.columns.length, won = (i) => (i === x.whole ? "won" : null);
    const cells = ({ name: thing, said }) => node("tr", { role: "row" }, node("th", { scope: "row", role: "rowheader" }, thing), ...said.map((is, i) => node("td", { role: "cell", class: won(i) },
      node("span", { class: is ? "yes" : "no", role: "img", "aria-label": say(is ? "x_vs_yes" : "x_vs_no") }, is ? "✓" : "–"))));
    const body = node("tbody", { role: "rowgroup" }, ...x.rows.slice(0, LINES).map(cells)), rest = x.rows.slice(LINES);
    const table = node("table", { role: "table", class: count > 2 ? `many n${Math.min(count, 6)}` : null, "aria-label": say("x_ed_which") },
      node("thead", { role: "rowgroup" }, node("tr", { role: "row" }, node("td", { role: "cell" }), ...x.columns.map(({ e, on, n }, i) => node("th", { scope: "col", role: "columnheader", class: won(i) },
        name(e), on.release ? node("small", {}, on.release.slice(0, 4)) : null, on.players ? node("small", {}, rated(on)) : null,
        node("span", { class: "vs-n", role: "img", "aria-label": say("x_vs_of", { n: nf.format(n), all: nf.format(x.all) }) }, `${nf.format(n)}/${nf.format(x.all)}`))))), body);
    const more = rest.length ? node("button", { type: "button", class: "ed-more" }, say("x_ed_all_things", { n: nf.format(x.rows.length) })) : null;
    if (more) more.addEventListener("click", () => {
      body.append(...rest.map(cells));
      const next = body.rows[LINES].cells[0];
      next.tabIndex = -1;
      next.focus({ preventScroll: true });
      more.remove();
    });
    box.append(node("p", { class: "vs-said" }, say("x_ed_hint", { store: stores(x.platform) })), node("div", { class: "vs-scroll" }, table), more || "",
      node("div", { class: "vs-notes" }, x.whole >= 0 ? node("p", {}, say("x_ed_whole", { name: x.columns[x.whole].e.label })) : null,
        x.same.length ? node("p", {}, say("x_vs_same", { list: list(x.same) })) : null,
        node("p", { class: "vs-key" }, node("span", {}, node("b", { "aria-hidden": "true" }, "–"), ` ${say("x_vs_no")}`))));
  }

  // The things an edition adds, the first of them in view.
  const adds = (o) => (!o.adds.length ? node("p", {}, say("x_ed_nothing", { store: stores(o.platform) }))
    : node("ul", { class: "ed-adds" }, ...o.adds.slice(0, ADDS).map((a) => node("li", {}, a)),
      o.adds.length > ADDS ? node("li", { class: "rest" }, node("details", {}, node("summary", {}, `+\u00a0${nf.format(o.adds.length - ADDS)}`), list(o.adds.slice(ADDS)))) : null));
  const lone = editions.filter((e) => !placed.has(e) && !e.main);
  if (lone.length) {
    box.append(tables.length ? node("h3", {}, say("x_editions")) : "", node("ul", { class: "ed-list" }, ...lone.map((e) => {
      const said = e.on.find((o) => o.adds);
      return node("li", {}, name(e), node("p", { class: "ed-on" }, ...e.on.map((o) => node("span", {},
        o.store ? node("a", { href: o.store, rel: "noreferrer noopener", referrerpolicy: "no-referrer", "aria-label": say("x_open_store", { store: stores(o.platform) }) }, `${stores(o.platform)} ↗`) : stores(o.platform),
        o.release ? node("span", {}, o.release.slice(0, 4)) : null, rated(o)))), said ? adds(said) : null);
    })));
  }
  return true;
}
