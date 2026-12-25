"""What the sky's games are sifted by in "Browse" over every platform (explore/skybrowse.js), beside what x/sky.json
and x/sky/genres.json say: a file a kind, read when a visitor opens that filter or an address asks for it, so that the
first screen carries none of it.

- x/sky/by/<kind>.json, for each of KINDS: {"schema", "generated",
    "values"  the notions' keys (tools/taxonomy.py) or the names there are, the one most games have first,
    "sets"    [[numbers in `values`], …], the combinations there are,
    "stars"   each star's number in `sets`, a column as those of x/sky.json (uint16)}
  A value VALUES others are more common than, or that a single game has, is left out.
- x/sky/scores.json: {"schema", "generated", "critics", "atlas"}: two columns (uint8), what the critics give a game and
  its Atlas score as its sheet has them, 0 for none. What the lists are sorted by.

Python's standard library only.
"""
import array
import base64
import gzip
import json
import os
import sys
from collections import Counter

SCHEMA = 1
KINDS = ("themes", "modes", "perspectives", "styles", "moods", "gameplay", "content", "access", "series", "developers", "publishers", "tags")
VALUES = 300            # as a platform's own menus (site_data.FACET_VALUES)
BUDGET = 100_000        # bytes, gzipped: what a filter opened on a phone may cost


def score(entries: list) -> int:
    """The Atlas score of a game's entries, 0 when no signal backs it: `atlasScore()` of explore/facts.js.
      critics 35 %  the critics' score, store 30 %  the stores' good reviews pulled toward 70 as if 40 more were read,
      players 15 %  IGDB's players' rating (20 ratings or more) pulled toward 70 as if 30 more were read,
      reach 20 %  the square root of the renown back on 100; the weights are worked out over the signals there are,
      and one of the three quality signals at least is needed."""
    parts = []                                                  # [value, weight]
    said = critics(entries)
    if said:
        parts.append((said, 0.35))
    reviews = [r for e in entries for r in (e.get("reviews"), e.get("rating")) if r and r[0]]
    n = sum(r[0] for r in reviews)
    if n:
        parts.append(((sum(r[0] * r[1] for r in reviews) + 40 * 70) / (n + 40), 0.3 * (n / (n + 100))))
    players = [e["igdb_rating"] for e in entries if e.get("igdb_rating") and e["igdb_rating"][1] >= 20]
    n = sum(r[1] for r in players)
    if n:
        parts.append(((sum(r[1] * r[0] for r in players) + 30 * 70) / (n + 30), 0.15 * (n / (n + 30))))
    if not parts:
        return 0
    renown = max((e["popular"][0] for e in entries if e.get("popular")), default=0)
    if renown > 0:
        parts.append((100 * (renown / 100) ** 0.5, 0.2))
    return int(sum(v * w for v, w in parts) / sum(w for _, w in parts) + 0.5)


def critics(entries: list) -> float:
    """The mean of what the critics give a game's entries, 0 for none."""
    said = [e["popular"][2] for e in entries if e.get("popular") and len(e["popular"]) > 2 and e["popular"][2]]
    return sum(said) / len(said) if said else 0


def kept(found: list, kind: str) -> list:
    """The values of a kind the menus have, the one most games have first."""
    count = Counter(v for s in found for v in set(s["traits"].get(kind) or ()))
    return [v for v, n in sorted(count.items(), key=lambda x: (-x[1], x[0])) if n > 1][:VALUES]


def build(folder: str, found: list, generated: str, numbered, column) -> None:
    """Writes the files of sky.stars() under `folder` (x/sky); numbered() and column() are tools/sky.py's."""
    os.makedirs(os.path.join(folder, "by"), exist_ok=True)

    def write(name, body):
        with open(os.path.join(folder, name), "w", encoding="utf-8") as f:
            json.dump({"schema": SCHEMA, "generated": generated, **body}, f, ensure_ascii=False, separators=(",", ":"))
    for kind in KINDS:
        values = kept(found, kind)
        if values:
            there = set(values)
            sets, stars = numbered(values, [sorted(there.intersection(s["traits"].get(kind) or ())) for s in found])
            write(f"by/{kind}.json", {"values": values, "sets": sets, "stars": stars})
    write("scores.json", {k: column("B", [s[k] for s in found]) for k in ("critics", "atlas")})


def errors(folder, games: int) -> list:
    """What is wrong in a built site's files (tools/sky.py's errors()): a column that does not have every star, a value
    no star has or that is there twice, a file over BUDGET. `folder`: x/sky, a Path."""
    out = []

    def values_of(kind, text):
        values = array.array(kind, base64.b64decode(text))
        if sys.byteorder == "big":
            values.byteswap()
        return values
    for path in sorted((folder / "by").glob("*.json")):
        raw, where = path.read_bytes(), f"x/sky/by/{path.name}"
        body = json.loads(raw)
        stars, used = values_of("H", body["stars"]), Counter()
        if len(stars) != games:
            out.append(f"{where}: {len(stars)} stars, not {games}")
        if stars and max(stars) >= len(body["sets"]):
            out.append(f"{where}: a star of a set that is not there")
            continue
        for number, n in Counter(stars).items():
            for v in body["sets"][number]:
                used[v] += n
        if set(used) != set(range(len(body["values"]))) or len(set(body["values"])) != len(body["values"]):
            out.append(f"{where}: values no game has, or there twice")
        elif [used[k] for k in range(len(used))] != sorted(used.values(), reverse=True):
            out.append(f"{where}: its values are not the most common first")
        weight = len(gzip.compress(raw, 6))
        if weight > BUDGET:
            out.append(f"{where}: {weight} bytes gzipped, more than {BUDGET}")
    scores = json.loads((folder / "scores.json").read_bytes())
    for name in ("critics", "atlas"):
        said = values_of("B", scores[name])
        if len(said) != games or max(said, default=0) > 100:
            out.append(f"x/sky/scores.json: {name} is not a score out of 100 for each of {games} stars")
    return out
