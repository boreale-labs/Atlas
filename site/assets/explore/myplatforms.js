// "My platforms": the machines and the shops the visitor plays on, said once and kept in this browser, then one choice
// among the platforms on every screen (filterbar.js) and in "Browse". An address never says "mine": it names them, so a
// link shows the same games to everyone.
//   atlas-platforms: { schema, on: [platform's or shop's id, …] }; a newer `schema` reads as none and is not written over.
import { el, icon, t } from "./core.js";
import { FAMILIES, asChoice, choiceName, isPlatform } from "./platforms.js";
import { openPick, pickBox } from "./skypick.js";

const MINE = "atlas-platforms", MINE_SCHEMA = 1;
let mineNow = null, mineClosed = false;
export function myPlatforms() {
  if (mineNow) return mineNow;
  let doc = null;
  try { doc = JSON.parse(localStorage.getItem(MINE) || "null"); } catch (e) { /* none, or not ours */ }
  mineClosed = !!doc && doc.schema > MINE_SCHEMA;
  mineNow = doc && doc.schema === MINE_SCHEMA && Array.isArray(doc.on) ? [...new Set(doc.on.filter(isPlatform))] : [];
  return mineNow;
}
export function keepPlatforms(ids) {
  myPlatforms();
  mineNow = [...new Set(ids.filter(isPlatform))];
  if (!mineClosed) try { localStorage.setItem(MINE, JSON.stringify({ schema: MINE_SCHEMA, on: mineNow })); } catch (e) { /* for this visit */ }
}
export const myChoice = () => asChoice(myPlatforms());

// The list to say them with, a box each under its family; `done(choice)` once they are kept.
export function chooseMine(button, panelBox, there, done) {
  const mine = new Set(myPlatforms()), boxes = [];
  const list = el("ul", { class: "ks-mine" }, ...FAMILIES.flatMap(({ name, ids }) => {
    const on = ids.filter((p) => there.has(p));
    return on.length ? [el("li", { class: "ks-group" }, el("h3", { text: name })), ...on.map((p) => {
      const box = el("input", { type: "checkbox", value: p });
      box.checked = mine.has(p);
      boxes.push(box);
      return el("li", {}, el("label", {}, box, el("span", { text: choiceName(p) })));
    })] : [];
  }));
  const keep = el("button", { type: "button", class: "ks-done" }, icon("i-ui-check"), t("x_mine_keep"));
  const dialog = pickBox(button, [el("p", { class: "ks-hint", text: t("x_mine_which") }), list, keep], t("x_mine_platforms"));
  keep.addEventListener("click", () => { keepPlatforms(boxes.filter((b) => b.checked).map((b) => b.value)); dialog.close(); done(myChoice()); });
  openPick(dialog, button, panelBox);
  return dialog;
}
// "My platforms" at the head of the platforms' list: a press asks for them (the first time, says which they are), and the
// button beside it changes them.
export function mineRow(line, count, chosen, change) {
  const mine = myChoice(), row = mine ? line(mine, t("x_mine_platforms"), count, chosen === mine, icon("i-ui-heart"))
    : el("li", { class: "ks-own" }, el("button", { type: "button" }, icon("i-ui-heart"), el("span", { text: t("x_mine_platforms") }, el("small", { text: t("x_mine_which") }))));
  if (!mine) { row.firstChild.addEventListener("click", change); return row; }
  const names = myPlatforms().map(choiceName).join(", "), edit = el("button", { type: "button", class: "ks-open", "aria-label": t("x_mine_change"), title: t("x_mine_change") }, icon("i-ui-sliders-horizontal"));
  row.querySelector("span").append(el("small", { text: names }));
  row.className = "ks-fam ks-own";
  edit.addEventListener("click", change);
  row.append(edit);
  return row;
}
