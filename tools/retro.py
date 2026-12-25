#!/usr/bin/env python3
"""The games of the consoles, handhelds and computers no store Atlas reads
sells any more (the NES to the Xbox 360, the Game Boy to the Vita, the
arcade, the Commodore 64…), by Wikidata item (QID), a machine a folder
(platforms/<id>/, tools/platforms.py's RETRO), every Monday (build.yml), from
Wikidata alone:

- popular.json: [score, trend, critics] as platforms/switch/popular.json,
  the game's renown on Wikipedia (its sitelinks, its English page's views
  for the best known) among the machine's games; critics 0 (not asked);
- games.json: each game's name, platforms ([QID, name]), traits
  (series, developers, publishers, genres) and first release anywhere
  (first_release: "1986-09-13", "1986-09" or "1986", as precisely as
  Wikidata says it: P577), which is the game's, not the machine's;
- similar.json: the machine's games most like each one, by their traits.

Usage: tools/retro.py <out-dir> <previous-dir> <sources-dir>   (writes
out-dir/platforms/<machine>/, from the sources tools/collect.py keeps:
wikidata, wikipedia)
"""
import datetime
import re
import sys

import build
import common
import features
import igdb
import platforms

# The platforms, by Wikidata item.
PLATFORMS = ("Q172742 Q135321 Q183259 Q184839 Q182172 Q8079 Q56942 Q186437 Q203992 Q188642 Q170323 Q203597 "
             "Q10677 Q10680 Q10683 Q170325 Q188808 Q209868 Q10676 Q1047516 Q200912 Q184198 Q751719 Q132020 "
             "Q48263 Q206261 Q1057377 Q1054350 Q229429 Q1046862 Q1023103 Q192851 Q99775 Q23882 Q100047 "
             "Q478829 Q627302 Q853547 Q47604 Q3017175").split()
PREFIXES = """PREFIX wd: <http://www.wikidata.org/entity/>
PREFIX wdt: <http://www.wikidata.org/prop/direct/>
PREFIX wikibase: <http://wikiba.se/ontology#>
PREFIX schema: <http://schema.org/>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
PREFIX bd: <http://www.bigdata.com/rdf#>
"""
GAMES_QUERY = PREFIXES + """SELECT ?tid ?platform ?platformName ?links ?article ?name ?nameMul WHERE {
  VALUES ?platform { %s }
  ?tid wdt:P400 ?platform; wdt:P31 wd:Q7889; wikibase:sitelinks ?links.
  OPTIONAL { ?article schema:about ?tid; schema:isPartOf <https://en.wikipedia.org/>. }
  OPTIONAL { ?tid rdfs:label ?name. FILTER(LANG(?name) = "en") }
  OPTIONAL { ?tid rdfs:label ?nameMul. FILTER(LANG(?nameMul) = "mul") }
  OPTIONAL { ?platform rdfs:label ?platformName. FILTER(LANG(?platformName) = "mul") }
}"""
TRAITS_QUERY = PREFIXES + """SELECT ?tid ?value ?valueLabel WHERE {
  VALUES ?platform { %s }
  ?tid wdt:P400 ?platform; wdt:P31 wd:Q7889; wdt:{prop} ?value.
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul". }
}"""

# Every publication date (P577) Wikidata gives the games of the machines, with how precisely it is said.
DATES_QUERY = PREFIXES + """PREFIX p: <http://www.wikidata.org/prop/>
PREFIX psv: <http://www.wikidata.org/prop/statement/value/>
SELECT DISTINCT ?tid ?date ?precision WHERE {
  VALUES ?platform { %s }
  ?tid wdt:P400 ?platform; wdt:P31 wd:Q7889; p:P577 ?st.
  ?st psv:P577 ?v; wikibase:rank ?rank.
  FILTER(?rank != wikibase:DeprecatedRank)
  ?v wikibase:timeValue ?date; wikibase:timePrecision ?precision.
}"""


def values(items):
    """A SPARQL VALUES list of Wikidata items."""
    return " ".join(f"wd:{p}" for p in items)


def games_query(items):
    """The games of the machines `items` (QIDs): GAMES' rows."""
    return GAMES_QUERY % values(items)


GAMES = games_query(PLATFORMS)
TRAITS = TRAITS_QUERY.replace("%s", values(PLATFORMS))
DATES = DATES_QUERY % values(PLATFORMS)
DATE = re.compile(r"^\+?(\d{4})-(\d{2})-(\d{2})T")
# Wikidata's precisions of a date (a vaguer one, a decade or a century, dates nothing here), and how much of
# YYYY-MM-DD each one says.
PRECISIONS = {"9": 4, "10": 7, "11": 10}
# The languages a game without an English label is named in, first choice first: those of the Latin alphabet, then the
# one it was most often made in.
LANGUAGES = ("fr", "de", "es", "it", "pt", "pt-br", "nl", "sv", "da", "nb", "fi", "cs", "hu", "tr", "id", "ja", "zh",
             "zh-hans", "zh-hant", "ko", "ru", "uk")
LABELS_ASKED = 250      # games a query of labels asks
KINDS = ("series", "developers", "publishers", "genres")
QID = re.compile(r"^Q[0-9]+$")


def qid(value):
    """Q123 of a Wikidata entity's address, or None."""
    tail = (value or "").rsplit("/", 1)[-1]
    return tail if QID.match(tail) else None


def nameless(rows):
    """The items of GAMES' rows Wikidata names neither in English nor in its label for every language."""
    items = {qid(b["tid"]["value"]) for b in rows}
    return items - {None} - {qid(b["tid"]["value"]) for b in rows if b.get("name") or b.get("nameMul")}


def labels_query(items):
    """Every label, in the LANGUAGES, of the items (QIDs)."""
    return PREFIXES + f"""SELECT ?tid ?label (LANG(?label) AS ?lang) WHERE {{
  VALUES ?tid {{ {values(items)} }}
  ?tid rdfs:label ?label. FILTER(LANG(?label) IN ({", ".join(f'"{x}"' for x in LANGUAGES)}))
}}"""


def read_labels(sources, ask=common.sparql):
    """labels_query's rows for the games the sources (a list of GAMES' rows each) leave without a name."""
    left = sorted(set().union(*map(nameless, sources)) if sources else (), key=lambda q: int(q[1:]))
    return [row for i in range(0, len(left), LABELS_ASKED) for row in ask(labels_query(left[i:i + LABELS_ASKED]))]


def labels(src):
    """{QID: name} of the games Wikidata names in other languages only (sources/wikidata/labels.json): the first of
    LANGUAGES that has one."""
    found = {}
    for b in common.bindings(src("wikidata/labels.json").get("rows") or []):
        game, lang = qid(b["tid"]["value"]), b["lang"]["value"]
        if game and lang in LANGUAGES:
            found.setdefault(game, {})[lang] = b["label"]["value"]
    return {game: said[min(said, key=LANGUAGES.index)] for game, said in found.items()}


def games_of(rows, named=None):
    """{QID: {"name": …, "platforms": [[QID, name]]}} from GAMES' rows, those without a name there given `named`'s."""
    out = {}
    for b in rows:
        game, platform = qid(b["tid"]["value"]), qid(b["platform"]["value"])
        if not game or not platform:
            continue
        g = out.setdefault(game, {"name": "", "platforms": []})
        if not g["name"]:
            # The English label, else the one for every language (Wikidata's "mul").
            g["name"] = common.clean_name((b.get("name") or b.get("nameMul") or {}).get("value") or (named or {}).get(game))
        if all(p != platform for p, _ in g["platforms"]):
            g["platforms"].append([platform, b.get("platformName", {}).get("value", "")[:120]])
    return out


def first_releases(rows):
    """{QID: "YYYY-MM-DD", "YYYY-MM" or "YYYY"} from DATES' rows: each game's earliest date, no more precise than
    Wikidata says it (common.earliest())."""
    said = {}
    for b in rows:
        game = qid(b["tid"]["value"])
        m = DATE.match(b.get("date", {}).get("value", ""))
        length = PRECISIONS.get(b.get("precision", {}).get("value", ""))
        if game and m and length:
            said.setdefault(game, set()).add("-".join(m.groups())[:length])
    return {game: common.earliest(dates) for game, dates in said.items()}


def query(text):
    return common.sparql(text)


def views_known(src):
    return build.games(common.bindings(src("wikidata/retro.json").get("rows") or []), ident=qid)


def consolidate(src, out_dir, previous_dir, today):
    """The old machines' files (platforms/<machine>/) from the sources collected (tools/collect.py)."""
    report = []
    rows = common.bindings(src("wikidata/retro.json").get("rows") or [])
    known = build.games(rows, ident=qid)
    games = games_of(rows, labels(src))
    print(f"retro: {len(games)} games", file=sys.stderr)
    by_kind = {kind: common.bindings(src(f"wikidata/retro-{kind}.json").get("rows") or []) for kind in KINDS}
    traits = features.traits(by_kind, qid)
    for game, kinds in traits.items():
        if game in games:
            games[game].update(kinds)
    dates = first_releases(common.bindings(src("wikidata/retro-dates.json").get("rows") or []))
    for game in games:
        if game in dates:
            games[game]["first_release"] = dates[game]
    print(f"retro: a first release for {sum(g in dates for g in games)} games", file=sys.stderr)
    print(f"retro: IGDB's traits or rating for {igdb.complete(games, igdb.others(src))} games", file=sys.stderr)
    starts, end = build.months(today)
    read = build.views_from(known, src("wikipedia/monthly.json").get("pages") or {})
    by_id = lambda d: dict(sorted(d.items(), key=lambda kv: int(kv[0][1:])))   # noqa: E731
    # A machine a folder (platforms.RETRO): its games, scored and compared among themselves.
    for pid, _, item, _, _ in platforms.RETRO:   # the 3DS's own: tools/n3ds.py
        mine = {g: games[g] for g in games if any(p == item for p, _ in games[g]["platforms"])}
        if not mine:
            continue

        def payload(source, entries, **extra):
            return {"schema": common.SCHEMA, "platform": pid, "generated": today.isoformat(), **extra, "source": source,
                    "games": entries}
        common.publish(out_dir, platforms.path(pid, "games.json"), payload(
            "Wikidata (P400, P577, P179, P178, P123, P136)", by_id(mine)), previous_dir, report)
        common.publish(out_dir, platforms.path(pid, "popular.json"), payload(
            "Wikidata (P400, sitelinks), Wikimedia pageviews (en.wikipedia)",
            by_id(build.popular({g: known[g] for g in mine if g in known}, {}, read)),
            month=starts[-1].strftime("%Y-%m"), views=bool(read)), previous_dir, report)
        common.publish(out_dir, platforms.path(pid, "similar.json"), payload(
            f"platforms/{pid}/games.json's traits", by_id(features.similar(
                {g: {k: mine[g][k] for k in KINDS if k in mine[g]} for g in mine}, max_shared=300))),
            previous_dir, report)
    print(common.summary(report), file=sys.stderr)


def main():
    out_dir, previous_dir, sources_dir = sys.argv[1], sys.argv[2], sys.argv[3]
    common.timed(out_dir, "retro", lambda: consolidate(common.reader(sources_dir, previous_dir), out_dir, previous_dir,
                                                        datetime.date.today()))


if __name__ == "__main__":
    main()
