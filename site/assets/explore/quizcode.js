// A quiz as a link carries it (#all/play?quiz=<code>), and the games of the day's. No account and no server: the games
// to find, the day and the score to beat are all in the code, which stays after the address's "#", so a browser sends it
// to no one. It reads nothing and keeps nothing.
//
// The code is base64url of bytes:
//   QUIZ_SCHEMA    a reader takes one of another schema as no quiz
//   day            0, or the day of a daily quiz, since 1970-01-01
//   how many games, then each: its Wikidata item's number, or 0 and its other key ("steam/620"), a length and its bytes
//   the points of the one who sends it, a byte a game; nothing when no score is sent
// (numbers in 7-bit parts, the low one first, the high bit set while more follow). What comes after is left aside.

export const QUIZ_SCHEMA = 1;
export const QUIZ_GAMES = 5;
const MOST_GAMES = 10;
export const BEST = 5;          // the points of a game found at its first clue
const REF = /^(Q[1-9]\d{0,9}|[a-z0-9-]{1,24}\/[^/\s]{1,80})$/;

const wide = (n) => { const out = []; do { out.push((n % 128) + (n >= 128 ? 128 : 0)); n = Math.floor(n / 128); } while (n); return out; };
export function encodeQuiz({ day = 0, refs, points = null }) {
  const bytes = [QUIZ_SCHEMA, ...wide(day), refs.length];
  for (const ref of refs) {
    if (/^Q\d+$/.test(ref)) { bytes.push(...wide(Number(ref.slice(1)))); continue; }
    const text = new TextEncoder().encode(ref);
    bytes.push(0, text.length, ...text);
  }
  if (points) bytes.push(...points);
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
// { day, refs, points } (`points`: null for none), or null for what is no quiz.
export function decodeQuiz(code) {
  try {
    const bytes = Uint8Array.from(atob(code.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
    let at = 0;
    const byte = () => { if (at >= bytes.length) throw new Error("cut short"); return bytes[at++]; };
    const number = () => { let n = 0, by = 1, b; do { b = byte(); n += (b & 127) * by; by *= 128; } while (b > 127 && by < 2 ** 42); return n; };
    if (byte() !== QUIZ_SCHEMA) return null;
    const day = number(), count = byte(), refs = [];
    if (!count || count > MOST_GAMES) return null;
    for (let i = 0; i < count; i++) {
      const q = number();
      if (q) { refs.push(`Q${q}`); continue; }
      const length = byte();
      if (at + length > bytes.length) return null;
      refs.push(new TextDecoder().decode(bytes.slice(at, at += length)));
    }
    if (refs.some((ref) => !REF.test(ref)) || new Set(refs).size !== refs.length) return null;
    const points = Array.from(bytes.slice(at, at + count));
    return { day, refs, points: points.length === count && points.every((p) => p <= BEST) ? points : null };
  } catch (e) { return null; }
}

// The day, the same everywhere on Earth at once.
export const quizDay = (now = Date.now()) => Math.floor(now / 864e5);
function mix(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}
// The day's games among these: those the day gives the lowest numbers. A game that joins or leaves the best known (the
// data is made again each day) changes nothing for the others.
export const dayRefs = (refs, day, n = QUIZ_GAMES) => refs.map((ref) => [mix(`${day} ${ref}`), ref]).sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : 1)).slice(0, n).map(([, ref]) => ref);
// The points of a game found at a clue (from 1).
export const pointsAt = (clue) => Math.max(1, BEST + 1 - clue);
export const total = (points) => points.reduce((a, b) => a + b, 0);
// A score as a line of text: a summit a game.
export const skyline = (points) => points.map((p) => "▁▂▃▅▆█"[p]).join("");
