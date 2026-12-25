// The browse view: the facets, the sort, the pages, the active filters. Of one platform, whose files it reads here, or of
// all of them, of a family or of a few (skybrowse.js).
import { choiceIn, skyHref, yearsIn } from "./asked.js";
import { sayBand } from "./band.js";
import { closeFilters } from "./controls.js";
import { $, LANG, NOTION, WIDE, active, apply, el, facetBox, filtersTitle, fold, foot, get, icon, iconOf, labelOf, loadAll, more, num, panel, results, sheet, sortBox, t } from "./core.js";
import { saidLength } from "./length.js";
import { asChoice, askedAs, choiceName } from "./platforms.js";
import { action, go, nothing, route, setStatus } from "./router.js";
import { renderSaved } from "./show.js";
import { ANY, IDEAS, inSpan, platformsIn, sift, skySource } from "./skybrowse.js";
import { bars, figureOf, row } from "./tiles.js";

// Browsing: facets.json gives the menus, then the pages of games, best known
// first, a page at a time. Every filter narrows (a game must have all the
// values picked; of a platform, a length or a year, one of them); the rows are filtered here, in the browser.
const FACETS = ["platform", "genres", "themes", "modes", "perspectives", "styles", "moods", "gameplay", "content", "access", "series", "developers", "publishers", "tags", "length", "year"];
const SORTS = ["popular", "atlas", "trending", "critics", "year", "name"];
const STEP = 50;
const FEW = 6;           // the values a facet shows before its "See all"
export let B = null;            // what is loaded of the platform being browsed
export let V = null;            // the games the filters keep, and how they are shown
let limit = STEP;        // how many of them are listed
let last = "";           // the filters of the last view, to start again from a first screen when they change
export let lastBrowse = "";     // where a sheet's back link goes
export let restore = null;      // the trail of the list being shown again, to put it back as it was
export const setRestore = (v) => { restore = v; };
let run = 0;
const nameIn = (kind, value) => (kind === "platform" ? choiceName(value) : labelOf(kind, value));

// The filters, the sort and the menu belong to Browse alone (`.b-only`).
function browseUi(on) {
  panel.hidden = !on;
  for (const e of document.querySelectorAll(".b-only")) e.hidden = !on;
  if (!on) closeFilters(false);
}

export function leaveBrowse() {
  browseUi(false);
  more.hidden = true;
  active.hidden = true;
}

// The values picked, above the list: each one a link to the same view without it. Not the ones the bar's buttons say (one
// genre, one length, the years).
export function drawActive(b, v, view = "browse") {
  const items = [], said = ["platform", ...["genres", "length"].filter((kind) => v.found.filter(([k]) => k === kind).length === 1)];
  for (const [kind, n] of v.found) {
    if (said.includes(kind)) continue;
    const value = b.f.facets[kind][n][0], name = labelOf(kind, value);
    const params = new URLSearchParams(v.query);
    const rest = params.getAll(kind).filter((x) => x !== value);
    params.delete(kind);
    for (const x of rest) params.append(kind, x);
    items.push(el("a", { class: "chip on", href: hashOf(b.platform, params, view), "aria-label": t("x_remove_filter", { name }) },
      iconOf(kind, value), el("span", { text: name }), el("span", { class: "x", "aria-hidden": "true", text: "×" })));
  }
  if (v.found.length + (v.span ? 1 : 0) > 1 || v.unknown) items.push(el("a", { class: "clear", href: hashOf(b.platform, new URLSearchParams(v.how !== "popular" ? [["sort", v.how]] : []), view), text: t("x_clear") }));
  if (view === "browse" && b.sky && !items.length && !v.found.some(([k]) => k !== "platform") && !v.span) items.push(...ideas(b, v));
  active.replaceChildren(...items);
  active.hidden = !items.length;
}

// Nothing picked yet, over every platform: a few questions to start from, for the platforms asked.
function ideas(b, v) {
  return [el("span", { class: "dim", text: t("x_idea") }), ...IDEAS.filter(([, , asks]) => Object.keys(asks).every(b.has)).map(([key, ico, asks]) => {
    const params = new URLSearchParams(v.query);
    for (const [kind, value] of Object.entries(asks)) params.set(kind, value);
    return el("a", { class: "chip idea", href: hashOf(b.platform, params) }, icon(ico), t(key));
  })];
}

async function browseState(platform) {
  if (B && B.platform === platform) return B;
  if (platform === "all") {
    const b = await skySource();
    B = b;
    buildFacets(b);
    return b;
  }
  const f = await get(`x/${platform}/facets.json`);
  B = { platform, f, rows: [], have: {}, index: {}, boxes: new Map(), loaded: 0, chain: Promise.resolve(), get n() { return this.rows.length; }, ...platformRows };
  for (const [kind, values] of Object.entries(f.facets)) {
    B.have[kind] = values.map(() => []);
    B.index[kind] = new Map(values.map(([v], i) => [v, i]));
  }
  buildFacets(B);
  return B;
}

// What a platform's list says of its rows, as skySource() does of the sky's games.
const platformRows = {
  sky: false, has: () => true, load: async () => {}, ready: async () => {}, names: async () => {},
  nameOf(i) { return B.rows[i][1]; },
  hrefOf(i) { return `#${B.platform}/game/${encodeURIComponent(B.rows[i][0])}`; },
  row(i, how) {
    const [id, name, renown, rise, critics, year, atlas, pic] = B.rows[i];
    const about = [how !== "year" && year, how !== "critics" && critics && `${t("x_critics")} ${critics}`, how !== "trending" && rise > 0 && `↑ ${num(rise)} %`].filter(Boolean).join(" · ");
    return row(B.platform, id, name, { about, pic, figure: figureOf(how, { popular: renown, trending: rise, critics, year, atlas }[how]) });
  },
};

// The next page, after the ones already in (one at a time, in order).
function loadPage(b) {
  const p = b.chain.then(async () => {
    if (b.loaded >= b.f.pages) return;
    const page = await get(`x/${b.platform}/browse/${b.loaded}.json`);
    const offset = b.rows.length;
    for (const r of page.games) b.rows.push(r);
    for (const [kind, found] of Object.entries(page.facets)) {
      for (const [number, gaps] of found) {
        let at = offset;
        const into = b.have[kind][number];
        gaps.forEach((gap, i) => { at = i ? at + gap : offset + gap; into.push(at); });
      }
    }
    b.loaded += 1;
  });
  b.chain = p.catch(() => {});
  return p;
}

function buildFacets(b) {
  facetBox.replaceChildren();
  b.boxes.clear();
  for (const kind of FACETS) {
    if (!(b.sky ? b.has(kind) : b.f.facets[kind])) continue;
    const count = el("span", { class: "count", hidden: "" }), body = el("div", { class: "facet-body" });
    const details = el("details", { class: "facet" }, el("summary", {}, icon(`i-k-${kind}`), el("span", { text: t(`x_${kind}`) }), count), body);
    const box = { kind, count, details, body, options: null };
    b.boxes.set(kind, box);
    if (b.f.facets[kind]) fillFacet(b, box);
    else details.addEventListener("toggle", () => { if (details.open && !box.options) openFacet(b, box); });
    details.open = kind === "genres" && WIDE.matches;
    facetBox.append(details);
  }
}
// A kind of the sky's is read the first time it is opened.
async function openFacet(b, box) {
  box.body.replaceChildren(el("p", { class: "dim", text: t("x_loading") }));
  try { await b.load(box.kind); } catch (e) {
    box.body.replaceChildren(el("p", { class: "dim", text: t("x_error") }));
    return;
  }
  if (!box.options) fillFacet(b, box);
  if (B === b && V && V.b === b) syncFacets(b, V);
}

function fillFacet(b, box) {
  const { kind, body } = box, values = b.f.facets[kind], options = [];
  const list = el("ul", { class: "options" });
  values.forEach(([value], i) => {
    const input = el("input", { type: "checkbox", "data-kind": kind, "data-i": String(i) });
    const n = el("small", { class: "n" });
    const name = kind === "length" ? `${labelOf(kind, value)} · ${saidLength(value, LANG)}` : nameIn(kind, value);
    const li = el("li", {}, el("label", {}, input, iconOf(kind, value), el("span", { class: "v", text: name }), n));
    options.push({ input, n, li, value, text: fold(`${name} ${value}`) });
    list.append(li);
  });
  // A long list shows its first values and a "See all"; the box to find one in it comes with it.
  const many = values.length > FEW + 2;
  Object.assign(box, { many, expanded: false, options });
  const reflow = () => list.classList.toggle("all", !many || box.expanded || !!box.q);
  let find = null, see = null;
  if (many) {
    find = el("input", { type: "search", autocomplete: "off", spellcheck: "false", placeholder: t("x_find_value"), "aria-label": `${t(`x_${kind}`)}: ${t("x_find_value")}` });
    find.addEventListener("input", () => {
      const q = box.q = fold(find.value.trim());
      for (const o of options) o.li.hidden = !!q && !o.text.includes(q);
      reflow();
    });
    see = el("button", { type: "button", class: "see", "aria-expanded": "false", text: t("x_see_all", { n: num(values.length) }) });
    see.addEventListener("click", () => {
      box.expanded = !box.expanded;
      see.setAttribute("aria-expanded", String(box.expanded));
      see.textContent = box.expanded ? t("x_see_less") : t("x_see_all", { n: num(values.length) });
      reflow();
    });
  }
  reflow();
  body.replaceChildren(...[find, list, see, kind === "length" ? el("p", { class: "dim", text: t("x_tf_note") }) : null].filter(Boolean));
}

// The filters in the address, as [kind, number] (and how many values the data does not know).
function picked(b, query) {
  const found = new Set();
  let unknown = 0;
  for (const kind of FACETS) {
    if (kind === "platform" && !b.sky) continue;
    for (const value of kind === "platform" ? platformsIn(query) : query.getAll(kind)) {
      const n = b.index[kind] && b.index[kind].get(value);
      if (n === undefined) unknown += 1; else found.add(`${kind}\t${n}`);
    }
  }
  return { found: [...found].map((k) => { const [kind, n] = k.split("\t"); return [kind, +n]; }), unknown };
}

export function sorted(b, ids, how) {
  if (how === "popular") return ids;       // the rows come best known first
  const R = b.rows;
  if (how === "name") {
    const c = new Intl.Collator(LANG), name = b.sky ? b.nameOf : (i) => R[i][1];
    return ids.slice().sort((x, y) => c.compare(name(x), name(y)) || x - y);
  }
  const col = { trending: 3, critics: 4, year: 5, atlas: 6 }[how], of = b.sky ? (i) => b.of(i, how) : (i) => R[i][col];
  return ids.slice().sort((x, y) => (of(y) - of(x)) || x - y);
}

// The games (rows of what is loaded) with every value picked, in the order asked.
function compute(b, query) {
  const { found, unknown } = picked(b, query);
  const how = SORTS.includes(query.get("sort")) ? query.get("sort") : "popular";
  const span = yearsIn(query) ? query.get("years").split("-").map(Number) : null, ids = [];
  const mask = unknown ? new Uint8Array(b.n) : keepYears(b, sift(b.n, found, b.have), query, span);
  for (let i = 0; i < b.n; i++) if (mask[i]) ids.push(i);
  // How many filters are picked: a choice of platforms is one.
  const filters = found.filter(([k]) => k !== "platform").length + (found.some(([k]) => k === "platform") ? 1 : 0) + (span ? 1 : 0);
  return { b, query, how, found, span, picked: filters, unknown, mask, ids: sorted(b, ids, how) };
}
function keepYears(b, mask, query, span) {
  if (span && b.sky) inSpan(mask, query);
  else if (span) for (let i = 0; i < b.n; i++) if (b.rows[i][5] < span[0] || b.rows[i][5] > span[1]) mask[i] = 0;
  return mask;
}
// What the bar's lists count over every platform: the games that have what is picked of the filters the bar has not.
const BAR = ["platform", "length"];
function besides(b, v) {
  const genre = v.found.find(([k]) => k === "genres"), others = v.found.filter((x) => !BAR.includes(x[0]) && x !== genre);
  if (!others.length) return null;
  const mask = sift(b.n, others, b.have), out = [];
  for (let i = 0; i < b.n; i++) if (mask[i]) out.push(i);
  return out;
}

const hashOf = (platform, params, view = "browse") => {
  const q = params.toString();
  return platform === "all" ? skyHref(view, params) : `#${platform}/browse${q ? `?${q}` : ""}`;
};

// The sky's games an address asks for, for the screens beside the list (the figures, the games to play): the same filters, read the same way.
export async function askSky(query) {
  const b = await skySource();
  await b.ready(["platform", ...FACETS.filter((k) => query.has(k) && b.has(k))], "");
  return { b, v: compute(b, query) };
}
// The other screens over the same games, in the "More" menu.
function sayOthers(b, v) {
  const params = new URLSearchParams(b.sky ? v.query : [askedAs(b.platform), ...v.query]);
  params.delete("sort");
  for (const view of ["stats", "play"]) $(`x-to-${view}`).href = skyHref(view, params);
}

// The menus follow the address: boxes ticked, counts of what is left, values with no game left dimmed.
function syncFacets(b, v) {
  const on = new Set(v.found.map(([kind, n]) => `${kind}\t${n}`));
  const partial = b.loaded < b.f.pages;
  sortBox.value = v.how;
  for (const [kind, box] of b.boxes) {
    if (!box.options) continue;
    let chosen = 0;
    // Another value of a kind of which one is enough adds games: each is counted as if it were the one picked.
    const mask = ANY.includes(kind) && v.found.some(([k]) => k === kind) ? keepYears(b, sift(b.n, v.found, b.have, kind), v.query, v.span) : v.mask;
    box.options.forEach((o, i) => {
      const checked = on.has(`${kind}\t${i}`);
      o.input.checked = checked;
      chosen += checked ? 1 : 0;
      let count = b.f.facets[kind][i][1];
      if (v.picked) {
        count = 0;
        for (const r of b.have[kind][i]) count += mask[r];
      }
      o.n.textContent = v.picked && partial ? `≥ ${num(count)}` : num(count);
      o.li.classList.toggle("empty", !count && !checked && !partial);
      o.li.classList.toggle("extra", box.many && i >= FEW && !checked);
      o.input.disabled = !count && !checked && !partial;
    });
    box.count.textContent = chosen ? String(chosen) : "";
    box.count.hidden = !chosen;
    if (chosen && !box.details.open) box.details.open = true;
  }
  filtersTitle.textContent = v.picked ? `${t("x_filters")} · ${num(v.picked)}` : t("x_filters");
}

function draw(b) {
  const { ids, picked: some, how } = V, asked = { platform: b.sky ? choiceIn(V.query) : "", long: V.found.some(([k]) => k === "length") };
  results.replaceChildren(...ids.slice(0, limit).map((i) => b.row(i, how === "name" || !(b.sky ? b.of(i, how) : b.rows[i][{ trending: 3, critics: 4, year: 5, atlas: 6 }[how]] > 0) ? "popular" : how, asked)));
  bars(results);
  syncFacets(b, V);
  renderSaved();
  drawActive(b, V);
  sayOthers(b, V);
  if (V.unknown) {
    // A value the data does not know (an old link, a typo): nothing matches, and no page would change that.
    more.hidden = true;
    loadAll.hidden = true;
    apply.textContent = t("x_show_n", { n: "0" });
    setStatus("");
    nothing(noneLeft(b));
    return;
  }
  const partial = b.loaded < b.f.pages;
  const total = some ? (partial ? `≥ ${num(ids.length)}` : num(ids.length)) : num(b.f.games);
  apply.textContent = t("x_show_n", { n: total });
  sayBand(ids.length === 1 && !partial ? t("x_count_one") : t("x_count", { n: total }), some, b.sky ? { order: ids, match: V.mask, rank: [] } : null, b.sky ? besides(b, V) : null);
  // The count is the page's title; what the counts cover, in small print under the list.
  const rest = [];
  if (partial && (some || how !== "popular")) rest.push(t("x_browse_partial", { loaded: num(b.rows.length), total: num(b.f.games) }));
  // Beside the questions to start from, the title is enough: on a small phone that line is a game's place.
  setStatus(!active.querySelector(".idea") && (ids.length > limit || partial) ? t("x_count_of", { shown: num(Math.min(limit, ids.length)), n: total }) : "");
  foot.textContent = rest.join(" · ");
  if (!ids.length && !partial) {
    more.hidden = true;
    loadAll.hidden = true;
    nothing(noneLeft(b));
    return;
  }
  more.hidden = !(ids.length > limit || partial);
  loadAll.hidden = !(partial && how !== "popular");
}

// What to try when no game is left: no filter, and for one platform's list the same filters over all of them.
function noneLeft(b) {
  const params = new URLSearchParams(V.query);
  for (const kind of FACETS) if (!NOTION[kind] && kind !== "year") params.delete(kind);
  return [action(t("x_clear"), hashOf(b.platform, new URLSearchParams())), !b.sky && [...params].some(([k]) => k !== "sort") ? action(t("x_empty_all"), hashOf("all", params)) : null];
}

// Pages are fetched while the games kept are fewer than the list wants.
async function fill(b, mine) {
  while (!V.unknown && V.ids.length < limit && b.loaded < b.f.pages) {
    setStatus(t("x_loading"));
    await loadPage(b);
    if (mine !== run) return false;
    V = compute(b, V.query);
  }
  return true;
}

export async function browse(platform, query) {
  const mine = ++run;
  sheet.hidden = true;
  results.hidden = false;
  browseUi(true);
  lastBrowse = location.hash;
  setStatus(t("x_loading"));
  const b = await browseState(platform);
  if (mine !== run) return;
  // Over every platform, what is asked is read first, and the genres, whose list is open beside the games.
  if (b.sky) await b.ready(["platform", ...(WIDE.matches ? ["genres"] : []), ...FACETS.filter((k) => query.has(k) && b.has(k))], query.get("sort") || "");
  if (mine !== run) return;
  if (b.sky) for (const box of b.boxes.values()) if (!box.options && b.f.facets[box.kind]) fillFacet(b, box);
  if (!b.f.pages) {
    results.replaceChildren();
    browseUi(false);
    more.hidden = true;
    setStatus(t("x_nothing"));
    return;
  }
  const key = query.toString();
  if (key !== last) { limit = STEP; last = key; }
  if (restore && restore.n > limit) limit = restore.n;
  if (!b.loaded) await loadPage(b);
  if (mine !== run) return;
  V = compute(b, query);
  if (!(await fill(b, mine))) return;
  await b.names(V.ids.slice(0, limit));
  if (mine === run) draw(b);
}

// The filters ticked, as the address that shows them.
export function address() {
  const params = new URLSearchParams();
  const ticked = ({ options }) => (options || []).filter((o) => o.input.checked).map((o) => o.value);
  for (const [kind, box] of B.boxes) {
    if (kind !== "platform") { for (const value of ticked(box)) params.append(kind, value); continue; }
    const on = asChoice(ticked(box));
    if (on) params.append(...askedAs(on));
  }
  if (V && V.span) params.set("years", V.span.join("-"));
  if (sortBox.value !== "popular") params.set("sort", sortBox.value);
  return hashOf(B.platform, params);
}

async function guarded(work) {
  try { await work(); } catch (e) { setStatus(t("x_error")); }
}

facetBox.addEventListener("change", (e) => {
  if (!B || !e.target.matches("input[type=checkbox]")) return;
  const { kind, i } = e.target.dataset, one = B.boxes.get(kind)?.options?.[i];
  if (one) window.borealeCount?.("filter", `${kind}=${one.value}${e.target.checked ? "" : " off"}`);
  go(address());
});
sortBox.addEventListener("change", () => { if (B) go(address()); });
more.addEventListener("click", () => route().view.startsWith("browse") && guarded(async () => {
  const mine = ++run;
  limit += STEP;
  if (!(await fill(B, mine))) return;
  await B.names(V.ids.slice(0, limit));
  if (mine === run) draw(B);
}));
loadAll.addEventListener("click", () => guarded(async () => {
  const mine = ++run;
  setStatus(t("x_loading"));
  while (B.loaded < B.f.pages) await loadPage(B);
  if (mine !== run) return;
  V = compute(B, V.query);
  draw(B);
}));
