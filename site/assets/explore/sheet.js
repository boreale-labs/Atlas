// A game's sheet: the head, the sections, the platforms.
import { lastBrowse } from "./browse.js";
import { toTop } from "./chrome.js";
import { BROWSABLE, LANG, MAKERS_KINDS, PLATFORMS, S, STORES, STORE_NAMES, SVG, chip, el, fold, get, icon, labelOf, num, realDay, search, sheet, storePage, t, ymd } from "./core.js";
import { atlasScore, distribution, languageName, ownLanguage, recipe, techBlock, timeline, trailerPlayer } from "./facts.js";
import { comparer, heart, noteRecent, share } from "./favs.js";
import { backdrop, drawnCover, gallery, hueOf, mood, pictureCover, pictures, proxied, toneOf } from "./media.js";
import { PC, SHORT, TINTS, dayOn, gameHref, platformTiles, ring, shortName, storeName } from "./platforms.js";
import { from, setStatus } from "./router.js";
import { section } from "./search.js";
import { barOff, keepScroll, pager, scrollFades, sectionBar, setKeepScroll } from "./sheetnav.js";
import { render } from "./show.js";
import { fmt1 } from "./stats.js";
import { bars, card, reveal, trend } from "./tiles.js";

// The way back, a round button kept in the corner (the label says where it goes, when it is not the list).
export function roundBack(href, where) {
  const label = where ? `${t("x_back")} · ${where}` : t("x_back");
  return el("a", { class: "back fab", href, title: label, "aria-label": label, text: "←" });
}

export function renderSheet(m, backHref, views) {
  if (barOff) barOff();
  document.body.classList.remove("x-sheet-find");
  sheet.replaceChildren();
  sheet.hidden = false;
  const es = m.platforms;
  // A sheet is the game's as a whole (several platforms: what they have in common, an Atlas score) or one
  // platform's, which takes its colour and holds what is its own (its store's reviews, its figures, its tech).
  const multi = es.length > 1;
  sheet.classList.toggle("platform", !multi);
// A sheet of several platforms takes a soft colour of its own, from the game's id (the same game, the same colour).
  sheet.classList.toggle("tinted", multi);
  if (multi) sheet.style.setProperty("--tint", `hsl(${hueOf(m.qid || m.id || m.name || "")} 55% 52%)`); else sheet.style.setProperty("--tint", TINTS[es[0].p] || `hsl(${hueOf(es[0].p)} 60% 50%)`);
  // The way back is a round button that stays in the corner of the window, not a link on the picture.
  const back = roundBack(backHref);
  const shown = pictures(es);
  const wide = shown.backdrops.length || shown.poster;
  const cover = wide ? null : shown.hero ? pictureCover(m, shown.hero, "hero") : drawnCover(m);
  const best = es.filter((e) => e.popular).sort((x, y) => y.popular[0] - x.popular[0])[0];
  const criticList = es.map((e) => (e.popular ? e.popular[2] : 0)).filter(Boolean);
  const critics = criticList.length ? Math.round(criticList.reduce((a, b) => a + b, 0) / criticList.length) : 0;
  const atlas = multi ? atlasScore(es) : null;
  const title = el("h2", { tabindex: "-1" }, m.name || m.id || "");
  const logo = shown.logo ? el("img", { class: "logo", src: proxied(shown.logo, 560), alt: "", decoding: "async", referrerpolicy: "no-referrer" }) : null;
  const rings = el("div", { class: "rings" });
  if (atlas) {
    rings.append(ring(atlas.score, t("x_atlas_score"), t("x_atlas_help", { n: num(atlas.parts.length) })));
    rings.lastChild.classList.add("atlas");
  }
  if (best && !multi) rings.append(ring(best.popular[0], t("x_score"), t("x_score_help")));
  if (critics) rings.append(ring(critics, t("x_critics"), t("x_critics_help")));
  // The players' rating (IGDB, from 20 ratings) and each store's share of good reviews are rings too.
  const voters = es.filter((e) => e.igdb_rating && e.igdb_rating[1] >= 20).sort((x, y) => y.igdb_rating[1] - x.igdb_rating[1])[0];
  if (voters) rings.append(ring(voters.igdb_rating[0], t("x_players_rating"), t("x_players_help", { n: num(voters.igdb_rating[1]) })));
  for (const e of multi ? [] : es) {
    for (const r of [e.reviews, e.rating]) {
      if (r && r[0]) rings.append(ring(r[1], storeName(e.p), t("x_store_help", { p: r[1], n: num(r[0]), store: storeName(e.p) })));
    }
  }
  // The platforms are the tiles' where there are several: the line under the title is then the id alone (and its
  // missing name). The Wikidata item is among the links.
  const ids = el("p", { class: "ids" }, es.length === 1 ? el("span", { class: "badge", text: S._names[es[0].p] || es[0].p }) : null,
    m.name && m.id ? el("code", { text: m.id }) : null,
    !multi && es[0].gamepass ? el("span", { class: "chip", text: "Game Pass" }) : null,
    !multi && es[0].tech && es[0].tech.deck >= 2 ? el("span", { class: "chip", text: `Steam Deck · ${t(`x_deck_${es[0].tech.deck}`)}` }) : null,
    !m.name ? el("small", { text: t("x_no_name") }) : null);
  // One line under the title that says what the game is, from what the sheet already holds: genres, studio, year.
  const tr = m.traits || {}, born = es.filter((e) => e.release && dayOn(e) === e.release).map((e) => e.release).filter(realDay);
  const tag = [(tr.genres || []).slice(0, 2).map((g) => labelOf("genres", g)).join(", "), (tr.developers || [])[0],
    born.length ? String(Math.floor(Math.min(...born) / 10000)) : ""].filter(Boolean).join(" · ");
  const tagline = tag ? el("p", { class: "tagline", text: tag }) : null;
  const info = el("div", { class: "info" }, logo, title, tagline, ids.childElementCount ? ids : null,
    rings.childElementCount ? rings : null, null);
  // On a platform's own sheet: its store, and the way back to the game's sheet of all its platforms.
  const p1 = es[0], shop = !multi && storePage(p1)
    ? el("a", { class: "chip store-link", href: storePage(p1), rel: "noreferrer noopener", referrerpolicy: "no-referrer", target: "_blank", "aria-label": t("x_open_store", { store: storeName(p1.p) }) },
      el("span", { class: "long", text: t("x_open_store", { store: storeName(p1.p) }) }), el("span", { class: "short", text: storeName(p1.p) }), " ↗") : null;
  const top = shop ? el("div", { class: "topline" }, shop) : null;
  const head = el("header", { class: wide ? "masthead" : "" }, top, cover,
    wide ? el("div", { class: "banner" }, shown.poster ? pictureCover(m, shown.poster, "poster") : null, info) : info);
  if (logo) {
    logo.addEventListener("load", () => head.classList.add("has-logo"));
    logo.addEventListener("error", () => logo.remove());
  }
  if (wide) sheet.append(backdrop(shown.backdrops, shown.poster));
  mood(wide ? (shown.backdrops[0] || shown.poster) : null, sheet);
  sheet.style.setProperty("--par", "0");
  sheet.classList.toggle("with-backdrop", !!wide);
  noteRecent(m, es);
  // The way back, the steps through the list, the search, the comparison, the share and the heart: they float in the window's corners
  // and bottom, and on a phone make one bar at its foot (explorer.css); outside the head, whose entrance animation would
  // make it their frame. The search, a phone's only (its search box is folded away on a sheet), brings the box back.
  const find = el("button", { type: "button", class: "find fab", title: t("x_search"), "aria-label": t("x_search") }, icon("i-ui-search"));
  find.addEventListener("click", () => { document.body.classList.add("x-sheet-find"); toTop(() => search.focus()); });
  sheet.append(el("div", { class: "dock" }, ...[back, pager(es), find, comparer(m, es), share(m), heart(m, es)].filter(Boolean)), head);
  if (!multi) {
    sheet.append(el("span", { class: "sheet-wm", "aria-hidden": "true" }, icon(PC.has(es[0].p) ? "i-d-pc" : "i-d-console"), el("b", { text: SHORT[es[0].p] || es[0].p.toUpperCase() })));
  }

  if (views) {
    const href = (p) => `${gameHref("u", views.qid)}${p ? `?p=${encodeURIComponent(p)}` : ""}`;
    const one = (p, text) => {
      const a = el("a", { class: "chip view", href: href(p), text });
      if (p === views.on) a.setAttribute("aria-current", "true");
      if (p) a.style.setProperty("--tint", TINTS[p] || `hsl(${hueOf(p)} 60% 50%)`);
      // The same sheet, said another way: the place in the page is kept, and the address is replaced, so that the way
      // back leaves the sheet in one step (a link all the same: it opens in a new tab, and can be shared).
      a.addEventListener("click", (ev) => {
        if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button) return;
        ev.preventDefault();
        setKeepScroll(window.scrollY);
        history.replaceState(history.state, "", a.href);
        render();
      });
      return a;
    };
    sheet.append(el("nav", { class: "viewswitch", "aria-label": t("x_view_of") }, one("", t("x_all_platforms")), ...views.all.map((e) => one(e.p, shortName(e.p)))));
  }

  const stats = el("dl", { class: "stats" });
  const stat = (label, value) => { if (value !== null && value !== undefined && value !== "") stats.append(el("div", {}, el("dt", { text: label }), el("dd", {}, value))); };
  // A store's reviews: the share of good ones large, in the rings' colours, how many under it.
  // (The stores' shares of good reviews and the players' rating are rings in the head; their counts here.)
  if (multi) {
    // The game as a whole: the stores' reviews pooled, how many platforms, the renown on average.
    let n = 0, sum = 0;
    for (const e of es) for (const r of [e.reviews, e.rating]) if (r && r[0]) { n += r[0]; sum += r[0] * r[1]; }
    if (n) {
      // The share of good reviews large in the rings' colours, a thin bar under it, how many reviews beside the word.
      const pct = Math.round(sum / n);
      stats.append(el("div", { class: "rev pooled" }, el("dt", { text: t("x_pooled_label") }),
        el("dd", {}, el("span", { class: `pct ${toneOf(pct)}`, text: `${num(pct)} %` }), el("small", { text: t("x_pooled_value", { n: num(n) }) }),
          el("span", { class: "bar wide", "aria-hidden": "true" }, el("i", { "data-w": String(pct) })))));
    }
    if (best) stat(t("x_score"), String(best.popular[0]));
  } else {
    if (best && best.popular[1]) stat(t("x_trend"), trend(best.popular[1]));
    for (const e of es) {
      for (const r of [e.reviews, e.rating]) if (r && r[0]) stat(storeName(e.p), t("x_review_count", { n: num(r[0]) }));
    }
  }
  const out = es.filter((e) => e.release && dayOn(e) === e.release).map((e) => e.release);   // not a date from before the platform
  const soon = es.map((e) => e.upcoming).filter(Boolean);
  if (out.length) stat(t("x_release"), ymd(Math.min(...out)));
  else if (soon.length) stat(t("x_release"), t("x_coming", { date: ymd(Math.min(...soon)) }));
  if (stats.childElementCount) sheet.append(stats);
  if (atlas) sheet.append(recipe(atlas));
  // Where the game stands on its platform (its stats.json, a few kB, asked after the sheet is drawn).
  if (best) {
    const where = el("p", { class: "insights", hidden: "" });
    sheet.append(where);
    // A game on several platforms stands among the games of all of them (each once, its best renown, its critics' mean:
    // x/all/stats.json); a game on one, among its platform's.
    get(multi ? "x/all/stats.json" : `x/${best.p}/stats.json`).then((st) => {
      const plat = S._names[best.p] || best.p, items = [];
      const q = (st.renown && st.renown.q) || [];
      if (q.length) {
        const p = Math.round((q.filter((x) => x < best.popular[0]).length / q.length) * 100);
        if (p >= 50) items.push(el("span", { class: "chip insight" }, multi ? t("x_rank_all", { p: num(p) }) : t("x_rank", { p: num(p), platform: plat })));
      }
      const c = multi ? critics : best.popular[2], avg = st.critics && st.critics.mean;
      if (c && avg) {
        const d = Math.round(c - avg);
        if (d) items.push(el("span", { class: `chip insight ${d > 0 ? "above" : "below"}` },
          multi ? t(d > 0 ? "x_vs_above_all" : "x_vs_below_all", { d: num(Math.abs(d)), avg: fmt1.format(avg) })
            : t(d > 0 ? "x_vs_above" : "x_vs_below", { d: num(Math.abs(d)), platform: plat, avg: fmt1.format(avg) })));
      }
      where.replaceChildren(...items);
      where.hidden = !items.length;
      if (q.length) where.after(distribution(q, best.popular[0], plat, multi));
    }, () => where.remove());
  }
  for (const e of es) {
    if (e.steam && (e.steam.owners || e.steam.ccu)) {
      sheet.append(el("p", { class: "dim figures", text: t("x_steam_figures", { owners: num(e.steam.owners || 0), ccu: num(e.steam.ccu || 0) }) }));
      break;
    }
  }

  // Wide screens: the story (pictures, traits, text, alike games) beside what stays in view (the facts, platforms, team, links).
  const main = el("div", { class: "main" }), side = el("aside", { class: "side" });
  sheet.append(el("div", { class: "cols" }, main, side));
  const shots = gallery(shown.shots);
  if (shots) main.append(shots);
  // The trailer comes right after the screenshots (the same column on a wide screen, the story's end on a phone).
  const trailerIds = ((m.wd || {}).yt || []).filter((id) => /^[\w-]{11}$/.test(id));
  if (trailerIds.length) main.append(section(t("x_trailer"), trailerPlayer(trailerIds[0])));

  // A trait is a way into the platform's games with it: the studio's, the series', the genre's page is the browse view filtered.
  const home = (es[0] && es[0].p) || from || PLATFORMS[0];
  const traitHref = (kind, value) => (BROWSABLE.includes(kind) ? `#${home}/browse?${new URLSearchParams([[kind, value]])}` : undefined);
  if (m.traits) {
    const dl = el("dl", { class: "traits" });
    for (const [kind, names] of Object.entries(m.traits)) {
      dl.append(el("div", { class: MAKERS_KINDS.has(kind) ? "makers" : "" }, el("dt", {}, icon(`i-k-${kind}`), t(`x_${kind}`)), el("dd", {}, ...names.map((n) => {
        const c = chip(kind, n, traitHref(kind, n));
        if (c.href) { c.dataset.kind = kind; c.dataset.value = n; }
        return c;
      }))));
    }
    main.append(dl);
    scrollFades(dl);
    // How many games of the platform have it, once its menus are in (a few kB, the browse view's own).
    const homeName = S._names[home] || home;
    get(`x/${home}/facets.json`).then((f) => {
      for (const c of dl.querySelectorAll("a.chip[data-kind]")) {
        const found = ((f.facets || {})[c.dataset.kind] || []).find(([v]) => v === c.dataset.value);
        if (!found) continue;
        const sentence = t("x_trait_count", { n: num(found[1]), platform: homeName });
        const label = c.textContent;
        c.append(el("small", { class: "n", text: num(found[1]) }));
        c.title = sentence;
        c.setAttribute("aria-label", `${label}: ${sentence}`);
      }
    }, () => {});
  }
  const technical = techBlock(es, m.wd);       // the platforms' together: where it runs, languages, ages, options, the engine
  if (technical) side.append(technical);

  if (es.length > 1) {
    side.append(section(t("x_by_platform"),
      // The rings on the tiles are the game's renown on that platform (not a rating): said once, under the title.
      es.some((e) => e.popular) ? el("p", { class: "dim ring-note", text: `${t("x_score")} / 100` }) : null,
      el("ul", { class: "byplat" }, ...platformTiles(es)), timeline(es)));
  }

  // The first lines of the Wikipedia page, in the visitor's language else English, with its credit (CC BY-SA 4.0).
  const about = m.wd && m.wd.about;
  if (about) {
    const own = LANG.split("-")[0], l = about[own] ? own : about.en ? "en" : null;
    if (l) {
      const page = m.wd.wiki && m.wd.wiki[l];
      main.append(section(t("x_about"), el("div", { class: "about" },
        el("p", { text: about[l] }),
        page ? el("p", { class: "dim" }, el("a", { class: "out-link", href: `https://${l}.wikipedia.org/wiki/${page}`, rel: "noreferrer noopener", referrerpolicy: "no-referrer", text: `${t("x_wikipedia_text")} ↗` })) : el("p", { class: "dim", text: t("x_wikipedia_text") }))));
    }
  }

  // Where the game is read on Wikipedia: its pages' views by language, as shares (tools/trends.py's reach.json), the
  // visitor's own language marked. Bars for the eye; the names and the figures are the text.
  const reach = (es.find((e) => e.reach) || {}).reach;
  const reachBox = reach && reach.length > 1 ? el("figure", { class: "reach" }, el("figcaption", { class: "dim", text: t("x_reach_help") }),
    el("ul", {}, ...reach.map(([lang, share, rank, many, ratio]) => {
      const bar = el("i", { "aria-hidden": "true" });
      bar.style.setProperty("width", `${Math.max(2, share)}%`);
      // Among the platform's best known games read in that language: its rank, and whether it is read there more or
      // less than games are (its share against the language's share of all the views).
      const notes = [];
      if (rank) notes.push(el("span", { class: "reach-rank", title: t("x_reach_rank_tip", { n: num(many) }), tabindex: "0",
        text: t("x_reach_rank", { r: num(rank), n: num(many) }) }));
      if (ratio && (ratio >= 1.3 || ratio <= 0.7)) {
        const up = ratio >= 1;
        notes.push(el("span", { class: `reach-ratio ${up ? "reach-hi" : "reach-lo"}`, tabindex: "0", title: t("x_reach_ratio", { x: fmt1.format(ratio) }),
          "aria-label": t("x_reach_ratio", { x: fmt1.format(ratio) }), text: `${up ? "▲" : "▼"} ×${fmt1.format(ratio)}` }));
      }
      return el("li", { class: ownLanguage(lang) ? "mine" : "" }, el("span", { class: "reach-lang", text: languageName(lang) }),
        el("span", { class: "reach-track" }, bar), el("span", { class: "reach-n", text: `${num(share)} %` }),
        notes.length ? el("span", { class: "reach-notes" }, ...notes) : null);
    }))) : null;

  // How much Wikipedia read the game, a week at a time (the best known games': tools/trends.py).
  const curve = (es.find((e) => e.views) || {}).views;
  if (curve && curve.length >= 4) {
    const W = 240, H = 48, top = Math.max(...curve, 1), step = W / (curve.length - 1);
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.setAttribute("class", "curve");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", t("x_views_curve", { n: curve.length, first: num(curve[0]), last: num(curve[curve.length - 1]) }));
    const points = curve.map((v, i) => `${(i * step).toFixed(1)},${(H - 3 - (v / top) * (H - 8)).toFixed(1)}`);
    const area = document.createElementNS(SVG, "polygon");
    for (const [k, v] of [["points", `0,${H} ${points.join(" ")} ${W},${H}`], ["fill", "currentColor"], ["opacity", "0.15"]]) area.setAttribute(k, v);
    const line = document.createElementNS(SVG, "polyline");
    for (const [k, v] of [["points", points.join(" ")], ["fill", "none"], ["stroke", "currentColor"], ["stroke-width", "2"], ["stroke-linejoin", "round"], ["pathLength", "1"]]) line.setAttribute(k, v);
    svg.append(area, line);
    // The peak and the latest week are marked; a pointer over the curve reads the week under it.
    const mark = (i, cls) => {
      const dot = document.createElementNS(SVG, "circle");
      for (const [k, v] of [["cx", (i * step).toFixed(1)], ["cy", (H - 3 - (curve[i] / top) * (H - 8)).toFixed(1)], ["r", "3"], ["class", cls]]) dot.setAttribute(k, v);
      svg.append(dot);
    };
    mark(curve.indexOf(top), "peak");
    if (curve.indexOf(top) !== curve.length - 1) mark(curve.length - 1, "now");
    const tipText = el("span", { class: "views-tip", "aria-hidden": "true", hidden: "" });
    const wrap = el("div", { class: "views" }, svg, tipText);
    svg.addEventListener("pointermove", (ev) => {
      const box = svg.getBoundingClientRect(), i = Math.max(0, Math.min(curve.length - 1, Math.round(((ev.clientX - box.left) / box.width) * (curve.length - 1))));
      const ago = curve.length - 1 - i;
      tipText.textContent = ago ? t("x_views_ago", { w: String(ago), n: num(curve[i]) }) : num(curve[i]);
      tipText.style.setProperty("left", `${((i * step) / W) * 100}%`);
      tipText.hidden = false;
    });
    svg.addEventListener("pointerleave", () => { tipText.hidden = true; });
    main.append(section(t("x_views_title"), el("div", { class: "views-box" }, wrap,
      el("p", { class: "dim", text: `${t("x_views_peak", { n: num(top) })} · ${t("x_views_curve", { n: curve.length, first: num(curve[0]), last: num(curve[curve.length - 1]) })}` }))));
  }
  if (reachBox) main.append(section(t("x_reach_title"), reachBox));

  const won = m.wd && m.wd.awards;
  if (won && won.length) {
    // Four are shown, the others fold behind "See all n".
    const list = el("ul", { class: "awards" }, ...won.map(([name, year], i) => el("li", i >= 4 ? { class: "extra", hidden: "" } : {}, el("span", { class: "chip", text: year ? `${name} (${year})` : name }))));
    const sect = section(t("x_awards"), list);
    if (won.length > 5) {
      const more = el("button", { type: "button", class: "see", "aria-expanded": "false", text: t("x_see_all", { n: num(won.length) }) });
      more.addEventListener("click", () => {
        const open = more.getAttribute("aria-expanded") !== "true";
        for (const li of list.querySelectorAll("li.extra")) li.hidden = !open;
        more.setAttribute("aria-expanded", String(open));
        more.textContent = open ? t("x_see_less") : t("x_see_all", { n: num(won.length) });
      });
      sect.append(more);
    } else for (const li of list.querySelectorAll("li.extra")) li.hidden = false;
    main.append(sect);
  }

  const team = m.wd && m.wd.team;
  if (team) {
    const dl = el("dl", { class: "traits" });
    for (const [role, key] of [["director", "x_director"], ["composer", "x_composer"], ["writer", "x_writer"]]) {
      if (team[role] && team[role].length) dl.append(el("div", {}, el("dt", { text: t(key) }), el("dd", {}, ...team[role].map((n) => el("span", { class: "chip", text: n })))));
    }
    scrollFades(dl);
    if (dl.childElementCount) side.append(section(t("x_team"), dl));
  }

  // Its background, from Wikidata: where and when it is set, what it is based on, the copies sold.
  const wdb = m.wd || {};
  if ((wdb.setting && wdb.setting.length) || (wdb.based_on && wdb.based_on.length) || wdb.sold) {
    const dl = el("dl", { class: "traits" });
    const line = (label, ...content) => dl.append(el("div", {}, el("dt", { text: label }), el("dd", {}, ...content)));
    if (wdb.setting && wdb.setting.length) line(t("x_setting"), ...wdb.setting.map((x) => el("span", { class: "chip", text: x })));
    if (wdb.based_on && wdb.based_on.length) line(t("x_based_on"), ...wdb.based_on.map((x) => el("span", { class: "chip", text: x })));
    if (wdb.sold) line(t("x_sold"), el("span", { class: "chip", text: new Intl.NumberFormat(LANG, { notation: "compact", maximumFractionDigits: 1 }).format(wdb.sold) }));
    scrollFades(dl);
    side.append(section(t("x_background"), dl));
  }

  // The games of its series, oldest first (the build's `family`): the one on this sheet marked.
  if (m.family && m.family[1].length > 1) {
    main.append(section(`${t("x_series")} · ${labelOf("series", m.family[0])}`, el("ul", { class: "cardgrid family carousel" }, ...m.family[1].map(([kind, ref, name, when, pic]) => {
      const here = kind === "u" ? ref === m.qid : es.some((e) => e.p === kind && e.id === ref);
      const c = card(gameHref(kind, ref), kind, ref, name, realDay(when) ? [el("span", { class: "dim", text: String(Math.floor(when / 10000)) })] : [], pic);
      if (here) { c.setAttribute("aria-current", "page"); c.classList.add("here"); }
      return el("li", {}, c);
    }))));
  }

  // Not the game itself (a platform's list can name the sheet of all its platforms, or one of them).
  // Nor another entry of it under the same name (an edition the links do not tie to it).
  // Nor the games of its series, which have their own row above.
  const kin = new Set(), kinNames = new Set();
  for (const [k, r, n] of (m.family && m.family[1]) || []) { kin.add(`${k}/${r}`); if (n) kinNames.add(fold(n)); }
  // Below ALIKE_MIN % it is a stretch, not a game like it: left out (no row at all if none is left).
  const ALIKE_MIN = 30;
  const alike = (m.similar || []).filter(([kind, ref, name, s]) => s >= ALIKE_MIN && !(kind === "u" && ref === m.qid) && !es.some((e) => e.p === kind && e.id === ref)
    && !(name && m.name && fold(name) === fold(m.name)) && !kin.has(`${kind}/${ref}`) && !(name && kinNames.has(fold(name))));
  if (alike.length) {
    // On a sheet of several platforms a game that is on one only says which; the figure is how alike, not how known.
    main.append(section(t("x_similar"), el("ul", { class: "cardgrid alike carousel" }, ...alike.map(([kind, ref, name, s, pic, shared]) =>
      el("li", {}, card(gameHref(kind, ref), kind, ref, name, [el("span", { class: "sim", text: t("x_alike_pct", { n: num(s) }) })], pic,
        { shared, badge: es.length > 1 && kind !== "u" ? S._names[kind] || kind : "" }))))));
  }
  for (const e of es) {
    if (e.edition_of) {
      const [o, name] = e.edition_of;
      main.append(section(t("x_edition_of"), el("ul", { class: "cardgrid" }, el("li", {}, card(gameHref(e.p, o), e.p, o, name, [])))));
    }
  }
  if (m.editions) {
    main.append(section(t("x_editions"), el("ul", { class: "cardgrid" }, ...m.editions.map(([kind, ref, name]) =>
      el("li", {}, card(gameHref(kind, ref), kind, ref, name, []))))));
  }
  const wd = m.wd || {};
  const outside = [];
  const open = (label, href) => outside.push(el("li", {}, el("a", { class: "out-link", href, rel: "noreferrer noopener", referrerpolicy: "no-referrer", text: `${label} ↗` })));
  if (wd.web) open(t("x_official_site"), wd.web);
  if (/^Q\d+$/.test(m.qid || "")) open("Wikidata", `https://www.wikidata.org/wiki/${m.qid}`);
  if (wd.wiki) {
    // The visitor's language first (the catalogs' es-419, fr-CA, pt-BR… are Spanish, French, Portuguese), English after.
    const own = LANG.split("-")[0], langs = [own, "en"].filter((l, i, all) => wd.wiki[l] && all.indexOf(l) === i);
    for (const l of langs) open(langs.length > 1 ? `Wikipedia (${l})` : "Wikipedia", `https://${l}.wikipedia.org/wiki/${wd.wiki[l]}`);
  }
  if (wd.pcgw) open("PCGamingWiki", `https://www.pcgamingwiki.com/wiki/${encodeURIComponent(wd.pcgw)}`);
  const trailers = (wd.yt || []).filter((id) => /^[\w-]{11}$/.test(id));
  trailers.forEach((id, i, all) => open(all.length > 1 ? `${t("x_trailer")} ${i + 1}` : t("x_trailer"), `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`));
  if (outside.length) side.append(section(t("x_links"), el("ul", { class: "links" }, ...outside)));
  if (m.links && Object.keys(m.links).length) {
    const items = [];
    for (const [p, ids] of Object.entries(m.links)) {
      if (p === "ps_product") continue;
      for (const other of ids) {
        const inData = PLATFORMS.includes(p) && !es.some((e) => e.p === p);
        // A machine's id is the game's Wikidata item, shown on the platform's own sheet: the link says where it goes,
        // not the id. The PlayStation's ids are those of its store (concepts, products), not of a machine.
        const label = /^ps(_product)?$/.test(p) ? "PlayStation Store" : STORE_NAMES[p] || p;
        if (inData) { items.push(el("li", {}, el("a", { class: "out-link", href: gameHref(p, other), text: `${label} →` }))); continue; }
        items.push(el("li", {}, el("span", { class: "badge", text: label }),
          el("code", { text: other }),
          STORES[p] ? el("a", { class: "out", href: STORES[p](other), rel: "noreferrer noopener", referrerpolicy: "no-referrer", text: "↗", "aria-label": `${STORE_NAMES[p]} ${other}` }) : null));
      }
    }
    if (items.length) side.append(section(t("x_other_platforms"), el("ul", { class: "links stores" }, ...items)));
  }
  const bar = sectionBar(head, m.name || m.id || "", best ? best.popular[0] : 0);
  if (bar) sheet.append(bar);
  bars(sheet);
  reveal(sheet);
  fitSide();
  setStatus("");
  head.querySelector("h2").focus({ preventScroll: true });
  // Drawn again by one of its views' buttons: where the page was (the row of buttons stays under the finger).
  if (keepScroll !== null) { window.scrollTo({ top: keepScroll }); setKeepScroll(null); }
  else window.scrollTo({ top: sheet.getBoundingClientRect().top + window.scrollY - 16 });
}

// The facts' column stays in view while the story scrolls, only when it fits the window: a taller one scrolls
// with the page (a scroll inside a scroll hides its end).
function fitSide() {
  const side = sheet.querySelector(".side");
  if (side) side.classList.toggle("stuck", side.scrollHeight <= window.innerHeight - 32);
}
window.addEventListener("resize", () => { if (!sheet.hidden) fitSide(); });

export const backTo = (platform) => (lastBrowse.startsWith(`#${platform}/browse`) ? lastBrowse : `#${platform}/popular`);
