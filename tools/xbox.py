#!/usr/bin/env python3
"""The Xbox and Microsoft Store's files, by Microsoft Store product id (its
"bigId", 12 characters, upper case), in platforms/xbox/:

- every Monday (build.yml), `tools/xbox.py catalog`:
  - platforms/xbox/popular.json: [score, trend, critics], as platforms/switch/popular.json:
    half the game's renown on Wikipedia (by the Wikidata item that gives its
    Microsoft Store id, P5885), half its players' ratings on the store; a
    game in the Game Pass lifted;
  - platforms/xbox/games.json: each game's name, release (first_release when it is from
    before the Xbox One), players' rating, Game Pass,
    Wikidata item and traits (developers, publishers, genres), the Xbox it is made for (consoles) and
    those it only runs on through their compatibility (compatible), whether it runs on a PC, an Xbox or
    both (devices), as the store says;
  - platforms/xbox/gamepass.json: the games in the Game Pass, ["console", "pc"];
  - platforms/xbox/eaplay.json: those in EA Play, the same way;
  - platforms/xbox/upcoming.json and platforms/xbox/similar.json;
  - platforms/xbox/relations.json: the bundles that are an edition of a game or several games (tools/relations.py).

The games are those Wikidata gives a Microsoft Store id (some 6,500) and the
Game Pass's and EA Play's (their public lists, console and PC); the Microsoft Store's
catalog (displaycatalog.mp.microsoft.com, no key) says which are games and
gives the rest, 200 a request.

Usage: tools/xbox.py catalog <out-dir> <previous-dir> <sources-dir>
  (from the sources tools/collect.py keeps: msstore, wikidata, wikipedia)
"""
import concurrent.futures
import datetime
import re
import sys
import time
import urllib.error
import urllib.parse

import alike
import build
import common
import critics
import features
import igdb
import platforms
import playstation
import relations

XBOX = "xbox"
LAUNCH = 20131122       # the Xbox One's: a date before is another machine's
PRODUCTS = ("https://displaycatalog.mp.microsoft.com/v7.0/products?bigIds={ids}&market={country}"
            "&languages=en-us&fieldsTemplate=details")
GAMEPASS = "https://catalog.gamepass.com/sigls/v2?id={list}&language=en-us&market=US"
# EA Play's lists are served beside the Game Pass's: the games of EA's own subscription, on the console and on the PC.
EAPLAY_LISTS = {"console": "b8900d09-a491-44cc-916e-32b5acae621b", "pc": "1d33fbb9-b895-4732-a8ca-a55c8b99fa2c"}
GAMEPASS_LISTS = {"console": "f6f1f99f-9b49-4ccd-b3bf-4d9767a77f5e", "pc": "fdd9e2a7-0fee-49f6-ad69-4354098401ff"}
# The generations as the store names them, by Atlas' folder (tools/consoles.py). An Xbox 360's or first Xbox's game
# is one of ConsoleGen8 too, since it runs there: its package's family says what it is.
GENERATIONS = {"ConsoleGen8": "xboxone", "ConsoleGen9": "xboxseries"}
# What a product's packages depend on, by what it then runs on.
DEVICES = {"pc": {"Windows.Desktop", "Windows.Universal", "Windows.Windows8x"}, "xbox": {"Windows.Xbox"}}
OLDER = "Xbox360BackwardCompatibil."
QUERY = """
PREFIX wdt: <http://www.wikidata.org/prop/direct/>
PREFIX wikibase: <http://wikiba.se/ontology#>
PREFIX schema: <http://schema.org/>
SELECT ?tid ?item ?links ?article WHERE {
  ?item wdt:P5885 ?tid; wikibase:sitelinks ?links.
  OPTIONAL { ?article schema:about ?item; schema:isPartOf <https://en.wikipedia.org/>. }
}
"""
QLEVER = "https://qlever.dev/api/wikidata"
BIG_ID = re.compile(r"^[0-9A-Z]{12}$")
BATCH = 200
DEPTH = 4                # a bundle in a bundle in a bundle
WORKERS = 3
PAUSE = 0.3
LATE_DAYS = 30           # a store's day this far behind the console's own is not the game's: the store dated a new page of it
UPCOMING_DAYS = 365


def big_id(value):
    v = (value or "").strip().upper()
    return v if BIG_ID.match(v) else None


def read_products(ids, country, fetch, workers=WORKERS, pause=PAUSE):
    """{bigId: the store's product} of the ids it knows in `country`."""
    ids = sorted(ids)
    batches = [ids[i:i + BATCH] for i in range(0, len(ids), BATCH)]

    def ask(batch):
        time.sleep(pause)
        try:
            body = fetch(PRODUCTS.format(ids=",".join(batch), country=country))
        except (urllib.error.URLError, OSError, ValueError) as e:
            print(f"xbox: {country}: {e}", file=sys.stderr)
            return []
        return (body or {}).get("Products") or []

    out = {}
    with concurrent.futures.ThreadPoolExecutor(workers) as pool:
        for products in pool.map(ask, batches):
            for p in products:
                pid = big_id(p.get("ProductId"))
                if pid:
                    out[pid] = p
    print(f"xbox: {country}: {len(out)} of {len(ids)} products known", file=sys.stderr)
    return out


def included(product):
    """The products a bundle is made of, by bigId, as each way it is sold says."""
    found = (big_id((b or {}).get("BigId")) for s in product.get("DisplaySkuAvailabilities") or []
             for b in ((s.get("Sku") or {}).get("Properties") or {}).get("BundledSkus") or [])
    return list(dict.fromkeys(i for i in found if i and i != big_id(product.get("ProductId"))))


def read_contents(products, read):
    """{bigId: {"type", "title", "includes"}} of what the bundles of `products` ({bigId: the store's product}) are made
    of and is not one of them (a DLC, a game sold in a bundle only). read(ids) gives the store's products."""
    out, wanted = {}, {i for p in products.values() for i in included(p)} - set(products)
    for _ in range(DEPTH):
        if not wanted:
            break
        found = read(wanted)
        for pid, p in found.items():
            out[pid] = {"type": str(p.get("ProductKind") or "").lower(),
                        "title": ((p.get("LocalizedProperties") or [{}])[0].get("ProductTitle") or "")[:200]}
            if included(p):
                out[pid]["includes"] = included(p)
        wanted = {i for p in found.values() for i in included(p)} - set(products) - set(out)
    return dict(sorted(out.items()))


def rating(product):
    """[count, percent] of the store's players' ratings of all time, or None."""
    for usage in ((product.get("MarketProperties") or [{}])[0].get("UsageData")) or []:
        if usage.get("AggregateTimeSpan") == "AllTime" and usage.get("RatingCount"):
            return [int(usage["RatingCount"]), round(float(usage.get("AverageRating") or 0) * 20)]
    return None


def day_of(text):
    """A day as YYYYMMDD, 0 for none or a placeholder: 1753 (SQL Server's smallest date) and the far
    years the store puts on a game not dated yet (9998-12-30)."""
    digits = (text or "")[:10].replace("-", "")
    ok = len(digits) == 8 and digits.isdigit() and not digits.startswith("1753") and int(digits[:4]) < 2100
    return int(digits) if ok else 0


def is_older(product):
    """Whether the product is an Xbox 360's or the first Xbox's game, which newer ones run through their compatibility."""
    return ((product.get("Properties") or {}).get("PackageFamilyName") or "").startswith(OLDER)


def generations(product):
    """(consoles the product is made for, consoles it only runs on), of GENERATIONS' folders: the store says which it
    is optimized for and which it is compatible with."""
    props = product.get("Properties") or {}
    made = {GENERATIONS.get(g) for g in props.get("XboxConsoleGenOptimized") or ()} - {None}
    runs = {GENERATIONS.get(g) for g in props.get("XboxConsoleGenCompatible") or ()} - {None}
    if any(a.get("Name") == "ConsoleGen9Optimized" for a in props.get("Attributes") or ()):
        made.add("xboxseries")
    if is_older(product):
        made, runs = set(), made | runs
    return sorted(made), sorted(runs - made)


def devices(product, lists=()):
    """["pc", "xbox"], or the one of them the product runs on: what its packages ask for, the Xbox it is made for, the
    lists of the Game Pass or EA Play it is in ("console", "pc"). Empty when the store says none (a phone's game, one not out yet)."""
    asked = set((product.get("Properties") or {}).get("Platforms") or ())
    out = {name for name, wanted in DEVICES.items() if asked & wanted}
    if any(generations(product)) or "console" in lists:
        out.add("xbox")
    if "pc" in lists:
        out.add("pc")
    return sorted(out)


def entry(product, qid=None, gamepass=(), eaplay=()):
    local = (product.get("LocalizedProperties") or [{}])[0]
    out = {"name": common.clean_name(local.get("ProductTitle"))}
    if qid:
        out["qid"] = qid
    day = day_of(((product.get("MarketProperties") or [{}])[0]).get("OriginalReleaseDate"))
    # A game of the Xbox 360 or the first Xbox keeps its first day in the store: the game's, not the Xbox One's.
    common.date_entry(out, day, LAUNCH)
    if is_older(product):
        out.pop("release", None)        # the day it began to run on the Xbox One is no release
    made, runs = generations(product)
    out.update({k: v for k, v in (("consoles", made), ("compatible", runs), ("devices", devices(product, {*gamepass, *eaplay}))) if v})
    r = rating(product)
    if r:
        out["rating"] = r
    if gamepass:
        out["gamepass"] = sorted(gamepass)
    if eaplay:
        out["eaplay"] = sorted(eaplay)

    def named(kind, name):
        name = (name or "").strip()
        return [[f"{kind}:{name.lower()}", name[:120]]] if name else []
    categories = (product.get("Properties") or {}).get("Categories") or []
    traits = {"developers": named("name", local.get("DeveloperName")),
              "publishers": named("name", local.get("PublisherName")),
              "genres": [[f"genre:{c.lower()}", c] for c in categories if isinstance(c, str)][:features.MAX_TRAITS]}
    out.update({k: v for k, v in traits.items() if v})
    return out


def read_gamepass(fetch, lists=None, called="Game Pass"):
    """{bigId: ["console", "pc"]} of the Game Pass's public lists (or of `lists`, EAPLAY_LISTS)."""
    out = {}
    for name, sigl in (lists or GAMEPASS_LISTS).items():
        try:
            body = fetch(GAMEPASS.format(list=sigl)) or []
        except (urllib.error.URLError, OSError, ValueError) as e:
            print(f"xbox: {called} {name}: {e}", file=sys.stderr)
            continue
        for row in body:
            pid = big_id((row or {}).get("id"))
            if pid:
                out.setdefault(pid, []).append(name)
    return out


def popular(known, critics, read, games):
    """{bigId: [score, trend, critics]}: half the renown on Wikipedia, half the
    store's ratings; a game in the Game Pass lifted."""
    wiki = build.popular(known, critics, read)
    most = max((g["rating"][0] for g in games.values() if "rating" in g), default=0)
    table = {}
    for pid, g in games.items():
        w = wiki.get(pid, [0, 0, 0])
        score = 0.5 * w[0] / 100 + 0.5 * common.scale(g["rating"][0] if "rating" in g else 0, most)
        if g.get("gamepass"):
            score = max(score, 0.75 * score + 0.25 * 0.5)
        if round(score * 100) > 0:
            table[pid] = [round(score * 100), w[1], w[2]]
    return dict(sorted(table.items()))


def wikidata_rows():
    try:
        return common.sparql(QUERY)
    except (urllib.error.URLError, TimeoutError, ValueError, KeyError) as e:
        print(f"xbox: Wikidata's service: {e}; QLever asked", file=sys.stderr)
        body = common.fetch(QLEVER + "?" + urllib.parse.urlencode({"query": QUERY}), tries=3, timeout=300,
                            headers={"Accept": "application/sparql-results+json"})
        return body["results"]["bindings"]


def known_of(src):
    rows = common.bindings(src("wikidata/xbox.json").get("rows") or [])
    return rows, build.games(rows, ident=big_id)


def store_games(src, rows, known):
    """(the Game Pass's lists, {bigId: games.json entry} of the products collected that are games). EA Play's product
    of a game for the PC is not a second entry of it: the console's says `eaplay: ["console", "pc"]` (tools/eaplay.py)."""
    import eaplay
    qids = {}
    for b in rows:
        pid = big_id(b["tid"]["value"])
        if pid and pid not in qids:
            qids[pid] = b["item"]["value"].rsplit("/", 1)[-1]
    gamepass = src("msstore/gamepass.json").get("games") or {}
    found = src("msstore/products.json").get("games") or {}
    lists = src("msstore/eaplay.json").get("games") or {}
    pairs = eaplay.twins(found, lists, {*known, *gamepass})
    where = {pid: set(names) for pid, names in lists.items() if pid not in pairs}
    for pid, twin in pairs.items():
        where.setdefault(twin, set()).update(lists[pid])
    return gamepass, {pid: entry(p, qids.get(pid), gamepass.get(pid, ()), where.get(pid, ())) for pid, p in found.items()
                      if p.get("ProductKind") == "Game" and pid not in pairs and (pid in known or pid in gamepass or pid in lists)}


def console_days(src):
    """{Wikidata item: {"xboxone": YYYYMMDD, "xboxseries": …}}: each game's day on those consoles, as Wikidata, else IGDB,
    says it."""
    rows = common.bindings(src("wikidata/consoles-dates.json").get("rows") or [])
    said, registry, out = igdb.releases(src), platforms.registry()["platforms"], {}
    for pid in GENERATIONS.values():
        days = {game: d[registry[pid]["igdb"]] for game, d in said.items() if registry[pid].get("igdb") in d}
        for game, day in {**days, **playstation.releases(rows, registry[pid]["qid"])}.items():
            if day >= LAUNCH:
                out.setdefault(game, {})[pid] = day
    return out


def _date(day):
    try:
        return datetime.date(day // 10000, day // 100 % 100, day % 100)
    except ValueError:
        return None


def set_days(games, days):
    """Gives its day on the console to each game the store dates LATE_DAYS after it: the store dates a page, and a game
    whose page was made again (a new edition, a free update) says that day. A product of one console is measured against
    that console's day only, one of the PC alone against none. A game the store has at its day keeps its other products as
    they are: those are later editions; one it has at none has the earliest of them put right, and the ones that are no
    edition. Returns how many were wrong."""
    late, right = {}, set()
    for pid, g in games.items():
        mine = [day for console, day in (days.get(g.get("qid")) or {}).items() if console in (g.get("consoles") or ())]
        day, store = _date(min(mine)) if mine else None, _date(g.get("release") or 0)
        if day and store and (store - day).days > LATE_DAYS:
            late.setdefault(g["qid"], []).append((store, pid, min(mine)))
        elif day and store:
            right.add(g["qid"])
    wrong = 0
    for item, found in late.items():
        if item in right:
            continue
        for n, (_, pid, day) in enumerate(sorted(found)):
            if not n or alike.plain(games[pid]["name"]) == games[pid]["name"]:
                games[pid]["release"] = day
                wrong += 1
    return wrong


def views_known(src):
    """{bigId: (sitelinks, English page)} of the games whose views count."""
    rows, known = known_of(src)
    _, games = store_games(src, rows, known)
    return {pid: known[pid] for pid in games if pid in known}


def catalog(src, out_dir, previous_dir, today):
    report = []
    rows, known = known_of(src)
    gamepass, games = store_games(src, rows, known)
    print(f"xbox: {set_days(games, console_days(src))} games the store dates after their day on the console", file=sys.stderr)
    print(f"xbox: IGDB's traits or rating for {igdb.complete(games, igdb.others(src))} games", file=sys.stderr)
    print(f"xbox: {len(games)} games, {sum(1 for g in games.values() if 'gamepass' in g)} in the Game Pass, "
          f"{sum(1 for g in games.values() if 'eaplay' in g)} in EA Play", file=sys.stderr)
    scores = critics.of(critics.read(src, XBOX), {pid: g["qid"] for pid, g in games.items() if g.get("qid")})
    print(f"xbox: {critics.attach(games, scores)} games with critics' scores", file=sys.stderr)
    starts, end = build.months(today)
    read = build.views_from({pid: known[pid] for pid in games if pid in known},
                            src("wikipedia/monthly.json").get("pages") or {})
    table = popular(known, critics.weighed(scores), read, games)
    first = int(today.strftime("%Y%m%d"))
    last = int((today + datetime.timedelta(days=UPCOMING_DAYS)).strftime("%Y%m%d"))
    coming = {pid: [g["release"], g["name"]] for pid, g in sorted(games.items()) if first < g.get("release", 0) <= last}
    traits = {pid: {k: g[k] for k in ("developers", "publishers", "genres") if k in g} for pid, g in games.items()}

    def payload(source, entries, **extra):
        return {"platform": XBOX, "generated": today.isoformat(), **extra, "schema": common.SCHEMA, "source": source,
                "games": entries}
    common.publish(out_dir, f"platforms/{XBOX}/games.json", payload(
        "Microsoft Store's catalog (displaycatalog), Game Pass and EA Play lists, Wikidata (P5885, P444)", dict(sorted(games.items()))),
        previous_dir, report)
    common.publish(out_dir, f"platforms/{XBOX}/gamepass.json", payload(
        "Game Pass's lists (console, PC)", {pid: gamepass[pid] for pid in sorted(gamepass) if pid in games}),
        previous_dir, report)
    common.publish(out_dir, f"platforms/{XBOX}/eaplay.json", payload(
        "EA Play's lists (console, PC)", {pid: g["eaplay"] for pid, g in sorted(games.items()) if "eaplay" in g}),
        previous_dir, report)
    common.publish(out_dir, f"platforms/{XBOX}/popular.json", payload(
        "Wikidata (P5885, sitelinks, P444 with P7887), Wikimedia pageviews (en.wikipedia), the store's ratings, "
        "the Game Pass", table, month=starts[-1].strftime("%Y-%m"), views=bool(read)), previous_dir, report)
    common.publish(out_dir, f"platforms/{XBOX}/upcoming.json", payload("Microsoft Store's catalog", coming), previous_dir, report)
    common.publish(out_dir, f"platforms/{XBOX}/similar.json", payload(
        "platforms/xbox/games.json's traits", features.similar(traits, max_shared=300)), previous_dir, report)
    contents = src("msstore/contents.json").get("games") or {}
    if contents:
        products = relations.read({pid: relations.Product(
            (p.get("LocalizedProperties") or [{}])[0].get("ProductTitle"), p.get("ProductKind") == "Game",
            (p.get("Properties") or {}).get("Bundled") or ()) for pid, p in (src("msstore/products.json").get("games") or {}).items()}, contents)
        common.publish(out_dir, f"platforms/{XBOX}/relations.json", relations.payload(
            XBOX, today.isoformat(), "Microsoft Store's catalog: what each bundle is made of", products, games), previous_dir, report)
    print(common.summary(report), file=sys.stderr)


def main():
    what, out_dir, previous_dir, sources_dir = sys.argv[1:5]
    common.timed(out_dir, f"xbox {what}", lambda: {"catalog": catalog}[what](
        common.reader(sources_dir, previous_dir), out_dir, previous_dir, datetime.date.today()))


if __name__ == "__main__":
    main()
