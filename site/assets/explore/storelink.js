// A store's link, or an id, read as a game: pasted in a search box of the explorer, given to open/, or typed on the home
// page. No page's element is asked for here: every page of the site can load this module.
const PRODUCT = /^[0-9A-Z]{12}$/i;

// The game a text names: { store, id }, or null when it is no link or id Atlas can read (words to search for).
export function parseLink(text) {
  const s = String(text || "").trim();
  if (/^Q[1-9]\d{0,11}$/.test(s)) return { store: "wikidata", id: s };
  if (/^01[0-9a-f]{14}$/i.test(s)) return { store: "switch", id: s.toUpperCase() };
  if (/^04[0-9a-f]{14}$/i.test(s)) return { store: "switch2", id: s.toUpperCase() };
  if (!/^(https?:\/\/)?[a-z0-9-]+(\.[a-z0-9-]+)+\/\S/i.test(s)) return null;
  let url;
  try { url = new URL(/^https?:/i.test(s) ? s : `https://${s}`); } catch (e) { return null; }
  const host = url.hostname.replace(/^www\./, ""), parts = url.pathname.split("/").filter(Boolean).map((p) => { try { return decodeURIComponent(p); } catch (e) { return p; } });
  const after = (word) => { const i = parts.indexOf(word); return i < 0 ? "" : parts[i + 1] || ""; };
  const found = (store, id, shape) => (shape.test(id) ? { store, id } : null);
  if (["store.steampowered.com", "steamcommunity.com", "steamdb.info", "protondb.com"].includes(host)) return found("steam", after("app"), /^\d{1,10}$/);
  if (host === "gog.com") return found("gog", after("game"), /^[\w-]+$/);
  if (host === "store.epicgames.com" || host === "epicgames.com") return found("epic", after("p") || after("product"), /^[\w-]+$/);
  if (host === "store.playstation.com") return after("concept") ? found("ps", after("concept"), /^\d+$/) : found("ps_product", after("product"), /^[\w-]+$/);
  if (host === "xbox.com" || host === "microsoft.com" || host === "apps.microsoft.com") return found("xbox", (parts.find((p) => PRODUCT.test(p) && /\d/.test(p)) || "").toUpperCase(), PRODUCT);
  if (host === "wikidata.org") return found("wikidata", parts[parts.length - 1] || "", /^Q\d+$/);
  if (host === "atlas.boreale.dev") return found("wikidata", after("g") || (/#game\/(Q\d+)/.exec(url.hash) || [])[1] || "", /^Q\d+$/);
  return null;
}

// What open/ is asked in its address: `?url=<link>`, or `?<store>=<id>`.
export function askedOf(query) {
  if (query.get("url")) return parseLink(query.get("url"));
  for (const store of ["steam", "gog", "epic", "ps", "ps_product", "xbox", "switch", "switch2", "wikidata"]) {
    const id = query.get(store);
    // A console knows a title id, not whether it is a Switch's or a Switch 2's: the id says it.
    if (id && store.startsWith("switch") && parseLink(id)) return parseLink(id);
    if (id && /^[\w-]{1,80}$/.test(id)) return { store, id };
  }
  return null;
}

// The explorer's address of a game parseLink() names, "" when Atlas does not know it. The explorer keys its games by
// Steam's, the Switch's and the Microsoft Store's ids; the others are asked of x/ids/<store>.json (tools/game_pages.py),
// read by `get`. One of another `schema` than ours is not read.
export async function linkHash({ store, id }, get) {
  if (store === "wikidata") return `#game/${id}`;
  if (["steam", "xbox"].includes(store)) return `#${store}/game/${id}`;
  // A Switch game's title id in another region is not its sheet's: the file has those (without it, the id as it is).
  const file = await get(`x/ids/${store}.json`).catch((e) => { if (store === "switch") return null; throw e; });
  const to = file && file.schema === 1 && Object.hasOwn(file.games, id.toLowerCase()) ? file.games[id.toLowerCase()] : "";
  if (!to && store === "switch") return `#switch/game/${id}`;
  return !to ? "" : to.includes("/") ? `#${to.replace("/", "/game/")}` : `#game/${to}`;
}
