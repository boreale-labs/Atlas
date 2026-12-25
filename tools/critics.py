"""What the critics gave each game, from Wikidata (P444): one query for every
platform, sources/wikidata/critics.json, a row a statement.

Only the aggregators' averages of the press are read (BY), never a store's or
a site's players, nor OpenCritic's "Critics Recommend": that one is the share
of the reviews that recommend the game, not a mark out of 100. A game's score
is the average that counts the most reviews, LEAST at least.

OpenCritic, CriticDB and Kritikanstvo give a game one average for all its
machines; Metacritic gives one a machine, read only for the machine it names.
"""
import features

# The aggregators read: {Wikidata item: name}.
BY = {"Q21039459": "OpenCritic", "Q131917281": "CriticDB", "Q117190337": "Kritikanstvo", "Q150248": "Metacritic"}
A_MACHINE = "Metacritic"      # its averages are a machine's, not the game's
# How a score was made (P459): the averages. A statement that does not say is read, but OpenCritic's (it has two figures).
AVERAGES = {"Q114712322", "Q132178503", "Q106515043", "Q202785"}
LEAST = 3                     # fewer reviews make no average
# The machines of each platform (P400), for the scores that name one.
MACHINES = {
    "switch": {"Q19610114"}, "ps4": {"Q5014725"}, "ps5": {"Q63184502"}, "switch2": {"Q122761124"},
    "xboxone": {"Q13361286"}, "xboxseries": {"Q98973368"}, "xbox": {"Q13361286", "Q98973368"},
    "steam": {"Q1406"}, "gog": {"Q1406"}, "ubisoft": {"Q1406"}, "battlenet": {"Q1406"},      # Windows
}
SOURCE = "wikidata/critics.json"
QUERY = """
PREFIX wd: <http://www.wikidata.org/entity/>
PREFIX wdt: <http://www.wikidata.org/prop/direct/>
PREFIX p: <http://www.wikidata.org/prop/>
PREFIX ps: <http://www.wikidata.org/prop/statement/>
PREFIX pq: <http://www.wikidata.org/prop/qualifier/>
PREFIX wikibase: <http://wikiba.se/ontology#>
SELECT ?game ?by ?score ?count ?method (GROUP_CONCAT(DISTINCT STRAFTER(STR(?machine), "/entity/"); separator=" ") AS ?on) WHERE {
  VALUES ?by { %s }
  ?st pq:P447 ?by; ps:P444 ?score; pq:P7887 ?count; wikibase:rank ?rank.
  ?game p:P444 ?st.
  FILTER(?rank != wikibase:DeprecatedRank)
  FILTER EXISTS { ?game wdt:P400 [] }
  OPTIONAL { ?st pq:P459 ?method }
  FILTER(!BOUND(?method) || ?method IN (%s))
  OPTIONAL { ?st pq:P400 ?machine }
} GROUP BY ?game ?st ?by ?score ?count ?method
""" % (" ".join(f"wd:{q}" for q in BY), ", ".join(f"wd:{q}" for q in sorted(AVERAGES)))


def score_of(text):
    """An average as Wikidata writes it ("80/100") on 0..100, or None: a mark out of 10 is the players', a percentage a share."""
    value, _, top = (text or "").partition("/")
    try:
        value = float(value)
    except ValueError:
        return None
    return value if top.strip() == "100" and 0 <= value <= 100 else None


def count_of(text):
    """A number of reviews; 0 for Wikidata's "unknown value" (a blank node's address) or anything else that is not a number."""
    try:
        return max(0, int(float(text)))
    except (TypeError, ValueError, OverflowError):
        return 0


def read(src, platform):
    """{Wikidata item: [score 0..100, reviews, aggregator]} for the games of a platform."""
    machines, best = MACHINES[platform], {}
    for r in src(SOURCE).get("rows") or []:
        game, by, method = features.qid(r.get("game")), BY.get(features.qid(r.get("by")) or ""), features.qid(r.get("method"))
        score, count = score_of(r.get("score")), count_of(r.get("count"))
        if not game or not by or score is None or count < LEAST:
            continue
        if method not in AVERAGES and (method or by == "OpenCritic"):
            continue
        if by == A_MACHINE and not machines & set((r.get("on") or "").split()):
            continue
        rank = (count, score, by)
        if game not in best or rank > best[game]:
            best[game] = rank
    return {game: [round(score), count, by] for game, (count, score, by) in best.items()}


def of(scores, items):
    """The same by a platform's own ids, `items` being {id: Wikidata item}."""
    return {gid: scores[item] for gid, item in items.items() if item in scores}


def weighed(scores):
    """The same as build.popular() reads them: {id: (reviews, score)}."""
    return {gid: (count, score) for gid, (score, count, _) in scores.items()}


def attach(games, scores):
    """Each game's `critics` in games.json's entries; how many have one."""
    found = 0
    for gid, entry in games.items():
        if gid in scores:
            entry["critics"] = scores[gid]
            found += 1
    return found
