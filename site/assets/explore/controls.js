// The explorer's controls: the layout, the platform picker, the filters panel.
import { $, S, WIDE, apply, filtersBtn, fold, menu, panel, scrim, search, t } from "./core.js";
import { hueOf } from "./media.js";
import { TINTS } from "./platforms.js";
import { go, route } from "./router.js";
import { suggest } from "./search.js";

export let timer = 0;
// The scope of the searches is kept for the visit: pressed once on "All platforms", the next searches stay there.
const SCOPE_KEY = "atlas-scope";
let scopeAll = false;
try { scopeAll = sessionStorage.getItem(SCOPE_KEY) === "all"; } catch (e) { /* no storage: this page only */ }
const keepScope = (on) => { scopeAll = on; try { if (on) sessionStorage.setItem(SCOPE_KEY, "all"); else sessionStorage.removeItem(SCOPE_KEY); } catch (e) { /* not kept */ } };
export let fromAll = false;         // the search began on the first page of all the platforms: the picker keeps saying so
export const setFromAll = (v) => { fromAll = v; };
search.addEventListener("input", () => {
  suggest();
  clearTimeout(timer);
  timer = setTimeout(() => {
    const q = search.value.trim(), r = route();
    if (q && r.platform === "all") fromAll = true;
    go(q ? `#${r.view === "searchall" || scopeAll || fromAll ? "all" : r.platform}/search/${encodeURIComponent(q)}` : `#${r.platform}/home`);
  }, 250);
});
// The scope of the search: this platform, or all of them (pressed); pressed again, back to this one.
$("x-search-all").addEventListener("click", () => {
  clearTimeout(timer);       // the typing's own search, waiting its turn, would take the address back
  const q = search.value.trim(), r = route();
  keepScope(r.view !== "searchall");
  if (r.view === "searchall") go(q ? `#${r.platform}/search/${encodeURIComponent(q)}` : `#${r.platform}/popular`);
  else if (q) go(`#all/search/${encodeURIComponent(q)}`);
  else search.focus();
});

// The platform picker: a button with the platform's name and colour, a panel of every platform by group.
const pBtn = $("x-platform-btn"), pPanel = $("x-platform-panel"), pFind = $("x-platform-find"), pNone = $("x-platform-none");
export const tintOf = (p) => TINTS[p] || `hsl(${hueOf(p)} 60% 50%)`;
export function syncPlatform(platform) {
  $("x-platform-name").textContent = platform === "all" ? t("x_search_all") : (S._names && S._names[platform]) || platform;
  pBtn.style.setProperty("--tint", platform === "all" ? "#33bbff" : tintOf(platform));
}
// On a phone a family shows its platforms on its chevron's press (explorer.css): the current one's is open.
function openGroup(g, on) {
  g.classList.toggle("open", on);
  g.querySelector(".plat-open").setAttribute("aria-expanded", String(on));
}
function filterPlatforms(q) {
  const f = fold(q.trim());
  let any = false;
  for (const g of pPanel.querySelectorAll(".plat-group")) {
    const title = g.querySelector("h3"), whole = !!f && !!title && fold(title.textContent).includes(f);
    let seen = 0;
    for (const b of g.querySelectorAll(".plat-list > *")) {
      b.hidden = !!f && !whole && !fold(b.firstElementChild.textContent).includes(f) && !(b.dataset.platform || "").includes(f);
      if (!b.hidden) seen += 1;
    }
    g.hidden = !seen;
    if (title) openGroup(g, !!f || !!g.querySelector("[aria-pressed=true]"));
    any = any || !!seen;
  }
  pNone.hidden = any;
}
export function pickerOpen(on) {
  if (pPanel.hidden === !on) return;
  pPanel.hidden = !on;
  pBtn.setAttribute("aria-expanded", String(on));
  if (on) { pFind.value = ""; filterPlatforms(""); pFind.focus(); }
}
pBtn.addEventListener("click", () => pickerOpen(pPanel.hidden));
pPanel.addEventListener("click", (e) => {
  const b = e.target.closest(".plat-open"), g = b && b.closest(".plat-group");
  if (g) openGroup(g, !g.classList.contains("open"));
});
pFind.addEventListener("input", () => filterPlatforms(pFind.value));
pFind.addEventListener("keydown", (e) => {
  if (e.key !== "Enter") return;
  const first = pPanel.querySelector(".plat-list > :not([hidden])");
  if (first) { e.preventDefault(); first.click(); }
});
document.addEventListener("click", (e) => {
  if (!pPanel.hidden && !e.target.closest(".picker")) pickerOpen(false);
  if (menu.open && !menu.contains(e.target)) menu.open = false;
});

// The filters as a panel rising from the bottom (under 900px); the "More" menu.
export function openFilters() {
  panel.classList.add("open");
  scrim.hidden = false;
  document.documentElement.classList.add("x-lock");
  filtersBtn.setAttribute("aria-expanded", "true");
  $("x-filters-close").focus();
}
export function closeFilters(focus) {
  if (!panel.classList.contains("open")) return;
  panel.classList.remove("open");
  scrim.hidden = true;
  document.documentElement.classList.remove("x-lock");
  filtersBtn.setAttribute("aria-expanded", "false");
  if (focus !== false) filtersBtn.focus();
}
filtersBtn.setAttribute("aria-expanded", "false");
filtersBtn.addEventListener("click", openFilters);
for (const e of [$("x-filters-close"), apply, scrim]) e.addEventListener("click", () => closeFilters());
WIDE.addEventListener("change", (e) => { if (e.matches) closeFilters(false); });
menu.addEventListener("click", (e) => { if (e.target.closest(".menu-list button")) menu.open = false; });
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (!pPanel.hidden) { pickerOpen(false); pBtn.focus(); }
  else if (menu.open) { menu.open = false; menu.querySelector("summary").focus(); }
  else closeFilters();
});
