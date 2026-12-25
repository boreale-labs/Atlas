// The dialog the explorer's lists open in (a platform, a genre, years, a look): filterbar.js and stage.js fill it.
import { S, el, fold, icon, t } from "./core.js";
import { FAMILIES, choiceName, isPartial, shortName } from "./platforms.js";
import { LOOKS, lookNow } from "./skylooks.js";

// A list with its title and its cross. The button that asked for it has the focus again when it closes.
export function pickBox(button, inside, title = button.dataset.none || button.getAttribute("aria-label")) {
  const close = el("button", { type: "button", class: "ks-close", "aria-label": t("x_close") }, icon("i-ui-x"));
  const dialog = el("dialog", { class: "ks-pick", "aria-label": title }, el("div", { class: "ks-pick-head" }, el("h2", { text: title }), close), ...inside);
  close.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener("close", () => { dialog.remove(); button.setAttribute("aria-expanded", "false"); button.focus({ preventScroll: true }); });
  return dialog;
}

// The platforms by family, a line each: its name asks for all its games, its chevron shows its platforms and shops, each
// a choice too. The family of what is chosen is open. `games`: Map(value, how many), the ones with none left out;
// `line(value, name, count, on)` makes a choice; `real`: a family is none, only its platforms are. `find(words)` keeps
// what has them, the platforms found in sight.
export function familyRows(games, chosen, line, real) {
  const made = [];
  for (const { id, name, ids, value: whole } of FAMILIES) {
    const value = real ? "" : whole, mine = ids.filter((p) => games.get(p));
    if (!mine.length) continue;
    const open = el("button", { type: "button", class: "ks-open", "aria-controls": `ks-fam-${id}`, "aria-label": t("x_fam_open", { name }) }, icon("i-ui-chevron-down"));
    const inside = el("ul", { id: `ks-fam-${id}` }, ...mine.map((p) => {
      const li = line(p, choiceName(p), games.get(p), p === chosen);
      if (isPartial(p)) li.firstChild.firstChild.append(el("small", { text: t("x_partial_short") }));
      return li;
    }));
    const show = (on) => { inside.hidden = !on; open.setAttribute("aria-expanded", String(on)); };
    const row = value ? line(value, name, games.get(value), value === chosen) : el("li", {}, el("button", { type: "button" }, el("span", { text: name })));
    const main = row.firstChild;
    main.firstChild.append(el("small", { text: mine.map((p) => (id !== "xbox" ? shortName(p) : p === "xbox" ? "Microsoft Store" : S._names[p] || shortName(p))).join(", ") }));
    row.className = "ks-fam";
    row.append(open, inside);
    const mineChosen = mine.includes(chosen);
    show(mineChosen);
    open.addEventListener("click", () => show(inside.hidden));
    if (!value) main.addEventListener("click", () => show(inside.hidden));
    made.push({ row, name: fold(name), inside, show, mineChosen });
  }
  return { rows: made.map((m) => m.row), find(words) {
    const q = fold(words.trim());
    for (const m of made) {
      const whole = m.name.includes(q);
      let any = false;
      for (const li of m.inside.children) { const has = fold(li.textContent).includes(q); li.hidden = !whole && !has; any = any || has; }
      m.row.hidden = !whole && !any;
      m.show(q ? any : m.mineChosen);
    }
  } };
}

// The looks, each with what it is in a few words; `set(name)` takes one.
export const lookRows = (set) => Object.entries(LOOKS).map(([name, l]) => {
  const b = el("button", { type: "button", "aria-pressed": String(name === lookNow()) }, icon(`i-ui-${l.icon}`), el("span", { text: t(`x_look_${name}`) }, el("small", { text: t(l.short) })));
  b.addEventListener("click", () => set(name));
  return el("li", {}, b);
});

// Under its button on a wide screen, over it for the looks (`above`); as wide as the panel when that is the first page's
// column; from the foot of a phone (sky.css).
export function openPick(dialog, button, panelBox, above) {
  document.body.append(dialog);
  const r = button.getBoundingClientRect(), side = panelBox.getBoundingClientRect(), column = side.width < 480 && panelBox.contains(button);
  if (above) dialog.classList.add("ks-pick-look");
  const most = (document.body.classList.contains("x-sky") ? side.left : window.innerWidth) - 356;
  for (const [name, px] of [["--x", column ? side.left + 14 : Math.max(16, Math.min(r.left, most))], ["--up", window.innerHeight - r.top + 8], ["--y", r.bottom + 8], ["--w", column ? side.width - 28 : 340]]) {
    dialog.style.setProperty(name, `${px}px`);
  }
  button.setAttribute("aria-expanded", "true");
  dialog.showModal();
}
