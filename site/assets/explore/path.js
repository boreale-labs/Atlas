// From one game to another (#all/path?from=<ref>&to=<ref>): the two games are picked, and what leads from one to the
// other is drawn as a constellation of covers, with what ties each to the next. A game is named by its sky ref
// ("Q12345", or "steam/620").
import { leaveBrowse } from "./browse.js";
import { $, el, get, icon, labelOf, results, sheet, t, ROOT } from "./core.js";
import { readSheet, wholeSheet } from "./game.js";
import { namedCover, svgEl } from "./land.js";
import { cover, tileOrigins } from "./media.js";
import { findWay, pathGraph, sameWay, wear } from "./pathfind.js";
import { gameHref } from "./platforms.js";
import { pressed, setStatus } from "./router.js";
import { NO_DAY, bareRef, choose, findRefs, pageCount, readNames, readStars, sky, yearOfDay } from "./skydata.js";

export const pathBox = $("x-path");
const WELL_KNOWN = 260;      // the games "two at random" are of
const pathHash = (a, b) => `#all/path?${new URLSearchParams([["from", a], ["to", b]].filter(([, v]) => v))}`;
// The page with a game's sheet for a start (`key`: its key in the library, favs.js).
export const pathFrom = (key) => pathHash(key.replace(/^u\//, ""), "");
const splitRef = (ref) => { const at = ref.indexOf("/"); return at < 0 ? ["u", ref] : [ref.slice(0, at), ref.slice(at + 1)]; };
const skyRef = (kind, ref) => (kind === "u" ? ref : `${kind}/${ref}`);

let graphRead = null, worn = new Map(), shownPair = "", lastWay = null, watcher = null;
const readGraph = () => (graphRead = graphRead || Promise.all([get("x/paths.json"), readStars()]).then(([doc]) => {
  if (doc.schema !== 1) throw new Error("paths.json is of another schema");
  return pathGraph(doc);
}, (e) => { graphRead = null; throw e; }));

// A game by its ref: { ref, name, pic, year, star, hops }. `hops`: for one in no tie, the games its own sheet names that
// are, each with what ties them. null when there is no such game.
async function gameAt(ref, graph) {
  if (!ref) return null;
  let star = -1;
  await findRefs([ref], (i) => { star = i; }, () => {});
  const seen = star >= 0 ? { ref, star, name: sky.names[star], pic: sky.pics[star], year: yearAt(star) } : null;
  if (seen && star < graph.games && graph.ties[star].length + graph.hubs[star].length) return seen;
  const [kind, id] = splitRef(ref), m = await (kind === "u" ? wholeSheet(id) : readSheet(kind, id)).catch(() => null);
  if (!m) return seen;
  if (!seen && kind !== "u" && m.qid) return gameAt(m.qid, graph);      // a store's id of a game that has a sheet for all its platforms
  const rows = [...((m.family || ["", []])[1]).map((r) => [r, { kind: "s", name: m.family[0], id: "" }]),
    ...(m.studio || []).map((r) => [r, { kind: "d", name: ((m.traits || {}).developers || [""])[0], id: "" }]),
    ...(m.similar || []).filter((r) => (r[5] || []).length).map((r) => [r, { kind: "n", what: r[5] }])];
  const by = new Map(rows.map(([[k, o], why]) => [skyRef(k, o), why])), hops = [];
  by.delete(ref);
  if (by.size) await findRefs(by.keys(), (i, r) => { if (i < graph.games) hops.push([i, by.get(r) ?? by.get(bareRef(r))]); }, () => {});
  return { ...(seen || { ref, star: -1, name: m.name || id, pic: "", year: "" }), hops };
}
const yearAt = (i) => (sky.stars.day[i] === NO_DAY ? "" : String(yearOfDay(sky.stars.day[i])));

const NOTION_KINDS = { g: "genres", t: "themes", h: "gameplay", y: "styles", o: "moods", m: "modes", p: "perspectives", c: "content", a: "access" };
const reasonOf = (by) => (by.kind === "s" ? (by.id ? el("a", { href: `${ROOT}s/${by.id}/`, text: t("x_pa_series", { name: by.name }) }) : t("x_pa_series", { name: by.name }))
  : by.kind === "d" ? t("x_pa_studio", { name: by.name })
    : t("x_pa_like", { list: by.what.slice(0, 2).map((x) => labelOf(NOTION_KINDS[x[0]], x.slice(2))).join(", ") }));

// ---- A game's field: what is typed gives the games of that name, the best known first.
function pickField(label, game, picked) {
  const id = `pa-${label}`, input = el("input", { type: "search", id, role: "combobox", "aria-expanded": "false", "aria-controls": `${id}-list`, "aria-autocomplete": "list", placeholder: t("x_pa_pick"), autocomplete: "off", spellcheck: "false", enterkeyhint: "search" });
  const list = el("ul", { id: `${id}-list`, role: "listbox", "aria-label": t(label), hidden: "" }), face = el("span", { class: "pa-face", "aria-hidden": "true" });
  const box = el("div", { class: "pa-pick" }, el("label", { for: id, text: t(label) }), face, input, list);
  let at = -1, run = 0;
  const rest = () => { input.value = game ? game.name : ""; face.replaceChildren(game ? pathCover(game) : ""); close(); };
  const close = () => { list.hidden = true; at = -1; input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); };
  const mark = () => [...list.children].forEach((li, i) => { li.setAttribute("aria-selected", String(i === at)); if (i === at) { li.scrollIntoView({ block: "nearest" }); input.setAttribute("aria-activedescendant", li.id); } });
  const take = (i) => { run++; game = { ref: sky.refs[i], name: sky.names[i], pic: sky.pics[i], star: i }; rest(); picked(game.ref); };
  const fill = async () => {
    const q = input.value.trim(), mine = ++run;
    if (q.length < 2) { close(); return; }
    await readStars();
    for (let page = 0, n = 0; n < 7 && page < pageCount() && mine === run; page++) {
      await readNames(page);
      const order = choose({ q }).order.slice(0, 7);
      if (mine !== run || order.length === n) continue;
      n = order.length;
      list.replaceChildren(...order.map((i, k) => {
        const li = el("li", { role: "option", id: `${id}-${k}`, "aria-selected": "false", "data-star": String(i) }, pathCover({ ref: sky.refs[i], name: sky.names[i], pic: sky.pics[i] }), el("span", { text: sky.names[i] }), el("small", { text: yearAt(i) }));
        li.addEventListener("pointerdown", (e) => e.preventDefault());
        li.addEventListener("click", () => take(i));
        return li;
      }));
      list.hidden = false;
      input.setAttribute("aria-expanded", "true");
      at = Math.min(Math.max(at, 0), n - 1);
      mark();
    }
    if (mine === run && !choose({ q }).order.length) close();
  };
  input.addEventListener("input", () => { at = 0; fill().catch(() => close()); });
  input.addEventListener("focus", () => input.select());
  input.addEventListener("blur", () => { run++; rest(); });
  input.addEventListener("keydown", (e) => {
    const n = list.children.length;
    if (list.hidden) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); at = (at + (e.key === "ArrowDown" ? 1 : n - 1)) % n; mark(); }
    else if (e.key === "Enter" && list.children[at]) { e.preventDefault(); take(Number(list.children[at].dataset.star)); }
    else if (e.key === "Escape") { e.preventDefault(); rest(); }
  });
  rest();
  return box;
}
const pathCover = (g) => { const [kind, id] = splitRef(g.ref); return cover(tileOrigins(kind, id, g.pic), () => namedCover(id, g.name || id)); };

// ---- The way, drawn: a line behind the covers, measured from where they stand.
function drawWay(way, ends) {
  const list = el("ol", { class: `pa-way${way.length > 6 ? " long" : ""}`, "aria-label": t("x_pa_map", { a: ends[0].name, b: ends[1].name }) });
  way.forEach(({ g, by }, i) => {
    const [kind, id] = splitRef(g.ref);
    list.append(el("li", { class: i % 2 ? "low" : "" }, by ? el("p", { class: "pa-why" }, reasonOf(by)) : null,
      el("a", { href: gameHref(kind, id), class: i && i < way.length - 1 ? "" : "end" }, pathCover(g), el("span", {}, el("b", { text: g.name }), g.year ? el("small", { text: g.year }) : null))));
  });
  const line = svgEl("svg", { class: "pa-line", "aria-hidden": "true" }), stage = el("div", { class: "pa-stage" }, line, list);
  const draw = () => {
    const at = stage.getBoundingClientRect(), pts = [...list.querySelectorAll(".pa-why, .g-cov")].map((e) => { const r = e.getBoundingClientRect(); return [r.left + (e.matches(".pa-why") && matchMedia("(max-width: 899px)").matches ? 0 : r.width / 2) - at.left, r.top + r.height / 2 - at.top]; });
    const d = `M${pts.map((p) => p.map(Math.round).join(" ")).join("L")}`;
    line.replaceChildren(svgEl("path", { pathLength: "1", d }));
  };
  if (watcher) watcher.disconnect();
  if ("ResizeObserver" in window) { watcher = new ResizeObserver(draw); watcher.observe(stage); }
  return stage;
}

export async function pathView(query) {
  leaveBrowse();
  sheet.hidden = true;
  results.hidden = true;
  pressed("x-views", "view", "");
  pathBox.hidden = false;
  if (!pathBox.firstChild) setStatus(t("x_loading"));
  const graph = await readGraph(), here = location.hash;
  await readNames(0);
  let from = query.get("from") || "", to = query.get("to") || "";
  const any = (but) => { let i; do { i = Math.floor(Math.random() * Math.min(WELL_KNOWN, graph.games)); } while (sky.refs[i] === but || !graph.ties[i].length); return sky.refs[i]; };
  // An address with a game missing is completed, in its own place: the page always shows a way.
  if (!from || !to) { from = from || any(to); to = to || any(from); history.replaceState(history.state, "", pathHash(from, to)); }
  const ends = await Promise.all([gameAt(from, graph), gameAt(to, graph)]);
  if (location.hash !== here && location.hash !== pathHash(from, to)) return;
  const [a, b] = ends, pair = `${from} ${to}`, move = (x, y) => { location.hash = pathHash(x, y); };
  if (pair !== shownPair) { worn = new Map(); shownPair = pair; lastWay = null; }
  const tools = [["dices", "x_pa_random", () => { const x = any(""); move(x, any(x)); }]];
  const press = ([ico, key, act]) => { const x = el("button", { type: "button", class: "chip" }, icon(`i-ui-${ico}`), el("span", { text: t(key) })); x.addEventListener("click", act); return x; };
  const swap = el("button", { type: "button", class: "fab pa-swap", "aria-label": t("x_pa_swap"), title: t("x_pa_swap") }, icon("i-ui-move-horizontal"));
  swap.addEventListener("click", () => move(to, from));
  const stage = el("div", { class: "pa-place" }), said = el("p", { class: "pa-said", role: "status" });

  const show = async () => {
    const start = a.hops ? a.hops : a.star, end = b.hops ? b.hops : b.star;
    let way = findWay(graph, start, end, worn);
    // Another way, when there is one: the same comes back until its ties weigh enough.
    for (let k = 0; way && sameWay(way, lastWay) && k < 4; k++) { wear(worn, way); way = findWay(graph, start, end, worn); }
    if (!way) { stage.replaceChildren(); said.textContent = t("x_pa_none"); return; }
    lastWay = way;
    wear(worn, way);
    await Promise.all([...new Set(way.map((w) => Math.floor(w.star / sky.page)))].map(readNames));
    const steps = way.map(({ star, by }) => ({ g: { ref: sky.refs[star], name: sky.names[star], pic: sky.pics[star], year: yearAt(star) }, by }));
    if (a.hops) { steps[0].by = new Map(a.hops).get(way[0].star); steps.unshift({ g: a, by: null }); }
    if (b.hops) steps.push({ g: b, by: new Map(b.hops).get(way[way.length - 1].star) });
    said.textContent = "";
    stage.replaceChildren(drawWay(steps, ends));
  };
  const same = from === to || (a && b && a.ref === b.ref), drawn = a && b && !same;
  if (drawn) tools.unshift(["orbit", "x_pa_other", () => show()]);
  pathBox.replaceChildren(el("p", { class: "pa-lead", text: t("x_pa_lead") }),
    el("div", { class: "pa-ends" }, pickField("x_pa_from", a, (r) => move(r, to)), swap, pickField("x_pa_to", b, (r) => move(from, r))), said, stage, el("div", { class: "pa-tools" }, ...tools.map(press)));
  setStatus("");
  if (!a || !b) said.textContent = t("x_not_found");
  else if (same) said.textContent = t("x_pa_same");
  else await show();
}
