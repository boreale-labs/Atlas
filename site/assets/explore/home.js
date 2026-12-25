// The rows under the first page's scene, for all the platforms or the one asked, the confetti and the roulette.
import { seriesHref } from "./seriesfind.js";
import { leaveBrowse } from "./browse.js";
import { tintOf } from "./controls.js";
import { $, PLATFORMS, el, get, icon, num, results, sheet, t, ymd } from "./core.js";
import { favHref, picOf, recents } from "./favs.js";
import { library } from "./library.js";
import { isPartial, shortName, storeName } from "./platforms.js";
import { placeHref, skyHref } from "./asked.js";
import { FIRST_VISIT, setStatus } from "./router.js";
import { bars, card, score } from "./tiles.js";

// Whether the visitor asked for less motion.
export const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// A burst of paper for a favourite out today (once a day; not with reduced motion).
export function confetti() {
  if (calm()) return;
  const box = el("div", { class: "confetti", "aria-hidden": "true" });
  for (let i = 0; i < 44; i++) {
    const bit = el("span");
    bit.style.setProperty("--x", `${Math.round(Math.random() * 100)}%`);
    bit.style.setProperty("--dx", `${Math.round(Math.random() * 160 - 80)}px`);
    bit.style.setProperty("--r", `${Math.round(Math.random() * 720 - 360)}deg`);
    bit.style.setProperty("--h", String(Math.round(Math.random() * 360)));
    bit.style.setProperty("--d", `${Math.round(Math.random() * 700)}ms`);
    box.append(bit);
  }
  document.body.append(box);
  setTimeout(() => box.remove(), 3600);
}

// The random game, drawn like a wheel: names go by, slower and slower, and stop on the game (not with reduced motion).
export function roulette(names, chosen, then) {
  if (calm() || typeof HTMLDialogElement === "undefined") { then(); return; }
  const name = el("strong", { class: "roulette-name" });
  const dlg = el("dialog", { class: "roulette", "aria-label": t("x_roulette") }, el("span", { class: "roulette-kicker", text: t("x_roulette") }), name);
  document.body.append(dlg);
  let stopped = false;
  dlg.addEventListener("close", () => { stopped = true; dlg.remove(); });
  dlg.showModal();
  const picks = names.slice(0, 13).concat(chosen);
  let i = 0;
  const step = () => {
    if (stopped) return;
    name.textContent = picks[i];
    name.classList.remove("tick");
    void name.offsetWidth;
    name.classList.add("tick");
    i += 1;
    if (i < picks.length) setTimeout(step, 55 + i * i * 2.4);
    else setTimeout(() => { if (stopped) return; stopped = true; dlg.close(); then(); }, 650);
  };
  step();
}

let homeOf = "";
// Rows that scroll sideways (seen recently, new since the last visit, just out, on this day), and the ways to the other
// pages. The best known, the week's and the coming ones are the places of the sky above (skyhome.js).
export async function homeView(platform) {
  leaveBrowse();
  sheet.hidden = true;
  results.hidden = true;
  const home = $("x-home");
  homeOf = platform;
  if (home.dataset.platform === platform && !home.hidden) return;
  setStatus("");
  const [lists, every] = await Promise.all([get(`x/${platform}/lists.json`), get("x/stats.json").catch(() => null)]);
  if (homeOf !== platform || !document.body.classList.contains("x-sky")) return;
  const everywhere = platform === "all";
  // The lists of all the platforms hold rows with their platform in front: it goes on the row (`row.p`), the rest is as ever.
  if (everywhere && !lists.placed) for (const kind of ["popular", "trending", "upcoming", "recent"]) lists[kind] = (lists[kind] || []).map(([p, ...r]) => Object.assign(r, { p }));
  if (everywhere) lists.placed = true;
  const of = (r) => r.p || platform;
  home.dataset.platform = platform;
  const row = (title, items) => (items.length ? el("section", { class: "homerow" },
    el("div", { class: "homerow-head" }, el("h3", { text: title })),
    el("ul", { class: "cardgrid carousel" }, ...items.map((c) => el("li", {}, c)))) : null);
  const seen = recents().slice().reverse().slice(0, 12).map((f) => {
    const at = f.k.indexOf("/");
    return card(favHref(f.k), f.k.slice(0, at), f.k.slice(at + 1), f.name, [], picOf(f));
  });
  const dated = (r) => { const [id, name, when, , pic] = r; return card(`#${of(r)}/game/${encodeURIComponent(id)}`, of(r), id, name, [el("span", { class: "date", text: ymd(when) })], pic); };
  // Just out: the last two weeks of the list (it holds sixty days, the data being a few days old at most).
  const cut = new Date(Date.now() - 14 * 864e5), since = cut.getFullYear() * 10000 + (cut.getMonth() + 1) * 100 + cut.getDate();
  const out = (lists.recent || []).filter((r) => r[2] >= since).slice(0, 12).map(dated);
  // The pages that are no list, a door each: the filters, the figures, the duel and the quiz.
  const doors = el("ul", { class: "doors" }, ...[["browse", "compass", ["x_genres", "x_themes", "x_tags"]], ["releases", "calendar", ["x_rel_this"]], ["stats", "mountain", ["x_st_timeline", "x_st_map"]], ["play", "gamepad-2", ["x_duel", "x_quiz"]],
    ["path", "orbit", ["x_pa_lead"]], ["series", "layers", ["x_se_order"]]]
    .map(([view, ico, says]) => el("li", {}, el("a", { href: view === "series" ? seriesHref("") : view === "path" ? "#all/path" : everywhere || view !== "browse" ? skyHref(view, everywhere ? {} : { platform }) : `#${platform}/browse` }, icon(`i-ui-${ico}`),
      el("span", {}, el("b", { text: t(view === "path" ? "x_pa_title" : `x_${view}`) }), el("small", { text: says.map((k) => t(k)).join(" · ") }))))));
  // The visitor's games, a heart's or wanted, that come out soon (the coming-soon list of the platform being looked at).
  const mine = new Set(library().filter((g) => g.fav || g.s === "wanted").map((g) => g.k));
  const mineSoon = (lists.upcoming || []).filter((r) => mine.has(`${of(r)}/${r[0]}`)).slice(0, 12).map(dated);
  // A favourite out today: a line above everything and a burst of paper, the first time that day.
  const dn = new Date(), today = dn.getFullYear() * 10000 + (dn.getMonth() + 1) * 100 + dn.getDate();
  const outToday = (lists.recent || []).concat(lists.upcoming || []).filter((r) => r[2] === today && mine.has(`${of(r)}/${r[0]}`));
  let banner = null;
  if (outToday.length) {
    banner = el("p", { class: "today", role: "status", text: t("x_fav_today", { name: outToday.map((r) => r[1]).slice(0, 3).join(", ") }) });
    let seenToday = false;
    try { seenToday = localStorage.getItem("atlas-confetti") === String(today); localStorage.setItem("atlas-confetti", String(today)); } catch (e) { /* not kept */ }
    if (!seenToday) confetti();
  }
  // Since the last visit (a day or more ago): the games that entered the trending list or came out since.
  let fresh = [];
  try {
    const key = (r) => (everywhere ? `${of(r)}/${r[0]}` : r[0]);
    const ids = (lists.trending || []).map(key).concat((lists.recent || []).map(key));
    const all = JSON.parse(localStorage.getItem("atlas-visit") || "{}"), was = all[platform];
    let e = was && Array.isArray(was.cur) ? was : null;
    if (!e) e = { d: today, prev: null, cur: ids };
    else if (e.d !== today) e = { d: today, prev: e.cur, cur: ids };
    else e = { ...e, cur: ids };
    all[platform] = e;
    localStorage.setItem("atlas-visit", JSON.stringify(all));
    if (e.prev) {
      const old = new Set(e.prev), mark = new Set();
      const rows = (lists.recent || []).map((r) => ({ k: key(r), p: of(r), id: r[0], name: r[1], s: r[3], pic: r[4] }))
        .concat((lists.trending || []).map((r) => ({ k: key(r), p: of(r), id: r[0], name: r[1], s: r[2], pic: r[5] })));
      fresh = rows.filter((r) => !old.has(r.k) && !mark.has(r.k) && mark.add(r.k)).slice(0, 12)
        .map((r) => card(`#${r.p}/game/${encodeURIComponent(r.id)}`, r.p, r.id, r.name, [score(r.s)], r.pic));
    }
  } catch (e) { /* no storage: no such row */ }
  // The other platforms, the biggest first, each a tile to its own first page.
  const tiles = every && Array.isArray(every.platforms) ? every.platforms.filter((r) => PLATFORMS.includes(r[0]) && r[0] !== platform && r[1])
    .sort((x, y) => (FIRST_VISIT.indexOf(x[0]) + 1 || 99) - (FIRST_VISIT.indexOf(y[0]) + 1 || 99)).slice(0, everywhere ? 24 : 16) : [];   // today's big platforms first, then by size
  const platRow = tiles.length ? el("section", { class: "homerow" }, el("div", { class: "homerow-head" }, el("h3", { text: t("x_home_platforms") })),
    el("ul", { class: "platiles" }, ...tiles.map(([p, n]) => {
      const a = el("a", { class: "platile", href: placeHref("all", { platform: p }) }, el("b", { text: shortName(p) }), el("small", { class: "dim", text: `${t("x_st_games")} · ${num(n)}` }));
      a.style.setProperty("--tint", tintOf(p));
      return el("li", {}, a);
    }))) : null;
  home.replaceChildren(...[
    banner,
    isPartial(platform) ? el("p", { class: "partial dim", text: t("x_partial", { name: storeName(platform) }) }) : null,
    everywhere ? platRow : null,
    doors,
    row(t("x_recent"), seen),
    row(t("x_since"), fresh),
    row(t("x_fav_soon"), mineSoon),
    row(t("x_out_now"), out),
    everywhere ? null : platRow,
  ].filter(Boolean));
  bars(home);
  home.hidden = false;
  // "On this day" comes last and on its own: a file of its own, asked after the page is up.
  const now = new Date(), day = String((now.getMonth() + 1) * 100 + now.getDate()).padStart(4, "0");
  if (!everywhere) get(`x/${platform}/days.json`).then((d) => {
    const rows = ((d.days || {})[day] || []).map(([id, name, when, , pic]) =>
      card(`#${platform}/game/${encodeURIComponent(id)}`, platform, id, name, [el("span", { class: "date", text: ymd(when) })], pic));
    const block = row(t("x_this_day"), rows);
    if (block && !home.hidden && home.dataset.platform === platform) { home.lastElementChild.before(block); bars(block); }
  }, () => {});
}
