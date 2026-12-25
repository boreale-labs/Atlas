// A list of games brought by the visitor, read: a file saved from here, what Steam or GOG say an account owns, an export of
// Pulka or of another tool (JSON, CSV), or plain lines of links, numbers and names. readList() only reads the text;
// matchGames() finds the games in Atlas. Nothing leaves the page: the text is asked of no one.
import { goodKey } from "./library.js";
import { parseLink } from "./storelink.js";

const MOST_LINES = 50000;
// The words other tools say a state with, in the languages they are met in.
const STATE_WORDS = [["finished", /^(finished|completed?|beaten|played|done|mastered|100 ?%|termin[ée]e?s?|fini(e|s)?|completad[oa]|terminad[oa]|completato|finito|durchgespielt|abgeschlossen|uitgespeeld|conclu[ií]d[oa]|zerad[oa])$/i],
  ["playing", /^(playing|in progress|now playing|currently playing|en cours|jugando|in corso|spiele ich|am spielen|bezig|jogando|a jogar)$/i],
  ["wanted", /^(wanted|wish(ed|list(ed)?)?|want(s)? to (buy|play)|souhait[ée]e?s?|à acheter|desead[oa]s?|desiderat[oa]|gewünscht|wunschliste|gewenst|desejad[oa]s?)$/i],
  ["owned", /^(owned|backlog|unplayed|not played|to play|plan to play|library|poss[ée]d[ée]e?s?|pas commencé|à faire|en propiedad|posseduto|im besitz|in bezit|na biblioteca)$/i]];
export const stateOf = (text) => (STATE_WORDS.find(([, shape]) => shape.test(String(text || "").trim())) || [""])[0];
// A platform by the name a table gives it.
const PLATFORM_WORDS = [["steam", /\bsteam\b/i], ["gog", /\bgog\b/i], ["epic", /\bepic\b/i], ["ubisoft", /\b(ubisoft|uplay)\b/i], ["battlenet", /\b(battle\.?net|blizzard)\b/i],
  ["switch2", /\bswitch ?2\b/i], ["switch", /\b(nintendo )?switch\b/i], ["ps5", /\b(playstation ?|ps)5\b/i], ["ps4", /\b(playstation ?|ps)4\b/i], ["ps3", /\b(playstation ?|ps)3\b/i], ["ps2", /\b(playstation ?|ps)2\b/i],
  ["xboxseries", /\bxbox series\b/i], ["xboxone", /\bxbox one\b/i], ["xbox360", /\bxbox ?360\b/i], ["xbox", /\b(xbox|microsoft store|game pass)\b/i],
  ["3ds", /\b3ds\b/i], ["wiiu", /\bwii ?u\b/i], ["wii", /\bwii\b/i], ["psv", /\b(ps ?vita|vita)\b/i], ["psp", /\bpsp\b/i]];
export const platformOf = (text) => (PLATFORM_WORDS.find(([, shape]) => shape.test(String(text || ""))) || [""])[0];

const HEADS = {
  name: /^(name|title|game|game ?name|game ?title|nom|titre|jeu|titel|name des spiels|spiel|nombre|t[ií]tulo|juego|nome|titolo|gioco|naam|spel|jogo|название|игра|名前|タイトル|ゲーム|名称|名稱|游戏|遊戲|이름|제목|게임)$/i,
  state: /^(status|state|completion ?status|shelf|progress|statut|état|estado|stato|zustand)$/i, platform: /^(platforms?|sources?|store|launcher|library|console|system|plateformes?|plataformas?|piattaform[ae]|plattform(en)?)$/i,
  key: /^key$/i, fav: /^(favou?rite|favori|heart)$/i, list: /^list$/i,
};

// The rows of a text table: cells quoted or not, the sign between them being the most frequent of its first line.
export function readTable(text) {
  const head = text.slice(0, 5000).split(/\r?\n/).find((l) => l.trim()) || "", bare = head.replace(/"[^"]*"/g, "");
  const sep = [",", ";", "\t"].map((c) => [c, bare.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = [];
  let row = [], cell = "", quoted = false;
  for (let i = 0; i <= text.length; i++) {
    const c = text[i];
    if (quoted && c !== undefined) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += c; i++; } else quoted = false; continue; }
    if (c === '"' && !cell) { quoted = true; continue; }
    if (c !== sep && c !== "\n" && c !== undefined) { cell += c; continue; }
    row.push(cell.replace(/\r$/, "").trim());
    cell = "";
    if (c === sep) continue;
    if (row.some(Boolean)) rows.push(row);
    if (rows.length > MOST_LINES) break;
    row = [];
  }
  return rows;
}

// A store's number on its own says no store: GOG's have ten digits, Steam's seven at most today.
const numbered = (text) => ({ store: text.length > 8 ? "gog" : "steam", id: String(Number(text)) });
const plainName = (s) => s.replace(/^'(?=[=+\-@])/, "").slice(0, 200);

// { name, link, state, on, fav, list, key } of a row of cells whose columns are known by `heads`; null for an empty one.
function itemOf(cells, heads) {
  const at = (what) => (heads[what] === undefined ? "" : String(cells[heads[what]] ?? "").trim());
  const link = cells.map((c) => (typeof c === "string" ? parseLink(c) : null)).find(Boolean) || null, key = goodKey(at("key")) ? at("key") : "", name = plainName(at("name"));
  if (!link && !key && !name) return null;
  const on = key ? at("platform").split(/\s+/).filter((p) => /^[a-z0-9-]{1,20}$/.test(p)) : [...new Set(at("platform").split(/[,;|/]/).map(platformOf).filter(Boolean))];
  return { name, link, key, state: stateOf(at("state")), on, fav: /^(yes|true|1)$/i.test(at("fav")), list: at("list").slice(0, 24) };
}
function itemsOfRows(keys, rows) {
  const heads = {};
  keys.forEach((k, i) => { for (const [what, shape] of Object.entries(HEADS)) if (heads[what] === undefined && shape.test(String(k).trim())) heads[what] = i; });
  // No column says it is the names': the first whose cells are words, and no link.
  if (heads.name === undefined) {
    const some = rows.slice(0, 30), i = keys.findIndex((_, k) => some.filter((r) => /\p{L}{2}/u.test(String(r[k] ?? "")) && !parseLink(String(r[k]))).length > some.length / 2);
    if (i >= 0) heads.name = i;
  }
  return rows.map((r) => itemOf(r, heads)).filter(Boolean);
}

const numbers = (list, store, state) => (Array.isArray(list) ? list : []).map((x) => (x && typeof x === "object" ? x.appid ?? x.id : x)).filter((x) => /^\d{1,12}$/.test(String(x))).map((id) => ({ name: "", link: { store, id: String(id) }, state, on: state === "owned" ? [store] : [] }));

function ofJson(doc) {
  if (!doc || typeof doc !== "object") return null;
  // Ours. A file of before 2026-12-25 held favourites only and says neither `status` nor `favorite`.
  if (Array.isArray(doc.games) && Number.isInteger(doc.schema) && (doc.format === "atlas-library" || doc.games.some((g) => g && g.key))) {
    if (doc.schema > 1) return { kind: "newer", items: [] };
    return { kind: "atlas", lists: Array.isArray(doc.lists) ? doc.lists : [], items: doc.games.filter((g) => g && goodKey(g.key)).map((g) => ({ name: typeof g.name === "string" ? g.name.slice(0, 200) : "", key: g.key, link: null,
      state: ["wanted", "owned", "playing", "finished"].includes(g.status) ? g.status : "", fav: g.favorite === undefined ? !g.status : g.favorite === true,
      list: typeof g.list === "string" ? g.list.trim().slice(0, 24) : "", on: Array.isArray(g.platforms) ? g.platforms.filter((p) => typeof p === "string" && /^[a-z0-9-]{1,20}$/.test(p)).slice(0, 12) : [] })) };
  }
  // What Steam's own page says of the account signed in there, and GOG's.
  if (Array.isArray(doc.rgOwnedApps) || Array.isArray(doc.rgWishlist)) return { kind: "steam", items: [...numbers(doc.rgOwnedApps, "steam", "owned"), ...numbers(doc.rgWishlist, "steam", "wanted")] };
  if (Array.isArray(doc.owned)) return { kind: "gog", items: numbers(doc.owned, "gog", "owned") };
  if (doc.response && Array.isArray(doc.response.games)) return { kind: "steam", items: numbers(doc.response.games, "steam", "owned") };
  // Any table: the first list of objects there is (`rows` in Pulka's and PlayGuard's exports).
  const rows = Array.isArray(doc) ? doc : Object.values(doc).find((v) => Array.isArray(v) && v.length && v.every((r) => r && typeof r === "object" && !Array.isArray(r)));
  if (!rows || !rows.length) return null;
  if (rows.every((r) => typeof r === "string" || typeof r === "number")) return ofLines(rows.map(String));
  const keys = [...new Set(rows.slice(0, 50).flatMap((r) => Object.keys(r || {})))];
  return { kind: "table", items: itemsOfRows(keys, rows.map((r) => keys.map((k) => (Array.isArray(r[k]) ? r[k].join(",") : r[k] ?? "")))) };
}
function ofLines(lines) {
  return { kind: "lines", items: lines.map((l) => l.trim().replace(/^[-*•]\s+/, "")).filter(Boolean).slice(0, MOST_LINES).map((l) => {
    const link = /^\d{1,12}$/.test(l) ? numbered(l) : parseLink(l);
    return { name: link ? "" : plainName(l), link, state: "", on: [] };
  }) };
}

// { kind, items, state }: `state` is the one to offer for the games that say none ("wanted" for a file named so). Null when
// nothing in it reads as a list of games.
export function readList(text, file = "") {
  const s = String(text || "").replace(/^\uFEFF/, "").trim();
  if (!s) return null;
  let out = null;
  if (/^[[{]/.test(s)) { try { out = ofJson(JSON.parse(s)); } catch (e) { return null; } } else {
    const rows = readTable(s);
    // A table has columns: as many on nearly every line.
    if (rows.length > 1 && rows[0].length > 1 && rows.filter((r) => r.length === rows[0].length).length > rows.length * 0.8) {
      const headed = !rows[0].some((c) => parseLink(c) || /^\d+$/.test(c)) && rows[0].some((c) => Object.values(HEADS).some((shape) => shape.test(c)) || /id\b/i.test(c));
      out = { kind: "table", items: itemsOfRows(headed ? rows[0] : rows[0].map(() => ""), headed ? rows.slice(1) : rows) };
    } else out = ofLines(s.split(/\r?\n/));
  }
  if (!out || (!out.items.length && out.kind !== "newer")) return null;
  return { ...out, items: out.items.slice(0, MOST_LINES), state: /wish|souhait|desea|wunsch/i.test(file) ? "wanted" : "owned" };
}

// ---- The games in Atlas.
// A name to compare: letters and digits of any script, without the marks and the words a store adds.
export const nameKey = (s) => String(s || "").replace(/[™®©]/g, "").normalize("NFKD").replace(/\p{M}+/gu, "").toLowerCase().replace(/&/g, " and ").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

const WITH_IDS = new Set(["steam", "gog", "epic", "ps", "ps_product", "xbox", "switch", "switch2"]);      // x/ids/<store>.json

// Finds each item: { found: [{ item, k, name }], guessed: [the same, by the name alone], lost: [item] }.
// `atlas`: { get, refs, names, others }: the data reader; the sky's games, best known first, by their number (a Wikidata
// item, or "<platform>/<id>") with their names; others(platform), the platform's further games as [[id, name], …].
export async function matchGames(items, { get, refs, names, others }) {
  const stars = new Map(refs.map((ref, i) => [ref, i])), key = (ref) => (ref.includes("/") ? ref : `u/${ref}`), files = new Map(), more = new Map();
  const file = (store) => { if (!WITH_IDS.has(store)) return Promise.resolve({}); if (!files.has(store)) files.set(store, get(`x/ids/${store}.json`).then((d) => (d.schema === 1 ? d.games : {}), () => ({}))); return files.get(store); };
  const extra = (p) => { if (!more.has(p)) more.set(p, others(p).then((rows) => new Map(rows.map((r) => [r[0], r[1]])), () => new Map())); return more.get(p); };
  const at = (ref) => (stars.has(ref) ? { k: key(ref), name: names[stars.get(ref)] || "" } : null);
  // A game on one platform is kept by its id there, not by its item.
  let shards = null;
  const alone = async (q) => {
    shards = shards || get("x/q/meta.json").then((d) => d.shards);
    let h = 0;
    for (const c of q) h = (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0;
    const to = (await get(`x/q/${h % await shards}.json`))[q];
    return to ? at(to) || { k: to, name: "" } : null;
  };
  const item = async (ref) => at(ref) || (ref.includes("/") ? { k: ref, name: (await extra(ref.split("/")[0])).get(ref.slice(ref.indexOf("/") + 1)) || "" } : await alone(ref).catch(() => null));
  async function byLink({ store, id }) {
    if (store === "wikidata") return item(id);
    const games = await file(store), low = id.toLowerCase(), to = Object.hasOwn(games, low) ? games[low] : "";
    if (to) return item(to);
    if (!["steam", "switch", "xbox", "gog"].includes(store)) return null;
    const own = `${store}/${id}`;
    if (stars.has(own)) return at(own);
    const name = (await extra(store)).get(id);
    return name ? { k: own, name } : null;
  }
  let named = null;
  const byName = (name, on) => {
    if (!named) { named = new Map(); names.forEach((n, i) => { const w = nameKey(n), l = named.get(w); if (l) l.push(i); else if (w) named.set(w, [i]); }); }
    const same = named.get(nameKey(name)) || [];
    // Several games have it: the one of the platform said, else the best known.
    const i = same.length > 1 ? same.find((s) => on.some((p) => refs[s].startsWith(`${p}/`))) ?? same[0] : same[0];
    return i === undefined ? null : { k: key(refs[i]), name: names[i] };
  };
  const out = { found: [], guessed: [], lost: [] };
  for (const it of items) {
    let game = null;
    if (it.key) {
      const [p, ...id] = it.key.split("/"), games = p === "u" ? {} : await file(p), now = games[id.join("/").toLowerCase()];
      game = p === "u" ? { ...(at(id.join("/")) || { k: it.key }), name: it.name } : now ? await item(now) : { k: it.key, name: it.name };
    } else if (it.link) game = await byLink(it.link);
    if (game) { out.found.push({ item: it, k: game.k, name: game.name || it.name }); continue; }
    game = it.name ? byName(it.name, it.on || []) : null;
    if (game) out.guessed.push({ item: it, ...game }); else out.lost.push(it);
  }
  return out;
}
