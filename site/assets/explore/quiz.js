// The quiz of "Play": five games to find, each from its clues, the hardest first. The day's is the same for everyone; one
// drawn among the games asked for, or sent by a friend, is whole in its link (quizcode.js). What was found is kept in
// this browser only.
import { skyHref } from "./asked.js";
import { el, fold, icon, labelOf, num, t, ymd } from "./core.js";
import { readSheet, wholeSheet } from "./game.js";
import { pickField, splitRef, yearAt } from "./gamepick.js";
import { confetti } from "./home.js";
import { namedCover } from "./land.js";
import { summits } from "./length.js";
import { cover, tileOrigins } from "./media.js";
import { shortName } from "./platforms.js";
import { BEST, QUIZ_GAMES, dayRefs, decodeQuiz, encodeQuiz, pointsAt, quizDay, skyline, total } from "./quizcode.js";
import { go } from "./router.js";
import { findRefs, readGenres, sky } from "./skydata.js";
import { hrefOf, nameAt } from "./starrow.js";

const squash = (s) => fold(s || "").replace(/[^\p{L}\p{N}]+/gu, "");

// ---- What this browser keeps: { schema, streak, last (a day), today: { d, code }, done: { code: { p, k, g } } }. `p`: the
// points of the games settled (null for one Atlas no longer has), `k`: the clue the next one is at, `g`: what was tried
// on it. What a later version wrote is left as it is: this one then plays without keeping anything.
const KEEP = "atlas-quiz", SCHEMA = 1, MOST = 40;
let state = null, locked = false;
function kept() {
  if (state) return state;
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(KEEP) || "null"); } catch (e) { /* none */ }
  if (!raw || typeof raw !== "object") raw = {};
  if (raw.schema > SCHEMA) { locked = true; raw = {}; }
  // The quiz of one game a day, before the schema: its days in a row go on. To take out in July 2027.
  else if (!raw.schema && raw.lastWin) raw = { streak: raw.streak, last: Math.floor(Date.parse(raw.lastWin) / 864e5) };
  state = { ...raw, schema: SCHEMA, streak: Number(raw.streak) || 0, last: Number(raw.last) || 0, today: raw.today || null, done: raw.done && typeof raw.done === "object" ? raw.done : {} };
  return state;
}
function keep() {
  if (locked) return;
  const codes = Object.keys(state.done);
  for (const code of codes.slice(0, Math.max(0, codes.length - MOST))) delete state.done[code];
  try { localStorage.setItem(KEEP, JSON.stringify(state)); } catch (e) { /* not kept */ }
}

// ---- The clues of a game, of its sheet: the ones that say the least first, its name last.
function shapeOf(name) {
  let first = true;
  const words = name.trim().split(/\s+/).map((w) => [...w].map((c) => { if (!/[\p{L}\p{N}]/u.test(c)) return c; if (first) { first = false; return c.toUpperCase(); } return "•"; }).join(""));
  return el("span", { class: "q-shape", role: "img", "aria-label": `${words[0][0]}… (${words.map((w) => num([...w].length)).join(" + ")})` }, ...words.map((w) => el("span", { text: w })));
}
function cluesOf(m, i) {
  const tr = m.traits || {}, notions = (kind, n) => (tr[kind] || []).slice(0, n).map((v) => labelOf(kind, v)).join(", ");
  const on = [...new Set(m.platforms.map((e) => shortName(e.p)))], dev = (tr.developers || [])[0], pub = (tr.publishers || [])[0];
  // [its place from the hardest, its label, what it says], the ones wanted most first: four are kept, and the name.
  const all = [[2, "x_clue_genres", notions("genres", 4)], [3, "x_clue_year", yearAt(i)], [4, "x_platform", on.slice(0, 5).join(", ") + (on.length > 5 ? ` + ${num(on.length - 5)}` : "")],
    [6, "x_clue_dev", dev], [5, "x_clue_pub", pub !== dev && pub], [1, "x_moods", notions("moods", 3)], [0, "x_themes", notions("themes", 3)]];
  return [...all.filter(([, , said]) => said).slice(0, BEST - 1).sort((a, b) => a[0] - b[0]).map(([, key, said]) => [t(key), said]), [t("x_clue_name"), shapeOf(nameAt(i))]];
}
// What a wrong answer has in common with the right one, and which of the two is newer.
async function hintsOf(guess, i, m) {
  await readGenres().catch(() => {});
  const s = sky.stars, [mine, its] = [yearAt(guess.star), yearAt(i)], hints = [], genres = s.genresOf ? [guess.star, i].map((k) => s.sets.genres[s.genresOf[k]] || []) : [[], []];
  if (mine && its) hints.push(mine === its ? "x_q_year" : +its > +mine ? "x_q_newer" : "x_q_older");
  if (genres[0].some((g) => genres[1].includes(g))) hints.push("x_q_genre");
  const [kind, id] = splitRef(guess.ref), other = await (kind === "u" ? wholeSheet(id) : readSheet(kind, id)).catch(() => null);
  if (other && m.traits && other.traits && (other.traits.developers || []).some((d) => (m.traits.developers || []).includes(d))) hints.push("x_q_studio");
  if (other && other.family && m.family && other.family[0] === m.family[0]) hints.push("x_q_series");
  return hints;
}

const drawn = (pool, n) => { const from = pool.slice(0, 300), out = []; while (from.length && out.length < n) out.push(...from.splice(Math.floor(Math.random() * from.length), 1)); return out.map((i) => sky.refs[i]); };
const button = (text, press, cls = "compare", ico = null) => { const b = el("button", { type: "button", class: cls }, ico ? icon(ico) : null, text); b.addEventListener("click", press); return b; };

// The quiz of the address, else the day's, else one among the games asked for: { box, address }, null for none to draw.
// `asks`: what is asked, `pool`: its best known games that are out, as stars.
export async function quizBox({ code, asks, pool }) {
  const st = kept(), day = quizDay(), given = code ? decodeQuiz(code) : null;
  let quiz = given;
  if (!quiz && asks.size) {
    if (!pool.length) return null;
    quiz = { day: 0, refs: drawn(pool, QUIZ_GAMES), points: null };
  } else if (!quiz) {
    // The day's games, as they were when it was begun: the data may be made again meanwhile.
    const begun = st.today && st.today.d === day ? decodeQuiz(st.today.code) : null;
    quiz = begun || { day, refs: dayRefs(pool.map((i) => sky.refs[i]), day), points: null };
    if (!quiz.refs.length) return null;
  }
  const own = encodeQuiz({ day: quiz.day, refs: quiz.refs }), params = new URLSearchParams(asks);
  if (quiz.day !== day || given) params.set("quiz", given ? code : own);
  const address = skyHref("play", params);
  if (location.hash !== address) history.replaceState(history.state, "", address);
  const stars = new Map();
  await findRefs(quiz.refs, (i, ref) => stars.set(quiz.refs.find((r) => r === ref) || ref, i), () => {});
  const box = el("section", { class: "quiz" });
  await runQuiz(box, { ...quiz, own, stars, asks, pool, wrongLink: !!code && !given });
  return { box, address };
}

async function runQuiz(box, quiz) {
  const st = kept(), { refs, day, own } = quiz, today = quizDay();
  const play = st.done[own] || { p: [], k: 1, g: [] }, sheets = new Map(), max = () => BEST * play.p.filter((p) => p !== null).length;
  const sheetOf = (n) => { if (!sheets.has(n)) { const [kind, id] = splitRef(refs[n]); sheets.set(n, quiz.stars.has(refs[n]) ? (kind === "u" ? wholeSheet(id) : readSheet(kind, id)) : Promise.resolve(null)); } return sheets.get(n); };
  const said = el("p", { class: "q-said", role: "status" }), stage = el("div", { class: "q-stage" }), land = el("div", { class: "tf q-land" });
  const title = !day ? t("x_quiz_own") : day === today ? t("x_quiz") : `${t("x_quiz")} · ${ymd(Number(new Date(day * 864e5).toISOString().slice(0, 10).replace(/-/g, "")))}`;
  // Counted by its steps: begun, ended with its score out of ten, shared. Never its code, nor what was guessed.
  const sort = quiz.points ? "sent" : !day ? "own" : day === today ? "day" : "past", step = (what) => window.borealeCount?.("quiz", `${sort} ${what}`);
  const begin = () => { if (!play.p.length && play.k === 1 && !play.g.length) step("begun"); };
  const save = () => { delete st.done[own]; st.done[own] = play; if (day === today) st.today = { d: day, code: own }; keep(); };
  let shown = -1, turn = "";          // the game just settled, whose answer is on screen until the visitor goes on

  // The score as a range: a summit a game, the fewer the clues the higher.
  const drawLand = () => {
    const now = shown >= 0 ? shown : play.p.length, high = refs.map((_, n) => (n < play.p.length ? 10 + 11 * (play.p[n] || 0) : 0));
    land.replaceChildren(el("div", { class: "tf-land" }, summits(high), el("ol", { class: "q-peaks" }, ...refs.map((_, n) => {
      const p = play.p[n], li = el("li", { class: n === now && play.p.length <= refs.length ? "now" : "" }, p === undefined || p === null ? el("span", { class: "dot", role: "img", "aria-label": t("x_quiz_at", { n: num(n + 1), max: num(refs.length) }) })
        : el("b", { role: "img", "aria-label": `${t("x_quiz_at", { n: num(n + 1), max: num(refs.length) })}: ${t("x_quiz_total", { n: num(p), max: num(BEST) })}`, text: num(p) }));
      li.style.setProperty("--up", `${high[n] ? 14 + high[n] : 24}%`);
      return li;
    }))));
  };
  const settle = (points) => { shown = play.p.length; play.p.push(points); play.k = 1; play.g = []; if (play.p.length === refs.length) ended(); save(); };
  const ended = () => {
    if (max()) step(`ended ${Math.round(10 * total(play.p) / max())}`);
    if (day === today && st.last !== today) { st.streak = st.last === today - 1 ? st.streak + 1 : 1; st.last = today; }
    if (total(play.p) >= 0.8 * max() && max()) confetti();
  };
  const picture = (i, blur) => {
    const [kind, id] = splitRef(refs[blur.n]), pic = el("div", { class: "q-cover" }, cover(tileOrigins(kind, id, sky.pics[i]), () => (blur.px ? namedCover("?", "?") : namedCover(id, nameAt(i))), true));
    pic.style.setProperty("--blur", `${blur.px}px`);
    return pic;
  };
  const rows = (clues, k) => el("ol", { class: "clues" }, ...clues.slice(0, k).map(([label, value], n) => el("li", { class: n === k - 1 ? "new" : "" }, el("span", { class: "dim", text: label }), typeof value === "string" ? el("b", { text: value }) : value)));

  // `moved`: whether the visitor did something, whose place on the page is then kept.
  async function draw(moved = false) {
    while (shown < 0 && play.p.length < refs.length && !(await sheetOf(play.p.length).catch(() => null))) { play.p.push(null); if (play.p.length === refs.length) ended(); }
    drawLand();
    const at = `${shown} ${play.p.length}`, turned = moved && at !== turn;
    turn = at;
    if (shown >= 0) await answer(shown); else if (play.p.length < refs.length) await question(play.p.length); else score();
    const focus = moved && stage.querySelector("input, .primary, .compare");
    if (focus) focus.focus({ preventScroll: true });
    // Another game, an answer or the score: seen from its top, the range with it.
    if (turned && land.getBoundingClientRect().top < 0) land.scrollIntoView();
  }
  async function question(n) {
    const i = quiz.stars.get(refs[n]), m = await sheetOf(n), clues = cluesOf(m, i), k = Math.min(play.k, clues.length);
    if (n + 1 < refs.length) sheetOf(n + 1).catch(() => {});
    const missed = async (row) => {
      begin();
      if (row) play.g.push(row);
      if (k >= clues.length) { settle(0); said.textContent = t("x_quiz_lost"); } else { play.k = k + 1; save(); said.textContent = row ? t("x_quiz_wrong") : ""; }
      await draw(true);
    };
    const guess = async (game) => {
      if (play.p.length !== n || play.g.some(([name]) => name === game.name)) return;
      begin();
      if (game.star === i || squash(game.name) === squash(nameAt(i))) { settle(pointsAt(k)); said.textContent = ""; await draw(true); return; }
      const hints = await hintsOf(game, i, m).catch(() => []);
      if (play.p.length === n && play.k === k) await missed([game.name, hints]);
    };
    stage.className = "q-stage";
    stage.replaceChildren(picture(i, { n, px: Math.max(6, 26 - 5 * (k - 1)) }), el("div", { class: "q-ask" },
      el("p", { class: "q-at" }, el("b", { text: t("x_quiz_at", { n: num(n + 1), max: num(refs.length) }) }), " · ", t("x_quiz_clue", { n: num(k), max: num(clues.length) })), rows(clues, k),
      play.g.length ? el("ul", { class: "q-tried" }, ...play.g.map(([name, hints]) => el("li", {}, el("s", { text: name }), ...hints.map((key) => el("span", { class: `q-hint${/newer|older/.test(key) ? "" : " near"}`, text: t(key) }))))) : null,
      pickField("x_quiz_guess", null, guess), button(t(k < clues.length ? "x_quiz_skip" : "x_quiz_give"), () => missed(null))));
  }
  async function answer(n) {
    const i = quiz.stars.get(refs[n]), points = play.p[n], m = await sheetOf(n), last = play.p.length === refs.length;
    stage.className = "q-stage told";
    stage.replaceChildren(picture(i, { n, px: 0 }), el("div", { class: "q-ask" }, el("p", { class: "q-at" }, points ? t("x_quiz_won") : t("x_quiz_lost")), el("h4", {}, el("a", { href: hrefOf(i), text: nameAt(i) })),
      rows(cluesOf(m, i).slice(0, -1), BEST), el("p", { class: "q-got", text: t("x_quiz_total", { n: num(points), max: num(BEST) }) }),
      button(t(last ? "x_quiz_end" : "x_quiz_next"), () => { shown = -1; said.textContent = ""; draw(true); }, "compare primary")));
  }
  function score() {
    const mine = total(play.p), all = max(), there = refs.map((ref, n) => [ref, n]).filter(([, n]) => play.p[n] !== null);
    const theirs = quiz.points ? total(there.map(([, n]) => quiz.points[n])) : null, out = { n: num(mine), max: num(all) };
    const link = () => new URL(`../quiz/#${encodeQuiz({ day, refs: there.map(([ref]) => ref), points: there.map(([, n]) => play.p[n]) })}`, location.href).href;
    const send = button(t("x_quiz_share"), async () => {
      const text = `Atlas · ${title}\n${skyline(there.map(([, n]) => play.p[n]))}\n${t("x_quiz_dare", out)}`, url = link();
      step("shared");
      try {
        if (navigator.share) { await navigator.share({ title: `Atlas · ${title}`, text, url }); return; }
        await navigator.clipboard.writeText(`${text}\n${url}`);
        said.textContent = t("x_link_copied");
      } catch (e) { /* cancelled, or no clipboard: nothing to say */ }
    }, "compare primary", "i-ui-share");
    const another = new URLSearchParams(quiz.asks);
    stage.className = "q-stage score";
    stage.replaceChildren(el("div", { class: "q-ask" }, el("p", { class: "q-sum" }, el("strong", { text: t("x_quiz_total", out) }),
      theirs === null ? null : el("span", { text: t(mine > theirs ? "x_quiz_beat" : mine < theirs ? "x_quiz_lose" : "x_quiz_tie", { n: num(mine), m: num(theirs) }) }),
      day === today && st.streak > 1 ? el("span", { text: t("x_quiz_streak", { n: num(st.streak) }) }) : null),
    el("div", { class: "q-does" }, there.length ? send : null, quiz.pool.length ? button(t("x_quiz_new"), () => { another.set("quiz", encodeQuiz({ refs: drawn(quiz.pool, QUIZ_GAMES) })); go(skyHref("play", another)); }) : null,
      day === today ? null : el("a", { class: "chip", href: "#all/play", text: t("x_quiz_today") })),
    el("p", { class: "dim", text: t("x_quiz_private") })),
    el("ol", { class: "q-list" }, ...there.map(([ref, n]) => { const i = quiz.stars.get(ref); return el("li", {}, el("a", { href: hrefOf(i) }, picture(i, { n, px: 0 }), el("span", { text: nameAt(i) }), el("b", { "aria-label": t("x_quiz_total", { n: num(play.p[n]), max: num(BEST) }), text: num(play.p[n]) }))); })));
  }

  const dared = quiz.points ? el("p", { class: "q-dared" }, icon("i-ui-flag"), t("x_quiz_dared", { n: num(total(quiz.points)), max: num(BEST * refs.length) })) : null;
  box.replaceChildren(el("header", {}, el("h3", { text: title }), dared), el("p", { class: "dim", text: quiz.wrongLink ? t("x_quiz_bad") : t("x_quiz_hint") }), land, said, stage);
  await draw();
}
