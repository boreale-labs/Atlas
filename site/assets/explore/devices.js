// The visitor's games on all their devices, by way of their own Bridge, which keeps the list in their account there
// (docs/site-lists.md of lantern-bridge). Each time by a press here, then one on the Bridge's page: nothing goes by itself,
// and nothing to Atlas. The Bridge gives what it keeps, this page joins the two lists (devicejoin.js) and hands it back.
// Kept with the Bridge's address (`atlas-bridges`, `mine`): { token, day, games, lists }, the version and what was agreed then.
import { addressForm, bridges, keepBridges, localDay } from "./bridge.js";
import { openPage } from "./bridgelist.js";
import { addressIn } from "./bring.js";
import { toast } from "./chrome.js";
import { el, num, t, ymd } from "./core.js";
import { changesSince, documentOf, joinDevices, readDocument, shortList } from "./devicejoin.js";
import { libraryBox } from "./keeper.js";
import { LIB_MOST, askToKeep, copyNow, dayNow, keepCopy, keepLibrary, keepListNames, library, libraryClosed, listsKept } from "./library.js";

const devicesLink = (url, origin, state) => `${url}/account/site-list/open?origin=${encodeURIComponent(origin)}&state=${state}`;
const isToken = (v) => typeof v === "string" && v.length > 0 && v.length <= 200;

// What a message of the page brings, or null for one to drop: only the page that was opened, from its server, for this time.
export function devicesMessage(event, { url, page, state }) {
  const m = event.data;
  if (event.origin !== url || !page || event.source !== page || !m || typeof m !== "object") return null;
  if (m.schema !== 1 || m.lantern !== "site-list" || m.state !== state) return null;
  if (m.step === "done") return isToken(m.token) ? { step: "done", token: m.token } : null;
  if (m.step !== "kept" || !(m.token === null || isToken(m.token)) || (m.list !== null && (typeof m.list !== "object" || Array.isArray(m.list)))) return null;
  return { step: "kept", token: m.token, past: (Array.isArray(m.past) ? m.past : []).filter(isToken), list: m.list };
}

// What was agreed with this Bridge, or null: without the games, only the day is known.
function agreed(b) {
  const m = b && b.mine;
  if (!m || !isToken(m.token) || !/^\d{4}-\d\d-\d\d$/.test(m.day)) return null;
  const whole = m.games && typeof m.games === "object" && Object.values(m.games).every((v) => typeof v === "string") && Array.isArray(m.lists);
  return { token: m.token, day: +m.day.replaceAll("-", ""), base: whole ? { games: m.games, lists: m.lists } : null };
}
const bridgeAt = (url) => bridges().find((b) => b.url === url);
const keepMine = (url, mine) => keepBridges(bridges().map((b) => {
  if (b.url !== url) return b;
  const { mine: old, ...rest } = b;
  return mine ? { ...rest, mine } : rest;
}));
const mineNow = () => ({ games: library(), lists: listsKept() });

// Opens the Bridge's page (false when the browser did not let it). `said(key)`: it ended without the lists being joined.
function shareWith(url, said, done) {
  let sent = null, end = "x_dev_left";
  return openPage((state) => devicesLink(url, location.origin, state), (event, now) => {
    const m = devicesMessage(event, { url, ...now });
    if (!m) return false;
    const tell = (step, more) => now.page.postMessage({ schema: 1, lantern: "site-list", state: now.state, step, ...more }, url);
    if (m.step === "done") {
      if (!sent) return false;
      done(sent, m.token);
      return true;
    }
    // Again when another device wrote it in between: joined anew, from what is here now.
    const theirs = readDocument(m.list), before = agreed(bridgeAt(url));
    if (typeof theirs === "string" || libraryClosed()) {
      end = "x_dev_newer";
      tell("stop");
      said(t(end));
      return true;
    }
    const base = before && m.token && (m.token === before.token || m.past.includes(before.token)) ? before.base : null;
    const joined = joinDevices(base, mineNow(), theirs);
    sent = { mine: shortList(library(), listsKept()), joined };
    tell("keep", { token: m.token, list: documentOf(joined, addressIn, m.list) });
    return false;
  }, () => said(t(end)));
}

// The Bridge has kept it: this device takes it too, with what was changed here while the page was open.
function takeJoined(url, { mine, joined }, token) {
  const before = library(), names = listsKept(), copy = copyNow(), old = (bridgeAt(url) || {}).mine;
  const next = before.length ? joinDevices(mine, mineNow(), joined) : joined, { added, changed, removed } = changesSince(next.games, shortList(before, names).games);
  keepListNames(next.lists);
  const kept = keepLibrary(next.games, added + changed + removed);
  // What was agreed is remembered only if the games are: a list this browser forgot would read as games taken off.
  const base = kept && joined.games.length <= LIB_MOST ? shortList(joined.games, joined.lists) : {};
  const now = { token, day: localDay() };
  if (!keepMine(url, { ...now, ...base })) keepMine(url, now);
  // They are in another place now: a copy is not spoken of for a fortnight.
  keepCopy({ ...copyNow(), later: Math.max(copyNow().later || 0, dayNow() + 14) });
  askToKeep();
  const moved = added || changed || removed;
  toast(!kept ? t("x_lib_full") : moved ? t("x_dev_done", { a: num(added), c: num(changed), r: num(removed) }) : t("x_dev_same_now"),
    moved ? () => { keepListNames(names); keepLibrary(before, 0); keepCopy(copy); keepMine(url, old); } : null);
}

// The dialog. `button`: the one pressed.
export function openDevices(button) {
  const body = el("div", { class: "lib-body lib-devices" }), box = libraryBox(button, t("x_dev_title"), body);
  const first = () => (body.querySelector("input") || body.querySelector(".go")).focus();
  const what = () => el("p", { text: t("x_dev_what") });
  const draw = (editing) => {
    const list = bridges(), again = () => { draw(); first(); };
    if (editing || !list.length) {
      body.replaceChildren(...[editing ? null : what(), editing ? null : el("p", { class: "dim", text: t("x_bridge_what") }), el("div", { class: "bridge" }, addressForm(editing || null, again))].filter(Boolean));
      if (editing) first();
      return;
    }
    body.replaceChildren(what(), ...list.map((b) => {
      const host = new URL(b.url).host, was = agreed(b), said = el("p", { class: "dim said", role: "status" });
      const n = was && was.base ? Object.values(changesSince(library(), was.base.games)).reduce((x, y) => x + y, 0) : 0;
      const go = el("button", { type: "button", class: "go", text: t(was ? "x_bridge_refresh" : "x_dev_go") }), change = el("button", { type: "button", text: t("x_bridge_change"), "aria-label": `${t("x_bridge_change")}: ${host}` });
      if (list.length > 1) go.setAttribute("aria-label", `${go.textContent}: ${host}`);
      go.addEventListener("click", () => {
        if (libraryClosed()) { said.textContent = t("x_dev_newer"); return; }
        const open = shareWith(b.url, (text) => { said.textContent = text; }, (sent, token) => { if (box.open) box.close(); takeJoined(b.url, sent, token); });
        said.textContent = t(open ? "x_bridge_wait" : "x_bridge_blocked");
      });
      change.addEventListener("click", () => draw(b));
      return el("section", { class: "lib-copy" }, el("h3", { text: host }),
        el("p", { text: !was ? t("x_dev_none") : t(n ? "x_dev_since" : "x_dev_day", { date: ymd(was.day), n: num(n) }) }),
        el("div", { class: "lib-acts" }, go, change), said);
    }), el("p", { class: "dim", text: t("x_dev_how") }));
  };
  draw();
  first();
}
