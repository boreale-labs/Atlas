// What words find among names: as they are typed, apart, or a slip away. No drawing nor data: the sky (skydata.js), the
// whole search (search.js) and the Ctrl+K box (chrome.js) read names the same way.
import { fold } from "./core.js";

// Close names: every word asked is within a letter or two of a word of the name (or of the start of one), so
// a slip in the spelling still finds the game. `within` stops as soon as the distance is past `max`.
export function within(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let low = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (cur[j] < low) low = cur[j];
    }
    if (low > max) return false;
    prev = cur;
  }
  return prev[b.length] <= max;
}
export function near(q, name) {
  const words = fold(name).split(/[^a-z0-9]+/).filter(Boolean);
  return q.split(/\s+/).filter(Boolean).every((w) => {
    const max = w.length > 6 ? 2 : w.length > 3 ? 1 : 0;
    return max > 0 && words.some((x) => within(w, x, max) || (x.length > w.length && within(w, x.slice(0, w.length), max)));
  });
}

// Whether each word of `words` starts a word of a name, whatever stands between them: "moss gold" is "Moss: Gold Edition".
// Both as keyOf() gives them (core.js).
export function worded(words, name) {
  const asked = words.split(" "), its = ` ${name}`;
  return asked.length > 1 && asked.every((w) => its.includes(` ${w}`));
}
// How well a name answers the words (both as keyOf() gives them), to be added to its game's renown: the very name first,
// then one that starts with them, then one that has them; inside a word, or apart, comes last. null when it does not.
export function fits(words, name) {
  const at = name.indexOf(words);
  if (at < 0) return worded(words, name) ? -25 : null;
  return name === words ? 72 : at === 0 ? 12 : name[at - 1] === " " ? 0 : -25;
}
// The names that begin like what is typed (then those that contain it), a game once: SHOWN of them, [[id, name]].
const SHOWN = 6;
export function firstNames(names, q) {
  const starts = [], inside = [], once = new Set();
  for (const [id, name] of names) {
    if (once.has(id)) continue;
    const at = fold(name).indexOf(q);
    if (at < 0) continue;
    once.add(id);
    (at === 0 ? starts : inside).push([id, name]);
    if (starts.length >= SHOWN) break;
  }
  return starts.concat(inside).slice(0, SHOWN);
}
