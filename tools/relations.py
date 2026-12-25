"""What a store's product is to a game, from what the store says it is made of
(platforms/gog/relations.json, platforms/xbox/relations.json):

- one game, with its DLCs or not: an edition of that game;
- several games: a bundle of them;
- no game (a season pass, a pack of DLCs): an addon.

{"schema": 1, "games": {"<id>": {"kind": "edition", "of": ["<game's id>"], "adds": ["<a DLC>", ...], "by": "store"}},
 "names": {"<id>": "<name>"}}

`names` gives the games of an `of` that the platform's games.json does not have (sold in a pack only): two editions of
the same one are one game all the same. A reader skips a `kind` it does not know.

A store's list is not all to be believed: a launcher holds games that are not it, a pack may hold a game to try
another. In doubt a product has no relation: an edition's name has to start as its game's does (named_after()), a game
sold under several games' titles is a launcher (HUB), and a product made of something the store no longer
shows is left alone when that could change what it is.
"""
import collections
import re

import alike
import common

EDITION, BUNDLE, ADDON = "edition", "bundle", "addon"
ADDS = 40           # things an edition is said to add
HUB = 3             # second titles under which a game is sold, from which it is a launcher of several
_SEVERAL = re.compile(r"\b(?:bundle|collection|trilogy|anthology|pack)\b|\+", re.I)
# The machine a game is for, at the end of its name: "X for Xbox One" and "X Xbox Series X|S" are one game.
_MACHINE = re.compile(r"(?:(?:[\s(\[–-]+|\s+(?:&|and)\s+)(?:for\s+)?(?:xbox(?:\s+one|\s+series\s+x\s*\|\s*s)?|windows(?:\s*1[01])?|pc)\s*[)\]]?)+\s*$", re.I)
_PREORDER = re.compile(r"[\s:|–-]*\bpre-?\s?order(?:\s+(?:bundle|edition))?\s*$", re.I)
# What a store calls a game and is none, beside one that is.
_BESIDE = re.compile(r"\blauncher\b|\bbonus contents?\b|\btest environment\b", re.I)
# A part of a game, and a number that makes another game of it ("Battlefield" and "Battlefield 6", not "20 Year Celebration").
_PART = re.compile(r"\b(?:episode|ep|chapters?)\b\.?\s*\d", re.I)
_SEQUEL = re.compile(r"\d{1,2}(?!\S| years?\b| th\b)")
_YEAR = re.compile(r"\((\d{4})\)")
# Words that say a product is a game with more or less in it, when its name leaves out its game's second title.
_SOLD_AS = re.compile(r"\b(?:edition|deluxe|bundle|pack|collection|complete|goty|soundtrack|ost|art\s?book|dlc|season|upgrade|pre-?order"
                      r"|standard|premium|ultimate|gold|xl|supporter|version)\b|\+", re.I)


class Product:
    """A store's product: its name, whether it is a game (or a pack of some) or what goes with one, what it is made of."""
    __slots__ = ("name", "game", "includes")

    def __init__(self, name: str, game: bool, includes=()):
        self.name, self.game, self.includes = name or "", game, tuple(includes)


def read(catalog: dict, contents: dict) -> dict:
    """{id: Product} of a store: `catalog`, {id: Product} of what it lists, and the `contents` collected for the rest of
    what its packs are made of ({id: {"type", "title", "includes"}}), which say what a pack listed holds too."""
    out = {i: Product(c.get("title"), c.get("type") in ("game", "pack"), c.get("includes") or ()) for i, c in contents.items()}
    for i, p in catalog.items():
        out[i] = Product(p.name, p.game, p.includes or (out[i].includes if i in out else ()))
    return out


def made_of(pid: str, products: dict) -> tuple:
    """(ids of the games, ids of the rest, False when some of it is unknown), the packs in it opened."""
    games, rest, whole, seen, due = [], [], True, {pid}, list(products[pid].includes)
    while due:
        i = due.pop(0)
        if i in seen:
            continue
        seen.add(i)
        p = products.get(i)
        if p is None:
            whole = False
        elif p.includes:
            due += p.includes
        else:
            (games if p.game and alike.is_game(p.name) else rest).append(i)
    beside = [g for g in games if _BESIDE.search(products[g].name)]
    if len(beside) < len(games):
        games, rest = [g for g in games if g not in beside], beside + rest
    return games, rest, whole


def short(name: str) -> str:
    """A name without the machine it says nor when it is bought."""
    name = _PREORDER.sub("", name) or name
    return _MACHINE.sub("", name) or name


def key(name: str) -> str:
    """What a game and its editions share, on whatever machine."""
    return alike.key(short(name))


def named_after(name: str, game: str) -> bool:
    """Whether a product's name starts as its game's: all of it, or its first title when words say how it is sold."""
    fold = lambda text: re.sub(r"^the ", "", alike.fold(text))      # noqa: E731
    mine, whole = fold(name) + " ", fold(alike.plain(game))
    titles = [fold(t) for t in alike._SEPARATOR.split(alike.plain(game))]
    if key(name) == key(game):
        return True
    if mine.startswith(whole + " "):
        return not _SEQUEL.match(mine[len(whole):].strip())
    return bool(titles[0]) and not _PART.search(" ".join(titles[1:])) and mine.startswith(titles[0] + " ") and mine.strip() != titles[0] and bool(_SOLD_AS.search(name))


def of(products: dict, listed) -> dict:
    """{product id: its relation} of those `listed` (the platform's games) that are made of others."""
    found, hub = {}, collections.defaultdict(set)
    for pid in listed:
        me = products.get(pid)
        if not me or not me.includes:
            continue
        games, rest, whole = made_of(pid, products)
        keys = {key(products[g].name) for g in games}
        if not games:
            if whole:
                found[pid] = (ADDON, [], rest)
            continue
        mine = key(me.name)
        sequel = any(k.startswith(mine + " ") and k[len(mine) + 1:].isdigit() for k in keys)
        if len(keys) > 1 and mine in keys and not sequel and not _SEVERAL.search(me.name):
            # Sold under one game's name with another beside it (its VR version, its first one, a launcher): that game's.
            # With its sequel, it is both.
            rest = [g for g in games if key(products[g].name) != mine] + rest
            games, keys = [g for g in games if key(products[g].name) == mine], {mine}
        years = {tuple(_YEAR.findall(products[g].name)) for g in games}
        if len(keys) > 1 or (mine not in keys and len(years) > 1):      # "Riven (1997)" and "Riven" are two games
            # "Crackdown 3" made of its campaign and its multiplayer: one game in parts, not several.
            if _SEVERAL.search(me.name) or not all(alike.fold(products[g].name).startswith(mine + " ") for g in games):
                found[pid] = (BUNDLE, games, rest)
        elif whole:
            found[pid] = (EDITION, games, rest)
            for g in games:
                title = alike.plain(me.name)
                if mine != key(products[g].name) and not _SOLD_AS.search(title):
                    hub[g].add(mine)
    for pid, (kind, games, rest) in list(found.items()):
        if kind == EDITION:
            name = products[pid].name
            games = [g for g in games if named_after(name, products[g].name)
                     and (key(name) == key(products[g].name) or len(hub[g]) < HUB)]
            if games:
                found[pid] = (kind, games, rest)
            else:
                del found[pid]
    stands = itself(found, products, listed)
    out = {}
    for pid, (kind, games, rest) in sorted(found.items()):
        games = list(dict.fromkeys(stands.get(g, g) for g in games))
        if pid in games:
            continue
        out[pid] = {"kind": kind, **({"of": games} if games else {}),
                    **({"adds": [products[r].name for r in rest if products[r].name][:ADDS]} if kind == EDITION and rest else {}),
                    "by": "store"}
    return out


def itself(found: dict, products: dict, listed) -> dict:
    """{id of a game the store lists in packs only: the pack that is that game, under its very name}. GOG sells "Fallout
    2" as a pack of the game and its extras: it is the game, not an edition of one nobody sees."""
    fold = lambda i: alike.fold(short(products[i].name))        # noqa: E731
    out = {}
    for pid, (kind, games, _) in sorted(found.items()):
        for g in games if kind == EDITION else ():
            if g not in listed and fold(g) == fold(pid):
                out.setdefault(g, pid)
    return out


def names(relations: dict, products: dict, listed) -> dict:
    """{id: name} of the games the relations name that are not `listed`."""
    return {g: products[g].name for g in sorted({g for r in relations.values() for g in r.get("of", ())}) if g not in listed}


def payload(platform: str, day: str, source: str, products: dict, listed) -> dict:
    """relations.json's body for `listed`, the ids of the platform's games."""
    found = of(products, listed)
    return {"platform": platform, "generated": day, "schema": common.SCHEMA, "source": source, "games": found,
            "names": names(found, products, listed)}
