// The sky's place of the visitor's own games (skyhome.js, `#all/favorites`): its parts (`in=<part>`), which games are in
// each, what a row says, the buttons over the list, and the word about a copy. The games are the library's (library.js);
// those "on my server" are the list the visitor's Bridge sent (bridge.js), read there and not copied.
import { bridges, gamesOn } from "./bridge.js";
import { openBring, saveCopy } from "./bring.js";
import { starsButton } from "./calendar.js";
import { el, get, icon, num, t } from "./core.js";
import { listSharer } from "./favs.js";
import { stateIcon, stateName } from "./keeper.js";
import { STATES, copyDue, copyNow, dayNow, gameOf, keepCopy, library, libraryStamp, renameGames } from "./library.js";
import { FIRST_VISIT, from } from "./router.js";
import { bareRef, findRefs, sky } from "./skydata.js";
import { leftToFinish, pickButton } from "./skylength.js";

const PARTS = ["", "fav", ...STATES, "server"], SHARED = 60;
export const partIn = (query) => (PARTS.includes(query.get("in")) ? query.get("in") || "" : "");
const inPart = (part) => (g) => !part || (part === "fav" ? g.fav : g.s === part);
const partName = (part) => (!part ? t("x_lib_all") : part === "fav" ? t("x_favorites") : part === "server" ? t("x_lib_server") : stateName(part));

const serverIds = () => [...new Set(bridges().flatMap((b) => (gamesOn(b) || { ids: [] }).ids))];
// The games of a part, what is played first, then the last put there: [{ k, name, … }].
export async function gamesIn(part) {
  if (part !== "server") {
    return library().filter(inPart(part)).map((g, i) => [g, i])
      .sort(([a, i], [b, j]) => (part ? 0 : (b.s === "playing") - (a.s === "playing")) || (b.at || 0) - (a.at || 0) || j - i).map(([g]) => g);
  }
  const ids = serverIds(), { games } = ids.length ? await get("x/ids/switch.json") : { games: {} };
  const keys = ids.map((id) => { const to = games[id.toLowerCase()]; return !to ? `switch/${id}` : to.includes("/") ? to : `u/${to}`; });
  return [...new Set(keys)].map((k) => ({ k, name: k.split("/")[1] }));
}
// The stars of these games, put in `at` in their order, page after page (skydata.js, findRefs()). One kept as its one
// platform's that has a sheet of all its platforms since is found too, and `mine` (not a list shared) takes its new key.
export async function starsOf(list, at, mine, more) {
  const places = new Map(), moved = new Map();
  list.forEach((f, k) => places.set(bareRef(f.k), [...(places.get(bareRef(f.k)) || []), k]));
  await findRefs(places.keys(), (i, ref) => {
    for (const k of places.get(bareRef(ref))) {
      at[k] = i;
      if (list[k].k !== favKey(ref)) moved.set(list[k].k, favKey(ref));
    }
  }, more);
  if (mine) renameGames(moved);
}
const favKey = (ref) => (ref.includes("/") ? ref : `u/${ref}`);
// A number that changes when what the place shows does.
export const mineStamp = () => `${libraryStamp()} ${serverIds().length}`;

// The parts as a row of buttons, those that have a game; `go(part)` opens one.
export function drawParts(box, part, go) {
  const all = library(), n = (p) => (p === "server" ? serverIds().length : all.filter(inPart(p)).length), some = PARTS.map((p) => [p, n(p)]).filter(([p, k]) => k || p === part);
  box.hidden = some.length < 3 && !part;
  const had = box.contains(document.activeElement);
  box.replaceChildren(...(box.hidden ? [] : some.map(([p, k]) => {
    const b = el("button", { type: "button", "aria-pressed": String(p === part) }, p === "fav" ? icon("i-ui-heart") : p === "server" ? icon("i-ui-server") : p ? stateIcon(p) : null, el("span", { text: partName(p) }), el("small", { text: num(k) }));
    b.addEventListener("click", () => go(p));
    return b;
  })));
  const on = box.querySelector("[aria-pressed=true]");
  if (!on) return;
  if (had) on.focus({ preventScroll: true });
  box.scrollLeft = on.offsetLeft - (box.clientWidth - on.offsetWidth) / 2;
}

// What a game is to the visitor: its state's icon and word in their own place, the icon alone in the others, nothing in the
// part that says it already.
export function markOf(ref, inFull, part) {
  const g = gameOf([ref.includes("/") ? ref : `u/${ref}`]);
  if (!g || (part && part === (g.s || "fav"))) return null;
  const name = g.s ? stateName(g.s) : t("x_favorites");
  return el("span", { class: `ks-mark${g.s ? ` ${g.s}` : ""}`, title: name }, g.s ? stateIcon(g.s) : icon("i-ui-heart"), el("span", { class: inFull && g.s ? "" : "sr", text: name }));
}

// The line under the count: how far the visitor is and how long is left, for a library with states.
export function lineOfMine(part, among) {
  const all = library().filter((g) => g.s && g.s !== "wanted"), done = all.filter((g) => g.s === "finished").length;
  const said = [all.length > 1 && done ? t("x_lib_line", { done: num(done), n: num(all.length) }) : "", leftToFinish(among)].filter(Boolean);
  return !part && said.length ? [said.join(" ")] : null;
}

// The buttons over the list. `order`: the games asked for, by their star; `loose`: those that are no star.
export function minesActs({ part, order, among, games }) {
  const bring = el("button", { type: "button" }, icon("i-ui-plus"), t("x_lib_bring"));
  bring.addEventListener("click", () => openBring(bring));
  // The same games on the visitor's other devices, by way of their own Bridge.
  const devices = el("button", { type: "button", "aria-haspopup": "dialog" }, icon("i-ui-monitor-smartphone"), t("x_dev_button"));
  devices.addEventListener("click", async () => (await import("./devices.js")).openDevices(devices));
  if (!games.length) return [bring, devices];
  // One to play, among what is asked: owned and not finished, or any where that says nothing.
  const free = order.filter((i) => { const g = gameOf([sky.refs[i]?.includes("/") ? sky.refs[i] : `u/${sky.refs[i]}`]); return part && part !== "playing" ? true : g && (g.s === "owned" || g.s === "playing"); });
  const pick = free.length > 2 && part !== "wanted" && part !== "finished" ? pickButton(free) : "";
  return [pick, bring, devices, games.length <= SHARED && part !== "server" ? listSharer(games, {}) : "", starsButton(among) || "",
    part === "fav" ? el("a", { href: `#${from || FIRST_VISIT[0]}/favorites`, text: t("x_mine_manage") }) : ""].filter(Boolean);
}

// The word about a copy, when many changes are in no file: once, then not before a fortnight.
export function drawCopy(box, on) {
  box.hidden = !on || !copyDue();
  if (box.hidden) { box.replaceChildren(); return; }
  const save = el("button", { type: "button", class: "go", text: t("x_lib_copy_save") }), later = el("button", { type: "button", text: t("x_lib_later") });
  save.addEventListener("click", saveCopy);
  later.addEventListener("click", () => keepCopy({ ...copyNow(), later: dayNow() + 14 }));
  box.replaceChildren(el("p", { text: t("x_lib_copy_due") }), el("div", {}, save, later));
}
