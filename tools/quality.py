"""What must stay true of the games a visitor meets on the built site (tools/check_site.py runs it):

- a name is only a name: no markup, no entity, no character no one sees (common.clean_name());
- a list, the browse view and the sky show games: each with its name, none a demo nor a soundtrack on the platforms of
  today's stores (alike.is_game());
- a day is a day of the calendar, and no platform lists as just out a game from before it;
- a game has one entry a platform on its sheet, and its pictures' names read back (tech.unpacked()).

A sheet may have no name, where no source has one: past NAMELESS of them a platform's names are missing (a source that
failed, a file the collection no longer writes), and the run says so without failing, the site being as good as its data.
"""
import json
import re

import alike
import common
import game_pages
import tech
from editions import MODERN

NAMELESS = 1500         # sheets without a name: every platform together has some 800
SHOWN = 8               # examples an error names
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


def _said(where: str, found: list) -> list:
    return [f"{where}: {len(found)}, such as {', '.join(map(str, found[:SHOWN]))}"] if found else []


def platform_errors(folder) -> tuple:
    """(what is wrong in x/<platform>/, its sheets without a name)."""
    platform, out, nameless = folder.name, [], 0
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
        nameless += sum(not s.get("name") and not s.get("unified") for s in _json(f).values())
    return out, nameless


def unified_errors(folder) -> tuple:
    """(what is wrong in x/u/, its sheets without a name)."""
    unclean, twice, days, pictures, nameless = [], [], [], [], 0
    for f in folder.glob("[0-9]*.json"):
        for item, sheet in _json(f).items():
            name, entries = sheet.get("name"), sheet["platforms"]
            nameless += not name
            if name and common.clean_name(name, None) != name:
                unclean.append(f"{item} {name!r}")
            if len({e["p"] for e in entries}) < len(entries):
                twice.append(item)
            days += [f"{item} {e['p']} {e['release']}" for e in entries if day_error(e.get("release"))]
            for e in entries:
                img = (e.get("tech") or {}).get("img") or {}
                pictures += [f"{item} {n}" for n in (img.get("h"), img.get("v"), *(img.get("s") or ())) if n and not _PICTURE.match(tech.unpacked(n))]
    return (_said("x/u: names that hold more than a name", unclean) + _said("x/u: games with two entries on a platform", twice)
            + _said("x/u: days that are none", days) + _said("x/u: pictures whose name does not read back", pictures), nameless)


def check(site) -> tuple:
    """(errors, warnings) of a built site (a Path) with a data copy."""
    errors, nameless = unified_errors(site / "x" / "u")
    for lists in sorted(site.glob("x/*/lists.json")):
        if lists.parent.name != "all":
            found, count = platform_errors(lists.parent)
            errors += found
            nameless += count
    return errors, [f"{nameless} sheets without a name, past {NAMELESS}: a platform's names are missing"] if nameless > NAMELESS else []
