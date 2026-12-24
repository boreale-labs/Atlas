// The dialog the first page's lists open in (a platform, a genre, years, a look): skyhome.js fills it.
import { el, icon, t } from "./core.js";

// A list with its title and its cross. The button that asked for it has the focus again when it closes.
export function pickBox(button, inside) {
  const close = el("button", { type: "button", class: "ks-close", "aria-label": t("x_close") }, icon("i-ui-x"));
  const dialog = el("dialog", { class: "ks-pick", "aria-label": button.dataset.none }, el("div", { class: "ks-pick-head" }, el("h2", { text: button.dataset.none }), close), ...inside);
  close.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener("close", () => { dialog.remove(); button.setAttribute("aria-expanded", "false"); button.focus({ preventScroll: true }); });
  return dialog;
}

// Under its button on a wide screen, over it for the looks (`above`), as wide as the panel when the button is in it;
// from the foot of a phone (sky.css).
export function openPick(dialog, button, panelBox, above) {
  document.body.append(dialog);
  const r = button.getBoundingClientRect(), side = panelBox.getBoundingClientRect(), outside = !panelBox.contains(button);
  if (above) dialog.classList.add("ks-pick-look");
  for (const [name, px] of [["--x", outside ? Math.max(16, Math.min(r.left, side.left - 356)) : side.left + 14], ["--up", window.innerHeight - r.top + 8], ["--y", r.bottom + 8], ["--w", outside ? 340 : side.width - 28]]) {
    dialog.style.setProperty(name, `${px}px`);
  }
  button.setAttribute("aria-expanded", "true");
  dialog.showModal();
}
