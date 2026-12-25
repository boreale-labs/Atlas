// The game on the visitor's own Bridge (a Lantern server): a plain link to the page the server keeps for it (Lantern spec
// § 24.1), where they sign in, send it to a console, ask for it or wish for it. The address is typed here by the visitor, never taken
// from a link or a file; it stays in this browser, is sent nowhere and is not in Atlas's own address. So does the list of the
// games on it, which its own page sends once the visitor says yes there (bridgelist.js).
import { askList, switchId } from "./bridgelist.js";
import { S, el, icon, num, t, ymd } from "./core.js";
import { part } from "./sheetparts.js";

const KEY = "atlas-bridges", SCHEMA = 1, IDS = 8;

// The origin of what was typed: { url }, or { bad } with the text that says why not. A Bridge lets nobody sign in over http.
export function bridgeAddress(typed) {
  const text = String(typed || "").trim();
  let u;
  try { u = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(text) ? text : `https://${text}`); } catch (e) { return { bad: "x_bridge_bad" }; }
  if (u.protocol === "http:") return { bad: "x_bridge_http" };
  return u.protocol !== "https:" || !u.hostname || u.username || u.password ? { bad: "x_bridge_bad" } : { url: u.origin };
}

// What is kept: { schema, bridges: [{ url, games: { day, ids, complete }, mine }] }, a list for the day there are several (`mine`: devices.js). A newer `schema` reads as none and is
// never written over: what is typed then holds for this visit, as when the browser keeps nothing.
let visit = null;
const known = (doc) => !!doc && doc.schema === SCHEMA && Array.isArray(doc.bridges);
function readKept() {
  let raw;
  try { raw = localStorage.getItem(KEY); } catch (e) { return { doc: null, closed: true }; }
  try {
    const doc = JSON.parse(raw);
    return { doc: known(doc) ? doc : null, closed: !!doc && doc.schema > SCHEMA };
  } catch (e) { return { doc: null, closed: false }; }
}
export const bridges = () => ((visit || readKept().doc || {}).bridges || []).filter((b) => b && typeof b.url === "string" && bridgeAddress(b.url).url === b.url);
// Whether it was kept for the next visit.
export function keepBridges(list) {
  const { doc, closed } = readKept(), next = { ...doc, schema: SCHEMA, bridges: list };
  visit = next;
  if (closed) return false;
  try {
    if (list.length || Object.keys(next).length > 2) localStorage.setItem(KEY, JSON.stringify(next)); else localStorage.removeItem(KEY);
    visit = null;
    return true;
  } catch (e) { return false; /* for this visit only */ }
}

// Where the visitor's games are kept, said under them: in this browser, and on their Bridge once they shared them there.
export const keptNote = () => t(bridges().some((b) => b.mine) ? "x_dev_note" : "x_fav_note");

// The game's Switch title ids, the sheet's own first, then the ones of its other regions.
const everyId = (es) => {
  const e = es.find((x) => x.p === "switch");
  return e ? [...new Set([e.id, ...(e.regions || [])])].filter(switchId) : [];
};
export const switchIds = (es) => everyId(es).slice(0, IDS);

// The games a Bridge said it has, and the day it did: { day, ids }, or null. A memory, never proof that a game is not there.
export function gamesOn(bridge) {
  const g = bridge.games, day = g && /^\d{4}-\d\d-\d\d$/.test(g.day) ? +g.day.replaceAll("-", "") : 0;
  if (!day || !Array.isArray(g.ids)) return null;
  return { day, ids: g.ids };
}
// Only for a Bridge that is still among the ones kept: its page may answer after its address was changed or forgotten.
const keepGames = (url, games) => keepBridges(bridges().map((b) => {
  if (b.url !== url) return b;
  const { games: old, ...rest } = b;
  return games ? { ...rest, games } : rest;
}));
export const localDay = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-"); };
export const bridgeLink = (url, ids) => `${url}/.well-known/lantern-title?platform=switch&title_id=${ids.join(",")}`;

// The address, asked: for the first time (`old` is null) or to change it.
export function addressForm(old, done) {
  const input = el("input", { id: "g-bridge-url", type: "text", inputmode: "url", autocomplete: "url", autocapitalize: "none", spellcheck: "false", maxlength: "300", placeholder: "https://bridge.example.org", "aria-describedby": "g-bridge-wrong g-bridge-help" });
  if (old) input.value = old.url;
  const wrong = el("p", { id: "g-bridge-wrong", class: "wrong", role: "alert" });
  const button = (key, press) => { const b = el("button", { type: "button", class: "quiet", text: t(key) }); b.addEventListener("click", press); return b; };
  const others = () => bridges().filter((b) => !old || b.url !== old.url);
  const form = el("form", { novalidate: "", "data-audience": "private" }, el("label", { for: "g-bridge-url", text: t("x_bridge_address") }), input, wrong,
    el("p", { id: "g-bridge-help", class: "dim", text: `${t("x_bridge_kept")} ${t("x_bridge_old")}` }),
    el("div", { class: "acts" }, el("button", { type: "submit", class: "go", text: t("x_bridge_save") }),
      old ? button("x_bridge_cancel", done) : null, old ? button("x_bridge_forget", () => { keepBridges(others()); done(); }) : null));
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const { url, bad } = bridgeAddress(input.value);
    if (bad) {
      wrong.textContent = t(bad);
      input.setAttribute("aria-invalid", "true");
      input.focus();
      return;
    }
    // Changed where it stands in the list; the rest of what is kept of it (a later version's) stays with it, but neither
    // the games nor what was shared there: they are another server's.
    const all = bridges(), at = old ? all.findIndex((b) => b.url === old.url) : -1;
    if (at < 0) all.push({ url }); else if (url !== old.url) { const { games, mine, ...rest } = all[at]; all[at] = { ...rest, url }; }
    keepBridges(all.filter((b, i) => all.findIndex((x) => x.url === b.url) === i));
    done();
  });
  if (old) form.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); done(); } });
  return form;
}

// Whether the game is there, by the list the Bridge sent, and what to do with that list. `again` draws the card anew.
function listOf(b, ids, again) {
  const host = new URL(b.url).host, games = gamesOn(b);
  const said = el("p", { class: "said", role: "status" });
  const button = (key, press) => { const x = el("button", { type: "button", class: "quiet", text: t(key), "aria-label": `${t(key)}: ${host}` }); x.addEventListener("click", press); return x; };
  const ask = button(games ? "x_bridge_refresh" : "x_bridge_list", () => {
    const open = askList(b.url, (list) => { keepGames(b.url, { day: localDay(), ...list }); again(b.url); }, () => { said.textContent = ""; });
    said.textContent = t(open ? "x_bridge_wait" : "x_bridge_blocked");
  });
  ask.dataset.list = b.url;
  return {
    here: games && ids.some((id) => games.ids.includes(id)) ? el("p", { class: "here" }, icon("i-ui-check"), t("x_bridge_here")) : null,
    list: el("div", { class: "list" }, el("p", { text: games ? t("x_bridge_listed", { date: ymd(games.day), n: num(games.ids.length) }) : t("x_bridge_list_what") }),
      el("div", { class: "acts" }, ask, games ? button("x_bridge_erase", () => { keepGames(b.url, null); again(b.url); }) : null), said),
  };
}

// The section, on a game the Switch has: one folded line for whoever has given no address, else a button a Bridge.
export function onMyBridge(es) {
  const ids = switchIds(es), every = everyId(es);
  if (!ids.length) return null;
  const box = el("div", {});
  const draw = (editing) => {
    const list = bridges(), again = () => { draw(); box.querySelector("a, summary").focus(); };
    // The list's button is the one that was pressed: the focus stays on it. The sheet may be another game's by now.
    const listed = (url) => { draw(); const x = [...box.querySelectorAll("[data-list]")].find((y) => y.dataset.list === url); if (x && box.isConnected) x.focus(); };
    box.className = list.length ? "g-bridge" : "";
    if (!list.length) {
      box.replaceChildren(el("details", { class: "g-more g-bridge-ask" }, el("summary", { text: t("x_bridge_ask") }), el("p", { class: "dim" }, `${t("x_bridge_what")} `,
        // To the guide, on one of our own sites: it may know the visitor comes from Atlas, and nothing of the game.
        el("a", { href: S._guide, target: "_blank", rel: "noopener", referrerpolicy: "strict-origin", text: t("x_bridge_how") })), addressForm(null, again)));
      return;
    }
    const title = el("h2", { text: t("x_bridge_title") });
    if (editing) {
      box.replaceChildren(title, el("div", { class: "card" }, addressForm(editing, again)));
      box.querySelector("input").focus();
      return;
    }
    box.replaceChildren(title, ...list.map((b) => {
      const host = new URL(b.url).host, change = el("button", { type: "button", class: "quiet", text: t("x_bridge_change"), "aria-label": `${t("x_bridge_change")}: ${host}` });
      change.addEventListener("click", () => draw(b));
      const { here, list: its } = listOf(b, every, listed), [before, after] = t(here ? "x_bridge_there" : "x_bridge_opens").split("{host}");
      return el("div", { class: "card" }, here, el("a", { class: "go", href: bridgeLink(b.url, ids), target: "_blank", rel: "noopener noreferrer", referrerpolicy: "no-referrer" }, `${t("x_bridge_open")}\u00a0↗`),
        el("p", {}, before, el("b", { text: host }), after, " ", change), its);
    }));
  };
  draw();
  return part("bridge", "", box);
}
