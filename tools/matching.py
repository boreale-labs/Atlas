"""Ties the games no source links yet, by what the stores say of them: the same title, near years, a
publisher or developer in common. Wikidata and IGDB (tools/links.py, tools/identity.py) link a game by an
id; this is the next step for the games neither names on more than one store (most of Steam, the 3DS).

Each link made here is *inferred*: it carries a `confidence` (0..1) and the reason (`by`), in links.json's
`inferred` ({group: {platform: {"confidence": 0.95, "by": "title+year+maker"}}}), beside `games`, whose
readers see the ids as any other. Only a link at or above PUBLISH is written; the ones from REVIEW up to
PUBLISH are listed in links-review.json for a person to read, the others are only counted.

What is left alone, on purpose (a wrong link is worse than a missing one):
- a title that two games of one platform share (editions, remakes): nobody can say which one;
- a title too short or too common to mean one game (SHORT), unless a publisher agrees;
- years too far apart (a remake is not its original), and two groups both linked already (Wikidata or
  IGDB said they are two games, or did not know: that is theirs to settle).

Usage: matching.link(games, catalogs) -> (games, inferred, review, report); matching.catalogs(src, n3ds_games)
reads the stores' catalogs from the sources collected.
"""
import collections
import datetime
import hashlib
import re
import unicodedata

PUBLISH = 0.8     # a link at or above this is written; below, it is only listed (REVIEW) or counted
REVIEW = 0.5      # the lowest confidence listed for a person
SHORT = 6         # a title key shorter than this (letters and digits) needs a maker in common
MAX_GAP = 8       # years: two games further apart than this are not the same, whoever made them
EDITION_WORDS = (
    "definitive edition", "game of the year edition", "game of the year", "goty edition", "goty",
    "complete edition", "ultimate edition", "deluxe edition", "special edition", "enhanced edition",
    "digital edition", "standard edition", "anniversary edition", "collectors edition", "director s cut",
    "remastered", "remaster", "hd", "nintendo switch edition", "switch edition", "for nintendo switch",
    "pc edition", "windows edition", "xbox edition", "console edition")
COMPANY_WORDS = {"inc", "ltd", "llc", "limited", "co", "corp", "corporation", "gmbh", "sa", "sarl", "srl", "ab", "bv",
                 "games", "game", "studio", "studios", "entertainment", "interactive", "software", "publishing",
                 "digital", "productions", "the", "and", "of", "kk", "pty", "oy", "as", "s", "r", "l", "o"}
PLATFORMS = ("steam", "switch", "xbox", "gog", "3ds")
_EDITIONS = re.compile(r"\b(?:" + "|".join(sorted(EDITION_WORDS, key=len, reverse=True)) + r")\b")


def fold(text):
    """`text` lower case, without accents, marks or punctuation, words one space apart."""
    text = re.sub(r"[™®©℠]", "", str(text or ""))        # before NFKD, which spells ™ "TM"
    text = unicodedata.normalize("NFKD", text).casefold()
    text = "".join(c for c in text if not unicodedata.combining(c))
    text = text.replace("&", " and ").replace("'", "").replace("’", "")
    return re.sub(r"[^\w]+", " ", text).strip()


def title_keys(name):
    """(key, loose key): the title as it is, then without a leading article and the words that name an edition
    ("Definitive Edition", "Remastered"): the second ties "X: Complete Edition" to "X" at a lower confidence."""
    key = re.sub(r"^(?:the|a|an) ", "", fold(name))
    loose = re.sub(r"\s+", " ", _EDITIONS.sub(" ", key)).strip()
    return key, (loose if loose and loose != key else None)


def makers_of(*names):
    """The set of a company's significant words, one per name given: 'Ubisoft Entertainment' -> 'ubisoft'."""
    out = set()
    for name in names:
        words = [w for w in fold(name).split() if w not in COMPANY_WORDS]
        if words:
            out.add(words[0])
    return out


def year_of(day):
    """A year from YYYYMMDD (int), 'YYYY.MM.DD', a Unix time (seconds) or an ISO day; 0 when unknown."""
    try:
        if isinstance(day, str):
            digits = re.sub(r"\D", "", day)[:4]
            # 9998 is the Microsoft Store's day of a game not dated yet.
            return int(digits) if len(digits) == 4 and 1970 <= int(digits) <= 2100 else 0
        day = int(day or 0)
    except (TypeError, ValueError):
        return 0
    if 19_000_000 <= day <= 21_001_231:
        year = day // 10000
    elif 100_000_000 <= day <= 4_200_000_000:
        year = datetime.datetime.fromtimestamp(day, datetime.timezone.utc).year
    else:
        year = 0
    return year if 1970 <= year <= 2100 else 0


def _steam_year(release):
    """The year Steam's `release` says: the first of its dates (the first release, then the last one)."""
    days = [d for d in ((release or {}).get("original_steam_release_date"), (release or {}).get("steam_release_date")) if d]
    return min((year_of(d) for d in days if year_of(d)), default=0)


def score(a, b, loose=False):
    """(confidence, why) that entries `a` and `b` (same title) are one game: (year, makers) each."""
    (ya, ma), (yb, mb) = a, b
    gap = abs(ya - yb) if ya and yb else None
    maker = bool(ma & mb)
    if gap is not None and gap > MAX_GAP:
        return 0.0, "years"
    if maker and gap is not None and gap <= 1:
        s, why = 0.95, "title+year+maker"
    elif maker and (gap is None or gap <= 4):
        s, why = 0.9, "title+maker" + ("" if gap is None else "+years")
    elif maker:
        s, why = 0.8, "title+maker"
    elif gap is not None and gap <= 1:
        s, why = 0.8, "title+year"
    elif gap is not None and gap <= 3:
        s, why = 0.65, "title+years"
    elif gap is None:
        s, why = 0.5, "title"
    else:
        s, why = 0.4, "title"
    if loose:
        s, why = s - 0.1, why + "+edition"
    return round(s, 2), why


def catalogs(src, n3ds_games):
    """{platform: [(id, name, year, makers)]} of the stores' catalogs in the sources collected: Steam's games,
    the Switch's base games (titledb), the Microsoft Store's, GOG's, the 3DS's families (`n3ds_games`)."""
    import eaplay
    import links
    import xbox
    lists = src("msstore/eaplay.json").get("games") or {}
    named = {*xbox.known_of(src)[1], *(src("msstore/gamepass.json").get("games") or {})}
    apart = eaplay.alone(lists, named)              # a second product of a game for the PC: tools/eaplay.py ties them
    out = {p: [] for p in PLATFORMS}
    for app, item in (src("steam-store/apps.json").get("games") or {}).items():
        if item.get("type") != 0 or not item.get("name"):
            continue
        info = item.get("basic_info") or {}
        out["steam"].append((str(app), item["name"], _steam_year(item.get("release")),
                             makers_of(*[c.get("name") for c in (info.get("developers") or []) + (info.get("publishers") or [])])))
    for entry in (src("titledb/US.json").get("games") or {}).values():
        tid = links.normal("switch", entry.get("id"))
        if tid and not entry.get("isDemo") and entry.get("name"):
            out["switch"].append((tid, entry["name"], year_of(entry.get("releaseDate")), makers_of(entry.get("publisher"))))
    for pid, product in (src("msstore/products.json").get("games") or {}).items():
        if product.get("ProductKind") != "Game" or xbox.big_id(pid) in apart:
            continue
        local = (product.get("LocalizedProperties") or [{}])[0]
        market = (product.get("MarketProperties") or [{}])[0]
        bid = links.normal("xbox", pid)
        if bid and local.get("ProductTitle"):
            out["xbox"].append((bid, local["ProductTitle"], year_of(market.get("OriginalReleaseDate")),
                                makers_of(local.get("PublisherName"), local.get("DeveloperName"))))
    for gid, game in (src("gog/catalog/US.json").get("games") or {}).items():
        slug = links.normal("gog", game.get("slug"))
        if slug and game.get("productType") == "game" and game.get("title"):
            out["gog"].append((slug, game["title"], year_of(game.get("releaseDate")),
                               makers_of(*(game.get("developers") or []), *(game.get("publishers") or []))))
    for family, game in (n3ds_games or {}).items():
        if game.get("name"):
            out["3ds"].append((family, game["name"], year_of(game.get("release")), makers_of(game.get("publisher"))))
    return out


def key_of(ids):
    return "match:" + hashlib.sha1("|".join(sorted(f"{p}:{i}" for p, i in ids)).encode()).hexdigest()[:12]


def link(games, cats, publish=PUBLISH, review=REVIEW):
    """(games, inferred, review list, report): `games` ({group: {platform: [ids]}}, links.py's) with the ids the
    catalogs' titles tie to a game. `cats` is catalogs()'s. `inferred` is {group: {platform: {confidence, by}}};
    the review list [[confidence, by, [platform, id, name], [platform, id, name]]], best first; the report counts."""
    games = {g: {p: list(v) for p, v in ids.items()} for g, ids in games.items()}
    owner = {(p, i): g for g, ids in games.items() for p, vs in ids.items() for i in vs}
    buckets = collections.defaultdict(lambda: collections.defaultdict(list))   # key -> platform -> entries
    for platform, entries in cats.items():
        for entry in entries:
            key, loose = title_keys(entry[1])
            if key:
                buckets[key][platform].append((entry, False))
            if loose:
                buckets[loose][platform].append((entry, True))
    report = collections.Counter()
    pairs = []
    for key in sorted(buckets):
        by_platform = buckets[key]
        if len(by_platform) < 2:
            continue
        clear = {}
        for platform, entries in by_platform.items():
            ids = {e[0][0] for e in entries}
            if len(ids) == 1:
                clear[platform] = entries[0]
            else:
                report["ambiguous"] += 1       # two games of one platform carry this title
        names = sorted(clear)
        for n, pa in enumerate(names):
            for pb in names[n + 1:]:
                (ea, la), (eb, lb) = clear[pa], clear[pb]
                confidence, why = score((ea[2], ea[3]), (eb[2], eb[3]), la or lb)
                if len(re.sub(r"\W", "", key)) < SHORT and "maker" not in why:
                    confidence, why = min(confidence, 0.4), "short title"
                pairs.append((confidence, why, (pa, ea), (pb, eb)))
    pairs.sort(key=lambda p: (-p[0], p[1], p[2][0], p[2][1][0], p[3][0], p[3][1][0]))
    inferred, reviewed, seen = {}, [], set()
    for confidence, why, (pa, ea), (pb, eb) in pairs:
        ka, kb = (pa, ea[0]), (pb, eb[0])
        if (ka, kb) in seen:
            continue
        seen.add((ka, kb))
        if confidence < publish:
            if confidence >= review and not (owner.get(ka) and owner.get(ka) == owner.get(kb)):
                reviewed.append([confidence, why, [pa, ea[0], ea[1]], [pb, eb[0], eb[1]]])
            else:
                report["dropped"] += 1
            continue
        ga, gb = owner.get(ka), owner.get(kb)
        if ga and ga == gb:
            report["already"] += 1
            continue
        if ga and gb:
            report["conflict"] += 1            # two groups already: Wikidata's or IGDB's to settle
            continue
        group = ga or gb
        wanted = {pa: ea[0], pb: eb[0]}
        if group and any(games[group].get(p) and wanted[p] not in games[group][p] for p in wanted):
            report["conflict"] += 1            # the group has another id on this platform already
            continue
        if group is None:
            group = key_of([ka, kb])
            games[group] = {}
            report["new"] += 1
        else:
            report["joined"] += 1
        for platform, value in wanted.items():
            have = games[group].setdefault(platform, [])
            if value not in have:
                have.append(value)
                have.sort()
                owner[(platform, value)] = group
                inferred.setdefault(group, {})[platform] = {"confidence": confidence, "by": why}
        report["linked"] += 1
    inferred = {g: v for g, v in sorted(inferred.items())}
    reviewed.sort(key=lambda r: (-r[0], r[2][0], r[2][1], r[3][0], r[3][1]))
    report["review"] = len(reviewed)
    return games, inferred, reviewed, dict(report)

