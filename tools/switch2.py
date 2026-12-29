"""Nintendo Switch 2 title ids, for the readers that know a game by the id of
its package (a console's apps, Lantern Bridge): platforms/switch/ carries them
beside the Switch's.

- A game of the Switch 2 alone has a 0400…000 id, in titledb as in its package.
- titledb lists a "Nintendo Switch 2 Edition" under the Switch game's 0100…000
  id, while its package is 0400…001 with the same digits in the middle
  (0100E95004038000 and 0400E95004038001). editions.json ties the second to
  the first. Seen on three games, not documented by anyone.
- titledb gives no version of a 0400… id: the updates of an Edition are not
  known.

What is known of a Switch 2 game is in platforms/switch2/ (tools/consoles.py),
by Wikidata item: a title id finds its sheet by Wikidata's claim, else by a
name only one sheet has.
"""
import collections
import re
import unicodedata

import common

PREFIX = "04"
NATIVE = re.compile(r"^0400[0-9A-F]{9}000$")
BASE = re.compile(r"^0100[0-9A-F]{9}000$")
EDITION = re.compile(r"\s*[-–—:]?\s*nintendo switch\s*2 edition\b.*$", re.I)
MARKS = re.compile(r"[™®©]")
# What a Switch 2 sheet says that holds for its title id too (the day is titledb's, as every Switch game's).
COPIED = ("series", "developers", "publishers", "genres", "modes", "themes", "keywords", "perspectives",
          "critics", "igdb_rating", "igdb_cover", "igdb_art")


def ours(games):
    """`games` without the Switch 2's ids, for what counts or shows the Switch's own games."""
    return {tid: v for tid, v in games.items() if not tid.startswith(PREFIX)}


def key(name):
    """A name folded for comparing, without "Nintendo Switch 2 Edition" and what follows it."""
    name = EDITION.sub("", MARKS.sub("", name or ""))
    name = "".join(c for c in unicodedata.normalize("NFKD", name) if not unicodedata.combining(c))
    return re.sub(r"[\W_]+", " ", name.casefold()).strip()


def listed(src):
    """(title id, titledb's entry) of every game it names (no demo), the US list's first, then the British's and the
    Japanese's. titledb lists a Switch game and its Switch 2 Edition as two entries of one id."""
    for region in ("US", "GB", "JP"):
        for entry in (src(f"titledb/{region}.json").get("games") or {}).values():
            if common.clean_name(entry.get("name")) and entry.get("isDemo") not in (True, "True"):
                yield str(entry.get("id") or "").upper(), entry


def entries(src):
    """{title id: the first entry of each, as listed()}."""
    out = {}
    for tid, entry in listed(src):
        out.setdefault(tid, entry)
    return out


def native(titles):
    """{0400…000: entry}: the games of the Switch 2 alone."""
    return {tid: e for tid, e in titles.items() if NATIVE.match(tid)}


def upgrades(src):
    """{0400…001: (0100…000, entry)}: the Switch 2 Editions of Switch games."""
    out = {}
    for tid, e in listed(src):
        if BASE.match(tid) and EDITION.search(MARKS.sub("", e["name"])):
            out.setdefault("0400" + tid[4:13] + "001", (tid, e))
    return out


def by_name(sheets):
    """{key: QID} of the sheets whose name no other has."""
    found = collections.defaultdict(list)
    for qid, sheet in sheets.items():
        if key(sheet.get("name")):
            found[key(sheet["name"])].append(qid)
    return {k: q[0] for k, q in found.items() if len(q) == 1}


def claim(sheets, titles):
    """Gives the sheets the title ids of the Switch 2's own games that Wikidata does not give, by name."""
    claimed = {t for s in sheets.values() for t in s.get("title_ids") or ()}
    named = by_name(sheets)
    for tid, entry in sorted(native(titles).items()):
        qid = named.get(key(entry["name"]))
        if qid and tid not in claimed:
            sheets[qid]["title_ids"] = sorted([*sheets[qid].get("title_ids", []), tid])


def row(name, qid, sheet):
    """What platforms/switch/games.json says of a game from its Switch 2 sheet (`qid` None without one)."""
    out = {"name": name}
    if qid:
        out["qid"] = qid
        out.update({k: sheet[k] for k in COPIED if k in sheet})
    return out


def released(entry):
    """titledb's day of an entry (YYYYMMDD), None when it gives none."""
    try:
        return int(entry["releaseDate"])
    except (KeyError, TypeError, ValueError):
        return None


def edition_row(game, name, entry, qid, sheet):
    """What platforms/switch/games.json says of a Switch 2 Edition: its Switch game's entry (`game`, None without one),
    what its Switch 2 sheet says over it, and its own name and day, never the Switch game's day."""
    out = {**(game or {}), **row(name, qid, sheet or {})}
    out.pop("release", None)
    if day := released(entry):
        out["release"] = day
    return out
