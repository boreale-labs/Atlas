// The filters' panel beside a list (a phone's rises from the bottom), the "More" menu, and a platform's colour.
import { $, WIDE, apply, menu, panel, scrim } from "./core.js";
import { hueOf } from "./media.js";
import { TINTS } from "./platforms.js";

export const tintOf = (p) => TINTS[p] || `hsl(${hueOf(p)} 60% 50%)`;
let asker = null;       // the button that opened the panel: it has the focus again when it closes
// The filters as a panel rising from the bottom (under 900px); the "More" menu.
export function openFilters() {
  panel.classList.add("open");
  scrim.hidden = false;
  document.documentElement.classList.add("x-lock");
  asker = document.activeElement;
  $("x-filters-close").focus();
}
export function closeFilters(focus) {
  if (!panel.classList.contains("open")) return;
  panel.classList.remove("open");
  scrim.hidden = true;
  document.documentElement.classList.remove("x-lock");
  if (focus !== false && asker) asker.focus();
}
for (const e of [$("x-filters-close"), apply, scrim]) e.addEventListener("click", () => closeFilters());
WIDE.addEventListener("change", (e) => { if (e.matches) closeFilters(false); });
document.addEventListener("click", (e) => { if (menu.open && !menu.contains(e.target)) menu.open = false; });
menu.addEventListener("click", (e) => { if (e.target.closest(".menu-list :is(button, a)")) menu.open = false; });
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (menu.open) { menu.open = false; menu.querySelector("summary").focus(); }
  else closeFilters();
});
