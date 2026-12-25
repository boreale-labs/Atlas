// The looks of the explorer: which scene stands at the head of its screens (LOOKS), the one the visitor chose, kept in
// the browser, and the words that go with each. The sky is what opens when nothing was chosen; another look is a line
// here, its module and its `x_look_<name>`, `x_<name>_…` texts.
import { S, labelOf, t } from "./core.js";
import { choiceName } from "./platforms.js";

export const LOOKS = {
  sky: { icon: "sparkles", open: () => import("./sky.js"), line: "x_sky_line", short: "x_sky_short", stage: "x_sky_stage", all: "x_place_all" },
  // `few`: what a place's games are in it, whatever the place.
  peaks: { icon: "mountain", open: () => import("./peaks.js"), line: "x_peaks_line", short: "x_peaks_short", few: ["x_peaks_lights", "x_peaks_light"], stage: "x_peaks_stage", all: "x_peaks_all" },
  // `still`: nothing to travel through nor to pause; `asks`: it says itself the platform, the genre, the length and the years asked.
  words: { icon: "text-quote", open: () => import("./words.js"), line: "x_words_line", short: "x_words_short", few: ["x_words_line", "x_words_short"], stage: "x_words_stage", all: "x_peaks_all", still: true, asks: true },
};
const LOOK = "atlas-look";
let look = "sky";
try { const kept = localStorage.getItem(LOOK); if (Object.hasOwn(LOOKS, kept || "")) look = kept; } catch (e) { /* no storage: the sky */ }
export const lookNow = () => look;
export function keepLook(name) {
  look = name;
  try { localStorage.setItem(LOOK, name); } catch (e) { /* not kept */ }
}
// What a place says of itself under its count, in this look: in full, and in a few words for a phone.
export function lineIn(place) {
  const { few, line, short } = LOOKS[look];
  if (place === "all") return [t(line), t(short)];
  return few ? few.map((k) => t(k)) : [t(`x_${place}_line`)];
}
// All the games, in its words.
export const allIn = () => t(LOOKS[look].all);

// What is asked, as a sentence (words.js draws it): its pieces in order, [{ text, kind }], `kind` ("genre", "platform",
// "length", "years") on those that can be changed. Every language has its own sentence for each place (x_say_<place>), in its own
// order, and its own words for each genre, article and case included (x_say_g_<genre>): nothing is put together here but
// whole phrases. In a phrase, [ ] holds what can be pressed. `years`: [first, last] or null.
const OWN_WORDS = { arcade: "x_say_on_arcade", "family:computers": "x_say_on_computers" };      // the ones that are no brand
export function sayingOf({ place = "all", shared = false, platform = "", genre = "", length = "", years = null }) {
  const [a, b] = years || [], decade = years && a % 10 === 0 && b === a + 9;
  const phrases = {
    genre: S[`x_say_g_${genre || "any"}`] || `[${labelOf("genres", genre)}]`,
    platform: t(!platform ? "x_say_on_any" : OWN_WORDS[platform] || "x_say_on"),
    length: length ? t(`x_say_len_${length}`) : "",        // said only when one is asked: its phrase brings its own spacing
    years: t(!years ? "x_say_in_any" : decade ? "x_say_in_decade" : a === b ? "x_say_in_year" : "x_say_in_span"),
  };
  const values = { name: choiceName(platform), y: a, a, b }, out = [];
  const add = (text, kind) => {
    const full = text.replace(/\{(\w+)\}/g, (_, k) => values[k]), last = out.at(-1);
    if (!full) return;
    if (last && !kind && !last.kind) last.text += full; else out.push({ text: full, kind: kind || "" });
  };
  t(`x_say_${shared ? "shared" : place}`).split(/\{(\w+)\}/).forEach((piece, k) => {
    if (k % 2 === 0) { add(piece); return; }
    if (!phrases[piece]) return;
    const [, before, word, after] = /^([^[]*)\[([^\]]*)\](.*)$/.exec(phrases[piece]) || ["", "", phrases[piece], ""];
    add(before); add(word, piece); add(after);
  });
  return out;
}
