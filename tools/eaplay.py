"""EA Play on the PC: which game each product of its list is.

The Microsoft Store has a PC product of its own for nearly every game of EA Play, beside the console's one, and
Wikidata names the console's. Its list of the PC (xbox.EAPLAY_LISTS) is thus read product by product:

- twins(): the console's product of the same game, among EA's or those one maker made. The game keeps its one entry
  in platforms/xbox/, which says `eaplay: ["console", "pc"]`;
- the others are games of their own there. tie() gives them, and the products of the console's list nothing ties yet, the
  group of links.json whose Steam (else GOG) title is theirs, marked as inferred, or none.

The names are compared without the platform and the edition they end with ("Battlefield 6 - PC", "Dead Space 2:
Collector's Edition"), which only holds among one publisher's games: tools/matching.py keeps its own, stricter rule
for the whole catalogs. In doubt (two games of that name, a year in the title that is not the game's) a product is tied to none.
"""
import re
import sys

import matching
import xbox

EA = {"electronic", "ea"}       # matching.makers_of("Electronic Arts"), ("EA")
_PLATFORM = re.compile(r"(?: (?:for|and|xbox one|xbox series x s|xbox|pc|windows))+$")
_WORDS = (r"(?:standard|digital|deluxe|complete|definitive|ultimate|premium|special|collectors|maximum|celebration|gold"
          r"|game of the year|goty|ea play|starter|planetary|n7|year \d+)")
_EDITION = re.compile(rf"(?: {_WORDS})+ (?:edition|pack)$| \d{{4}} edition$| (?:unlimited|goty|goty edition|gold)$")
_YEAR = re.compile(r" (?:19|20)\d\d$")
STORES = ("steam", "gog")
NEAR = 1                        # years between the one a title ends with and its game's first day


def keys(name):
    """(the title without its platform, the same without its edition), in one word each: "SimCity" and "Sim City"."""
    whole = re.sub(r"^ea sports (?=\w+ nfl)", "", _PLATFORM.sub("", matching.fold(name)))
    return whole.replace(" ", ""), _EDITION.sub("", whole).replace(" ", "")


def dated(name):
    """(the title's key without the year it ends with, that year), "Mass Effect (2007)"'s; (None, 0) without one."""
    found = _YEAR.search(matching.fold(name))
    return (keys(matching.fold(name)[:found.start()])[1], int(found.group())) if found else (None, 0)


def _title(product):
    return ((product.get("LocalizedProperties") or [{}])[0].get("ProductTitle")) or ""


def _makers(product):
    local = (product.get("LocalizedProperties") or [{}])[0]
    return matching.makers_of(local.get("PublisherName"), local.get("DeveloperName"))


def alone(lists, known):
    """The products of the PC's list no other source names: not on the console's, nor by Wikidata nor the Game Pass."""
    return {pid for pid, where in lists.items() if where == ["pc"] and pid not in known}


def _day(product):
    return matching.year_of(xbox.day_of((product.get("MarketProperties") or [{}])[0].get("OriginalReleaseDate")))


def twins(products, lists, known):
    """{PC product id: the id of the product of the same game Atlas has already}. `products`: the store's, by id;
    `lists`: {id: ["console", "pc"]}; `known`: the ids Wikidata or the Game Pass name."""
    mine, by_key = alone(lists, known), {}
    for pid, p in products.items():
        if pid in mine or p.get("ProductKind") != "Game":
            continue
        for n, key in enumerate(keys(_title(p))):
            by_key.setdefault((n, key), set()).add(pid)
    out = {}
    for pid in sorted(mine & set(products)):
        name = _title(products[pid])
        (whole, bare), (older, year) = keys(name), dated(name)
        makers = _makers(products[pid]) | EA

        def same(at, listed):
            return {o for o in by_key.get(at, ()) if _makers(products[o]) & makers and (o in lists or not listed)}
        # A game of the console's list first: the subscription has one edition of it on each.
        found = [same(at, listed) for listed in (True, False) for at in ((0, whole), (0, bare), (1, bare))]
        found += [{o for o in same((n, older), False) if abs(_day(products[o]) - year) <= NEAR} for n in (0, 1) if older]
        best = next((ids for ids in found if ids), None)
        if best:
            out[pid] = min(best)
    return out


def tie(games, inferred, catalogs, products, lists, known):
    """`games` and `inferred` (matching.link()'s, changed in place) with the products of EA Play no source ties to
    another store tied to the game Steam, else GOG, has under their title. How many were."""
    owner = {(p, i): g for g, ids in games.items() for p, values in ids.items() for i in values}
    by_key = {}
    for platform in STORES:
        for gid, name, year, makers in catalogs.get(platform) or ():
            if makers & EA:
                for key in set(keys(name)):
                    by_key.setdefault((platform, key), {})[gid] = year
    paired, tied = twins(products, lists, known), 0
    for pid in sorted(set(lists) & set(products) - set(paired)):
        if any(p in games.get(owner.get(("xbox", pid)), ()) for p in STORES):
            continue                    # Wikidata or IGDB knows it
        name = _title(products[pid])
        (whole, bare), (older, year) = keys(name), dated(name)
        for platform in STORES:
            found = by_key.get((platform, whole)) or by_key.get((platform, bare)) or {
                gid: day for gid, day in by_key.get((platform, older), {}).items() if abs(day - year) <= NEAR}
            if found:
                break
        if len({owner.get((platform, gid), gid) for gid in found}) != 1:
            continue
        gid = min(found)
        group = owner.get((platform, gid)) or matching.key_of([(platform, gid), ("xbox", pid)])
        mine = games.setdefault(group, {platform: [gid]})
        # Another product already: the same game's for another Xbox, or a game nobody told apart.
        if owner.get(("xbox", pid)) or any(bare not in keys(_title(products.get(other) or {})) for other in mine.get("xbox", ()) if other in products):
            continue
        mine["xbox"] = sorted([*mine.get("xbox", ()), pid])
        owner[("xbox", pid)] = owner[(platform, gid)] = group
        inferred.setdefault(group, {})["xbox"] = {"confidence": 0.8, "by": "title+maker+edition"}
        tied += 1
    print(f"eaplay: {len(alone(lists, known))} products of the PC alone, {len(paired)} of a game the store has for the "
          f"console; {tied} of the console or the PC tied to Steam's or GOG's", file=sys.stderr)
    return tied
