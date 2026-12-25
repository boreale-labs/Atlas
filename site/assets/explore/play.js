// Games to play over the sky's (#all/play with what is asked): a quiz (quiz.js) and a duel between two of the best known,
// whose ranking is kept in this browser only. Loaded when it is first opened (show.js).
import { sayBand } from "./band.js";
import { askSky, drawActive, leaveBrowse } from "./browse.js";
import { placeholders } from "./chrome.js";
import { el, results, sheet, t } from "./core.js";
import { favHref } from "./favs.js";
import { quizBox } from "./quiz.js";
import { action, nothing, setStatus } from "./router.js";
import { section } from "./search.js";
import { playBox } from "./show.js";
import { NO_DAY, sky } from "./skydata.js";
import { coverOf, nameAt, refOf } from "./starrow.js";
import { reveal } from "./tiles.js";

const DUEL = "atlas-duel", KEPT = 200, POOL = 200, KNOWN = 400;
const readRanks = () => { try { const v = JSON.parse(localStorage.getItem(DUEL) || ""); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; } catch (e) { return {}; } };
const keepRanks = (v) => { try { localStorage.setItem(DUEL, JSON.stringify(v)); } catch (e) { /* not kept */ } };

export async function playView(query) {
  const here = location.hash, asks = new URLSearchParams(query);
  for (const key of ["quiz", "sort"]) asks.delete(key);
  leaveBrowse();
  sheet.hidden = true;
  results.hidden = true;
  setStatus(t("x_loading"));
  placeholders(playBox);
  const { b, v } = await askSky(asks), known = v.ids.slice(0, KNOWN);
  await b.names(known);
  if (location.hash !== here) return;
  sayBand(t("x_play"), v.picked, { order: v.ids, match: v.mask, rank: [] });
  drawActive(b, v, "play");
  setStatus("");
  const named = known.filter((i) => sky.names[i]), out = named.filter((i) => sky.stars.day[i] !== NO_DAY && sky.stars.day[i] <= sky.today && !(sky.beside[i] > 0));
  const quiz = await quizBox({ code: query.get("quiz") || "", asks, pool: out });
  // The quiz drawn is in the address: the page is the one to send, or to come back to.
  if (location.hash !== here && location.hash !== quiz?.address) return;
  if (!quiz && named.length < 2) { playBox.replaceChildren(); nothing([action(t("x_clear"), "#all/play")]); return; }
  playBox.replaceChildren(...[quiz && quiz.box, named.length > 1 ? section(t("x_duel"), duelBox(named.slice(0, POOL), v.picked > 0)) : null].filter(Boolean));
  playBox.hidden = false;
  reveal(playBox);
}

// `pool`: the stars it draws from; `asked`: whether they are those of a question, whose ranking is then of them only.
function duelBox(pool, asked) {
  const box = el("div", { class: "duel" }), board = el("div", { class: "duel-rank" }), keyOfStar = (i) => refOf(i).join("/"), keys = new Set(pool.map(keyOfStar));
  takeOver(pool, keyOfStar);
  let last = "";
  const drawBoard = () => {
    const mine = Object.entries(readRanks()).filter(([k, v]) => v && v.n && (!asked || keys.has(k)));
    const top = mine.sort((a, b) => (b[1].w + 1) / (b[1].n + 2) - (a[1].w + 1) / (a[1].n + 2) || b[1].n - a[1].n).slice(0, 10);
    const reset = el("button", { type: "button", class: "compare", text: t("x_duel_reset") });
    reset.addEventListener("click", () => { const keep = readRanks(); for (const [k] of mine) delete keep[k]; keepRanks(keep); drawBoard(); });
    board.replaceChildren(...(top.length ? [el("h4", { text: t("x_duel_rank") }),
      el("ol", {}, ...top.map(([k, v]) => el("li", {}, el("a", { href: favHref(k), text: v.name }), el("span", { class: "dim", text: `${v.w} / ${v.n}` })))), reset] : []));
  };
  const deal = () => {
    let a, b, id;
    do { a = pool[Math.floor(Math.random() * pool.length)]; b = pool[Math.floor(Math.random() * pool.length)]; id = [a, b].sort().join("|"); } while (a === b || (id === last && pool.length > 2));
    last = id;
    const vote = (win, lose) => {
      window.borealeCount?.("duel");        // that one was played, not who won
      const all = readRanks();
      for (const [i, won] of [[win, 1], [lose, 0]]) { const k = keyOfStar(i), v = all[k] || { w: 0, n: 0 }; all[k] = { ...v, name: nameAt(i), w: v.w + won, n: v.n + 1 }; }
      // Kept small: only the most played.
      keepRanks(Object.fromEntries(Object.entries(all).sort((x, y) => y[1].n - x[1].n).slice(0, KEPT)));
      drawBoard();
      deal();
    };
    const side = (i, other) => {
      const btn = el("button", { type: "button", class: "duel-side" }, coverOf(i), el("span", { class: "name", text: nameAt(i) }));
      btn.addEventListener("click", () => { vote(i, other); box.querySelector(".duel-side").focus({ preventScroll: true }); });
      return btn;
    };
    const skip = el("button", { type: "button", class: "compare", text: t("x_duel_skip") });
    skip.addEventListener("click", () => { deal(); box.querySelector(":scope > .compare").focus({ preventScroll: true }); });
    box.replaceChildren(el("p", { class: "dim", text: t("x_duel_hint") }), el("div", { class: "duel-pair" }, side(a, b), el("span", { class: "duel-vs", "aria-hidden": "true", text: "vs" }), side(b, a)), skip);
  };
  deal();
  drawBoard();
  return el("div", { class: "duel-both" }, box, board);
}

// The duel was one platform's, and named its games by that platform's ids ("steam/620"): the wins of a game that has a
// sheet for all its platforms go to that one, found by its name. To take out in July 2027.
function takeOver(pool, keyOfStar) {
  const all = readRanks(), old = Object.keys(all).filter((k) => !k.startsWith("u/")), at = new Map(pool.map((i) => [nameAt(i), keyOfStar(i)]));
  const moved = old.filter((k) => all[k] && at.has(all[k].name) && at.get(all[k].name) !== k);
  for (const k of moved) {
    const to = at.get(all[k].name), had = all[to] || { w: 0, n: 0 };
    all[to] = { name: all[k].name, w: had.w + all[k].w, n: had.n + all[k].n };
    delete all[k];
  }
  if (moved.length) keepRanks(all);
}
