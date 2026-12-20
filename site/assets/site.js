// Atlas's site (site/README.md): the files marked late, and the language
// chosen before boreale-site's. The page chrome (the aurora, the header's
// links on a phone, the cards' glow, the sections' reveal), the header's two
// menus and the language chosen are boreale-site's (chrome.js, boreale.js,
// lang.js).
'use strict';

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

// The "Use it" section: each code block gets a copy button, and the four
// examples (`.try`, all in view without this script) become tabs.
(function () {
  const use = document.getElementById("use");
  if (!use) return;
  const label = (use.querySelector("[data-copy]") || {}).dataset || {};
  const copy = label.copy || "Copy", copied = label.copied || "Copied";

  for (const pre of use.querySelectorAll("pre")) {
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
      const text = code.textContent;
      try {
        await navigator.clipboard.writeText(text);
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

  const box = use.querySelector(".try[data-try]");
  if (!box) return;
  const panels = [...box.querySelectorAll("figure")];
  const list = document.createElement("div");
  list.className = "tabs";
  list.setAttribute("role", "tablist");
  list.setAttribute("aria-label", box.dataset.tabs || "");
  const tabs = panels.map((panel, i) => {
    const tab = document.createElement("button");
    tab.type = "button";
    tab.setAttribute("role", "tab");
    tab.id = "tab-" + panel.id;
    tab.setAttribute("aria-controls", panel.id);
    tab.textContent = panel.querySelector("figcaption").textContent;
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-labelledby", tab.id);
    panel.querySelector("figcaption").hidden = true;
    tab.addEventListener("click", () => show(i, false));
    tab.addEventListener("keydown", (e) => {
      const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: panels.length - 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      show((to + panels.length) % panels.length, true);
    });
    list.append(tab);
    return tab;
  });
  function show(n, focus) {
    panels.forEach((panel, i) => {
      panel.hidden = i !== n;
      tabs[i].setAttribute("aria-selected", String(i === n));
      tabs[i].tabIndex = i === n ? 0 : -1;
    });
    if (focus) tabs[n].focus();
    try { localStorage.setItem("atlas-use-tab", panels[n].id); } catch (e) { /* storage refused */ }
  }
  box.prepend(list);
  let first = 0;
  try { first = Math.max(0, panels.findIndex((p) => p.id === localStorage.getItem("atlas-use-tab"))); } catch (e) { /* none kept */ }
  show(first, false);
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
