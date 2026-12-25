"""The names the sky does not have, for the explorer's whole search: x/all/names.json. With the sky's own pages
(tools/sky.py) it holds every name of every platform, each game once with all its platforms, where the platforms' own
names.json say a game once a platform.

    {"schema", "generated",
     "platforms": [ids],
     "stars":     [[after, name, …], …]   the other names a star's game goes by on a platform ("Watch Dogs2"), or an
                                          edition's its star does not say; `after`: how many stars without one stand
                                          between it and the one before
     "games":     [[ref, name, picture, [numbers in platforms], year, name, …], …]
                                          the games that are no star (nothing ranks them), by name: `year` 0 when unknown,
                                          then their other names
     "apart":     {platform: [ids]}       the platforms with a more.json (Steam's least known games, too many to be here),
                                          and its games not to be listed from it: a star, or one of `games`, is the same}

A name says nothing new when it reads as the game's own does (alike.fold(): no signs, accents nor case).
"""
import sky
from alike import fold

SCHEMA = 1


def ref_of(entry) -> str:
    return entry.ref[1] if entry.ref[0] == "u" else "/".join(entry.ref)


def _others(name: str, names, beside=()) -> list:
    """Of `names`, those the words of `name` or of one of its editions (`beside`) would not find, each once."""
    known, out = [fold(name), *(fold(f"{name} {label}") for label in beside)], []
    for n in sorted(names, key=lambda n: (len(n), n)):
        if fold(n) and not any(fold(n) in k for k in known):
            known.append(fold(n))
            out.append(n)
    return out


def body(rows: dict, apart: dict, found: list, games, home: dict, sheets_of: dict, item_on, generated: str) -> dict:
    """`rows`: {platform: [(id, name, the game's id)]}, `apart` the same of the more.json files; `found`: sky.stars();
    `games`, `home`: site_data.entries_of(); `item_on(platform, id)`: a game's Wikidata item, "" for none."""
    star = {s["ref"]: i for i, s in enumerate(found)}
    lead = {e.ref: group[0] for group in games.all for e in group}
    whole = {group[0].ref: group for group in games.all}
    by_item = {e.item: e for group in games.all for e in group if e.item}

    def game_of(platform, gid, own):
        """The entry that stands for the game of a name; None when it has no sheet to open (a title of another country's
        store no source ties to a game)."""
        e = home.get((platform, gid)) or by_item.get(item_on(platform, own))
        return lead.get(e.ref, e) if e else None
    called, rest, same = {}, {}, {p: [] for p in apart}
    for platform, mine in rows.items():
        for own, name, gid in mine:
            game = game_of(platform, gid, own)
            if game:
                (called if ref_of(game) in star else rest).setdefault(game.ref, (game, set()))[1].add(name)
    for platform, mine in apart.items():
        for own, name, gid in mine:
            game = game_of(platform, gid, own)
            if game and (ref_of(game) in star or game.ref in rest or game.ref != (platform, gid)):
                same[platform].append(gid)
                # (one that stands for no other entry's game is only itself there)
                if ref_of(game) in star:
                    called.setdefault(game.ref, (game, set()))[1].add(name)
                elif game.ref in rest:
                    rest[game.ref][1].add(name)
    stars, last = [], -1
    for i, (game, names) in sorted((star[ref_of(game)], (game, names)) for game, names in called.values()):
        others = _others(found[i]["name"], names, found[i]["beside"] if isinstance(found[i]["beside"], list) else ())
        if others:
            stars.append([i - last - 1, *others])
            last = i
    listed = []
    for game, names in rest.values():
        sheets = [(p, sheets_of[p][gid]) for e in whole.get(game.ref, [game]) for p, gid in e.home.items()]
        years = [d[:4] for _, s in sheets for d in sky.said(s)]
        on = set().union(*(sky.shops(p, s) for p, s in sheets))
        listed.append((ref_of(game), game.name, "" if game.ref[0] == "steam" else game.pic, on, int(min(years, default="0")), _others(game.name, names)))
    platforms = sorted({p for g in listed for p in g[3]})
    listed.sort(key=lambda g: (fold(g[1]), g[0]))
    return {"schema": SCHEMA, "generated": generated, "platforms": platforms, "stars": stars,
            "games": [[ref, name, pic, [platforms.index(p) for p in sorted(on)], year, *others] for ref, name, pic, on, year, others in listed],
            "apart": {p: sorted(set(ids)) for p, ids in same.items()}}


def errors(body: dict, refs: list) -> list:
    """What is wrong with x/all/names.json, the sky's games being `refs`: a game there is twice or is a star, one with no
    name or platform, a star that is not there."""
    out, here = [], [g[0] for g in body["games"]]
    if len(set(here)) < len(here) or not set(refs).isdisjoint(here):
        out.append("x/all/names.json: a game twice, or one the sky has")
    if any(not g[1] or not g[3] or not all(0 <= k < len(body["platforms"]) for k in g[3]) for g in body["games"]):
        out.append("x/all/names.json: a game without a name or a platform")
    if sum(row[0] + 1 for row in body["stars"]) > len(refs) or any(len(row) < 2 or row[0] < 0 for row in body["stars"]):
        out.append("x/all/names.json: names of a star that is not there")
    return out
