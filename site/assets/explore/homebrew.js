// The homebrew made for a game (tools/homebrew.py): a rebuilt engine, a remake, its mods, a tool that goes with it, each a
// link to its sheet on Bivouac. On the game's sheet (sheet.js) and on its page (game.js): this module stands alone, as
// editions.js does. What they are is in one small file, g/homebrew.json; Bivouac itself is asked nothing.
const MACHINES = { switch: "Switch", switch2: "Switch 2", n3ds: "3DS", nds: "DS", wiiu: "Wii U", wii: "Wii", gamecube: "GameCube",
  psp: "PSP", vita: "PS Vita", ps2: "PS2", ps3: "PS3", ps4: "PS4", ps5: "PS5",
  xbox: "Xbox", xbox360: "Xbox 360", xboxone: "Xbox One", webos: "webOS", tizen: "Tizen" };
export const HOMEBREW_KINDS = ["engine", "remake", "mods", "tool"];

// The rows to draw, of a game's `pairs` ([[id, kind], …]): one that is not in the file, or of a kind this page has no word
// for, is left out. `folder`: the site's folder of the visitor's language ("fr/"), which Bivouac's is named like.
export function homebrewRows(doc, pairs, tag, folder) {
  if (!doc || doc.schema !== 1 || !doc.homebrew) return [];
  const home = (doc.source || {}).home || "", spoken = tag.split("-")[0];
  return (pairs || []).filter(([id, kind]) => Object.hasOwn(doc.homebrew, id) && HOMEBREW_KINDS.includes(kind)).map(([id, kind]) => {
    const app = doc.homebrew[id], texts = app.texts || {}, page = home && folder && app.page.startsWith(home) ? home + folder + app.page.slice(home.length) : app.page;
    return { id, kind, name: app.name, page, icon: app.icon || "", summary: texts[tag] || texts[spoken] || app.summary || "",
      on: (app.consoles || []).map((c) => MACHINES[c]).filter(Boolean) };
  }).filter((r) => /^https:\/\//.test(r.page));
}

const piece = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls || "", textContent: text || "" });

// A homebrew's line. Its picture is asked of wsrv.nl, as every picture is (media.js); its first letter until it comes.
function homebrewLine(row, say) {
  const li = document.createElement("li"), a = document.createElement("a"), tile = piece("span", "hb-tile", [...row.name][0].toUpperCase()), body = piece("span", "hb-body");
  a.href = row.page;
  a.rel = "noreferrer noopener";
  tile.setAttribute("aria-hidden", "true");
  if (/^https:\/\//.test(row.icon)) {
    const img = Object.assign(new Image(104, 104), { alt: "", decoding: "async" });
    img.addEventListener("load", () => tile.replaceChildren(img));
    img.src = `https://wsrv.nl/?url=${encodeURIComponent(row.icon)}&w=104&h=104&fit=cover&output=webp&q=80`;
  }
  body.append(piece("b", "", row.name), piece("span", "hb-kind", say(`x_hb_${row.kind}`)), piece("span", "hb-sum", row.summary), piece("small", "", row.on.join(" · ")));
  const arrow = piece("span", "hb-go", "↗");
  arrow.setAttribute("aria-hidden", "true");
  a.append(tile, body, arrow);
  li.append(a);
  return li;
}

// The list and the line that says what these are, for `box`; false when there is none to show.
export function drawHomebrew(box, rows, say) {
  if (!rows.length) return false;
  const list = piece("ul", "hb-list");
  list.append(...rows.map((r) => homebrewLine(r, say)));
  for (const old of box.querySelectorAll(".hb-list, .hb-what")) old.remove();
  box.append(list, piece("p", "hb-what", say("x_hb_what")));
  return true;
}
