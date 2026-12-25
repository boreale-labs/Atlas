"""What must stay true of the games a visitor meets on the built site (tools/check_site.py runs it):

- a name is only a name: no markup, no entity, no character no one sees (common.clean_name());
- a list, the browse view and the sky show games: each with its name, none a demo nor a soundtrack on the platforms of
  today's stores (alike.is_game());
- what stands beside a game (its editions, its bundles, its remakes) has a clean name, once each, real days and an address
  that opens;
- a series has a clean name, and games only, each once, with real days (tools/series.py);
- a day is a day of the calendar, and no platform lists as just out a game from before it;
- a game's star in the sky, its sheet and its data name the same platforms, and a game of several platforms has one sheet;
- how long a game takes (tools/playtime.py) is on its sheet in the order of its kinds, said by someone, and in no file a
  reader takes for itself (g/<item>.json, s/<item>.json): IGDB's terms;
- a game has one entry a platform on its sheet, and its pictures' names read back (tech.unpacked()).

A sheet may have no name, where no source has one: past NAMELESS of them a platform's names are missing (a source that
failed, a file the collection no longer writes), and the run says so without failing, the site being as good as its data.
"""
import array
import base64
import json
import re
import sys

import alike
import common
import game_pages
import playtime
import sky
import tech
from editions import MODERN
from named import errors as names_errors

NAMELESS = 1500         # sheets without a name: every platform together has some 800
SHOWN = 8               # examples an error names
_SLUG = re.compile(r"^[a-z0-9-]*$")
_PICTURE = re.compile(r"^(?!~)[\w./-]+$")


def _json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def day_error(day) -> bool:
    """Whether `day` (YYYYMMDD, its month or day 0 where unknown) is none of the calendar."""
    if not isinstance(day, int) or not day:
        return bool(day)
    if day % 100 == 0:
        return not (19500000 <= day < 21010000 and day // 100 % 100 <= 12)
    return not game_pages.real(day)


def time_error(times) -> bool:
    """Whether a sheet's times to finish are none: [story, with extras, everything, players, IGDB's slug]."""
    if not isinstance(times, list) or len(times) != 5 or not all(isinstance(n, int) and n >= 0 for n in times[:4]) or not _SLUG.match(str(times[4])):
        return True
    said = [n for n in times[:3] if n]
    return not said or said != sorted(said) or not times[3] or any(n * 60 > most for n, most in zip(times, playtime.LONGEST))


def _said(where: str, found: list) -> list:
    return [f"{where}: {len(found)}, such as {', '.join(map(str, found[:SHOWN]))}"] if found else []


def shelf_errors(where: str, shelves: dict, there) -> list:
    """What is wrong in the shelves (tools/shelf.py) of the sheets, {game: shelf}; `there(link)`: whether a link opens."""
    unclean, twice, days, lost = [], [], [], []
    for game, shelf in shelves.items():
        for key, rows in shelf.items():
            names = [r["name"] for r in rows]
            twice += [f"{game} {n!r}" for n in sorted(set(names)) if names.count(n) > 1 and key in ("editions", "bundles")]
            for r in rows:
                shops = r.get("on") or []
                said = [r["name"], *([r["label"]] if "label" in r else []), *(a for o in shops for a in o.get("adds") or ())]
                unclean += [f"{game} {n!r}" for n in said if not n or common.clean_name(n, None) != n]
                days += [f"{game} {o['release']}" for o in shops if o.get("release") and day_error(int((o["release"].replace("-", "") + "0000")[:8]))]
                lost += [f"{game} {x.get('platform', '')}/{x['id']}" for x in (r, *shops) if x.get("id") and not there(x)]
    return (_said(f"{where}: beside a game, names that hold more than a name", unclean) + _said(f"{where}: twice beside a game", twice)
            + _said(f"{where}: beside a game, days that are none", days) + _said(f"{where}: beside a game, links to no sheet", lost))


def shelves_errors(site) -> list:
    """shelf_errors() of every sheet of the site."""
    sheets = {f.parent.name: {} for f in site.glob("x/*/lists.json")}
    for p, mine in sheets.items():
        for f in (site / "x" / p / "g").glob("*.json"):
            mine.update({g: s.get("shelf") for g, s in _json(f).items()})
    whole = {i: s.get("shelf") for f in (site / "x" / "u").glob("[0-9]*.json") for i, s in _json(f).items()}

    def there(x) -> bool:
        return x["id"] in (sheets.get(x["platform"], ()) if x.get("platform") else whole)
    return [e for where, mine in (("x/u", whole), *((f"x/{p}", m) for p, m in sorted(sheets.items()))) for e in shelf_errors(where, {g: s for g, s in mine.items() if s}, there)]


def series_errors(folder) -> list:
    """What is wrong in the series' files (s/<item>.json, tools/series.py)."""
    unclean, things, twice, days = [], [], [], []
    for path in sorted(folder.glob("Q*.json")):
        body = _json(path)
        names = [g["name"] for g in body["games"]]
        unclean += [f"{body['name']} {n!r}" for n in (body["name"], *names) if common.clean_name(n, None) != n]
        things += [f"{body['name']} {n!r}" for n in names if not alike.is_game(n)]
        told = [(n, g.get("released", "")[:4]) for n, g in zip(names, body["games"])]
        twice += [f"{body['name']} {t[0]!r}" for t in sorted(set(told), key=str) if told.count(t) > 1]
        days += [f"{body['name']} {g['released']}" for g in body["games"] if g.get("released") and day_error(int((g["released"].replace("-", "") + "0000")[:8]))]
    return (_said("s: names that hold more than a name", unclean) + _said("s: not games", things) + _said("s: twice in a series", twice)
            + _said("s: days that are none", days))


def platform_errors(folder) -> tuple:
    """(what is wrong in x/<platform>/, its sheets without a name)."""
    platform, out, times, nameless = folder.name, [], [], 0
    names = [r for f in ("names.json", "more.json") if (folder / f).is_file() for r in _json(folder / f)]
    lists = _json(folder / "lists.json")
    shown = {f"the list {k}": lists.get(k) or [] for k in ("popular", "trending", "upcoming", "recent")}
    shown["the browse view"] = [r for f in sorted((folder / "browse").glob("*.json")) for r in _json(f)["games"]]
    out += _said(f"x/{platform}: names that hold more than a name", [f"{r[0]} {r[1]!r}" for r in names if not r[1] or common.clean_name(r[1], None) != r[1]])
    for where, rows in shown.items():
        out += _said(f"x/{platform}: games without a name in {where}", [r[0] for r in rows if not r[1]])
        if platform in MODERN:
            out += _said(f"x/{platform}: no game, in {where}", [f"{r[0]} {r[1]!r}" for r in rows if r[1] and not alike.is_game(r[1])])
        ids = [r[0] for r in rows]
        out += _said(f"x/{platform}: games twice in {where}", sorted({i for i in ids if ids.count(i) > 1}) if len(ids) < 1000 and len(set(ids)) < len(ids)
                     else [f"{len(ids) - len(set(ids))} rows"] if len(set(ids)) < len(ids) else [])
    days = [(r[0], r[2]) for k in ("upcoming", "recent") for r in lists.get(k) or []]
    out += _said(f"x/{platform}: days that are none, or before the platform", [f"{g} {d}" for g, d in days if day_error(d) or d < game_pages.LAUNCH.get(platform, 0)])
    for f in (folder / "g").glob("*.json"):
        sheets = _json(f)
        nameless += sum(not s.get("name") and not s.get("unified") for s in sheets.values())
        times += [f"{g} {s['playtime']}" for g, s in sheets.items() if "playtime" in s and time_error(s["playtime"])]
    return out + _said(f"x/{platform}: times to finish that are none", times), nameless


def unified_errors(folder) -> tuple:
    """(what is wrong in x/u/, its sheets without a name)."""
    unclean, twice, days, pictures, times, nameless = [], [], [], [], [], 0
    for f in folder.glob("[0-9]*.json"):
        for item, sheet in _json(f).items():
            name, entries = sheet.get("name"), sheet["platforms"]
            nameless += not name
            if name and common.clean_name(name, None) != name:
                unclean.append(f"{item} {name!r}")
            if len({e["p"] for e in entries}) < len(entries):
                twice.append(item)
            if "playtime" in sheet and time_error(sheet["playtime"]):
                times.append(f"{item} {sheet['playtime']}")
            days += [f"{item} {e['p']} {e['release']}" for e in entries if day_error(e.get("release"))]
            for e in entries:
                img = (e.get("tech") or {}).get("img") or {}
                pictures += [f"{item} {n}" for n in (img.get("h"), img.get("v"), *(img.get("s") or ())) if n and not _PICTURE.match(tech.unpacked(n))]
    return (_said("x/u: names that hold more than a name", unclean) + _said("x/u: games with two entries on a platform", twice)
            + _said("x/u: days that are none", days) + _said("x/u: times to finish that are none", times)
            + _said("x/u: pictures whose name does not read back", pictures), nameless)


def open_errors(site) -> list:
    """The files a reader takes that hold a time to finish: it is on the pages alone."""
    return _said("times to finish in an open file", [f"{k}/{p.name}" for k in ("g", "s") for p in sorted((site / k).glob("*.json")) if '"playtime"' in p.read_text(encoding="utf-8")])


def _named(entries: list, sheet: dict) -> set:
    """Every platform and shop a sheet names its game on: its entries', its links', and its other versions'."""
    return {row[0] for row in sheet.get("also") or ()}.union(*(sky.shops(e["p"], {**e, "links": sheet.get("links")}) for e in entries))


def platforms_errors(site) -> list:
    """Where the sky's stars, the sheets and the games' data (g/) disagree on the platforms of a game."""
    if not (site / "x" / "sky.json").is_file():
        return []
    whole = {i: s for f in (site / "x" / "u").glob("[0-9]*.json") for i, s in _json(f).items()}
    named, first, apart, lost = {i: _named(s["platforms"], s) for i, s in whole.items()}, {}, [], []
    for lists in sorted(site.glob("x/*/lists.json")):
        p = lists.parent.name
        for f in (lists.parent / "g").glob("*.json"):
            for gid, s in _json(f).items():
                if s.get("unified"):
                    if not any(e["p"] == p for e in whole[s["qid"]]["platforms"]):
                        lost.append(f"{p}/{gid} {s['qid']}")
                    continue
                named[f"{p}/{gid}"] = _named([{**s, "p": p}], s)
                item = game_pages.item_of(p, gid, s)
                if item and not s.get("edition_of") and (item in whole or first.setdefault(item, p) != p):
                    apart.append(f"{item} {p}")
    stars = _json(site / "x" / "sky.json")
    sets = array.array("H", base64.b64decode(stars["stars"]["platforms"]))
    if sys.byteorder == "big":
        sets.byteswap()
    refs = [r[0] for n in range((stars["games"] + stars["page"] - 1) // stars["page"]) for r in _json(site / "x" / "sky" / f"{n}.json")["games"]]
    shown = [{stars["platforms"][k] for k in stars["sets"]["platforms"][n]} for n in sets]
    missing = [f"{ref} {'+'.join(sorted(on ^ named.get(ref, set())))}" for ref, on in zip(refs, shown) if on != named.get(ref)]
    whole_search = site / "x" / "all" / "names.json"
    data = names_errors(_json(whole_search), refs) if whole_search.is_file() else []
    for ref, on in zip(refs, shown):
        path = site / "g" / f"{ref.rpartition('/')[2]}.json"
        if path.is_file():
            body = _json(path)
            told = {p["id"] for p in body["platforms"]} | {o["platform"] for o in body.get("also_on") or ()} | ({"epic"} & body["ids"].keys())
            # (the Microsoft Store's PC and EA Play are facts of its `xbox` entry there)
            data += [f"{path.name} {'+'.join(sorted(gone))}"] if (gone := on - told - ({"msstore", "eaplay"} if "xbox" in told else set())) else []
    return (_said("x: games of several platforms with a sheet for one of them", apart) + _said("x/u: platforms that lead to a sheet without them", lost)
            + _said("x/sky: games whose sheet does not name the same platforms", missing) + _said("g: platforms the sky names and the data does not", data))


def check(site) -> tuple:
    """(errors, warnings) of a built site (a Path) with a data copy."""
    errors, nameless = unified_errors(site / "x" / "u")
    for lists in sorted(site.glob("x/*/lists.json")):
        if lists.parent.name != "all":
            found, count = platform_errors(lists.parent)
            errors += found
            nameless += count
    errors += shelves_errors(site) + series_errors(site / "s") + open_errors(site) + platforms_errors(site)
    return errors, [f"{nameless} sheets without a name, past {NAMELESS}: a platform's names are missing"] if nameless > NAMELESS else []
