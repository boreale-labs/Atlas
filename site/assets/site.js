// Atlas's site (site/README.md): the files marked late, and the language
// chosen before boreale-site's, the home page's search and its tabs. The
// header, its two menus and the language chosen are boreale-site's
// (chrome.js, boreale.js, lang.js).
'use strict';

// What the audience's count is told of the explorer beyond its address, which
// boreale-site's filter has cut before the "#" (borealeSeen(), umami.js): the
// screen shown, `#all/stats`, and on a game's sheet the game by its public id,
// `#game/Q42` or `#switch/game/0100...`. Never what follows them: a search, a
// quiz's code, a shared list. show.js calls for a count at each screen.
window.atlasSeen = function (kind, sent) {
  const screen = /^#(?:((?:[a-z0-9-]{2,16}\/)?game\/[\w.-]{1,40})|([a-z0-9-]{2,16}\/(?:home|trending|upcoming|favorites|browse|search|stats|compare|play|path|releases)))(?:[/?]|$)/.exec(location.hash);
  if (!screen || !/\/explore\/(\?|$)/.test(sent.url)) return sent;
  return Object.assign({}, sent, { url: `${sent.url}#${screen[1] || screen[2]}` });
};

// The project page's files: one made longer ago than its rhythm allows
// (data-age, in days: 2 for a daily file, 9 for a weekly one) is marked
// late. The site is built again after each run, so this only shows when the
// runs stop.
(function () {
  const today = Date.now();
  for (const t of document.querySelectorAll("time[data-age]")) {
    const made = Date.parse(t.getAttribute("datetime") + "T00:00:00Z");
    if (Number.isNaN(made)) continue;
    const days = Math.floor((today - made) / 86400000);
    let after = t;
    if (t.hasAttribute("data-ago") && days >= 0 && window.Intl && Intl.RelativeTimeFormat) {
      try {   // "3 days ago", in the page's language
        const ago = document.createElement("span");
        ago.className = "age";
        ago.textContent = new Intl.RelativeTimeFormat(document.documentElement.lang || "en", { numeric: "auto" }).format(-days, "day");
        t.after(ago);
        after = ago;
      } catch (e) { /* a language the browser lacks: the date alone */ }
    }
    if ((today - made) / 86400000 > Number(t.dataset.age)) {
      t.classList.add("late");
      const tag = document.createElement("span");
      tag.className = "late-tag";
      tag.textContent = t.dataset.late;
      after.after(tag);
    }
  }
})();

// Tabs, from what the page holds without this script: `tabs` (buttons or links, which become the tabs of `list`)
// and the panel each shows. `shown(i, chosen)` hears which one is, and whether the visitor chose it.
function tabbed(list, tabs, panels, first, shown) {
  list.setAttribute("role", "tablist");
  function show(n, chosen) {
    panels.forEach((panel, i) => {
      panel.hidden = i !== n;
      tabs[i].setAttribute("aria-selected", String(i === n));
      tabs[i].tabIndex = i === n ? 0 : -1;
    });
    shown(n, chosen);
  }
  tabs.forEach((tab, i) => {
    const panel = panels[i];
    tab.setAttribute("role", "tab");
    tab.id = "tab-" + panel.id;
    tab.setAttribute("aria-controls", panel.id);
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-labelledby", tab.id);
    tab.addEventListener("click", () => show(i, true));
    tab.addEventListener("keydown", (e) => {
      const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: panels.length - 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      const n = (to + panels.length) % panels.length;
      show(n, true);
      tabs[n].focus();
    });
  });
  show(first, false);
}

// The home page's search: what is typed, in the explorer, on every platform.
(function () {
  const form = document.querySelector(".finder");
  if (!form) return;
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const words = form.elements.q.value.trim();
    location.href = form.getAttribute("action") + (words ? "#all/search/" + encodeURIComponent(words) : "");
  });
})();

// The games' constellations: a game a tab. Its links, which lead to the
// games' sheets without this script, are buttons with it.
(function () {
  const list = document.querySelector(".choices");
  if (!list) return;
  const tabs = [...list.querySelectorAll("a")].map((link) => {
    const tab = document.createElement("button");
    tab.type = "button";
    tab.textContent = link.textContent;
    tab.dataset.panel = link.dataset.panel;
    link.replaceWith(tab);
    return tab;
  });
  list.setAttribute("aria-label", list.dataset.label);
  const panels = tabs.map((tab) => document.getElementById(tab.dataset.panel));
  tabbed(list, tabs, panels, 0, (n, chosen) => {
    if (!chosen) return;
    panels.forEach((panel, i) => panel.classList.toggle("drawn", i === n));
    tabs[n].scrollIntoView({ block: "nearest", inline: "nearest" });
  });
})();

// Code: each block gets a copy button, and the home page's four examples
// (`.try`, all in view without this script) become tabs.
(function () {
  const words = document.querySelector("[data-copy]");
  if (!words) return;
  const { copy, copied } = words.dataset;
  for (const pre of document.querySelectorAll("main pre")) {
    const wrap = document.createElement("div");
    wrap.className = "code";
    pre.before(wrap);
    wrap.append(pre);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "copy";
    button.textContent = copy;
    const code = pre.querySelector("code") || pre;
    button.addEventListener("click", async () => {
      window.borealeCount?.("copy", pre.closest("[id]")?.id);
      try {
        await navigator.clipboard.writeText(code.textContent);
      } catch (e) {   // no clipboard API (an old browser, an insecure page): select the text instead
        const range = document.createRange();
        range.selectNodeContents(code);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        try { document.execCommand("copy"); } catch (e2) { return; }
      }
      button.textContent = copied;
      button.classList.add("done");
      setTimeout(() => { button.textContent = copy; button.classList.remove("done"); }, 1800);
    });
    wrap.append(button);
  }

  const box = document.querySelector(".try[data-try]");
  if (!box) return;
  const panels = [...box.querySelectorAll("figure")];
  const list = document.createElement("div");
  list.className = "tabs";
  list.setAttribute("aria-label", box.dataset.tabs || "");
  const tabs = panels.map((panel) => {
    const tab = document.createElement("button"), name = panel.querySelector("figcaption");
    tab.type = "button";
    tab.textContent = name.textContent;
    name.hidden = true;
    list.append(tab);
    return tab;
  });
  box.prepend(list);
  let first = 0;
  try { first = Math.max(0, panels.findIndex((p) => p.id === localStorage.getItem("atlas-use-tab"))); } catch (e) { /* none kept */ }
  tabbed(list, tabs, panels, first, (n, chosen) => {
    if (!chosen) return;
    try { localStorage.setItem("atlas-use-tab", panels[n].id); } catch (e) { /* storage refused */ }
  });
})();

// The language a visitor chose before boreale-site's lang.js, which keeps it
// as "boreale-lang": the old "atlas-lang" moved there once, then removed.
// To delete after 2027-01-31 (workbench plans/atlas/suivi.md).
(function () {
  try {
    const old = localStorage.getItem("atlas-lang");
    if (old === null) return;
    if (localStorage.getItem("boreale-lang") === null) localStorage.setItem("boreale-lang", old);
    localStorage.removeItem("atlas-lang");
  } catch (e) { /* storage refused: nothing kept */ }
})();
