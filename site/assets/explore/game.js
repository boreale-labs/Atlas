// One sheet a game: the game as a whole, and what one platform says of it.
import { leaveBrowse } from "./browse.js";
import { syncPlatform } from "./controls.js";
import { PLATFORMS, el, get, results, shard, sheet, t } from "./core.js";
import { gameHref } from "./platforms.js";
import { from, pressed, setFrom, setStatus } from "./router.js";
import { backTo, renderSheet } from "./sheet.js";

// The sheet of a game on several platforms, by its Wikidata item.
export async function unified(qid, query) {
  leaveBrowse();
  results.hidden = true;
  pressed("x-views", "view", "");
  setStatus(t("x_loading"));
  const meta = await get("x/u/meta.json");
  const part = await get(`x/u/${shard(qid, meta.shards)}.json`);
  const u = part[qid];
  if (!u) {
    sheet.replaceChildren(el("a", { class: "back", href: backTo(from || PLATFORMS[0]) }, `← ${t("x_back")}`), el("p", { text: t("x_not_found") }));
    sheet.hidden = false;
    setStatus("");
    return;
  }
  if (!from) {
    // Arrived by the address alone: the first of its platforms that has a button is the one shown.
    setFrom((u.platforms.find((e) => document.querySelector(`#x-platforms button[data-platform="${e.p}"]`)) || u.platforms[0]).p);
    pressed("x-platforms", "platform", from);
    syncPlatform(from);
  }
  // The game as a whole, or what one of its platforms says of it (`?p=<platform>`): the same sheet, the same
  // address but for that, and a row of buttons on it to pass from one to the other.
  const only = query && u.platforms.length > 1 ? u.platforms.find((e) => e.p === query.get("p")) : null;
  renderSheet(only ? { ...u, platforms: [only] } : u, backTo(from), u.platforms.length > 1 ? { qid, all: u.platforms, on: only ? only.p : "" } : null);
}

// The sheet of a game on one platform; a game on several goes to the sheet of all of them (the address is replaced):
// a game has one sheet, and what is its platforms' own is on it.
export async function game(platform, id, query) {
  leaveBrowse();
  results.hidden = true;
  pressed("x-views", "view", "");
  setStatus(t("x_loading"));
  const lists = await get(`x/${platform}/lists.json`);
  const part = await get(`x/${platform}/g/${shard(id, lists.shards)}.json`);
  const g = part[id];
  if (g && g.unified) {
    history.replaceState(null, "", gameHref("u", g.qid));
    setFrom(platform);
    return unified(g.qid);
  }
  if (!g) {
    sheet.replaceChildren(el("a", { class: "back", href: backTo(platform) }, `← ${t("x_back")}`), el("p", { text: t("x_not_found") }));
    sheet.hidden = false;
    setStatus("");
    return;
  }
  renderSheet(platformSheet(platform, id, g), backTo(platform));
}

// The sheet of one platform's game, as renderSheet and the comparison take it.
export function platformSheet(platform, id, g) {
  const entry = { p: platform, id };
  for (const k of ["release", "upcoming", "popular", "reviews", "rating", "igdb_rating", "igdb_cover", "igdb_art", "views", "reach", "steam", "gamepass", "tech", "editions", "edition_of", "slug"]) if (g[k]) entry[k] = g[k];
  return { name: g.name, id, qid: g.qid, unified: g.unified ? g.qid : "", wd: g.wd, platforms: [entry], traits: g.traits,
    similar: (g.similar || []).map(([o, name, s, pic, shared]) => [platform, o, name, s, pic, shared]),
    family: g.family ? [g.family[0], g.family[1].map((r) => [platform, ...r])] : null, links: g.links };
}
