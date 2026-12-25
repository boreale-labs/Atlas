// One sheet a game: the game as a whole, and what one platform says of it.
import { leaveBrowse } from "./browse.js";
import { syncPlatform } from "./controls.js";
import { PLATFORMS, get, results, shard, t } from "./core.js";
import { gameHref } from "./platforms.js";
import { from, pressed, setFrom, setStatus } from "./router.js";
import { backTo, noSheet, renderSheet } from "./sheet.js";

// The sheet of a game on several platforms, by its Wikidata item.
export async function unified(qid, query) {
  leaveBrowse();
  results.hidden = true;
  pressed("x-views", "view", "");
  setStatus(t("x_loading"));
  const meta = await get("x/u/meta.json");
  const part = await get(`x/u/${shard(qid, meta.shards)}.json`);
  const u = part[qid];
  // A game on one platform is keyed by its id there (x/q/, tools/game_pages.py).
  const alone = u || !/^Q\d+$/.test(qid) ? "" : (await get(`x/q/${shard(qid, (await get("x/q/meta.json")).shards)}.json`))[qid];
  if (alone) {
    const [platform, ...id] = alone.split("/");
    history.replaceState(history.state, "", gameHref(platform, id.join("/")));
    if (!from) { setFrom(platform); pressed("x-platforms", "platform", platform); syncPlatform(platform); }
    return game(platform, id.join("/"));
  }
  if (!u) {
    noSheet(qid, backTo(from || PLATFORMS[0]));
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
  renderSheet(only ? { ...u, platforms: [only] } : u, backTo(from), u.platforms.length > 1 ? { qid, name: u.name, all: u.platforms, on: only ? only.p : "" } : null);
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
    noSheet(id, backTo(platform));
    return;
  }
  renderSheet(platformSheet(platform, id, g), backTo(platform));
}

// A game's sheet by its Wikidata item, whole, null for none.
export async function wholeSheet(qid) {
  const u = (await get(`x/u/${shard(qid, (await get("x/u/meta.json")).shards)}.json`))[qid];
  if (u) return u;
  const at = (await get(`x/q/${shard(qid, (await get("x/q/meta.json")).shards)}.json`))[qid];
  return at ? readSheet(at.slice(0, at.indexOf("/")), at.slice(at.indexOf("/") + 1)) : null;
}

// What one platform says of a game, as platformSheet() gives it, null for no such game. The sheet of a game with one for
// all its platforms is there only: the platform's file points to it.
export async function readSheet(platform, id, lists) {
  const { shards } = lists || await get(`x/${platform}/lists.json`);
  const g = (await get(`x/${platform}/g/${shard(id, shards)}.json`))[id];
  if (!g || !g.unified) return g ? platformSheet(platform, id, g) : null;
  const u = (await get(`x/u/${shard(g.qid, (await get("x/u/meta.json")).shards)}.json`))[g.qid];
  return u ? { ...u, qid: g.qid, platforms: u.platforms.filter((e) => e.p === platform) } : null;
}

// The sheet of one platform's game, as renderSheet and the comparison take it.
export function platformSheet(platform, id, g) {
  const entry = { p: platform, id };
  for (const k of ["release", "upcoming", "popular", "reviews", "rating", "critics", "igdb_rating", "igdb_cover", "igdb_art", "views", "rise", "reach", "steam", "gamepass", "eaplay", "devices", "tech", "edition_of", "slug", "regions"]) if (g[k]) entry[k] = g[k];
  return { name: g.name, id, qid: g.qid, page: g.page, unified: g.unified ? g.qid : "", homebrew: g.homebrew, wd: g.wd, platforms: [entry], traits: g.traits,
    similar: (g.similar || []).map(([o, name, s, pic, shared]) => [platform, o, name, s, pic, shared]),
    studio: (g.studio || []).map((r) => [platform, ...r]), first_release: g.first_release,
    shelf: g.shelf, series: g.series, also: g.also, playtime: g.playtime,
    family: g.family ? [g.family[0], g.family[1].map((r) => [platform, ...r])] : null, links: g.links };
}
