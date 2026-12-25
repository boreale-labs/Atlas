// The releases in the visitor's own calendar: one game's, their stars', or a platform's to subscribe to (calendar/,
// tools/game_pages.py).
import { ROOT, el, icon, t } from "./core.js";
import { saveIcs } from "./ics.js";
import { dayOn, gameHref } from "./platforms.js";
import { DAY_MS, sky } from "./skydata.js";

const isoOf = (n) => `${String(n).slice(0, 4)}-${String(n).slice(4, 6)}-${String(n).slice(6, 8)}`;
const nowDay = () => new Date().toISOString().slice(0, 10);
const absolute = (path) => new URL(path, location.href).href;
const addressOf = (kind, ref) => (kind === "u" ? absolute(`${ROOT}g/${ref}/`) : absolute(gameHref(kind, ref)));

// On a sheet, for a game to come whose day is known; null for the others.
export function releaseButton(m, es) {
  const days = es.map(dayOn).filter(Boolean).map(isoOf).filter((d) => d >= nowDay()).sort();
  if (!days.length || es.some((e) => dayOn(e) && isoOf(dayOn(e)) < nowDay())) return null;
  const b = el("button", { type: "button", class: "fab", title: t("x_ics"), "aria-label": t("x_ics") }, icon("i-ui-calendar"));
  b.dataset.audience = "calendar:game";
  b.addEventListener("click", () => saveIcs(m.name || m.id, [{ day: days[0], key: m.qid || m.id, name: m.name || m.id,
    url: m.page && m.qid ? addressOf("u", m.qid) : location.href }]));
  return b;
}

// Under the title of the sky's place of the games to come: the calendar of the platform chosen, or of them all.
// `webcal:` opens the phone's or the computer's own calendar, which then follows the dates by itself.
const FEEDS = new Set(["steam", "gog", "xbox", "xboxone", "xboxseries", "ps4", "ps5", "switch", "switch2"]);
export function followLink(platform) {
  const url = absolute(`${ROOT}calendar/${FEEDS.has(platform) ? platform : "all"}.ics`);
  return el("a", { "data-audience": `calendar:${FEEDS.has(platform) ? platform : "all"}`, href: url.replace(/^https:/, "webcal:") }, icon("i-ui-calendar"), t("x_ics_follow"));
}

// Under the visitor's stars (`among`: their places in the sky's columns), when the day some of them come out is known.
export function starsButton(among) {
  const known = sky.stars ? among.filter((i) => sky.refs[i] && sky.stars.day[i] >= sky.today && !sky.stars.precision[i]) : [];
  const events = known.map((i) => {
    const [p, id] = sky.refs[i].includes("/") ? sky.refs[i].split("/") : ["u", sky.refs[i]];
    return { day: new Date(sky.stars.day[i] * DAY_MS).toISOString().slice(0, 10), key: p === "u" ? id : `${id}-${p}`, name: sky.names[i], url: addressOf(p, id) };
  });
  if (!events.length) return null;
  const b = el("button", { type: "button" }, icon("i-ui-calendar"), t("x_ics"));
  b.addEventListener("click", () => saveIcs("atlas", events));
  return b;
}
