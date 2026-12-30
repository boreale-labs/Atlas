// A game's sheet: the bar, the head (the game, large), then its sections (sheetparts.js).
import { onMyBridge } from "./bridge.js";
import { placeHref } from "./asked.js";
import { lastBrowse } from "./browse.js";
import { openPalette } from "./chrome.js";
import { LANG, PLATFORMS, S, el, icon, labelOf, realDay, sheet, t, ymd } from "./core.js";
import { releaseButton } from "./calendar.js";
import { trailerPlayer } from "./facts.js";
import { keeper } from "./keeper.js";
import { comparer, heart, keysOf, noteRecent, share, sheetKey } from "./favs.js";
import { calm } from "./home.js";
import { landscape, namedCover } from "./land.js";
import { ownedOn } from "./library.js";
import { cover, gallery, headPicture, hueOf, pictures, tint, tintStart } from "./media.js";
import { pathFrom } from "./path.js";
import { dayOn, gameHref } from "./platforms.js";
import { from, setStatus } from "./router.js";
import { about, editions, figures, homebrew, howLong, inside, kin, onSwitch2, outside, part, reading, seriesRow, sheetFacts, ids, similarRow, standing, studioRow, traits, whereToPlay } from "./sheetparts.js";
import { keepScroll, pager, setKeepScroll } from "./sheetnav.js";
import { render } from "./show.js";
import { bars, countUp, setFlying } from "./tiles.js";

// The way back of a page drawn on the sheet's place (the comparison): a round button in the
// corner (the label says where it goes, when it is not the list).
export function roundBack(href, where) {
  const label = where ? `${t("x_back")} · ${where}` : t("x_back");
  return el("a", { class: "back fab", href, title: label, "aria-label": label, text: "←" });
}

// A day, said to be still to come when it is.
const dayText = (day) => (day > Number(new Date().toISOString().slice(0, 10).replace(/-/g, "")) ? t("x_coming", { date: ymd(day) }) : ymd(day));

// The game's date as far as it is known: its first day on the sheet's platforms, or its first release anywhere, which
// Wikidata may know to the month or the year only. On one platform, both when they differ: its own day, then the game's.
function when(m, es) {
  const out = es.filter((e) => e.release && dayOn(e) === e.release).map((e) => e.release), soon = es.map((e) => e.upcoming).filter(realDay);
  const first = String(m.first_release || ""), parts = first.split("-"), day = Number((first.replace(/-/g, "") + "0101").slice(0, 8));
  if (parts[0] && (!out.length || day < Math.min(...out))) {
    const style = [{ year: "numeric" }, { year: "numeric", month: "long" }, { dateStyle: "medium" }][parts.length - 1];
    // A year or a month alone is to come when it is a later one than this one.
    const ahead = first > new Date().toISOString().slice(0, first.length);
    const anywhere = t(ahead ? "x_coming" : "x_first_out", { date: new Intl.DateTimeFormat(LANG, { ...style, timeZone: "UTC" }).format(new Date(`${first}${"-01".repeat(3 - parts.length)}T00:00:00Z`)) });
    return es.length === 1 && dayOn(es[0]) ? `${dayText(dayOn(es[0]))} · ${anywhere}` : anywhere;
  }
  if (out.length) return dayText(Math.min(...out));
  return soon.length ? t("x_coming", { date: ymd(Math.min(...soon)) }) : "";
}

// On a phone everything but the heart waits behind one button.
function tools(m, es) {
  const find = el("button", { type: "button", class: "fab", title: t("x_search"), "aria-label": t("x_search") }, icon("i-ui-search"));
  find.addEventListener("click", openPalette);
  const box = el("div", { class: "g-tools", id: "x-tools" }, ...[find, comparer(m, es), releaseButton(m, es), share(m)].filter(Boolean));
  const more = el("button", { type: "button", class: "fab g-dots", "aria-expanded": "false", "aria-controls": "x-tools", "aria-label": t("x_more_options"), title: t("x_more_options") }, icon("i-ui-ellipsis"));
  const open = (on) => { box.classList.toggle("open", on); more.setAttribute("aria-expanded", String(on)); };
  more.addEventListener("click", () => open(!box.classList.contains("open")));
  box.addEventListener("click", () => open(false));
  box.addEventListener("keydown", (e) => { if (e.key === "Escape") { open(false); more.focus(); } });
  more.addEventListener("keydown", (e) => { if (e.key === "Escape") open(false); });
  const away = (e) => { if (!box.isConnected) document.removeEventListener("pointerdown", away); else if (!box.contains(e.target) && !more.contains(e.target)) open(false); };
  document.addEventListener("pointerdown", away);
  return [more, box];
}

const backLink = (href) => el("a", { class: "g-back", href, "aria-label": t("x_back"), title: t("x_back") }, icon("i-ui-chevron-left"), el("span", { text: t("x_back") }));

// The address of a game that is not there: the same page, with nobody in the landscape.
export function noSheet(key, backHref) {
  tintStart();
  sheet.classList.add("g-sheet");
  sheet.classList.remove("down");
  sheet.style.setProperty("--h", String(hueOf(key)));
  sheet.style.setProperty("--c", "0.8");
  sheet.replaceChildren(el("div", { class: "g-bar" }, backLink(backHref)),
    el("header", { class: "g-head" }, el("div", { class: "g-scene" }, landscape(key)), el("div", { class: "g-who" }, el("div", {}, el("h1", { class: "l", tabindex: "-1", text: t("x_not_found") })))), el("div", { class: "g-cols" }));
  sheet.hidden = false;
  setStatus("");
}

// From this game to another: the page that draws what lies between two (path.js).
const wayOn = (m, all) => { const key = sheetKey(m, all); return key ? part("way", "", el("a", { class: "chip", href: pathFrom(key) }, icon("i-ui-orbit"), t("x_pa_here"))) : null; };

// What is drawn once it is looked at: the lines of the sky and of the curve.
const looked = "IntersectionObserver" in window ? new IntersectionObserver((all) => {
  for (const one of all) if (one.isIntersecting) { one.target.classList.add("seen"); looked.unobserve(one.target); }
}, { threshold: 0.4 }) : null;
// The bar takes the game's name once the head has gone under it.
let headSeen = null;

export function renderSheet(m, backHref, views) {
  const es = m.platforms, multi = es.length > 1, key = m.qid || m.id || m.name || "", name = m.name || m.id || "";
  sheet.replaceChildren();
  sheet.hidden = false;
  sheet.classList.add("g-sheet");
  sheet.classList.remove("down");
  sheet.style.setProperty("--h", String(hueOf(key)));
  sheet.style.setProperty("--c", "0.8");
  noteRecent(m, es);
  document.title = `${name} · Atlas`;

  const shown = pictures(es);
  const bar = el("div", { class: "g-bar" }, backLink(backHref), pager(es), el("p", { class: "g-title", "aria-hidden": "true", text: name }), ...tools(m, es), heart(m, views ? views.all : es));

  // With no wide picture (or until it comes) the landscape takes the colour of the cover.
  tintStart();
  const ownCover = cover(shown.covers, () => namedCover(key, name), true, (origin) => tint(origin, sheet, 1));
  const art = shown.wides.length ? headPicture(shown.wides, (origin) => { head.classList.add("pictured"); tint(origin, sheet, 2); }) : null;
  const tr = m.traits || {}, genre = (tr.genres || [])[0];
  const lines = [[genre ? labelOf("genres", genre) : "", when(m, es)].filter(Boolean).join(" · "), (tr.developers || tr.publishers || [])[0],
    !multi ? S._names[es[0].p] || es[0].p : "", m.name ? "" : t("x_no_name")].filter(Boolean);
  const title = el("h1", { tabindex: "-1", class: name.length > 34 ? "xl" : name.length > 18 || /\S{10}/.test(name) ? "l" : "", text: name });
  const head = el("header", { class: "g-head" }, el("div", { class: "g-scene" }, landscape(key), art), el("div", { class: "g-who" }, ownCover, el("div", {}, title, ...lines.map((text) => el("p", { text })), keeper(m, views ? views.all : es))));

  // One platform's word on a game of several: the same sheet and the same address, but for `?p=`. The place in the page
  // is kept, and the address is replaced, so that the way back leaves the sheet in one step.
  const on = views && { on: views.on, link: (p, text) => {
    const a = el("a", { href: `${gameHref("u", views.qid)}${p ? `?p=${encodeURIComponent(p)}` : ""}`, text });
    if (p && p === views.on) a.setAttribute("aria-current", "true");
    a.addEventListener("click", (ev) => {
      if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button) return;
      ev.preventDefault();
      setKeepScroll(window.scrollY);
      history.replaceState(history.state, "", a.href);
      render();
    });
    return a;
  } };
  const trailers = ((m.wd || {}).yt || []).filter((id) => /^[\w-]{11}$/.test(id)), similar = similarRow(m);
  const main = el("div", { class: "g-main" }, ...[onSwitch2(es), figures(es, views ? views.all : es), part("wide pics", "", gallery(shown.shots)), howLong(m), inside(m), editions(m, es), homebrew(m), trailers.length ? part("film", "", trailerPlayer(trailers[0])) : null, about(m),
    seriesRow(m, es), similar, studioRow(m), wayOn(m, views ? views.all : es), reading(es), traits(m, es[0].p || from || PLATFORMS[0])].filter(Boolean));
  const side = el("div", { class: "g-side" }, ...[whereToPlay(views ? views.all : es, on, key, m.also, m.name, () => ownedOn(keysOf(m, views ? views.all : es))), ids(views ? views.all : es, m), onMyBridge(views ? views.all : es), sheetFacts(m, es), ...kin(m, es), standing(es, multi), outside(m, es)].filter(Boolean));
  sheet.append(bar, head, el("div", { class: "g-cols" }, main, side));

  if (headSeen) headSeen.disconnect();
  if ("IntersectionObserver" in window) {
    headSeen = new IntersectionObserver(([one]) => sheet.classList.toggle("down", !one.isIntersecting && one.boundingClientRect.top < 200), { rootMargin: "-64px 0px 0px 0px" });
    headSeen.observe(title);
  }
  for (const box of sheet.querySelectorAll(".g-sky, .read")) if (looked && !calm()) looked.observe(box); else box.classList.add("seen");
  // The game of this sheet is in view in the row of its series.
  const here = sheet.querySelector(".g-cards [aria-current]");
  if (here) requestAnimationFrame(() => { const row = here.closest("ul"); row.scrollLeft = here.offsetLeft - row.offsetLeft - (row.clientWidth - here.offsetWidth) / 2; });
  bars(sheet);
  countUp(sheet);
  setStatus("");
  title.focus({ preventScroll: true });
  if (keepScroll !== null) { window.scrollTo({ top: keepScroll, behavior: "instant" }); setKeepScroll(null); } else window.scrollTo({ top: 0, behavior: "instant" });
}

// From a cover of the sheet to that game's: the cover pressed becomes the next sheet's.
sheet.addEventListener("click", (e) => {
  const a = e.target.closest && e.target.closest(".g-cards a");
  if (!a || e.button || e.metaKey || e.ctrlKey || e.shiftKey || !document.startViewTransition) return;
  const pic = a.querySelector(".g-cov");
  pic.style.setProperty("view-transition-name", "game-pic");
  setFlying(pic);
});

export const backTo = (platform) => (lastBrowse.startsWith(`#${platform}/browse`) ? lastBrowse : placeHref("all", { platform }));
