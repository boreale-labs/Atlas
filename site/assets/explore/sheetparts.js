// The sections of a sheet, each a function that gives its element, or null when the game has nothing to say there.
import { BROWSABLE, LANG, MAKERS_KINDS, NOTION, PLATFORMS, S, STORES, STORE_NAMES, chip, countGames, el, fmt1, get, icon, labelOf, num, realDay, storePage, t, ymd } from "./core.js";
import { atlasScore, distribution, languageName, ownLanguage, recipe, techRows } from "./facts.js";
import { namedCover, readCurve, smallSky } from "./land.js";
import { drawHomebrew, homebrewRows } from "./homebrew.js";
import { cover, tileOrigins } from "./media.js";
import { dayOn, gameHref, joinedPlay, storeName, storeOnly } from "./platforms.js";
import { lengthView } from "./length.js";
import { trend } from "./tiles.js";
import { whileThere } from "./favs.js";
import { gameOf, library } from "./library.js";
import { seriesHref } from "./seriesfind.js";
import { startedOf } from "./seriesnext.js";
import { editionHref, showEditions } from "./editions.js";

export const part = (cls, title, ...content) => {
  const inside = content.flat().filter(Boolean);
  return inside.length ? el("section", { class: `g-sec ${cls}` }, title ? el("h2", { text: title }) : null, ...inside) : null;
};
// The ids a game goes by, a row a store: the sheet's own first, then the others. A title id is 16 digits, from 01 on a
// Switch and from 04 on a Switch 2. A platform without a store's id is keyed by the Wikidata item: that is no id of it.
const OWN_ID = /^(?!Q\d+$)[\w.-]+$/;
const ID_ROWS = [["switch", /^01[\dA-F]{14}$/], ["switch2", /^04[\dA-F]{14}$/], ["steam"], ["gog"], ["xbox"], ["ps"], ["epic"], ["3ds"], ["wikidata", /^Q\d+$/]];
export function idsOf(es, m = {}) {
  const on = (p) => es.filter((e) => e.p === p), own = (p) => on(p).map((e) => e.id), linked = (p) => (m.links || {})[p] || [];
  const found = {
    switch: [...own("switch"), ...on("switch").flatMap((e) => e.regions || [])],
    switch2: [...on("switch2").flatMap((e) => e.title_ids || []), ...own("switch2")],
    steam: [...own("steam"), ...linked("steam")],
    gog: [...own("gog"), ...on("gog").map((e) => e.slug), ...linked("gog")],
    xbox: [...own("xbox"), ...es.flatMap((e) => e.xbox || []), ...linked("xbox")],
    ps: [...linked("ps"), ...linked("ps_product")],
    epic: linked("epic"), "3ds": [...own("3ds"), ...linked("3ds")], wikidata: [m.qid],
  };
  return ID_ROWS.map(([p, shape = OWN_ID]) => ({ p, ids: [...new Set(found[p])].filter((id) => shape.test(id || "")) })).filter((r) => r.ids.length);
}

const ID_NAMES = { switch: "Nintendo Switch", switch2: "Nintendo Switch 2", steam: "Steam", gog: "GOG", xbox: "Xbox · Microsoft Store", ps: "PlayStation Store", epic: "Epic Games", "3ds": "Nintendo 3DS", wikidata: "Wikidata" };
const UNFOLDED = 2;       // other ids shown without being asked

// The ids of the game, each with its button to copy it: the main one of a store, then the others, apart.
export function ids(es, m) {
  const row = (id) => {
    const code = el("code", { text: id }), b = el("button", { type: "button", class: "quiet", text: t("x_tid_copy"), "aria-label": `${t("x_tid_copy")} ${id}`, "data-audience": "copy:id" });
    b.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(id);
        b.textContent = t("x_tid_copied");
        setTimeout(() => { b.textContent = t("x_tid_copy"); }, 1800);
      } catch (e) { getSelection().selectAllChildren(code); }
    });
    return el("li", {}, code, b);
  };
  const more = (p, others) => {
    if (!others.length) return null;
    const label = t(p === "switch" || p === "switch2" ? "x_tid_other" : "x_ids_more"), list = el("ul", { class: "others" }, ...others.map(row));
    return others.length > UNFOLDED ? el("details", {}, el("summary", { text: `${label} (${num(others.length)})` }), list) : [el("p", { class: "dim", text: label }), list];
  };
  return part("tid", t("x_id"), ...idsOf(es, m).map(({ p, ids: [main, ...others] }) => el("div", {},
    el("h3", { text: p === "switch" || p === "switch2" ? `${ID_NAMES[p]} · ${t("x_tid")}` : ID_NAMES[p] }), el("ul", {}, row(main)), ...[more(p, others)].flat().filter(Boolean))));
}

const mean = (xs) => Math.round(xs.reduce((a, b) => a + b, 0) / xs.length);
const bestKnown = (es) => es.filter((e) => e.popular).sort((x, y) => y.popular[0] - x.popular[0])[0];
export const criticsOf = (es) => { const c = es.map((e) => (e.popular ? e.popular[2] : 0)).filter(Boolean); return c.length ? mean(c) : 0; };

// What the players of the game's stores gave it: { sum, n, from }. A console whose store Atlas has no reviews of (the
// PlayStation's, the Switch's) shows Steam's for the same game, said to be the PC's.
function storeReviews(es, all) {
  const add = (rows) => rows.reduce((o, [store, [n, p]]) => ({ sum: o.sum + n * p, n: o.n + n, from: o.from.includes(store) ? o.from : [...o.from, store] }), { sum: 0, n: 0, from: [] });
  const own = add(es.flatMap((e) => [e.reviews, e.rating].filter((r) => r && r[0]).map((r) => [storeName(e.p), r])));
  if (own.n) return own;
  const pc = all.find((e) => e.p === "steam" && e.reviews && e.reviews[0]), spied = es.map((e) => e.steam).find((x) => x && x.positive + x.negative > 0);
  if (pc) return add([["Steam (PC)", pc.reviews]]);
  return spied ? add([["Steam (PC)", [spied.positive + spied.negative, (100 * spied.positive) / (spied.positive + spied.negative)]]]) : own;
}

// The players of a console whose store Atlas has no reviews of: Steam's reviews of the same game and IGDB's rating
// make one figure. Each weighs what it does in the Atlas score (facts.js): Steam twice IGDB, less with few reviews.
const pooled = (a, n, b, m) => { const x = 2 * (n / (n + 100)), y = m / (m + 30); return Math.round((a * x + b * y) / (x + y)); };

// Three figures at most: the critics, the players (the stores' reviews together, else IGDB's rating), the renown.
// The first two say whose they are and how many reviews they rest on. `all`: the game's platforms, when `es` is one of them.
// What a Switch 2 does not start as it is (tools/switch2_launch.py), with the system and the day it is known of.
const HELD = { update: "x_sw2_update", system: "x_sw2_system", refused: "x_sw2_refused" };
export function onSwitch2(es) {
  const held = es.map((e) => e.on_switch2).find((h) => h && HELD[h.rule]);
  return held ? part("sw2", t("x_sw2_title"), el("p", { text: t(HELD[held.rule], { system: held.above }) }),
    el("p", { class: "dim" }, `${t("x_sw2_as_of", { firmware: held.firmware, date: ymd(Number(held.checked.replace(/-/g, ""))) })} `,
      el("a", { href: SW2_LIST, target: "_blank", rel: "noreferrer noopener", text: `${t("x_sw2_list")} ↗` }))) : null;
}
const SW2_LIST = "https://github.com/SafeNut/NS2-Firmware-File-Documentation/wiki/blacklisted-titles";
export const howLong = (m) => { const drawn = lengthView(m.playtime, t, LANG); return drawn.length ? part("tf", t("x_tf_title"), ...drawn) : null; };

export function figures(es, all = es) {
  const list = [], best = bestKnown(es), store = storeReviews(es, all);
  const press = es.map((e) => e.critics).filter(Boolean).sort((x, y) => y[1] - x[1])[0];
  const voters = es.filter((e) => e.igdb_rating && e.igdb_rating[1] >= 20).sort((x, y) => y.igdb_rating[1] - x.igdb_rating[1])[0];
  const short = new Intl.NumberFormat(LANG, { notation: "compact", maximumSignificantDigits: 3 });
  const of = (n) => t("x_review_count", { n: short.format(n) });
  if (press) {
    // Only Metacritic's average is one machine's: the others count the reviews of the game on all of them.
    const wide = es.length === 1 && press[2] !== "Metacritic" ? t("x_critics_wide") : "";
    list.push([press[0], "", t("x_critics"), ["/ 100", press[2], of(press[1]), wide], t("x_critics_from", { source: press[2], n: num(press[1]) })]);
  }
  if (store.n) {
    const p = Math.round(store.sum / store.n), borrowed = store.from[0] === "Steam (PC)";
    if (borrowed && voters) {
      const [b, m] = voters.igdb_rating;
      list.push([pooled(store.sum / store.n, store.n, b, m), "", t("x_players_rating"), ["/ 100", store.from[0], of(store.n), "IGDB", of(m)], t("x_players_both", { a: num(p), n: num(store.n), b: num(b), m: num(m) })]);
    } else list.push([p, "%", t("x_players_rating"), [store.from.join(", "), of(store.n)], t("x_pooled", { p: num(p), n: num(store.n) })]);
  } else if (voters) list.push([voters.igdb_rating[0], "", t("x_players_rating"), ["/ 100", "IGDB", of(voters.igdb_rating[1])], t("x_players_help", { n: num(voters.igdb_rating[1]) })]);
  if (best && best.popular[0]) list.push([best.popular[0], "", t("x_score"), ["/ 100"], t("x_score_help")]);
  return list.length ? el("dl", { class: "g-figs" }, ...list.map(([v, unit, label, small, help]) => el("div", { title: help },
    el("dt", { text: label }), el("dd", {}, el("b", {}, el("span", { "data-count": String(v), text: num(v) }), unit ? `\u00a0${unit}` : null),
      el("small", {}, ...small.filter(Boolean).map((text) => el("span", { text }))))))) : null;
}

// The homebrew made for the game, each on Bivouac: the room is kept while their file comes, and goes when it does not.
export function homebrew(m) {
  if (!m.homebrew || !m.homebrew.length) return null;
  const box = el("section", { class: "g-sec hb hb-wait" }, el("h2", { text: t("x_hb_title") }));
  box.style.setProperty("--rows", String(m.homebrew.length));
  get("g/homebrew.json").then((doc) => {
    if (drawHomebrew(box, homebrewRows(doc, m.homebrew, LANG, S._folder || ""), t)) box.classList.remove("hb-wait"); else box.remove();
  }, () => box.remove());
  return box;
}

// Where and when: a row a platform, the oldest first; the ones nothing is known of but that they have the game share one.
// `also`: the platforms it is on as another entry, a link to that one's sheet each (tools/sky.py, elsewhere()). `owned`:
// the platforms the visitor has it on (library.js), marked as theirs.
export function whereToPlay(all, views, key, also = [], whole = "", owned = () => []) {
  const joined = joinedPlay(all), shopOnly = storeOnly(all), paged = all.some((e) => e !== shopOnly && e.xbox);
  const rows = all.filter((e) => e !== joined).map((e) => ({ e, day: e === shopOnly ? 0 : dayOn(e), rev: e.reviews || e.rating }))
    .sort((x, y) => (x.day || 99999999) - (y.day || 99999999) || ((y.e.popular || [0])[0] - (x.e.popular || [0])[0]));
  // A game of one platform: its name and its day are in the head already.
  if (rows.length === 1 && !also.length && !(rows[0].rev || rows[0].e.gamepass || rows[0].e.eaplay || rows[0].e.compatible || storePage(rows[0].e))) return null;
  const today = Number(new Date().toISOString().slice(0, 10).replace(/-/g, ""));
  const title = (e) => (joined && e.p === "ps5" ? "PlayStation 4 · 5" : e.p === "xbox" && e.devices && !e.devices.includes("xbox") ? storeName("msstore") : S._names[e.p] || e.p);
  const name = (e) => (views ? views.link(e.p, title(e)) : el("b", { text: title(e) }));
  const bare = rows.filter(({ e, day, rev }) => !day && !rev && !e.gamepass && !e.eaplay && !storePage(e)), folded = bare.length > 1 && bare.length < rows.length ? bare : [];
  const mine = ({ p }) => {
    const mark = el("strong", { text: `✓ ${t("x_where_mine")}` }), has = [p, ...(joined && p === "ps5" ? [joined.p] : [])];
    const draw = () => { const on = owned(); mark.hidden = all.length < 2 || !has.some((x) => on.includes(x)); };
    whileThere(mark, draw);
    draw();
    return mark;
  };
  const list = el("ul", { class: "g-rel" }, views && views.on ? el("li", { class: "all" }, views.link("", t("x_all_platforms"))) : null, ...rows.filter((r) => !folded.includes(r)).map(({ e, day, rev }) => {
    const shop = e === shopOnly && paged ? null : storePage(e), store = storeName(e.p), deck = e.tech && e.tech.deck;
    const notes = [mine(e), rev && rev[0] ? el("span", { text: t("x_reviews", { n: num(rev[0]), p: rev[1] }) }) : null,
      e.devices && e.devices.length > 1 ? el("span", { text: "Xbox, PC" }) : null, e.gamepass ? el("strong", { text: "Game Pass" }) : null, e.eaplay ? el("strong", { text: "EA Play" }) : null, deck >= 2 ? el("span", { text: `Steam Deck · ${t(`x_deck_${deck}`)}` }) : null,
      e.compatible && e !== shopOnly ? el("span", { text: t("x_also_runs", { platforms: e.compatible.map((p) => S._names[p] || p).join(", ") }) }) : null];
    return el("li", {}, name(e), el("span", { class: "when", text: e === shopOnly ? "" : !day ? t("x_no_day") : e.release && day <= today ? ymd(day) : t("x_coming", { date: ymd(day) }) }),
      el("p", { class: "notes" }, ...notes),
      shop ? el("a", { class: "shop", href: shop, rel: "noreferrer noopener", referrerpolicy: "no-referrer", target: "_blank", "aria-label": `${t("x_store")}: ${t("x_open_store", { store })}`, title: t("x_open_store", { store }) }, `${t("x_store")} ↗`) : null);
  }), folded.length || also.length ? el("li", { class: "also" }, el("span", { text: t("x_also") }), ...folded.flatMap(({ e }) => [name(e), mine(e)]),
    ...also.map(([p, kind, ref, called]) => el("a", { href: gameHref(kind, ref), text: called === whole ? storeName(p) : `${storeName(p)} (${called})` }))) : null);
  const dated = rows.filter((r) => r.day).map(({ e, day }) => ({ p: e.p, day, known: e.popular ? e.popular[0] : 0 }));
  return part("where", t("x_where"), smallSky(dated, key), list);
}

// A row of covers. A row: { kind, ref, name, pic, meta, tip }. The names hold on two lines, the whole one is in the title.
export function coverRow(cls, title, rows, here) {
  if (!rows.length) return null;
  const list = el("ul", { class: "g-cards", tabindex: "0", "aria-label": title }, ...rows.map((r) => {
    const a = el("a", { href: gameHref(r.kind, r.ref), title: r.tip ? `${r.name}\n${r.tip}` : r.name }, cover(tileOrigins(r.kind, r.ref, r.pic), () => namedCover(r.ref, r.name || r.ref)),
      el("b", { text: r.name || r.ref }), r.meta ? el("small", { text: r.meta }) : null);
    if (here && here(r)) a.setAttribute("aria-current", "page");
    // The visitor's own: finished, or theirs.
    const { s } = gameOf([`${r.kind}/${r.ref}`]) || {};
    if (s && s !== "wanted") a.append(el("i", { class: `g-mine ${s}`, role: "img", "aria-label": t(`x_lib_${s}`), title: t(`x_lib_${s}`) }, icon(s === "finished" ? "i-ui-check" : "i-ui-library")));
    return el("li", {}, a);
  }));
  return part(`wide ${cls}`, title, list);
}
const yearOf = (day) => (realDay(day) ? String(Math.floor(day / 10000)) : "");
// Its series: the games around it, with those the visitor has finished marked, and the way to all of them (tools/series.py).
export function seriesRow(m, es) {
  const whole = (m.series || []).map(([q, name, n]) => el("a", { class: "chip", href: seriesHref(q) }, icon("i-ui-layers"), name, el("small", { text: countGames(n) })));
  const row = m.family && m.family[1].length > 1 ? coverRow("series", t("x_same_series"), m.family[1].map(([kind, ref, name, day, pic]) => ({ kind, ref, name, pic, meta: yearOf(day) })),
    (r) => (r.kind === "u" ? r.ref === m.qid : es.some((e) => e.p === r.kind && e.id === r.ref))) : null;
  if (!whole.length) return row;
  const box = row || part("wide series", t("x_same_series"), el("span", {})), far = el("span", { class: "dim", role: "status" });
  box.append(el("p", { class: "g-whole" }, ...whole, far));
  // How far the visitor is in the first of them; the file is asked for when they have finished a game at all.
  if (library().some((g) => g.s === "finished")) get("x/series.json").then((d) => {
    const q = m.series[0][0], done = startedOf({ [q]: d.series[q] || [] }, true)[0];
    if (done) far.textContent = t("x_se_done", { done: num(done[1]), n: num(done[2]) });
  }, () => {});
  return box;
}
const NOTIONS = { g: "genres", t: "themes", m: "modes", p: "perspectives", y: "styles", o: "moods", h: "gameplay", c: "content", a: "access" };
const notion = (x) => { const [k, v] = [x.slice(0, 1), x.slice(2)]; return NOTIONS[k] ? labelOf(NOTIONS[k], v) : ""; };
// The figure under a similar game is left to its tip: what the two have in common says more.
export const similarRow = (m) => coverRow("alike", t("x_similar"), (m.similar || []).map(([kind, ref, name, s, pic, shared]) => {
  const common = (shared || []).map(notion).filter(Boolean), pct = t("x_alike_pct", { n: num(s) });
  return { kind, ref, name, pic, meta: common[0] || pct, tip: common.length ? `${pct}\n${t("x_in_common")} · ${common.join(", ")}` : "" };
}));
export const studioRow = (m) => coverRow("studio", t("x_studio"), (m.studio || []).map(([kind, ref, name, pic]) => ({ kind, ref, name, pic })));

export function about(m) {
  const texts = m.wd && m.wd.about, own = LANG.split("-")[0], l = texts && (texts[own] ? own : texts.en ? "en" : "");
  if (!l) return null;
  const page = m.wd.wiki && m.wd.wiki[l], credit = t("x_wikipedia_text");
  return part("about", t("x_about"), el("p", { lang: l, text: texts[l] }),
    el("p", { class: "dim" }, page ? el("a", { href: `https://${l}.wikipedia.org/wiki/${page}`, rel: "noreferrer noopener", referrerpolicy: "no-referrer", text: `${credit} ↗` }) : credit));
}

// Why it is trending: how much more it is read than usual, in which languages, on which day, and what the calendar
// says of that time (tools/reasons.py). Facts beside the rise, not its proven cause: the words say no more.
function risen(es) {
  const rise = (es.find((e) => e.rise) || {}).rise;
  if (!rise) return null;
  const today = Number(new Date().toISOString().slice(0, 10).replace(/-/g, "")), name = (p) => S._names[p] || p;
  const say = {
    out: ([, day, p]) => t("x_rise_out", { platform: name(p), date: ymd(day) }),
    soon: ([, day, p]) => t(day <= today ? "x_rise_out" : "x_rise_soon", { platform: name(p), date: ymd(day) }),
    years: ([, n]) => t("x_rise_years", { n: num(n) }),
    series: ([, day, p, id, title]) => el("a", { href: gameHref(p, id), text: t(day <= today ? "x_rise_series" : "x_rise_series_soon", { name: title, date: ymd(day) }) }),
  };
  const lines = (rise.why || []).filter(([kind]) => say[kind]).map((w) => say[w[0]](w));
  if (rise.langs && rise.langs.length) lines.push(t("x_rise_langs", { langs: rise.langs.slice(0, 3).map(([lang, share]) => `${languageName(lang)} (${num(share)}\u00a0%)`).join(", ") }));
  if (rise.peak) lines.push(t("x_rise_peak", { date: ymd(Number(rise.peak.replace(/-/g, ""))) }));
  if (rise.igdb > 0) lines.push(t("x_rise_igdb", { p: num(rise.igdb) }));
  return el("div", { class: "g-rise" }, el("p", {}, el("b", { text: t("x_rise_title") }), " ", t("x_rise_more", { p: num(rise.trend) })),
    el("ul", { class: "g-notes" }, ...lines.map((l) => el("li", {}, l))));
}

// How much Wikipedia read it, a week at a time, then in which languages.
export function reading(es) {
  const weeks = (es.find((e) => e.views) || {}).views, reach = (es.find((e) => e.reach) || {}).reach;
  const curve = [];
  if (weeks && weeks.length >= 4) {
    // The peak under the week's figure; a pointer over the curve reads the week under it there instead.
    const peak = t("x_views_peak", { n: num(Math.max(...weeks)) }), line = el("span", { text: peak }), svg = readCurve(weeks);
    svg.addEventListener("pointermove", (ev) => {
      const box = svg.getBoundingClientRect(), i = Math.max(0, Math.min(weeks.length - 1, Math.round(((ev.clientX - box.left) / box.width) * (weeks.length - 1))));
      line.textContent = i < weeks.length - 1 ? t("x_views_ago", { w: num(weeks.length - 1 - i), n: num(weeks[i]) }) : peak;
    });
    svg.addEventListener("pointerleave", () => { line.textContent = peak; });
    curve.push(el("p", { class: "lead" }, el("b", { text: num(weeks[weeks.length - 1]) }), " ", t("x_read_week"), " ", line), svg);
  }
  const rise = risen(es);
  const where = reach && reach.length > 1 ? el("details", { class: "g-more" }, el("summary", { text: t("x_reach_title") }), el("p", { class: "dim", text: t("x_reach_help") }),
    el("ul", { class: "g-reach" }, ...reach.map(([lang, share, rank, many, ratio]) => {
      const bar = el("i", { "aria-hidden": "true" });
      bar.style.setProperty("width", `${Math.max(2, share)}%`);
      return el("li", { class: ownLanguage(lang) ? "mine" : "" }, el("span", { text: languageName(lang) }), el("span", { class: "track" }, bar), el("b", { text: `${num(share)}\u00a0%` }),
        rank || ratio >= 1.3 || (ratio && ratio <= 0.7) ? el("small", {}, [rank ? t("x_reach_rank", { r: num(rank), n: num(many) }) : "", ratio && (ratio >= 1.3 || ratio <= 0.7) ? t("x_reach_ratio", { x: fmt1.format(ratio) }) : ""].filter(Boolean).join(" · ")) : null);
    }))) : null;
  return part("read", t("x_views_title"), curve, rise, where);
}

// What it is: each trait leads to the games that have it, with how many there are once its menus are in.
export function traits(m, home) {
  const kinds = Object.entries(m.traits || {}).filter(([kind]) => BROWSABLE.includes(kind));
  if (!kinds.length) return null;
  // A notion of a game on several platforms leads to all of theirs; a name (a studio, a series), whose list holds the most
  // common ones only, to its platform's.
  const wide = (kind) => (m.platforms || []).length > 1 && !!NOTION[kind];
  const dl = el("dl", { class: "g-traits" }, ...kinds.map(([kind, names]) => el("div", { class: MAKERS_KINDS.has(kind) ? "makers" : "" }, el("dt", { text: t(`x_${kind}`) }), el("dd", {}, ...names.map((n) => {
    const c = chip(kind, n, `#${wide(kind) ? "all" : home}/browse?${new URLSearchParams([[kind, n]])}`);
    c.dataset.kind = kind;
    c.dataset.value = n;
    return c;
  })))));
  const platform = S._names[home] || home;
  get(`x/${home}/facets.json`).then((f) => {
    for (const c of dl.querySelectorAll("a.chip")) {
      if (wide(c.dataset.kind)) continue;
      const found = ((f.facets || {})[c.dataset.kind] || []).find(([v]) => v === c.dataset.value);
      if (!found) continue;
      const sentence = t("x_trait_count", { n: num(found[1]), platform });
      // The name starts with the text on screen, the name then the count (label in name, WCAG 2.5.3).
      c.setAttribute("aria-label", `${c.textContent} ${sentence}`);
      c.title = sentence;
      c.append(" ", el("small", { text: num(found[1]) }));
    }
  }, () => {});
  return part("traits", t("x_traits"), dl);
}

// The facts, a line each: what it runs on, who made it, where it is set. A long list shows its first names and folds the rest.
export function sheetFacts(m, es) {
  const wd = m.wd || {}, tr = m.traits || {}, rows = [];
  const add = (label, list, first = 4) => { if (list && list.length) rows.push([label, list, first]); };
  for (const r of techRows(es, wd)) add(...r);
  for (const [role, key] of [["director", "x_director"], ["writer", "x_writer"], ["composer", "x_composer"]]) add(t(key), wd.team && wd.team[role]);
  add(t("x_setting"), wd.setting);
  add(t("x_based_on"), wd.based_on);
  if (wd.sold) add(t("x_sold"), [new Intl.NumberFormat(LANG, { notation: "compact", maximumFractionDigits: 1 }).format(wd.sold)]);
  add(t("x_awards"), (wd.awards || []).map(([name, year]) => (year ? `${name} (${year})` : name)), 2);
  add(t("x_tags"), tr.tags);
  add(t("x_keywords"), tr.keywords);
  const value = (list, first) => (list.length > first + 1
    ? el("details", {}, el("summary", {}, `${list.slice(0, first).join(", ")} `, el("span", { text: `+${num(list.length - first)}` })), list.slice(first).join(", ")) : list.join(", "));
  return part("g-facts", t("x_tech"), rows.length ? el("dl", {}, ...rows.map(([label, list, first]) => el("div", {}, el("dt", { text: label }), el("dd", {}, value(list, first))))) : null);
}

// The game among the others: the Atlas score and what it rests on, the trend, how it stands on its platform.
export function standing(es, multi) {
  const atlas = multi ? atlasScore(es) : null, best = bestKnown(es);
  if (!atlas && !best) return null;
  const items = el("ul", { class: "g-notes" }), chart = el("div", {});
  if (best && best.popular[1]) items.append(el("li", {}, `${t("x_trend")} `, trend(best.popular[1])));
  const steam = es.map((e) => e.steam).find((s) => s && (s.owners || s.ccu));
  if (steam) items.append(el("li", { text: t("x_steam_figures", { owners: num(steam.owners || 0), ccu: num(steam.ccu || 0) }) }));
  const critics = multi ? criticsOf(es) : best && best.popular[2];
  if (best) get(multi ? "x/all/stats.json" : `x/${best.p}/stats.json`).then((st) => {
    const q = (st.renown && st.renown.q) || [], platform = S._names[best.p] || best.p, avg = st.critics && st.critics.mean;
    const d = critics && avg ? Math.round(critics - avg) : 0;
    if (d) items.append(el("li", { text: t(`x_vs_${d > 0 ? "above" : "below"}${multi ? "_all" : ""}`, { d: num(Math.abs(d)), platform, avg: fmt1.format(avg) }) }));
    if (q.length) chart.append(distribution(q, best.popular[0], platform, multi));
  }, () => {});
  return part("standing", t("x_figures"), atlas ? el("p", { class: "atlas", title: t("x_atlas_help", { n: num(atlas.parts.length) }) }, el("b", { text: num(atlas.score) }), el("span", {}, t("x_atlas_score"), el("small", { text: "/ 100" }))) : null,
    atlas ? recipe(atlas) : null, items, chart);
}

// Its editions, what each has besides the game (editions.js), and on a bundle's sheet the games in it.
export function editions(m, es) {
  const box = el("section", { class: "g-sec eds" }), one = es.length === 1 ? `${es[0].p}/${es[0].id}` : "";
  return showEditions(box, (m.shelf || {}).editions, { say: t, tag: LANG, stores: (p) => storeName(p), link: (x) => x, here: one }) ? box : null;
}
export function inside(m) {
  const all = (m.shelf || {}).contains || [], there = all.filter((g) => g.id), gone = all.filter((g) => !g.id).map((g) => g.name);
  const row = coverRow("inside", t("x_ed_inside"), there.map((g) => ({ kind: g.platform || "u", ref: g.id, name: g.name, pic: g.pic })));
  const rest = gone.length ? el("p", { class: "dim", text: gone.join(" · ") }) : null;
  if (row && rest) row.append(rest);
  return row || (rest ? part("wide inside", t("x_ed_inside"), rest) : null);
}
// The games and the products it goes with: the game this is an edition of, the bundles it is in, what it was made anew from.
export function kin(m, es) {
  const { bundles = [], remake_of: from = [], remakes = [] } = m.shelf || {};
  const line = (href, name, small) => el("li", {}, el("a", { href }, el("span", { text: name }), small ? el("small", { text: small }) : null));
  const lines = (title, rows) => (rows.length ? [part("kin", t(title), el("ul", { class: "g-lines" }, ...rows))] : []);
  const game = (g) => line(editionHref(g), g.name, g.year ? String(g.year) : "");
  return [...lines("x_edition_of", es.filter((e) => e.edition_of).map((e) => line(gameHref(e.p, e.edition_of[0]), e.edition_of[1] || e.edition_of[0]))),
    ...lines("x_ed_bundles", bundles.map((b) => line(editionHref(b), b.name, `${b.games ? `${countGames(b.games)} · ` : ""}${storeName(b.platform)}`))),
    ...lines("x_ed_remake_of", from.map(game)), ...lines("x_ed_remakes", remakes.map(game))];
}

export function outside(m, es) {
  const wd = m.wd || {}, items = [], own = LANG.split("-")[0];
  const go = (label, href, small) => items.push(el("li", {}, el("a", { href, rel: "noreferrer noopener", referrerpolicy: "no-referrer" }, el("span", { text: `${label} ↗` }), small ? el("code", { text: small }) : null)));
  if (wd.web) go(t("x_official_site"), wd.web);
  // The visitor's language first (the catalogs' es-419, fr-CA, pt-BR… are Spanish, French, Portuguese), English after.
  const langs = [own, "en"].filter((l, i, all) => wd.wiki && wd.wiki[l] && all.indexOf(l) === i);
  for (const l of langs) go(langs.length > 1 ? `Wikipedia (${l})` : "Wikipedia", `https://${l}.wikipedia.org/wiki/${wd.wiki[l]}`);
  if (/^Q\d+$/.test(m.qid || "")) go("Wikidata", `https://www.wikidata.org/wiki/${m.qid}`);
  if (wd.pcgw) go("PCGamingWiki", `https://www.pcgamingwiki.com/wiki/${encodeURIComponent(wd.pcgw)}`);
  (wd.yt || []).filter((id) => /^[\w-]{11}$/.test(id)).forEach((id, i, all) => go(all.length > 1 ? `${t("x_trailer")} ${num(i + 1)}` : t("x_trailer"), `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`));
  for (const [p, ids] of Object.entries(m.links || {})) {
    if (p === "ps_product") continue;
    for (const other of ids) {
      const label = p === "ps" ? "PlayStation Store" : STORE_NAMES[p] || S._names[p] || p;
      if (PLATFORMS.includes(p)) { if (!es.some((e) => e.p === p)) items.push(el("li", {}, el("a", { href: gameHref(p, other) }, el("span", { text: `${label} →` })))); }
      else if (STORES[p]) go(label, STORES[p](other), other);
      else items.push(el("li", {}, el("span", { class: "plain" }, el("span", { text: label }), el("code", { text: other }))));
    }
  }
  return part("links", t("x_links"), items.length ? el("ul", { class: "g-lines" }, ...items) : null);
}
