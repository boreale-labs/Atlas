// The rings of a game's ratings and the tiles of the platforms it is on.
import { LANG, S, STORE_NAMES, SVG, el, icon, num, storePage, t, ymd } from "./core.js";
import { calm } from "./home.js";
import { hueOf, toneOf } from "./media.js";

// A score out of 100 as a ring (a dasharray set by script, as the bars' widths: the CSP allows no style attribute).
// A ring says what it measures when pressed (a finger has no hover): its help under the rings.
function ringSvg(v) {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 36 36");
  svg.setAttribute("aria-hidden", "true");
  for (const cls of ["track", "arc"]) {
    const c = document.createElementNS(SVG, "circle");
    for (const [k, x] of [["cx", "18"], ["cy", "18"], ["r", "15.5"], ["class", cls]]) c.setAttribute(k, x);
    if (cls === "arc") { c.setAttribute("pathLength", "100"); c.setAttribute("stroke-dasharray", `${Math.max(2, Math.min(100, v))} 100`); }
    svg.append(c);
  }
  return svg;
}

// A small ring with no help, for a platform's tile (the renown there; its label is the tile's text).
export const miniRing = (v, label) => el("span", { class: `mini-ring ${toneOf(v)}`, role: "img", "aria-label": `${label}: ${v} / 100` }, ringSvg(v), el("b", { text: String(v), "aria-hidden": "true" }));

// A ring says what it is in its tooltip (the help), not in a text opened by a press.
export function ring(v, label, help) {
  const figure = el("b", { text: String(v), "aria-hidden": "true" });
  // The figure climbs to its value as the ring fills (not with reduced motion).
  if (!calm() && v > 0) {
    const t0 = performance.now();
    figure.textContent = "0";
    const tick = (now) => {
      const k = Math.min(1, (now - t0) / 800);
      figure.textContent = String(Math.round(v * (1 - (1 - k) ** 3)));
      if (k < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  return el("div", { class: `ring ${toneOf(v)}`, role: "img", "aria-label": `${label}: ${v} / 100`, title: help },
    ringSvg(v), figure, el("small", { text: label, "aria-hidden": "true" }));
}

// A sheet is drawn from one model, whether it is of a game on one platform or on several:
//   { name, id, qid, platforms: [{ p, id, release, upcoming, popular, reviews, rating, igdb_rating, steam,
//     gamepass, edition_of }], traits, similar: [[kind, ref, name, score]], editions: [[kind, ref, name]], links }
// (a similar game's kind is "u" for a game with a sheet of all its platforms, else its platform).
export const gameHref = (kind, ref) => (kind === "u" ? `#game/${encodeURIComponent(ref)}` : `#${kind}/game/${encodeURIComponent(ref)}`);
export const storeName = (p) => (p === "steam" ? "Steam" : STORE_NAMES[p] || S._names[p] || p);

// A platform's tile on a sheet: its short name large and faint behind it, with a computer or a console drawn
// beside, and a tint of its own (no brand's logo: the platforms' owners keep theirs).
export const SHORT = { switch: "Switch", steam: "Steam", gog: "GOG", xbox: "Xbox", ps4: "PS4", ps5: "PS5", ps3: "PS3", ps2: "PS2", ps1: "PS1",
  psp: "PSP", psv: "Vita", "3ds": "3DS", nds: "DS", wiiu: "Wii U", wii: "Wii", gamecube: "GameCube", n64: "N64", snes: "SNES", nes: "NES",
  "xbox-og": "Xbox", xbox360: "360", genesis: "Mega Drive", dreamcast: "Dreamcast", saturn: "Saturn", gb: "Game Boy", gbc: "GBC", gba: "GBA" };
export const PC = new Set(["steam", "gog", "dos", "amiga", "atarist", "c64", "msx", "zxspectrum", "amstradcpc", "apple2"]);
// Each platform's own colour, the one its machines and stores are known by (a colour, not a mark); a hue from
// the id for the others.
export const TINTS = { switch: "#e60012", "3ds": "#ce181e", nds: "#b8bcc6", wii: "#34bedd", wiiu: "#009ac7", gamecube: "#6a5acd",
  n64: "#2c9a3c", snes: "#8f7fd0", nes: "#e60012", fds: "#e8b400", gb: "#8bac0f", gbc: "#f5b60a", gba: "#5a4fcf",
  steam: "#1a9fff", gog: "#a649d6", xbox: "#107c10", "xbox-og": "#3fa535", xbox360: "#9bc848",
  ps1: "#b7b7b7", ps2: "#2d50c8", ps3: "#5a6e8c", ps4: "#0070d1", ps5: "#2f6ff0", psp: "#6d7c95", psv: "#1f63c6",
  genesis: "#0060a8", sms: "#e03a3e", gamegear: "#3a3d9c", saturn: "#4b5bb5", dreamcast: "#f26f22", segacd: "#2b6cc4",
  neogeo: "#d8a71d", turbografx16: "#ff6a13", atari2600: "#c8102e", colecovision: "#e4572e", c64: "#6c5eb5",
  amiga: "#ff5a1f", atarist: "#9a9a9a", msx: "#2f7ad8", zxspectrum: "#e8262e", amstradcpc: "#2fb34a", apple2: "#58b947",
  dos: "#00a6a6", "3do": "#d4af37", cdi: "#3b6fd1", arcade: "#ff3cac" };
function platTile(p, main, store) {
  const li = el("li", { class: "plat" }, el("span", { class: "wm", "aria-hidden": "true" },
    icon(PC.has(p) ? "i-d-pc" : "i-d-console"), el("b", { text: SHORT[p] || p.toUpperCase() })), main, store || null);
  li.style.setProperty("--tint", TINTS[p] || `hsl(${hueOf(p)} 60% 50%)`);
  return li;
}

// The time between two releases, in the visitor's language and the unit that reads best ("11 months").
export const dayOf = (n) => { const x = String(n); return Date.UTC(+x.slice(0, 4), +x.slice(4, 6) - 1, +x.slice(6, 8)) / 86400000; };
function gap(from, to) {
  const d = Math.round(dayOf(to) - dayOf(from));
  const [unit, n] = d < 60 ? ["day", d] : d < 730 ? ["month", Math.round(d / 30.4)] : ["year", Math.round(d / 36.5) / 10];
  return new Intl.NumberFormat(LANG, { style: "unit", unit, unitDisplay: "long", maximumFractionDigits: 1 }).format(n);
}

// The day each platform came out (its first machines or its store): a game's date before it is the game's, not the
// platform's (Wikidata says one first date for every machine when it names none), and is not shown there.
const LAUNCH = { steam: 20030912, gog: 20080908, xbox: 20131122, ps4: 20131115, ps5: 20201112, ps3: 20061111, ps2: 20000304,
  ps1: 19941203, psp: 20041212, psv: 20111217, "3ds": 20110226, nds: 20041121, wiiu: 20121118, wii: 20061119, gamecube: 20010914,
  n64: 19960623, snes: 19901121, nes: 19830715, "xbox-og": 20011115, xbox360: 20051122, genesis: 19881029, dreamcast: 19981127,
  saturn: 19941122, gb: 19890421, gbc: 19981121, gba: 20010621, switch: 20170303 };
export const shortName = (p) => SHORT[p] || S._names[p] || p;
// A game's day on a platform, 0 when it is the game's, from before the platform existed.
// A store's placeholder for a game not dated yet (the Microsoft Store's 9998-12-30) is no day either.
export const dayOn = (e) => { const d = e.release || e.upcoming; return d && d < 21000101 && !(LAUNCH[e.p] && d < LAUNCH[e.p]) ? d : 0; };
const todayNum = () => Number(new Date().toISOString().slice(0, 10).replace(/-/g, ""));
// PlayStation 4 and 5 with the same date and score are one tile (and one row of the dates): the PS4's entry.
export const joinedPlay = (es) => {
  const ps4 = es.find((e) => e.p === "ps4"), ps5 = es.find((e) => e.p === "ps5");
  const raw = (e) => e.release || e.upcoming || 0;
  return ps4 && ps5 && raw(ps4) === raw(ps5) && JSON.stringify(ps4.popular || null) === JSON.stringify(ps5.popular || null) ? ps4 : null;
};

// The "By platform" tiles, oldest release first (the game's story): the platform's own colour, its name, its renown as a
// small ring (said once, under the title), the release with how long after which platform, what is known of it
// (reviews, else the players' rating), what the platform adds (Game Pass, Steam Deck), the store's link with its word,
// and the one it is best known on said in words. PlayStation 4 and 5 with the same figures are one tile.
export function platformTiles(es) {
  // A date before the platform existed is the game's: left off the tile and out of the order and the "first".
  const when = dayOn;
  const ordered = [...es].sort((x, y) => (when(x) || 99999999) - (when(y) || 99999999) || ((y.popular || [0])[0] - (x.popular || [0])[0]));
  const ps5 = ordered.find((e) => e.p === "ps5");
  const joined = joinedPlay(es);
  const sorted = ordered.filter((e) => e !== joined);
  const days = sorted.map(when).filter(Boolean);
  const first = days.length ? Math.min(...days) : 0;
  // The first is said only when one platform alone has it (a tie says nothing).
  const firstOnes = sorted.filter((e) => when(e) === first);
  const dated = new Set(days).size > 1;
  const firstPlat = sorted.find((e) => when(e) === first);
  const top = es.filter((e) => e.popular).sort((x, y) => y.popular[0] - x.popular[0])[0];
  const several = es.filter((e) => e.popular).length > 1;
  return sorted.map((e) => {
    const day = when(e);
    const rev = e.reviews || e.rating;
    const name = e === ps5 && joined ? `${S._names.ps4 || "PlayStation 4"} · 5` : S._names[e.p] || e.p;
    const deck = e.tech && e.tech.deck >= 2 ? `Steam Deck · ${t(`x_deck_${e.tech.deck}`)}` : "";
    const isTop = top === e && several;
    const lines = [];
    lines.push(el("span", { class: "plat-name" }, el("span", { class: "badge plat-title", text: name }),
      isTop ? el("span", { class: "chip best-chip", title: t("x_best_platform"), text: `★ ${t("x_best_short")}` }) : null));
    // The store's reviews: the share of good ones large in the rings' colours, how many beside it, a thin bar. The
    // players' rating (IGDB's) is the game's, not the platform's: it is in the head's rings, not on every tile.
    const known = rev ? el("span", { class: "rev-line", title: t("x_reviews", { n: num(rev[0]), p: rev[1] }) },
      el("b", { class: `pct ${toneOf(rev[1])}`, text: `${num(rev[1])} %` }), el("span", { class: "dim", text: t("x_review_count", { n: num(rev[0]) }) }),
      el("span", { class: "bar wide", "aria-hidden": "true" }, el("i", { "data-w": String(rev[1]) }))) : null;
    if (day) {
      const later = dated && day > first && firstPlat ? el("span", { class: "chip gap", title: t("x_later", { d: gap(first, day) }),
        text: t("x_after", { d: gap(first, day), platform: shortName(firstPlat.p) }) }) : null;
      lines.push(el("span", { class: "plat-when" }, el("span", { class: "date", text: e.release && day === e.release && day <= todayNum() ? ymd(day) : t("x_coming", { date: ymd(day) }) }), later,
        dated && day === first && firstOnes.length === 1 ? el("span", { class: "chip first", text: t("x_first") }) : null, known));
    }
    const extras = [e.gamepass ? el("span", { class: "chip", text: "Game Pass" }) : null, deck ? el("span", { class: "chip", text: deck }) : null].filter(Boolean);
    // The reviews stand on the date's line; with no date they go with the extras.
    if ((known && !day) || extras.length) lines.push(el("span", { class: "plat-more" }, day ? null : known, ...extras));
    const main = el("div", { class: `plat-main${e.popular ? " has-ring" : ""}` }, e.popular ? miniRing(e.popular[0], t("x_score")) : null, ...lines);
    const shop = storePage(e) ? el("a", { class: "store", href: storePage(e), rel: "noreferrer noopener", referrerpolicy: "no-referrer", target: "_blank",
      title: t("x_open_store", { store: name }), "aria-label": t("x_open_store", { store: name }) }, el("span", { text: t("x_store") }), el("span", { "aria-hidden": "true", text: " ↗" })) : null;
    const li = platTile(e.p, main, shop);
    if (e === ps5 && joined) li.querySelector(".wm b").textContent = "PS4·5";
    if (isTop) li.classList.add("best");
    return li;
  });
}
