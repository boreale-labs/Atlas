"""The explorer's sky: every game of every platform once, small enough to be
read whole by a phone. In parts, so the stars show before their names:

- x/sky.json (SKY_SCHEMA, `schema`): the stars, best known first, as columns.
    generated   the data's day
    games       how many, and `page`, how many a page of names holds
    epoch       the day the dates count from (1970-01-01)
    platforms   the platforms' ids, and the shops that are no folder of the data (platforms.SHOPS: `epic`,
                `msstore`, the Microsoft Store's games that run on a PC; `xbox` is then those that run on
                an Xbox; and `eaplay`, EA Play's games of the PC); genres: the genres' keys (tools/taxonomy.py)
    sets        {"platforms": [[numbers], …]}: the combinations there are,
                as numbers in the list above
    stars       {column: base64 of its values, one a game, little-endian}:
      day        int16   days since `epoch`; NO_DAY (-32768): no date, so no
                         place in the sky, only in the search and the list
      precision  uint8   0 to the day, 1 to the month, 2 to the year (`day` is
                         then the first of the month or of the year)
      renown     uint8   0..100, the best of its platforms
      trend      uint8   its rise this week in %, 255 at most, 0 for none
      platforms  uint16  its number in sets.platforms
    timed       how many have a time in x/sky/times.json; not there without IGDB's times (tools/playtime.py)
- x/sky/<page>.json: {"schema", "page", "games": [[ref, name, picture, beside], …]}, in
  the stars' order, PAGE a page. `beside`, where there is something: the names of its editions without its own
  (["Deluxe Edition"], for the search), or how many games it has, when it is a bundle. `ref` is "Q123" for a game with one sheet for
  all its platforms, else "<platform>/<id>"; `picture` as in the other lists
  (none when there is none).
- x/sky/genres.json: the stars' genres, read when one is asked for: {"schema", "generated", "sets": [[numbers in `genres`
  of x/sky.json], …], "stars": a column as those above, uint16, each star's number in `sets`}. They weigh half of what
  the stars do, and the first screen shows none.
- x/sky/places.json: the games of the sky's own places, named here so that
  opening one does not read ten pages: {"schema", "generated",
    "week": [[star, ref, name, picture, rise], …]  read RISE % more this week
             or above, the most first; "series": how many of them, at the
             head, are the first of their series (the others come after)
    "soon": [[star, ref, name, picture], …]        out on `generated` or later
    "on": {choice: [week, soon]}                   how many games each file of x/on/ has}
  `star` is the game's place in the stars' columns.
- x/on/<choice>.json: the same two places of one platform, shop or family ("family-<id>"), read when it is the one
  asked: what rises there may be far from the most risen of all, and a game out elsewhere for years is to come there.
  A row of `soon` says its day there (days since `epoch`, precision) when it is not its star's.

- x/sky/times.json: how long their story takes, read when a visitor asks for a length or opens their own games, so that
  the first screen does not wait for it: {"schema", "generated", and three lists with a value for each star that has a time:
    "after"    how many stars without one stand between it and the one before
    "length"   playtime.packed(): up to 60 tens of minutes, over it 10 hours and one more each; 255 at most
    "answers"  how many players say so, playtime.SOLID at most}

- x/releases.json: the releases by day, of the weeks around this one (tools/releases.py).
- x/sky/by/<kind>.json and x/sky/scores.json: what "Browse" sifts and sorts them by (tools/sift.py).

A game's editions, and its entries the links do not tie together, are one star:
the oldest date, all the platforms, the renown of the best known.

BUDGET holds the stars' weight as a phone downloads them (check_site.py).
"""
import array
import base64
import datetime
import gzip
import json
import os
import sys
from collections import Counter
from pathlib import Path

import platforms
import playtime
import releases
import sift
import taxonomy
from alike import fold, is_game, licence
from common import earliest

SKY_SCHEMA = 2          # 2: the genres have a file of their own
PAGE = 5000
EPOCH = datetime.date(1970, 1, 1)
NO_DAY = -32768
FIRST_YEAR, LAST_YEAR = 1950, 2050      # a date out of these is a mistake or a store's "no date"
GENRES = [key for letter, key, *_ in taxonomy.CONCEPTS if letter == "g"]
BUDGET = 260_000        # bytes, gzipped
RISE = 10               # %: under it a game is read as much as ever
WEEK = 300              # games


def day_of(text: str) -> tuple:
    """(days since EPOCH, precision) of "1986-09-13", "1986-09" or "1986"; (NO_DAY, 0) when it is no date."""
    parts = [int(x) for x in text.split("-") if x]
    try:
        day = datetime.date(*(parts + [1, 1])[:3])
    except (TypeError, ValueError):
        return NO_DAY, 0
    return ((day - EPOCH).days, 3 - len(parts)) if FIRST_YEAR <= day.year <= LAST_YEAR else (NO_DAY, 0)


def said(sheet: dict) -> list:
    """The dates a sheet gives, as "YYYY-MM-DD" or less: its day on the platform, its first release anywhere."""
    out = [sheet["first_release"]] if sheet.get("first_release") else []
    for key in ("release", "upcoming"):
        n = sheet.get(key)
        if isinstance(n, int) and FIRST_YEAR <= n // 10000 <= LAST_YEAR:
            text = f"{n // 10000}-{n // 100 % 100:02d}-{n % 100:02d}"
            out.append(text.replace("-00", ""))
    return out


def coming(sheet: dict) -> str:
    """The day a sheet's game is to come on its platform, "" when it is out or no date is known."""
    return next(iter(said({"upcoming": sheet.get("upcoming")})), "")


def shops(platform: str, sheet: dict) -> set:
    """Where a sheet puts its game: its platform, the Microsoft Store's on the PC, the Xbox or both, EA Play when
    it has the game on the PC, and Epic's store when the links name it."""
    out = {platform}
    if platform == "xbox" and sheet.get("devices"):
        out = {{"pc": "msstore"}.get(d, d) for d in sheet["devices"]}
    if "pc" in (sheet.get("eaplay") or ()):
        out.add("eaplay")
    return out | ({"epic"} if (sheet.get("links") or {}).get("epic") else set())


def elsewhere(group: list, sheets_of: dict) -> list:
    """[[place, kind, ref, name], …]: the platforms and the shops (shops()) a game is on by other entries than the first of
    its group (alike.Games), whose sheet has no word of them: another item's of Wikidata, or a store's no source ties to
    it. For each place, the entry that has the game's very name, else the best known; no demo nor soundtrack. The sheet
    of the first has them (`also`), so it names every platform its star does (tools/quality.py)."""
    lead, out = group[0], {}
    here = set().union(*(shops(p, sheets_of[p][gid]) for p, gid in lead.home.items()))
    for e in sorted((e for e in group[1:] if is_game(e.name)), key=lambda e: fold(e.name) != fold(lead.name)):
        for p, gid in e.home.items():
            for place in sorted(shops(p, sheets_of[p][gid]) - here):
                out.setdefault(place, [place, *e.ref, sheets_of[p][gid].get("name") or e.name])
    return [out[place] for place in sorted(out)]


def own_days(mine: list, sheets: list) -> dict:
    """{platform or shop: the day the game came or comes out there, "YYYY-MM-DD"}, the first of its entries' there."""
    out = {}
    for (platform, _), sheet in zip(mine, sheets):
        if day := releases.own_day(platform, sheet):
            for place in shops(platform, sheet):
                out[place] = min(day, out.get(place, day))
    return out


def stars(sheets_of: dict, editions_of: dict, games, beside=()) -> list:
    """[{ref, name, pic, date, renown, trend, platforms, genres, length, answers, traits, critics, atlas}], the best known first."""
    out = []
    for group in games.all:
        lead = group[0]
        mine = [(p, gid) for e in group for p, gid in e.home.items()]
        # An edition is on its game's star; one whose game is not in the group (another company's name) is no star.
        if all(gid in editions_of[p] for p, gid in mine) or not is_game(lead.name):
            continue
        sheets = [sheets_of[p][gid] for p, gid in mine]
        scores = [s["popular"] for s in sheets if s.get("popular")]
        if not scores and not any(s.get("upcoming") for s in sheets):
            continue                # as in the explorer's lists: a game nothing ranks and that is not to come
        times = next((t for p, gid in lead.home.items() if (t := sheets_of[p][gid].get("playtime"))), None)     # as its sheet says
        home = [sheets_of[p][gid] for p, gid in lead.home.items()]
        found = {g for s in sheets for g in taxonomy.with_parents((s.get("traits") or {}).get("genres") or ())}
        out.append({
            "ref": lead.ref[1] if lead.ref[0] == "u" else "/".join(lead.ref), "name": lead.name, "beside": (beside or {}).get(lead.ref) or "",
            "pic": "" if lead.ref[0] == "steam" else lead.pic,
            "date": earliest([d for s in sheets for d in said(s)]),
            "renown": max((s[0] for s in scores), default=0), "trend": max(0, max((s[1] for s in scores), default=0)),
            "length": playtime.packed(playtime.main_time(times)), "answers": min(playtime.SOLID, times[3]) if times and playtime.main_time(times) else 0,
            "days": own_days(mine, sheets),
            "coming": {on: day for (p, _), s in zip(mine, sheets) if (day := coming(s)) for on in shops(p, s)},
            "traits": {kind: {v for s in sheets for v in (s.get("traits") or {}).get(kind) or ()} for kind in sift.KINDS},
            "critics": int(sift.critics(home) + 0.5), "atlas": sift.score(home),
            "series": {x for x in (lead.series, licence(lead.name)) if len(x) > 3},
            "platforms": tuple(sorted({row[0] for row in elsewhere(group, sheets_of)}.union(*(shops(p, sheets_of[p][gid]) for p, gid in lead.home.items())))), "genres": tuple(g for g in GENRES if g in found)})
    # Those of one renown by their date: the dates then grow in order, and weigh half as much once gzipped.
    out.sort(key=lambda s: (-s["renown"], s["date"], s["name"], s["ref"]))
    return out


def column(kind: str, values) -> str:
    """The values as a base64 text of little-endian numbers (`kind`: array's type codes)."""
    out = array.array(kind, values)
    if sys.byteorder == "big":
        out.byteswap()
    return base64.b64encode(out.tobytes()).decode()


def numbered(names: list, values: list) -> tuple:
    """(the combinations there are, as numbers in `names`; the column of each star's): `values`, a star's names each."""
    sets, at = {}, {name: k for k, name in enumerate(names)}
    column_of = [sets.setdefault(tuple(sorted(at[v] for v in mine)), len(sets)) for mine in values]
    return [list(x) for x in sets], column("H", column_of)


def body(found: list, generated: str) -> dict:
    """x/sky.json of stars()."""
    count = Counter(p for s in found for p in s["platforms"])
    platforms = sorted(count, key=lambda p: (-count[p], p))
    days = [day_of(s["date"]) for s in found]
    sets, on = numbered(platforms, [s["platforms"] for s in found])
    columns = {
        "day": column("h", [d for d, _ in days]), "precision": column("B", [p for _, p in days]),
        "renown": column("B", [s["renown"] for s in found]), "trend": column("B", [min(255, s["trend"]) for s in found]), "platforms": on}
    timed = sum(1 for s in found if s["length"])
    return {"schema": SKY_SCHEMA, "generated": generated, "games": len(found), "page": PAGE, **({"timed": timed} if timed else {}), "epoch": EPOCH.isoformat(),
            "platforms": platforms, "genres": GENRES, "sets": {"platforms": sets}, "stars": columns}


def genres(found: list, generated: str) -> dict:
    """x/sky/genres.json of stars()."""
    sets, of = numbered(GENRES, [s["genres"] for s in found])
    return {"schema": SKY_SCHEMA, "generated": generated, "sets": sets, "stars": of}


def times(found: list, generated: str) -> dict:
    """x/sky/times.json of stars()."""
    at = [i for i, s in enumerate(found) if s["length"]]
    return {"schema": SKY_SCHEMA, "generated": generated, "after": [i - before - 1 for before, i in zip([-1, *at], at)],
            "length": [found[i]["length"] for i in at], "answers": [found[i]["answers"] for i in at]}


def tally(sky: dict, families) -> dict:
    """{platform, shop or "family:<id>": its games, each once} of x/sky.json, for the names of the pages' menus."""
    values = array.array("H", base64.b64decode(sky["stars"]["platforms"]))
    if sys.byteorder == "big":
        values.byteswap()
    out = {}
    for number, games in Counter(values).items():
        mine = {sky["platforms"][k] for k in sky["sets"]["platforms"][number]}
        for name in mine | {f"family:{f}" for f, _, ids in families if mine & set(ids)}:
            out[name] = out.get(name, 0) + games
    return out


def places(found: list, generated: str, on=None) -> dict:
    """x/sky/places.json of stars(): the week's games, a series' first before all its others, and the ones to come. `on`:
    the platforms of one x/on/ file, the date of each game then its own there."""
    pool = [i for i, s in enumerate(found) if not on or on.intersection(s["platforms"])]

    def row(i, *more):
        s = found[i]
        return [i, s["ref"], s["name"], s["pic"], *more]
    rising = sorted((i for i in pool if found[i]["trend"] >= RISE), key=lambda i: -found[i]["trend"])[:WEEK]
    first, others, seen = [], [], set()
    for i in rising:
        (others if seen & found[i]["series"] else first).append(i)
        seen |= found[i]["series"]

    # A date known to the month or the year alone is to come when that month or year is: "2026" may be out already.
    def ahead(date):
        return bool(date) and (date >= generated if len(date) == 10 else date > generated[:len(date)])
    soon = []
    for i in pool:
        s = found[i]
        day = earliest([d for p, d in s["coming"].items() if p in on and ahead(d)]) if on else ""
        if ahead(s["date"]) or day:
            soon.append(row(i, *(day_of(day) if day and not ahead(s["date"]) else ())))
    return {"schema": SKY_SCHEMA, "generated": generated, "series": len(first),
            "week": [row(i, found[i]["trend"]) for i in first + others], "soon": soon}


def build(out_dir: str, sheets_of: dict, editions_of: dict, games, generated: str, beside=None) -> list:
    """Writes the files, returns stars(). `beside`: {an entry's ref: its editions' labels, or how many games it has, a bundle}."""
    found = stars(sheets_of, editions_of, games, beside or {})
    for folder in ("sky", "on"):
        os.makedirs(os.path.join(out_dir, "x", folder), exist_ok=True)

    def write(name, content):
        with open(os.path.join(out_dir, "x", name), "w", encoding="utf-8") as f:
            json.dump(content, f, ensure_ascii=False, separators=(",", ":"))

    def row(s):
        return [s["ref"], s["name"], *([s["pic"]] if s["pic"] or s["beside"] else []), *([s["beside"]] if s["beside"] else [])]
    write("sky.json", body(found, generated))
    write("sky/genres.json", genres(found, generated))
    sift.build(os.path.join(out_dir, "x", "sky"), found, generated, numbered, column)
    for n in range(0, len(found), PAGE):
        write(f"sky/{n // PAGE}.json", {"schema": SKY_SCHEMA, "page": n // PAGE, "games": [
            row(s) for s in found[n:n + PAGE]]})
    write("releases.json", releases.body(found, generated))
    if any(s["length"] for s in found):
        write("sky/times.json", times(found, generated))
    lit = sorted({p for s in found for p in s["platforms"]})
    per = {name: places(found, generated, on) for name, on in [(p, {p}) for p in lit]
           + [(f"family-{f}", set(ids)) for f, _, ids in platforms.FAMILIES if set(ids) & set(lit)]}
    for name, one in per.items():
        write(f"on/{name}.json", one)
    write("sky/places.json", {**places(found, generated), "on": {k: [len(v["week"]), len(v["soon"])] for k, v in per.items()}})
    return found


def errors(site) -> list:
    """What is wrong with a built site's sky (check_site.py): its columns and pages do not hold every game once, a
    star of no platform or genre there is, or the stars are heavier than BUDGET."""
    path = os.path.join(site, "x", "sky.json")
    try:
        with open(path, "rb") as f:
            raw = f.read()
        sky, out = json.loads(raw), []
        weight = len(gzip.compress(raw, 6))
        if weight > BUDGET:
            out.append(f"x/sky.json: {weight} bytes gzipped, more than {BUDGET}")
        with open(os.path.join(site, "x", "sky", "genres.json"), encoding="utf-8") as f:
            kinds = json.load(f)
        sets = {"platforms": sky["sets"]["platforms"], "genres": kinds["sets"]}
        for name, kind in (("day", "h"), ("precision", "B"), ("renown", "B"), ("trend", "B"), ("platforms", "H"), ("genres", "H")):
            values = array.array(kind, base64.b64decode(kinds["stars"] if name == "genres" else sky["stars"][name]))
            if sys.byteorder == "big":
                values.byteswap()
            if len(values) != sky["games"]:
                out.append(f"x/sky.json: {len(values)} values of {name}, not {sky['games']}")
            if name in sets and values and max(values) >= len(sets[name]):
                out.append(f"x/sky.json: a star of {name} that are not there")
        for name, found in sets.items():
            if any(not 0 <= n < len(sky[name]) for numbers in found for n in numbers):
                out.append(f"x/sky.json: a set of {name} points at nothing")
        if sky.get("timed"):
            with open(os.path.join(site, "x", "sky", "times.json"), encoding="utf-8") as f:
                timed = json.load(f)
            after, *said = (timed[k] for k in ("after", "length", "answers"))
            if {len(after), *map(len, said)} != {sky["timed"]} or min(after) < 0 or sum(after) + len(after) > sky["games"] or not all(map(all, said)):
                out.append(f"x/sky/times.json: its lists are not {sky['timed']} stars' times")
        out += sift.errors(Path(site, "x", "sky"), sky["games"])
        refs = []
        for n in range(-(-sky["games"] // sky["page"])):
            with open(os.path.join(site, "x", "sky", f"{n}.json"), encoding="utf-8") as f:
                refs += [row[0] for row in json.load(f)["games"]]
        if len(refs) != sky["games"] or len(set(refs)) != len(refs):
            out.append(f"x/sky/: {len(refs)} games, {len(set(refs))} of them once, not {sky['games']}")
        with open(os.path.join(site, "x", "sky", "places.json"), encoding="utf-8") as f:
            lists = {"sky/places.json": json.load(f)}
        for name in sorted(os.listdir(os.path.join(site, "x", "on"))):
            with open(os.path.join(site, "x", "on", name), encoding="utf-8") as f:
                lists[f"on/{name}"] = json.load(f)
        out += [f"x/{name}: a game that is not the star it says" for name, named in lists.items()
                if any(refs[i:i + 1] != [ref] for i, ref, *_ in named["week"] + named["soon"])]
        return out + releases.errors(site, refs)
    except (OSError, ValueError, KeyError, TypeError) as error:
        return [f"x/sky.json: {type(error).__name__}: {error}"]
