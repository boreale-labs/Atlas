// A series' page (s/<Wikidata item>/, tools/series.py) and the list of them all (s/), which are whole without this
// script: here the games in order with what the visitor has finished of them (the library of this browser), what comes
// next, and the series' sky, in the visitor's language. Nothing is sent.
import { node } from "./explore/versions.js";
import { LIB_CHANGED, askToKeep, gameOf, library, setGame } from "./explore/library.js";
import { fewText, saidTime } from "./explore/length.js";
import { keysOfSeries, nextOf, placed, startedOf, seriesState } from "./explore/seriesnext.js";
import { dressPage } from "./pagedress.js";
import { pageWords } from "./pagewords.js";

const item = document.body.dataset.series, root = item ? "../../" : "../", main = document.getElementById("series");
const reading = Promise.all((item ? [`../${item}.json`] : ["index.json", "../x/series.json"]).map((f) => fetch(f).then((r) => (r.ok ? r.json() : null)).catch(() => null)));
const page = await pageWords(root, undefined, true), { tag, folder, words, date, say } = page;
dressPage(page, root);
const nf = new Intl.NumberFormat(tag), year = (n) => String(n);
const today = new Date().toISOString().slice(0, 10), ahead = (g) => !!g.released && g.released > today.slice(0, g.released.length);
const SVG = "http://www.w3.org/2000/svg";
const drawn = (name, attrs, ...inside) => {
  const e = document.createElementNS(SVG, name);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  e.append(...inside);
  return e;
};

// A picture through wsrv.nl (explore/media.js), or a plate with the name when there is none or it does not come.
function plate(name) {
  const e = node("span", { class: "se-plate", "aria-hidden": "true" }, name);
  let h = 0;
  for (const c of name) h = (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0;
  e.style.setProperty("--h", String(h % 360));
  return e;
}
function picture(url, name, w, h, eager) {
  if (!url) return plate(name);
  // Steam has no upright cover of some games: its wide one then, cut, before the plate.
  const by = (at) => `https://wsrv.nl/?url=${encodeURIComponent(at)}&w=${w}&h=${h}&fit=cover&output=webp&q=75`, wide = url.replace(/library_600x900\.jpg$/, "header.jpg");
  const img = node("img", { alt: "", src: by(url), width: String(w), height: String(h), loading: eager ? "eager" : "lazy", decoding: "async", referrerpolicy: "no-referrer" });
  let left = wide === url ? 0 : 1;
  img.addEventListener("error", () => { if (left--) img.src = by(wide); else img.replaceWith(plate(name)); });
  return img;
}
const picRef = (url) => {
  const steam = /\/steam\/apps\/(\d+)\//.exec(url || ""), igdb = /t_cover_big\/(\w+)\.jpg$/.exec(url || "");
  return steam ? `s${steam[1]}` : igdb ? `i${igdb[1]}` : "";
};
const sheetOf = (g) => { const at = g.key.indexOf("/"), kind = g.key.slice(0, at), ref = g.key.slice(at + 1); return `${root}${folder}explore/${kind === "u" ? `#game/${ref}` : `#${kind}/game/${encodeURIComponent(ref)}`}`; };

// ---- One series.
// Its sky: a star a game, from the oldest to the newest and the best known the highest, as in the explorer's; a lit one is
// finished, a full one owned. The names are those of the best known, where there is room for them.
function sky(doc, games) {
  const stars = placed(games), svg = drawn("svg", { class: "gp-sky se-sky", role: "img", "aria-label": say("x_se_sky") });
  stars.forEach((s, i) => { if (i) svg.append(drawn("line", { x1: `${stars[i - 1].x}%`, y1: `${stars[i - 1].y}%`, x2: `${s.x}%`, y2: `${s.y}%` })); });
  const small = stars.length > 40;
  for (const s of stars) {
    const state = seriesState(s.g), r = small ? 3 : 4.5;
    if (state === "finished") svg.append(drawn("circle", { class: "lit-h", cx: `${s.x}%`, cy: `${s.y}%`, r: r * 2.6 }));
    svg.append(drawn("circle", { class: state === "finished" ? "lit" : state ? "own" : "no", cx: `${s.x}%`, cy: `${s.y}%`, r: state === "finished" ? r * 1.25 : r }));
  }
  // Names that do not touch: the best known first.
  const said = [], short = (name) => (name.toLowerCase().startsWith(`${doc.name.toLowerCase()}: `) ? name.slice(doc.name.length + 2) : name);
  for (const s of stars.slice().sort((a, b) => (b.g.renown || 0) - (a.g.renown || 0))) {
    const text = short(s.g.name), half = text.length * 1.05 + 2;
    if (said.length === 3 || text.length > 20 || s.x - half < 0 || s.x + half > 100 || said.some((o) => Math.abs(o.x - s.x) < o.half + half)) continue;
    said.push({ x: s.x, half });
    svg.append(drawn("text", { x: `${s.x}%`, y: `${s.y}%`, dy: "-32" }, text), drawn("text", { class: "y", x: `${s.x}%`, y: `${s.y}%`, dy: "-15" }, (s.g.released || "").slice(0, 4)));
  }
  return svg;
}

// How long its games take ({ key: [minutes, players] }), in the page and in no file of data (tools/series.py).
const times = JSON.parse((document.getElementById("times") || {}).textContent || "{}");
// "Length known for 5 of 7 games: about 92 hr in all. 40 hr left to finish.", a bundle's games not counted twice.
function lengthLine(games) {
  const one = games.filter((g) => !g.bundle), known = one.filter((g) => times[g.key]), sum = (some) => some.reduce((n, g) => n + times[g.key][0], 0);
  if (known.length < 2) return "";
  const left = known.filter((g) => seriesState(g) !== "finished");
  return [say("x_tf_sum", { k: nf.format(known.length), n: nf.format(one.length), h: saidTime(sum(known), tag) }),
    left.length && left.length < known.length ? say("x_tf_left", { h: saidTime(sum(left), tag) }) : ""].filter(Boolean).join(" ");
}

function drawSeries(doc) {
  const names = doc.platforms || {}, dated = doc.games.filter((g) => g.released), before = new Map();
  let byRenown = false;
  const span = dated.length ? [dated[0], dated.at(-1)].map((g) => g.released.slice(0, 4)) : [], years = [...new Set(span)].map(year).join("–");
  const skyBox = node("div", {}), far = node("p", { class: "se-far", role: "status" }), next = node("div", { class: "se-next" }), list = node("ol", { class: "se-list" });
  const howLong = node("p", { class: "se-long", title: say("x_tf_note") }), credit = Object.keys(times).length ? node("a", { href: "https://www.igdb.com/", rel: "noreferrer noopener", title: say("x_tf_note") }, "IGDB.com ↗") : null;
  const head = node("header", { class: "gp-head se-top" }, skyBox, node("div", { class: "gp-who" }, node("div", {}, node("h1", { class: doc.name.length > 34 ? "long" : null }, doc.name),
    node("p", {}, [say("x_count", { n: nf.format(doc.games.length) }), years, (doc.developers || []).slice(0, 2).join(", ")].filter(Boolean).join(" · ")), far, howLong)));
  const when = (g) => (!g.released ? say("x_no_day") : ahead(g) ? say("x_coming", { date: date(g.released) }) : g.released.slice(0, 4));
  const where = (g) => { const on = Object.keys(g.platforms).map((p) => names[p] || p); return on.slice(0, 3).join(", ") + (on.length > 3 ? ` +${nf.format(on.length - 3)}` : ""); };

  function mark(g) {
    const keys = keysOfSeries(g), kept = gameOf(keys) || {};
    if (kept.s === "finished") {
      const was = before.has(g.key) ? before.get(g.key) : kept.on && kept.on.length ? "owned" : null;
      setGame(keys, { s: was });
    } else {
      before.set(g.key, kept.s || null);
      const on = Object.keys(g.platforms);
      setGame(keys, { s: "finished", name: kept.name || g.name, pic: kept.pic || picRef(g.cover), on: kept.on || (on.length === 1 ? on : null) });
      askToKeep();
    }
  }
  function star(g) {
    const b = node("button", { type: "button", class: "se-star", title: say("x_lib_finished"), "aria-label": `${say("x_lib_finished")} · ${g.name}` },
      drawn("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, drawn("circle", { class: "h", cx: 12, cy: 12, r: 11 }), drawn("circle", { class: "c", cx: 12, cy: 12, r: 6 })));
    b.addEventListener("click", () => mark(g));
    return b;
  }
  const rows = new Map(doc.games.map((g) => {
    const note = g.remake_of ? say("x_se_remake", { name: g.remake_of.name }) : g.games ? say("x_ed_bundle", { n: nf.format(g.games) }) : g.bundle ? say("x_se_pack") : "";
    const long = times[g.key] ? [saidTime(times[g.key][0], tag), fewText(times[g.key][1], say)].filter(Boolean).join(" · ") : "";
    const state = node("em", {}), b = ahead(g) ? node("span", { class: "se-star soon", "aria-hidden": "true" }) : star(g);
    const row = node("li", { "data-key": g.key }, b, node("a", { href: sheetOf(g) }, node("span", { class: "se-pic" }, picture(g.cover, g.name, 120, 160)),
      node("span", { class: "se-what" }, node("b", {}, g.name), node("small", {}, where(g)), note ? node("small", { class: "se-note" }, note) : null, state), node("span", { class: "se-when" }, when(g), long ? node("small", {}, long) : null)));
    return [g.key, { row, b, state }];
  }));

  function sync() {
    let done = 0;
    for (const g of doc.games) {
      const { row, b, state } = rows.get(g.key), s = seriesState(g);
      if (s === "finished") done++;
      row.dataset.state = s || "";
      if (b.tagName === "BUTTON") b.setAttribute("aria-pressed", String(s === "finished"));
      state.textContent = s && s !== "finished" ? say(`x_lib_${s}`) : "";
    }
    skyBox.replaceChildren(sky(doc, doc.games));
    far.textContent = done ? say("x_se_done", { done: nf.format(done), n: nf.format(doc.games.length) }) : say("x_se_hint");
    const sum = lengthLine(doc.games);
    howLong.hidden = !sum;
    howLong.textContent = sum;
    const { g, kind } = nextOf(doc.games, today);
    if (!g) { next.replaceChildren(node("p", { class: "se-over" }, say("x_se_over"))); next.hidden = kind !== "over"; return; }
    next.hidden = false;
    next.replaceChildren(node("a", { class: "se-pic", href: sheetOf(g), tabindex: "-1", "aria-hidden": "true" }, picture(g.cover, g.name, 240, 320, true)),
      node("div", {}, node("h2", {}, say(kind === "next" ? "x_se_next" : "x_se_first")), node("p", { class: "se-name" }, g.name), node("p", { class: "se-dim" }, [when(g), where(g)].filter(Boolean).join(" · ")),
        node("a", { class: "button primary", href: sheetOf(g) }, say("gp_sheet"))));
  }
  function order() {
    const games = byRenown ? doc.games.slice().sort((a, b) => (b.renown || 0) - (a.renown || 0)) : doc.games;
    list.classList.toggle("line", !byRenown);
    list.replaceChildren(...games.map((g) => rows.get(g.key).row));
  }
  const sorts = [["x_se_order", false], ["x_se_known", true]].map(([key, value]) => {
    const b = node("button", { type: "button", "aria-pressed": String(value === byRenown) }, say(key));
    b.addEventListener("click", () => { byRenown = value; for (const o of sorts) o.setAttribute("aria-pressed", String(o === b)); order(); });
    return b;
  });
  order();
  sync();
  document.addEventListener(LIB_CHANGED, sync);
  document.title = `${doc.name} · Atlas`;
  main.className = "";
  main.replaceChildren(head, node("div", { class: "gp-body" }, next, node("section", {}, node("div", { class: "se-sort", role: "group", "aria-label": say("x_sort") }, ...sorts), list),
    node("p", { class: "se-end" }, node("a", { href: "../" }, say("x_se_all")), node("a", { href: `https://www.wikidata.org/wiki/${doc.id}`, rel: "noreferrer noopener" }, "Wikidata ↗"), credit)));
}

// ---- All of them: those the visitor has started, then the best known.
const PER_PAGE = 48;
const fold = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
function drawIndex(index, theirs) {
  const lines = index.series, folded = lines.map((l) => fold(l.name)), mine = node("section", { class: "se-mine", hidden: "" }), list = node("ul", { class: "se-cards" });
  const none = node("p", { class: "se-dim", role: "status" }), more = node("button", { type: "button", class: "button" }, say("x_more"));
  const field = node("input", { type: "search", "data-audience": "search", placeholder: say("x_se_find"), "aria-label": say("x_se_find"), autocomplete: "off", spellcheck: "false", enterkeyhint: "search" });
  const card = (l, done) => node("li", {}, node("a", { href: `${l.id}/` }, node("span", { class: "se-fan", "aria-hidden": "true" }, ...((l.covers || []).length ? l.covers.slice(0, 3).map((c) => picture(c, l.name, 120, 160)) : [plate(l.name)])),
    node("b", {}, l.name), node("small", {}, done ? say("x_se_done", { done: nf.format(done), n: nf.format(l.games) }) : [say("x_count", { n: nf.format(l.games) }), l.from ? [...new Set([l.from, l.to])].join("–") : ""].filter(Boolean).join(" · ")),
    done ? node("span", { class: "se-bar", "aria-hidden": "true" }, bar(done / l.games)) : null));
  const bar = (part) => { const i = node("i", {}); i.style.setProperty("width", `${Math.max(4, Math.round(100 * part))}%`); return i; };
  let found = lines, shown = 0;
  const grow = () => { list.append(...found.slice(shown, shown + PER_PAGE).map((l) => card(l))); shown += PER_PAGE; more.hidden = shown >= found.length; };
  const find = () => {
    const q = fold(field.value), words_ = q.split(" ");
    found = q ? lines.filter((l, i) => words_.every((w) => folded[i].includes(w))) : lines;
    // A name that starts like what was typed comes first.
    if (q) found = found.map((l) => [folded[lines.indexOf(l)].startsWith(q) ? 0 : 1, l]).sort((a, b) => a[0] - b[0]).map(([, l]) => l);
    list.replaceChildren();
    shown = 0;
    none.textContent = found.length ? "" : say("x_se_none");
    field.dataset.audienceFound = found.length;
    grow();
  };
  field.addEventListener("input", find);
  more.addEventListener("click", () => { const at = list.children.length; grow(); list.children[at]?.querySelector("a").focus({ preventScroll: true }); });
  const started = () => {
    const rows = theirs && theirs.schema === 1 && library().length ? startedOf(theirs.series) : [], of = new Map(lines.map((l) => [l.id, l]));
    mine.hidden = !rows.length;
    mine.replaceChildren(node("h2", {}, say("x_se_mine")), node("ul", { class: "se-cards" }, ...rows.filter(([q]) => of.has(q)).slice(0, 6).map(([q, n]) => card(of.get(q), n))));
  };
  started();
  document.addEventListener(LIB_CHANGED, started);
  find();
  document.title = `${say("x_series")} · Atlas`;
  main.className = "";
  main.replaceChildren(node("header", { class: "gp-head se-top all" }, node("div", { class: "gp-who" }, node("div", {}, node("h1", {}, say("x_series")), node("p", {}, say("x_se_lead", { n: nf.format(lines.length) }))))),
    node("div", { class: "gp-body" }, mine, node("section", {}, node("div", { class: "se-find" }, field), none, list, node("p", { class: "se-end" }, more))));
}

const [doc, theirs] = await reading;
if (doc && doc.schema === 1 && words.x_se_order) { if (item) drawSeries(doc); else drawIndex(doc, theirs); }
