// The looks of the explorer's first page: which scene stands over its list (LOOKS), the one the visitor chose, kept in
// the browser, and the words that go with each. The sky is what opens when nothing was chosen; another look is a line
// here, its module and its `x_look_<name>`, `x_<name>_…` texts.
import { t } from "./core.js";

export const LOOKS = {
  sky: { icon: "sparkles", open: () => import("./sky.js"), line: "x_sky_line", short: "x_sky_short", stage: "x_sky_stage", all: "x_place_all" },
  // `few`: what a place's games are in it, whatever the place.
  peaks: { icon: "mountain", open: () => import("./peaks.js"), line: "x_peaks_line", short: "x_peaks_short", few: ["x_peaks_lights", "x_peaks_light"], stage: "x_peaks_stage", all: "x_peaks_all" },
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
