// The scene at the head of every screen of the explorer: the look the visitor chose (skylooks.js), over the whole first
// page or as a band above a list, the figures, the games to play. The same one goes from a screen to the next: only what
// it lights changes. The screen in front says what (`onStage`):
//   found()    the games lit, as choose() gives them (skydata.js), dressed for the scene (sky.js, "What every scene is")
//   range()    the years looked at, or null
//   asked()    { platform, q }: what a game's line says first (starrow.js)
//   says       the words' look says what is asked there, as a sentence; else its title stands alone
//   relook()   another look was chosen: the texts that go with it
// and for the first page, whose scene is travelled through: moved(range), platform(p), links(), rows().
import { $, MOTION, el, icon, t } from "./core.js";
import { pick } from "./filterbar.js";
import { LOOKS, allIn, keepLook, lookNow } from "./skylooks.js";
import { lookRows, openPick, pickBox } from "./skypick.js";
import { namesFor, sky } from "./skydata.js";
import { aboutOf, coverOf, hrefOf, nameAt } from "./starrow.js";
import { depart, plainClick } from "./tiles.js";
import { go } from "./router.js";

const ground = $("ks-stage"), peekBox = $("ks-peek"), pause = $("ks-pause"), findBox = $("ks-panel");
export const NARROW = window.matchMedia("(max-width: 56.1875em)");
let inFront = null, scene = null, opening = null, onScreen = true, peeked = -1;
const inBand = () => document.body.classList.contains("x-band");

/* ---- A game's card beside its star; at the foot of the sky for a finger, which presses it to open the game. */
export function peek(i, x, y, touch) {
  if (i === peeked && i >= 0) return;
  peeked = i;
  peekBox.hidden = i < 0;
  if (i < 0) return;
  const draw = () => {
    if (peeked !== i || sky.names[i] === undefined) return;
    const about = aboutOf(i, inFront.asked());
    peekBox.href = hrefOf(i);
    peekBox.setAttribute("aria-label", `${sky.names[i]}, ${about}`);
    peekBox.replaceChildren(coverOf(i), el("span", { class: "ks-t" }, el("span", { class: "name", text: sky.names[i] }), el("small", { text: about })), el("span", { class: "ks-n", text: String(sky.stars.renown[i]) }));
    peekBox.classList.toggle("touch", touch);
    if (touch) return;
    const w = peekBox.offsetWidth, h = peekBox.offsetHeight, free = host.free();
    peekBox.style.setProperty("--x", `${Math.round(x + 18 + w > free.right + 24 ? x - 18 - w : x + 18)}px`);
    peekBox.style.setProperty("--y", `${Math.round(Math.max(76, y - h / 2))}px`);
  };
  peekBox.hidden = sky.names[i] === undefined;
  draw();
  if (peekBox.hidden) namesFor([i]).then(() => { if (peeked === i) { peekBox.hidden = false; draw(); } }, () => {});
}
const host = {
  // The part of the scene nothing lies on: left of the list on a wide screen, under the count; right of the title in a band.
  free() {
    const r = ground.getBoundingClientRect(), say = $("ks-say").getBoundingClientRect(), wide = !NARROW.matches;
    if (inBand()) return { left: Math.round(r.width * (wide ? 0.36 : 0.46)), right: r.width - (wide ? parseFloat(getComputedStyle($("ks-say")).paddingRight) : 16), top: wide ? 84 : 60 };
    const side = findBox.getBoundingClientRect();
    return { left: wide ? say.left - r.left : 16, right: wide ? side.left - r.left - 36 : r.width - 16, top: wide ? Math.max(say.bottom - r.top + 28, r.height * 0.25) : say.bottom - r.top + 16 };
  },
  // A band is a picture: no names nor years on it, nothing to travel through, and it moves only when what it lights does.
  quiet: inBand,
  paused: () => inBand() || pause.classList.contains("paused"),
  moved(range) { if (!inBand()) inFront.moved(range); },
  peek,
  platform(p) { if (!inBand()) inFront.platform(p); },
  pick,
  // A game to stand in the scene: its cover, its name, and what a press on its row does.
  card(i) {
    const a = el("a", { class: "ks-card", href: hrefOf(i), tabindex: "-1", "data-i": String(i) }, coverOf(i), el("span", { class: "ks-mirror" }, coverOf(i)),
      el("span", { class: "ks-t" }, el("span", { class: "name", text: nameAt(i) }), el("small", { text: aboutOf(i, inFront.asked()).split(" · ")[0] })));
    a.addEventListener("click", (e) => { if (plainClick(e, a)) depart(inFront.links(), a.querySelector(".g-cov"), inFront.rows()); });
    return a;
  },
  open(i) {
    peek(i, 0, 0, false);
    const all = inFront.links();
    if (sky.names[i] === undefined) return;
    depart(all.some((a) => +a.dataset.i === i) ? all : [peekBox], peekBox.querySelector(".g-cov"), inFront.rows());
    go(hrefOf(i));
  },
};
peekBox.addEventListener("click", (e) => { if (plainClick(e, peekBox)) depart([peekBox], peekBox.querySelector(".g-cov"), inFront.rows()); });

/* ---- The scene: opened when the screen asks, told what it lights. */
export function openScene() {
  const name = lookNow();
  opening = opening || LOOKS[name].open().then((m) => {
    if (name !== lookNow()) return;          // another was chosen while this one was read
    scene = m.openScene(ground, host);
    // The scene is built, then it starts: two short tasks rather than one, so that the list answers in between.
    const mine = scene;
    setTimeout(() => {
      if (scene !== mine) return;
      ground.classList.add("live");
      namePause();
      playNow();
      light();
    });
  }, () => { opening = null; ground.classList.remove("said"); });
}
// The games of the screen in front. `range`: the years to go to; undefined, the scene keeps its own.
export function light(range = inFront.range()) { if (scene && inFront) scene.show(inFront.found(), range); }
export const goYears = (range) => { if (scene) scene.years(range); };
export const point = (i) => { if (scene) scene.point(i); };
export const redraw = () => { if (scene) scene.redraw(); };
// A screen takes the scene, which stays as it is until it is told what to light; null leaves it at rest (a game's sheet).
export function onStage(next) {
  inFront = next || inFront;
  peek(-1);
  point(-1);
  resting = !next;
  sayStage();
  playNow();
}
let resting = true;
const playNow = () => { if (scene) scene.play(!resting && onScreen && !document.hidden); };
function namePause() {
  const top = document.querySelector(".top"), text = top && (pause.classList.contains("paused") ? top.dataset.play : top.dataset.pause);
  if (text) { pause.setAttribute("aria-label", text); pause.title = text; }
  pause.hidden = !MOTION.matches || !scene || !!LOOKS[lookNow()].still;
}
pause.addEventListener("click", () => { pause.classList.toggle("paused"); namePause(); if (scene) scene.play(true); });
MOTION.addEventListener("change", namePause);
if ("IntersectionObserver" in window) new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; playNow(); }).observe(ground);
document.addEventListener("visibilitychange", playNow);
$("ks-in").addEventListener("click", () => { if (scene) scene.zoom(0.5); });
$("ks-out").addEventListener("click", () => { if (scene) scene.zoom(2); });

/* ---- The look: its words, its button, the list of them. The page is built with the sky's. */
export const saysAsked = () => !!(LOOKS[lookNow()].asks && inFront && inFront.says);
function sayStage() {
  const l = LOOKS[lookNow()];
  ground.classList.toggle("said", saysAsked());
  ground.tabIndex = l.still || inBand() ? -1 : 0;
}
function sayLook() {
  const name = lookNow(), l = LOOKS[name], b = $("ks-look");
  ground.dataset.look = name;
  ground.setAttribute("aria-label", t(l.stage));
  b.setAttribute("aria-label", `${t("x_look")}: ${t(`x_look_${name}`)}`);
  b.replaceChildren(icon(`i-ui-${l.icon}`), el("span", { text: t(`x_look_${name}`) }));
  for (const a of document.querySelectorAll("[data-place=all] span")) a.textContent = allIn();
  sayStage();
}
// Another look over the same games: what was asked, the list and the address stay.
function setLook(name) {
  if (name === lookNow()) return;
  const there = !!opening;
  keepLook(name);
  sayLook();
  if (inFront) inFront.relook();
  peek(-1);
  if (scene) scene.close();
  scene = opening = null;
  ground.classList.remove("live");
  if (there) openScene();
}
$("ks-look").addEventListener("click", () => {
  const b = $("ks-look"), list = el("ul", {}), dialog = pickBox(b, [list]);
  list.append(...lookRows((name) => { dialog.close(); setLook(name); }));
  openPick(dialog, b, findBox, true);
  if (NARROW.matches) list.querySelector("[aria-pressed='true']").focus();
});
sayLook();
