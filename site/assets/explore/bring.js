// The visitor's games brought in and taken out: a file or a pasted list read here (readlist.js), what was found shown
// before anything is added, and the library saved as a file. Nothing is sent: a store's page is opened by the visitor.
import { toast } from "./chrome.js";
import { $, el, get, icon, num, t, ymd } from "./core.js";
import { favHref } from "./favs.js";
import { libraryBox, stateIcon, stateName } from "./keeper.js";
import { STATES, askToKeep, copyNow, dayNow, joinLibrary, keepCopy, keepLibrary, keepListNames, library, libraryFile, libraryTable, listsKept } from "./library.js";
import { storeName } from "./platforms.js";
import { matchGames, readList } from "./readlist.js";
import { DAY_MS, pageCount, readNames, readStars, sky } from "./skydata.js";

const MOST_SHOWN = 200;
// Where an account's own list is, for whoever is signed in there: a page of the store's, in JSON.
const PAGES = [["Steam", "https://store.steampowered.com/dynamicstore/userdata/"], ["GOG", "https://www.gog.com/user/data/games"]];

function save(name, type, text) {
  const url = URL.createObjectURL(new Blob([text], { type })), a = el("a", { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export const addressIn = (k) => location.origin + location.pathname + favHref(k);
const dayFile = () => new Date().toISOString().slice(0, 10);
export function saveCopy() {
  save(`atlas-library-${dayFile()}.json`, "application/json", JSON.stringify(libraryFile(addressIn), null, 1));
  keepCopy({ n: 0, day: dayNow() });
}

// The games of a list, found in the sky's, all its names read (some 1.4 MB, kept by the browser).
async function findGames(items) {
  await readStars();
  await Promise.all(Array.from({ length: pageCount() }, (_, p) => readNames(p)));
  const others = async (p) => {
    const { more } = await get(`x/${p}/lists.json`);
    return [].concat(...await Promise.all([get(`x/${p}/names.json`), ...(more ? [get(`x/${p}/more.json`)] : [])]));
  };
  return matchGames(items, { get, refs: sky.refs, names: sky.names, others });
}

const pill = (text, cls, press) => { const b = el("button", { type: "button", class: cls || null, text }); b.addEventListener("click", press); return b; };

// What was found: how many, what they are marked as, the ones to check, the ones Atlas has not.
function drawFound(body, list, got, box, back) {
  const ask = list.kind !== "atlas" && [...got.found, ...got.guessed].some((g) => !g.item.state);
  let as = list.state;
  const off = new Set(), count = () => new Set([...got.found, ...got.guessed.filter((g) => !off.has(g))].map((g) => g.k)).size;
  const say = el("p", { class: "lib-count", role: "status", tabindex: "-1" }), add = pill("", "go", () => {
    const before = library(), names = listsKept(), copy = copyNow(), stars = new Map(sky.refs.map((ref, i) => [ref, i])), rank = (g) => stars.get(g.k.replace(/^u\//, "")) ?? Infinity;
    // The best known go in last: the place shows the last put there first.
    const rows = [...got.found, ...got.guessed.filter((g) => !off.has(g))].sort((a, b) => (rank(a) < rank(b) ? 1 : rank(a) > rank(b) ? -1 : 0)).map(({ item, k, name }) => {
      const s = item.state || (list.kind === "atlas" ? "" : as), store = item.link && (/^ps/.test(item.link.store) ? "" : item.link.store);
      const on = item.on.length ? item.on : store && store !== "wikidata" ? [store] : [];
      return { k, name, ...(s ? { s } : {}), ...(s && s !== "wanted" && on.length ? { on } : {}), ...(item.fav ? { fav: 1 } : {}), ...(item.list ? { l: item.list } : {}) };
    });
    const { games, added, changed } = joinLibrary(before, rows);
    const known = [...new Set([...names, ...(list.lists || []), ...rows.map((r) => r.l).filter(Boolean)])];
    if (known.length > names.length) keepListNames(known);
    // A file saved from here is itself the copy.
    const kept = keepLibrary(games, list.kind === "atlas" ? 0 : added + changed);
    // The list just brought is still where it came from: a copy is spoken of tomorrow at the soonest.
    if (list.kind !== "atlas") keepCopy({ ...copyNow(), later: Math.max(copyNow().later || 0, dayNow() + 1) });
    askToKeep();
    box.close();
    toast(!kept ? t("x_lib_full") : added ? t("x_fav_imported", { n: num(added) }) : t("x_lib_updated", { n: num(changed) }), () => { keepListNames(names); keepLibrary(before, 0); keepCopy(copy); });
  });
  const sync = () => { const n = count(); say.textContent = t("x_lib_found", { n: num(n) }); add.textContent = t("x_lib_add_n", { n: num(n) }); add.disabled = !n; };
  const marks = el("div", { class: "lib-chips" }, ...STATES.map((s) => {
    const b = el("button", { type: "button", "aria-pressed": String(s === as), "data-s": s }, stateIcon(s), el("span", { text: stateName(s) }));
    b.addEventListener("click", () => { as = s; for (const x of marks.children) x.setAttribute("aria-pressed", String(x.dataset.s === s)); });
    return b;
  }));
  // What the list itself says, a line a state.
  const said = STATES.map((s) => [s, new Set([...got.found, ...got.guessed].filter((g) => g.item.state === s).map((g) => g.k)).size]).filter(([, n]) => n);
  const unsure = got.guessed.slice(0, MOST_SHOWN).map((g) => {
    const tick = el("input", { type: "checkbox", checked: "" });
    tick.addEventListener("change", () => { if (tick.checked) off.delete(g); else off.add(g); sync(); });
    return el("li", {}, el("label", {}, tick, el("span", {}, g.name, g.name === g.item.name ? null : el("small", { text: g.item.name }))));
  });
  const lost = got.lost.map((i) => i.name || (i.link ? `${storeName(i.link.store)} ${i.link.id}` : ""));
  const fold = (key, n, note, inside) => (n ? el("details", { class: "lib-more" }, el("summary", { text: t(key, { n: num(n) }) }), el("p", { class: "dim", text: t(note) }), inside) : null);
  body.replaceChildren(...[say,
    said.length ? el("ul", { class: "lib-said" }, ...said.map(([s, n]) => el("li", {}, stateIcon(s), `${stateName(s)} · ${num(n)}`))) : null,
    ask ? el("h3", { text: t("x_lib_as") }) : null, ask ? marks : null,
    fold("x_lib_guessed", got.guessed.length, "x_lib_guessed_note", el("ul", {}, ...unsure)),
    fold("x_lib_lost", lost.length, "x_lib_lost_note", el("ul", {}, ...lost.slice(0, MOST_SHOWN).map((text) => el("li", { text })), lost.length > MOST_SHOWN ? el("li", { text: "…" }) : null)),
    el("div", { class: "lib-acts" }, add, pill(t("x_back"), "", back))].filter(Boolean));
  sync();
  say.focus();
}

// A file dropped anywhere in the visitor's place is read, the dialog open or not (elsewhere the browser does as it does).
let dropped = null;
const dropsHere = (e) => location.hash.startsWith("#all/favorites") && [...(e.dataTransfer?.types || [])].includes("Files");
document.addEventListener("dragover", (e) => { if (dropsHere(e)) e.preventDefault(); });
document.addEventListener("drop", (e) => {
  if (!dropsHere(e)) return;
  e.preventDefault();
  if (!document.querySelector(".lib-box[open]")) openBring($("ks-acts").querySelector("button"));
  if (dropped) dropped(e.dataTransfer.files[0]);
});

// The dialog: bring games in, take them all out. `button`: the one pressed.
export function openBring(button) {
  const body = el("div", { class: "lib-body" }), box = libraryBox(button, t("x_lib_bring"), body);
  const ask = (typed = "") => {
    const wrong = el("p", { class: "wrong", role: "alert" }), file = el("input", { type: "file", accept: ".json,.csv,.tsv,.txt,application/json,text/csv,text/plain", hidden: "" });
    const area = el("textarea", { id: "lib-text", rows: "3", spellcheck: "false", autocapitalize: "none", autocomplete: "off", placeholder: "store.steampowered.com/app/620\n1091500\nStardew Valley" });
    area.value = typed;
    const read = async (text, name) => {
      const list = readList(text, name);
      if (!list || list.kind === "newer") { wrong.textContent = t(list ? "x_lib_newer" : "x_lib_unread"); return; }
      wrong.textContent = "";
      const again = () => ask(name ? "" : text), wait = el("p", { class: "lib-wait", role: "status", text: t("x_lib_reading", { n: num(list.items.length) }) });
      body.replaceChildren(wait);
      dropped = null;
      try {
        const got = await findGames(list.items);
        if (box.open) drawFound(body, list, got, box, again);
      } catch (e) { again(); body.querySelector(".wrong").textContent = t("x_error"); }
    };
    const ofFile = async (f) => { if (f) read(await f.text(), f.name); };
    const pick = el("button", { type: "button", class: "lib-drop" }, icon("i-ui-plus"), el("span", {}, el("b", { text: t("x_lib_file") }), el("small", { text: t("x_lib_file_kinds") })));
    pick.addEventListener("click", () => file.click());
    file.addEventListener("change", () => ofFile(file.files[0]));
    for (const [type, over] of [["dragover", true], ["dragleave", false], ["drop", false]]) pick.addEventListener(type, () => pick.classList.toggle("over", over));
    dropped = ofFile;
    const go = pill(t("x_lib_read"), "go", () => read(area.value, "")), can = () => { go.disabled = !area.value.trim(); };
    area.addEventListener("input", can);
    can();
    const has = library().length, { day, n } = copyNow();
    const when = (d) => ymd(+new Date(d * DAY_MS).toISOString().slice(0, 10).replaceAll("-", ""));
    body.replaceChildren(...[pick, file, el("label", { for: "lib-text", text: t("x_lib_paste") }), area, wrong, el("div", { class: "lib-acts" }, go),
      el("details", { class: "lib-more" }, el("summary", { text: t("x_lib_where_list") }), el("ul", { class: "lib-how" },
        ...PAGES.map(([store, url]) => el("li", {}, el("b", { text: store }), el("span", { text: t("x_lib_store") }), el("a", { href: url, target: "_blank", rel: "noopener noreferrer", referrerpolicy: "no-referrer", text: `${t("x_lib_store_open", { store })}\u00a0↗` }))),
        el("li", {}, el("b", { text: "Pulka" }), el("span", { text: t("x_lib_pulka") })), el("li", {}, el("b", { text: "CSV" }), el("span", { text: t("x_lib_csv") })))),
      el("p", { class: "dim", text: t("x_lib_here") }),
      has ? el("section", { class: "lib-copy" }, el("h3", { text: t("x_lib_copy") }), el("p", { text: t(!day ? "x_lib_copy_none" : n ? "x_lib_copy_old" : "x_lib_copy_day", { date: day ? when(day) : "", n: num(n || 0) }) }),
        el("div", { class: "lib-acts" }, pill(t("x_lib_copy_save"), "", () => { saveCopy(); ask(area.value); }), pill(t("x_lib_table"), "", () => save(`atlas-library-${dayFile()}.csv`, "text/csv", libraryTable(addressIn))))) : null].filter(Boolean));
  };
  box.addEventListener("close", () => { dropped = null; });
  ask();
  body.querySelector(".lib-drop").focus();
}
