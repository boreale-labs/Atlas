#!/usr/bin/env python3
"""The Nintendo Switch 2's, Xbox One's and Xbox Series X|S's files, in
platforms/switch2/, platforms/xboxone/ and platforms/xboxseries/, every
Monday, a game by Wikidata item (QID), in the formats of the PS4's and PS5's
(tools/playstation.py, whose code makes them): games.json, popular.json,
similar.json, upcoming.json.

platforms/switch/ stays the Switch's title ids and platforms/xbox/ the
Microsoft Store's products (Xbox and PC, every generation): a reader of either
finds what it did.

A game is on a console when it was released for it, and has its own day there:

- Wikidata says so (P400), or, for an Xbox, the Microsoft Store does
  (tools/xbox.py, generations(): what the product is made for) once the
  game is out: what it says of one to come changes;
- its `release` is the day Wikidata gives for that console, else IGDB's for
  it, else the store's when the product is made for that Xbox alone; a day
  before the console came out is not one there.

A game that only runs on a newer Xbox through its compatibility is not a game
of that Xbox: it is in the older one's file, with `compatible` naming the
newer. When Wikidata puts it on the newer one all the same, with no day and
against the store, the store is followed. Nothing says as much for each Switch
game on the Switch 2: nothing is said.

games.json also has the game's ids: `xbox`, its products made for that Xbox;
`title_ids`, its Switch 2 title ids (0400…), where Wikidata has them, or where
titledb has a Switch 2 game of a name no other sheet has (tools/switch2.py).

Usage: tools/consoles.py <out-dir> <previous-dir> <sources-dir>   (from the
sources tools/collect.py keeps: wikidata/consoles.json, consoles-<kind>.json,
consoles-dates.json, links.json, msstore/products.json,
igdb/releases.json, titledb/*.json, wikipedia/monthly.json)
"""
import datetime
import json
import os
import re
import sys

import build
import common
import extracts
import platforms
import playstation
import retro
import switch2
import xbox

NAME = "consoles"       # its sources: wikidata/consoles*.json
SWITCH2, ONE, SERIES = "switch2", "xboxone", "xboxseries"
MACHINES = {pid: (qid, None) for pid, _, qid, *_ in platforms.CONSOLES if pid in (SWITCH2, ONE, SERIES)}
ITEMS = [item for item, _ in MACHINES.values()]
LAUNCH = {SWITCH2: 20250605, ONE: xbox.LAUNCH, SERIES: 20201110}
TITLE_ID = re.compile(r"^0400[0-9A-F]{9}000$")      # a Switch 2 game's (the Switch's: 0100…)
GAMES = retro.games_query(ITEMS)
TRAITS = retro.TRAITS_QUERY.replace("%s", retro.values(ITEMS))
DATES = playstation.DATES_QUERY % retro.values(ITEMS)


def query(kind):
    """TRAITS for one kind (features.KINDS')."""
    return TRAITS.replace("{prop}", playstation.features.KINDS[kind][0])


def rows_of(src):
    return common.bindings(src(f"wikidata/{NAME}.json").get("rows") or [])


def products_of(src):
    """{QID: {product id: (consoles it is made for, consoles it only runs on, its day in the store, 0 without one)}} of
    the Microsoft Store's games Wikidata names."""
    out = {}
    rows, known = xbox.known_of(src)
    _, games = xbox.store_games(src, rows, known)
    for pid, g in games.items():
        if g.get("qid") and (g.get("consoles") or g.get("compatible")):
            out.setdefault(g["qid"], {})[pid] = (g.get("consoles", []), g.get("compatible", []), g.get("release", 0))
    return out


def title_ids(src):
    """{QID: [Switch 2 title ids]}: Wikidata has them under the Switch's property (P11072)."""
    out = {}
    for b in common.bindings(src("wikidata/links.json").get("rows") or []):
        tid = b["v"]["value"].strip().upper()
        if b["prop"]["value"].endswith("/P11072") and TITLE_ID.match(tid):
            out.setdefault(b["item"]["value"].rsplit("/", 1)[-1], set()).add(tid)
    return {q: sorted(ids) for q, ids in out.items()}


def machines_of(src, today=None):
    """{folder: {QID: games.json's entry}} from the sources collected."""
    now = int((today or datetime.date.today()).strftime("%Y%m%d"))
    out = playstation.machines_of(src, NAME, MACHINES)
    everywhere = {}         # a game of one console, for the other the store adds
    for pid, games in out.items():
        for game, e in games.items():
            if e.get("release", LAUNCH[pid]) < LAUNCH[pid]:
                del e["release"]
            everywhere.setdefault(game, e)
    added = dropped = 0
    for game, products in products_of(src).items():
        made = {c for consoles, _, _ in products.values() for c in consoles}
        out_now = {c for consoles, _, day in products.values() if 0 < day <= now for c in consoles}
        runs = {c for _, compatible, _ in products.values() for c in compatible} - made
        for pid in (ONE, SERIES):
            mine = out[pid].get(game)
            if mine is None and pid in out_now and game in everywhere:
                mine = out[pid][game] = {k: v for k, v in everywhere[game].items() if k not in ("release", "compatible", "xbox")}
                added += 1
            if mine is None:
                continue
            if pid in runs and "release" not in mine:
                del out[pid][game]
                dropped += 1
                continue
            alone = [day for consoles, _, day in products.values() if consoles == [pid] and day >= LAUNCH[pid]]
            if "release" not in mine and alone:
                mine["release"] = min(alone)
            ids = sorted(p for p, (consoles, _, _) in products.items() if pid in consoles)
            if ids:
                mine["xbox"] = ids
        if SERIES in runs and game in out[ONE] and game not in out[SERIES]:
            out[ONE][game]["compatible"] = [SERIES]
    for game, ids in title_ids(src).items():
        if game in out[SWITCH2]:
            out[SWITCH2][game]["title_ids"] = ids
    switch2.claim(out[SWITCH2], switch2.entries(src))
    print(f"consoles: the Microsoft Store adds a console to {added} games, takes back {dropped} that only run on it", file=sys.stderr)
    return out


def machines_by_game(src):
    """{QID: [folder]}: the consoles each game is on (MACHINES' order)."""
    out = {}
    for pid, games in machines_of(src).items():
        for game in games:
            out.setdefault(game, []).append(pid)
    return out


def views_known(src):
    return build.games(rows_of(src), ident=retro.qid)


def consolidate(src, out_dir, previous_dir, today):
    playstation.publish(src, machines_of(src, today), views_known(src), out_dir, previous_dir, today, {
        "games": "Wikidata (P400, P577, P5885, P11072, P179, P178, P123, P136, P404, P444), IGDB (release_dates), "
                 "Microsoft Store's catalog (displaycatalog)",
        "upcoming": "Wikidata (P577), IGDB (release_dates), Microsoft Store's catalog"})
    publish_summaries(src, out_dir, previous_dir, today)


def publish_summaries(src, out_dir, previous_dir, today):
    """platforms/switch2/summaries.json: Wikipedia's first lines of its games (tools/extracts.py)."""
    about = extracts.summaries(src)
    try:
        with open(os.path.join(out_dir, "platforms", SWITCH2, "games.json"), encoding="utf-8") as f:
            games = json.load(f)["games"]
    except (OSError, ValueError, KeyError):
        return
    summed = {g: about[e.get("qid") or g] for g, e in games.items() if (e.get("qid") or g) in about}
    if summed:
        common.publish(out_dir, f"platforms/{SWITCH2}/summaries.json", {
            "schema": common.SCHEMA, "platform": SWITCH2, "generated": today.isoformat(), "source": extracts.SOURCE,
            "license": extracts.LICENCE, "games": summed}, previous_dir, [])


def main():
    out_dir, previous_dir, sources_dir = sys.argv[1], sys.argv[2], sys.argv[3]
    common.timed(out_dir, "consoles", lambda: consolidate(common.reader(sources_dir, previous_dir), out_dir,
                                                           previous_dir, datetime.date.today()))


if __name__ == "__main__":
    main()
