"""How long a game takes to finish, for the site (tools/site_data.py), as IGDB's players say it (`game_time_to_beats`).

IGDB lets a site keep what it answers and serve it to its visitors (its API's documentation, "Business related FAQ"), and
Twitch's developer agreement forbids handing it on as data. So these times are shown on the pages, credited to IGDB.com
with a link to the game's page there, and are in no file Atlas offers: not on the `data` or `sources` branches, not in a
release, not in `g/<item>.json` nor `s/<item>.json`. The table read stays in a folder of the workflow's cache
(site-build.yml) and is asked again once a day.

A time is the average of what players said, and `n` says how many they are. A game with none has none: nothing is guessed
from its genre, its series or the hours players spend in it. Nor has a game only played against others (endless()).

Python's standard library only. Usage (the keys in IGDB_CLIENT_ID and IGDB_CLIENT_SECRET):
    python3 tools/playtime.py <the cache's folder> <a folder with sources/> <out.json>
Without the keys, or when IGDB does not answer, the last table is used for KEEP_DAYS; then there are no times.
"""
import datetime
import json
import os
import sys

import build
import common
import igdb
import retro

SCHEMA = 1
NAME = "table.json"
KINDS = ("hastily", "normally", "completely")     # the main story, with some extras, everything
KEEP_DAYS = 30
SHORTEST = 5 * 60            # seconds: under it, a slip of the keyboard
LONGEST = (300 * 3600, 300 * 3600, 1000 * 3600)   # over it, a game without an end, or a joke
SOLID = 3                    # players under which a time is only a hint: the site says so
# The lengths a visitor filters by: (key, the minutes it goes up to), from the shortest (explore/length.js has the same).
BANDS = (("evening", 180), ("weekend", 600), ("weeks", 1500), ("month", 3600), ("long", 1 << 30))


def query(after: int) -> str:
    return f"fields game_id,{','.join(KINDS)},count; where id > {after}; sort id asc; limit {igdb.BATCH};"


def slug_query(ids: list) -> str:
    return f"fields slug; where id = ({','.join(map(str, ids))}); limit {igdb.BATCH};"


def read(client) -> list:
    """Every record IGDB has, page by page."""
    out, after = [], 0
    while True:
        page = [r for r in client.query("game_time_to_beats", query(after)) if isinstance(r, dict) and isinstance(r.get("id"), int)]
        last = max((r["id"] for r in page), default=0)
        if last <= after:
            return out
        out += page
        after = last


def clean(record: dict):
    """[story, with extras, everything, players], in minutes (0: not said), None when nothing holds. A few answers make an
    average that one of them can spoil: a time out of bounds is left out, and so is one that contradicts the others
    (extras quicker than the story, everything quicker than either)."""
    times = [t if isinstance(t, (int, float)) and SHORTEST <= t <= most else 0 for t, most in zip((record.get(k) for k in KINDS), LONGEST)]
    story, extras, whole = times
    if story and extras and whole and not story <= extras <= whole:
        extras = 0
    said = [t for t in (story, extras, whole) if t]
    players = record.get("count")
    if not said or said != sorted(said) or not isinstance(players, int) or players < 1:
        return None
    return [round(t / 60) for t in (story, extras, whole)] + [players]


def main_time(times) -> int:
    """The minutes a game is listed under: its story, else with some extras; 0 when only everything is known."""
    return times[0] or times[1] if times else 0


def packed(minutes: int) -> int:
    """Minutes in a byte: tens of minutes up to 10 hours, then hours; 0 for none (explore/length.js reads it back)."""
    if not minutes:
        return 0
    tens = max(1, round(minutes / 10))
    return tens if tens <= 60 else min(255, 50 + round(minutes / 60))


def band(minutes: int) -> str:
    """The key of a time in BANDS, "" for none: of the time as packed() keeps it, so that every list says the same."""
    kept = packed(minutes)
    kept = kept * 10 if kept <= 60 else (kept - 50) * 60
    return next(key for key, end in BANDS if kept <= end) if kept else ""


def endless(modes) -> bool:
    """Whether a game is only played against others, by its modes (taxonomy's keys): it has no end, and what players
    answered for it is the time of something else. One for two or more together, without a single mode, has one."""
    modes = set(modes or ())
    return bool(modes) and "single" not in modes and (bool(modes & {"pvp", "mmo", "battle_royale"}) or not modes & {"coop", "local"})


def ids_of(src) -> tuple:
    """({IGDB id: {Atlas's keys: a Wikidata item or "<platform>/<id>"}}, {IGDB id: its slug})."""
    keys, slugs = {}, {}
    known = {r["slug"]: r["id"] for name in ("games", "others") for r in src(f"igdb/{name}.json").get("items") or []
             if isinstance(r, dict) and r.get("slug") and isinstance(r.get("id"), int)}
    for name, ident, said in (("others-igdb", retro.qid, "{}"), ("switch-igdb", build.base_id, build.SWITCH + "/{}")):
        for slug, games in igdb.slugs(common.bindings(src(f"wikidata/{name}.json").get("rows") or []), ident).items():
            if slug in known:
                slugs[known[slug]] = slug
                keys.setdefault(known[slug], set()).update(said.format(g) for g in games)
    for one, platform, game in src("igdb/external.json").get("items") or []:
        keys.setdefault(one, set()).add(f"{platform}/{game}")
    return keys, slugs


def table(records: list, keys: dict) -> dict:
    """{one of Atlas's keys: (IGDB id, clean())}: of a key's several games on IGDB, the one most players answered for."""
    out = {}
    for r in sorted(records, key=lambda r: r["game_id"]):
        times = clean(r)
        for key in keys.get(r["game_id"], ()) if times else ():
            if key not in out or times[3] > out[key][1][3]:
                out[key] = (r["game_id"], times)
    return out


def load(path) -> dict:
    """A file of this tool's, {} when it is none of this schema."""
    try:
        with open(path, encoding="utf-8") as f:
            found = json.load(f)
        return found if isinstance(found, dict) and found.get("schema") == SCHEMA else {}
    except (OSError, ValueError, TypeError):
        return {}


def save(path: str, body: dict) -> None:
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(body, f, separators=(",", ":"))


def collect(folder: str, src, today: datetime.date, client=None) -> dict:
    """The table of today, from the cache or from IGDB: {"schema", "day", "games": {key: [story, extras, everything,
    players, slug]}}. `client`: a function that gives one, None without the keys."""
    path = os.path.join(folder, NAME)
    kept = load(path)
    if kept.get("day") == today.isoformat():
        return kept
    try:
        if client:
            one = client()
            keys, slugs = ids_of(src)
            found = table(read(one), keys)
            missing = sorted({game for game, _ in found.values()} - set(slugs))
            for i in range(0, len(missing), igdb.BATCH):
                slugs.update({r["id"]: r["slug"] for r in one.query("games", slug_query(missing[i:i + igdb.BATCH])) if r.get("slug")})
            if found:
                fresh = {"schema": SCHEMA, "day": today.isoformat(), "games": {k: [*times, slugs.get(game, "")] for k, (game, times) in sorted(found.items())}}
                save(path, fresh)
                return fresh
            print("::warning::playtime: IGDB gave no time")
    except (*common.NOT_READ, KeyError) as error:
        print(f"::warning::playtime: IGDB was not read ({type(error).__name__}), the last table is used")
    try:
        old = (today - datetime.date.fromisoformat(kept["day"])).days
    except (KeyError, TypeError, ValueError):
        return {}
    return kept if 0 <= old <= KEEP_DAYS else {}


def times_of(games: dict, keys) -> list:
    """The times of a game known by several keys, those most players answered for; None without any."""
    return max((games[k] for k in keys if k in games), key=lambda t: t[3], default=None)


def main(argv: list) -> None:
    if len(argv) != 4:
        sys.exit(__doc__)
    client_id, secret = os.environ.get("IGDB_CLIENT_ID"), os.environ.get("IGDB_CLIENT_SECRET")
    found = collect(argv[1], common.reader(argv[2]), datetime.date.today(),
                    (lambda: igdb.Client(client_id, secret, common.AGENT)) if client_id and secret else None)
    save(argv[3], found)
    print(f"playtime: {len(found.get('games') or {})} ids with a time, of {found.get('day') or 'no day'}")


if __name__ == "__main__":
    main(sys.argv)
