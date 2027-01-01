"""The games like a game by what they are (their genres, themes, moods, ways of playing), whoever made them.

similar.json (tools/features.py, tools/steam.py) weighs a shared series and a shared studio the most, so that a well-known
game's twelve places go to its own series and its studio's, which its sheet shows in rows of their own: "Hollow Knight"
had no game like it left. This fills the row (site_data.others()), and links the games of tools/paths.py.

Only the atlas's own notions are compared (tools/taxonomy.py), each by how rare it is among the POOL best known games, a
cosine over weighted sets as in features.similar(). A game proposed is one of those, so that the row leads to games worth
the visit; it shares SHARED notions at least, one of them less common than COMMON, and is LIKE alike at least. A game little
is known of gets none rather than a guess.
"""
import collections
import heapq
import math

import alike
from taxonomy import KINDS

POOL = 6000         # the best known games, those proposed
KEPT = 40           # the nearest kept for a game, before those of its series and its studio are taken out
SHARED = 4
LIKE = 0.5
COMMON = 0.15       # of the pool: a notion more games have ("action") makes no two games neighbours by itself
WEIGHT = {"genres": 1.0, "themes": 1.0, "gameplay": 1.0, "styles": 0.8, "moods": 0.8, "perspectives": 0.5, "content": 0.3, "access": 0.3, "modes": 0.3}
LETTER = {kind: letter for letter, kind in KINDS.items()}
TOLD = 3            # shared notions said of two games
STRONG = {"genres", "themes", "gameplay", "styles", "moods"}


class Nearby:
    """`games`: site_data's alike.Games; `sheets_of`, `outside_of`: {platform: {id: sheet}}, {platform: the ids in no list}."""

    def __init__(self, games, sheets_of: dict, outside_of: dict, pool: int = POOL):
        self.games, self.sheets_of, self.found, self.read = games, sheets_of, {}, {}
        known = []
        for group in games.all:
            lead = group[0]
            if lead.renown > 0 and alike.is_game(lead.name) and any(gid not in outside_of.get(p, ()) for e in group for p, gid in e.home.items()):
                known.append((-max(e.renown for e in group), lead.name, lead.ref, lead, self.notions(lead)))
        known.sort(key=lambda k: k[:3])
        self.pool = [(-r, lead, notions) for r, _, _, lead, notions in known[:pool] if notions]
        self.count = count = collections.Counter(n for _, _, notions in self.pool for n in notions)
        self.weight = {n: WEIGHT[n[0]] * math.log(1 + len(self.pool) / c) for n, c in count.items()}
        self.square = {n: w ** 2 for n, w in self.weight.items()}
        self.size = [self._size(notions) for _, _, notions in self.pool]
        self.holders = collections.defaultdict(list)
        for i, (_, _, notions) in enumerate(self.pool):
            for n in notions:
                if n[0] in STRONG and count[n] <= max(COMMON * len(self.pool), 3):
                    self.holders[n].append(i)

    def _size(self, notions) -> float:
        return math.sqrt(sum(self.weight.get(n, 0) ** 2 for n in notions)) or 1.0

    def notions(self, e) -> frozenset:
        """What a game is, by all its platforms: {(kind, key)}."""
        group = self.games.group.get(e.ref, (e,))
        ref = group[0].ref
        if ref not in self.read:
            self.read[ref] = frozenset((kind, value) for one in group for p, gid in one.home.items()
                                       for kind in WEIGHT for value in (self.sheets_of[p][gid].get("traits") or {}).get(kind) or ())
        return self.read[ref]

    def shared(self, a, b) -> list:
        """The notions two games have in common, the rarest first, as "<letter>:<key>" (site_data.shared_traits())."""
        both = [n for n in self.notions(a) & self.notions(b) if n[0] in STRONG]
        return [f"{LETTER[k]}:{v}" for k, v in sorted(both, key=lambda n: (self.count.get(n, 0), n))[:TOLD]]

    def of(self, e) -> list:
        """[(entry, likeness 1..100)], the nearest first and, of two as near, the better known."""
        mine = self.notions(e)
        if mine not in self.found:
            self.found[mine] = self._near(mine)
        return [(self.pool[i][1], score) for i, score in self.found[mine]]

    def rows(self, e):
        """The same as rows of alike.Games.sort_out(), worked out when they are asked for."""
        yield from ((o, score, None) for o, score in self.of(e))

    def _near(self, mine) -> list:
        if len(mine) < SHARED:
            return []
        size, seen, rows = self._size(mine), set(), []
        for n in mine:
            seen.update(self.holders.get(n, ()))
        for i in seen:
            shared = mine & self.pool[i][2]
            if len(shared) < SHARED:
                continue
            like = sum(map(self.square.__getitem__, shared)) / (size * self.size[i])
            if like >= LIKE:
                rows.append((like * (0.7 + 0.3 * self.pool[i][0] / 100), -i, round(like * 100)))
        return [(-i, score) for _, i, score in heapq.nlargest(KEPT, rows)]
