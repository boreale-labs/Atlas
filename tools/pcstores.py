#!/usr/bin/env python3
"""Ubisoft Connect's and Battle.net's files, in platforms/ubisoft/ and platforms/battlenet/, every Monday, a game by
Wikidata item (QID), in the formats of the PS4's and PS5's (tools/playstation.py, whose code makes them): games.json,
popular.json, similar.json, upcoming.json.

Nothing is asked of either store: Ubisoft's terms forbid collecting its data, Battle.net's shop turns programs away.
Whose games they are is said elsewhere:

- Wikidata: the game's identifier there (P8268 the Ubisoft Store's, P13193 Battle.net's), or the store named as its
  distributor (P750) for a game of Windows. Only video games (P31 = Q7889): no expansion, no pack; ADDED has the
  few it says nothing of;
- Steam's store: the pages of the games Ubisoft or Blizzard made or publishes name the account they ask for
  ("Ubisoft Account", "Battle.net Account"): `steam_account`, the apps, in games.json. An app Wikidata does not know is left
  out, and counted in the log.

Both lists are therefore partial: a game that is not in them may be sold there all the same (platforms.PARTIAL, `partial`
in platforms.json). Neither source says a game's day there: no `release`, only its first one anywhere.

Usage: tools/pcstores.py <out-dir> <previous-dir> <sources-dir>   (from the sources tools/collect.py keeps:
wikidata/pcstores.json, pcstores-<kind>.json, pcstores-dates.json, links.json, steam.json, steam-store/apps.json,
steam-store/accounts.json, wikipedia/monthly.json)
"""
import datetime
import re
import sys
import urllib.error
import urllib.parse

import build
import common
import igdb
import platforms
import playstation
import retro
import steam

NAME = "pcstores"           # its sources: wikidata/pcstores*.json
UBISOFT, BATTLENET = "ubisoft", "battlenet"
MACHINES = {pid: (qid, None) for pid, _, qid, *_ in platforms.STORES if pid in (UBISOFT, BATTLENET)}
IDS = {UBISOFT: "P8268", BATTLENET: "P13193"}
WINDOWS = "Q1406"
# Read by hand: sold on Battle.net alone, which Wikidata does not say of them (World of Warcraft, its Classic, StarCraft II).
ADDED = {UBISOFT: (), BATTLENET: ("Q131007", "Q65056983", "Q239288")}
# The makers whose Steam pages are read for the account they ask for, and what an account of each store is called there
# (an "Activision Account" or a game's own is another's).
MAKERS = re.compile(r"\b(?:ubisoft|blizzard)\b", re.I)
ACCOUNTS = {UBISOFT: re.compile(r"\b(?:ubisoft|uplay)\b", re.I), BATTLENET: re.compile(r"\bbattle\.?net\b", re.I)}

QLEVER = "https://qlever.dev/api/wikidata"
# The games of each store, the store as their ?platform.
WHERE = "{ " + " UNION ".join(
    f"{{ {{ ?tid wdt:{IDS[pid]} [] }} UNION {{ ?tid wdt:P750 wd:{item}; wdt:P400 wd:{WINDOWS} }} "
    f"UNION {{ VALUES ?tid {{ {retro.values(ADDED[pid])} }} }} BIND(wd:{item} AS ?platform) }}"
    for pid, (item, _) in MACHINES.items()) + " } ?tid wdt:P31 wd:Q7889."
GAMES = retro.PREFIXES + """SELECT DISTINCT ?tid ?platform ?links ?article ?name ?nameMul WHERE {
  %s
  ?tid wikibase:sitelinks ?links.
  OPTIONAL { ?article schema:about ?tid; schema:isPartOf <https://en.wikipedia.org/>. }
  OPTIONAL { ?tid rdfs:label ?name. FILTER(LANG(?name) = "en") }
  OPTIONAL { ?tid rdfs:label ?nameMul. FILTER(LANG(?nameMul) = "mul") }
}""" % WHERE
TRAITS = retro.PREFIXES + """SELECT DISTINCT ?tid ?value (COALESCE(?en, ?mul) AS ?valueLabel) WHERE {
  %s
  ?tid wdt:{prop} ?value.
  OPTIONAL { ?value rdfs:label ?en. FILTER(LANG(?en) = "en") }
  OPTIONAL { ?value rdfs:label ?mul. FILTER(LANG(?mul) = "mul") }
}""" % WHERE
DATES = retro.PREFIXES + """PREFIX p: <http://www.wikidata.org/prop/>
PREFIX psv: <http://www.wikidata.org/prop/statement/value/>
SELECT DISTINCT ?tid ?date ?precision WHERE {
  %s
  ?tid p:P577 ?st.
  ?st psv:P577 ?v; wikibase:rank ?rank.
  FILTER(?rank != wikibase:DeprecatedRank)
  ?v wikibase:timeValue ?date; wikibase:timePrecision ?precision.
}""" % WHERE


def query(kind):
    """TRAITS for one kind (features.KINDS')."""
    return TRAITS.replace("{prop}", playstation.features.KINDS[kind][0])


def rows(text):
    """A query's rows, from Wikidata's service, else QLever's."""
    try:
        return common.sparql(text)
    except (urllib.error.URLError, TimeoutError, ValueError, KeyError) as e:
        print(f"pcstores: Wikidata's service: {e}; QLever asked", file=sys.stderr)
        body = common.fetch(QLEVER + "?" + urllib.parse.urlencode({"query": text}), tries=3, timeout=300,
                            headers={"Accept": "application/sparql-results+json"})
        return body["results"]["bindings"]


def makers(item):
    """The developers and publishers a Steam app names (steam.read_items()'s item)."""
    info = item.get("basic_info") or {}
    return [c["name"] for k in ("developers", "publishers") for c in info.get(k) or [] if c.get("name")]


def asked(apps):
    """The Steam games whose page may ask for an account of either store."""
    return sorted((app for app, item in apps.items() if item.get("type") == 0 and any(MAKERS.search(n) for n in makers(item))),
                  key=int)


def accounts(src):
    """{folder: {QID: [Steam apps]}} of the games whose Steam page asks for the store's account."""
    items = {}
    for b in common.bindings(src("wikidata/steam.json").get("rows") or []):
        app, game = steam.app_id(b["tid"]["value"]), retro.qid(b["item"]["value"])
        if app and game:
            items.setdefault(app, game)
    out, unknown = {pid: {} for pid in MACHINES}, 0
    for app, said in (src("steam-store/accounts.json").get("games") or {}).items():
        for pid, called in ACCOUNTS.items():
            if not called.search(said or ""):
                continue
            if app in items:
                out[pid].setdefault(items[app], []).append(app)
            else:
                unknown += 1
    print(f"pcstores: Steam's pages ask for the account of {', '.join(f'{len(g)} {pid}' for pid, g in out.items())} games, "
          f"and of {unknown} Wikidata does not know", file=sys.stderr)
    return out


def machines_of(src):
    """{folder: {QID: games.json's entry}} from the sources collected."""
    out = playstation.machines_of(src, NAME, MACHINES)
    everywhere = {game: e for games in out.values() for game, e in games.items()}
    apps = src("steam-store/apps.json").get("games") or {}
    for pid, found in accounts(src).items():
        new = {}
        for game, ids in found.items():
            if game not in out[pid]:
                item = apps.get(ids[0]) or {}
                info = item.get("basic_info") or {}
                named = {k: [[f"name:{c['name'].lower()}", c["name"][:120]] for c in info.get(k) or [] if c.get("name")]
                         for k in ("developers", "publishers")}
                new[game] = dict(everywhere.get(game) or {"name": common.clean_name(item.get("name")),
                                                          **{k: v for k, v in named.items() if v}})
            (new.get(game) or out[pid][game])["steam_account"] = sorted(ids, key=int)
        igdb.complete(new, igdb.others(src))
        out[pid].update(new)
        print(f"{pid}: {len(new)} games from Steam's pages alone", file=sys.stderr)
    return out


def machines_by_game(src):
    """{QID: [folder]}: the stores each game is on (MACHINES' order)."""
    out = {}
    for pid, games in machines_of(src).items():
        for game in games:
            out.setdefault(game, []).append(pid)
    return out


def views_known(src):
    known = build.games(common.bindings(src(f"wikidata/{NAME}.json").get("rows") or []), ident=retro.qid)
    pages = build.games([{**b, "tid": b["item"]} for b in common.bindings(src("wikidata/steam.json").get("rows") or [])
                         if "item" in b], ident=retro.qid)
    for games in accounts(src).values():
        known.update({game: pages[game] for game in games if game in pages and game not in known})
    return known


def consolidate(src, out_dir, previous_dir, today):
    playstation.publish(src, machines_of(src), views_known(src), out_dir, previous_dir, today, {
        "games": "Wikidata (P8268, P13193, P750, P577, P179, P178, P123, P136, P404, P444), Steam's store (the accounts its pages ask for)",
        "upcoming": "none: no source says a game's day there"})


def main():
    out_dir, previous_dir, sources_dir = sys.argv[1], sys.argv[2], sys.argv[3]
    common.timed(out_dir, "pcstores", lambda: consolidate(common.reader(sources_dir, previous_dir), out_dir,
                                                           previous_dir, datetime.date.today()))


if __name__ == "__main__":
    main()
