#!/usr/bin/env python3
"""The addresses the site has given to games (g/<Wikidata item>/), read from the site itself before it is built again:
an address is kept by whoever has it, so a game that leaves the best known ones keeps its page (tools/game_pages.py).

    python3 tools/given.py <file>

<file> gets {"schema": 1, "games": [items]}, for tools/build_site.py: the live site's g/given.json, which holds every
address of the builds before it. An answer that is not one stops the run: a build that knew nothing of them would take
addresses away.

Python's standard library only.
"""
import json
import re
import sys
import urllib.request

import common

SCHEMA = 1
SITE = "https://atlas.boreale.dev/"
# Addresses of 2026-12-25 that the ranking had already taken away.
SEED = ("Q104530354", "Q114284709", "Q116854062", "Q122921362", "Q134964469",
        "Q134980969", "Q135033683", "Q135080689", "Q89097273")
_ITEM = re.compile(r"^Q\d+$")


def items(body) -> list:
    """The addresses of a given.json, those of another schema refused: they would be lost."""
    if not isinstance(body, dict) or body.get("schema") != SCHEMA or not isinstance(body.get("games"), list):
        raise ValueError(f"given.json is not of schema {SCHEMA}")
    return [q for q in body["games"] if isinstance(q, str) and _ITEM.match(q)]


def first() -> list:
    """The addresses of before given.json: the live sitemap's, and SEED's. Goes, with SEED, once the site has a given.json
    (the first deployment after 2026-12-25)."""
    with urllib.request.urlopen(urllib.request.Request(f"{SITE}sitemap-games.xml", headers={"User-Agent": common.AGENT}), timeout=120) as r:
        return sorted({*re.findall(r"/g/(Q\d+)/</loc>", r.read().decode("utf-8")), *SEED})


def main() -> None:
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    body = common.fetch(f"{SITE}g/given.json")      # None when there is none; any other failure is raised
    found = items(body) if body is not None else first()
    with open(sys.argv[1], "w", encoding="utf-8") as f:
        json.dump({"schema": SCHEMA, "games": found}, f)
    print(f"given: {len(found)} games' addresses at {SITE}")


if __name__ == "__main__":
    main()
