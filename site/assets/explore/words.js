// The sentence, another scene of the explorer (what a scene is: sky.js): what is asked, said in words, each
// one that can be changed underlined and a button (sayingOf(), skylooks.js, has the grammar). On a wide screen the best
// known of the answers stand on the shore; on a phone the list right under it has them.
//
// It is elements, not a drawing: nothing runs between two answers. What changes moves once, by a transform.
import { $, el, t } from "./core.js";
import { namesFor, sky, spanOf } from "./skydata.js";
import { sayingOf } from "./skylooks.js";
import { FIRST, LAST, between } from "./skytrip.js";
import { MOTION } from "./tiles.js";

const LABELS = { genre: "x_genres", platform: "x_platform", length: "x_length", years: "x_year" };
const CARD = 122, GAP = 18, FOOT_WIDE = 158, SOFT = "cubic-bezier(0.2, 0.8, 0.2, 1)";
// What stays on the line of the word before it: a full stop, a particle written without a space.
const CLOSE = /^(zh|ja)/.test(document.documentElement.lang) ? /^[^\s\p{L}\p{N}]+/u : /^\S+/;

export function openScene(stage, host) {
  const say = $("ks-say"), land = el("div", { class: "ks-land", "aria-hidden": "true" }), sun = el("div", { class: "ks-dawn", "aria-hidden": "true" });
  const line = el("p", { class: "ks-words" }), shelf = el("div", { class: "ks-cards", "aria-hidden": "true" });
  $("ks-scene").replaceChildren(el("div", { class: "ks-dust" }), sun, land);
  say.insertBefore(line, $("ks-count"));
  stage.append(shelf);
  const buttons = Object.fromEntries(Object.entries(LABELS).map(([kind, label]) => {
    const b = el("button", { type: "button", class: "ks-word", "data-none": t(label), "aria-haspopup": "dialog", "aria-expanded": "false" }, el("span", {}));
    b.addEventListener("click", () => host.pick(kind, b));
    return [kind, b];
  }));
  const cards = new Map(), move = (node, frames, how) => { if (MOTION.matches) node.animate(frames, { easing: SOFT, fill: "backwards", ...how }); };
  let choice = null, range = null, W = 0, H = 0, playing = false, stale = true, drawing = 0, room = 0;

  /* ---- The sentence. The buttons stay the same ones, so the one just used keeps the focus. */
  function speak() {
    line.hidden = !stage.classList.contains("said");       // a screen that asks nothing of the games has its title alone
    if (line.hidden) return;
    const parts = sayingOf({ ...choice, years: range && spanOf(range) }), nodes = [], held = line.contains(document.activeElement) && document.activeElement;
    parts.forEach(({ text, kind }, k) => {
      if (!kind) { nodes.push(k && parts[k - 1].kind ? text.replace(CLOSE, "") : text); return; }
      const b = buttons[kind], word = b.firstChild, after = parts[k + 1], close = after && !after.kind ? (CLOSE.exec(after.text) || [""])[0] : "";
      if (word.textContent !== text) {
        const first = !word.textContent;
        word.textContent = text;
        b.setAttribute("aria-label", `${b.dataset.none}: ${text}`);
        if (!first) move(word, [{ opacity: 0, transform: "translateY(0.4em)" }, { opacity: 1, transform: "none" }], { duration: 420 });
      }
      nodes.push(el("span", { class: "ks-held" }, b, close));
    });
    line.replaceChildren(...nodes);
    if (held && held.isConnected) held.focus({ preventScroll: true });
  }

  /* ---- Where things stand: the largest words that leave the shore its games. */
  function stand() {
    const free = host.free(), band = host.quiet(), wide = band ? W >= 900 : free.right < W - 40, w = Math.max(W * 1.15, 760), h = (w * 350) / 1920, shore = H - (wide ? FOOT_WIDE : 20);
    const tall = (CARD * 4) / 3, low = H < 700 ? 0.8 : 1;
    room = wide && !band ? Math.floor((free.right - free.left + GAP) / (CARD * low + GAP)) : 0;
    const sizes = wide ? [52, 48, 44, 40, 36, 32, 28, 25] : [27, 25, 23, 21, 19, 17], limit = wide ? shore - tall * low - 26 : H - 8;
    const fits = (to) => say.getBoundingClientRect().bottom - stage.getBoundingClientRect().top <= to && line.scrollWidth <= line.clientWidth;
    const fit = (to) => sizes.some((size) => { line.style.fontSize = `${size}px`; return fits(to); });
    // A band is as high as its sentence, which has one size.
    if (band) { line.style.fontSize = wide ? "36px" : "21px"; } else if (!fit(limit) && wide) { room = 0; fit(H - 90); }
    shelf.style.cssText = `left:${free.left}px;top:${shore - tall * low}px;--w:${CARD * low}px`;
    // The mountains, far away, follow the years asked a little.
    const mid = range ? (range[0] + range[1]) / 2 : sky.today;
    land.style.height = `${h}px`;
    land.style.transform = `translate(${(-between((mid - FIRST) / (LAST - FIRST), 0, 1) * 140).toFixed(1)}px,${(shore - h * (300 / 466)).toFixed(1)}px)`;
    sun.style.transform = `translate(${(W * 0.7).toFixed(1)}px,${shore}px) scale(4)`;
  }

  /* ---- The answers on the shore: a new one comes up from the water, one that stays goes to its new place. */
  async function answer() {
    const mine = ++drawing, S = sky.stars, best = [];
    for (const i of choice.order) { if (best.length >= room) break; if (!range || (S.at[i] >= range[0] && S.at[i] <= range[1])) best.push(i); }
    if (best.some((i) => sky.names[i] === undefined)) {
      try { await namesFor(best); } catch (e) { return; }            // the list says it
      if (mine !== drawing) return;
    }
    const from = new Map([...cards].map(([i, a]) => [i, a.offsetLeft]));
    let late = 0;
    for (const i of cards.keys()) if (!best.includes(i)) cards.delete(i);
    const fresh = best.filter((i) => !cards.has(i));
    for (const i of fresh) cards.set(i, host.card(i));
    shelf.replaceChildren(...best.map((i) => cards.get(i)));
    for (const i of best) {
      const a = cards.get(i), was = from.get(i);
      if (was === undefined) move(a, [{ opacity: 0, transform: "translateY(26px)" }, { opacity: 1, transform: "none" }], { duration: 620, delay: 55 * late++ });
      else if (was !== a.offsetLeft) move(a, [{ transform: `translateX(${was - a.offsetLeft}px)` }, { transform: "none" }], { duration: 520 });
    }
  }
  function draw() {
    stale = true;
    if (!playing || !choice) return;
    W = stage.clientWidth; H = stage.clientHeight;
    if (!W || !H) return;
    stale = false;
    speak(); stand(); answer();
  }

  const watch = new ResizeObserver(() => { if (stage.clientWidth !== W || stage.clientHeight !== H) draw(); });
  watch.observe(stage);
  Promise.all([document.fonts.load("600 40px Sora"), document.fonts.ready]).then(() => { if (choice) draw(); }, () => {});
  return {
    show(next, years) { choice = next; if (years !== undefined) range = years; draw(); },
    years(next) { range = next; draw(); },
    point(i) { for (const [k, a] of cards) a.classList.toggle("on", k === i); },
    zoom() {},
    play(on) { playing = on; if (on && stale) draw(); },
    redraw() { if (choice) answer(); },
    close() { playing = false; drawing++; watch.disconnect(); line.remove(); shelf.remove(); },
  };
}
