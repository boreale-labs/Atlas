// The browse view: the facets, the sort, the pages, the active filters.
import { yearsIn } from "./asked.js";
import { sayBand } from "./band.js";
import { closeFilters } from "./controls.js";
import { LANG, WIDE, active, apply, el, facetBox, filtersTitle, fold, foot, get, icon, iconOf, labelOf, loadAll, more, num, panel, results, sheet, sortBox, t } from "./core.js";
import { saidLength } from "./length.js";
import { action, go, nothing, route, setStatus } from "./router.js";
import { renderSaved } from "./show.js";
import { bars, figureOf, row } from "./tiles.js";

// Browsing: facets.json gives the menus, then the pages of games, best known
// first, a page at a time. Every filter narrows (a game must have all the
// values picked); the rows are filtered here, in the browser.
const FACETS = ["genres", "themes", "modes", "perspectives", "styles", "moods", "gameplay", "content", "access", "series", "developers", "publishers", "tags", "length", "year"];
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
function drawActive(b, v) {
  const items = [], said = ["genres", "length"].filter((kind) => v.found.filter(([k]) => k === kind).length === 1);
  for (const [kind, n] of v.found) {
    if (said.includes(kind)) continue;
    const value = b.f.facets[kind][n][0], name = labelOf(kind, value);
    const params = new URLSearchParams(v.query);
    const rest = params.getAll(kind).filter((x) => x !== value);
    params.delete(kind);
    for (const x of rest) params.append(kind, x);
    items.push(el("a", { class: "chip on", href: hashOf(b.platform, params), "aria-label": t("x_remove_filter", { name }) },
      iconOf(kind, value), el("span", { text: name }), el("span", { class: "x", "aria-hidden": "true", text: "×" })));
  }
  if (v.found.length + (v.span ? 1 : 0) > 1 || v.unknown) items.push(el("a", { class: "clear", href: hashOf(b.platform, new URLSearchParams(v.how !== "popular" ? [["sort", v.how]] : [])), text: t("x_clear") }));
  active.replaceChildren(...items);
  active.hidden = !items.length;
}

async function browseState(platform) {
  if (B && B.platform === platform) return B;
  const f = await get(`x/${platform}/facets.json`);
  B = { platform, f, rows: [], have: {}, index: {}, boxes: new Map(), loaded: 0, chain: Promise.resolve() };
  for (const [kind, values] of Object.entries(f.facets)) {
    B.have[kind] = values.map(() => []);
    B.index[kind] = new Map(values.map(([v], i) => [v, i]));
  }
  buildFacets(B);
  return B;
}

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
  for (const kind of FACETS) {
    const values = b.f.facets[kind];
    if (!values) continue;
    const options = [];
    const list = el("ul", { class: "options" });
    values.forEach(([value], i) => {
      const input = el("input", { type: "checkbox", "data-kind": kind, "data-i": String(i) });
      const n = el("small", { class: "n" });
      const name = kind === "length" ? `${labelOf(kind, value)} · ${saidLength(value, LANG)}` : labelOf(kind, value);
      const li = el("li", {}, el("label", {}, input, iconOf(kind, value), el("span", { class: "v", text: name }), n));
      options.push({ input, n, li, value, text: fold(`${name} ${value}`) });
      list.append(li);
    });
    // A long list shows its first values and a "See all"; the box to find one in it comes with it.
    const many = values.length > FEW + 2;
    const box = { many, expanded: false, options };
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
    const title = el("span", { text: t(`x_${kind}`) });
    const count = el("span", { class: "count", hidden: "" });
    const summary = el("summary", {}, icon(`i-k-${kind}`), title, count);
    const details = el("details", { class: "facet" }, summary, el("div", { class: "facet-body" }, find, list, see, kind === "length" ? el("p", { class: "dim", text: t("x_tf_note") }) : null));
    details.open = kind === FACETS[0] && WIDE.matches;
    Object.assign(box, { title, count, details, list });
    b.boxes.set(kind, box);
    facetBox.append(details);
  }
}

// The filters in the address, as [kind, number] (and how many values the data does not know).
function picked(b, query) {
  const found = new Set();
  let unknown = 0;
  for (const kind of FACETS) {
    for (const value of query.getAll(kind)) {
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
    const c = new Intl.Collator(LANG);
    return ids.slice().sort((x, y) => c.compare(R[x][1], R[y][1]) || x - y);
  }
  const col = { trending: 3, critics: 4, year: 5, atlas: 6 }[how];
  return ids.slice().sort((x, y) => (R[y][col] - R[x][col]) || x - y);
}

// The games (rows of what is loaded) with every value picked, in the order asked.
function compute(b, query) {
  const { found, unknown } = picked(b, query);
  const how = SORTS.includes(query.get("sort")) ? query.get("sort") : "popular";
  const n = b.rows.length, mask = new Uint8Array(n), ids = [], span = yearsIn(query) ? query.get("years").split("-").map(Number) : null;
  if (!unknown) {
    if (!found.length) mask.fill(1);
    else {
      const hits = new Uint8Array(n);
      for (const [kind, number] of found) for (const i of b.have[kind][number]) hits[i] += 1;
      for (let i = 0; i < n; i++) if (hits[i] === found.length) mask[i] = 1;
    }
    if (span) for (let i = 0; i < n; i++) if (b.rows[i][5] < span[0] || b.rows[i][5] > span[1]) mask[i] = 0;
    for (let i = 0; i < n; i++) if (mask[i]) ids.push(i);
  }
  return { query, how, found, span, picked: found.length + (span ? 1 : 0), unknown, mask, ids: sorted(b, ids, how) };
}

const hashOf = (platform, params) => {
  const q = params.toString();
  return `#${platform}/browse${q ? `?${q}` : ""}`;
};

// The menus follow the address: boxes ticked, counts of what is left, values with no game left dimmed.
function syncFacets(b, v) {
  const on = new Set(v.found.map(([kind, n]) => `${kind}\t${n}`));
  const partial = b.loaded < b.f.pages;
  sortBox.value = v.how;
  for (const [kind, box] of b.boxes) {
    let chosen = 0;
    box.options.forEach((o, i) => {
      const checked = on.has(`${kind}\t${i}`);
      o.input.checked = checked;
      chosen += checked ? 1 : 0;
      let count = b.f.facets[kind][i][1];
      if (v.picked) {
        count = 0;
        for (const r of b.have[kind][i]) count += v.mask[r];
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
  const { ids, picked: some, how } = V;
  results.replaceChildren(...ids.slice(0, limit).map((i) => {
    const [id, name, renown, rise, critics, year, atlas, pic] = b.rows[i], shown = { trending: rise > 0, critics, year, atlas }[how] ? how : "popular";
    const about = [shown !== "year" && year, shown !== "critics" && critics && `${t("x_critics")} ${critics}`, shown !== "trending" && rise > 0 && `↑ ${num(rise)} %`].filter(Boolean).join(" · ");
    return row(b.platform, id, name, { about, pic, figure: figureOf(shown, { popular: renown, trending: rise, critics, year, atlas }[shown]) });
  }));
  bars(results);
  syncFacets(b, V);
  renderSaved();
  drawActive(b, V);
  if (V.unknown) {
    // A value the data does not know (an old link, a typo): nothing matches, and no page would change that.
    more.hidden = true;
    loadAll.hidden = true;
    apply.textContent = t("x_show_n", { n: "0" });
    setStatus("");
    nothing([action(t("x_clear"), hashOf(b.platform, new URLSearchParams()))]);
    return;
  }
  const partial = b.loaded < b.f.pages;
  const total = some ? (partial ? `≥ ${num(ids.length)}` : num(ids.length)) : num(b.f.games);
  apply.textContent = t("x_show_n", { n: total });
  sayBand(ids.length === 1 && !partial ? t("x_count_one") : t("x_count", { n: total }), some);
  // The count is the page's title; what the counts cover, in small print under the list.
  const rest = [];
  if (partial && (some || how !== "popular")) rest.push(t("x_browse_partial", { loaded: num(b.rows.length), total: num(b.f.games) }));
  setStatus(ids.length > limit || partial ? t("x_count_of", { shown: num(Math.min(limit, ids.length)), n: total }) : "");
  foot.textContent = rest.join(" · ");
  if (!ids.length && !partial) {
    more.hidden = true;
    loadAll.hidden = true;
    nothing([action(t("x_clear"), hashOf(b.platform, new URLSearchParams()))]);
    return;
  }
  more.hidden = !(ids.length > limit || partial);
  loadAll.hidden = !(partial && how !== "popular");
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
  draw(b);
}

// The filters ticked, as the address that shows them.
export function address() {
  const params = new URLSearchParams();
  for (const [kind, box] of B.boxes) for (const o of box.options) if (o.input.checked) params.append(kind, o.value);
  if (V && V.span) params.set("years", V.span.join("-"));
  if (sortBox.value !== "popular") params.set("sort", sortBox.value);
  return hashOf(B.platform, params);
}

async function guarded(work) {
  try { await work(); } catch (e) { setStatus(t("x_error")); }
}

facetBox.addEventListener("change", (e) => { if (B && e.target.matches("input[type=checkbox]")) go(address()); });
sortBox.addEventListener("change", () => { if (B) go(address()); });
more.addEventListener("click", () => route().view === "browse" && guarded(async () => {
  const mine = ++run;
  limit += STEP;
  if (!(await fill(B, mine))) return;
  draw(B);
}));
loadAll.addEventListener("click", () => guarded(async () => {
  const mine = ++run;
  setStatus(t("x_loading"));
  while (B.loaded < B.f.pages) await loadPage(B);
  if (mine !== run) return;
  V = compute(B, V.query);
  draw(B);
}));
