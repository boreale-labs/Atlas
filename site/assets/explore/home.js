// A list of games, the first page (the hero, the confetti, the roulette) and the home view of a platform.
import { seriesHref } from "./seriesfind.js";
import { leaveBrowse } from "./browse.js";
import { tintOf } from "./controls.js";
import { $, LANG, PLATFORMS, countGames, el, get, icon, num, realDay, results, sheet, t, ymd } from "./core.js";
import { favHref, picOf, recents } from "./favs.js";
import { drawnTile } from "./land.js";
import { library } from "./library.js";
import { STORE_PICTURES, proxied } from "./media.js";
import { dayOf, isPartial, shortName, storeName } from "./platforms.js";
import { FIRST_VISIT, pressed, setStatus } from "./router.js";
import { bars, card, crit, row, score, tileOrigin, trend } from "./tiles.js";

export async function list(platform, view) {
  leaveBrowse();
  sheet.hidden = true;
  results.hidden = false;
  pressed("x-views", "view", view);
  setStatus(t("x_loading"));
  const lists = await get(`x/${platform}/lists.json`);
  results.replaceChildren();
  let note = "", count = 0;
  if (view === "upcoming") {
    // By month, each with how far away it is ("in 12 days").
    const rtf = new Intl.RelativeTimeFormat(LANG, { numeric: "auto" }), today = Math.floor(Date.now() / 86400000);
    let month = "";
    for (const [id, name, when, , pic] of lists.upcoming) {
      const day = realDay(when), key = day ? String(when).slice(0, 6) : "";
      if (key && key !== month) {
        month = key;
        results.append(el("li", { class: "month", text: new Intl.DateTimeFormat(LANG, { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(+key.slice(0, 4), +key.slice(4) - 1, 1))) }));
      }
      const away = day ? dayOf(when) - today : null;
      results.append(row(platform, id, name, [el("span", { class: "date", text: ymd(when) }),
        away !== null && away >= 0 && away < 120 ? el("span", { class: "dim", text: rtf.format(away, "day") }) : null], pic));
    }
    count = lists.upcoming.length;
    note = t("x_upcoming_note");
  } else {
    const rows = lists[view] || [];
    for (const [id, name, s, tr, critics, pic] of rows) {
      results.append(row(platform, id, name, [score(s), trend(tr),
        crit(critics)], pic));
    }
    count = rows.length;
    note = t(view === "trending" ? "x_trending_note" : "x_popular_note");
  }
  bars(results);
  setStatus(`${note} ${countGames(count)}`);
}

// The first page: rows that scroll sideways (seen recently, trending, coming soon, the best known), each with a way to
// the whole list.
// The big picture at the head of the first page: the five trending games (or the best known), one at a time, each
// with its name and figures. It turns by itself every few seconds (not with reduced motion; not while the pointer
// or the keyboard is on it) and its picture, blurred, tints the page behind it (`--amb` on the page).
export const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
// The width to ask the big picture at: the stage's width in device pixels, by steps of 320 (so a few sizes are cached),
// from 640 to 1920 (Steam's library art is 1920 wide, no more).
const heroWidth = () => {
  const css = Math.min(window.innerWidth || 1280, 1280) * Math.min(window.devicePixelRatio || 1, 2);
  return Math.min(1920, Math.max(640, Math.ceil(css / 320) * 320));
};
// A picture that came back narrower than 70 % of what was asked is a small one (a store header, a cover): not stretched.
const isSmall = (got, asked) => got > 0 && got < asked * 0.7;
function hero(platform, root, rows, kicker) {
  const items = rows.slice(0, 5);
  if (!items.length) return null;
  const art = (p, id, pic) => {
    const wide = p === "steam" && /^\d+$/.test(id) ? STORE_PICTURES.steam(id, "library_hero.jpg") : null;
    return [wide, tileOrigin(p, id, pic)];
  };
  const slides = items.map((row, i) => {
    const [id, name, s, tr, , pic] = row, p = row.p || platform;     // on the first page of all the platforms a row has its own
    const [wide, plain] = art(p, id, pic);
    const figure = el("figure", { class: "stage-art" });
    const draw = () => figure.replaceChildren(drawnTile({ id, name }, "tile"));
    if (wide || plain) {
      // Asked at the width the stage is drawn at (not a fixed 1280) and never enlarged (`we`): a picture smaller than that
      // comes back as it is, then the page shows it small and sharp over a blurred copy instead of stretching it.
      const want = heroWidth();
      const fit = (o) => proxied(o, want, 0, true);
      const img = el("img", { src: fit(wide || plain), alt: "", decoding: "async", referrerpolicy: "no-referrer", width: "1280", height: "480", loading: i ? "lazy" : "eager" });
      const backdrop = (o) => figure.style.setProperty("--bg", `url("${proxied(o, 160, 75)}")`);
      let tried = !wide, shown = wide || plain;
      backdrop(shown);
      img.addEventListener("load", () => figure.classList.toggle("small", isSmall(img.naturalWidth, want)));
      img.addEventListener("error", () => { if (!tried && plain) { tried = true; shown = plain; backdrop(plain); img.src = fit(plain); } else draw(); });
      figure.append(img);
    } else draw();
    return el("a", { class: "stage-slide", href: `#${p}/game/${encodeURIComponent(id)}` }, figure,
      el("div", { class: "stage-text" }, el("span", { class: "stage-kicker", text: kicker }), el("strong", { class: "stage-name", text: name }),
        el("span", { class: "stage-meta" }, score(s), trend(tr)), el("span", { class: "stage-cta", text: t("x_see_sheet") })));
  });
  const dots = items.map(([, name], i) => {
    const b = el("button", { type: "button", class: "stage-dot", "aria-label": name });
    b.addEventListener("click", () => { show(i); });
    return b;
  });
  const box = el("section", { class: "stage", "aria-roledescription": "carousel", "aria-label": kicker }, ...slides, el("div", { class: "stage-dots" }, ...dots));
  let at = 0, paused = false;
  function show(i) {
    at = (i + items.length) % items.length;
    slides.forEach((a, j) => { a.classList.toggle("on", j === at); a.tabIndex = j === at ? 0 : -1; a.setAttribute("aria-hidden", String(j !== at)); });
    dots.forEach((b, j) => b.setAttribute("aria-current", String(j === at)));
    const [wide, plain] = art(items[at][0], items[at][5]);
    const o = plain || wide;
    if (o) root.style.setProperty("--amb", `url("${proxied(o, 160, 75)}")`);
  }
  show(0);
  box.addEventListener("pointerenter", () => { paused = true; });
  box.addEventListener("pointerleave", () => { paused = false; });
  box.addEventListener("focusin", () => { paused = true; });
  box.addEventListener("focusout", () => { paused = false; });
  if (!calm() && items.length > 1) {
    const timer = setInterval(() => {
      if (!box.isConnected || root.hidden) { clearInterval(timer); return; }
      if (!paused && !document.hidden) show(at + 1);
    }, 6500);
  }
  return box;
}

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

export async function homeView(platform) {
  leaveBrowse();
  sheet.hidden = true;
  pressed("x-views", "view", "");
  setStatus(t("x_loading"));
  const [lists, every] = await Promise.all([get(`x/${platform}/lists.json`), get("x/stats.json").catch(() => null)]);
  const everywhere = platform === "all";
  // The lists of all the platforms hold rows with their platform in front: it goes on the row (`row.p`), the rest is as ever.
  if (everywhere) for (const kind of ["popular", "trending", "upcoming", "recent"]) lists[kind] = (lists[kind] || []).map(([p, ...r]) => Object.assign(r, { p }));
  const of = (r) => r.p || platform;
  const home = $("x-home");
  home.dataset.platform = platform;
  const row = (title, link, items) => (items.length ? el("section", { class: "homerow" },
    el("div", { class: "homerow-head" }, el("h3", { text: title }), link),
    el("ul", { class: "cardgrid carousel" }, ...items.map((c) => el("li", {}, c)))) : null);
  const all = (view, n) => (everywhere ? null : el("a", { class: "chip", href: `#${platform}/${view}`, text: t("x_see_all", { n: num(n) }) }));
  const known = (rows) => rows.slice(0, 12).map((r) => {
    const [id, name, s, tr, , pic] = r;
    return card(`#${of(r)}/game/${encodeURIComponent(id)}`, of(r), id, name, [score(s), trend(tr)], pic);
  });
  const seen = recents().slice().reverse().slice(0, 12).map((f) => {
    const at = f.k.indexOf("/");
    return card(favHref(f.k), f.k.slice(0, at), f.k.slice(at + 1), f.name, [], picOf(f));
  });
  const dated = (r) => { const [id, name, when, , pic] = r; return card(`#${of(r)}/game/${encodeURIComponent(id)}`, of(r), id, name, [el("span", { class: "date", text: ymd(when) })], pic); };
  const soon = (lists.upcoming || []).slice(0, 12).map(dated);
  // Just out: the last two weeks of the list (it holds sixty days, the data being a few days old at most).
  const cut = new Date(Date.now() - 14 * 864e5), since = cut.getFullYear() * 10000 + (cut.getMonth() + 1) * 100 + cut.getDate();
  const out = (lists.recent || []).filter((r) => r[2] >= since).slice(0, 12).map(dated);
  // The pages that are no list, a door each: the filters, the figures, the duel and the quiz.
  const doors = el("ul", { class: "doors" }, ...[["browse", "compass", ["x_genres", "x_themes", "x_tags"]], ["stats", "mountain", ["x_st_timeline", "x_st_map"]], ["play", "gamepad-2", ["x_duel", "x_quiz"]],
    ["path", "orbit", ["x_pa_lead"]], ["series", "layers", ["x_se_order"]]]
    .filter(([view]) => everywhere || !["browse", "path", "series"].includes(view)).map(([view, ico, says]) => el("li", {}, el("a", { href: view === "series" ? seriesHref("") : `#${platform}/${view}` }, icon(`i-ui-${ico}`),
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
  const lead = everywhere ? null : hero(platform, home, (lists.trending || []).length >= 3 ? lists.trending : (lists.popular || []), (lists.trending || []).length >= 3 ? t("x_trending") : t("x_popular"));
  // The other platforms, the biggest first, each a tile to its own first page.
  const tiles = every && Array.isArray(every.platforms) ? every.platforms.filter((r) => PLATFORMS.includes(r[0]) && r[0] !== platform && r[1])
    .sort((x, y) => (FIRST_VISIT.indexOf(x[0]) + 1 || 99) - (FIRST_VISIT.indexOf(y[0]) + 1 || 99)).slice(0, everywhere ? 24 : 16) : [];   // today's big platforms first, then by size
  const platRow = tiles.length ? el("section", { class: "homerow" }, el("div", { class: "homerow-head" }, el("h3", { text: t("x_home_platforms") })),
    el("ul", { class: "platiles" }, ...tiles.map(([p, n]) => {
      const a = el("a", { class: "platile", href: `#${p}/home` }, el("b", { text: shortName(p) }), el("small", { class: "dim", text: `${t("x_st_games")} · ${num(n)}` }));
      a.style.setProperty("--tint", tintOf(p));
      return el("li", {}, a);
    }))) : null;
  home.replaceChildren(...[
    banner,
    lead,
    isPartial(platform) ? el("p", { class: "partial dim", text: t("x_partial", { name: storeName(platform) }) }) : null,
    platRow,
    everywhere ? doors : null,
    row(t("x_recent"), null, seen),
    row(t("x_since"), null, fresh),
    row(t("x_fav_soon"), null, mineSoon),
    row(t("x_out_now"), null, out),
    // The sky has its places for these two.
    everywhere ? null : row(t("x_trending"), all("trending", (lists.trending || []).length), known(lists.trending || [])),
    everywhere ? null : row(t("x_upcoming"), all("upcoming", (lists.upcoming || []).length), soon),
    everywhere ? null : row(t("x_popular"), all("popular", (lists.popular || []).length), known(lists.popular || [])),
    everywhere ? null : doors,
  ].filter(Boolean));
  bars(home);
  results.replaceChildren();
  results.hidden = true;
  home.hidden = false;
  setStatus("");
  // "On this day" comes last and on its own: a file of its own, asked after the page is up.
  const now = new Date(), day = String((now.getMonth() + 1) * 100 + now.getDate()).padStart(4, "0");
  if (!everywhere) get(`x/${platform}/days.json`).then((d) => {
    const rows = ((d.days || {})[day] || []).map(([id, name, when, , pic]) =>
      card(`#${platform}/game/${encodeURIComponent(id)}`, platform, id, name, [el("span", { class: "date", text: ymd(when) })], pic));
    const block = row(t("x_this_day"), null, rows);
    if (block && !home.hidden && home.dataset.platform === platform) { home.lastElementChild.before(block); bars(block); }
  }, () => {});
}
