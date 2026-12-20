// The favourites view: the lists, the share link, the image, the comparison.
import { leaveBrowse } from "./browse.js";
import { toast } from "./chrome.js";
import { PLATFORMS, S, chip, el, get, labelOf, num, results, shard, sheet, t, ymd } from "./core.js";
import { atlasScore } from "./facts.js";
import { CMP_MAX, compared, countFavs, favHref, favs, keepCompared, keepFavs, keepLists, listNames, picOf } from "./favs.js";
import { platformSheet } from "./game.js";
import { roundBack } from "./sheet.js";
import { gameHref, miniRing } from "./platforms.js";
import { favImage } from "./play.js";
import { go, nameOf, pressed, route, setStatus } from "./router.js";
import { tile } from "./tiles.js";

// A shared list in the address (`?share=`): [key, name] pairs as JSON, in base64 the address allows (- and _ for + and /,
// no padding). Read back, what is not a game of a platform the data has is left out (60 at most); a code that is no list
// gives none.
export function encodeShare(list) {
  return btoa(unescape(encodeURIComponent(JSON.stringify(list.map((f) => [f.k, f.name || ""]))))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function decodeShare(code) {
  try {
    const json = decodeURIComponent(escape(atob(code.replace(/-/g, "+").replace(/_/g, "/"))));
    return JSON.parse(json).filter((g) => Array.isArray(g) && typeof g[0] === "string" && /^(u|[a-z0-9-]+)\/[^/\s]+$/.test(g[0]) && (g[0].startsWith("u/") || PLATFORMS.includes(g[0].split("/")[0])))
      .slice(0, 60).map(([k, name]) => ({ k, name: typeof name === "string" ? name.slice(0, 120) : "" }));
  } catch (e) { return []; /* not a list */ }
}
export async function favoritesView(query) {
  leaveBrowse();
  sheet.hidden = true;
  results.hidden = false;
  pressed("x-views", "view", "favorites");
  // A list opened from a shared address: its games, to look at and to add to one's own favourites.
  const shared = query && query.get("share");
  if (shared) {
    const games = decodeShare(shared);
    const add = el("button", { type: "button", class: "compare", text: t("x_fav_shared_add") });
    add.addEventListener("click", () => {
      const have = new Set(favs().map((f) => f.k));
      keepFavs(favs().concat(games.filter((g) => !have.has(g.k))));
      countFavs();
      go(`#${route().platform}/favorites`);
    });
    results.replaceChildren(el("li", { class: "fav-bar" }, el("span", { class: "dim", text: t("x_fav_shared") }), el("span", { class: "fav-actions" }, games.length ? add : "")),
      ...games.map((f) => { const at = f.k.indexOf("/"); return el("li", { class: "fav-item" }, el("a", { href: favHref(f.k) }, tile(f.k.slice(0, at), f.k.slice(at + 1), f.name, true, picOf(f)), nameOf(f.k.slice(at + 1), f.name))); }));
    setStatus(games.length ? t("x_count", { n: num(games.length) }) : t("x_not_found"));
    return;
  }
  const cur = (query && query.get("list")) || "";
  const names = listNames(), here = names.includes(cur) ? cur : "";
  const every = favs();
  const list = every.filter((f) => (f.l || "") === here);
  const again = () => favoritesView(query);
  // The lists side by side: the first, then each of its own, and a button for one more.
  const tab = (name, label) => el("a", { class: "chip", href: `#${route().platform}/favorites${name ? `?${new URLSearchParams([["list", name]])}` : ""}`,
    "aria-current": name === here ? "page" : null }, label, el("span", { class: "n", text: num(every.filter((f) => (f.l || "") === name).length) }));
  const add = el("input", { type: "text", maxlength: "24", placeholder: t("x_list_name"), "aria-label": t("x_list_name"), hidden: "" });
  const addBtn = el("button", { type: "button", class: "compare", text: t("x_list_new") });
  addBtn.addEventListener("click", () => {
    if (add.hidden) { add.hidden = false; add.focus(); return; }
    const name = add.value.trim().slice(0, 24);
    if (!name || names.length >= 12) return;
    keepLists(names.concat(names.includes(name) ? [] : [name]));
    go(`#${route().platform}/favorites?${new URLSearchParams([["list", name]])}`);
  });
  add.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); addBtn.click(); } });
  const tabs = el("li", { class: "fav-tabs" }, tab("", t("x_favorites")), ...names.map((n) => tab(n, n)), add, addBtn);
  // From a sheet's "Compare with…": that game is on the list, ticked, whether it is a favourite or not.
  // A list saved by "Export" (JSON with a `schema`): read here, the games it names joined to the list. A newer
  // `schema` than this page knows is left alone, and what it does not know of a game is skipped.
  const importIn = el("input", { type: "file", accept: "application/json,.json", hidden: "" });
  const importBtn = el("button", { type: "button", class: "compare", text: t("x_fav_import") });
  importBtn.addEventListener("click", () => importIn.click());
  // Dropping a list keeps its games: they go back to the first list.
  const delList = () => {
    if (!here) return "";
    const b = el("button", { type: "button", class: "compare", text: t("x_list_delete") });
    b.addEventListener("click", () => {
      keepFavs(favs().map((f) => { if ((f.l || "") !== here) return f; const { l, ...rest } = f; return rest; }));
      keepLists(listNames().filter((n) => n !== here));
      go(`#${route().platform}/favorites`);
    });
    return b;
  };
  importIn.addEventListener("change", async () => {
    const file = importIn.files && importIn.files[0];
    if (!file) return;
    try {
      const doc = JSON.parse(await file.text());
      if (!doc || !Number.isInteger(doc.schema) || doc.schema > 1 || !Array.isArray(doc.games)) throw new Error("schema");
      const have = new Set(favs().map((f) => f.k));
      const add = doc.games.filter((g) => g && typeof g.key === "string" && /^(u|[a-z0-9-]+)\/[^/\s]+$/.test(g.key) && !have.has(g.key) && (g.key.startsWith("u/") || PLATFORMS.includes(g.key.split("/")[0])))
        .map((g) => ({ k: g.key, name: typeof g.name === "string" ? g.name.slice(0, 120) : "", l: typeof g.list === "string" ? g.list.trim().slice(0, 24) : "" }));
      const known = new Set(listNames());
      for (const g of add) if (g.l && !known.has(g.l) && known.size < 12) known.add(g.l);
      keepLists([...known]);
      keepFavs(favs().concat(add.map((g) => { const { l, ...rest } = g; return g.l && known.has(g.l) ? g : rest; })));
      countFavs();
      await favoritesView();
      setStatus(t("x_fav_imported", { n: num(add.length) }));
    } catch (e) { setStatus(t("x_fav_import_bad")); }
  });
  if (!list.length) {
    results.replaceChildren(tabs, el("li", { class: "fav-bar" }, el("span", { class: "dim", text: t("x_fav_empty") }), el("span", { class: "fav-actions" }, delList(), importBtn, importIn)));
    setStatus("");
    return;
  }
  const picked = new Set(), boxes = [], inCompare = new Set(compared().map((c) => c.k));
  const exportBtn = el("button", { type: "button", class: "compare", text: t("x_fav_export") });
  exportBtn.addEventListener("click", () => {
    // A document read elsewhere carries its `schema` (an integer, as the data's formats do).
    const base = location.origin + location.pathname;
    const doc = { schema: 1, games: every.map((f) => ({ name: f.name || "", key: f.k, ...(f.l ? { list: f.l } : {}), url: base + favHref(f.k) })) };
    const url = URL.createObjectURL(new Blob([JSON.stringify(doc, null, 2)], { type: "application/json" }));
    const a = el("a", { href: url, download: "atlas-favorites.json" });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  const shareBtn = el("button", { type: "button", class: "compare", text: t("x_fav_share") });
  shareBtn.addEventListener("click", async () => {
    // The list in the address (names and keys, 60 at most), read by whoever opens it: nothing is sent anywhere.
    const code = encodeShare(list);
    const link = `${location.origin}${location.pathname}#${route().platform}/favorites?share=${code}`;
    try {
      if (navigator.share) await navigator.share({ title: t("x_favorites"), url: link });
      else { await navigator.clipboard.writeText(link); shareBtn.textContent = t("x_link_copied"); setTimeout(() => { shareBtn.textContent = t("x_fav_share"); }, 1800); }
    } catch (e) { /* cancelled */ }
  });
  const imageBtn = el("button", { type: "button", class: "compare", text: t("x_fav_image") });
  imageBtn.addEventListener("click", () => favImage(list, imageBtn));
  const compare = el("button", { type: "button", class: "compare", disabled: "", text: t("x_compare_pick") });
  const sync = () => {
    compare.disabled = picked.size < 2;
    compare.textContent = picked.size >= 2 ? t("x_compare_n", { n: num(picked.size) }) : t("x_compare_pick");
    for (const b of boxes) b.disabled = picked.size >= CMP_MAX && !b.checked;
  };
  compare.addEventListener("click", () => go(`#${route().platform}/compare?${new URLSearchParams([...picked].map((k) => ["g", k]))}`));
  const items = list.slice().reverse().map((f) => {
    const at = f.k.indexOf("/"), kind = f.k.slice(0, at), ref = f.k.slice(at + 1);
    const box = el("input", { type: "checkbox", "aria-label": `${t("x_compare")}: ${f.name || ref}` });
    box.addEventListener("change", () => {
      if (box.checked) picked.add(f.k); else picked.delete(f.k);
      keepCompared([...compared().filter((c) => c.k !== f.k), ...(box.checked ? [{ k: f.k, name: f.name || "" }] : [])].slice(-CMP_MAX));
      sync();
    });
    boxes.push(box);
    if (inCompare.has(f.k) && picked.size < CMP_MAX) { box.checked = true; picked.add(f.k); }
    const drop = el("button", { type: "button", class: "unfav", title: t("x_fav_remove"), "aria-label": `${t("x_fav_remove")}: ${f.name || ref}`, text: "×" });
    drop.addEventListener("click", () => {
      const before = favs();
      keepFavs(before.filter((x) => x.k !== f.k)); countFavs(); again();
      toast(t("x_fav_removed", { name: f.name || ref }), () => { keepFavs(before); countFavs(); again(); });
    });
    // Move it to another list.
    const move = names.length ? el("select", { class: "move", title: t("x_list_move"), "aria-label": `${t("x_list_move")}: ${f.name || ref}` },
      ...["", ...names].map((n) => el("option", n === (f.l || "") ? { value: n, selected: "" } : { value: n }, n || t("x_favorites")))) : "";
    if (names.length) move.addEventListener("change", () => {
      keepFavs(favs().map((x) => { if (x.k !== f.k) return x; const { l, ...rest } = x; return move.value ? { ...rest, l: move.value } : rest; }));
      again();
    });
    return el("li", { class: "fav-item" }, box, el("a", { href: favHref(f.k) }, tile(kind, ref, f.name, true, picOf(f)), nameOf(ref, f.name)), move, drop);
  });
  sync();
  results.replaceChildren(tabs, el("li", { class: "fav-bar" }, el("span", { class: "dim", text: t("x_fav_note") }), el("span", { class: "fav-actions" }, delList(), importBtn, importIn, exportBtn, shareBtn, imageBtn, compare)), ...items);
  setStatus(`${t("x_favorites")} · ${num(list.length)}`);
}

// A game's sheet from a favourite's key.
async function sheetOfKey(k) {
  const at = k.indexOf("/"), kind = k.slice(0, at), ref = k.slice(at + 1);
  if (kind === "u") {
    const meta = await get("x/u/meta.json");
    const u = (await get(`x/u/${shard(ref, meta.shards)}.json`))[ref];
    return u ? Object.assign({ qid: ref }, u) : null;
  }
  if (!PLATFORMS.includes(kind)) return null;
  const lists = await get(`x/${kind}/lists.json`);
  const g = (await get(`x/${kind}/g/${shard(ref, lists.shards)}.json`))[ref];
  return g ? platformSheet(kind, ref, g) : null;
}

// Two or three games side by side: a table, a game a column, the figures as small rings, the highest marked.
export async function compareView(query) {
  leaveBrowse();
  results.hidden = true;
  pressed("x-views", "view", "favorites");
  setStatus(t("x_loading"));
  const got = (await Promise.all(query.getAll("g").slice(0, 3).map((k) => sheetOfKey(k).catch(() => null)))).filter(Boolean);
  const back = roundBack(`#${route().platform}/favorites`, t("x_favorites"));
  sheet.hidden = false;
  sheet.classList.remove("with-backdrop");
  if (got.length < 2) {
    sheet.replaceChildren(back, el("p", { text: t("x_not_found") }));
    setStatus("");
    return;
  }
  const facts = got.map((m) => {
    const es = m.platforms, top = es.filter((e) => e.popular).sort((x, y) => y.popular[0] - x.popular[0])[0];
    const voters = es.filter((e) => e.igdb_rating && e.igdb_rating[1] >= 20).sort((x, y) => y.igdb_rating[1] - x.igdb_rating[1])[0];
    const out = es.map((e) => e.release).filter(Boolean);
    const a = atlasScore(es);
    return { atlas: a ? a.score : 0, score: top ? top.popular[0] : 0, critics: Math.max(0, ...es.map((e) => (e.popular ? e.popular[2] : 0))), players: voters ? voters.igdb_rating[0] : 0,
      release: out.length ? Math.min(...out) : 0 };
  });
  const figure = (key, label) => {
    const values = facts.map((f) => f[key]), best = Math.max(...values);
    return [label, values.map((v) => (v ? el("span", { class: "cv" }, miniRing(v, label),
      best > 0 && v === best && values.some((x) => x !== best) ? el("span", { class: "lead", title: t("x_highest"), "aria-label": t("x_highest"), text: "★" }) : null) : el("span", { class: "dim", text: "–" }))),
      values.map((v) => best > 0 && v === best && values.some((x) => x !== best))];
  };
  // The latest release wins its row too (when the dates differ).
  const newest = facts.map((f) => f.release), latest = Math.max(...newest);
  const names = (m) => m.platforms.map((e) => S._names[e.p] || e.p).join(", ");
  const rows = [figure("atlas", t("x_atlas_score")), figure("score", t("x_score")), figure("critics", t("x_critics")), figure("players", t("x_players_rating")),
    [t("x_release"), facts.map((f) => (f.release ? el("span", { text: ymd(f.release) }) : el("span", { class: "dim", text: "–" }))),
      newest.map((v) => v > 0 && v === latest && newest.some((x) => x !== latest))],
    [t("x_by_platform"), got.map((m) => el("span", { text: names(m) }))],
    [t("x_genres"), got.map((m) => el("span", { class: "chips" }, ...((m.traits && m.traits.genres) || []).slice(0, 4).map((n) => chip("genres", n))))],
    [t("x_series"), got.map((m) => ((m.traits && m.traits.series) ? el("span", { text: labelOf("series", m.traits.series[0]) }) : el("span", { class: "dim", text: "–" })))]];
  const heads = got.map((m) => {
    const e = m.platforms[0], cover = (m.platforms.find((x) => x.igdb_cover) || {}).igdb_cover;
    return el("th", { scope: "col" }, el("a", { href: m.platforms.length > 1 ? gameHref("u", m.qid) : gameHref(e.p, e.id) },
      tile(e.p, e.id, m.name, false, cover ? `i${cover}` : ""), el("span", { class: "name", text: m.name || e.id })));
  });
  const table = el("table", { class: "compare" }, el("thead", {}, el("tr", {}, el("th", { scope: "col", class: "corner", text: t("x_compare") }), ...heads)),
    el("tbody", {}, ...rows.map(([label, cells, wins]) => el("tr", {}, el("th", { scope: "row", text: label }), ...cells.map((c, i) => el("td", wins && wins[i] ? { class: "win" } : {}, c))))));
  sheet.replaceChildren(back, el("h2", { tabindex: "-1", text: t("x_compare_n", { n: num(got.length) }) }), el("div", { class: "compare-wrap" }, table));
  setStatus("");
  window.scrollTo({ top: sheet.getBoundingClientRect().top + window.scrollY - 16 });
}
