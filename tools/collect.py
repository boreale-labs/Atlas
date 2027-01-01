#!/usr/bin/env python3
"""Each source asked once, its answers kept as they are (only what Atlas
uses, normalized) in sources/<source>/, keyed by the source's own ids; the
platforms' files are then made from these (each platform's tool), without
asking anything more. A source's file has its own guard: one that has lost
too many records against the last run's is not published, the last run's
is kept and said (common.publish_source).

- wikidata: the queries' rows, {variable: value}, a file a query:
  - weekly: switch (P11072, sitelinks, English page, critics), switch-<kind>
    (series, developers, publishers, genres, modes), switch-steam (P1733),
    switch-igdb (P5794), others-igdb (P5794 of every other platform's
    games), steam (P1733), gog (P2725), xbox (P5885), links
    (every store's ids), retro (P400), retro-<kind> and retro-dates (P577), playstation (the
    PS4's and PS5's games, P400), playstation-<kind> (their series,
    developers, publishers, genres, modes) and playstation-dates (P577), the same for the
    Switch 2, Xbox One and Xbox Series X|S (consoles…) and for Ubisoft Connect and
    Battle.net (pcstores…), 3ds
    (the 3DS's games' Japanese labels, English aliases, dates and GameTDB
    codes, for tools/n3ds.py's match);
  - daily: switch-pages (the best known Switch games' pages in LANGS).
- titledb (weekly): blawar/titledb's US, GB and JP lists, by titledb's key.
- steam-store (weekly): apps.json (GetItems, by app id), tags.json,
  most-played.json, accounts.json (the account the pages of Ubisoft's and
  Blizzard's games ask for, tools/pcstores.py).
- steamspy (weekly): apps.json, its owners and players by app id.
- steam-achievements (weekly): apps.json, how many players have each achievement of the best known Steam games,
  as [count, mean percent, rare count] by app id.
- gog (weekly): catalog/US.json, the catalog's products by product id in its
  trending order; contents.json, what each pack is made of.
- msstore (weekly): products.json, gamepass.json, eaplay.json and contents.json (what its bundles are made of).
- igdb (weekly, with its keys): games.json and popularity.json, IGDB's records
  of the Switch's games; others.json, of every other platform's games
  Wikidata links to IGDB (tools/igdb.py); visits (daily): visits.json, how much more each game is
  visited there than usual, never the visits themselves (tools/visits.py).
- nlib-ctr (weekly): Nlib API's 3DS lists of title ids (categories.json)
  and its base games' names, regions and product codes (titles.json, each
  asked once: tools/n3ds.py).
- websites (weekly): answers.json, the games' official websites (wikidata's
  facts-website) that no longer answer (tools/websites.py).
- wikipedia: weekly monthly.json (the best known games' English pages'
  views a month), daily daily.json (their pages' views a day, LANGS).

Usage: tools/collect.py <source> weekly|daily <out-dir> <previous-dir> [fresh-dir…]
  (fresh-dir: this run's collected sources a source needs, e.g. wikidata's)
"""
import datetime
import json
import os
import re
import sys
import urllib.error
import urllib.parse
import zlib

import build
import common
import consoles
import critics
import extracts
import features
import given
import gog
import identity
import igdb
import pageviews
import links
import n3ds
import pcstores
import playstation
import retro
import steam
import text
import trends
import visits
import wdfacts
import websites
import xbox

TITLEDB_REGIONS = ("US.en.json", "GB.en.json", "JP.ja.json")
TITLEDB_VERSIONS = "versions.json"      # {title id: {version: day}}, every update the eShop ever served
VERSIONS_KEPT = 100                     # the newest versions of a game that are kept
TITLEDB = "https://raw.githubusercontent.com/blawar/titledb/master/{file}"
TITLEDB_COMMITS = "https://api.github.com/repos/blawar/titledb/commits?path={file}&per_page=1"
TITLEDB_STALE_DAYS = 45     # a list not touched for this long is said (upstream froze after 2026-10-16)
TITLEDB_FIELDS = ("id", "name", "releaseDate", "isDemo", "publisher", "category", "intro", "description",
                  "languages", "numberOfPlayers", "rating")
# The other regions' lists give the names the US one lacks: no need of their texts.
TITLEDB_SHORT = ("id", "name", "releaseDate", "isDemo")


# The weekly queries whose games are named from their Wikidata label.
NAMING = ("retro", "playstation", consoles.NAME, pcstores.NAME)


def payload(name, today, source, licence, **records):
    return {"source_id": name, "generated": today.isoformat(), "source": source,
            "license": licence, **records, "schema": common.SOURCE_SCHEMA}


def wikidata_weekly():
    """[(file, rows)] of the weekly queries, in the order they are asked."""
    out = [("switch", lambda: common.sparql(build.QUERY))]
    for kind, (prop, _) in features.KINDS.items():
        out.append((f"switch-{kind}", lambda prop=prop: common.sparql(features.TRAIT_QUERY.format(prop=prop))))
    out += [("switch-steam", lambda: common.sparql(features.STEAM_QUERY)),
            ("switch-igdb", lambda: common.sparql(igdb.SLUG_QUERY)),
            ("others-igdb", lambda: common.sparql(igdb.others_query(retro.PLATFORMS + playstation.ITEMS + consoles.ITEMS))),
            ("steam", steam.wikidata_rows), ("gog", gog.wikidata_rows), ("xbox", xbox.wikidata_rows),
            ("critics", lambda: common.sparql(critics.QUERY)), ("links", links.rows), ("retro", lambda: retro.query(retro.GAMES))]
    for kind in retro.KINDS:
        out.append((f"retro-{kind}", lambda kind=kind: retro.query(
            retro.TRAITS.replace("{prop}", features.KINDS[kind][0]))))
    out.append(("retro-dates", lambda: retro.query(retro.DATES)))
    out.append(("playstation", lambda: common.sparql(playstation.GAMES)))
    for kind in playstation.KINDS:
        out.append((f"playstation-{kind}", lambda kind=kind: common.sparql(playstation.query(kind))))
    out.append(("playstation-dates", lambda: common.sparql(playstation.DATES)))
    out.append((consoles.NAME, lambda: common.sparql(consoles.GAMES)))
    for kind in playstation.KINDS:
        out.append((f"{consoles.NAME}-{kind}", lambda kind=kind: common.sparql(consoles.query(kind))))
    out.append((f"{consoles.NAME}-dates", lambda: common.sparql(consoles.DATES)))
    out.append((pcstores.NAME, lambda: pcstores.rows(pcstores.GAMES)))
    for kind in playstation.KINDS:
        out.append((f"{pcstores.NAME}-{kind}", lambda kind=kind: pcstores.rows(pcstores.query(kind))))
    out.append((f"{pcstores.NAME}-dates", lambda: pcstores.rows(pcstores.DATES)))
    out.append(("3ds", lambda: common.sparql(n3ds.EXTRA)))
    out += wdfacts.queries()
    return out


def collect_wikidata(what, out_dir, previous_dir, fresh, today, report):
    named = []          # the rows that name the games of a machine, for the last query
    if what == "weekly":
        asked = wikidata_weekly() + [("labels", lambda: retro.read_labels(named))]
    else:
        # Each platform's best known games' pages (tools/trends.py's PLATFORMS).
        def pages(platform, prop):
            best = trends.top(common.previous_file(previous_dir, f"platforms/{platform}/popular.json"))
            rows = []
            for i in range(0, len(best), trends.BATCH):
                rows += common.sparql(trends.pages_query(best[i:i + trends.BATCH], prop))
            return rows
        asked = [(f"{platform}-pages", lambda platform=platform, prop=prop: pages(platform, prop))
                 for platform, prop, _ in trends.PLATFORMS]
    for name, ask in asked:       # the queries are spaced by common.PACING (Wikidata's own manners)
        try:
            found = ask()
            rows = common.rows_of(found)
        except (urllib.error.URLError, TimeoutError, ValueError, KeyError) as e:
            print(f"wikidata: {name}: {e}, the last run's kept", file=sys.stderr)
            # Its games still need a name: those of the last run, else the labels lose them.
            if name in NAMING and previous_dir:
                last = common.read_records(previous_dir, f"{common.SOURCES}/wikidata/{name}.json")
                if last:
                    named.append(common.bindings(last.get("rows") or []))
            continue
        if name in NAMING:
            named.append(found)
        print(f"wikidata: {name}: {len(rows)} rows", file=sys.stderr)
        common.publish_source(out_dir, f"{common.SOURCES}/wikidata/{name}.json",
                              payload("wikidata", today, "Wikidata", "CC0-1.0", rows=rows), previous_dir, report)


def titledb_commit_day(file):
    """YYYY-MM-DD of the last commit that touched `file` upstream, "" when GitHub does not say."""
    try:
        commits = common.fetch(TITLEDB_COMMITS.format(file=file))
        return str(commits[0]["commit"]["committer"]["date"])[:10]
    except (urllib.error.URLError, TimeoutError, ValueError, KeyError, IndexError, TypeError):
        return ""


def titledb_newest_release(titles, today):
    """YYYYMMDD of the latest base game out on or before `today` in a list (0 when none)."""
    day = int(today.strftime("%Y%m%d"))
    dates = [e["releaseDate"] for e in titles.values()
             if isinstance(e, dict) and not e.get("isDemo") and isinstance(e.get("releaseDate"), int)
             and 0 < e["releaseDate"] <= day]
    return max(dates, default=0)


def titledb_stale(updated, today, limit=TITLEDB_STALE_DAYS):
    """The line to say when the list was last touched more than `limit` days before `today`, else ""."""
    try:
        age = (today - datetime.date.fromisoformat(updated)).days
    except ValueError:
        return ""
    if age <= limit:
        return ""
    return (f"blawar/titledb's list was last updated on {updated}, {age} days ago: the Switch's names and release "
            "dates are no longer fed with new games (see docs/sources.md, \"When a source fails\").")


def titledb_versions(raw):
    """{TITLE ID: [[version, YYYYMMDD], ...]} (oldest first, VERSIONS_KEPT newest) from titledb's versions.json
    ({title id: {version: "YYYY-MM-DD"}}); an entry that is not that is left out."""
    out = {}
    if not isinstance(raw, dict):
        return out
    for key, found in raw.items():
        tid = str(key).strip().upper()
        if not re.fullmatch(r"[0-9A-F]{16}", tid) or not isinstance(found, dict):
            continue
        rows = []
        for version, day in found.items():
            try:
                number = int(version)
                stamp = int(str(day).replace("-", ""))
            except (TypeError, ValueError):
                continue
            if number >= 0 and 10_000_000 <= stamp <= 99_991_231:
                rows.append([number, stamp])
        if rows:
            out[tid] = sorted(rows)[-VERSIONS_KEPT:]
    return out


def collect_titledb(what, out_dir, previous_dir, fresh, today, report):
    for file in TITLEDB_REGIONS:
        titles = common.fetch(TITLEDB.format(file=file), timeout=600) or {}
        updated = titledb_commit_day(file)
        stale = titledb_stale(updated, today) if file.startswith("US.") else ""     # said once, by the main list
        if stale:
            print(f"::warning::{stale}", file=sys.stderr)
            if os.environ.get("ALERTS"):
                with open(os.environ["ALERTS"], "a", encoding="utf-8") as f:
                    f.write(f"{stale}\n")
        fields = TITLEDB_FIELDS if file.startswith("US.") else TITLEDB_SHORT
        games = {}
        for key, entry in titles.items():
            if isinstance(entry, dict):
                # The eShop's texts stay out of what is published: their words only (tools/text.py).
                games[key] = text.digest({f: entry[f] for f in fields if entry.get(f) is not None})
        region = file.split(".")[0]
        common.publish_source(out_dir, f"{common.SOURCES}/titledb/{region}.json", payload(
            "titledb", today, f"blawar/titledb ({file})", "as published by blawar/titledb", file=file,
            upstream_updated=updated, newest_release=titledb_newest_release(titles, today), games=games),
            previous_dir, report)
    # Every version of every game (a file of its own: the lists above have none).
    versions = titledb_versions(common.fetch(TITLEDB.format(file=TITLEDB_VERSIONS), timeout=600))
    if versions:
        common.publish_source(out_dir, f"{common.SOURCES}/titledb/versions.json", payload(
            "titledb", today, f"blawar/titledb ({TITLEDB_VERSIONS})", "as published by blawar/titledb", games=versions),
            previous_dir, report)


STEAM_ITEM = {"basic_info": ("franchises", "developers", "publishers"),
              "reviews": ("summary_filtered",), "release": ("steam_release_date", "original_steam_release_date",
                                                            "is_coming_soon"),
              # Where it runs (Windows, Mac, Linux) and how the Steam Deck takes it (0 unknown, 1 unsupported,
              # 2 playable, 3 verified); what it offers (player and feature categories, controller support).
              "platforms": ("windows", "mac", "steamos_linux", "steam_deck_compat_category"),
              "categories": ("supported_player_categoryids", "feature_categoryids", "controller_categoryids"),
              # Its pictures: the store's file names (the header and the small capsule), see steam_pictures.
              "assets": ("header", "small_capsule")}
SHOTS = 6      # screenshots kept for a game


def steam_pictures(item):
    """The names of a game's first screenshots (ss_<hash>.jpg, or <hash>/ss_<hash>.jpg for the newer ones), and its
    languages as [Steam's language number, 1 when its voices are in it]; the app's path and the cache stamps the
    store puts around are dropped."""
    out = {}
    shots = (item.get("screenshots") or {}).get("all_ages_screenshots") or []
    # Steam files newer games' screenshots in a folder of their own (steam/apps/<id>/<hash>/ss_<hash>.jpg): the name keeps it.
    names = [re.sub(r"^steam/apps/\d+/", "", s["filename"].split("?")[0]) for s in shots if isinstance(s, dict) and s.get("filename")]
    if names:
        out["screenshots"] = names[:SHOTS]
    langs = [[l["elanguage"], 1 if l.get("full_audio") else 0] for l in item.get("supported_languages") or []
             if isinstance(l, dict) and l.get("supported") and isinstance(l.get("elanguage"), int)]
    if langs:
        out["languages"] = langs
    return out


def steam_item(item):
    """What Atlas keeps of a GetItems item (steam.entry's and features.reviews_of's fields)."""
    out = {k: item[k] for k in ("appid", "success", "type", "name", "is_free", "tagids") if k in item}
    for k, fields in STEAM_ITEM.items():
        part = item.get(k)
        if isinstance(part, dict):
            out[k] = {f: part[f] for f in fields if f in part}
    out.update(steam_pictures(item))
    return out


def collect_steam_store(what, out_dir, previous_dir, fresh, today, report):
    fetch = lambda url: common.fetch(url, tries=3, patient=False, timeout=60)   # noqa: E731
    store = "Steam's store (api.steampowered.com)"
    terms = "Steam's terms of use (Valve)"
    rows = common.bindings(common.source(f"{common.SOURCES}/wikidata/steam.json", *fresh).get("rows") or [])
    switch_rows = common.bindings(common.source(f"{common.SOURCES}/wikidata/switch-steam.json", *fresh).get("rows") or [])
    known = build.games(rows, ident=steam.app_id)
    played = steam.most_played(fetch(steam.MOST_PLAYED))
    tags = steam.tag_names(fetch(steam.TAGS))
    switch_apps = {str(app) for app in features.steam_ids(switch_rows, build.base_id).values()}
    base, refused = f"{common.SOURCES}/steam-store", []
    items = steam.read_items(set(known) | set(played) | switch_apps, fetch, refused=refused)
    # The store refuses some of the requests, 200 games each and never the same ones: their games stay as the last run had
    # them, or thousands would leave the data, and come back, at every run.
    before = ((common.read_records(previous_dir, f"{base}/apps.json") or {}).get("games") or {}) if previous_dir and refused else {}
    stay = {app: before[app] for app in refused if app in before}
    if refused:
        print(f"steam-store: {len(refused)} apps not answered for, {len(stay)} of them as the last run had them", file=sys.stderr)
    common.publish_source(out_dir, f"{base}/apps.json", payload(
        "steam-store", today, store + ": IStoreBrowseService/GetItems", terms,
        games={**stay, **{app: steam_item(item) for app, item in items.items()}}), previous_dir, report)
    common.publish_source(out_dir, f"{base}/tags.json", payload(
        "steam-store", today, store + ": IStoreService/GetTagList", terms,
        items={str(k): v for k, v in tags.items()}), previous_dir, report)
    common.publish_source(out_dir, f"{base}/most-played.json", payload(
        "steam-store", today, store + ": ISteamChartsService/GetMostPlayedGames", terms, items=played),
        previous_dir, report)
    last = (common.source(f"{base}/accounts.json", previous_dir) or {}).get("games") or {} if previous_dir else {}
    common.publish_source(out_dir, f"{base}/accounts.json", payload(
        "steam-store", today, "Steam's store (store.steampowered.com): appdetails, the account a game asks for", terms,
        games=steam_accounts({**stay, **items}, last, today.toordinal() // 7, fetch)), previous_dir, report)


STEAM_PAGE = "https://store.steampowered.com/api/appdetails?appids={}&filters=basic&l=english"
ACCOUNTS_EVERY = 4        # weeks between two readings of a game's page


def steam_accounts(apps, last, turn, fetch):
    """{app: the account its page on Steam asks for, "" for none} of the games tools/pcstores.py reads them of: a request
    a game. It hardly ever changes: `last` (the last run's answers) stands, a quarter of them asked again each week
    (`turn`), as it does for a game Steam does not answer for."""
    answers = {}
    for app in pcstores.asked(apps):
        if app in last and (zlib.crc32(app.encode()) + turn) % ACCOUNTS_EVERY:
            answers[app] = last[app]
            continue
        try:
            body = ((fetch(STEAM_PAGE.format(app)) or {}).get(app) or {}).get("data")
        except (urllib.error.URLError, OSError, ValueError, AttributeError) as e:
            print(f"steam-store: {app}'s page: {e}", file=sys.stderr)
            body = None
        if isinstance(body, dict):
            answers[app] = str(body.get("ext_user_account_notice") or "")[:200]
        elif app in last:
            answers[app] = last[app]
    print(f"steam-store: the account asked for by {sum(map(bool, answers.values()))} games of {len(answers)} read", file=sys.stderr)
    return answers


def keep_answers(answers, last, apps):
    """`answers` completed, in place, with the last run's for the games not asked again this run (read_steam asks a
    slice a week): without them the file held only the slice, fell under the guard's 70 % and was never published
    again (the last run's kept from 2026-11-09 on)."""
    wanted = {str(app) for app in apps.values()}
    for app, figures in (last if isinstance(last, dict) else {}).items():
        if app in wanted and app not in answers and isinstance(figures, dict):
            answers[app] = figures


def collect_steamspy(what, out_dir, previous_dir, fresh, today, report):
    rows = common.bindings(common.source(f"{common.SOURCES}/wikidata/switch-steam.json", *fresh).get("rows") or [])
    apps = features.steam_ids(rows, build.base_id)
    before = build.previous_games(previous_dir) if previous_dir else {}
    answers = {}

    def fetch(url):
        body = common.fetch(url, tries=2, patient=False, timeout=30)
        if isinstance(body, dict):
            app = url.rsplit("=", 1)[-1]
            answers[app] = {k: body[k] for k in ("positive", "negative", "owners", "ccu") if k in body}
        return body
    features.read_steam(apps, {t: g["steam"] for t, g in before.items() if "steam" in g}, fetch, turn=today.toordinal() // 7)
    last = (common.source(f"{common.SOURCES}/steamspy/apps.json", previous_dir) or {}).get("games") if previous_dir else {}
    keep_answers(answers, last, apps)
    common.publish_source(out_dir, f"{common.SOURCES}/steamspy/apps.json", payload(
        "steamspy", today, "SteamSpy (steamspy.com)", "SteamSpy's terms of use", games=answers),
        previous_dir, report)


STEAM_ACHIEVEMENTS = ("https://api.steampowered.com/ISteamUserStats/GetGlobalAchievementPercentagesForApp/v0002/"
                      "?gameid={}")
ACHIEVEMENTS_EVERY = 4    # weeks between two readings of a game
RARE_PERCENT = 5.0       # an achievement fewer players than this share have is rare


def achievement_figures(body):
    """[achievements, mean percent of the players who have one (one decimal), rare ones (under RARE_PERCENT)] of
    GetGlobalAchievementPercentagesForApp's answer; None for a game with none."""
    listed = ((body or {}).get("achievementpercentages") or {}).get("achievements") if isinstance(body, dict) else None
    percents = []
    for a in listed or []:
        try:
            percents.append(float(a["percent"]))
        except (KeyError, TypeError, ValueError):
            continue
    if not percents:
        return None
    return [len(percents), round(sum(percents) / len(percents), 1), sum(1 for p in percents if p < RARE_PERCENT)]


def collect_steam_achievements(what, out_dir, previous_dir, fresh, today, report):
    """The achievements' global rates of Steam's best known games (trends.TOP, by the last popular.json's score):
    one request a game; one refused or without achievements is left out."""
    popular = common.previous_file(previous_dir, f"platforms/{steam.STEAM}/popular.json") if previous_dir else {}
    # A game's rates move slowly: the last run's are kept, and a quarter of the games (a different quarter each week) asked
    # again; one never read is asked now.
    last = (common.source(f"{common.SOURCES}/steam-achievements/apps.json", previous_dir) or {}).get("games") or {} if previous_dir else {}
    answers = {}
    for app in trends.top(popular):
        if isinstance(last.get(app), list) and (zlib.crc32(app.encode()) + today.toordinal() // 7) % ACHIEVEMENTS_EVERY:
            answers[app] = last[app]
            continue
        try:
            figures = achievement_figures(common.fetch(STEAM_ACHIEVEMENTS.format(app), tries=2, patient=False, timeout=30))
        except (urllib.error.URLError, OSError, ValueError) as e:
            print(f"steam-achievements: {app}: {e}", file=sys.stderr)
            continue
        if figures:
            answers[app] = figures
        elif isinstance(last.get(app), list):
            answers[app] = last[app]       # not read this time: the last run's
    print(f"steam-achievements: {len(answers)} games with achievements", file=sys.stderr)
    common.publish_source(out_dir, f"{common.SOURCES}/steam-achievements/apps.json", payload(
        "steam-achievements", today, "Steam's store (api.steampowered.com): ISteamUserStats/GetGlobalAchievementPercentagesForApp",
        "Steam Web API terms of use", games=answers), previous_dir, report)


GOG_FIELDS = ("id", "title", "slug", "releaseDate", "storeReleaseDate", "productType", "reviewsCount", "reviewsRating",
              "developers", "publishers", "genres", "tags", "operatingSystems")
GOG_IMAGES = "https://images.gog-statics.com/"


def gog_image(url):
    """An image of GOG's as its name (<hash>.png, or <hash> for a screenshot, whose size is asked in
    the address by a formatter), None when it is not one."""
    if not isinstance(url, str) or not url.startswith(GOG_IMAGES):
        return None
    return url[len(GOG_IMAGES):].replace("_{formatter}.jpg", "") or None


def gog_product(p):
    """What Atlas keeps of the catalog's product: GOG_FIELDS, its features (the slugs), its age ratings
    ([system, age]) and its pictures (cover, poster and the first SHOTS screenshots, by name)."""
    out = {f: p[f] for f in GOG_FIELDS if f in p}
    features = [f["slug"] for f in p.get("features") or [] if isinstance(f, dict) and f.get("slug")]
    if features:
        out["features"] = features
    ratings = [[r["name"], str(r["ageRating"])] for r in p.get("ratings") or []
               if isinstance(r, dict) and r.get("name") and r.get("ageRating")]
    if ratings:
        out["ratings"] = ratings
    pictures = {"cover": gog_image(p.get("coverHorizontal")), "poster": gog_image(p.get("coverVertical"))}
    pictures = {k: v for k, v in pictures.items() if v}
    shots = [n for n in (gog_image(u) for u in (p.get("screenshots") or [])[:SHOTS]) if n]
    if shots:
        pictures["screenshots"] = shots
    if pictures:
        out["pictures"] = pictures
    return out


def collect_gog(what, out_dir, previous_dir, fresh, today, report):
    fetch = lambda url: common.fetch(url, tries=3, patient=False, timeout=60)   # noqa: E731
    found = gog.read_catalog(fetch)
    games = {str(p["id"]): gog_product(p) for p, _ in found}
    common.publish_source(out_dir, f"{common.SOURCES}/gog/catalog/US.json", payload(
        "gog", today, "GOG's catalog (catalog.gog.com), in its trending order", "GOG's terms of use",
        country="US", games=games), previous_dir, report)
    # What each pack is made of (tools/relations.py): a game with its DLCs, or several games.
    kept = (common.source(f"{common.SOURCES}/gog/contents.json", previous_dir) or {}).get("games") or {} if previous_dir else {}
    contents = gog.read_contents(games, kept, lambda url: common.fetch(url, tries=2, patient=False, timeout=30), today.isocalendar()[1])
    common.publish_source(out_dir, f"{common.SOURCES}/gog/contents.json", payload(
        "gog", today, "GOG's product pages (api.gog.com): what each pack is made of", "GOG's terms of use", games=contents),
        previous_dir, report)


MS_IMAGES = "//store-images.s-microsoft.com/image/"
# The capabilities worth keeping, by the store's names (the others are about the store's own services).
MS_ATTRIBUTES = ("SinglePlayer", "XblLocalCoop", "XblOnlineCoop", "XblLocalMultiPlayer", "XblOnlineMultiPlayer",
                 "XblCrossPlatformMultiPlayer", "XblCrossPlatformCoop", "SharedSplitScreen", "XblAchievements",
                 "XblCloudSaves", "XPA", "Capability4k", "CapabilityHDR", "60fps", "CapabilityVRR", "PcGamePad",
                 "ConsoleKeyboardMouse", "ConsoleGen9Optimized", "CapabilityXboxEnhanced", "SpatialSound", "DolbyAtmos")
MS_ART = ("BoxArt", "Poster", "SuperHeroArt")     # one each, then the screenshots


def ms_images(images):
    """[[purpose, name]] of a product's pictures: its box art, poster and hero art, and its first SHOTS
    screenshots; the name is the address without the store's host."""
    out, seen = [], set()
    for i in images or []:
        purpose, uri = (i or {}).get("ImagePurpose"), (i or {}).get("Uri")
        if not isinstance(uri, str) or not uri.startswith(MS_IMAGES):
            continue
        name = uri[len(MS_IMAGES):]
        if purpose in MS_ART and purpose not in seen:
            seen.add(purpose)
            out.append([purpose, name])
        elif purpose == "Screenshot" and sum(1 for o in out if o[0] == "Screenshot") < SHOTS:
            out.append([purpose, name])
    return out


def ms_product(p):
    """What Atlas keeps of the store's product (xbox.entry's fields), and what its sheet shows: age ratings,
    capabilities (with the most players of the co-op and multiplayer ones), the platforms it is for and its pictures."""
    local = (p.get("LocalizedProperties") or [{}])[0]
    market = (p.get("MarketProperties") or [{}])[0]
    props = p.get("Properties") or {}
    out = {"ProductId": p.get("ProductId"), "ProductKind": p.get("ProductKind"),
           "LocalizedProperties": [{k: local[k] for k in ("ProductTitle", "DeveloperName", "PublisherName")
                                    if k in local}],
           "MarketProperties": [{k: market[k] for k in ("OriginalReleaseDate", "UsageData") if k in market}],
           "Properties": {"Categories": props.get("Categories") or [],
                          **{k: props[k] for k in ("XboxConsoleGenOptimized", "XboxConsoleGenCompatible", "PackageFamilyName") if props.get(k)}}}
    ratings = [{"RatingSystem": r["RatingSystem"], "RatingId": r["RatingId"]} for r in market.get("ContentRatings") or []
               if isinstance(r, dict) and r.get("RatingSystem") and r.get("RatingId")]
    if ratings:
        out["MarketProperties"][0]["ContentRatings"] = ratings
    attributes = [{k: a[k] for k in ("Name", "Maximum") if a.get(k) is not None} for a in props.get("Attributes") or []
                  if isinstance(a, dict) and a.get("Name") in MS_ATTRIBUTES]
    if attributes:
        out["Properties"]["Attributes"] = attributes
    platforms = sorted({d["PlatformName"] for s in p.get("DisplaySkuAvailabilities") or []
                        for k in ((s.get("Sku") or {}).get("Properties") or {}).get("Packages") or []
                        for d in k.get("PlatformDependencies") or [] if isinstance(d, dict) and d.get("PlatformName")})
    if platforms:
        out["Properties"]["Platforms"] = platforms
    includes = xbox.included(p)
    if includes:
        out["Properties"]["Bundled"] = includes
    images = ms_images(local.get("Images"))
    if images:
        out["LocalizedProperties"][0]["Images"] = images
    return out


def collect_msstore(what, out_dir, previous_dir, fresh, today, report):
    fetch = lambda url: common.fetch(url, tries=3, patient=False, timeout=120)   # noqa: E731
    store = "Microsoft Store's catalog (displaycatalog.mp.microsoft.com)"
    terms = "Microsoft's terms of use"
    base = f"{common.SOURCES}/msstore"
    rows = common.bindings(common.source(f"{common.SOURCES}/wikidata/xbox.json", *fresh).get("rows") or [])
    known = build.games(rows, ident=xbox.big_id)
    gamepass = xbox.read_gamepass(fetch)
    eaplay = xbox.read_gamepass(fetch, xbox.EAPLAY_LISTS, "EA Play")
    found = xbox.read_products({*known, *gamepass, *eaplay}, "US", fetch)
    common.publish_source(out_dir, f"{base}/gamepass.json", payload(
        "msstore", today, "Game Pass's lists (catalog.gamepass.com: console, PC)", terms, games=gamepass),
        previous_dir, report)
    common.publish_source(out_dir, f"{base}/eaplay.json", payload(
        "msstore", today, "EA Play's lists (catalog.gamepass.com: console, PC)", terms, games=eaplay),
        previous_dir, report)
    common.publish_source(out_dir, f"{base}/products.json", payload(
        "msstore", today, store, terms, country="US",
        games={pid: ms_product(p) for pid, p in found.items()}), previous_dir, report)
    # What the bundles are made of, for the products not among those (tools/relations.py).
    contents = xbox.read_contents(found, lambda ids: xbox.read_products(ids, "US", fetch))
    common.publish_source(out_dir, f"{base}/contents.json", payload(
        "msstore", today, store + ": what its bundles are made of", terms, country="US", games=contents), previous_dir, report)


def collect_igdb(what, out_dir, previous_dir, fresh, today, report, client=None):
    client_id, secret = os.environ.get("IGDB_CLIENT_ID"), os.environ.get("IGDB_CLIENT_SECRET")
    if client is None and (not client_id or not secret):
        print("igdb: no keys, nothing asked", file=sys.stderr)
        return
    if what == "visits":
        return collect_visits(out_dir, previous_dir, fresh, today, report, client or igdb.Client(client_id, secret, common.AGENT))
    rows = common.bindings(common.source(f"{common.SOURCES}/wikidata/switch-igdb.json", *fresh).get("rows") or [])
    by_slug = igdb.slugs(rows, build.base_id)
    client = client or igdb.Client(client_id, secret, common.AGENT)
    records = igdb.read_records(client, sorted(by_slug))
    ids, _, _ = igdb.read_games(records, by_slug)
    found = []
    games = sorted(ids)
    step = igdb.BATCH // len(igdb.POPULARITY)
    for i in range(0, len(games), step):
        found += client.query("popularity_primitives", igdb.popularity_query(games[i:i + step]))
    terms = "IGDB's API terms (data from IGDB.com)"
    common.publish_source(out_dir, f"{common.SOURCES}/igdb/games.json", payload(
        "igdb", today, "IGDB (api.igdb.com: games)", terms, items=records), previous_dir, report)
    common.publish_source(out_dir, f"{common.SOURCES}/igdb/popularity.json", payload(
        "igdb", today, "IGDB (api.igdb.com: popularity_primitives)", terms, items=found), previous_dir, report)
    # Every other platform's games Wikidata links to IGDB: the new ones, and a
    # quarter of the known ones again (each every four weeks), the rest kept.
    rows = common.bindings(common.source(f"{common.SOURCES}/wikidata/others-igdb.json", *fresh).get("rows") or [])
    wanted = igdb.slugs(rows, retro.qid)
    kept = {r["slug"]: r for r in common.source(f"{common.SOURCES}/igdb/others.json", previous_dir).get("items") or []
            if isinstance(r, dict) and r.get("slug") in wanted}
    week = today.isocalendar()[1]
    asked = [n for n in sorted(wanted) if n not in kept or zlib.crc32(n.encode()) % igdb.REFRESH == week % igdb.REFRESH]
    got = {r["slug"]: r for r in igdb.read_records(client, asked, igdb.others_games_query)
           if isinstance(r, dict) and r.get("slug")}
    others = [got.get(n) or kept[n] for n in sorted(wanted) if n in got or n in kept]
    print(f"igdb: the other platforms' {len(wanted)} games, {len(asked)} asked, {len(others)} found", file=sys.stderr)
    common.publish_source(out_dir, f"{common.SOURCES}/igdb/others.json", payload(
        "igdb", today, "IGDB (api.igdb.com: games)", terms, items=others), previous_dir, report)
    # Each game's pages on the stores (Steam, GOG, Epic, Microsoft), which tie its ids together (tools/identity.py).
    external = igdb.read_external(client, identity.platform_of, identity.store_id)
    print(f"igdb: {len(external)} store pages of games", file=sys.stderr)
    common.publish_source(out_dir, f"{common.SOURCES}/igdb/external.json", payload(
        "igdb", today, "IGDB (api.igdb.com: external_games)", terms, items=external), previous_dir, report)
    # Each game's day on each PlayStation, Xbox and Switch 2, which Wikidata seldom says; last, so that a refusal costs nothing else.
    machines = {game for name in ("playstation", consoles.NAME) for game in retro.games_of(
        common.bindings(common.source(f"{common.SOURCES}/wikidata/{name}.json", *fresh).get("rows") or []))}
    # The Switch's too (`by_slug`), for dates.json's announced months, quarters and years (tools/dates.py).
    names = sorted({n for n, qids in wanted.items() if any(q in machines for q in qids)} | set(by_slug))
    records = igdb.read_records(client, names, igdb.releases_query)
    found_dates = igdb.read_releases(records)
    dated = [r for r in found_dates if r["days"]]
    if records and len(dated) < len(records) / 2:      # what IGDB answers is not what is read: said, with an example
        print(f"::warning::igdb: {len(dated)} of {len(records)} games dated, such as {json.dumps(records[0])[:600]}", file=sys.stderr)
    print(f"igdb: {len(dated)} of the {len(names)} games of the Switch and recent consoles have a day on a platform", file=sys.stderr)
    common.publish_source(out_dir, f"{common.SOURCES}/igdb/releases.json", payload(
        "igdb", today, "IGDB (api.igdb.com: games' release_dates)", terms, items=found_dates), previous_dir, report)


def collect_visits(out_dir, previous_dir, fresh, today, report, client, fetch=common.fetch):
    """How much more each game is visited on IGDB than usual (tools/visits.py): the days read stay in HISTORY's folder."""
    items = {p: trends.items_of(common.previous_file(previous_dir, f"platforms/{p}/games.json").get("games") or {})
             for p in trends.platforms_in(previous_dir)}
    ids = visits.items_of(common.reader(*fresh, previous_dir), items)
    folder = os.environ.get("HISTORY") or "visits"
    days = visits.load(folder) or visits.archived(today, fetch)
    found = visits.read(client, ids) if ids else None
    if not found:
        print("visits: IGDB gave none", file=sys.stderr)
        return
    days[today.isoformat()] = found
    visits.save(folder, days, today)
    risen = visits.measure(days, ids, today)
    print(f"visits: {len(ids)} games asked, {len(days)} days known, {len(risen)} games measured", file=sys.stderr)
    if risen:
        common.publish_source(out_dir, f"{common.SOURCES}/igdb/visits.json", payload(
            "igdb", today, "worked out from IGDB (api.igdb.com: popularity_primitives, visits)", "data from IGDB.com",
            games=risen), previous_dir, report)


def monthly_wanted(fresh, previous_dir):
    """The English pages whose monthly views a platform's popular.json
    weighs: each platform's best known (build.read_views's choice), in turn."""
    import retro as retro_
    src = lambda name: common.source(f"{common.SOURCES}/{name}", *fresh, previous_dir)   # noqa: E731
    wanted = []
    for known in (build.views_known(src), steam.views_known(src), gog.views_known(src), xbox.views_known(src),
                  retro_.views_known(src), playstation.views_known(src), consoles.views_known(src),
                  pcstores.views_known(src)):
        for article in build.best_articles(known):
            if article not in wanted:
                wanted.append(article)
    return wanted


def monthly_pages(wanted, months, last, fetch):
    """{article: [views a month]} of the `wanted` pages over `months` ("2026-08"…). The last three whole months do
    not change within a month, so while the last run's file is of the same months its pages are kept and only
    the ones it lacks are asked, with `fetch(articles)`: a run a week asks them all once a month, not four times."""
    kept = {}
    if isinstance(last, dict) and last.get("months") == months and isinstance(last.get("pages"), dict):
        for article in wanted:
            views = last["pages"].get(article)
            if isinstance(views, list) and len(views) == len(months) and all(isinstance(v, int) for v in views):
                kept[article] = views
    missing = [a for a in wanted if a not in kept]
    asked = fetch(missing) if missing else {}
    print(f"wikipedia: monthly views of {len(wanted)} pages, {len(missing)} asked, {len(kept)} kept from the last run",
          file=sys.stderr)
    return {**kept, **asked}


def collect_wikipedia(what, out_dir, previous_dir, fresh, today, report):
    licence = "CC0-1.0 (Wikimedia pageviews)"
    if what == "weekly":
        starts, end = build.months(today)
        read = monthly_pages(monthly_wanted(fresh, previous_dir), [s.strftime("%Y-%m") for s in starts],
                             common.source(f"{common.SOURCES}/wikipedia/monthly.json", previous_dir) if previous_dir else {},
                             lambda articles: build.fetch_views(articles, starts, end))
        common.publish_source(out_dir, f"{common.SOURCES}/wikipedia/monthly.json", payload(
            "wikipedia", today, "Wikimedia pageviews (en.wikipedia, monthly)", licence,
            months=[s.strftime("%Y-%m") for s in starts], pages=read), previous_dir, report)
        # The first lines of the best known games' pages (tools/extracts.py), the known ones kept.
        src = common.reader(*fresh, previous_dir)
        wiki = extracts.titles(src)
        # The games of the Switch and of the Switch 2 first: their summaries are published.
        switch = set(build.qids(common.bindings(src("wikidata/switch.json").get("rows") or [])).values())
        switch |= set(consoles.machines_of(src).get(consoles.SWITCH2) or ())
        kept = (common.source(f"{common.SOURCES}/wikipedia/extracts.json", previous_dir) or {}).get("items") or {}
        found = extracts.collect(wiki, kept, lambda url: common.fetch(url, tries=3, timeout=30),
                                 first=switch)
        print(f"wikipedia: extracts of {len(found)} games ({len(wiki)} have a page)", file=sys.stderr)
        common.publish_source(out_dir, f"{common.SOURCES}/wikipedia/extracts.json", payload(
            "wikipedia", today, "Wikipedia (summary service, en and fr: introductions)", "CC-BY-SA-4.0 (Wikipedia)",
            items=found), previous_dir, report)
        return
    if what == "all":
        # Every game's pages, on every platform, from the daily dumps (tools/pageviews.py).
        src = common.reader(*fresh, previous_dir)
        wanted = pageviews.pages_of(src("wikidata/facts-wiki.json").get("rows") or [])
        if not wanted:
            print("wikipedia: the games' pages are not known yet (the weekly build asks for them)", file=sys.stderr)
            return
        found = pageviews.collect(wanted, common.source(f"{common.SOURCES}/wikipedia/all.json", previous_dir), today)
        if found["read"]:
            common.publish_source(out_dir, f"{common.SOURCES}/wikipedia/all.json", payload(
                "wikipedia", today, "Wikimedia pageviews (daily dumps, " + ", ".join(f"{l}.wikipedia" for l in pageviews.LANGS) + ")",
                licence, **found), previous_dir, report)
        return
    by_game = {}
    for platform, _, base_id in trends.PLATFORMS:
        rows = common.bindings(common.source(f"{common.SOURCES}/wikidata/{platform}-pages.json", *fresh).get("rows") or [])
        for game, langs in trends.pages(rows, base_id).items():
            by_game[f"{platform}:{game}"] = langs   # a page read once for both platforms' games
    start, end = trends.window(today)
    # The pages read little are asked once in a few days (trends.CADENCE), the last run's series kept in between.
    last = common.source(f"{common.SOURCES}/wikipedia/daily.json", previous_dir) if previous_dir else {}
    kept = trends.reuse(by_game, last, today)
    read = trends.fetch_daily(by_game, start, end, lambda url: common.fetch(url, tries=2, patient=False, timeout=30), skip=kept)
    print(f"wikipedia: {len(read)} pages asked, {len(kept)} kept from the last run", file=sys.stderr)
    # A page that was asked and not read (Wikimedia turned it away) keeps the last run's series, rather than none.
    read = {**trends.reuse(by_game, last, today, everything=True), **read, **kept}
    common.publish_source(out_dir, f"{common.SOURCES}/wikipedia/daily.json", payload(
        "wikipedia", today, "Wikimedia pageviews (" + ", ".join(f"{l}.wikipedia" for l in trends.LANGS) + ", daily)",
        licence, start=start.isoformat(), end=end.isoformat(), pages=read), previous_dir, report)


def collect_nlib_ctr(what, out_dir, previous_dir, fresh, today, report):
    n3ds.collect(out_dir, previous_dir, fresh, today, report)


def collect_pages(what, out_dir, previous_dir, fresh, today, report):
    """The games the site has given a page (its g/given.json): the platforms that keep only their best known games keep
    these too (tools/steam.py), so that a page never loses its game. An answer that is not the list fails the source,
    and the last run's is read."""
    common.publish_source(out_dir, f"{common.SOURCES}/pages/given.json", payload(
        "pages", today, "Atlas's website (g/given.json)", "MIT (Atlas's own list of the pages it has given)",
        items=given.items(common.fetch(f"{given.SITE}g/given.json"))), previous_dir, report)


def collect_websites(what, out_dir, previous_dir, fresh, today, report):
    websites.collect(out_dir, previous_dir, fresh, today, report)


COLLECTORS = {"pages": collect_pages, "websites": collect_websites, "nlib-ctr": collect_nlib_ctr, "wikidata": collect_wikidata, "titledb": collect_titledb,
              "steam-store": collect_steam_store, "steamspy": collect_steamspy, "gog": collect_gog,
              "steam-achievements": collect_steam_achievements,
              "msstore": collect_msstore, "igdb": collect_igdb, "wikipedia": collect_wikipedia}


def main():
    source, what, out_dir, previous_dir = sys.argv[1:5]
    fresh = sys.argv[5:]
    if source not in COLLECTORS:
        sys.exit(f"collect: no source {source!r}")
    report = []
    common.timed(out_dir, f"collect {source} {what}",
                 lambda: COLLECTORS[source](what, out_dir, previous_dir, fresh, datetime.date.today(), report))
    print(common.summary(report), file=sys.stderr)


if __name__ == "__main__":
    main()
