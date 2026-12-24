// Moving about a sheet and a list: the scroll fades, the section bar, the pager, the way back to the top and the arrows.
import { $, el, num, searchBox, sheet, status, t } from "./core.js";
import { calm } from "./home.js";
import { go } from "./router.js";

export let keepScroll = null;       // the scroll to come back to after the sheet is drawn again (its platforms' links)
export const setKeepScroll = (v) => { keepScroll = v; };

// Where a sheet was opened from (kept for the tab): the list's address, how far it was scrolled, how many rows it
// showed and its games in order. The sheet steps to the one before and after (arrows too), and the list comes
// back as it was.
export const TRAIL = "atlas-trail";
export const trail = () => { try { return JSON.parse(sessionStorage.getItem(TRAIL) || "null"); } catch (e) { return null; } };
let pagerNow = null;
export function pager(es) {
  pagerNow = null;
  const tr = trail();
  if (!tr || !Array.isArray(tr.rows)) return null;
  const mine = new Set([location.hash.split("?")[0], ...es.map((e) => `#${e.p}/game/${encodeURIComponent(e.id)}`)]);
  const at = tr.rows.findIndex(([h]) => mine.has(h));
  if (at < 0) return null;
  const step = (r, key, label, sign) => (r
    ? el("a", { class: `step ${key}`, href: r[0], rel: key, title: `${label}: ${r[1]}`, "aria-label": `${label}: ${r[1]}`, text: sign })
    : el("span", { class: `step ${key} off`, "aria-hidden": "true", text: sign }));
  const prev = tr.rows[at - 1], next = tr.rows[at + 1];
  pagerNow = { prev: prev && prev[0], next: next && next[0] };
  return el("span", { class: "pager fab", role: "group", "aria-label": t("x_prev") + " / " + t("x_next") }, step(prev, "prev", t("x_prev"), "‹"), el("span", { class: "dim", text: `${num(at + 1)} / ${num(tr.rows.length)}` }), step(next, "next", t("x_next"), "›"));
}


// The bar at the foot of a phone: where a thumb reaches (home, browse, search, favorites). Search takes the focus.
document.querySelector('#x-bottom [data-go="search"]').addEventListener("click", () => { window.scrollTo({ top: 0, behavior: calm() ? "auto" : "smooth" }); searchBox().focus(); });
// A round arrow at the foot of the window (a phone's only: explorer.css) that takes the page back to its top, shown once
// more than a screen has been scrolled.
const toTopBtn = el("button", { type: "button", class: "totop", title: t("x_to_top"), "aria-label": t("x_to_top"), hidden: "", text: "↑" });
toTopBtn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: calm() ? "auto" : "smooth" }));
document.body.append(toTopBtn);
let toTopOn = false;
const syncToTop = () => { const on = window.scrollY > window.innerHeight; if (on !== toTopOn) { toTopOn = on; toTopBtn.hidden = !on; } };
window.addEventListener("scroll", syncToTop, { passive: true });
syncToTop();
// "Skip to results": the address is the router's, so the link moves the focus itself.
document.querySelector(".skip").addEventListener("click", (e) => { e.preventDefault(); const to = document.body.classList.contains("x-sky") ? $("ks-title") : status; to.focus(); to.scrollIntoView({ block: "start" }); });
// The arrows step through the list a sheet was opened from.
document.addEventListener("keydown", (e) => {
  if (!pagerNow || sheet.hidden || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || !["ArrowLeft", "ArrowRight"].includes(e.key)
    || (e.target.closest && e.target.closest("input, select, textarea, [contenteditable], dialog"))) return;
  const to = e.key === "ArrowLeft" ? pagerNow.prev : pagerNow.next;
  if (to) { e.preventDefault(); go(to); }
});
