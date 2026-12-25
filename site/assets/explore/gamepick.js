// A field that finds a game by its name among all of them, as the visitor types: the ends of a path (path.js), an answer
// of the quiz (quiz.js). A game is { ref, name, pic, star }, `ref` as the sky has it ("Q12345", or "steam/620").
import { el, t } from "./core.js";
import { namedCover } from "./land.js";
import { cover, tileOrigins } from "./media.js";
import { NO_DAY, choose, pageCount, readNames, readStars, sky, yearOfDay } from "./skydata.js";

export const splitRef = (ref) => { const at = ref.indexOf("/"); return at < 0 ? ["u", ref] : [ref.slice(0, at), ref.slice(at + 1)]; };
export const yearAt = (i) => (sky.stars.day[i] === NO_DAY ? "" : String(yearOfDay(sky.stars.day[i])));
export const gameCover = (g) => { const [kind, id] = splitRef(g.ref); return cover(tileOrigins(kind, id, g.pic), () => namedCover(id, g.name || id)); };

// ---- A game's field: what is typed gives the games of that name, the best known first.
export function pickField(label, game, picked, hint = "x_pa_pick") {
  const id = `pa-${label}`, input = el("input", { type: "search", id, role: "combobox", "aria-expanded": "false", "aria-controls": `${id}-list`, "aria-autocomplete": "list", placeholder: t(hint), autocomplete: "off", spellcheck: "false", enterkeyhint: "search" });
  const list = el("ul", { id: `${id}-list`, role: "listbox", "aria-label": t(label), hidden: "" }), face = el("span", { class: "pa-face", "aria-hidden": "true" });
  const box = el("div", { class: "pa-pick" }, el("label", { for: id, text: t(label) }), face, input, list);
  let at = -1, run = 0;
  const rest = () => { input.value = game ? game.name : ""; face.replaceChildren(game ? gameCover(game) : ""); close(); };
  const close = () => { list.hidden = true; at = -1; input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); };
  const mark = () => [...list.children].forEach((li, i) => { li.setAttribute("aria-selected", String(i === at)); if (i === at) { li.scrollIntoView({ block: "nearest" }); input.setAttribute("aria-activedescendant", li.id); } });
  const take = (i) => { run++; game = { ref: sky.refs[i], name: sky.names[i], pic: sky.pics[i], star: i }; rest(); picked(game); };
  const fill = async () => {
    const q = input.value.trim(), mine = ++run;
    if (q.length < 2) { close(); return; }
    await readStars();
    for (let page = 0, n = 0; n < 7 && page < pageCount() && mine === run; page++) {
      await readNames(page);
      const order = choose({ q }).order.slice(0, 7);
      if (mine !== run || order.length === n) continue;
      n = order.length;
      list.replaceChildren(...order.map((i, k) => {
        const li = el("li", { role: "option", id: `${id}-${k}`, "aria-selected": "false", "data-star": String(i) }, gameCover({ ref: sky.refs[i], name: sky.names[i], pic: sky.pics[i] }), el("span", { text: sky.names[i] }), el("small", { text: yearAt(i) }));
        li.addEventListener("pointerdown", (e) => e.preventDefault());
        li.addEventListener("click", () => take(i));
        return li;
      }));
      list.hidden = false;
      input.setAttribute("aria-expanded", "true");
      at = Math.min(Math.max(at, 0), n - 1);
      mark();
    }
    if (mine === run && !choose({ q }).order.length) close();
  };
  input.addEventListener("input", () => { at = 0; fill().catch(() => close()); });
  input.addEventListener("focus", () => input.select());
  input.addEventListener("blur", () => { run++; rest(); });
  input.addEventListener("keydown", (e) => {
    const n = list.children.length;
    if (list.hidden) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); at = (at + (e.key === "ArrowDown" ? 1 : n - 1)) % n; mark(); }
    else if (e.key === "Enter" && list.children[at]) { e.preventDefault(); take(Number(list.children[at].dataset.star)); }
    else if (e.key === "Escape") { e.preventDefault(); rest(); }
  });
  rest();
  return box;
}
