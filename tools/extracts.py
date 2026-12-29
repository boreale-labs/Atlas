"""The first lines of a game's Wikipedia page, for its sheet (site/README.md): a few hundred characters of the
page's introduction, as MediaWiki's API gives it (`prop=extracts`), BATCH pages a request, in English and French. The text is Wikipedia's (CC BY-SA 4.0): the sheet says so and links to the page.

    sources/wikipedia/extracts.json   {"items": {qid: {lang: text}}}
    platforms/switch/summaries.json   {"games": {title id: {lang: {"text", "url"}}}} (and switch2/, by game id)

The Switch's and the Switch 2's games are asked first (their summaries are published for the consoles' apps),
then the others most-translated first (a game on many Wikipedias is a known one), WEEKLY at a time, the ones
not known yet first; the extracts already known are kept (a page's first lines rarely change).
Python's standard library only.
"""
import re
import time
import urllib.parse

import wdfacts


LANGS = ("en", "fr")
WEEKLY = 6000          # pages asked in a run, at most
BATCH = 20             # pages a request (the API gives no more introductions at once)
LIMIT = 420            # characters kept
SECONDS = 900          # a run's time for the requests
API = "https://{lang}.wikipedia.org/w/api.php?{query}"
PAGE = "https://{lang}.wikipedia.org/wiki/{title}"
# What the published summaries say of themselves (CC BY-SA asks for the credit, the licence and the page).
SOURCE = "Wikipedia (en and fr: the introductions of the games' own pages)"
LICENCE = "CC-BY-SA-4.0 (Wikipedia)"
SENTENCE = re.compile(r"(?<=[.!?。])\s+(?=[A-ZÀ-ÖØ-Þ0-9«“\"'])")


def ranked(pages):
    """[qid] of the games with a page in LANGS, the most translated first; `pages`: {qid: {lang: title}}."""
    return sorted((q for q, p in pages.items() if any(l in p for l in LANGS)), key=lambda q: (-len(pages[q]), int(q[1:])))


def trim(text):
    """A summary's first sentences within LIMIT characters ('' for one too short to say anything)."""
    text = " ".join(str(text or "").split())
    if len(text) <= LIMIT:
        return text if len(text) >= 40 else ""
    out = ""
    for sentence in SENTENCE.split(text):
        if out and len(out) + len(sentence) + 1 > LIMIT:
            break
        out = f"{out} {sentence}".strip()
    return out[:LIMIT].rstrip() + ("…" if len(out) > LIMIT else "")


def url_of(lang, titles_):
    return API.format(lang=lang, query=urllib.parse.urlencode({
        "action": "query", "format": "json", "formatversion": 2, "prop": "extracts|pageprops", "exintro": 1,
        "explaintext": 1, "exlimit": BATCH, "ppprop": "disambiguation", "redirects": 1, "titles": "|".join(titles_)}))


def read(answer, titles_):
    """{asked title: extract} of an answer to url_of(), for the pages that are articles: a missing page, a
    disambiguation one or one too short to say anything has none."""
    query = answer.get("query") if isinstance(answer, dict) else None
    if not isinstance(query, dict):
        return {}
    renamed = [{r["from"]: r["to"] for r in query.get(k) or ()} for k in ("normalized", "redirects")]
    pages = {p.get("title"): p for p in query.get("pages") or () if "disambiguation" not in (p.get("pageprops") or {})}
    out = {}
    for title in titles_:
        found = title
        for names in renamed:
            found = names.get(found, found)
        if text := trim((pages.get(found) or {}).get("extract")):
            out[title] = text
    return out


def titles(src):
    """{qid: {lang: page title}} of the games with a page in LANGS; `src(name)` reads sources/<name>."""
    out = {}
    for r in wdfacts.rows(src, "wikidata/facts-wiki.json"):
        if r.get("lang") in LANGS and r.get("v"):
            out.setdefault(r["qid"], {})[r["lang"]] = urllib.parse.unquote(r["v"])
    return out


def summaries(src):
    """{qid: {lang: {"text", "url"}}}: each extract with the address of the page it comes from. An extract
    whose page Wikidata no longer names is left out: it could not be credited."""
    pages, out = titles(src), {}
    for qid, texts in (src("wikipedia/extracts.json").get("items") or {}).items():
        for lang in LANGS:
            text, title = (texts or {}).get(lang), pages.get(qid, {}).get(lang)
            if isinstance(text, str) and text and title:
                url = PAGE.format(lang=lang, title=urllib.parse.quote(title.replace(" ", "_"), safe="()_,'"))
                out.setdefault(qid, {})[lang] = {"text": text, "url": url}
    return out


def collect(pages, kept, fetch, clock=time.monotonic, limit=WEEKLY, seconds=SECONDS, first=()):
    """{qid: {lang: text}}: the `kept` extracts and up to `limit` more pages of the games of `pages`
    ({qid: {lang: title}}), those with none yet first and, of those, the games of `first` before the others,
    within `seconds`. `fetch(url)` gives the JSON or None."""
    out = {q: dict(v) for q, v in kept.items() if isinstance(v, dict)}
    first = set(first)
    order = sorted(ranked(pages), key=lambda q: q not in first)      # stable: `first` ahead, each side as ranked
    wanted = [(q, lang, urllib.parse.unquote(pages[q][lang]))
              for q in [q for q in order if q not in out] + [q for q in order if q in out]
              for lang in LANGS if pages[q].get(lang) and lang not in out.get(q, {})][:limit]
    # A request is of one Wikipedia: each language's pages are cut in batches, then asked in the order of `wanted`.
    batches, filling = [], {}
    for qid, lang, title in wanted:
        if len(filling.get(lang, ())) in (0, BATCH):
            filling[lang] = []
            batches.append((lang, filling[lang]))
        filling[lang].append((qid, title))
    start = clock()
    for lang, batch in batches:
        if clock() - start > seconds:
            break
        asked = [title for _, title in batch]
        try:
            texts = read(fetch(url_of(lang, asked)), asked)
        except Exception:       # a request that is not answered is left for the next run
            continue
        for qid, title in batch:
            if title in texts:
                out.setdefault(qid, {})[lang] = texts[title]
    return out
