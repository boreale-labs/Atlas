// Moving about a sheet and a list: the scroll fades, the section bar, the pager, the way back to the top and the arrows.
import { el, num, search, sheet, status, t } from "./core.js";
import { calm } from "./home.js";
import { go } from "./router.js";
import { MOTION } from "./tiles.js";

// A row that scrolls sideways says so: a fade on the edge that has more beyond it (explorer.css, under 600px).
export function scrollFades(...rows) {
  for (const row of rows.flatMap((r) => (r.matches && r.matches("dd, nav") ? [r] : [...r.querySelectorAll("dd")]))) {
    const update = () => {
      row.classList.toggle("fade-l", row.scrollLeft > 2);
      row.classList.toggle("fade-r", Math.abs(row.scrollLeft) + row.clientWidth < row.scrollWidth - 2);
      // A row that scrolls is reached by the keyboard too (arrows scroll it once focused); one that fits is left out of the tab order.
      if (row.scrollWidth > row.clientWidth + 1) row.tabIndex = 0; else row.removeAttribute("tabindex");
    };
    row.addEventListener("scroll", update, { passive: true });
    if (window.ResizeObserver) new ResizeObserver(update).observe(row);
    update();
  }
}

// The bar that slides in once the head has left the window: the game, its score, the sheet's sections (the one in
// view marked). Buttons, not links: the address belongs to the router.
export let barOff = null;
export let keepScroll = null;       // the scroll to come back to after the sheet is drawn again (its views' buttons)
export const setKeepScroll = (v) => { keepScroll = v; };
export function sectionBar(head, name, score) {
  if (barOff) barOff();
  const targets = [...sheet.querySelectorAll(".cols section")].filter((x) => x.querySelector(":scope > h3"));
  if (!targets.length) return null;
  const ctl = new AbortController(), on = { signal: ctl.signal, passive: true };
  const buttons = targets.map((sec) => {
    const b = el("button", { type: "button", class: "tab", text: sec.querySelector(":scope > h3").textContent });
    b.addEventListener("click", () => sec.scrollIntoView({ behavior: MOTION.matches ? "smooth" : "auto", block: "start" }));
    return b;
  });
  // On a phone the same sections stand as a row under the head from the start (the fixed bar only comes once the head is gone).
  const jump = el("nav", { class: "jump", "aria-label": t("x_sections") }, ...targets.map((sec) => {
    const b = el("button", { type: "button", class: "tab", text: sec.querySelector(":scope > h3").textContent });
    b.addEventListener("click", () => sec.scrollIntoView({ behavior: MOTION.matches ? "smooth" : "auto", block: "start" }));
    return b;
  }));
  head.after(jump);
  scrollFades(jump);
  const bar = el("div", { class: "sheet-bar", inert: "" },
    el("p", { class: "bar-title" }, el("span", { text: name }), score ? el("b", { text: String(score) }) : null),
    el("nav", { "aria-label": t("x_sections") }, ...buttons));
  let frame = 0;
  const update = () => {
    frame = 0;
    const shownBar = head.getBoundingClientRect().bottom < 0;
    bar.classList.toggle("on", shownBar);
    bar.toggleAttribute("inert", !shownBar);
    let here = -1;
    // A section that left the page (a screenshots strip none of whose pictures came) leaves the bar too.
    targets.forEach((sec, i) => { buttons[i].hidden = jump.children[i].hidden = !sec.isConnected; if (sec.isConnected && sec.getBoundingClientRect().top <= window.innerHeight * 0.3) here = i; });
    buttons.forEach((b, i) => { b.classList.toggle("here", i === here); if (i === here) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current"); });
    const cur = buttons[here];
    if (cur && shownBar) { const nav = bar.querySelector("nav"); nav.scrollLeft = cur.offsetLeft - nav.offsetLeft - (nav.clientWidth - cur.offsetWidth) / 2; }   // offsetLeft is the bar's (it is fixed), not the nav's
  };
  const ask = () => { if (!frame) frame = requestAnimationFrame(update); };
  window.addEventListener("scroll", ask, on);
  window.addEventListener("resize", ask, on);
  barOff = () => { ctl.abort(); jump.remove(); barOff = null; };
  ask();
  return bar;
}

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
document.querySelector('#x-bottom [data-go="search"]').addEventListener("click", () => { window.scrollTo({ top: 0, behavior: calm() ? "auto" : "smooth" }); search.focus(); });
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
document.querySelector(".skip").addEventListener("click", (e) => { e.preventDefault(); status.focus(); status.scrollIntoView({ block: "start" }); });
// The arrows step through the list a sheet was opened from.
document.addEventListener("keydown", (e) => {
  if (!pagerNow || sheet.hidden || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || !["ArrowLeft", "ArrowRight"].includes(e.key)
    || (e.target.closest && e.target.closest("input, select, textarea, [contenteditable], dialog"))) return;
  const to = e.key === "ArrowLeft" ? pagerNow.prev : pagerNow.next;
  if (to) { e.preventDefault(); go(to); }
});
