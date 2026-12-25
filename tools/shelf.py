"""What stands beside a game on its sheet, its page and its data (`shelf`; explore/editions.js shows it):

- `editions`: its editions, each once whatever stores sell it: {"name", "label" (its name without the game's), "main"
  (true: the game itself is sold as this one), "id" (its Wikidata item) or none, "on": [{"platform", "id", "release",
  "players", "adds", "store"}]}. `adds`: what a store says it has besides the game (tools/relations.py), without the
  game's name; [] where the store says it is made of the game and nothing else, none where no store says.
- `bundles`: the products of several games it is in: {"name", "platform", "id", "games" (how many, when they are known)};
- `contains`: on such a product, its games: {"name", "id" or "platform" and "id", "pic"}, no id for one with no sheet;
- `remake_of`, `remakes`: the game it was made anew from, and those made anew from it, by Wikidata: {"name", "id", "year"}.

An `id` alone is a Wikidata item, with a `platform` it is that platform's. Facts only: an edition no store tells the
content of has its name, its day and its players, and nothing is said of what is in it.
"""
import functools
import re

import alike
import common
import game_pages
import relations

EDITIONS = 12       # editions a sheet names
BUNDLES = 8
_WORD = re.compile(r"[^\W_]+")


@functools.lru_cache(maxsize=None)
def _start(game: str):
    words = _WORD.findall(re.sub(r"['’]", "", game))
    apart = r"(?:['’]?)"        # "Baldur's" and "Baldurs"
    return re.compile(r"^\W*(?:the\W+)?" + r"[\W_]*".join(apart.join(map(re.escape, w)) for w in (words[1:] if words[0].lower() == "the" and len(words) > 1 else words))
                      + r"(?![^\W_])[^\w#]*", re.I) if words else None


def label(name: str, *games: str) -> str:
    """A product's name without that of its game, the first of `games` it starts with: "Moss: Deluxe Edition" -> "Deluxe
    Edition". Its whole name when it starts with none, or when nothing or a mere number is left."""
    name = common.clean_name(name, None)
    for game in games:
        start = _start(game or "")
        rest = start.sub("", name, count=1) if start else name
        rest = rest.strip(" -–—:,")
        if rest.count(")") > rest.count("("):
            rest = rest.replace(")", "", 1).strip()
        if rest and rest != name.strip() and re.search(r"[^\W\d_]", rest):
            return rest[0].upper() + rest[1:]
    return name


def is_edition(name: str, game: str) -> bool:
    """Whether a product tied to a game is an edition to name: no demo nor season pass, and not the game under its very name."""
    return bool(name) and alike.is_game(name) and not alike.companion_of(name) and alike.fold(name) != alike.fold(game)


class Shelf:
    """`games` and `home` of site_data.entries_of(), every sheet, {platform: {edition: game}}, {platform: relations.json}."""

    def __init__(self, games, home: dict, sheets_of: dict, editions_of: dict, relations_of: dict):
        self.games, self.home, self.sheets_of, self.editions_of = games, home, sheets_of, editions_of
        self.relations = {p: r.get("games") or {} for p, r in relations_of.items()}
        self.names = {p: r.get("names") or {} for p, r in relations_of.items()}
        self.known, self.packs, self.bundles, self.items, self.anew = {}, {}, {}, {}, {}
        for p, editions in editions_of.items():
            for e, g in sorted(editions.items()):
                if (p, e) in home and (p, g) in home:
                    self.known.setdefault((p, g), []).append((p, e))
        for p, found in self.relations.items():
            for e, r in sorted(found.items()):
                if r.get("kind") == relations.EDITION and (p, e) in home:
                    for g in r.get("of") or ():
                        self.packs.setdefault((p, g), editions_of[p].get(e, e))
        for p, found in self.relations.items():
            for b, r in sorted(found.items()):
                if r.get("kind") == relations.BUNDLE and (p, b) in home:
                    for e in {id(x): x for x in (self.entry(p, g) for g in r.get("of") or ()) if x}.values():
                        self.bundles.setdefault(e.ref, []).append((p, b))
        for group in games.all:
            for e in group:
                if e.item:
                    self.items.setdefault(e.item, group[0])
        for lead in {id(x): x for x in self.items.values()}.values():
            for e in self.anew_from(lead):
                self.anew.setdefault(e.ref, []).append(lead)

    def entry(self, p: str, gid: str):
        """The game a store's id is, as the site shows it: its own entry, or the pack that stands for it; None for none."""
        gid = self.editions_of[p].get(gid, gid) if (p, gid) in self.home else self.packs.get((p, gid), "")
        found = self.home.get((p, gid))
        return self.games.stands(found) if found and alike.is_game(found.name) else None

    def anew_from(self, me) -> list:
        return [self.items[q] for q in sorted(me.remakes) if q in self.items and self.items[q].ref != me.ref and alike.remake(me, self.items[q])]

    def told(self, p: str, gid: str, names: tuple) -> dict:
        """What a store says of one of its products."""
        sheet, entry = self.sheets_of[p][gid], {"p": p, "id": gid, **self.sheets_of[p][gid]}
        day, facts, made = game_pages.day_on(entry), game_pages.facts(entry), self.relations[p].get(gid) or {}
        out = {"platform": p, "id": gid, "release": game_pages.iso(day) if day else "", "players": facts.get("players"),
               "store": game_pages.store_page(entry, sheet.get("links") or {})}
        out = {k: v for k, v in out.items() if v}
        if made.get("kind") == relations.EDITION:
            out["adds"] = list({alike.fold(x): x for x in (label(a, *names) for a in made.get("adds") or ())}.values())
        return out

    def editions(self, me, group: list) -> list:
        at = [(p, g) for e in group for p, g in e.home.items()]
        base = [self.names[p].get(g) or self.sheets_of[p].get(g, {}).get("name") or "" for p, i in at for g in (self.relations[p].get(i) or {}).get("of") or ()]
        names = (me.name, *dict.fromkeys(base), alike.plain(me.name))
        found = {}
        ids = [x for where in at for x in self.known.get(where, ())]
        ids += [x for e in self.games.editions(me) for x in e.home.items()]
        for p, gid in dict.fromkeys(ids):
            e = self.home[p, gid]
            name = self.sheets_of[p][gid].get("name") or ""
            if (p, gid) in me.home.items() or not is_edition(name, me.name):
                continue
            row = found.setdefault(alike.fold(name), {"name": name, "label": label(name, *names), "renown": e.renown, "on": []})
            if e.ref[0] == "u":
                row["id"] = e.ref[1]
            if all(o["platform"] != p for o in row["on"]):
                row["on"].append(self.told(p, gid, names))
        if not found:
            return []
        rows = sorted(found.values(), key=lambda r: (-r["renown"], r["name"]))[:EDITIONS]
        rows.sort(key=lambda r: (max((len(o.get("adds") or ()) for o in r["on"]), default=0), min((o.get("release", "9") for o in r["on"]), default="9")))
        # The game may be sold as one of them only ("Moss: Definitive Edition" with no "Moss" beside it).
        mine = [self.told(p, g, names) for p, g in me.home.items() if (self.relations[p].get(g) or {}).get("kind") == relations.EDITION]
        if any(o.get("adds") for o in mine):
            rows.insert(0, {"name": me.name, "label": label(me.name, *names[1:]), "main": True, "on": mine})
        return [{k: r[k] for k in ("name", "label", "main", "id", "on") if r.get(k)} for r in rows]

    def link(self, e) -> dict:
        return {"name": e.name, **({"id": e.ref[1]} if e.ref[0] == "u" else {"platform": e.ref[0], "id": e.ref[1]})}

    def of(self, me) -> dict:
        """The shelf of an entry's sheet."""
        group = self.games.group.get(me.ref) or [me]
        out = {"editions": self.editions(me, group)}
        boxes = {}
        for e in group:
            for p, b in self.bundles.get(e.ref, ()):
                if (p, b) not in me.home.items():
                    n = len(self.held(p, b))
                    boxes.setdefault(alike.fold(self.home[p, b].name), {"name": self.home[p, b].name, "platform": p, "id": b, **({"games": n} if n else {})})
        out["bundles"] = sorted(boxes.values(), key=lambda b: (b.get("games", 0), b["name"]))[:BUNDLES]
        out["contains"] = next((self.held(p, g, True) for p, g in me.home.items() if (self.relations[p].get(g) or {}).get("kind") == relations.BUNDLE), [])
        for key, rows in (("remake_of", self.anew_from(me)), ("remakes", self.anew.get(group[0].ref, ()))):
            out[key] = [{**self.link(e), **({"year": e.release // 10000} if e.release else {})} for e in rows]
        return {k: v for k, v in out.items() if v}

    def held(self, p: str, bundle: str, pictures=False) -> list:
        """The games of a bundle, each once (a store may count the one of each console), with their `pictures` for the sheet; none
        when only one of them has a name: that says nothing of the bundle."""
        out = {}
        for g in self.relations[p][bundle].get("of") or ():
            e = self.entry(p, g)
            name = e.name if e else relations.short(common.clean_name(self.names[p].get(g) or self.sheets_of[p].get(g, {}).get("name"), None))
            if name:
                out.setdefault(alike.key(name), {**self.link(e), **({"pic": e.pic} if pictures and e.pic and e.ref[0] != "steam" else {})} if e else {"name": name})
        return list(out.values()) if len(out) > 1 else []

    def said(self, shelf: dict):
        """A game's shelf in a list's row: the labels of its editions, or how many games a bundle has."""
        return len(shelf["contains"]) if shelf.get("contains") else [r["label"] for r in shelf.get("editions") or () if not r.get("main")]
