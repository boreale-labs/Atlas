"""What the website's explorer reads (site/README.md), made from a copy of
the data branch: the published files stay as they are under data/, and x/
holds them cut for a phone, one platform a folder:

- x/<platform>/lists.json: the lists the explorer opens on (the best known,
  the trending, the coming soon), each game with its name;
- x/<platform>/days.json: for each day of the year (MMDD) the best known games released that day in an earlier
  year, for the first page's "On this day"; lists.json also holds the games out in the last RECENT_DAYS days;
- x/<platform>/names.json: every game with a name, for the search (an edition is found by its name and opens its game);
- x/<platform>/facets.json: for each facet (genres, modes, series,
  developers, publishers, themes, perspectives, tags, year) its values with
  the number of named games that have them, for the explorer's menus;
- x/<platform>/browse/<page>.json: every named game, best known first, PAGE
  of them a page, as [id, name, score, trend, critics, year] rows and, for
  each facet, the rows of the page that have each value (the value's number
  in facets.json, then the row numbers as the gap from the one before), so
  the explorer filters in the browser and fetches the next page only when it
  needs more;
- x/<platform>/g/<shard>.json: each game's sheet (what every file says of
  it, its ids on the other platforms), the games spread over shards by
  shard() so a sheet costs one small file;
- x/sky.json and x/sky/<page>.json: every game of every platform once, for
  the explorer's sky (tools/sky.py);
- x/all/names.json: the names the sky does not have, for the search of
  every platform at once, a game once (tools/named.py).

A sheet names each game once: its alike games, the games of its series and its
other editions are sorted out by tools/alike.py.

Python's standard library only. Usage: see tools/build_site.py.
"""
import collections
import datetime
import json
import math
import os
import re
from bisect import bisect_left

import alike
from common import SCHEMA, earliest
from taxonomy import KINDS, clean_title, game_title, company_key, company_merges, drop_note, split_company, find, fold, tidy_label, with_parents
import common
from editions import MODERN, by_name as editions_by_name
import extracts
import game_pages
import homebrew
import named
import nearby
import paths
import playtime
import relations
import series
import shelf
import sky
import tech
import trends
import wdfacts

LIST = 200              # games a list holds
NAMED_ONLY = ("steam",) # platforms whose names.json names the games games.json leaves out (tools/steam.py)
RECENT_DAYS = 60        # days back the "just out" list reaches (the page shows the last week or two of them)
RECENT_LIST = 40        # games it holds
DAY_LIST = 4            # games a day of the year holds in days.json
PAGE = 5000             # games a page of the browse index holds
FACETS = ("genres", "themes", "modes", "perspectives", "styles", "moods", "gameplay", "content", "access",
          "series", "developers", "publishers", "tags")
LENGTHS = [key for key, _ in playtime.BANDS]
FACET_VALUES = 300      # values a facet keeps (the most common), year aside
FACET_MIN = 2           # games a value needs to be worth a filter
SIMILAR = 12            # games a sheet lists as alike
FILLED = 6          # alike games a sheet has at least, when enough are alike (tools/nearby.py)
# Whose name a unified sheet takes when the platforms disagree and none is more common.
PRIORITY = ("steam", "switch", "gog", "xbox", "ps5", "ps4", "switch2", "xboxseries", "xboxone", "ubisoft", "battlenet", "3ds")
SHARD_BYTES = 160_000   # about what a shard of sheets weighs, at most on average
# Each store's page of a game, by the platform's id in links.json.
STORES = {
    "switch": None,
    "steam": "https://store.steampowered.com/app/{}/",
    "ps": "https://store.playstation.com/concept/{}",
    "xbox": "https://www.xbox.com/games/store/-/{}",
    "gog": "https://www.gog.com/game/{}",
    "epic": "https://store.epicgames.com/p/{}",
}


def shard(game_id: str, shards: int) -> int:
    """The shard a game's sheet is in; explore/core.js `shard()` computes the same."""
    h = 0
    for c in game_id:
        h = (h * 31 + ord(c)) & 0xFFFFFFFF
    return h % shards


def read(path, schema=SCHEMA):
    """A data file, None when there is none (or it is of another schema than `schema`)."""
    try:
        with open(path, encoding="utf-8") as f:
            body = json.load(f)
    except (OSError, ValueError):
        return None
    return body if isinstance(body, dict) and body.get("schema") == schema else None


def platforms(data_dir: str) -> list:
    """The platforms the data has: each folder of platforms/ with a popular.json (of our schema)."""
    out = []
    base = os.path.join(data_dir, "platforms")
    for name in sorted(os.listdir(base)) if os.path.isdir(base) else []:
        if read(os.path.join(base, name, "popular.json")) is not None:
            out.append(name)
    return out


def reverse_links(links: dict) -> dict:
    """{platform: {id: (qid, {platform: [ids]})}} from links.json."""
    out = {}
    for qid, ids in ((links or {}).get("games") or {}).items():
        for platform, values in ids.items():
            for v in values:
                out.setdefault(platform, {})[str(v)] = (qid, ids)
    return out


def by_slug(links: dict, games: dict) -> None:
    """links.json names a GOG game by its page (its slug), GOG's files by its number: `links` (reverse_links()) gets
    the numbers, so a GOG game leads to its sheet of all the platforms and has its picture as the others do."""
    slugs = links.get("gog") or {}
    for gid, game in games.items():
        if game.get("slug") in slugs:
            slugs[gid] = slugs[game["slug"]]


# The kinds of traits, in the order a sheet lists them; the notions' kinds are the ones the taxonomy fills.
TRAIT_KINDS = ("genres", "themes", "modes", "perspectives", "styles", "moods", "gameplay", "content", "access",
               "series", "developers", "publishers", "tags", "keywords")
NOTIONS = ("genres", "themes", "modes", "perspectives", "tags")     # whose words the taxonomy may name
COMPANIES = ("developers", "publishers")                              # whose names are one by company_key


def tidy(kind: str, name: str) -> str:
    """A trait's name as a sheet shows it: cleaned, and a company's without the note in brackets at its end."""
    name = clean_title(name)
    return clean_title(drop_note(name)) if kind in COMPANIES else name


def same(kind: str, name: str) -> str:
    """What makes two spellings of a trait one: a company's name without its legal words, else the name folded."""
    return company_key(name) if kind in COMPANIES else fold(name)


def raw_traits(game: dict, tags: dict) -> dict:
    """A game's traits as {kind: [names]}, as its sources wrote them: Wikidata's, IGDB's or Steam's."""
    out = {}
    for kind in ("series", "developers", "publishers", "genres", "modes", "themes", "keywords", "perspectives"):
        names = [t[1] for t in game.get(kind) or [] if isinstance(t, list) and len(t) > 1 and t[1]]
        if kind in COMPANIES:
            names = [part for name in names for part in split_company(name)]      # "A / B" is two companies
        if names:
            out[kind] = names
    if game.get("tags"):
        out["tags"] = [tags.get(str(t), "") for t in game["tags"] if tags.get(str(t))]
    return out


def tally(games: dict, tags: dict, seen: dict = None) -> dict:
    """{(is a company, same name): {spelling: games}} of the traits the taxonomy does not name, added to `seen`."""
    seen = {} if seen is None else seen
    for game in games.values():
        if isinstance(game, dict):
            for kind, names in raw_traits(game, tags).items():
                for name in names:
                    name = tidy(kind, name)
                    if kind not in NOTIONS:
                        count = seen.setdefault((kind in COMPANIES, same(kind, name)), {})
                        count[name] = count.get(name, 0) + 1
                    elif not find(name):
                        name = tidy_label(name)
                        count = seen.setdefault((False, fold(name)), {})
                        count[name] = count.get(name, 0) + 1
    return seen


def spelled_of(seen: dict) -> dict:
    """{(is a company, same name): the spelling most games use} from tally(): "SEGA" and "Sega" are one
    developer, and a company with descriptors added to a name the data has ("Konami Digital Entertainment")
    is written as that name ("Konami")."""
    spelled = {k: min(c, key=lambda n: (-c[n], n)) for k, c in seen.items()}
    uses = {k[1]: sum(c.values()) for k, c in seen.items() if k[0]}
    for key, base in company_merges(uses).items():
        spelled[(True, key)] = spelled[(True, base)]
    return spelled


def spellings(games: dict, tags: dict) -> dict:
    """spelled_of(tally()) for one set of games."""
    return spelled_of(tally(games, tags))


def trait_names(game: dict, tags: dict, spelled: dict = None) -> dict:
    """A game's traits as {kind: [values]}: what the taxonomy names is its key under the notion's
    kind (a Steam tag "Singleplayer" and Wikidata's "single-player video game" both give the mode
    "single"), the rest the name in the spelling most games use."""
    spelled = spelled or {}
    out = {}
    for kind, names in raw_traits(game, tags).items():
        for name in names:
            name = tidy(kind, name)
            found = find(name) if kind in NOTIONS else None
            if kind in NOTIONS and not found:
                name = tidy_label(name)
            where, value = (KINDS[found[0]], found[1]) if found else (kind, spelled.get((kind in COMPANIES, same(kind, name)), name))
            if value not in out.setdefault(where, []):
                out[where].append(value)
    return {k: out[k] for k in TRAIT_KINDS if out.get(k)}


def year_of(game: dict) -> int:
    """The year of a game's release (yyyymmdd), 0 when it has none."""
    release = game.get("release")
    return release // 10000 if isinstance(release, int) and release >= 10_000_000 else 0


# A list's row may end with the name of a picture for its tile, a letter and a name (explore/ `tile()`):
# "s<app>" Steam's header of the same game (by links.json or the game's own Steam app), "i<id>" IGDB's cover,
# and in the lists only (their names are long: some 70 characters, a page of the browse index would double)
# "g<name>" GOG's own landscape cover. Steam's own rows need none: their id is the app.
LONG_PICTURES = {"gog": "g"}


def by_release(scores: dict, games: dict, editions: dict, generated) -> tuple:
    """The games out in the RECENT_DAYS before `generated`, best known first, and for each day of the year (MMDD)
    the best known ones released that day in an earlier year: ([(id, release)], {MMDD: [(id, release)]})."""
    try:
        today = datetime.date.fromisoformat(generated)
    except (TypeError, ValueError):
        return [], {}
    now = today.year * 10000 + today.month * 100 + today.day
    back = today - datetime.timedelta(days=RECENT_DAYS)
    start = back.year * 10000 + back.month * 100 + back.day
    recent, days = [], {}
    for gid, score in scores.items():
        game = games.get(gid)
        release = game.get("release") if isinstance(game, dict) else None
        if gid in editions or not isinstance(release, int) or release < 10_000_000 or not score[0]:
            continue
        if start <= release <= now:
            recent.append((-score[0], gid, release))
        if release // 10000 < today.year:
            days.setdefault(f"{release % 10000:04d}", []).append((-score[0], gid, release))
    recent.sort()
    return ([(g, r) for _, g, r in recent],
            {day: [(g, r) for _, g, r in sorted(rows)[:DAY_LIST]] for day, rows in sorted(days.items())})


def picture(platform: str, gid: str, game, link, store: dict, long_ok: bool) -> str:
    """The name of a tile's picture for a row, or ""."""
    if platform == "steam":
        return ""
    img = (store or {}).get("img") or {}
    if long_ok and platform in LONG_PICTURES and img.get("h"):
        return LONG_PICTURES[platform] + img["h"]
    app = None
    if link:
        app = next(iter(link[1].get("steam") or ()), None)
    if not app and isinstance(game, dict) and isinstance(game.get("steam"), dict):
        app = game["steam"].get("app")
    if app and str(app).isdigit():
        return f"s{app}"
    if isinstance(game, dict) and game.get("igdb_cover"):
        return f"i{game['igdb_cover']}"
    return ""


def atlas_score(score: list, game) -> int:
    """The Atlas score of a game on one platform, 0 when no signal backs it: the same weights as `atlasScore()` of
    explore/, which pools a game's platforms (the list scores a platform's own).
      critics 35 %  the critics' score, store 30 %  the stores' good reviews pulled toward 70 as if 40 more were read,
      players 15 %  IGDB's players' rating (20 ratings or more) pulled toward 70 as if 30 more were read,
      reach 20 %  the square root of the renown back on 100; the weights are worked out over the signals there are,
      and one of the three quality signals at least is needed."""
    game = game if isinstance(game, dict) else {}
    parts = []                                                  # [value, weight]
    if len(score) > 2 and score[2]:
        parts.append((score[2], 0.35))
    n = total = 0
    for r in (game.get("reviews"), game.get("rating")):
        if r and r[0]:
            n += r[0]
            total += r[0] * r[1]
    if n:
        parts.append(((total + 40 * 70) / (n + 40), 0.3 * (n / (n + 100))))
    rating = game.get("igdb_rating")
    if rating and rating[1] >= 20:
        parts.append(((rating[1] * rating[0] + 30 * 70) / (rating[1] + 30), 0.15 * (rating[1] / (rating[1] + 30))))
    if not parts:
        return 0
    if score and score[0] > 0:
        parts.append((100 * (score[0] / 100) ** 0.5, 0.2))
    weights = sum(w for _, w in parts)
    return int(sum(v * w for v, w in parts) / weights + 0.5)


def browse(best: list, games: dict, names: dict, tags: dict, spelled: dict = None, pic=None, times=None) -> tuple:
    """The browse index of the named games in `best` ([(id, [score, trend, critics])],
    best first): (facets, pages), a row being [id, name, score, trend, critics, year, Atlas score, picture], and the facets as {facet: [[value, count]]} and
    each page as {"games": rows, "facets": {facet: [[value number, row gaps]]}}. `times`: a game's time to finish (tools/playtime.py), by its id."""
    rows, found = [], {k: {} for k in (*FACETS, "length", "year")}
    for gid, score in [b for b in best if names.get(b[0])]:
        game = games.get(gid)
        year = 0
        if isinstance(game, dict):
            year = year_of(game)
            traits = trait_names(game, tags, spelled)
            for kind in FACETS:
                values = traits.get(kind, ())
                if kind == "genres":
                    values = with_parents(values)      # a platformer is in the action games too
                for value in dict.fromkeys(values):
                    found[kind].setdefault(value, []).append(len(rows))
            if year:
                found["year"].setdefault(str(year), []).append(len(rows))
        long = playtime.band(playtime.main_time(times(gid))) if times else ""
        if long:
            found["length"].setdefault(long, []).append(len(rows))
        row = [gid, names[gid], *(list(score) + [0, 0, 0])[:3], year, atlas_score(list(score), game)]
        ref = pic(gid, False) if pic else ""
        rows.append(row + [ref] if ref else row)
    kept = {}
    for kind, values in found.items():
        chosen = [(v, at) for v, at in values.items() if len(at) >= FACET_MIN]
        # The years go from the last, the lengths from the shortest, the others from the most common.
        chosen.sort(key=(lambda x: -int(x[0])) if kind == "year" else (lambda x: LENGTHS.index(x[0])) if kind == "length" else (lambda x: (-len(x[1]), x[0])))
        if kind != "year":
            chosen = chosen[:FACET_VALUES]
        if chosen:
            kept[kind] = chosen
    facets = {kind: [[v, len(at)] for v, at in chosen] for kind, chosen in kept.items()}
    pages = []
    for start in range(0, len(rows), PAGE):
        page = {"games": rows[start:start + PAGE], "facets": {}}
        for kind, chosen in kept.items():
            out = []
            for number, (_, at) in enumerate(chosen):
                here = [r - start for r in at[bisect_left(at, start):bisect_left(at, start + PAGE)]]
                if here:
                    out.append([number, [here[0]] + [b - a for a, b in zip(here, here[1:])]])
            if out:
                page["facets"][kind] = out
        pages.append(page)
    return facets, pages


# What two alike games have in common, for the card of the one under the other: at most SHARED notions, the rarest
# first (a platformer and a farm sim are alike by "farm" before "indie"), as "<letter>:<key>" (taxonomy.KINDS' letters).
SHARED = 3
SHARED_KINDS = ("genres", "themes", "gameplay", "styles", "moods", "content")
LETTER = {kind: letter for letter, kind in KINDS.items()}


def shared_traits(a: dict, b: dict, rarity: dict) -> list:
    """The notions the traits `a` and `b` ({kind: [values]}) have in common, the rarest first (`rarity`: {(kind,
    value): games with it}, a value missing from it counting as the rarest), as "<letter>:<key>"."""
    found = []
    for kind in SHARED_KINDS:
        for value in (a.get(kind) or ()):
            if value in (b.get(kind) or ()):
                found.append((rarity.get((kind, value), 0), SHARED_KINDS.index(kind), f"{LETTER[kind]}:{value}"))
    return [x[2] for x in sorted(found)[:SHARED]]


STAT_TOP = 12           # genres, studios and publishers a platform's figures name
STAT_LIST = 10          # games in its best rated and hidden gems
STAT_YEAR_LIST = 3     # the best known games the timeline shows for a year
STAT_YEARS = 30         # years of releases it counts, the latest


def edition_map(platform: str, names: dict, games: dict, known: dict, item=str, remakes=None, store=None) -> dict:
    """{edition's id: the game's id}: the editions a source lists, and on the platforms of today's stores those the
    names give, but for a remake (`remakes`: {item: the items it is a remake of}; `item(id)`: a game's item). What the
    store says a product is made of (`store`: relations.json's games) goes before its name."""
    if platform not in MODERN:
        return dict(known)

    def keys(gid):
        game = games.get(gid)
        found = set()
        for kind in ("developers", "publishers"):
            for c in (game.get(kind) or []) if isinstance(game, dict) else []:
                found.add(str(c[0] if isinstance(c, (list, tuple)) and c else c).casefold())
        return found
    companies = {g: keys(g) for g in names}
    order = {g: (games.get(g) or {}).get("release") or 99999999 if isinstance(games.get(g), dict) else 99999999 for g in names}
    out = {e: g for e, g in editions_by_name(names, companies, order).items() if item(g) not in (remakes or {}).get(item(e), ())}
    out.update(known)
    return by_store(out, names, store, lambda g: item(g) if item(g) != g else "") if store else out


# What a Microsoft Store name says of the machine, after the game's: "Moss (Xbox Series X|S)", "Moss for Windows 10",
# "Moss - Xbox One Edition", "Moss (Game Preview)". A word that may end a game's name ("Windows") needs a sign before it.
_MACHINE = r"(?:xbox(?:\s*one(?:\s+x)?|\s*series(?:\s+x(?:\s*\|\s*s)?)?)?|windows(?:\s*1[01])?|win|pc|console)"
_MACHINES = rf"{_MACHINE}(?:\s*(?:&|\+|,|/|and)\s*{_MACHINE})*"
MACHINE_TAG = re.compile(rf"\s*(?:[(\[]\s*(?:for\s+)?(?:{_MACHINES}(?:\s*(?:version|edition))?|game preview)\s*[)\]]"
                         rf"|(?:\s[-–—]\s*|:\s*|\bfor\s+){_MACHINES}(?:\s+(?:version|edition))?|(?<=\s){_MACHINES}\s+(?:version|edition)"
                         rf"|(?<=\s)xbox\s+(?:one|series\s+x(?:\s*\|\s*s)?)(?:\s*(?:&|and|,|/)\s*{_MACHINE})*)\s*$", re.I)


def off_machine(names: dict, editions: dict, seconds: set) -> dict:
    """The names without what they say of the machine: its platform is on the page already. Two games that would then
    have one name keep theirs; of a game sold twice, the entry that stands for it has the plain name, not `seconds`."""
    short = {g: clean_title(MACHINE_TAG.sub("", n)) or n for g, n in names.items()}
    alone = collections.Counter(alike.fold(n) for g, n in short.items() if g not in editions and g not in seconds)
    return {g: short[g] if g in editions or g not in seconds and alone[alike.fold(short[g])] == 1 else n for g, n in names.items()}


def companions(names: dict, games: dict, editions: dict) -> dict:
    """{a demo's, a prologue's or a soundtrack's id: its game's}, where the platform has a game of that name one of
    whose companies it shares, or says nothing of its companies."""
    def makers(gid):
        game = games.get(gid)
        return {company_key(c[1]) for kind in COMPANIES for c in (game.get(kind) if isinstance(game, dict) else None) or ()}
    of, by_key = {g: alike.companion_of(n) for g, n in names.items()}, {}
    for g in sorted(names):
        if g not in editions and not of[g]:
            by_key.setdefault(alike.key(names[g]), []).append(g)
    out = {}
    for g, name in of.items():
        if name and g not in editions:
            mine = makers(g)
            found = [o for o in by_key.get(alike.key(name), ()) if not mine or not makers(o) or mine & makers(o)]
            if found:
                out[g] = min(found, key=lambda o: (alike.fold(names[o]) != alike.fold(name), o))
    return out


def main_entries(items: dict, scores: dict, names: dict, games: dict) -> dict:
    """{Wikidata item: the entry that stands for it on a platform}, of the entries of each (`items`: {id: item}): a store
    may sell a game twice. A game before a demo, the best known first, a name with no edition in it, the entry that says
    the most, then the first id: the same one at every build."""
    def order(gid):
        name = names.get(gid, "")
        return (not alike.is_game(name), -(scores.get(gid) or [0])[0], alike.fold(name) != alike.key(name),
                -len(json.dumps(games.get(gid) or {})), gid)
    out = {}
    for gid, item in items.items():
        if item not in out or order(gid) < order(out[item]):
            out[item] = gid
    return out


def by_store(named: dict, names: dict, store: dict, item=lambda gid: "") -> dict:
    """`named` ({edition: game}, by their names) with what the store says: several games are no edition and have none; an
    edition is of the game in it. `item(id)`: its Wikidata item, "" when unknown. Two entries of one name and two items
    stay two games ("Halo Infinite" and its free multiplayer). The game stands for its editions, but where Wikidata
    knows its other entry and not it; for a game the store sells in packs only, the plainest of them does."""
    bundles = {i for i, r in store.items() if r.get("kind") == "bundle"}
    out = {e: g for e, g in named.items() if e not in bundles and g not in bundles}
    alone = {}
    for e, r in store.items():
        if r.get("kind") != "edition" or not r.get("of") or e not in names:
            continue
        game = next((g for g in r["of"] if g in names), None)
        if game and (not item(e) or item(game) in ("", item(e)) or alike.fold(names[e]) != alike.fold(names[game])):
            out[e] = game
            if out.get(game) == e:          # the names said the reverse
                del out[game]
        elif not game and e not in out:
            alone.setdefault(r["of"][0], []).append(e)

    def game_of(e):
        seen = [e]
        while out.get(e):
            e = out[e]
            if e in seen:
                return min(seen[seen.index(e):])
            seen.append(e)
        return e

    def plainest(same):
        return min(same, key=lambda e: (not item(e), "standard" not in names[e].lower(), len(names[e]), e))
    groups = {}
    for e in sorted(out):
        groups.setdefault(game_of(e), set()).add(e)
    found = {}
    for game, same in [*groups.items(), *((None, set(same)) for same in alone.values())]:
        # Its own entry, or the store's standard edition of it: not a Deluxe one, whose name is not the game's.
        same = same | ({game} if game else set())
        known = [e for e in same if e in store and item(e) and (alike.fold(names[e]) == alike.fold(names[game])
                                                                or "standard" in names[e].lower())] if game and not item(game) else []
        first = plainest(known or same) if known or game is None else game
        found.update({e: first for e in same if e != first})
    return found


def lifted(scores: dict, editions: dict, store: dict) -> dict:
    """The scores, a game at least as well known as the best known of its editions by the store: Wikipedia's readers of a
    game may all be counted on the entry of the edition a store links to it."""
    out = dict(scores)
    for e, g in editions.items():
        if (store.get(e) or {}).get("kind") == "edition" and e in scores and scores[e][0] > (out.get(g) or [0])[0]:
            (renown, trend, critics), mine = (list(scores[e]) + [0, 0, 0])[:3], (list(out.get(g) or ()) + [0, 0, 0])[2]
            out[g] = [renown, trend, mine or critics]
    return out


def without_editions(gid: str, pairs: list, editions: dict) -> list:
    """A game's alike list with each edition replaced by its game, the game itself (and its own editions) out, once each."""
    mine = editions.get(gid, gid)
    seen = {}
    for o, s in pairs:
        o = editions.get(o, o)
        if o != gid and o != mine:
            seen[o] = max(s, seen.get(o, s))
    return list(seen.items())


FAMILY = 12             # games of its series a sheet shows, itself among them
NO_DAY = 90000000       # a store's "no date" (9998-12-31, 9999-12-31) and more


def first_day(sheet: dict) -> int:
    """The day a game first came out, YYYYMMDD (its month and day 0 where only the year or the month is known), 0
    when unknown: the earlier of its day on the platform and its first release anywhere (tools/retro.py)."""
    days = [sheet.get("release") or sheet.get("upcoming") or 0, int((sheet.get("first_release") or "0").replace("-", "").ljust(8, "0"))]
    return min((d for d in days if 0 < d < NO_DAY), default=0)


def around(entries: list, me) -> list:
    """The FAMILY games of a series out nearest to `me` (one of `entries`), oldest first, the undated last."""
    rows = sorted(entries, key=lambda e: (e.release or NO_DAY, e.name, e.ref))
    start = max(0, min(rows.index(me) - FAMILY // 2, len(rows) - FAMILY))
    return rows[start:start + FAMILY]


def entries_of(sheets_of: dict, one: dict, editions_of: dict, pics: dict, remakes: dict, bundles=frozenset()) -> tuple:
    """(alike.Games, {(platform, id): entry}) of all the sheets: an entry for each game with one sheet for
    all its platforms (`one`) and for each sheet not in one of those. An edition goes by its game's name (`editions_of`:
    {platform: {edition: game}}). `pics`: {(platform, id): the name of its picture}. One of `bundles` keeps its whole name: it is none of the
    games in it ("Mass Effect Legendary Edition")."""
    home = {}

    def entry(ref, at, sheet):
        mine = [sheets_of[p][g] for p, g in at.items()]
        traits, name = sheet.get("traits") or {}, sheet.get("name") or ""
        p, gid = next(iter(at.items()))
        named = (sheets_of[p].get(editions_of[p].get(gid)) or {}).get("name") or name
        found = {pics.get(where, "") for where in at.items()} | ({f"s{at['steam']}"} if "steam" in at and ref[0] == "u" else set())
        item = next((q for q in (ref[1], sheet.get("qid") or "") if re.match(r"^Q\d+$", q)), "")
        made = alike.Entry(
            ref, at, name, alike.fold(name) if not bundles.isdisjoint(at.items()) else alike.key(named), min(found - {""}, key=lambda x: ("sgi".find(x[0]), x), default=""),
            max((s.get("popular") or [0])[0] for s in mine), {company_key(c) for kind in COMPANIES for c in traits.get(kind) or ()},
            company_key((traits.get("developers") or [""])[0]), (traits.get("series") or [""])[0],
            min((d for d in map(first_day, mine) if d), default=0),
            item, remakes.get(item, ()))
        home.update(dict.fromkeys(at.items(), made))

    for qid, sheet in one.items():
        entry(("u", qid), {e["p"]: e["id"] for e in sheet["platforms"]}, sheet)
    for p, sheets in sheets_of.items():
        for gid, sheet in sheets.items():
            if (p, gid) not in home and sheet.get("unified"):
                home[p, gid] = next(home[e["p"], e["id"]] for e in one[sheet["qid"]]["platforms"])      # a store's second entry of the game
            elif (p, gid) not in home:
                entry((p, gid), {p: gid}, sheet)
    return alike.Games({e.ref: e for e in home.values()}.values()), home


def others(me, rows: list, games, platform: str = "", beyond=None) -> dict:
    """What a sheet says of other games, each in one place only: "family" (its series), "similar" (`rows`: [(entry,
    likeness, shared notions)], then `beyond`'s, tools/nearby.py) and "studio". Its editions are tools/shelf.py's. A row starts with
    the game's id on `platform`, or without one with its kind and id ("u" for a game with one sheet for all its
    platforms), and its name, without an edition's words."""
    def row(e, *more):
        out = [*([e.home[platform]] if platform else e.ref), e.name if e is me else alike.plain(e.name), *more]
        while len(out) > (2 if platform else 3) and not out[-1]:
            out.pop()
        return out

    def pic(e):
        return "" if (platform or e.ref[0]) == "steam" else e.pic
    out = {}
    family = games.family(me, platform) if me.series else []
    near, kin = games.sort_out(me, rows, platform, family, beyond.rows(me) if beyond else (), FILLED)
    family += kin
    if family and me.name:
        title = me.series if me.series and any(e.series == me.series for e in family) else alike.licence_name(me.name)
        shown = around([me, *family], me)
        out["family"] = [title, [row(e, e.release, pic(e)) for e in shown]]
    if near:
        out["similar"] = [row(e, score, pic(e), beyond.shared(me, e) if shared is None else shared) for e, score, shared in near[:SIMILAR]]
    studio = games.studio(me, [*family, *(e for e, *_ in near[:SIMILAR])], platform)
    if studio:
        out["studio"] = [row(e, pic(e)) for e in studio]
    return out


def mean(values: list):
    return round(sum(values) / len(values), 1) if values else None


def median(values: list):
    if not values:
        return None
    v = sorted(values)
    m = len(v) // 2
    return v[m] if len(v) % 2 else round((v[m - 1] + v[m]) / 2, 1)


def quantiles(values: list) -> list:
    """The 101 cut points of `values` (0 %, 1 % … 100 %): where a game stands among its platform's, on its sheet."""
    v = sorted(values)
    return [v[min(len(v) - 1, round(i * (len(v) - 1) / 100))] for i in range(101)] if v else []


def stats(platform: str, best: list, games: dict, names: dict, tags: dict, spelled: dict, pic, generated) -> dict:
    """A platform's figures, condensed at the build so the page reads one small file: how many named games,
    the critics' and renown's averages and spread, the releases by year, the most common genres, studios and
    publishers with their critics' average, the best rated and the hidden gems (critics high, renown low).
    `best` is [(id, [renown, trend, critics])], best known first; the named games only count."""
    rows = [(gid, list(sc) + [0, 0, 0]) for gid, sc in best if names.get(gid)]
    critics = [sc[2] for _, sc in rows if sc[2]]
    renown = [sc[0] for _, sc in rows]
    hist = [0] * 10
    for c in critics:
        hist[min(9, max(0, int(c) // 10))] += 1
    years, groups, per_year = {}, {"genres": {}, "developers": {}, "publishers": {}, "modes": {}}, {}
    for gid, sc in rows:
        game = games.get(gid)
        if not isinstance(game, dict):
            continue
        year = year_of(game)
        if year:
            years.setdefault(year, []).append(sc[2])
            per_year.setdefault(year, []).append((-sc[0], gid))
        traits = trait_names(game, tags, spelled)
        for kind, found in groups.items():
            for value in dict.fromkeys(traits.get(kind, ())):
                found.setdefault(value, []).append(sc)
    latest = sorted(years)[-STAT_YEARS:]

    def top(kind, need=1):
        found = [(v, scs) for v, scs in groups[kind].items() if len([x for x in scs if x[2]]) >= need]
        found.sort(key=lambda x: (-len(x[1]), x[0]))
        return [[v, len(scs), mean([x[2] for x in scs if x[2]]), mean([x[0] for x in scs])] for v, scs in found[:STAT_TOP]]

    rated = [(gid, sc) for gid, sc in rows if sc[2]]
    # A score from a handful of critics is noise among the unknown: the best rated are the best known quarter's
    # (renown at or above its third quartile), the hidden gems those with 85 or more known less than most and more
    # than the least known quarter (renown between its first quartile and its median).
    known = sorted(sc[0] for _, sc in rated)
    q = (lambda f: known[min(len(known) - 1, int(len(known) * f))]) if known else (lambda f: 0)
    best_rated = sorted([(g, sc) for g, sc in rated if sc[0] >= q(0.75)], key=lambda x: (-x[1][2], -x[1][0], x[0]))[:STAT_LIST]
    gems = sorted([(g, sc) for g, sc in rated if sc[2] >= 85 and q(0.25) <= sc[0] < q(0.5)],
                  key=lambda x: (-x[1][2], x[1][0], x[0]))[:STAT_LIST]

    def named(items):
        return [[g, names[g], sc[2], sc[0], *([pic(g, False)] if pic(g, False) else [])] for g, sc in items]

    return {
        "platform": platform, "generated": generated, "games": len(rows),
        "critics": {"n": len(critics), "mean": mean(critics), "median": median(critics), "hist": hist},
        "renown": {"mean": mean(renown), "median": median(renown), "q": quantiles(renown)},
        "years": [[y, len(years[y]), mean([c for c in years[y] if c])] for y in latest],
        # each of those years' best known games, for the timeline: {year: [[id, name, renown, picture], ...]}
        "by_year": {str(y): [[g, names[g], -r, *([pic(g, False)] if pic(g, False) else [])] for r, g in sorted(per_year[y])[:STAT_YEAR_LIST]] for y in latest},
        "genres": top("genres"), "developers": top("developers", 3), "publishers": top("publishers", 3),
        "modes": [[v, len(scs)] for v, scs in sorted(groups["modes"].items(), key=lambda x: (-len(x[1]), x[0]))[:6]],
        "best": named(best_rated), "gems": named(gems),
    }


REACH_KEPT = 6      # languages of a game's reach on its sheet


def reach_of(body: dict) -> dict:
    """{game: [[language, percent, rank, how many, ratio], …]} from a platform's reach.json: where the game is read on
    Wikipedia, its REACH_KEPT first languages by share, the ones nobody reads it in left out. `rank` (1 the most read)
    and `how many` games have one in the language are the file's `ranks` and `counts`; `ratio` is its share against
    the language's share of all the views (`base`): 2 is read twice as much there as games are. A row is only
    [language, percent] where the file has no rank; {} for a file of another shape."""
    languages, out = body.get("languages"), {}
    if not isinstance(languages, list) or not isinstance(body.get("games"), dict):
        return out
    ranks, counts, base = body.get("ranks"), body.get("counts"), body.get("base")
    ranks = ranks if isinstance(ranks, dict) else {}
    counts = counts if isinstance(counts, list) and len(counts) == len(languages) else None
    base = base if isinstance(base, list) and len(base) == len(languages) else None
    for gid, shares in body["games"].items():
        if isinstance(shares, list) and len(shares) == len(languages) and all(isinstance(x, int) for x in shares):
            mine = ranks.get(gid) if isinstance(ranks.get(gid), list) and len(ranks.get(gid)) == len(languages) else None
            found = []
            for i, (lang, x) in enumerate(zip(languages, shares)):
                if x <= 0 or not isinstance(lang, str):
                    continue
                row = [lang, x]
                if mine and counts and isinstance(mine[i], int) and mine[i] > 0:
                    row += [mine[i], counts[i]]
                    if base and isinstance(base[i], (int, float)) and base[i] > 0:
                        row.append(round(x / base[i], 1))
                found.append((x, lang, row))
            if found:
                out[gid] = [row for _, _, row in sorted(found, key=lambda r: (-r[0], r[1]))[:REACH_KEPT]]
    return out


def overall(everyone: dict) -> dict:
    """The figures of all the games of all the platforms, each game once, for a sheet of a game on several platforms
    (its standing among the platforms' games, not one's): {game: [[renown, trend, critics], …]}, a game's renown
    being its best across its platforms (as its sheet's) and its critics' score their mean."""
    renown = [max(sc[0] for sc in scs) for scs in everyone.values()]
    critics = [mean([sc[2] for sc in scs if sc[2]]) for scs in everyone.values() if any(sc[2] for sc in scs)]
    return {"games": len(renown), "critics": {"n": len(critics), "mean": mean(critics), "median": median(critics)},
            "renown": {"mean": mean(renown), "median": median(renown), "q": quantiles(renown)}}


ALL_LIST = 100          # games a list of all the platforms holds


def all_lists(pool: dict) -> dict:
    """The first page of all the platforms at once. `pool` has, for each of the lists (popular, trending, upcoming,
    recent), (key, platform, row) of every platform's list: key is the game's Wikidata item when it has one, so a
    game on several platforms is one row, the one of the platform that ranks it first (today's big platforms win a
    tie). Trending is ranked by the renown times the log of the rise, not by the rise alone. Each row is its platform's, with the platform in front: [platform, id, name, ...]."""
    def seat(platform):
        return PRIORITY.index(platform) if platform in PRIORITY else len(PRIORITY)
    order = {
        "popular": lambda x: (-x[2][2], seat(x[1]), x[1]),
        # A rise of 600 % on a game few know is not the first of all the platforms: the renown counts with the rise
        # (its logarithm, so a rise ten times larger is not ten times better).
        "trending": lambda x: (-x[2][2] * math.log1p(max(x[2][3], 0)), -x[2][2], seat(x[1]), x[1]),
        "upcoming": lambda x: (x[2][2], seat(x[1]), x[1]),
        "recent": lambda x: (-x[2][2], seat(x[1]), x[1]),
    }
    out = {"platform": "all"}
    for kind, by in order.items():
        seen, rows = set(), []
        for key, platform, row in sorted(pool.get(kind, ()), key=by):
            if key in seen:
                continue
            seen.add(key)
            rows.append([platform, *row])
        out[kind] = rows[:ALL_LIST]
    return out


def unify(entries: dict) -> dict:
    """One sheet for a game on several platforms: {platform: (id, sheet)} merged. Its name is the
    one most platforms give; each platform keeps its own figures (release, renown, reviews, ratings),
    the traits are the union (most platforms first). The other games it names are others()'s."""
    order = sorted(entries, key=lambda p: (PRIORITY.index(p) if p in PRIORITY else len(PRIORITY), p))
    out = {"platforms": []}
    count = {}
    for p in order:
        name = entries[p][1].get("name")
        if name:
            count[name] = count.get(name, 0) + 1
    if count:
        # Spellings that differ by case only are one name: its mixed case form wins over a shouting one.
        def weight(n):
            return (sum(c for m, c in count.items() if m.casefold() == n.casefold()), n != n.upper() and n != n.lower(), count[n])
        out["name"] = max(count, key=lambda n: (weight(n), -min(i for i, p in enumerate(order) if entries[p][1].get("name") == n)))
    for p in order:
        if entries[p][1].get("wd"):
            out["wd"] = entries[p][1]["wd"]          # the game's, the same on every platform
            break
    times = next((entries[p][1]["playtime"] for p in order if entries[p][1].get("playtime")), None)
    if times:
        out["playtime"] = times                 # the game's too
    traits = {}
    for p in order:
        gid, sheet = entries[p]
        entry = {"p": p, "id": gid}
        for k in ("name", "release", "upcoming", "popular", "reviews", "rating", "critics", "igdb_rating", "igdb_cover", "igdb_art", "views", "rise", "reach", "steam", "gamepass", "eaplay", "compatible", "devices", "xbox", "tech", "edition_of", "slug", "regions"):
            if k in sheet:
                entry[k] = sheet[k]
        out["platforms"].append(entry)
        for kind, values in (sheet.get("traits") or {}).items():
            for v in values:
                found = traits.setdefault(kind, {})
                seen = found.setdefault(same(kind, v), [0, len(found), v])     # "SEGA" and "Sega Corporation": the first one's
                seen[0] += 1
    merged = {kind: [seen[2] for seen in sorted(found.values(), key=lambda x: (-x[0], x[1]))] for kind, found in traits.items()}
    ordered = {k: merged[k] for k in TRAIT_KINDS if merged.get(k)}
    if ordered:
        out["traits"] = ordered
    first = earliest([entries[p][1]["first_release"] for p in order if entries[p][1].get("first_release")])
    if first:
        out["first_release"] = first                    # the game's: the earliest its platforms say
    links = {}
    for p in order:
        for other, ids in (entries[p][1].get("links") or {}).items():
            if other not in entries:
                for i in ids:
                    if i not in links.setdefault(other, []):
                        links[other].append(i)
    if links:
        out["links"] = links
    return out


def platform_files(data_dir: str, platform: str) -> dict:
    base = os.path.join(data_dir, "platforms", platform)
    return {k: read(os.path.join(base, f"{k}.json")) or {} for k in ("popular", "games", "upcoming", "similar", "editions", "relations", "names")}


def names_of(files: dict) -> dict:
    names = {gid: n for gid, n in (files["names"].get("games") or {}).items() if isinstance(n, str) and n}
    for gid, row in (files["upcoming"].get("games") or {}).items():
        if len(row) > 1 and row[1]:
            names[gid] = row[1]
    for gid, game in (files["games"].get("games") or {}).items():
        if isinstance(game, dict) and game.get("name"):
            names[gid] = game["name"]
    cleaned = {gid: game_title(n) for gid, n in names.items()}
    return {gid: n for gid, n in cleaned.items() if n}


def slim(sheet: dict) -> dict:
    """A sheet as its file holds it. That of a game with one sheet for all its platforms is on each of them a pointer
    to it, and its pictures' names are written short."""
    if sheet.get("unified"):
        return {"unified": True, "qid": sheet["qid"]}
    if sheet.get("tech"):
        return {**sheet, "tech": tech.slim(sheet["tech"])}
    if any(e.get("tech") for e in sheet.get("platforms") or ()):
        return {**sheet, "platforms": [{**e, "tech": tech.slim(e["tech"])} if e.get("tech") else e for e in sheet["platforms"]]}
    return sheet


def sharded(base: str, folder: str, entries: dict) -> int:
    """Writes entries over base/folder/<i>.json by shard(), SHARD_BYTES each
    on average; returns how many shards."""
    os.makedirs(os.path.join(base, folder), exist_ok=True)
    size = sum(len(json.dumps(s, separators=(",", ":"))) + len(g) + 4 for g, s in entries.items())
    shards = 1
    while size / shards > SHARD_BYTES:
        shards *= 2
    parts = [{} for _ in range(shards)]
    for gid, entry in entries.items():
        parts[shard(gid, shards)][gid] = entry
    for i, part in enumerate(parts):
        write(os.path.join(base, folder, f"{i}.json"), part)
    return shards


def build(data_dir: str, out_dir: str, then=None, given=(), brewed=None, given_series=(), played=None) -> dict:
    """Writes x/ into out_dir; returns {platform: summary} for the pages. `then` is given what the games' pages
    are made from (game_pages.build): every sheet, the editions, the games that get a page, the data's day. `given`: the items of the games that had one before; `given_series`: the same for the series'.
    `played`: tools/playtime.py's times, {a Wikidata item or "<platform>/<id>": …}."""
    links = reverse_links(read(os.path.join(data_dir, "links.json")))
    by_slug(links, (read(os.path.join(data_dir, "platforms", "gog", "games.json")) or {}).get("games") or {})
    summary = {}
    plats = platforms(data_dir)
    kept, sheets_of, editions_of, outside_of, similar_of, rarity_of, pics, lists_of = {}, {}, {}, {}, {}, {}, {}, {}
    wd = wdfacts.facts(common.reader(data_dir))      # what Wikidata says of a game: its site, ratings, team, engine, trailers
    for qid, texts in (common.reader(data_dir)("wikipedia/extracts.json").get("items") or {}).items():
        about = {l: t for l, t in texts.items() if l in extracts.LANGS and isinstance(t, str) and t} if isinstance(texts, dict) else {}
        if about and wdfacts.QID.match(str(qid)):
            wd.setdefault(qid, {})["about"] = about            # Wikipedia's first lines (tools/extracts.py)
    remakes = wdfacts.remakes(common.reader(data_dir))
    curves = trends.curves(common.reader(data_dir))  # the best known games' Wikipedia views a week
    seen = {}      # the names of studios and publishers of every platform, so a company is written one way on all
    files_of, names_on, name_of_item = {}, {}, {}

    def qid_on(platform, gid):
        game = (files_of[platform]["games"].get("games") or {}).get(gid)
        return (game.get("qid") if isinstance(game, dict) else "") or ((links.get(platform) or {}).get(gid) or [""])[0] or (gid if re.match(r"^Q\d+$", gid) else "")
    for platform in sorted(plats, key=lambda p: (PRIORITY.index(p) if p in PRIORITY else len(PRIORITY), p)):
        files = files_of[platform] = platform_files(data_dir, platform)
        found = files["games"]
        tally(found.get("games") or {}, found.get("tags") or {}, seen)
        names_on[platform] = names_of(files)
        for gid, name in names_on[platform].items():
            if qid_on(platform, gid):
                name_of_item.setdefault(qid_on(platform, gid), MACHINE_TAG.sub("", name) if platform == "xbox" else name)
    # The games on several of the platforms the data has (by Wikidata item): each has one sheet for all. links.json has the
    # stores' ids and today's consoles only: the older machines' games say their item themselves.
    where = {}
    for platform in plats:
        for qid, _ in (links.get(platform) or {}).values():
            where.setdefault(qid, set()).add(platform)
        for kind in ("popular", "games", "upcoming", "similar"):
            for gid in files_of[platform][kind].get("games") or ():
                if qid_on(platform, gid):
                    where.setdefault(qid_on(platform, gid), set()).add(platform)
    multi = {q for q, ps in where.items() if len(ps) > 1}
    spelled = spelled_of(seen)
    # How long a game takes: the one time of all its ids, the one most players answered for.
    played, played_as = played or {}, {}
    for key in played:
        platform, _, gid = key.partition("/")
        if gid and platform in files_of and qid_on(platform, gid):
            played_as.setdefault(qid_on(platform, gid), []).append(key)

    timed, modes_of = {k for k in played if "/" not in k} | set(played_as), {}

    def modes(platform, game):
        return trait_names(game, files_of[platform]["games"].get("tags") or {}, spelled).get("modes") or () if isinstance(game, dict) else ()
    for platform in plats if timed else ():
        for gid, game in (files_of[platform]["games"].get("games") or {}).items():
            if qid_on(platform, gid) in timed:
                modes_of.setdefault(qid_on(platform, gid), set()).update(modes(platform, game))

    def times_on(platform, gid):
        qid = qid_on(platform, gid)
        if f"{platform}/{gid}" not in played and qid not in timed:
            return None
        if playtime.endless(modes_of.get(qid) if qid in modes_of else modes(platform, (files_of[platform]["games"].get("games") or {}).get(gid))):
            return None
        return playtime.times_of(played, (f"{platform}/{gid}", *((qid, *played_as.get(qid, ())) if qid else ())))
    every_platform = []     # each platform's headline figures, side by side (x/stats.json)
    bundles = set()         # (platform, id) of the products that are several games, by their store
    pool = {"popular": [], "trending": [], "upcoming": [], "recent": []}   # every platform's lists, for the first page of all
    called, apart = {}, {}  # every platform's names, and those of its more.json, for the search of them all (tools/named.py)
    everyone = {}           # each game once, its scores on every platform it is on (x/all/stats.json)
    for platform in plats:
        files = files_of[platform]
        scores = files["popular"].get("games") or {}
        games = files["games"].get("games") or {}
        tags = files["games"].get("tags") or {}
        names = names_on[platform]
        upcoming = files["upcoming"].get("games") or {}
        similar = files["similar"].get("games") or {}
        rising = (read(os.path.join(data_dir, "platforms", platform, "trending.json")) or {}).get("games") or {}
        reach = reach_of(read(os.path.join(data_dir, "platforms", platform, "reach.json")) or {})
        # A game its own source leaves without a name has the one of another platform.
        every = sorted(set(scores) | set(games) | set(upcoming) | set(similar))
        for gid in every:
            if gid not in names and qid_on(platform, gid) in name_of_item:
                names[gid] = name_of_item[qid_on(platform, gid)]
        # A game's other editions are one game with it, not games of their own: titledb's (the Switch) and the ones the
        # names give (a name plus edition words, a company in common).
        own_links = links.get(platform) or {}

        def item(gid):
            game = games.get(gid)
            return (own_links.get(gid) or [""])[0] or (game.get("qid") if isinstance(game, dict) else "") or gid

        store, sold = files["relations"].get("games") or {}, files["relations"].get("names") or {}
        bundles |= {(platform, g) for g, r in store.items() if r.get("kind") == "bundle"}
        editions = edition_map(platform, names, games, files["editions"].get("games") or {}, item, remakes, store)
        scores = lifted(scores, editions, store)
        if platform in MODERN:
            editions = {**companions(names, games, editions), **editions}

        def qid_of(gid):
            return qid_on(platform, gid)
        stand = main_entries({g: qid_of(g) for g in every if qid_of(g) in multi and g not in editions}, scores, names, games)
        seconds = {g for g in every if stand.get(qid_of(g), g) != g}
        if platform == "xbox":
            names = off_machine(names, editions, seconds)
        # The games known by their name and their renown alone (Steam's past the first 40,000): the search finds them, they
        # have a sheet, and they are in nothing else.
        known = {g for g in names if g not in games and g not in upcoming} if platform in NAMED_ONLY else set()
        # In no list, nor the browse view, the figures, the sky and the calendars: what is on its game's sheet, what is no
        # game, and what has no name to show.
        outside_of[platform] = aside = {g for g in every if g in editions or g in known or not names.get(g)
                                        or (platform in MODERN and not alike.is_game(names[g])) or g in seconds}
        base = os.path.join(out_dir, "x", platform)
        os.makedirs(base, exist_ok=True)

        stores = tech.read(data_dir, platform)       # what the stores' own sources say: runs on, languages, ages, pictures

        def pic(gid, long_ok=True):
            return picture(platform, gid, games.get(gid), own_links.get(gid), stores.get(gid), long_ok)

        def with_pic(row, gid, long_ok=True):
            ref = pic(gid, long_ok)
            return row + [ref] if ref else row

        best = sorted(((g, s) for g, s in scores.items() if g not in aside), key=lambda kv: (-kv[1][0], kv[0]))
        trending = sorted(((g, s) for g, s in scores.items() if s[1] > 0 and g not in aside), key=lambda kv: (-kv[1][1], -kv[1][0], kv[0]))
        soon = sorted(((g, r) for g, r in upcoming.items() if g not in aside), key=lambda kv: (kv[1][0], kv[0]))
        recent, days = by_release(scores, games, aside, files["popular"].get("generated"))
        lists = {
            "platform": platform,
            "generated": files["popular"].get("generated"),
            "popular": [with_pic([g, names[g], *(list(s) + [0, 0, 0])[:3]], g) for g, s in best[:LIST]],
            "trending": [with_pic([g, names[g], *(list(s) + [0, 0, 0])[:3]], g) for g, s in trending[:LIST]],
            "upcoming": [with_pic([g, names[g], r[0], r[2] if len(r) > 2 else 0], g) for g, r in soon[:LIST]],
            "recent": [with_pic([g, names[g], r, scores[g][0]], g) for g, r in recent if names.get(g)][:RECENT_LIST],
        }
        for kind in pool:
            for row in lists[kind]:
                # The game's Wikidata item is its key: from links.json, or its own id on the platforms that key games by it.
                pool[kind].append(((own_links.get(row[0]) or [""])[0] or (row[0] if re.match(r"^Q\d+$", row[0]) else f"{platform}:{row[0]}"), platform, row))
        write(os.path.join(base, "days.json"), {"platform": platform, "days": {
            day: [with_pic([g, names[g], r, scores[g][0]], g) for g, r in rows if names.get(g)] for day, rows in days.items()}})

        def found_by(some):
            def row(g, n):
                game = editions.get(g, g)
                out = [game, n, (scores.get(game) or [0])[0]]
                if g != game and shelf.is_edition(n, names.get(game, "")):
                    out.append(shelf.label(n, names.get(game, ""), alike.plain(names.get(game, ""))))
                elif (store.get(g) or {}).get("kind") == "bundle":
                    out.append(len({alike.key(relations.short(names.get(o) or sold.get(o) or o)) for o in store[g]["of"]}))
                return out
            return sorted((row(g, n) for g, n in some.items()), key=lambda x: (-x[2], x[1], x[0]))
        called[platform] = [(g, n, editions.get(g, g)) for g, n in sorted(names.items()) if g not in known]
        write(os.path.join(base, "names.json"),
              # (an edition is found by its name, and opens its game; a 4th value is the edition's own part of the name, or
              # how many games a bundle has)
              found_by({g: n for g, n in names.items() if g not in known}))
        if known:
            write(os.path.join(base, "more.json"), found_by({g: names[g] for g in known}))
            apart[platform] = [(g, names[g], editions.get(g, g)) for g in sorted(known)]

        facets, pages = browse(best, games, names, tags, spelled, pic, lambda gid: times_on(platform, gid))
        rarity = {(kind, v): n for kind, values in facets.items() for v, n in values}
        generated = files["popular"].get("generated")
        figures = stats(platform, best, games, names, tags, spelled, pic, generated)
        write(os.path.join(base, "stats.json"), figures)
        for gid, sc in best:
            if names.get(gid):
                link = (links.get(platform) or {}).get(gid)
                everyone.setdefault(link[0] if link else f"{platform}:{gid}", []).append(list(sc) + [0, 0, 0])
        every_platform.append([platform, figures["games"], figures["critics"]["n"], figures["critics"]["mean"],
                               figures["renown"]["mean"], median([y for y, n, _ in figures["years"] for _ in range(n)])])
        os.makedirs(os.path.join(base, "browse"), exist_ok=True)
        for n, page in enumerate(pages):
            write(os.path.join(base, "browse", f"{n}.json"), {"page": n, **page})
        write(os.path.join(base, "facets.json"),
              {"platform": platform, "generated": generated, "page": PAGE, "pages": len(pages),
               "games": sum(len(p["games"]) for p in pages), "facets": facets})

        sheets = {}
        for gid in every:
            sheet = {}
            if names.get(gid):
                sheet["name"] = names[gid]
            if gid in scores:
                sheet["popular"] = scores[gid]
            game = games.get(gid)
            if isinstance(game, dict):
                traits = trait_names(game, tags, spelled)
                if traits:
                    sheet["traits"] = traits
                for k in ("release", "reviews", "rating", "critics", "gamepass", "eaplay", "compatible", "devices", "xbox", "qid", "slug", "igdb_rating", "igdb_cover", "igdb_art", "first_release"):
                    if game.get(k):
                        sheet[k] = game[k]
                if isinstance(game.get("steam"), dict):
                    sheet["steam"] = game["steam"]
            if times_on(platform, gid):
                sheet["playtime"] = times_on(platform, gid)
            if gid in curves.get(platform, ()):
                sheet["views"] = curves[platform][gid]
            if gid in reach:
                sheet["reach"] = reach[gid]
            if gid in rising and gid in scores and scores[gid][1] == rising[gid].get("trend"):    # both of the same day
                sheet["rise"] = {k: rising[gid][k] for k in ("trend", "langs", "peak", "igdb", "why") if k in rising[gid]}
            if gid in stores:
                sheet["tech"] = stores[gid]
            if gid in upcoming:
                sheet["upcoming"] = upcoming[gid][0]
            if gid in editions:
                sheet["edition_of"] = [editions[gid], names.get(editions[gid], "")]
            link = (links.get(platform) or {}).get(gid)
            if link:
                sheet["qid"] = sheet.get("qid") or link[0]
                sheet["links"] = {p: ids for p, ids in link[1].items() if p != platform or ids not in ([gid], [sheet.get("slug")])}
                if platform == "switch" and gid not in editions:       # the same game's title ids in the other regions
                    regions = [i for i in link[1].get(platform) or () if i != gid and i not in editions]
                    if regions:
                        sheet["regions"] = regions
            if qid_of(gid) in multi:
                sheet["qid"] = qid_of(gid)          # an older machine's game too, whose id is its item
            if sheet.get("qid") in wd:
                sheet["wd"] = wd[sheet["qid"]]
            if sheet.get("qid") in multi and gid not in editions:
                sheet["unified"] = True
                if stand[sheet["qid"]] == gid:
                    kept.setdefault(sheet["qid"], {})[platform] = (gid, sheet)
            sheets[gid] = sheet
            pics[platform, gid] = pic(gid)
        sheets_of[platform], editions_of[platform], rarity_of[platform], lists_of[platform] = sheets, editions, rarity, lists
        similar_of[platform] = {gid: without_editions(gid, pairs, editions) for gid, pairs in similar.items()}
        lists["games"] = len(sheets)
        lists["named"] = len(names)
        if known:
            lists["more"] = len(known)      # the names of more.json
        summary[platform] = {"games": len(sheets), "named": len(names), "popular": len(scores),
                             "upcoming": len(upcoming), "similar": len(similar), "browse": sum(len(p["games"]) for p in pages), "pages": len(pages),
                             "generated": files["popular"].get("generated")}
    # [platform, named games, games with a critics' score, critics' average, renown's average, median year of the last years]
    write(os.path.join(out_dir, "x", "stats.json"), {"platforms": sorted(every_platform, key=lambda r: -r[1])})
    os.makedirs(os.path.join(out_dir, "x", "all"), exist_ok=True)
    write(os.path.join(out_dir, "x", "all", "stats.json"), overall(everyone))
    if len(plats) > 1:
        write(os.path.join(out_dir, "x", "all", "lists.json"), dict(all_lists(pool), generated=max((summary[k].get("generated") or "" for k in summary), default="")))
    one = {q: dict(unify(entries), qid=q) for q, entries in kept.items()}
    games, home = entries_of(sheets_of, one, editions_of, pics, remakes, bundles)
    for group in games.all:
        also, (kind, ref) = sky.elsewhere(group, sheets_of), group[0].ref
        if also:        # the platforms it is on as another entry: its sheet names them, as its star does
            (one[ref] if kind == "u" else sheets_of[kind][ref])["also"] = also
    beside = shelf.Shelf(games, home, sheets_of, editions_of, {p: f["relations"] for p, f in files_of.items()})

    beyond = nearby.Nearby(games, sheets_of, outside_of)        # the games like a game, whoever made them

    def rows_of(platform, gid):
        """Its alike games on a platform: [(entry, likeness, shared notions)]."""
        sheets = sheets_of[platform]
        return [(home[platform, o], score, shared_traits(sheets[gid].get("traits") or {}, sheets[o].get("traits") or {}, rarity_of[platform]))
                for o, score in similar_of[platform].get(gid, ()) if o in sheets]

    shelves = {}            # an entry's ref: what tools/shelf.py puts beside it
    for qid, sheet in one.items():
        rows = {}
        for e in sheet["platforms"]:
            for row in rows_of(e["p"], e["id"]):
                if row[0].ref not in rows or row[1] > rows[row[0].ref][1]:
                    rows[row[0].ref] = row
        me = home[sheet["platforms"][0]["p"], sheet["platforms"][0]["id"]]
        sheet.update(others(me, list(rows.values()), games, beyond=beyond))
        shelves[me.ref] = beside.of(me)
        if shelves[me.ref]:
            sheet["shelf"] = shelves[me.ref]
    for platform, sheets in sheets_of.items():
        for gid, sheet in sheets.items():
            me = home[platform, gid]
            sheet.update(others(me, rows_of(platform, gid), games, platform, beyond))
            # An edition's sheet has its game's editions, itself among them.
            of = home.get((platform, editions_of[platform].get(gid)))
            if of and not sheet.get("unified") and shelf.is_edition(me.name, of.name):
                sheet["shelf"] = {k: v for k, v in beside.of(of).items() if k == "editions"}
            elif me.ref not in shelves:
                shelves[me.ref] = beside.of(me)
            if shelves.get(me.ref) and not sheet.get("unified"):
                sheet["shelf"] = shelves[me.ref]
    generated = max((summary[k].get("generated") or "" for k in summary), default="")
    found = sky.build(out_dir, sheets_of, outside_of, games, generated, {ref: beside.said(s) for ref, s in shelves.items() if s})
    write(os.path.join(out_dir, "x", "all", "names.json"), named.body(called, apart, found, games, home, sheets_of, qid_on, generated))
    paged = game_pages.choose(out_dir, one, sheets_of, editions_of, given)      # a sheet says when its game has a page
    raw = {p: {g: s["series"] for g, s in (f["games"].get("games") or {}).items() if isinstance(s, dict) and s.get("series")} for p, f in files_of.items()}
    whole = series.build(out_dir, games, one, sheets_of, outside_of, raw, bundles, paged, generated, given_series)
    paths.build(out_dir, games, sheets_of, beyond, whole)
    game_pages.resolver(out_dir, read(os.path.join(data_dir, "links.json")), one, sheets_of, (read(os.path.join(data_dir, "platforms", "switch2", "games.json")) or {}).get("games"))
    marked = homebrew.mark(brewed or {}, homebrew.links(), one, sheets_of, game_pages.item_of)      # a sheet says its homebrew
    if then:
        game_pages.write(os.path.join(out_dir, "g", "homebrew.json"), marked)
    for platform, sheets in sheets_of.items():
        base = os.path.join(out_dir, "x", platform)
        lists_of[platform]["shards"] = summary[platform]["shards"] = sharded(base, "g", {g: slim(s) for g, s in sheets.items()})
        write(os.path.join(base, "lists.json"), lists_of[platform])
    os.makedirs(os.path.join(out_dir, "x", "u"), exist_ok=True)
    write(os.path.join(out_dir, "x", "u", "meta.json"), {"shards": sharded(os.path.join(out_dir, "x"), "u", {q: slim(s) for q, s in one.items()}), "games": len(one)})
    if then:
        then(one, sheets_of, outside_of, paged, generated, whole)
    return summary


def write(path: str, body) -> None:
    with open(path, "w", encoding="utf-8") as f:
        f.write(json.dumps(body, ensure_ascii=False, separators=(",", ":")))       # (dump() encodes in Python, dumps() in C)
