"""x/paths.json (PATHS_SCHEMA): how the games are tied to one another, for the explorer's way from one game to another
(explore/path.js), which works it out in the browser:

- "games": how many; a game is its star's number (tools/sky.py), so that these are the best known ones;
- "series": [[name, its page's item, [stars]]], "studios": [[name, [stars]]];
- "notions": ["g:rpg", …] and "near": for each game [[star, notion, …], …], the games most like it (tools/nearby.py) and what
  they share, the rarest first, as numbers in "notions". A tie is said once, on either of the two.
"""
import collections
import json
import os

import alike
import series

PATHS_SCHEMA = 1
GAMES = 20_000      # four of the sky's pages of names
NEAR = 6            # games a game is tied to by what they share
STUDIO = 60         # games past which a "studio" is a publisher's label


def ties(games, sheets_of: dict, beyond, whole: dict, refs: list) -> dict:
    """The body of x/paths.json. `refs`: the sky's games, best known first, as its pages name them."""
    star = {ref: i for i, ref in enumerate(refs)}
    lead_of = {}
    for group in games.all:
        lead = group[0]
        i = star.get(lead.ref[1] if lead.ref[0] == "u" else "/".join(lead.ref))
        if i is not None:
            lead_of[i] = lead
    at = {lead.ref: i for i, lead in lead_of.items()}
    out_series = []
    for item, s in whole.items():
        found = sorted(at[ref] for ref in s["one"].games if ref in at)
        if len(found) > 1:
            out_series.append([s["one"].name, item, found])
    made, names = collections.defaultdict(list), {}
    for i in sorted(lead_of):
        lead = lead_of[i]
        if lead.studio:
            made[lead.studio].append(i)
            p, gid = next(iter(lead.home.items()))
            names.setdefault(lead.studio, ((sheets_of[p][gid].get("traits") or {}).get("developers") or [""])[0])
    notions, near, said = {}, [], set()
    for i in range(len(refs)):
        mine, lead = [], lead_of.get(i)
        for o, _ in beyond.of(lead) if lead else ():
            j = at.get(games.group[o.ref][0].ref)
            if j is None or j == i or alike.same_licence(lead.name, o.name, True):
                continue
            if (j, i) not in said:
                said.add((i, j))
                mine.append([j, *(notions.setdefault(n, len(notions)) for n in beyond.shared(lead, o)[:2])])
            if len(mine) == NEAR:
                break
        near.append(mine)
    return {"schema": PATHS_SCHEMA, "games": len(refs), "series": out_series, "studios": [[names[k], v] for k, v in made.items() if 1 < len(v) <= STUDIO and names[k]],
            "notions": list(notions), "near": near}


def errors(site) -> list:
    """What is wrong with a built site's x/paths.json (check_site.py): a tie to no game, to itself, or by nothing."""
    path = os.path.join(site, "x", "paths.json")
    if not os.path.isfile(path):
        return ["x/paths.json: not there"]
    with open(path, encoding="utf-8") as f:
        body = json.load(f)
    n, notions = body["games"], len(body["notions"])
    lists = [row[2] for row in body["series"]] + [row[1] for row in body["studios"]]
    bad = [stars for stars in lists if len(set(stars)) != len(stars) or len(stars) < 2 or not all(0 <= i < n for i in stars)]
    ties_ = [(i, tie) for i, row in enumerate(body["near"]) for tie in row]
    lost = [i for i, tie in ties_ if not 0 <= tie[0] < n or tie[0] == i or len(tie) < 2 or not all(0 <= k < notions for k in tie[1:])]
    out = [f"x/paths.json: {len(bad)} series or studios with a game twice or not there"] if bad else []
    out += [f"x/paths.json: {len(lost)} games tied to none, to themselves or by nothing"] if lost else []
    if len(body["near"]) != n or len({min(i, t[0]) * n + max(i, t[0]) for i, t in ties_}) != len(ties_):
        out.append("x/paths.json: not a row a game, or a tie said twice")
    return out


def build(out_dir: str, games, sheets_of: dict, beyond, whole: dict) -> None:
    refs, page = [], 0
    while len(refs) < GAMES and os.path.isfile(os.path.join(out_dir, "x", "sky", f"{page}.json")):
        with open(os.path.join(out_dir, "x", "sky", f"{page}.json"), encoding="utf-8") as f:
            refs += [row[0] for row in json.load(f)["games"]]
        page += 1
    series.write(os.path.join(out_dir, "x", "paths.json"), ties(games, sheets_of, beyond, whole, refs[:GAMES]))
