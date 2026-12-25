// The card another site puts in its page (site/embed.html, docs/data-files.md): embed/?Q279446, with `theme=dark|light`
// and `lang=<a language's folder>` for those who do not want the reader's own.
import { pageWords } from "./pagewords.js";

const query = new URLSearchParams(location.search), card = document.getElementById("card");
const item = [query.get("id"), ...query.keys()].find((k) => /^Q\d+$/.test(k || ""));
if (["dark", "light"].includes(query.get("theme"))) document.documentElement.dataset.theme = query.get("theme");
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const [{ tag, say, date }, game] = await Promise.all([pageWords("../", (query.get("lang") || "").toLowerCase(), true),
  item ? fetch(`../g/${item}.json`).then((r) => (r.ok ? r.json() : null), () => null) : null]);
// Data of a newer shape is left alone: the card keeps the site's name and leads to the game all the same.
if (item) card.href = `../g/${item}/`;
if (game && game.schema === 1) {
  document.documentElement.lang = tag;
  document.title = `${game.name} · Atlas`;
  const who = el("span", "who"), figures = el("span", "figures");
  const genre = (game.genres || [])[0], soon = game.released > new Date().toISOString().slice(0, (game.released || "").length);
  who.append(el("b", "", game.name), el("span", "line", [genre && say(`x_g_${genre}`, null),
    game.released && (soon ? say("x_coming", { date: date(game.released) }) : date(game.released))].filter(Boolean).join(" · ")),
  el("span", "line", game.platforms.filter((p, i, every) => p.id !== "xbox" || !every.some((o) => o.id === "xboxone" || o.id === "xboxseries")).map((p) => p.name).join(", ")), figures);
  for (const [value, key] of [[game.critics && game.critics.score, "x_critics"], [game.players && game.players.score, "x_players_rating"], [game.renown, "x_score"]]) {
    if (!value) continue;
    const f = el("span");
    f.append(el("strong", "", String(value)), ` ${say(key)}`);
    figures.append(f);
  }
  card.replaceChildren();
  if (game.cover) {
    const img = el("img");
    Object.assign(img, { alt: "", width: 126, height: 168, referrerPolicy: "no-referrer", src: `https://wsrv.nl/?url=${encodeURIComponent(game.cover)}&w=252&h=336&fit=cover&output=webp&q=75` });
    img.addEventListener("error", () => img.remove());
    card.append(img);
  }
  card.append(who, el("span", "mark", "Atlas"));
}
