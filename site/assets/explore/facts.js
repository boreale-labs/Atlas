// What a sheet says of a game: the technical block, the trailer, the timeline, the distribution, the Atlas score and
// its recipe.
import { LANG, S, SVG, el, num, t, ymd } from "./core.js";
import { hueOf } from "./media.js";
import { TINTS, dayOf, dayOn, joinedPlay } from "./platforms.js";
import { section } from "./search.js";
import { scrollFades } from "./sheetnav.js";

// The technical details of a game (tools/tech.py): where it runs, how the Steam Deck takes it, who can
// play together, what it offers, its languages and its age ratings; each store's, put together.
const OS_NAMES = { windows: "Windows", mac: "macOS", linux: "Linux", xbox: "Xbox" };
const FEATURES = ["achievements", "cloud", "controller", "controller_partial", "crossplay", "play_anywhere", "4k", "hdr", "60fps", "vrr", "keyboard_mouse"];
const AGES = ["PEGI", "ESRB", "USK", "CERO"];
let languageNames = null;
export const languageName = (code) => {
  try {
    languageNames = languageNames || new Intl.DisplayNames([LANG], { type: "language" });
    return languageNames.of(code) || code;
  } catch (e) { return code; }
};

// Whether a game's language is the visitor's (tools/tech.py's matches()): the same language, and the same region or
// script unless one of the two names none ("pt" is "pt-BR" for the visitor, "zh-Hans" is not "zh-Hant").
export const ownLanguage = (code) => {
  const a = code.split("-"), b = LANG.split("-");
  return a[0] === b[0] && (a.length === 1 || b.length === 1 || a[1] === b[1]);
};

export function techBlock(es, wd) {
  const techs = es.map((e) => e.tech).filter(Boolean);
  wd = wd || {};
  if (!techs.length && !(wd.age || wd.engine)) return null;
  const union = (key) => [...new Set(techs.flatMap((x) => x[key] || []))];
  const dl = el("dl", { class: "traits" });
  const row = (label, ...content) => dl.append(el("div", {}, el("dt", { text: label }), el("dd", {}, ...content)));
  const chips = (items) => items.map((x) => el("span", { class: "chip", text: x }));

  // On a sheet of several platforms these are the PC's systems only (the platforms are the tiles): "Runs on Windows"
  // would say the game is not on the consoles.
  const several = es.length > 1;
  const os = union("os").filter((o) => !several || ["windows", "mac", "linux"].includes(o));
  if (os.length) row(several ? t("x_runs_on_pc") : t("x_runs_on"), ...chips(os.map((o) => OS_NAMES[o] || o)));
  const deck = techs.map((x) => x.deck).find(Boolean);
  if (deck) row("Steam Deck", ...chips([t(`x_deck_${deck}`)]));
  const most = (key) => Math.max(0, ...techs.map((x) => (x.players && x.players[key]) || 0));
  const players = [most("local") ? t("x_players_local", { n: most("local") }) : "", most("online") ? t("x_players_online", { n: most("online") }) : ""].filter(Boolean);
  if (players.length) row(t("x_players"), ...chips(players));
  // The newest version the eShop served (tools/tech.py's `ver`: [version, day]).
  const ver = techs.map((x) => x.ver).find(Boolean);
  if (ver) row(t("x_version_latest"), ...chips([`v${ver[0]} · ${ymd(ver[1])}`]));
  const found = new Set(union("feat"));
  if (found.has("controller")) found.delete("controller_partial");
  const feat = FEATURES.filter((f) => found.has(f));
  if (feat.length) row(t("x_features"), ...chips(feat.map((f) => t(`x_f_${f}`))));
  const access = union("access");
  if (access.length) row(t("x_accessibility"), ...chips(access.map((a) => t(`x_access_${a}`))));
  if (wd.engine && wd.engine.length) row(t("x_engine"), ...chips(wd.engine));
  const ages = [];
  for (const system of AGES) {
    // The stores' ratings first, Wikidata's for the systems they do not give.
    const one = techs.flatMap((x) => x.age || []).concat(wd.age || []).find((a) => a[0] === system);
    if (one) ages.push(`${one[0]} ${one[1]}`);
  }
  if (ages.length) row(t("x_age"), ...chips(ages));
  const list = (label, codes) => {
    if (!codes.length) return;
    // The visitor's own language first and marked (tools/tech.py's matches()).
    codes = [...codes].sort((a, b) => ownLanguage(b) - ownLanguage(a));
    const items = codes.map((c) => el("span", { class: ownLanguage(c) ? "chip mine" : "chip", text: languageName(c) }));
    const shown = items.slice(0, 6), rest = items.slice(6);
    row(label, ...shown, rest.length ? el("details", { class: "more-chips" }, el("summary", { class: "chip", text: `+${num(rest.length)}` }), ...rest) : null);
  };
  list(t("x_languages"), union("langs"));
  list(t("x_voices"), union("voices"));
  scrollFades(dl);
  return dl.childElementCount ? section(t("x_tech"), dl) : null;
}

// A trailer's player: nothing is asked of YouTube until the visitor presses play (a button, the note under it says what
// loads), then its privacy-enhanced player (youtube-nocookie.com: no cookie before the video plays) in a sandboxed frame
// that sends YouTube the site's address only (strict-origin: the player refuses to start without a referrer, "error 153").
// The Content-Security-Policy's frame-src is that address alone. The link out stays in "Links".
export function trailerPlayer(id) {
  const box = el("figure", { class: "trailer" });
  const play = el("button", { type: "button", class: "trailer-play" }, el("span", { "aria-hidden": "true", text: "▶" }), el("span", { text: t("x_trailer_play") }));
  play.addEventListener("click", () => {
    const frame = el("iframe", { class: "trailer-frame", title: t("x_trailer"), loading: "lazy", referrerpolicy: "strict-origin", allowfullscreen: "",
      allow: "autoplay; encrypted-media; picture-in-picture; fullscreen", sandbox: "allow-scripts allow-same-origin allow-presentation",
      src: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&rel=0&playsinline=1` });
    box.replaceChildren(frame);
  });
  box.append(play, el("figcaption", { class: "dim", text: t("x_trailer_note") }));
  return box;
}

// The release dates of a game on several platforms on one axis: a row a platform (name, a dot where its date falls
// between the first and the last, the date); the dot is for the eye, the names and dates are the text.
export function timeline(es) {
  const joined = joinedPlay(es);
  const dated = es.filter((e) => e.release && dayOn(e) === e.release && e !== joined).sort((x, y) => x.release - y.release || x.p.localeCompare(y.p));
  if (dated.length < 2) return null;
  const a = dayOf(dated[0].release), span = dayOf(dated[dated.length - 1].release) - a;
  // Dates a few days apart say no more than the tiles' own ("+1 day"): a line is for a real gap.
  if (span < 14) return null;
  return el("figure", { class: "timeline" }, el("figcaption", { text: t("x_timeline") }),
    el("ol", {}, ...dated.map((e) => {
      const dot = el("i", {});
      dot.style.setProperty("left", `${(((dayOf(e.release) - a) / span) * 100).toFixed(1)}%`);
      dot.style.setProperty("--tint", TINTS[e.p] || `hsl(${hueOf(e.p)} 60% 50%)`);
      return el("li", {}, el("span", { class: "tl-name", text: S._names[e.p] || e.p }), el("span", { class: "tl-track", "aria-hidden": "true" }, dot), el("span", { class: "tl-date", text: ymd(e.release) }));
    })));
}

// Where a score falls among the platform's: its 101 cut points counted in bands of 5, one bar a band, one line for
// the game. The sentence under it is the chart's text.
export function distribution(q, v, platform, all) {
  const BANDS = 20, count = new Array(BANDS).fill(0);
  for (const x of q) count[Math.min(BANDS - 1, Math.floor(x / (100 / BANDS)))] += 1;
  const top = Math.max(...count, 1), W = 240, H = 56, w = W / BANDS;
  const p = Math.round((q.filter((x) => x < v).length / q.length) * 100);
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", `0 0 ${W} ${H + 4}`);
  svg.setAttribute("class", "dist-chart");
  svg.setAttribute("role", "img");
  const title = all ? t("x_dist_title_all") : t("x_dist_title", { platform });
  svg.setAttribute("aria-label", `${title}. ${t("x_dist_help", { p: num(p) })}`);
  count.forEach((n, i) => {
    const h = Math.max(n ? 2 : 0, (n / top) * H);
    const r = document.createElementNS(SVG, "rect");
    for (const [k, x] of [["x", (i * w + 0.5).toFixed(1)], ["y", (H - h).toFixed(1)], ["width", (w - 1).toFixed(1)], ["height", h.toFixed(1)], ["rx", "1.5"]]) r.setAttribute(k, x);
    r.setAttribute("class", i === Math.min(BANDS - 1, Math.floor(v / (100 / BANDS))) ? "band here" : "band");
    svg.append(r);
  });
  const at = Math.min(W - 1, Math.max(1, (v / 100) * W));
  const line = document.createElementNS(SVG, "line");
  for (const [k, x] of [["x1", at.toFixed(1)], ["x2", at.toFixed(1)], ["y1", "0"], ["y2", String(H + 4)], ["class", "mark"]]) line.setAttribute(k, x);
  svg.append(line);
  return el("figure", { class: "dist" }, el("figcaption", { text: title }), svg,
    el("p", { class: "dim", text: t("x_dist_help", { p: num(p) }) }));
}

// The Atlas score of a game on its platforms, worked out here from what the sheet already holds:
//   critics  35 %  the mean of the critics' scores of its platforms
//   store    30 %  the stores' shares of good reviews, pooled by how many reviews each has, pulled toward 70 as if
//                  40 more reviews at 70 had been read (few reviews cannot swing it), its weight growing with their number
//   players  15 %  IGDB's players' rating (20 ratings or more), the same way (30 ratings at 70, weight n / (n + 30))
//   reach    20 %  the square root of the best renown, back on 100 (renown is skewed: most games are little known)
// The weights are worked out again over the signals that exist; one of the three quality signals at least is needed.
// The result is the weighted mean, and `parts` says what each signal gave and how much it counted.
export function atlasScore(es) {
  const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const parts = [];
  const critics = es.map((e) => (e.popular ? e.popular[2] : 0)).filter(Boolean);
  if (critics.length) parts.push({ key: "critics", value: mean(critics), weight: 0.35 });
  let n = 0, sum = 0;
  for (const e of es) for (const r of [e.reviews, e.rating]) if (r && r[0]) { n += r[0]; sum += r[0] * r[1]; }
  if (n) parts.push({ key: "store", value: (sum + 40 * 70) / (n + 40), weight: 0.3 * (n / (n + 100)), n });
  let m2 = 0, sum2 = 0;
  for (const e of es) if (e.igdb_rating && e.igdb_rating[1] >= 20) { m2 += e.igdb_rating[1]; sum2 += e.igdb_rating[1] * e.igdb_rating[0]; }
  if (m2) parts.push({ key: "players", value: (sum2 + 30 * 70) / (m2 + 30), weight: 0.15 * (m2 / (m2 + 30)), n: m2 });
  if (!parts.length) return null;
  const renown = Math.max(0, ...es.map((e) => (e.popular ? e.popular[0] : 0)));
  if (renown) parts.push({ key: "reach", value: 100 * Math.sqrt(renown / 100), weight: 0.2 });
  const total = parts.reduce((a, x) => a + x.weight, 0);
  for (const x of parts) x.share = x.weight / total;
  return { score: Math.round(parts.reduce((a, x) => a + x.value * x.share, 0)), parts };
}

// How the Atlas score came out: a table, a signal a row (its value as a bar and a number, its weight, what it rests on).
export function recipe(atlas) {
  const label = { critics: "x_critics", store: "x_sig_store", players: "x_players_rating", reach: "x_sig_reach" };
  // What each signal counts for, side by side: a bar of four parts (a width each, set by script: the CSP allows no style attribute),
  // the same colours as the dots of the table's rows.
  const bar = el("div", { class: "recipe-bar", role: "img", "aria-label": atlas.parts.map((x) => `${t(label[x.key])} ${Math.round(x.share * 100)} %`).join(", ") },
    ...atlas.parts.map((x) => { const seg = el("i", { class: `seg ${x.key}` }); seg.style.flexGrow = String(x.share); return seg; }));
  const top = atlas.parts.reduce((a, x) => (x.share > a.share ? x : a), atlas.parts[0]);
  return el("details", { class: "recipe" }, el("summary", { text: `${t("x_atlas_score")} · ${t("x_atlas_how")}` }),
    atlas.parts.length > 1 ? el("p", { class: "recipe-top", text: t("x_atlas_driver", { signal: t(label[top.key]), p: num(Math.round(top.share * 100)) }) }) : null,
    bar,
    el("table", {}, el("thead", {}, el("tr", {}, el("th", { scope: "col", text: t("x_signal") }), el("th", { scope: "col", text: t("x_value") }), el("th", { scope: "col", text: t("x_weight") }))),
      el("tbody", {}, ...atlas.parts.map((x) => el("tr", {}, el("th", { scope: "row" }, el("span", { class: `dot ${x.key}`, "aria-hidden": "true" }), t(label[x.key]), x.n ? el("small", { class: "dim", text: ` ${t("x_review_count", { n: num(x.n) })}` }) : null),
        el("td", {}, el("span", { class: "score" }, el("span", { class: "bar" }, el("i", { "data-w": String(Math.round(x.value)) })), String(Math.round(x.value)))),
        el("td", { text: `${Math.round(x.share * 100)} %` }))))),
    el("p", { class: "dim", text: t("x_atlas_note") }));
}
