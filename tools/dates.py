"""platforms/switch/dates.json: when each game of the Switch and the Switch 2
comes out, for the readers that say "it is out" (a wish list): the games out
in the last DAYS_BACK days or still to come.

{"<id>": {"name": …, "qid": "Q…",
          "eshop": {"US": [YYYYMMDD, "<eShop id>"], "GB": […], "JP": […]},
          "expected": [YYYYMMDD, "day" | "month" | "quarter" | "year"]}}

- `id` is the title id (0100…000; 0400…000 for a game of the Switch 2 alone,
  0400…001 for a Switch 2 Edition, tools/switch2.py), or the Wikidata item
  for a Switch 2 game that has no title id yet.
- `eshop` is titledb's: in each region's eShop, the day of the game and its
  id there (NSUID). Always a day; 0 when the store's is a placeholder.
- `expected` is what IGDB (else, for a day, the Switch 2 sheet) says when
  the eShop gives no day: the first day of the period and how precise it is.
  A 31 December in the eShop where IGDB knows no day is a placeholder.

Facts only: no text of the eShop, no price.
"""
import calendar
import datetime

import common
import igdb
import retro
import switch2

NAME = "dates.json"
DAYS_BACK = 60
REGIONS = ("US", "GB", "JP")
PLACEHOLDER = 1231          # month and day a store gives a game it has no day for


def shop(src):
    """{title id: {"name": …, "eshop": {region: [day, NSUID]}}} of titledb's games and Switch 2 Editions (no demo);
    of several of one id in a region, the first out, then the shortest name (the game, not its bundles)."""
    found = {}
    for region in REGIONS:
        best = {}
        for nsuid, entry in (src(f"titledb/{region}.json").get("games") or {}).items():
            tid = str(entry.get("id") or "").upper()
            name = common.clean_name(entry.get("name"))
            day = switch2.released(entry)
            if (not nsuid.isdigit() or not name or not day or not 10_000_000 <= day <= 99_991_231
                    or entry.get("isDemo") in (True, "True")):
                continue
            if switch2.BASE.match(tid) and switch2.EDITION.search(switch2.MARKS.sub("", name)):
                tid = "0400" + tid[4:13] + "001"
            elif not (switch2.BASE.match(tid) or switch2.NATIVE.match(tid)):
                continue
            rank = (day, len(name), nsuid)
            if tid not in best or rank < best[tid][0]:
                best[tid] = (rank, name)
        for tid, ((day, _, nsuid), name) in best.items():
            found.setdefault(tid, {"name": name, "eshop": {}})["eshop"][region] = [day, nsuid]
    return found


def announced(src):
    """({title id: [day, precision]}, {QID: [day, precision]}) from IGDB's release dates: the Switch's by title id,
    the Switch 2's by Wikidata item."""
    records = {r["slug"]: r for r in src("igdb/releases.json").get("items") or []}
    out = []
    for source, ident, platform in (("switch-igdb", lambda v: switch2.BASE.match(v.upper()) and v.upper(), "switch"),
                                    ("others-igdb", retro.qid, "switch-2")):
        found = {}
        for slug, ids in igdb.slugs(common.bindings(src(f"wikidata/{source}.json").get("rows") or []), ident).items():
            record = records.get(slug) or {}
            if platform in (record.get("days") or {}):
                when = [record["days"][platform], "day"]
            elif platform in (record.get("vague") or {}):
                when = record["vague"][platform]
            else:
                continue
            found.update({i: when for i in ids})
        out.append(found)
    return tuple(out)


def last_day(when):
    """The last day of an [first day, precision] period, as YYYYMMDD."""
    day, precision = when
    year, month = day // 10000, day // 100 % 100
    if precision == "day":
        return day
    month = {"month": month, "quarter": month + 2, "year": 12}[precision]
    return year * 10000 + month * 100 + calendar.monthrange(year, month)[1]


def releases(src, table, sheets, today):
    """dates.json's games. `table`: platforms/switch/games.json's (the Wikidata items), `sheets`: the Switch 2's."""
    cutoff = int((today - datetime.timedelta(days=DAYS_BACK)).strftime("%Y%m%d"))
    now = int(today.strftime("%Y%m%d"))

    def current(when):
        return when[0] >= cutoff if when[1] == "day" else last_day(when) >= now

    by_tid, by_qid = announced(src)
    named = switch2.by_name(sheets)
    claimed = {tid: qid for qid, sheet in sheets.items() for tid in sheet.get("title_ids") or ()}
    out, seen = {}, set()
    for tid, entry in shop(src).items():
        qid = (table.get(tid) or {}).get("qid")
        if tid.startswith(switch2.PREFIX):
            qid = qid or claimed.get(tid) or named.get(switch2.key(entry["name"]))
            when = by_qid.get(qid)
        else:
            when = by_tid.get(tid)
        if qid:
            seen.add(qid)
            entry["qid"] = qid
        if when and when[1] != "day" and all(day % 10000 == PLACEHOLDER for day, _ in entry["eshop"].values()):
            for row in entry["eshop"].values():
                row[0] = 0
        days = [day for day, _ in entry["eshop"].values() if day]
        if days:
            if max(days) >= cutoff:
                out[tid] = entry
        elif when and current(when):
            out[tid] = {**entry, "expected": when}
    # The Switch 2's games the eShop does not list yet.
    for qid, sheet in sheets.items():
        if qid in seen or not sheet.get("name"):
            continue
        day = sheet.get("release")
        when = [day, "day"] if day else by_qid.get(qid)
        if when and current(when):
            ids = sheet.get("title_ids")
            out[ids[0] if ids else qid] = {"name": sheet["name"], "qid": qid, "expected": when}
    return dict(sorted(out.items()))
