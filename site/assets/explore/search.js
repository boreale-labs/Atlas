// The search of every name of every platform, a game once: the sky's games (skydata.js), then the ones it does not have
// (x/all/names.json, tools/named.py), and the arrows that go through a list. The filters are the first page's.
import { leaveBrowse, restore } from "./browse.js";
import { browseHref, placeHref, searchHref } from "./asked.js";
import { sayBand } from "./band.js";
import { PLATFORMS, countGames, el, get, keyOf, more, num, results, search, sheet, t } from "./core.js";
import { namedCover } from "./land.js";
import { cover, tileOrigins } from "./media.js";
import { fits, near } from "./names.js";
import { gameHref, membersOf, namedOn } from "./platforms.js";
import { action, go, nothing, route, setStatus } from "./router.js";
import { choose, columnsFor, readEvery, readNames, readStars, sky } from "./skydata.js";
import { timeFigure } from "./skylength.js";
import { coverOf, hrefOf, nameAt, aboutOf } from "./starrow.js";
import { bars, figureOf, listed } from "./tiles.js";

// The names a platform keeps apart (x/<platform>/more.json, Steam's least known games): asked for only when the others gave
// few games, being as many as they are. [] on a platform that has none.
const FEW_FOUND = 12;
export async function moreNames(platform) {
  try { return (await get(`x/${platform}/lists.json`)).more ? await get(`x/${platform}/more.json`) : []; } catch (e) { return []; }
}


/* ---- The games that are no star. */
// { ref, name, key, pic, on (platforms), year, aka }, by name; and the other names of the stars, given to the sky.
let others = null, apart = {}, othersRead = null;
function readOthers() {
  othersRead = othersRead || Promise.all([get("x/all/names.json"), readStars()]).then(([d]) => {
    let i = -1;
    for (const [after, ...names] of d.stars) { i += after + 1; sky.aka[i] = names; }
    apart = d.apart;
    others = d.games.map(([ref, name, pic, on, year, ...aka]) => ({ ref, name, key: keyOf(name), pic, on: on.map((k) => d.platforms[k]), year, aka }));
  }).catch((e) => { othersRead = null; throw e; });
  return othersRead;
}
// Those of the names a platform keeps apart (Steam's least known) that are no game already listed.
const apartRead = new Map();
function readApart(platform) {
  if (!apartRead.has(platform)) {
    apartRead.set(platform, get(`x/${platform}/more.json`).then((names) => {
      const known = new Set(apart[platform]);
      return names.filter(([id]) => !known.has(id)).map(([id, name]) => ({ ref: `${platform}/${id}`, name, key: keyOf(name), pic: "", on: [platform], year: 0, aka: [] }));
    }).catch(() => { apartRead.delete(platform); return []; }));
  }
  return apartRead.get(platform);
}

/* ---- What is found: [star's number or one of the others, how well it answers], the best first. */
const yearsOf = (range) => range.map((d, k) => new Date((d + (k ? -20 : 20)) * 864e5).getUTCFullYear());
// The others have no genre nor length: none is listed when one is asked.
function among(games, { q, platform, genre, length, range }, close) {
  if (genre || length) return [];
  const words = keyOf(q), wanted = platform ? membersOf(platform) : null, years = range && yearsOf(range), out = [];
  for (const g of games) {
    if ((wanted && !g.on.some((p) => wanted.includes(p))) || (years && !(g.year >= years[0] && g.year <= years[1]))) continue;
    let fit = fits(words, g.key);
    if (fit === null && (g.aka.some((name) => fits(words, keyOf(name)) !== null) || (close && near(words, g.key)))) fit = -25;
    if (fit !== null) out.push([g, fit]);
  }
  return out;
}
async function findIn(state, close) {
  const stars = choose(state, close), { range } = state, at = sky.stars.at;
  const list = (range ? stars.rank.filter(([i]) => at[i] >= range[0] && at[i] <= range[1]) : stars.rank).concat(among(others || [], state, close));
  if (others && list.length < FEW_FOUND) {
    const wanted = Object.keys(apart).filter((p) => !state.platform || membersOf(state.platform).includes(p));
    if (!state.genre && !state.length && !range) for (const p of wanted) list.push(...among(await readApart(p), state, close));
  }
  return { stars, list: list.sort((a, b) => b[1] - a[1]).map(([g]) => g) };       // (a sort keeps the order of equals)
}

/* ---- The list. */
const MORE_ROWS = 60, NAMED = 4;          // rows at a time; platforms on a row
let hits = null, listing = null, shownNow = MORE_ROWS, askedLast = "", searches = 0;
function rowFor(g, state) {
  if (typeof g === "number") return listed(hrefOf(g), coverOf(g), nameAt(g), aboutOf(g, state, NAMED), state.length ? timeFigure(g) : figureOf("popular", sky.stars.renown[g]), g);
  const at = g.ref.indexOf("/"), [kind, id] = at < 0 ? ["u", g.ref] : [g.ref.slice(0, at), g.ref.slice(at + 1)], { named, more: rest } = namedOn(g.on, state.platform, NAMED);
  return listed(gameHref(kind, id), cover(tileOrigins(kind, id, g.pic), () => namedCover(g.ref, g.name)), g.name, [g.year || "", named.join(", ") + (rest ? ` + ${num(rest)}` : "")].filter(Boolean).join(" · "), null);
}
function drawHits(state, from = 0) {
  listing = state;
  const { list } = hits, rows = list.slice(from, shownNow).map((g) => rowFor(g, state));
  if (from) results.append(...rows); else results.replaceChildren(...rows);
  bars(results);
  more.hidden = list.length <= shownNow;
}
const nothingLeft = (state) => [
  state.genre || state.length || state.range ? action(t("x_clear"), searchHref(state.platform, state.q)) : null,
  state.platform ? action(t("x_empty_all"), searchHref("", state.q, state)) : null,
  action(t("x_empty_browse"), PLATFORMS.includes(state.platform) ? browseHref(state.platform) : placeHref("all"))];

// `state`: what is asked, as the head of the screen has it (band.js): the words, the platform or the family, the genre, the
// length, the years.
export async function findNames(state) {
  const mine = ++searches, { q, platform } = state;
  leaveBrowse();
  sheet.hidden = true;
  results.hidden = false;
  if (!q) { go(placeHref("all", state)); return; }
  if (/^[0-9a-f]{16}$/i.test(q) && PLATFORMS.includes("switch") && (!platform || platform === "switch")) { go(gameHref("switch", q.toUpperCase())); return; }
  if (platform === "steam" && /^\d+$/.test(q)) { go(gameHref("steam", q)); return; }
  if (askedLast !== location.hash) { shownNow = MORE_ROWS; askedLast = location.hash; }
  if (restore && restore.n > shownNow) shownNow = restore.n;
  setStatus(t("x_loading"));
  const every = Promise.all([readEvery(), readOthers()]), stale = () => mine !== searches || !route().view.startsWith("search");
  every.catch(() => {});
  await Promise.all([readStars(), readNames(0), columnsFor(state)]);
  if (stale()) return;
  // The best known answer at once, while the other names are read.
  if (!others) {
    hits = await findIn(state);
    if (stale()) return;
    if (hits.list.length) { drawHits(state); more.hidden = true; }
  }
  await every;
  if (stale()) return;
  let close = false;
  hits = await findIn(state);
  if (!hits.list.length && q.length > 3) { hits = await findIn(state, true); close = hits.list.length > 0; }
  if (stale()) return;
  drawHits(state);
  const n = hits.list.length;
  search.dataset.audienceFound = n;       // for boreale-site's umami.js: a search that found nothing
  sayBand(n ? countGames(n) : t("x_nothing"), 0, hits.stars);
  setStatus(close ? t("x_near", { n: num(n) }) : "");
  if (!n) nothing(nothingLeft(state));
}
more.addEventListener("click", () => {
  const { view } = route(), from = results.children.length;
  if (!hits || (view !== "search" && view !== "searchall")) return;
  shownNow += MORE_ROWS;
  drawHits(listing, from);
});

export function section(title, ...content) {
  return el("section", {}, el("h3", { text: title }), ...content);
}
// "/" goes to the search field, as on most sites with one (filterbar.js has its other keys).
document.addEventListener("keydown", (e) => {
  if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || e.target.closest("input, select, textarea, [contenteditable], dialog")) return;
  e.preventDefault();
  search.focus();
});
// In a list, the arrows move from one game to the next, by line and along it.
results.addEventListener("keydown", (e) => {
  const a = e.target.closest && e.target.closest("a");
  if (!a || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || !e.key.startsWith("Arrow")) return;
  const links = [...results.querySelectorAll(":scope > li > a")], i = links.indexOf(a);
  let to = null;
  if (e.key === "ArrowRight") to = links[i + 1];
  else if (e.key === "ArrowLeft") to = links[i - 1];
  else {
    // The nearest of the lines above or below: a list has several columns on a wide screen.
    const dir = e.key === "ArrowDown" ? 1 : -1, r = a.getBoundingClientRect();
    let best = Infinity;
    for (const l of links) {
      const q = l.getBoundingClientRect();
      if ((q.top - r.top) * dir <= 4) continue;
      const d = Math.abs(q.top - r.top) * 1000 + Math.abs(q.left - r.left);
      if (d < best) { best = d; to = l; }
    }
    if (!to && dir < 0) to = search;
  }
  if (!to) return;
  e.preventDefault();
  to.focus({ preventScroll: true });
  to.scrollIntoView({ block: "nearest", behavior: "auto" });
});
