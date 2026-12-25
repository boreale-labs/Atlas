// Finding games by name (close names, one platform, all of them), and the arrows that go through a list.
import { leaveBrowse } from "./browse.js";
import { sayBand } from "./band.js";
import { PLATFORMS, countGames, el, fold, get, num, results, search, sheet, t } from "./core.js";
import { shortName } from "./platforms.js";
import { action, from, go, nothing, setStatus } from "./router.js";
import { bars, figureOf, row } from "./tiles.js";

// Close names: every word asked is within a letter or two of a word of the name (or of the start of one), so
// a slip in the spelling still finds the game. `within` stops as soon as the distance is past `max`.
export function within(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let low = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (cur[j] < low) low = cur[j];
    }
    if (low > max) return false;
    prev = cur;
  }
  return prev[b.length] <= max;
}
export function near(q, name) {
  const words = fold(name).split(/[^a-z0-9]+/).filter(Boolean);
  return q.split(/\s+/).filter(Boolean).every((w) => {
    const max = w.length > 6 ? 2 : w.length > 3 ? 1 : 0;
    return max > 0 && words.some((x) => within(w, x, max) || (x.length > w.length && within(w, x.slice(0, w.length), max)));
  });
}

// Whether each word of `q` starts a word of a name, whatever stands between them: "moss gold" is "Moss: Gold Edition".
export function worded(q, name) {
  const cut = (text) => text.split(/[^\p{L}\p{N}]+/u).filter(Boolean), words = cut(q), its = words.length > 1 ? cut(fold(name)) : [];
  return words.length > 1 && words.every((w) => its.some((x) => x.startsWith(w)));
}

// The names a platform keeps apart (x/<platform>/more.json, Steam's least known games): asked for only when the others gave
// few games, being as many as they are. [] on a platform that has none.
const FEW_FOUND = 12;
export async function moreNames(platform) {
  try { return (await get(`x/${platform}/lists.json`)).more ? await get(`x/${platform}/more.json`) : []; } catch (e) { return []; }
}

// What a list says of the games found (`ids`) by a platform's names, [id, name, renown, own]: `own` is an edition's part of
// its name, or how many games a bundle has. (id, name found, its own) => the game's name and the line under it: the edition
// it was found by, else how many it has.
export function besideOf(names, ids) {
  const of = new Map();
  for (const [id, name, , own] of names) {
    if (!ids.has(id)) continue;
    const g = of.get(id) || of.set(id, { name: "", editions: new Set() }).get(id);
    if (typeof own === "string") g.editions.add(own); else if (!g.name) g.name = name;
  }
  return (id, name, own) => {
    const g = of.get(id), n = g ? g.editions.size : 0;
    if (typeof own === "string") return g && g.name ? { name: g.name, note: own } : { name, note: "" };
    return { name, note: own > 0 ? t("x_ed_bundle", { n: num(own) }) : n ? (n === 1 ? t("x_ed_one") : t("x_ed_n", { n: num(n) })) : "" };
  };
}

export async function find(platform, words) {
  leaveBrowse();
  sheet.hidden = true;
  results.hidden = false;
  const q = fold(words.trim());
  if (!q) return go(`#${platform}/home`);
  if (/^[0-9a-f]{16}$/i.test(q) || (platform === "steam" && /^\d+$/.test(q))) {
    return go(`#${platform}/game/${platform === "switch" ? q.toUpperCase() : q}`);
  }
  setStatus(t("x_loading"));
  let names = await get(`x/${platform}/names.json`);
  // A game once, under the first name that matches (an edition's name opens its game: the rows share its id).
  const found = [], once = new Set();
  const scan = (some, has = (name) => fold(name).includes(q)) => {
    for (const r of some) {
      if (has(r[1]) && !once.has(r[0])) { once.add(r[0]); found.push(r); }
      if (found.length >= 200) break;
    }
  };
  scan(names);
  if (found.length < FEW_FOUND) {
    const more = await moreNames(platform);
    scan(more);
    names = names.concat(more);
  }
  // Nothing has the words as typed: the names that have them all apart, else those that are a slip away from them.
  if (!found.length) scan(names, (name) => worded(q, name));
  let close = false;
  if (!found.length && q.length > 3) {
    for (const r of names) {
      if (near(q, r[1]) && !once.has(r[0])) { once.add(r[0]); found.push(r); }
      if (found.length >= 60) break;
    }
    close = found.length > 0;
  }
  const said = besideOf(names, once);
  results.replaceChildren(...found.map(([id, name, s, own]) => row(platform, id, said(id, name, own).name, { about: said(id, name, own).note, figure: figureOf("popular", s) })));
  bars(results);
  sayBand(found.length ? countGames(found.length) : t("x_nothing"));
  setStatus(close ? t("x_near", { n: num(found.length) }) : "");
  if (!found.length) nothing([action(t("x_empty_all"), `#all/search/${encodeURIComponent(words.trim())}`), action(t("x_empty_browse"), `#${platform}/browse`)]);
}

// The search over every platform at once: all the names lists, asked only when the visitor asks for it.
export async function findAll(words) {
  leaveBrowse();
  sheet.hidden = true;
  results.hidden = false;
  const q = fold(words.trim());
  if (!q) return go("#all/home");
  setStatus(t("x_loading"));
  const lists = await Promise.all(PLATFORMS.map((p) => get(`x/${p}/names.json`).then((names) => [p, names], () => [p, []])));
  const found = [];
  const scan = ([p, names]) => { for (const r of names) if (fold(r[1]).includes(q)) found.push([p, ...r]); };
  lists.forEach(scan);
  if (found.length < FEW_FOUND) (await Promise.all(PLATFORMS.map(async (p) => [p, await moreNames(p)]))).forEach(scan);
  if (!found.length) for (const [p, names] of lists) for (const r of names) if (worded(q, r[1])) found.push([p, ...r]);
  found.sort((a, b) => (b[3] - a[3]) || a[2].localeCompare(b[2]));
  const once = new Set(), shown = found.filter(([p, id]) => !once.has(`${p}/${id}`) && once.add(`${p}/${id}`)).slice(0, 200);
  const said = new Map(lists.map(([p, names]) => [p, besideOf(names, new Set(shown.filter((r) => r[0] === p).map((r) => r[1])))]));
  results.replaceChildren(...shown.map(([p, id, name, s, own]) => {
    const { name: game, note } = said.get(p)(id, name, own);
    return row(p, id, game, { about: [shortName(p), note].filter(Boolean).join(" · "), figure: figureOf("popular", s) });
  }));
  bars(results);
  sayBand(found.length ? countGames(shown.length < 200 ? shown.length : found.length) : t("x_nothing"));
  setStatus("");
  if (!found.length) nothing([action(t("x_empty_browse"), `#${from || PLATFORMS[0]}/browse`)]);
}

export function section(title, ...content) {
  return el("section", {}, el("h3", { text: title }), ...content);
}
// "/" goes to the search field, as on most sites with one (filterbar.js has its other keys).
document.addEventListener("keydown", (e) => {
  if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || e.target.closest("input, select, textarea, [contenteditable], dialog")) return;
  e.preventDefault();
  search.focus();
});
// The names that begin like what is typed (then those that contain it), a game once: SHOWN of them, [[id, name]].
const SHOWN = 6;
export function firstNames(names, q) {
  const starts = [], inside = [], once = new Set();
  for (const [id, name] of names) {
    if (once.has(id)) continue;
    const at = fold(name).indexOf(q);
    if (at < 0) continue;
    once.add(id);
    (at === 0 ? starts : inside).push([id, name]);
    if (starts.length >= SHOWN) break;
  }
  return starts.concat(inside).slice(0, SHOWN);
}
// In a list, the arrows move from one game to the next, by line and along it.
results.addEventListener("keydown", (e) => {
  const a = e.target.closest && e.target.closest("a");
  if (!a || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || !e.key.startsWith("Arrow")) return;
  const links = [...results.querySelectorAll(":scope > li > a")], i = links.indexOf(a);
  let to = null;
  if (e.key === "ArrowRight") to = links[i + 1];
  else if (e.key === "ArrowLeft") to = links[i - 1];
  else {
    // The nearest of the lines above or below: a list has several columns on a wide screen.
    const dir = e.key === "ArrowDown" ? 1 : -1, r = a.getBoundingClientRect();
    let best = Infinity;
    for (const l of links) {
      const q = l.getBoundingClientRect();
      if ((q.top - r.top) * dir <= 4) continue;
      const d = Math.abs(q.top - r.top) * 1000 + Math.abs(q.left - r.left);
      if (d < best) { best = d; to = l; }
    }
    if (!to && dir < 0) to = search;
  }
  if (!to) return;
  e.preventDefault();
  to.focus({ preventScroll: true });
  to.scrollIntoView({ block: "nearest", behavior: "auto" });
});
