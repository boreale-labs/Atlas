// The page not found, at the address of a game (/g/Q279446/, or /g/steam/620/ as shared until 2026-12): one with no page of
// its own (tools/game_pages.py) has its sheet in the explorer, through open/. Loaded before lang.js, in the root's 404.html, which GitHub
// Pages serves at any address.
(function () {
  const root = document.documentElement, base = root.getAttribute("data-lost") || "/";
  const path = location.pathname;
  if (!path.startsWith(base)) return;
  const at = /^g\/(?:(Q\d+)|([a-z0-9-]+)\/([\w.-]+))\/?(?:index\.html)?$/.exec(path.slice(base.length));
  if (!at) return;
  root.removeAttribute("data-lost");    // lang.js then leaves the page alone
  let lang = null;
  try { lang = localStorage.getItem("boreale-lang"); } catch (e) { /* storage refused: English */ }
  const folder = /^[a-z]{2}(-[a-z0-9]{2,4})?$/.test(lang || "") && lang !== "en" ? `${lang}/` : "";
  // open/ knows the browser's language too.
  location.replace(`${base}${folder}${at[1] ? `open/?wikidata=${at[1]}` : `explore/#${at[2]}/game/${at[3]}`}`);
})();
