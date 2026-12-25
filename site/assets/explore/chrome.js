// The page's own furniture: toasts, the thin bar of a phone, the help dialog and the Ctrl+K palette.
import { browseHref, choiceIn, placeHref, skyHref } from "./asked.js";
import { openFilters, tintOf } from "./controls.js";
import { $, MOTION, PLATFORMS, S, WIDE, el, fold, get, results, search, t } from "./core.js";
import { pick } from "./filterbar.js";
import { from, go, route } from "./router.js";
import { choiceName, gameHref } from "./platforms.js";
import { firstNames } from "./names.js";
import { moreNames } from "./search.js";
import { NO_DAY, choose, pageCount, readNames, readStars, sky, yearOfDay } from "./skydata.js";
import { readSeries, seriesHref, seriesNamed } from "./seriesfind.js";

// A line at the foot of the window that says what was done and, where it can be, takes it back (5 s; one at a time).
let toastTimer = 0;
export function toast(text, undo, label) {
  document.querySelector(".toast")?.remove();
  clearTimeout(toastTimer);
  const box = el("div", { class: "toast", role: "status" }, el("span", { text }));
  if (undo) {
    const b = el("button", { type: "button", text: label || t("x_undo") });
    b.addEventListener("click", () => { undo(); box.remove(); });
    box.append(b);
  }
  document.body.append(box);
  toastTimer = setTimeout(() => box.remove(), 5000);
}
// A grey block that shimmers where a page of figures will be (stats, play), until it is drawn.
export function placeholders(box) {
  box.replaceChildren(...Array.from({ length: 3 }, () => el("div", { class: "block-skeleton", "aria-hidden": "true" })));
  box.hidden = false;
}

// On a phone, once the head is scrolled away, a thin bar keeps the three that matter at hand: the platform, the search
// (at the top of the page), the filters.
const mini = $("x-mini"), miniPlat = $("x-mini-plat"), miniFilters = $("x-mini-filters");
let headAway = false;
function syncMini() {
  const { platform, view, query } = route(), on = headAway && !WIDE.matches && !results.hidden && ["browse", "browseall", "search", "searchall"].includes(view);
  mini.hidden = !on;
  if (!on) return;
  mini.style.setProperty("--tint", view.endsWith("all") ? "#33bbff" : tintOf(platform));
  miniPlat.querySelector("span").textContent = view.endsWith("all") ? choiceName(choiceIn(query)) || t("x_search_all") : S._names[platform] || platform;
  miniFilters.hidden = !view.startsWith("browse");
  miniFilters.lastElementChild.textContent = $("x-filters-title").textContent;
}
export const toTop = (then) => {
  window.scrollTo({ top: 0, behavior: MOTION.matches ? "smooth" : "auto" });
  setTimeout(then, MOTION.matches ? 350 : 0);
};
miniPlat.addEventListener("click", () => pick("platform", miniPlat));
$("x-mini-search").addEventListener("click", () => toTop(() => search.focus()));
miniFilters.addEventListener("click", openFilters);
if ("IntersectionObserver" in window) {
  new IntersectionObserver(([en]) => { headAway = !en.isIntersecting && en.boundingClientRect.top < 0; syncMini(); })
    .observe($("ks-panel").firstElementChild);
}
WIDE.addEventListener("change", syncMini);
window.addEventListener("hashchange", () => requestAnimationFrame(syncMini));
new MutationObserver(syncMini).observe($("x-filters-title"), { childList: true });

// "?" lists the keys.
let help = null;
document.addEventListener("keydown", (e) => {
  if (e.key !== "?" || e.ctrlKey || e.metaKey || e.altKey || e.target.closest("input, select, textarea, [contenteditable], dialog") || typeof HTMLDialogElement === "undefined") return;
  e.preventDefault();
  if (!help) {
    const rows = [["/", "x_help_search"], ["Ctrl K", "x_help_palette"], ["↑ ↓", "x_help_list"], ["← →", "x_help_sheet"], ["Esc", "x_help_esc"], ["?", "x_help_title"]];
    const close = el("button", { type: "button", class: "viewer-btn close", "aria-label": t("x_close"), text: "✕" });
    help = el("dialog", { class: "help", "aria-label": t("x_help_title") }, el("h3", { text: t("x_help_title") }),
      el("dl", {}, ...rows.map(([key, text]) => el("div", {}, el("dt", {}, el("kbd", { text: key })), el("dd", { text: t(text) })))), close);
    close.addEventListener("click", () => help.close());
    help.addEventListener("click", (ev) => { if (ev.target === help) help.close(); });
    document.body.append(help);
  }
  help.showModal();
});

// The games of a platform a few letters name, best known first: [[name, address, year]].
async function gamesOn(platform, q) {
  let found = firstNames(await get(`x/${platform}/names.json`), q);
  if (!found.length && q.length > 3) found = firstNames(await moreNames(platform), q);
  return found.map(([id, name]) => [name, gameHref(platform, id)]);
}
// The same of all the platforms, each game once: the sky's names, a page at a time, the best known games first. `show` is
// given what there is after each page, until there are enough or `stopped()`.
async function gamesAnywhere(q, show, stopped) {
  await readStars();
  for (let page = 0, n = 0; n < 6 && page < pageCount() && !stopped(); page++) {
    await readNames(page);
    const order = choose({ q }).order.slice(0, 6);
    if (order.length > n && !stopped()) {
      show(order.map((i) => {
        const [kind, ...id] = sky.refs[i].split("/"), day = sky.stars.day[i];
        return [sky.names[i], id.length ? gameHref(kind, id.join("/")) : gameHref("u", kind), day === NO_DAY ? "" : yearOfDay(day)];
      }));
    }
    n = order.length;
  }
}

// Ctrl+K (or Cmd+K): one box to jump to a game (of the platform, or of all of them from their page), another platform or a view.
let palette = null;
export async function openPalette() {
  if (typeof HTMLDialogElement === "undefined") return;
  if (!palette) {
    const input = el("input", { type: "search", class: "palette-input", placeholder: t("x_palette"), "aria-label": t("x_palette"), autocomplete: "off", spellcheck: "false",
      role: "combobox", "aria-expanded": "true", "aria-controls": "x-palette-list" });
    const list = el("ul", { class: "palette-list", id: "x-palette-list", role: "listbox" });
    const dlg = el("dialog", { class: "palette", "aria-label": t("x_palette") }, input, list);
    let items = [], at = 0, run = 0;
    const mark = () => items.forEach((li, i) => { li.setAttribute("aria-selected", String(i === at)); if (i === at) li.scrollIntoView({ block: "nearest" }); });
    const pick = (i) => { const f = items[i] && items[i]._do; if (f) { dlg.close(); f(); } };
    const fill = async () => {
      const mineRun = ++run, q = fold(input.value.trim()), here = (route().view === "home" ? from || "all" : route().platform);
      const rows = [];
      for (const [place, key] of [["all", "x_place_all"], ["week", "x_place_week"], ["soon", "x_upcoming"], ["mine", "x_place_mine"]]) rows.push([t(key), () => go(placeHref(place))]);
      if (PLATFORMS.includes(here)) rows.push([`${t("x_browse")} · ${S._names[here] || here}`, () => go(browseHref(here))]);
      rows.push([t("x_pa_title"), () => go("#all/path")], [t("x_se_all"), () => { location.href = seriesHref(""); }]);
      for (const own of ["stats", "play"]) rows.push([t(`x_${own}`), () => go(skyHref(own, PLATFORMS.includes(here) ? { platform: here } : {}))]);
      for (const pl of PLATFORMS) rows.push([S._names[pl] || pl, () => go(placeHref("all", { platform: pl }))]);
      const shown = rows.filter(([label]) => !q || fold(label).includes(q)).slice(0, q ? 6 : 10);
      let now = [];
      const draw = (games) => {
        now = games;
        // The line chosen stays chosen when more games come under it.
        const kept = items[at] && items[at].textContent;
        list.replaceChildren(...shown.concat(games.map(([name, href, year]) => [name, () => go(href), year])).map(([label, run1, year], i) => {
          const li = el("li", { role: "option", "aria-selected": "false" }, el("span", { text: label }), year ? el("small", { text: ` ${year}` }) : null);
          li._do = run1;
          li.addEventListener("click", () => pick(i));
          return li;
        }));
        items = [...list.children];
        at = Math.max(0, games.length ? items.findIndex((li) => li.textContent === kept) : 0);
        mark();
      };
      draw([]);
      if (q.length < 2) return;
      const stopped = () => mineRun !== run;
      readSeries().then((all) => { if (stopped()) return; for (const l of seriesNamed(all, q)) shown.unshift([`${t("x_series")} · ${l.name}`, () => { location.href = seriesHref(l.id); }]); draw(now); }, () => {});
      try {
        if (here === "all") await gamesAnywhere(q, draw, stopped);
        else { const games = await gamesOn(here, q); if (!stopped()) draw(games); }
      } catch (e) { /* the views and the platforms are there */ }
    };
    input.addEventListener("input", fill);
    input.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") { e.preventDefault(); at = (at + 1) % Math.max(items.length, 1); mark(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); at = (at - 1 + items.length) % Math.max(items.length, 1); mark(); }
      else if (e.key === "Enter") { e.preventDefault(); pick(at); }
    });
    dlg.addEventListener("click", (ev) => { if (ev.target === dlg) dlg.close(); });
    dlg._fill = fill;
    document.body.append(dlg);
    palette = dlg;
  }
  palette.querySelector("input").value = "";
  palette.showModal();
  palette._fill();
}
document.addEventListener("keydown", (e) => {
  if ((e.key === "k" || e.key === "K") && (e.ctrlKey || e.metaKey) && !e.altKey) { e.preventDefault(); openPalette(); }
});
