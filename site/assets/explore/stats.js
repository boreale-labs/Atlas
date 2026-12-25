// A platform's figures (#<platform>/stats): the charts, the timeline and the map.
import { leaveBrowse } from "./browse.js";
import { placeholders } from "./chrome.js";
import { $, LANG, S, countGames, el, get, iconOf, labelOf, num, results, sheet, t } from "./core.js";
import { svgEl } from "./land.js";
import { hueOf, toneOf } from "./media.js";
import { setStatus } from "./router.js";
import { section } from "./search.js";
import { bars, card, countUp, reveal, score } from "./tiles.js";

// The platform's figures: stats.json, condensed at the build (tools/site_data.py `stats()`), and x/stats.json,
// every platform's headline figures side by side. One hue for every series (Boréale's ice): one measure a chart.
export const statsBox = $("x-stats"), playBox = $("x-play"), tipBox = $("x-tip");
export const fmt1 = new Intl.NumberFormat(LANG, { maximumFractionDigits: 1 });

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
    el("div", { class: "r-zones" }, ...items.map(([label, , tip], i) => el("div", { class: "r-zone", "data-tip": tip }, el("small", { text: i % every === 0 || i === items.length - 1 ? label : "" })))));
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

export async function statsView(platform) {
  leaveBrowse();
  sheet.hidden = true;
  results.hidden = true;
  setStatus(t("x_loading"));
  placeholders(statsBox);
  const [st, every] = await Promise.all([get(`x/${platform}/stats.json`), get("x/stats.json").catch(() => null)]);
  const avg = (v) => (v === null || v === undefined ? "" : t("x_st_avg", { n: fmt1.format(v) }));
  const browseBy = (kind, value) => `#${platform}/browse?${new URLSearchParams([[kind, value]])}`;
  const parts = [];
  const share = st.games ? Math.round((st.critics.n / st.games) * 100) : 0;
  const figs = el("div", { class: "figs" },
    figure(t("x_st_games"), st.games, 0, 0), figure(t("x_st_mean"), st.critics.mean, 1, 1),
    figure(`${t("x_st_rated")} (%)`, share, 0, 2), figure(t("x_score"), st.renown.mean, 1, 3));
  parts.push(el("div", {}, figs, el("p", { class: "dim", text: t("x_st_note", { n: num(st.games), date: st.generated || "" }) })));
  if (st.critics.n) {
    const bins = st.critics.hist.map((n, i) => [`${i * 10}`, n, t("x_st_tip_bin", { from: i * 10, to: i === 9 ? 100 : i * 10 + 9, n: num(n) })]);
    parts.push(section(t("x_st_critics_dist"), ...columns(bins, 1, t("x_critics"))));
  }
  if (st.years.length > 2) {
    const ys = st.years.map(([y, n, c]) => [String(y), n, `${t("x_st_tip_year", { year: y, n: num(n) })}${c ? ` · ${avg(c)}` : ""}`]);
    parts.push(section(t("x_st_years"), ...columns(ys, Math.max(1, Math.ceil(ys.length / 8)), t("x_year"))));
  }
  // The timeline: a track to scroll sideways, a column a year with its best known games.
  if (st.by_year && st.years.length > 2) {
    const cols = st.years.slice().reverse().map(([y, n]) => el("li", { class: "yr" }, el("h4", {}, el("span", { text: String(y) }), el("small", { text: countGames(n) })),
      el("ul", {}, ...(st.by_year[String(y)] || []).map(([id, name, r, pic]) => el("li", {}, card(`#${platform}/game/${encodeURIComponent(id)}`, platform, id, name, [score(r)], pic))))));
    parts.push(section(t("x_st_timeline"), el("ol", { class: "timeline-years", tabindex: "0", "aria-label": t("x_st_timeline") }, ...cols)));
  }
  // The genres as a map of bubbles: the area of each follows the number of games; a press opens the genre.
  if (st.genres.length > 3) {
    const top = Math.max(...st.genres.map((g) => g[1])), bubbles = st.genres.map(([g, n]) => {
      const d = Math.round(72 + 96 * Math.sqrt(n / top));
      const a = el("a", { class: "bubble", href: browseBy("genres", g), title: `${labelOf("genres", g)} · ${num(n)}` }, iconOf("genres", g), el("span", { class: "bn", text: labelOf("genres", g) }), el("small", { text: num(n) }));
      a.style.setProperty("--d", `${d}px`);
      a.style.setProperty("--h", String(hueOf(g)));
      return a;
    });
    parts.push(section(t("x_st_map"), el("div", { class: "bubbles" }, ...bubbles)));
  }
  const grid = el("div", { class: "fig-grid" });
  if (st.genres.length) grid.append(section(t("x_st_genres"), hbars(st.genres.map(([g, n, c]) => [labelOf("genres", g), n, avg(c), browseBy("genres", g), iconOf("genres", g)]))));
  if (st.modes && st.modes.length) grid.append(section(t("x_modes"), hbars(st.modes.map(([m, n]) => [labelOf("modes", m), n, "", browseBy("modes", m), iconOf("modes", m)]))));
  if (st.developers.length) grid.append(section(t("x_st_developers"), hbars(st.developers.map(([d, n, c]) => [d, n, avg(c), browseBy("developers", d)]))));
  if (st.publishers.length) grid.append(section(t("x_st_publishers"), hbars(st.publishers.map(([d, n, c]) => [d, n, avg(c), browseBy("publishers", d)]))));
  if (grid.childElementCount) parts.push(grid);
  const games = (list) => el("ul", { class: "cardgrid carousel" }, ...list.map(([id, name, c, r, pic]) =>
    el("li", {}, card(`#${platform}/game/${encodeURIComponent(id)}`, platform, id, name, [el("span", { class: `pct ${toneOf(c)}`, text: String(c) }), score(r)], pic))));
  if (st.best.length) parts.push(section(t("x_st_best"), games(st.best)));
  if (st.gems.length) parts.push(section(t("x_st_gems"), el("p", { class: "dim", text: t("x_st_gems_note") }), games(st.gems)));
  if (every && every.platforms.length > 1) {
    // The fifteen with the most games in view, the others behind one fold (the same scale for all).
    const rowsOf = every.platforms.map(([p, n, , c]) => [S._names[p] || p, n, avg(c), `#${p}/stats`]);
    const top = Math.max(1, ...rowsOf.map((r) => r[1]));
    const rest = rowsOf.slice(15);
    parts.push(section(t("x_st_platforms"), hbars(rowsOf.slice(0, 15), top),
      rest.length ? el("details", { class: "as-table" }, el("summary", { text: `+${num(rest.length)}` }), hbars(rest, top)) : null));
  }
  statsBox.replaceChildren(...parts);
  statsBox.hidden = false;
  bars(statsBox);
  countUp(statsBox);
  reveal(statsBox);
  setStatus("");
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
