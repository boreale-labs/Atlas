// A game's place in the visitor's library, on its sheet: one button that says it (wanted, owned, being played, finished)
// and the dialog where it is chosen, with the platforms the game is owned on.
import { keptNote } from "./bridge.js";
import { el, icon, t } from "./core.js";
import { keysOf, picRefOf, sheetKey, whileThere } from "./favs.js";
import { STATES, askToKeep, gameOf, setGame } from "./library.js";
import { shortName, storeName } from "./platforms.js";

export const STATE_ICONS = { playing: "gamepad-2", owned: "library", wanted: "gift", finished: "flag" };
export const stateIcon = (s) => icon(`i-ui-${STATE_ICONS[s]}`);
export const stateName = (s) => t(`x_lib_${s}`);

// A dialog in the middle of a wide window, from the foot of a phone (library.css). The button that asked has the focus
// again when it closes.
export function libraryBox(button, title, ...inside) {
  const close = el("button", { type: "button", class: "ks-close", "aria-label": t("x_close") }, icon("i-ui-x"));
  const box = el("dialog", { class: "lib-box", "data-audience": "private", "aria-label": title }, el("div", { class: "lib-head" }, el("h2", { text: title }), close), ...inside);
  close.addEventListener("click", () => box.close());
  box.addEventListener("click", (e) => { if (e.target === box) box.close(); });
  // Another view behind it (the way back, on a phone): it goes with the one it was about.
  const left = () => box.close();
  window.addEventListener("hashchange", left);
  box.addEventListener("close", () => { window.removeEventListener("hashchange", left); box.remove(); if (button.isConnected) button.focus({ preventScroll: true }); });
  document.body.append(box);
  box.showModal();
  return box;
}

export function keeper(m, es) {
  if (!sheetKey(m, es)) return null;
  const keys = keysOf(m, es), name = m.name || m.id || "", ids = es.map((e) => e.p);
  const b = el("button", { type: "button", class: "g-keep", "aria-haspopup": "dialog" });
  const now = () => gameOf(keys) || {}, on = () => (now().on || []).filter((p) => ids.includes(p));
  const draw = () => {
    const { s } = now(), where = on().map(shortName).join(", ");
    b.classList.toggle("on", !!s);
    b.replaceChildren(s ? stateIcon(s) : icon("i-ui-plus"), el("span", { text: s ? stateName(s) : t("x_lib_add") }), s && where && s !== "wanted" ? el("small", { text: where }) : "");
  };
  const set = (change) => { setGame(keys, { name, pic: picRefOf(es), ...change }); askToKeep(); };
  b.addEventListener("click", () => {
    const body = el("div", { class: "lib-body" }), box = libraryBox(b, t("x_place_mine"), body);
    const show = (focus) => {
      const { s } = now(), mine = on();
      const press = (label, ico, pressed, act, key) => { const x = el("button", { type: "button", "aria-pressed": String(pressed), "data-key": key }, ico, el("span", { text: label })); x.addEventListener("click", act); return x; };
      const states = STATES.map((state) => press(stateName(state), stateIcon(state), s === state, () => {
        // On one platform there is nothing more to ask.
        set({ s: state, on: state === "wanted" ? null : mine.length ? mine : ids.length === 1 ? ids : null });
        if (state === "wanted" || ids.length === 1) box.close(); else show(state);
      }, state));
      const where = s && s !== "wanted" && ids.length > 1 ? [el("h3", { text: t("x_lib_where") }), el("div", { class: "lib-chips lib-on" }, ...ids.map((p) => press(storeName(p), icon("i-ui-check"), mine.includes(p), () => {
        const next = mine.includes(p) ? mine.filter((x) => x !== p) : [...mine, p];
        set({ on: next.length ? next : null });
        show(p);
      }, p)))] : [];
      const out = s ? el("button", { type: "button", class: "lib-out", text: t("x_lib_remove") }) : null;
      if (out) out.addEventListener("click", () => { set({ s: null, on: null }); box.close(); });
      body.replaceChildren(el("div", { class: "lib-states" }, ...states), ...where, ...[el("p", { class: "dim", text: keptNote() }), out].filter(Boolean));
      if (focus) body.querySelector(`[data-key="${focus}"]`)?.focus();
    };
    show("");
    (body.querySelector("[aria-pressed=true]") || body.querySelector("button")).focus();
  });
  whileThere(b, draw);
  draw();
  return b;
}
