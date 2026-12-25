// A game of the sky as the lists show it, by its star's number: its address, its cover, the line under its name. The
// visitor's games that are no star (`setLoose`) count down from -2 (-1 is none).
import { keyOf, num, ymd } from "./core.js";
import { favHref, picOf } from "./favs.js";
import { namedCover } from "./land.js";
import { cover, tileOrigins } from "./media.js";
import { fits } from "./names.js";
import { gameHref, namedOn, storeName } from "./platforms.js";
import { NO_DAY, besideText, dayFor, sky, yearOfDay } from "./skydata.js";

let loose = [];
export const setLoose = (list) => { loose = list; };
const looseAt = (i) => loose[-2 - i];
export const nameAt = (i) => (i < 0 ? looseAt(i).name || looseAt(i).k : sky.names[i]);
export const refOf = (i) => { const ref = i < 0 ? looseAt(i).k : sky.refs[i], at = ref.indexOf("/"); return at < 0 ? ["u", ref] : [ref.slice(0, at), ref.slice(at + 1)]; };
export const hrefOf = (i) => (i < 0 ? favHref(looseAt(i).k) : gameHref(...refOf(i)));
export const coverOf = (i) => { const [kind, id] = refOf(i); return cover(tileOrigins(kind, id, i < 0 ? picOf(looseAt(i)) : sky.pics[i]), () => namedCover(i < 0 ? id : sky.refs[i], nameAt(i))); };
// The other name the words asked found it by, when its own does not have them ("Watch Dogs2").
const calledBy = (i, q) => { const words = q && sky.aka[i] ? keyOf(q) : ""; return (words && fits(words, sky.folded[i]) === null && sky.aka[i].find((l) => fits(words, keyOf(l)) !== null)) || ""; };
// "2018 · Switch, Steam + 3"; a game to come says its day. `asked`: the platform and the words asked; `most`: the platforms named.
export function aboutOf(i, asked, most) {
  const s = sky.stars;
  if (!s || i < 0) return i < 0 && refOf(i)[0] !== "u" ? storeName(refOf(i)[0]) : "";
  const { named, more } = namedOn(s.sets.platforms[s.platformsOf[i]].map((k) => s.platforms[k]), asked.platform, most), [d, precision] = dayFor(i);
  const date = new Date(d * 864e5), when = d === NO_DAY ? "" : d > sky.today && !precision
    ? ymd(date.getUTCFullYear() * 10000 + (date.getUTCMonth() + 1) * 100 + date.getUTCDate()) : String(yearOfDay(d));
  return [when, besideText(sky.beside[i], asked.q, sky.folded[i]) || calledBy(i, asked.q), named.join(", ") + (more ? ` + ${num(more)}` : "")].filter(Boolean).join(" · ");
}
