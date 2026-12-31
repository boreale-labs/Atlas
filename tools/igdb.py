"""What tools/build.py takes from IGDB (https://www.igdb.com), when the
repository has its keys (IGDB_CLIENT_ID and IGDB_CLIENT_SECRET, a Twitch
application's): without them, nothing, and every file is made as before.

- Each game's themes, keywords and player perspectives, more traits for
  similar.json (features.WEIGHT says how much each counts).
- Its popularity on IGDB (POPULARITY: its visits there and how many players
  want to play it, play it or have played it), a lift to popular.json's
  score as Steam's audience is.
- Its hype (how many follow it before its release), for upcoming.json.
- Its players' rating (IGDB's users', not the critics'), for games.json.

The games are found by their IGDB slug in Wikidata (P5794), which links them
to their Switch title id: no table kept by hand. IGDB answers 4 requests a
second and 500 records a request at most (PAUSE, BATCH).

The consoles' games Wikidata knows (the 3DS, the PS4 and PS5, the old
machines, the Microsoft Store's; Steam's and GOG's have their store's
traits) get from IGDB, by the same slug (OTHERS_QUERY), the traits neither
Wikidata nor their store gives them (series, developers, publishers,
genres, modes: complete()) and their players' rating (igdb_rating), each
IGDB value's id "igdb:…" ("igdb:genre:12") where Wikidata's is a QID. One
request a 500 games; each game asked again every REFRESH weeks, the others
kept from the last run (collect.py).

The PS4's and PS5's games also get their day on each machine from IGDB's
release dates (releases()), all asked every week (sources/igdb/releases.json).
"""
import datetime
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

TOKEN = "https://id.twitch.tv/oauth2/token"
API = "https://api.igdb.com/v4/"
PAUSE = 0.26                # IGDB allows 4 requests a second
BATCH = 500                 # records a request, at most
POPULARITY = (1, 2, 3, 4)   # visits, want to play, playing, played
KINDS = {"themes": "themes", "keywords": "keywords", "perspectives": "player_perspectives"}
MAX_TRAITS = 12             # of a kind, a game's first ones
REFRESH = 4                 # the other platforms' games: each asked again every REFRESH weeks

SLUG_QUERY = """
SELECT ?tid ?slug WHERE { ?game wdt:P11072 ?tid; wdt:P5794 ?slug. }
"""


OTHERS_QUERY = """
SELECT DISTINCT ?tid ?slug WHERE {
  ?tid wdt:P5794 ?slug.
  { VALUES ?platform { %s } ?tid wdt:P400 ?platform. } UNION { ?tid wdt:P5885 []. }
  UNION { ?tid wdt:P8268 []. } UNION { ?tid wdt:P13193 []. }
}
"""
# IGDB's fields for each of features.KINDS: [(field, its values' "igdb:<kind>" id), ...].
OTHER_KINDS = {
    "series": [("collections", "collection"), ("franchises", "franchise")],
    "developers": [("involved_companies.company", "company")],
    "publishers": [("involved_companies.company", "company")],
    "genres": [("genres", "genre")],
    "modes": [("game_modes", "mode")],
}


def others_query(items):
    """OTHERS_QUERY for the machines `items` (QIDs)."""
    return OTHERS_QUERY % " ".join(f"wd:{q}" for q in items)


def others_games_query(batch):
    fields = ["slug", "rating", "rating_count", "collections.name", "franchises.name", "genres.name",
              "game_modes.name", "involved_companies.company.name", "involved_companies.developer",
              "involved_companies.publisher", "cover.image_id", "artworks.image_id"]
    return f"fields {','.join(fields)}; where slug = ({quoted(batch)}); limit {BATCH};"


# What IGDB dates that is no release on the platform (release_date_statuses, by name).
NOT_OUT = {"alpha", "beta", "offline", "cancelled", "digital compatibility release"}


MONTHS = ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")
PRECISIONS = ("month", "quarter", "year")   # the most precise first


def releases_query(batch):
    fields = ["slug"] + [f"release_dates.{f}" for f in ("date", "human", "y", "m", "d", "date_format.format", "platform.slug", "status.name")]
    return f"fields {','.join(fields)}; where slug = ({quoted(batch)}); limit {BATCH};"


def release_day(r):
    """YYYYMMDD of one of IGDB's release dates, 0 when it is not said to the day: a month, a quarter or a year has a
    `date` too. Its format says so, or else its words (`human`: "Aug 13, 2021", but "Aug 2021" or "Q3 2021")."""
    said = r.get("date_format")
    said = str(said.get("format") or "") if isinstance(said, dict) else ""
    words = str(r.get("human") or "")
    if "DD" not in said and not (re.search(r"\b\d{1,2}\b", words) and re.search(r"\b\d{4}\b", words)):
        return 0
    if isinstance(r.get("date"), int):
        day = datetime.datetime(1970, 1, 1) + datetime.timedelta(seconds=r["date"])
        return int(day.strftime("%Y%m%d"))
    parts = [r.get(k) for k in ("y", "m", "d")]
    return parts[0] * 10000 + parts[1] * 100 + parts[2] if all(isinstance(p, int) and p > 0 for p in parts) else 0


def vague_day(r):
    """[first day of the period (YYYYMMDD), "month", "quarter" or "year"] of a release date IGDB does not say to the
    day, else None ("TBD", or words not known)."""
    words = str(r.get("human") or "").strip()
    if found := re.fullmatch(r"Q([1-4]) (\d{4})", words):
        return [int(found[2]) * 10000 + (3 * int(found[1]) - 2) * 100 + 1, "quarter"]
    if found := re.fullmatch(r"([A-Z][a-z]{2})[a-z]* (\d{4})", words):
        return [int(found[2]) * 10000 + MONTHS.index(found[1]) * 100 + 101, "month"] if found[1] in MONTHS else None
    if found := re.fullmatch(r"\d{4}", words):
        return [int(words) * 10000 + 101, "year"]
    return None


def read_releases(records):
    """[{"slug": …, "days": {IGDB platform (slug): YYYYMMDD}, "vague": {platform: [YYYYMMDD, precision]}}] from IGDB's
    games: the first day each came out on each platform, in any country, of the dates said to the day; for a platform
    without one, `vague` has its most precise period, the earliest (absent when there is none)."""
    out = []
    for g in records:
        days, vague = {}, {}
        for r in g.get("release_dates") or []:
            if not isinstance(r, dict):
                continue
            platform, status = (r[k] if isinstance(r.get(k), dict) else {} for k in ("platform", "status"))
            slug = platform.get("slug")
            if not slug or str(status.get("name") or "").lower() in NOT_OUT:
                continue
            if day := release_day(r):
                days[slug] = min(day, days.get(slug, day))
            elif when := vague_day(r):
                vague[slug] = min(when, vague.get(slug, when), key=lambda w: (PRECISIONS.index(w[1]), w[0]))
        vague = {p: w for p, w in vague.items() if p not in days}
        if (days or vague) and g.get("slug"):
            out.append({"slug": g["slug"], "days": dict(sorted(days.items())),
                        **({"vague": dict(sorted(vague.items()))} if vague else {})})
    return sorted(out, key=lambda r: r["slug"])


def releases(src):
    """{QID: {IGDB platform (slug): YYYYMMDD}} of the records collected (sources/igdb/releases.json), {} without them."""
    import common
    import retro
    by_slug = slugs(common.bindings(src("wikidata/others-igdb.json").get("rows") or []), retro.qid)
    return {qid: r["days"] for r in src("igdb/releases.json").get("items") or [] for qid in by_slug.get(r["slug"]) or []}


COVER = re.compile(r"^[a-z0-9]{6,40}$")


def renown(game):
    """How surely a record is the game itself, among the several IGDB records Wikidata may link to one game (a fan
    demake under the same name, "…--1"): its players' ratings, then its followers, then a slug without a number."""
    return (game.get("rating_count") or 0, game.get("hypes") or 0,
            not re.search(r"--\d+$", str(game.get("slug") or "")))


def ranked(records):
    """`records`, the game itself after its namesakes: what is read last of a game is what is kept."""
    return sorted(records, key=renown)


def cover_of(game):
    """The name of a game's cover on IGDB's image service (`cover.image_id`), None when it has none."""
    cover = game.get("cover")
    name = cover.get("image_id") if isinstance(cover, dict) else None
    return name if isinstance(name, str) and COVER.match(name) else None


def art_of(game):
    """The name of a game's first artwork on IGDB's image service (`artworks.image_id`), None when it has none:
    a wide picture the sheet draws behind its head."""
    for a in game.get("artworks") or []:
        name = a.get("image_id") if isinstance(a, dict) else None
        if isinstance(name, str) and COVER.match(name):
            return name
    return None


def read_art(records, by_slug):
    """{title id: artwork name} from IGDB's games."""
    out = {}
    for g in ranked(records):
        name = art_of(g)
        if name:
            for tid in by_slug.get(g.get("slug")) or []:
                out[tid] = name
    return out


def read_covers(records, by_slug):
    """{title id: cover name} from IGDB's games."""
    out = {}
    for g in ranked(records):
        name = cover_of(g)
        if name:
            for tid in by_slug.get(g.get("slug")) or []:
                out[tid] = name
    return out


def read_others(records, by_slug):
    """{QID: {kind: [["igdb:<kind>:<id>", name], ...], "igdb_rating": [0..100, count]}} from IGDB's games."""
    out = {}
    for g in ranked(records):
        qids = by_slug.get(g.get("slug"))
        if not qids:
            continue
        found = {}
        for kind, sources in OTHER_KINDS.items():
            values = []
            for field, tag in sources:
                if field == "involved_companies.company":
                    role = "developer" if kind == "developers" else "publisher"
                    items = [c.get("company") for c in g.get("involved_companies") or []
                             if isinstance(c, dict) and c.get(role) is True]
                else:
                    items = g.get(field) or []
                for v in items:
                    if not isinstance(v, dict) or not isinstance(v.get("id"), int) or not v.get("name"):
                        continue
                    value = [f"igdb:{tag}:{v['id']}", str(v["name"])[:120]]
                    if value not in values and len(values) < MAX_TRAITS:
                        values.append(value)
            if values:
                found[kind] = values
        rating, count = g.get("rating"), g.get("rating_count")
        if isinstance(rating, (int, float)) and isinstance(count, int) and count > 0:
            found["igdb_rating"] = [max(0, min(100, round(rating))), count]
        if cover_of(g):
            found["igdb_cover"] = cover_of(g)
        if art_of(g):
            found["igdb_art"] = art_of(g)
        if found:
            for qid in qids:
                # The game itself is read last and says what it has; a namesake only fills what it lacks.
                out[qid] = {**out.get(qid, {}), **found}
    return out


def others(src):
    """read_others() of the records collected (sources/igdb/others.json), {} without them."""
    import common
    import retro
    by_slug = slugs(common.bindings(src("wikidata/others-igdb.json").get("rows") or []), retro.qid)
    return read_others(src("igdb/others.json").get("items") or [], by_slug)


def complete(games, found, kinds=tuple(OTHER_KINDS)):
    """The games' traits Wikidata gave none of, and their players' rating,
    from IGDB (found: read_others()), each game by its QID: its key, else its
    "qid". Changes games in place; how many it added to."""
    added = 0
    for gid, entry in games.items():
        record = found.get(gid if gid[:1] == "Q" and gid[1:].isdigit() else entry.get("qid"))
        if not record:
            continue
        before = len(entry)
        for kind in kinds:
            if record.get(kind) and not entry.get(kind):
                entry[kind] = record[kind]
        if record.get("igdb_rating") and "igdb_rating" not in entry:
            entry["igdb_rating"] = record["igdb_rating"]
        if record.get("igdb_cover") and "igdb_cover" not in entry:
            entry["igdb_cover"] = record["igdb_cover"]
        if record.get("igdb_art") and "igdb_art" not in entry:
            entry["igdb_art"] = record["igdb_art"]
        added += len(entry) > before
    return added


def slugs(rows, base_id):
    """{IGDB slug: [title id, ...]} from Wikidata's rows (a game may have several ids)."""
    out = {}
    for b in rows:
        tid = base_id(b["tid"]["value"])
        slug = b["slug"]["value"].strip().lower()
        if tid and slug and all(c.isalnum() or c == "-" for c in slug):
            have = out.setdefault(slug, [])
            if tid not in have:
                have.append(tid)
    return out


def sources_query():
    return f"fields name; limit {BATCH};"


def external_query(sources, after):
    """The external games (a game's page on a store) of these sources, BATCH of them after this id."""
    return (f"fields id,game,uid,url,external_game_source; where id > {after} & game != null & "
            f"external_game_source = ({','.join(str(s) for s in sources)}); sort id asc; limit {BATCH};")


def read_external(client, platform_of, store_id):
    """[[IGDB game id, platform, store id], ...] of every game's page on the stores Atlas has ids of
    (platform_of names a source's platform, store_id reads an id): the sources are asked of
    IGDB by name, then their external games page by page, by id."""
    names = {s["id"]: platform_of(s.get("name")) for s in client.query("external_game_sources", sources_query())
             if isinstance(s, dict) and isinstance(s.get("id"), int)}
    wanted = sorted(i for i, p in names.items() if p)
    print(f"igdb: external sources {sorted(set(names[i] for i in wanted))}", file=sys.stderr)
    out, after = [], 0
    while wanted:
        page = [r for r in client.query("external_games", external_query(wanted, after)) if isinstance(r, dict)]
        if not page:
            break
        for r in page:
            platform = names.get(r.get("external_game_source"))
            value = store_id(platform, r.get("uid"), r.get("url")) if platform else None
            if value and isinstance(r.get("game"), int):
                out.append([r["game"], platform, value])
        last = max(r.get("id", 0) for r in page)
        if last <= after:
            break
        after = last
    return out


def quoted(values):
    return ",".join(json.dumps(v) for v in values)


def games_query(batch):
    fields = ",".join(["slug", "hypes", "rating", "rating_count", "cover.image_id", "artworks.image_id"] + [f"{f}.name" for f in KINDS.values()])
    return f"fields {fields}; where slug = ({quoted(batch)}); limit {BATCH};"


def popularity_query(ids):
    types = ",".join(str(t) for t in POPULARITY)
    return f"fields game_id,popularity_type,value; where game_id = ({','.join(str(i) for i in ids)}) & popularity_type = ({types}); limit {BATCH};"


def read_games(records, by_slug):
    """From IGDB's games: {IGDB id: [title id, ...]}, {title id: {kind: [[id, name], ...]}}, {title id: hypes}."""
    ids, traits, hypes = {}, {}, {}
    for g in ranked(records):
        tids = by_slug.get(g.get("slug"))
        if not tids or not isinstance(g.get("id"), int):
            continue
        ids[g["id"]] = tids
        kinds = {}
        for kind, field in KINDS.items():
            values = []
            for v in g.get(field) or []:
                if isinstance(v, dict) and isinstance(v.get("id"), int) and len(values) < MAX_TRAITS:
                    values.append([str(v["id"]), str(v.get("name") or "")[:120]])
            if values:
                kinds[kind] = values
        for tid in tids:
            if kinds:
                traits[tid] = kinds
            if isinstance(g.get("hypes"), int) and g["hypes"] > 0:
                hypes[tid] = g["hypes"]
    return ids, traits, hypes


def read_ratings(records, by_slug):
    """{title id: [players' rating 0..100, how many rated]} from IGDB's games."""
    out = {}
    for g in ranked(records):
        rating, count = g.get("rating"), g.get("rating_count")
        if not isinstance(rating, (int, float)) or not isinstance(count, int) or count <= 0:
            continue
        for tid in by_slug.get(g.get("slug")) or []:
            out[tid] = [max(0, min(100, round(rating))), count]
    return out


def read_popularity(records, ids):
    """{title id: 0..1}: for each kind of popularity, the game's rank among
    the games that have one (1 the most popular), the kinds averaged."""
    values = {}   # kind: {IGDB id: value}
    for r in records:
        kind, game, value = r.get("popularity_type"), r.get("game_id"), r.get("value")
        if kind in POPULARITY and game in ids and isinstance(value, (int, float)):
            values.setdefault(kind, {})[game] = max(value, values.get(kind, {}).get(game, 0))
    ranks = {}
    for of_kind in values.values():
        ordered = sorted(of_kind, key=lambda g: of_kind[g])
        for i, game in enumerate(ordered):
            ranks.setdefault(game, []).append((i + 1) / len(ordered))
    out = {}
    for game, r in ranks.items():
        for tid in ids[game]:
            out[tid] = max(out.get(tid, 0.0), sum(r) / len(r))
    return out


class Client:
    """IGDB's API with a token, a request at a time, paced."""

    def __init__(self, client_id, secret, agent):
        self.client_id, self.agent = client_id, agent
        body = urllib.parse.urlencode({"client_id": client_id, "client_secret": secret,
                                       "grant_type": "client_credentials"}).encode()
        self.token = self.send(TOKEN, body, {})["access_token"]

    def send(self, url, body, headers, tries=4):
        for attempt in range(tries):
            try:
                request = urllib.request.Request(url, data=body, method="POST",
                                                 headers={"User-Agent": self.agent, "Accept": "application/json", **headers})
                with urllib.request.urlopen(request, timeout=60) as r:
                    return json.load(r)
            except urllib.error.HTTPError as e:
                if attempt == tries - 1 or e.code not in (429, 500, 502, 503, 504):
                    raise
            except (urllib.error.URLError, TimeoutError):
                if attempt == tries - 1:
                    raise
            time.sleep(2 ** attempt)
        return None

    def query(self, endpoint, text):
        time.sleep(PAUSE)
        return self.send(API + endpoint, text.encode(), {"Client-ID": self.client_id,
                                                         "Authorization": "Bearer " + self.token}) or []


def read_records(client, names, query=None):
    """IGDB's games of these slugs, BATCH a request."""
    query = query or games_query
    records = []
    for i in range(0, len(names), BATCH):
        records += client.query("games", query(names[i:i + BATCH]))
    return records


def read(client, by_slug):
    """{"traits": …, "popularity": …, "hypes": …} for the games Wikidata links to IGDB."""
    records = []
    names = sorted(by_slug)
    for i in range(0, len(names), BATCH):
        records += client.query("games", games_query(names[i:i + BATCH]))
    ids, traits, hypes = read_games(records, by_slug)
    ratings = read_ratings(records, by_slug)
    found = []
    games = sorted(ids)
    step = BATCH // len(POPULARITY)   # a record for each kind of each game
    for i in range(0, len(games), step):
        found += client.query("popularity_primitives", popularity_query(games[i:i + step]))
    popularity = read_popularity(found, ids)
    print(f"igdb: {len(ids)} games found of {len(by_slug)}, {len(traits)} with traits, "
          f"{len(popularity)} with a popularity, {len(hypes)} with a hype", file=sys.stderr)
    return {"traits": traits, "popularity": popularity, "hypes": hypes, "ratings": ratings}
