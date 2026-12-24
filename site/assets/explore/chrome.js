// The page's own furniture: toasts, the thin bar of a phone, the help dialog and the Ctrl+K palette.
import { openFilters, pickerOpen, tintOf } from "./controls.js";
import { $, PLATFORMS, S, WIDE, el, filtersBtn, fold, get, results, search, t } from "./core.js";
import { from, go, route } from "./router.js";
import { MOTION } from "./tiles.js";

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

// On a phone, once the controls are scrolled away, a thin bar keeps the three that matter at hand: the platform, the
// search, the filters (the page goes back to the top for the first two).
const mini = $("x-mini"), miniFilters = $("x-mini-filters");
let controlsAway = false;
function syncMini() {
  const on = controlsAway && !WIDE.matches && !results.hidden && !document.body.classList.contains("x-on-sheet");
  mini.hidden = !on;
  if (!on) return;
  mini.style.setProperty("--tint", route().platform === "all" ? "#33bbff" : tintOf(from || PLATFORMS[0]));
  mini.querySelector("#x-mini-plat span").textContent = $("x-platform-name").textContent;
  miniFilters.hidden = filtersBtn.hidden;
  miniFilters.lastElementChild.textContent = filtersBtn.lastElementChild.textContent;
}
export const toTop = (then) => {
  window.scrollTo({ top: 0, behavior: MOTION.matches ? "smooth" : "auto" });
  setTimeout(then, MOTION.matches ? 350 : 0);
};
$("x-mini-plat").addEventListener("click", () => toTop(() => pickerOpen(true)));
$("x-mini-search").addEventListener("click", () => toTop(() => search.focus()));
miniFilters.addEventListener("click", openFilters);
if ("IntersectionObserver" in window) {
  new IntersectionObserver(([en]) => { controlsAway = !en.isIntersecting && en.boundingClientRect.top < 0; syncMini(); })
    .observe(document.querySelector(".xc-top"));
}
WIDE.addEventListener("change", syncMini);
window.addEventListener("hashchange", () => requestAnimationFrame(syncMini));
new MutationObserver(syncMini).observe(filtersBtn, { attributes: true, childList: true, subtree: true, attributeFilter: ["hidden"] });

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

// Ctrl+K (or Cmd+K): one box to jump to a game of the platform, another platform or a view.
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
    const choose = (i) => { const f = items[i] && items[i]._do; if (f) { dlg.close(); f(); } };
    const fill = async () => {
      const mineRun = ++run, q = fold(input.value.trim()), here = route().platform || from || PLATFORMS[0];
      const rows = [];
      const views = [...document.querySelectorAll("#x-views [data-view]")].filter((b) => b.dataset.view);
      for (const b of views) rows.push([b.textContent.trim(), () => go(`#${b.dataset.view === "favorites" ? "all" : here}/${b.dataset.view}`)]);
      for (const own of ["stats", "play"]) rows.push([t(`x_${own}`), () => go(`#${here}/${own}`)]);
      for (const pl of PLATFORMS) rows.push([S._names[pl] || pl, () => go(`#${pl}`)]);
      let shown = rows.filter(([label]) => !q || fold(label).includes(q)).slice(0, q ? 6 : 8);
      if (q.length >= 2) {
        // From the page of all the platforms, the games of each: the best known first, with the platform's name.
        const everywhere = here === "all";
        const lists = await Promise.all((everywhere ? PLATFORMS : [here]).map((p) =>
          get(`x/${p}/names.json`).then((names) => [p, names], () => [p, []])));
        if (mineRun !== run) return;
        const games = [], once = new Set();
        for (const [p, names] of lists) {
          for (const [id, name, score] of names) {
            const key = `${p}/${id}`;
            if (fold(name).includes(q) && !once.has(key)) { once.add(key); games.push([p, id, name, score]); }
            if (!everywhere && games.length >= 6) break;
          }
        }
        if (everywhere) games.sort((a, b) => (b[3] - a[3]) || a[2].localeCompare(b[2]));
        shown = shown.concat(games.slice(0, 6).map(([p, id, name]) => [everywhere ? `${name} · ${S._names[p] || p}` : name,
          () => go(`#${p}/game/${encodeURIComponent(id)}`)]));
      }
      list.replaceChildren(...shown.map(([label, run1], i) => {
        const li = el("li", { role: "option", "aria-selected": "false", text: label });
        li._do = run1;
        li.addEventListener("click", () => choose(i));
        return li;
      }));
      items = [...list.children];
      at = 0;
      mark();
    };
    input.addEventListener("input", fill);
    input.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") { e.preventDefault(); at = (at + 1) % Math.max(items.length, 1); mark(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); at = (at - 1 + items.length) % Math.max(items.length, 1); mark(); }
      else if (e.key === "Enter") { e.preventDefault(); choose(at); }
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
