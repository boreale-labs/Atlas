"""How much every game's page is visited on IGDB, the trends' second source beside Wikipedia (tools/trends.py).

IGDB's PopScore gives, each day, a page's visits as a share of all of IGDB's (popularity type 1). The smallest share
of a day is one visit, so the counts are known, and they are small: half of the Switch's games have three visits a
day. A game counts only once enough of them were seen (MIN_SEEN), some 200 of the Switch's 2,600.

IGDB's figures are not published: the days read are kept in a folder of the run's cache (daily.yml, HISTORY), never in
a branch. sources/igdb/visits.json has only what is worked out from them: {Wikidata item: the last seven days against a
usual week, in percent}. Without the keys, the history or enough of it, the trends are Wikipedia's alone; so they are
when the repository's variable IGDB_TRENDS is `off`.
"""
import datetime
import json
import math
import os
import sys

import build
import common
import igdb
import retro

TYPE = 1                     # IGDB's popularity type: visits
WEEK, BASE = 7, 28
MIN_WEEK, MIN_BASE = 2, 3    # days read, of the last week and of the four before
MIN_SEEN = 100               # visits counted in the last week, and before, below which a rise is chance
SPIKE = 0.6                  # as tools/pageviews.py's: the share of a rise one day may hold
FEW = 4                      # days read of the week under which each must be above the usual instead
NAME = "history.json"
# The days before the first run: the archives' popularity.json, the Switch's games, each Monday. To remove once every
# window is filled by the daily runs (February 2027).
ARCHIVE = "https://github.com/boreale-labs/Atlas/releases/download/data-{day}/sources-igdb-popularity.json"


def items_of(src, items):
    """{IGDB id: [Wikidata items]} of Atlas's games: by the slug Wikidata has, or by the store page IGDB has.
    `items` is {platform: {game id: item}}."""
    out = {}

    def add(one, item):
        have = out.setdefault(one, [])
        if item not in have:
            have.append(item)

    known = {r["slug"]: r["id"] for name in ("games", "others") for r in src(f"igdb/{name}.json").get("items") or []
             if isinstance(r, dict) and r.get("slug") and isinstance(r.get("id"), int)}
    switch = items.get(build.SWITCH) or {}
    for name, ident, item in (("others-igdb", retro.qid, lambda q: q), ("switch-igdb", build.base_id, switch.get)):
        rows = common.bindings(src(f"wikidata/{name}.json").get("rows") or [])
        for slug, games in igdb.slugs(rows, ident).items():
            for game in games:
                if slug in known and item(game):
                    add(known[slug], item(game))
    for one, platform, game in src("igdb/external.json").get("items") or []:
        item = (items.get(platform) or {}).get(game)
        if item:
            add(one, item)
    return out


def counted(records):
    """{"total": all of IGDB's visits that day, "games": {IGDB id: visits}} from its records, None without any."""
    shares = {r["game_id"]: r["value"] for r in records if r.get("popularity_type") == TYPE
              and isinstance(r.get("game_id"), int) and isinstance(r.get("value"), (int, float)) and r["value"] > 0}
    if not shares:
        return None
    one = min(shares.values())
    return {"total": round(1 / one), "games": {str(g): round(v / one) for g, v in shares.items()}}


def query(ids):
    return f"fields game_id,popularity_type,value; where game_id = ({','.join(map(str, ids))}) & popularity_type = {TYPE}; limit {igdb.BATCH};"


def read(client, ids):
    """The day's counted() for these games."""
    ids, found = sorted(ids), []
    for i in range(0, len(ids), igdb.BATCH):
        found += client.query("popularity_primitives", query(ids[i:i + igdb.BATCH]))
    return counted(found)


def load(folder):
    """{day: counted()} kept by the last runs, {} when there is nothing to read."""
    try:
        with open(os.path.join(folder, NAME), encoding="utf-8") as f:
            kept = json.load(f)
        return kept["days"] if kept.get("schema") == common.SOURCE_SCHEMA and isinstance(kept["days"], dict) else {}
    except (OSError, ValueError, KeyError, AttributeError):
        return {}


def save(folder, days, today):
    """The days of the window, the others forgotten."""
    first = (today - datetime.timedelta(days=WEEK + BASE - 1)).isoformat()
    os.makedirs(folder, exist_ok=True)
    with open(os.path.join(folder, NAME), "w", encoding="utf-8") as f:
        json.dump({"schema": common.SOURCE_SCHEMA, "days": {d: v for d, v in sorted(days.items()) if d >= first}}, f, separators=(",", ":"))


def archived(today, fetch):
    """The window's Mondays from the archives. `asked` lists the games they were asked for: the others are not known,
    where a game asked and not answered had no visit."""
    out = {}
    for back in range(1, WEEK + BASE):
        day = today - datetime.timedelta(days=back)
        if day.weekday():
            continue
        try:
            records = (fetch(ARCHIVE.format(day=day)) or {}).get("items") or []
        except common.NOT_READ as e:
            print(f"visits: {day}'s archive: {common.why(e)}", file=sys.stderr)
            continue
        one = counted(records)
        if one:
            out[day.isoformat()] = {**one, "asked": sorted({r["game_id"] for r in records})}
    return out


def measure(days, items, today):
    """{Wikidata item: the rise in percent} of the games visited enough, 0 when one day alone makes it."""
    by_item = {}
    for one, games in items.items():
        for item in games:
            by_item.setdefault(item, []).append(one)
    read_days = []
    for day, found in days.items():
        ago = (today - datetime.date.fromisoformat(day)).days
        if 0 <= ago < WEEK + BASE and found.get("total"):
            read_days.append((ago < WEEK, found["total"], found["games"], set(found["asked"]) if "asked" in found else None))
    out = {}
    for item, ones in by_item.items():
        seen = {True: [], False: []}      # of the last week, of the days before: [(visits, all of IGDB's)]
        for last, total, games, asked in read_days:
            if asked is None or not asked.isdisjoint(ones):
                seen[last].append((sum(games.get(str(one), 0) for one in ones), total))
        week, base = seen[True], seen[False]
        if len(week) < MIN_WEEK or len(base) < MIN_BASE or min(sum(n for n, _ in week), sum(n for n, _ in base)) < MIN_SEEN:
            continue
        shares = [n / total for n, total in week]
        usual = sum(n / total for n, total in base) / len(base)
        rise = sum(shares) / len(shares) / usual - 1
        over = [max(0.0, s - usual) for s in shares]
        alone = min(over) <= 0 if len(week) < FEW else max(over) > SPIKE * sum(over)
        out[item] = 0 if rise > 0 and alone else max(-100, min(999, round(rise * 100)))
    return out


def vote(percent):
    """A rise as a logarithm, so that twice as much and half as much weigh the same, within a tenth and eleven times."""
    return math.log(max(0.1, 1 + percent / 100))


def joined(measured, risen):
    """tools/pageviews.py's measure() with IGDB's rises (`risen`): each source that knows the game has one voice,
    their logarithms averaged; one that does not know it changes nothing."""
    out = dict(measured)
    for item, percent in risen.items():
        one = measured.get(item) or {"trend": 0}
        votes = [vote(percent)]
        if one.get("views") or one.get("spike"):
            votes.append(vote(one["trend"]))
        rise = max(-100, min(999, round(math.expm1(sum(votes) / len(votes)) * 100)))
        out[item] = {**one, "trend": rise, "igdb": percent}
    return out
