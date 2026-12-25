// The words of the pages written once, in English (a game's page, the embedded card): in the visitor's language, the one
// chosen on the site or else the browser's (boreale-site's lang.js). `root`: the site's root, from the page. `always`: the
// English words too, for a page that has none written.
export async function pageWords(root, asked, always) {
  const site = window.boreale || { lang: null, browser: () => null };
  const wanted = asked || site.lang || site.browser() || "en-US";
  const folder = /^[a-z]{2}(-[a-zA-Z0-9]{2,4})?$/.test(wanted) ? wanted : "en-US";
  let words = {}, lang = "en-US";
  if (always || !["en-US", "en"].includes(folder)) {
    try {
      const r = await fetch(`${root}g/i18n/${/^en/i.test(folder) ? "en-US" : folder.toLowerCase()}.json`);
      if (r.ok) { words = await r.json(); lang = /^en/i.test(folder) ? "en-US" : folder; }
    } catch (e) { /* the page stays in English */ }
  }
  const tag = { "zh-hans": "zh-Hans", "zh-hant": "zh-Hant", "fr-ca": "fr-CA", "pt-br": "pt-BR", pt: "pt-PT" }[lang.toLowerCase()] || lang;
  // A day, a month or a year ("2011-04-18", "2011-04", "2011") as far as it is known.
  const date = (iso) => {
    const n = iso.split("-").length, style = [{ year: "numeric" }, { year: "numeric", month: "short" }, { dateStyle: "medium" }][n - 1];
    return new Intl.DateTimeFormat(tag, { ...style, timeZone: "UTC" }).format(new Date(`${iso}${"-01".repeat(3 - n)}T00:00:00Z`));
  };
  return { tag, folder: lang === "en-US" ? "" : `${lang.toLowerCase()}/`, words, date,
    say: (key, values, english = "") => Object.entries(values || {}).reduce((s, [k, v]) => s.split(`{${k}}`).join(v), words[key] || english) };
}
