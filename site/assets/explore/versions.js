// Which version of a game to pick: what each store says of its own, side by side, on the game's sheet (sheetparts.js) and on
// its page (game.js). The visitor marks what matters to them; the versions that have it come first, on every game. Only
// what a source says is said: "not listed" is the store's silence on a thing it lists for others, "unknown" is Atlas's.
// This module stands alone (no core.js): the game's page has none of the explorer.

// Whether a game's language is the visitor's (tools/tech.py's matches()): the same language, and the same region or
// script unless one of the two names none ("pt" is "pt-BR" for the visitor, "zh-Hans" is not "zh-Hant").
export const sameLanguage = (code, tag) => {
  const a = code.split("-"), b = tag.split("-");
  return a[0] === b[0] && (a.length === 1 || b.length === 1 || a[1] === b[1]);
};

const DECK_WORDS = { 1: "unsupported", 2: "playable", 3: "verified" };
// A platform of a sheet (site_data.py) as g/<item>.json writes it: facts() of tools/game_pages.py, which this follows.
export function factsOf(e, name, release) {
  const x = e.tech || {}, [local, online] = x.play || [], rated = [e.reviews, e.rating].find((r) => r && r[0]);
  const together = { ...(typeof local === "number" ? { local: !!local } : {}), ...(typeof online === "number" ? { online: !!online } : {}) };
  return { id: e.p, name, release, renown: e.popular ? e.popular[0] : 0, players: rated ? { score: Math.round(rated[1]), reviews: rated[0] } : undefined,
    languages: x.langs, voices: x.voices, systems: x.os, steam_deck: DECK_WORDS[x.deck], multiplayer: Object.keys(together).length ? together : undefined,
    most_players: x.players, features: x.feat, subscriptions: e.p === "xbox" ? [e.gamepass ? "Game Pass" : "", e.eaplay ? "EA Play" : ""].filter(Boolean) : undefined };
}

const CONSOLES = ["xboxone", "xboxseries"], POCKET = ["switch", "switch2", "3ds", "nds", "psp", "psv", "gb", "gbc", "gba", "gamegear"];
// What a store's silence is a "not listed" of; on anything else it says nothing (many a game of the Microsoft Store has
// achievements and cloud saves its page does not list).
const LISTED = { steam: ["achievements", "cloud", "crossplay"], gog: ["achievements", "cloud"], xbox: ["crossplay"] };

// The versions to compare, the best known first, and those Atlas knows nothing of but that they exist. The Microsoft
// Store's entry speaks for the Xbox consoles the game is on.
export function versionsOf(platforms) {
  const shop = platforms.some((p) => p.id === "xbox"), consoles = platforms.filter((p) => CONSOLES.includes(p.id));
  const all = platforms.filter((p) => !(shop && CONSOLES.includes(p.id))).map((p) => {
    const days = (p.id === "xbox" && consoles.length ? consoles : [p]).map((x) => x.release).filter(Boolean).sort();
    return { ...p, year: (days[0] || "").slice(0, 4) };
  });
  const says = (p) => p.players || p.languages || p.systems || p.features || p.multiplayer;
  return { known: all.filter(says).sort((a, b) => (b.renown || 0) - (a.renown || 0)), silent: all.filter((p) => !says(p)) };
}

const HAS = {
  texts: (p, tag) => (!p.languages ? null : p.languages.some((l) => sameLanguage(l, tag)) ? true : p.id === "switch" ? null : false),       // (the Switch's list is the American shop's)
  voices: (p, tag) => (p.voices ? p.voices.some((l) => sameLanguage(l, tag)) : null),
  couch: (p) => (p.multiplayer && "local" in p.multiplayer ? p.multiplayer.local : null),
  online: (p) => (p.multiplayer && "online" in p.multiplayer ? p.multiplayer.online : null),
  handheld: (p) => (POCKET.includes(p.id) ? true : p.id === "steam" && p.steam_deck ? p.steam_deck !== "unsupported"
    : p.id === "xbox" && p.systems && !p.systems.includes("windows") ? false : null),
  mac: (p) => (p.systems ? p.systems.includes("mac") : POCKET.includes(p.id) ? false : null),
  linux: (p) => (p.systems ? p.systems.includes("linux") : POCKET.includes(p.id) ? false : null),
  sub: (p) => (p.subscriptions ? p.subscriptions.length > 0 : null),
  ...Object.fromEntries(["cloud", "crossplay", "achievements"].map((f) => [f, (p) => (p.features && p.features.includes(f) ? true : p.features && (LISTED[p.id] || []).includes(f) ? false : null)])),
};
export const ASKS = Object.keys(HAS);
export const answer = (ask, p, tag) => HAS[ask](p, tag);

// What the table shows for `picks`: the versions, those with the most of them first; the rows, a thing that tells the
// versions apart or that is asked; `same`, what they all have; `best`, the versions with the most of what is asked.
export function weigh(platforms, picks, tag) {
  const { known, silent } = versionsOf(platforms), asked = ASKS.filter((a) => picks.includes(a));
  const columns = known.map((p) => ({ p, n: asked.filter((a) => answer(a, p, tag)).length })).sort((a, b) => b.n - a.n);
  const rows = [], same = [];
  for (const ask of ASKS) {
    const said = columns.map(({ p }) => answer(ask, p, tag));
    if (asked.includes(ask) || (said.includes(true) && !said.every(Boolean))) rows.push({ ask, said, on: asked.includes(ask) });
    else if (said.every(Boolean)) same.push(ask);
  }
  const most = asked.length && columns.length ? columns[0].n : 0;
  return { columns, rows, same, silent, asked: asked.length, most, best: most ? columns.filter((c) => c.n === most).map((c) => c.p) : [] };
}

// What is marked stays in this browser: { schema, picks: ["texts", …] }. A newer `schema` reads as none and is never
// written over: the marks then hold for this visit, as when the browser keeps nothing.
const PICKS = "atlas-picks";
let marked = null;
function keptPicks() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(PICKS) || "null"); } catch (e) { /* none kept, or not ours */ }
  return raw && typeof raw === "object" ? raw : {};
}
export function picksNow() {
  const kept = keptPicks();
  return marked || (kept.schema === 1 && Array.isArray(kept.picks) ? kept.picks.filter((x) => typeof x === "string") : []);
}
export function pickVersionBy(ask) {
  const kept = keptPicks(), now = picksNow(), next = now.includes(ask) ? now.filter((x) => x !== ask) : [...now, ask];
  marked = next;
  if (kept.schema > 1) return;
  try { localStorage.setItem(PICKS, JSON.stringify({ ...kept, schema: 1, picks: next })); marked = null; } catch (e) { /* for this visit only */ }
}

export const node = (tag, attrs, ...inside) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) if (v !== null && v !== undefined && v !== false) e.setAttribute(k, v);
  e.append(...inside.flat().filter((x) => x !== null && x !== undefined && x !== ""));
  return e;
};
const NAMES = { steam: "Steam", gog: "GOG", xbox: "Xbox", switch: "Switch", ubisoft: "Ubisoft", battlenet: "Battle.net" };
const STAR_PATH = "M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.4L12 17.4l-5.8 3 1.1-6.4L2.6 9.4l6.5-.9z";
function star() {
  const [svg, path] = ["svg", "path"].map((x) => document.createElementNS("http://www.w3.org/2000/svg", x));
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  path.setAttribute("d", STAR_PATH);
  svg.append(path);
  return svg;
}

// The table and its words, in `box`, or false when there are not two versions to compare. `say(key, values)`: the texts;
// `tag`: the visitor's language; `owned`: the platforms they have the game on (library.js), said over their versions; `press`: whether the game has a critics' average, which is no version's own.
export function compareVersions(box, platforms, { say, tag, press, owned = () => [] }) {
  const count = versionsOf(platforms).known.length;
  if (count < 2) return false;
  const list = (names) => new Intl.ListFormat(tag, { type: "conjunction" }).format(names), short = (p) => NAMES[p.id] || p.name;
  const few = new Intl.NumberFormat(tag, { notation: "compact", maximumSignificantDigits: 3 }), nf = new Intl.NumberFormat(tag);
  const [own, region] = tag.split("-");
  let language = own;
  try { language = new Intl.DisplayNames([tag], { type: "language" }).of(["zh", "pt"].includes(own) && region ? tag : own); } catch (e) { /* its code */ }
  language = language.charAt(0).toLocaleUpperCase(tag) + language.slice(1);
  const label = { texts: say("x_vs_texts", { language }), voices: say("x_vs_voices", { language }), mac: "macOS", linux: "Linux",
    ...Object.fromEntries(["couch", "online", "handheld", "sub"].map((k) => [k, say(`x_vs_${k}`)])), ...Object.fromEntries(["cloud", "crossplay", "achievements"].map((k) => [k, say(`x_f_${k}`)])) };
  // A word under the mark, where the answer says more than yes.
  const more = (ask, p) => (ask === "sub" ? p.subscriptions.join(", ") : ask === "handheld" && p.id === "steam" ? "Steam Deck"
    : ["couch", "online"].includes(ask) && p.most_players && p.most_players[ask === "couch" ? "local" : "online"] ? `≤ ${nf.format(p.most_players[ask === "couch" ? "local" : "online"])}` : "");
  const mark = (ask, said, p) => {
    const [cls, sign, word] = said ? ["yes", "✓", "x_vs_yes"] : said === false ? ["no", "–", "x_vs_no"] : ["dunno", "?", "x_vs_unknown"];
    return [node("span", { class: cls, role: "img", "aria-label": say(word) }, sign), said && more(ask, p) ? node("small", {}, more(ask, p)) : null];
  };
  const said = node("p", { class: "vs-said", role: "status" }),
    // (the roles are said: on a phone the lines of a wide table are grids, which take them away)
    table = node("table", { role: "table", class: count > 3 ? `many n${count}` : null, "aria-label": say("x_vs_title") }), notes = node("div", { class: "vs-notes" });
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function draw() {
    const mine = owned(), has = (p) => mine.includes(p.id) || (p.id === "xbox" && CONSOLES.some((x) => mine.includes(x)));
    const w = weigh(platforms, picksNow(), tag), names = list(w.best.map(short)), won = (p) => w.best.includes(p);
    said.textContent = !w.asked ? say("x_vs_hint") : !w.most ? say("x_vs_none")
      : w.most === w.asked ? say("x_vs_full", { names }) : say("x_vs_part", { names, n: nf.format(w.most), all: nf.format(w.asked) });
    const cell = (p, ...inside) => node("td", { role: "cell", class: won(p) ? "won" : null, "data-v": p.id }, ...inside);
    table.replaceChildren(node("thead", { role: "rowgroup" }, node("tr", { role: "row" }, node("td", { role: "cell" }), ...w.columns.map(({ p, n }) => node("th", { scope: "col", role: "columnheader", class: won(p) ? "won" : null, "data-v": p.id },
      node("b", {}, short(p)), p.year ? node("small", {}, p.year) : null, has(p) ? node("span", { class: "vs-mine" }, `✓ ${say("x_vs_mine")}`) : null,
      w.asked ? node("span", { class: "vs-n", role: "img", "aria-label": say("x_vs_of", { n: nf.format(n), all: nf.format(w.asked) }) }, `${nf.format(n)}/${nf.format(w.asked)}`) : null)))),
    node("tbody", { role: "rowgroup" },
      w.columns.some(({ p }) => p.players) ? node("tr", { role: "row" }, node("th", { scope: "row", role: "rowheader" }, node("span", {}, say("x_players_rating"))), ...w.columns.map(({ p }) => cell(p, ...(p.players
        ? [node("b", {}, `${nf.format(p.players.score)}\u00a0%`), node("small", { title: say("x_review_count", { n: nf.format(p.players.reviews) }) }, few.format(p.players.reviews))] : mark("", null, p))))) : null,
      ...w.rows.map(({ ask, said: is, on }) => {
        const b = node("button", { type: "button", "aria-pressed": String(on), "data-ask": ask }, star(), node("span", {}, label[ask]));
        b.addEventListener("click", () => {
          pickVersionBy(ask);
          const was = new Map([...table.querySelectorAll("thead th")].map((th) => [th.dataset.v, th.offsetLeft]));
          draw();
          const again = table.querySelector(`[data-ask="${ask}"]`);
          if (again) again.focus({ preventScroll: true }); else table.querySelector("button")?.focus({ preventScroll: true });
          // A version that comes first is seen to go there.
          for (const c of still || !table.animate ? [] : table.querySelectorAll("[data-v]")) {
            const from = was.get(c.dataset.v) - c.offsetLeft;
            if (from) c.animate([{ transform: `translateX(${from}px)` }, { transform: "none" }], { duration: 420, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" });
          }
        });
        return node("tr", { role: "row" }, node("th", { scope: "row", role: "rowheader" }, b), ...w.columns.map(({ p }, i) => cell(p, ...mark(ask, is[i], p))));
      })));
    const all = (kind) => table.querySelector(`.${kind}`), sign = (kind, mark1, key) => (all(kind) ? node("span", {}, node("b", { "aria-hidden": "true" }, mark1), ` ${say(key)}`) : null);
    notes.replaceChildren(...[
      w.same.length ? node("p", {}, say("x_vs_same", { list: list(w.same.map((k) => label[k])) })) : null,
      w.silent.length ? node("p", {}, say("x_vs_silent", { names: list(w.silent.map((p) => p.name)) })) : null,
      press ? node("p", {}, say("x_vs_critics")) : null,
      node("p", { class: "vs-key" }, sign("no", "–", "x_vs_no"), sign("dunno", "?", "x_vs_unknown"))].filter(Boolean));
  }
  const again = () => { if (box.isConnected) draw(); else document.removeEventListener("atlas-library", again); };
  document.addEventListener("atlas-library", again);
  draw();
  box.append(said, node("div", { class: "vs-scroll" }, table), notes);
  return true;
}
