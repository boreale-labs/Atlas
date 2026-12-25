// The figures (#<platform>/stats, or #all/stats with what is asked): the charts, the timeline, the genres, the best. Loaded
// when they are first opened (show.js).
import { skyHref } from "./asked.js";
import { sayBand } from "./band.js";
import { askSky, drawActive, leaveBrowse } from "./browse.js";
import { placeholders } from "./chrome.js";
import { LANG, countGames, el, fmt1, get, icon, iconOf, labelOf, num, results, sheet, t } from "./core.js";
import { svgEl } from "./land.js";
import { saidLength } from "./length.js";
import { hueOf, toneOf } from "./media.js";
import { choiceName } from "./platforms.js";
import { action, nothing, setStatus } from "./router.js";
import { section } from "./search.js";
import { statsBox, tipBox } from "./show.js";
import { NO_DAY, sky, yearOfDay } from "./skydata.js";
import { lengthName } from "./skylength.js";
import { bestAndGems, byYear, eras, headline, topValues } from "./skystats.js";
import { hrefOf, nameAt, refOf } from "./starrow.js";
import { bars, card, countUp, reveal, score } from "./tiles.js";

// A platform's figures: stats.json, condensed at the build (tools/site_data.py `stats()`), and x/stats.json,
// every platform's headline figures side by side. One hue for every series (Boréale's ice): one measure a chart.

function figure(label, value, digits, i) {
  if (value === null || value === undefined) return null;
  const b = el("b", { "data-count": String(value), "data-digits": String(digits || 0), text: digits ? fmt1.format(value) : num(value) });
  const d = el("div", { class: "fig" }, b, el("span", { text: label }));
  d.style.setProperty("--i", String(i || 0));
  return d;
}

// A ridge: [label, value, tip] from left to right, the tallest at full height, as a mountain's crest. The drawing is a
// picture (aria-hidden), its zones have the tips; the same figures are a table under it for screen readers and for
// reading the numbers.
function columns(items, every, head) {
  const top = Math.max(1, ...items.map((x) => x[1])), step = 1000 / items.length;
  const at = items.map(([, value], i) => [(i + 0.5) * step, 100 - (value / top) * 94]);
  const crest = at.slice(1).reduce((d, [x, y], i) => { const [x0, y0] = at[i], half = (x + x0) / 2; return `${d}C${half} ${y0} ${half} ${y} ${x} ${y}`; }, `M0 ${at[0][1]}L${at[0].join(" ")}`) + `L1000 ${at.at(-1)[1]}`;
  const chart = el("div", { class: "ridge", "aria-hidden": "true" },
    svgEl("svg", { viewBox: "0 0 1000 100", preserveAspectRatio: "none" }, svgEl("path", { class: "r-land", d: `${crest}V100H0Z` }), svgEl("path", { class: "r-crest", d: crest })),
    el("div", { class: "r-zones" }, ...items.map(([label, , tip], i) => el("div", { class: "r-zone", "data-tip": tip }, el("small", { text: i === 0 || (i >= every && (items.length - 1 - i) % every === 0) ? label : "" })))));
  const table = el("details", { class: "as-table" }, el("summary", { text: t("x_st_table") }),
    el("table", {}, el("thead", {}, el("tr", {}, el("th", { scope: "col", text: head }), el("th", { scope: "col", class: "num", text: t("x_st_games") }))),
      el("tbody", {}, ...items.map(([label, value]) => el("tr", {}, el("th", { scope: "row", text: label }), el("td", { class: "num", text: num(value) }))))));
  return [chart, table];
}

// Horizontal bars: [label, value, aside, href, icon], each a row of text a screen reader reads as it is.
// (`scale`, the value of a full bar, when several lists share one.)
function hbars(items, scale) {
  const top = scale || Math.max(1, ...items.map((x) => x[1]));
  return el("ol", { class: "hbars" }, ...items.map(([label, value, aside, href, ico]) => {
    const inner = [el("span", { class: "hb-name" }, ico || null, el("span", { text: label })),
      el("span", { class: "hb-bar" }, el("i", { "data-w": String((value / top) * 100) })),
      el("span", { class: "hb-n", text: num(value) }), aside ? el("span", { class: "hb-aside", text: aside }) : el("span", { class: "hb-aside" })];
    return el("li", {}, href ? el("a", { href }, ...inner) : el("div", {}, ...inner));
  }));
}

// What the page draws, whatever the games are of. A platform's own come from its file; those of all of them, or of a question,
// are worked out here over the sky's (skystats.js), a part at a time, as the visitor comes to it:
//   note, head      { games, critics: { n, mean, hist }, renown: { mean } }
//   years()         { rows: [[year, games, critics' mean]], tops: [[year, [game, …]]] }
//   eras()          [[first year, games, [[genre, share, times]]]], null when the page has none
//   groups()        { genres, modes, developers, publishers: [[value, games, critics' mean]] }
//   chosen()        { best, gems }: games
//   others()        { rows: [[platform, games, critics' mean]], href(platform) }, null for none
//   lengths()       [[length, games]], null for none
//   browse(kind, value), a year's games when it has them
// A game is { href, kind, id, name, pic, critics, renown }.
async function ofPlatform(platform) {
  const [st, every] = await Promise.all([get(`x/${platform}/stats.json`), get("x/stats.json").catch(() => null)]);
  const game = ([id, name, critics, renown, pic]) => ({ href: `#${platform}/game/${encodeURIComponent(id)}`, kind: platform, id, name, pic, critics, renown });
  return {
    date: st.generated, head: st,
    years: async () => ({ rows: st.years, tops: st.years.slice().reverse().map(([y]) => [y, ((st.by_year || {})[String(y)] || []).map(([id, name, r, pic]) => game([id, name, 0, r, pic]))]) }),
    eras: null, lengths: null,
    groups: async () => st,
    chosen: async () => ({ best: st.best.map(game), gems: st.gems.map(game) }),
    others: every && every.platforms.length > 1 ? async () => ({ rows: every.platforms.map(([p, n, , c]) => [p, n, c]), href: (p) => `#${p}/stats` }) : null,
    browse: (kind, value) => `#${platform}/browse?${new URLSearchParams([[kind, value]])}`,
  };
}
function ofSky(b, v) {
  const s = sky.stars, { critics, renown } = s, { ids, mask } = v, have = (kind) => b.f.facets[kind], now = new Date().getUTCFullYear();
  const yearOf = (i) => (s.day[i] === NO_DAY ? 0 : yearOfDay(s.day[i])), asks = new URLSearchParams(v.query);
  asks.delete("sort");
  const on = new Set(v.found.filter(([k]) => k === "platform").map(([, k]) => have("platform")[k][0]));
  const game = (i) => { const [kind, id] = refOf(i); return { href: hrefOf(i), kind, id, name: nameAt(i), pic: sky.pics[i], critics: critics[i], renown: renown[i] }; };
  const named = async (lists) => { await b.names(lists.flat()); return lists.map((list) => list.map(game)); };
  const besides = (key, value) => { const params = new URLSearchParams(asks); if (key === "platform") params.delete("family"); params.set(key, value); return params; };
  return {
    date: s.generated, head: headline(ids, critics, renown),
    async years() {
      const { years, byYear: tops } = byYear(ids, yearOf, critics, now, v.span), there = [...tops].reverse(), games = await named(there.map(([, list]) => list));
      return { rows: years, tops: there.map(([y], k) => [y, games[k]]) };
    },
    eras: v.span || v.found.some(([k]) => k === "year" || k === "genres") ? null : async () => { await b.load("genres"); return eras(ids, yearOf, have("genres"), b.have.genres, mask, now); },
    async groups() {
      const kinds = ["genres", "modes", "developers", "publishers"];
      await Promise.all(kinds.map((kind) => b.load(kind)));
      // What every one of these games has, being asked for, says nothing of them.
      const asked = new Set(v.found.map(([kind, k]) => `${kind} ${have(kind)[k][0]}`));
      return Object.fromEntries(kinds.map((kind) => [kind, topValues(have(kind), b.have[kind], mask, critics, kind === "developers" || kind === "publishers").filter(([value]) => !asked.has(`${kind} ${value}`))]));
    },
    async chosen() { const { best, gems } = bestAndGems(ids, critics, renown), [x, y] = await named([best, gems]); return { best: x, gems: y }; },
    lengths: b.has("length") && !v.found.some(([k]) => k === "length") ? async () => { await b.load("length"); return have("length").map(([key], k) => [key, b.have.length[k].filter((i) => mask[i]).length]).filter(([, n]) => n); } : null,
    // Of the platforms asked for only: their games' others would say what no one asked.
    others: on.size === 1 ? null
      : async () => ({ rows: topValues(have("platform"), b.have.platform, mask, critics, false, Infinity).filter(([p]) => !on.size || on.has(p)), href: (p) => skyHref("stats", besides("platform", p)) }),
    browse: (kind, value) => skyHref("browse", kind === "years" ? besides("years", value) : (() => { const p = new URLSearchParams(asks); if (!p.getAll(kind).includes(value)) p.append(kind, value); return p; })()),
    stats: (years) => skyHref("stats", besides("years", years)),
  };
}

// A part of the page that is drawn when the visitor comes near it: `fill` gives its elements, or none, and the part goes.
let near = null;
function later(fill) {
  const box = el("div", { class: "st-part" }, el("div", { class: "block-skeleton", "aria-hidden": "true" }));
  const draw = async () => {
    let made = null;
    try { made = (await fill()).filter(Boolean); } catch (e) { made = [el("p", { class: "dim", text: t("x_error") })]; }
    if (!made.length) { box.remove(); return; }
    box.replaceChildren(...made);
    bars(box);
    reveal(box);
  };
  if (near) { box._draw = draw; near.observe(box); } else draw();
  return box;
}

const avg = (v) => (v === null || v === undefined ? "" : t("x_st_avg", { n: fmt1.format(v) }));
const pct = new Intl.NumberFormat(LANG, { style: "percent", maximumFractionDigits: 0 });

function yearsPart({ rows, tops }, st) {
  if (rows.length < 3) return [];
  const said = rows.map(([y, n, c]) => [String(y), n, `${t("x_st_tip_year", { year: y, n: num(n) })}${c ? ` · ${avg(c)}` : ""}`]), many = new Map(rows.map(([y, n]) => [y, n]));
  // The timeline: a track to scroll sideways, a column a year with its best known games.
  const cols = tops.map(([y, games]) => el("li", { class: "yr" }, el("h4", {}, el("span", { text: String(y) }), st.stats ? el("a", { href: st.browse("years", `${y}-${y}`), text: countGames(many.get(y)) }) : el("small", { text: countGames(many.get(y)) })),
    el("ul", {}, ...games.map((g) => el("li", {}, card(g.href, g.kind, g.id, g.name, [score(g.renown)], g.pic))))));
  return [section(t("x_st_years"), ...columns(said, Math.max(1, Math.ceil(said.length / 7)), t("x_year"))),
    cols.length ? section(t("x_st_timeline"), el("ol", { class: "timeline-years", tabindex: "0", "aria-label": t("x_st_timeline") }, ...cols)) : null];
}
// A decade a card, over the years: the genres it had more of than the others, each with its share of the games then.
function erasPart(list, st) {
  if (list.length < 2) return [];
  return [section(t("x_st_eras"), el("p", { class: "dim", text: t("x_st_eras_note") }), el("ol", { class: "eras" }, ...list.map(([y, n, genres]) => {
    const to = Math.min(y + 9, new Date().getUTCFullYear());
    return el("li", {}, el("a", { href: st.stats(`${y}-${y + 9}`) }, el("h4", { text: `${y}–${to}` }), el("small", { text: countGames(n) }),
      el("ul", {}, ...genres.map(([g, share]) => el("li", {}, iconOf("genres", g), el("span", { text: labelOf("genres", g) }), el("b", { text: pct.format(share) }))))));
  })))];
}
// The genres as a map of bubbles: the area of each follows the number of games; a press opens the genre.
function genreMap(genres, st) {
  if (genres.length < 4) return null;
  const top = Math.max(...genres.map((g) => g[1]));
  return section(t("x_st_map"), el("div", { class: "bubbles" }, ...genres.map(([g, n]) => {
    const a = el("a", { class: "bubble", href: st.browse("genres", g), title: `${labelOf("genres", g)} · ${num(n)}` }, iconOf("genres", g), el("span", { class: "bn", text: labelOf("genres", g) }), el("small", { text: num(n) }));
    a.style.setProperty("--d", `${Math.round(72 + 96 * Math.sqrt(n / top))}px`);
    a.style.setProperty("--h", String(hueOf(g)));
    return a;
  })));
}
function groupsPart(st, { genres, modes, developers, publishers }) {
  const grid = el("div", { class: "fig-grid" }), list = (title, kind, rows, named) => { if (rows.length > (named ? 0 : 2)) grid.append(section(title, hbars(rows.map(([v, n, c]) => [named ? labelOf(kind, v) : v, n, avg(c), st.browse(kind, v), named ? iconOf(kind, v) : null])))); };
  list(t("x_st_genres"), "genres", genres, true);
  list(t("x_modes"), "modes", modes.map(([m, n]) => [m, n]), true);
  list(t("x_st_developers"), "developers", developers, false);
  list(t("x_st_publishers"), "publishers", publishers, false);
  return [genreMap(genres, st), grid.childElementCount ? grid : null];
}
function chosenPart({ best, gems }) {
  const games = (list) => el("ul", { class: "cardgrid carousel" }, ...list.map((g) =>
    el("li", {}, card(g.href, g.kind, g.id, g.name, [el("span", { class: `pct ${toneOf(g.critics)}`, text: String(g.critics) }), score(g.renown)], g.pic))));
  return [best.length ? section(t("x_st_best"), games(best)) : null, gems.length ? section(t("x_st_gems"), el("p", { class: "dim", text: t("x_st_gems_note") }), games(gems)) : null];
}
function othersPart({ rows, href }) {
  if (rows.length < 2) return [];
  // The fifteen with the most games in view, the others behind one fold (the same scale for all).
  const said = rows.map(([p, n, c]) => [choiceName(p), n, avg(c), href(p)]), top = Math.max(1, ...said.map((r) => r[1])), rest = said.slice(15);
  return [section(t("x_st_platforms"), hbars(said.slice(0, 15), top),
    rest.length ? el("details", { class: "as-table" }, el("summary", { text: `+${num(rest.length)}` }), hbars(rest, top)) : null)];
}
const lengthsPart = (rows, st) => (rows.length < 2 ? [] : [section(t("x_length"), hbars(rows.map(([key, n]) => [lengthName(key), n, saidLength(key, LANG), st.browse("length", key), icon("i-ui-hourglass")])), el("p", { class: "dim", text: t("x_tf_note") }))]);

// `platform`: the one whose own figures are asked; "" for those of every platform's games with what the address asks.
export async function statsView(platform, query) {
  leaveBrowse();
  sheet.hidden = true;
  results.hidden = true;
  setStatus(t("x_loading"));
  placeholders(statsBox);
  const here = location.hash;
  let st = null;
  if (platform) st = await ofPlatform(platform);
  else {
    const { b, v } = await askSky(query);
    await b.ready([], "critics");
    if (location.hash !== here) return;
    st = ofSky(b, v);
    sayBand(t("x_stats"), v.picked, { order: v.ids, match: v.mask, rank: [] });
    drawActive(b, v, "stats");
  }
  if (location.hash !== here) return;
  const { head } = st;
  setStatus("");
  if (near) near.disconnect();
  if (!head.games) { statsBox.replaceChildren(); nothing([action(t("x_clear"), "#all/stats")]); return; }
  near = "IntersectionObserver" in window ? new IntersectionObserver((entries, me) => { for (const e of entries) if (e.isIntersecting) { me.unobserve(e.target); e.target._draw(); } }, { rootMargin: "0px 0px 600px 0px" }) : null;
  const rated = Math.round((head.critics.n / head.games) * 100), parts = [el("div", {}, el("div", { class: "figs" },
    figure(t("x_st_games"), head.games, 0, 0), figure(t("x_st_mean"), head.critics.mean, 1, 1),
    figure(`${t("x_st_rated")} (%)`, rated, 0, 2), figure(t("x_score"), head.renown.mean, 1, 3)), el("p", { class: "dim", text: t("x_st_note", { n: num(head.games), date: st.date || "" }) }))];
  if (head.critics.n) {
    const bins = head.critics.hist.map((n, i) => [`${i * 10}`, n, t("x_st_tip_bin", { from: i * 10, to: i === 9 ? 100 : i * 10 + 9, n: num(n) })]);
    parts.push(section(t("x_st_critics_dist"), ...columns(bins, 1, t("x_critics"))));
  }
  parts.push(later(async () => yearsPart(await st.years(), st)));
  if (st.eras) parts.push(later(async () => erasPart(await st.eras(), st)));
  parts.push(later(async () => groupsPart(st, await st.groups())));
  if (st.lengths) parts.push(later(async () => lengthsPart(await st.lengths(), st)));
  parts.push(later(async () => chosenPart(await st.chosen())));
  if (st.others) parts.push(later(async () => othersPart(await st.others())));
  statsBox.replaceChildren(...parts);
  statsBox.hidden = false;
  bars(statsBox);
  countUp(statsBox);
  reveal(statsBox);
}

// One tooltip for every chart's marks (data-tip), placed by the pointer; a mark's figures are in its table too.
document.addEventListener("pointerover", (e) => {
  const m = e.target.closest && e.target.closest("[data-tip]");
  if (!m) { tipBox.hidden = true; return; }
  tipBox.textContent = m.dataset.tip;
  tipBox.hidden = false;
});
document.addEventListener("pointermove", (e) => {
  if (tipBox.hidden) return;
  const w = tipBox.offsetWidth, x = Math.min(window.innerWidth - w - 8, Math.max(8, e.clientX - w / 2));
  tipBox.style.left = `${x}px`;
  tipBox.style.top = `${Math.max(8, e.clientY - tipBox.offsetHeight - 14)}px`;
});
