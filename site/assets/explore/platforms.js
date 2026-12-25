// The platforms: their names, colours and dates, a game's address, and the small ring of a renown.
import { PLATFORMS, S, STORE_NAMES, SVG, el } from "./core.js";
import { toneOf } from "./media.js";

// A score out of 100 as a ring (a dasharray set by script, as the bars' widths: the CSP allows no style attribute).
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

// A sheet is drawn from one model, whether it is of a game on one platform or on several:
//   { name, id, qid, platforms: [{ p, id, release, upcoming, popular, reviews, rating, igdb_rating, steam,
//     gamepass, edition_of }], traits, similar: [[kind, ref, name, score]], shelf (tools/shelf.py), links,
//     also: [[platform or shop, kind, ref, name]] (tools/sky.py, elsewhere()) }
// (a similar game's kind is "u" for a game with a sheet of all its platforms, else its platform).
export const gameHref = (kind, ref) => (kind === "u" ? `#game/${encodeURIComponent(ref)}` : `#${kind}/game/${encodeURIComponent(ref)}`);
export const storeName = (p) => (p === "steam" ? "Steam" : STORE_NAMES[p] || S._names[p] || p);

// The families (tools/platforms.py): the PC's stores, a maker's consoles. What the first page's lists are asked by is one
// value, a platform's id or "family:<id>"; in the address, `platform=<id>` or `family=<id>`. "other" holds the machines
// of no family: a heading, not a choice.
export const FAMILIES = Object.entries(S._families || {}).map(([id, f]) => ({ id, ...f, value: id === "other" ? "" : `family:${id}` }));
const familyOf = (value) => (value ? FAMILIES.find((f) => f.value === value) : undefined);
// Several platforms asked at once ("my platforms") are one value too: their ids with a point between ("ps5.switch").
export const membersOf = (value) => { const f = familyOf(value); return f ? f.ids : value.split("."); };
const LISTED_IDS = new Set([...PLATFORMS, ...FAMILIES.flatMap((f) => f.ids)]);
export const isPlatform = (id) => LISTED_IDS.has(id);
// The value that asks for these platforms: none of them for all, one, a family when it is all of its, else the list.
export function asChoice(ids) {
  const own = [...new Set(ids.filter(isPlatform))].sort(), whole = own.length > 1 && FAMILIES.find((f) => f.value && f.ids.length === own.length && f.ids.every((p) => own.includes(p)));
  return whole ? whole.value : own.join(".");
}
export const askedAs = (value) => (familyOf(value) ? ["family", familyOf(value).id] : ["platform", value]);
// Its name where a platform is chosen: Xbox is the family's there, and the Microsoft Store's own line says which games.
export const choiceName = (value) => {
  const f = familyOf(value), several = !f && value.includes(".") ? value.split(".") : null;
  return !value ? "" : f ? f.name : several ? several.slice(0, 2).map(shortName).join(", ") + (several.length > 2 ? ` + ${several.length - 2}` : "") : value === "xbox" ? "Microsoft Store (Xbox)" : storeName(value);
};

// The platforms' short names.
export const SHORT = { switch: "Switch", switch2: "Switch 2", xboxone: "Xbox One", xboxseries: "Xbox Series", steam: "Steam", gog: "GOG", xbox: "Xbox", ps4: "PS4", ps5: "PS5", ps3: "PS3", ps2: "PS2", ps1: "PS1",
  psp: "PSP", psv: "Vita", "3ds": "3DS", nds: "DS", wiiu: "Wii U", wii: "Wii", gamecube: "GameCube", n64: "N64", snes: "SNES", nes: "NES",
  epic: "Epic", msstore: "Microsoft Store", eaplay: "EA Play", ubisoft: "Ubisoft", "xbox-og": "Xbox", xbox360: "360", genesis: "Mega Drive", dreamcast: "Dreamcast", saturn: "Saturn", gb: "Game Boy", gbc: "GBC", gba: "GBA" };
// Each platform's own colour, the one its machines and stores are known by (a colour, not a mark); a hue from
// the id for the others.
export const TINTS = { switch: "#e60012", switch2: "#ff5a4f", xboxone: "#2f8f2f", xboxseries: "#52b043", "3ds": "#ce181e", nds: "#b8bcc6", wii: "#34bedd", wiiu: "#009ac7", gamecube: "#6a5acd",
  n64: "#2c9a3c", snes: "#8f7fd0", nes: "#e60012", fds: "#e8b400", gb: "#8bac0f", gbc: "#f5b60a", gba: "#5a4fcf",
  steam: "#1a9fff", epic: "#8a8f98", msstore: "#00a4ef", eaplay: "#ff4747", ubisoft: "#7b61ff", battlenet: "#148eff", gog: "#a649d6", xbox: "#107c10", "xbox-og": "#3fa535", xbox360: "#9bc848",
  ps1: "#b7b7b7", ps2: "#2d50c8", ps3: "#5a6e8c", ps4: "#0070d1", ps5: "#2f6ff0", psp: "#6d7c95", psv: "#1f63c6",
  genesis: "#0060a8", sms: "#e03a3e", gamegear: "#3a3d9c", saturn: "#4b5bb5", dreamcast: "#f26f22", segacd: "#2b6cc4",
  neogeo: "#d8a71d", turbografx16: "#ff6a13", atari2600: "#c8102e", colecovision: "#e4572e", c64: "#6c5eb5",
  amiga: "#ff5a1f", atarist: "#9a9a9a", msx: "#2f7ad8", zxspectrum: "#e8262e", amstradcpc: "#2fb34a", apple2: "#58b947",
  dos: "#00a6a6", "3do": "#d4af37", cdi: "#3b6fd1", arcade: "#ff3cac" };
export const dayOf = (n) => { const x = String(n); return Date.UTC(+x.slice(0, 4), +x.slice(4, 6) - 1, +x.slice(6, 8)) / 86400000; };

// The day each platform came out (its first machines or its store): a game's date before it is the game's, not the
// platform's (Wikidata says one first date for every machine when it names none), and is not shown there.
const LAUNCH = { steam: 20030912, gog: 20080714, xbox: 20131122, ps4: 20131115, ps5: 20201112, ps3: 20061111, ps2: 20000304,
  ps1: 19941203, psp: 20041212, psv: 20111217, "3ds": 20110226, nds: 20041121, wiiu: 20121118, wii: 20061119, gamecube: 20010914,
  n64: 19960623, snes: 19901121, nes: 19830715, "xbox-og": 20011115, xbox360: 20051122, genesis: 19881029, dreamcast: 19981127,
  saturn: 19941122, gb: 19890421, gbc: 19981121, gba: 20010621, switch: 20170303, switch2: 20250605, xboxone: 20131122, xboxseries: 20201110 };
// A store whose list is known not to be whole (platforms.py's PARTIAL) says so where its games are listed.
export const isPartial = (p) => (S._partial || []).includes(p);
export const shortName = (p) => SHORT[p] || S._names[p] || p;
// A game's day on a platform, 0 when it is the game's, from before the platform existed.
// A store's placeholder for a game not dated yet (the Microsoft Store's 9998-12-30) is no day either.
export const dayOn = (e) => { const d = e.release || e.upcoming; return d && d < 21000101 && !(LAUNCH[e.p] && d < LAUNCH[e.p]) ? d : 0; };
// The Microsoft Store's entry of a game whose Xbox consoles have theirs: its date is one of theirs, and says not which.
export const storeOnly = (es) => (es.some((e) => e.p === "xboxone" || e.p === "xboxseries") ? es.find((e) => e.p === "xbox") : undefined);
// PlayStation 4 and 5 with the same date and score are one tile (and one row of the dates): the PS4's entry.
export const joinedPlay = (es) => {
  const ps4 = es.find((e) => e.p === "ps4"), ps5 = es.find((e) => e.p === "ps5");
  const raw = (e) => e.release || e.upcoming || 0;
  return ps4 && ps5 && raw(ps4) === raw(ps5) && JSON.stringify(ps4.popular || null) === JSON.stringify(ps5.popular || null) ? ps4 : null;
};

// Where a game is, for its line in a list: the platforms asked first ("" for none asked), all of them up to three, two
// and how many more past that (`most`: four and three, in a list with the room); of a family, up to four of its own. The Microsoft Store's Xbox is not said beside the
// console the game is on, unless it is what is asked.
export function namedOn(all, choice, most = 3) {
  const asked = choice ? membersOf(choice) : [];
  const said = asked.length !== 1 && all.some((p) => p === "xboxone" || p === "xboxseries") ? all.filter((p) => p !== "xbox") : all;
  const mine = said.filter((p) => asked.includes(p)), on = [...mine, ...said.filter((p) => !asked.includes(p))].map(shortName);
  const n = Math.max(on.length > most ? most - 1 : most, Math.min(4, mine.length));
  return { named: on.slice(0, n), more: Math.max(0, on.length - n) };
}
