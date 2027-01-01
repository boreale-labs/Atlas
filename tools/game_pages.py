"""An address on the web for each game, made from the explorer's sheets (tools/site_data.py):

- g/<item>/index.html: the game's page (its Wikidata item is its address, "Q279446", and does not change): a small page
  that a search engine reads and a chat previews, whole without a script, in English; site/assets/game.js puts it in
  the visitor's language with g/i18n/<lang>.json;
- g/<item>.json: the same game as data (GAME_SCHEMA; g/schema.json describes it, docs/data-files.md explains it);
- calendar/all.ics and calendar/<platform>.ics: the releases to come, to subscribe to in a calendar;
- g/given.json: {schema, games: [items]}, every address given so far (tools/given.py reads the live site's before a build);
- g/moved.json: {schema, games: {item: item}}, the addresses given to a game that now has another item (Wikidata's, or
  the store's link to it, changed): g/<old>/index.html sends to the new one;
- x/q/<shard>.json: {item: "<platform>/<id>"} of the games on one platform, so that #game/<item> opens any game;
- x/ids/<store>.json: {schema, games: {a store's id: item}}, for a store's link pasted in the search or given to open/,
  and for the lists a visitor brings (explore/readlist.js);
- sitemap-games.xml: the pages' addresses.

g/homebrew.json, the homebrew made for a game, is tools/homebrew.py's: a page names its own.

How long a game takes (tools/playtime.py) is on its page, credited to IGDB.com, and never in g/<item>.json.

The PAGES best known games of the sky (tools/sky.py) that have an item get a page, with the week's most read and the
ones to come; a game that had a page keeps it, whatever becomes of its rank. The other games have their sheet in the explorer, where 404.html sends the address of one with no page.

What a source does not say is not in the data, and is said to be unknown on the page, or left out.

Python's standard library only. Usage: see tools/build_site.py.
"""
import datetime
import html
import json
import os
import re
from collections import Counter
from urllib.parse import quote

import homebrew
import platforms
import playtime
import tech

GAME_SCHEMA = 1
GIVEN_SCHEMA = 1
IDS_SCHEMA = 1
PAGES = 15_300
CARD = (420, 200)       # the embedded card's size, as the page's code gives it
ITEM = re.compile(r"^Q\d+$")
QUIET = 60              # days a release stays in a calendar once it is out
EVENTS, OUT = 300, 60  # releases to come a calendar holds, and just out ones: the best known
CROWD = 24              # more games than this "out" on one day to come: a store's way to write "this quarter"
KEYED = ("gog", "steam", "xbox", "switch")          # the platforms whose sheets are named by the store's id
RESOLVED = ("gog", "epic", "ps", "ps_product")      # the stores whose ids are not the explorer's own
# The day each platform came out: a date before it is the game's, not the platform's (explore/platforms.js, LAUNCH).
LAUNCH = {"steam": 20030912, "gog": 20080714, "xbox": 20131122, "ps4": 20131115, "ps5": 20201112, "ps3": 20061111, "ps2": 20000304,
          "ps1": 19941203, "psp": 20041212, "psv": 20111217, "3ds": 20110226, "nds": 20041121, "wiiu": 20121118, "wii": 20061119,
          "gamecube": 20010914, "n64": 19960623, "snes": 19901121, "nes": 19830715, "xbox-og": 20011115, "xbox360": 20051122,
          "genesis": 19881029, "dreamcast": 19981127, "saturn": 19941122, "gb": 19890421, "gbc": 19981121, "gba": 20010621,
          "switch": 20170303, "switch2": 20250605, "xboxone": 20131122, "xboxseries": 20201110}
SHORT = {"switch": "Switch", "switch2": "Switch 2", "xboxone": "Xbox One", "xboxseries": "Xbox Series", "xbox": "Xbox", "ps4": "PS4", "ps5": "PS5",
         "ps3": "PS3", "ps2": "PS2", "ps1": "PS1", "psp": "PSP", "psv": "Vita", "3ds": "3DS", "nds": "DS", "wiiu": "Wii U", "gamecube": "GameCube",
         "n64": "N64", "snes": "SNES", "nes": "NES", "xbox-og": "Xbox", "xbox360": "Xbox 360", "genesis": "Mega Drive", "saturn": "Saturn",
         "sms": "Master System", "turbografx16": "PC Engine", "c64": "C64", "zxspectrum": "Spectrum", "amstradcpc": "CPC",
         "gbc": "GBC", "gba": "GBA", "segacd": "Mega-CD", "fds": "Famicom Disk", "cdi": "CD-i", "dos": "DOS"}
OS = {"windows": "Windows", "mac": "macOS", "linux": "Linux"}
# The languages of the stores in English (tools/tech.py's codes); one that is not here is named by game.js alone.
TONGUES = {"ar": "Arabic", "bg": "Bulgarian", "cs": "Czech", "da": "Danish", "de": "German", "el": "Greek", "en": "English", "es": "Spanish",
           "es-419": "Latin American Spanish", "fi": "Finnish", "fr": "French", "hu": "Hungarian", "id": "Indonesian", "it": "Italian", "ja": "Japanese",
           "ko": "Korean", "nl": "Dutch", "no": "Norwegian", "pl": "Polish", "pt": "Portuguese", "pt-BR": "Brazilian Portuguese", "ro": "Romanian",
           "ru": "Russian", "sv": "Swedish", "th": "Thai", "tr": "Turkish", "uk": "Ukrainian", "vi": "Vietnamese", "zh": "Chinese",
           "zh-Hans": "Simplified Chinese", "zh-Hant": "Traditional Chinese"}
DECK = {1: "unsupported", 2: "playable", 3: "verified"}
# The texts of the editions (explore/editions.js) and of what the game goes with.
EDITIONS = ("x_editions", "x_ed_which", "x_ed_hint", "x_ed_whole", "x_ed_nothing", "x_ed_all_things", "x_ed_yes", "x_ed_no", "x_ed_of", "x_ed_same", "x_ed_bundles", "x_ed_bundle", "x_ed_inside", "x_ed_remake_of", "x_ed_remakes")
SW2_LIST = "https://github.com/SafeNut/NS2-Firmware-File-Documentation/wiki/blacklisted-titles"
# The stores whose ids a page shows, in order: the shape of an id (a platform without a store's id is keyed by the Wikidata
# item: that is no id of it) and its name.
_OWN = r"(?!Q\d+$)[\w.-]+"
ID_ROWS = (("switch", r"01[0-9A-F]{14}", "Nintendo Switch"), ("switch2", r"04[0-9A-F]{14}", "Nintendo Switch 2"), ("steam", _OWN, "Steam"), ("gog", _OWN, "GOG"),
           ("xbox", _OWN, "Xbox · Microsoft Store"), ("ps", _OWN, "PlayStation Store"), ("epic", _OWN, "Epic Games"), ("3ds", _OWN, "Nintendo 3DS"),
           ("wikidata", r"Q\d+", "Wikidata"))
ADDS = 6                # things an edition adds the page names without its script
# The texts game.js reads, beside the genres' (x_g_…): keys of the site's catalogs.
TEXTS = ("x_search", "find_hint", "x_critics", "x_players_rating", "x_score", "x_review_count", "x_where", "x_no_day", "x_coming", "x_first_out", "x_store",
         "x_open_store", "x_same_series", "x_similar", "x_share", "x_link_copied", "x_links", "x_official_site", "x_ics", "use_copy", "use_copied",
         "gp_sheet", "gp_use", "gp_use_text", "gp_link", "gp_card", "gp_data", "preview_badge", "chrome_takedown", "footer_trademarks", "chrome_legal", "gp_sky",
         "x_hb_title", "x_hb_what", *(f"x_hb_{k}" for k in homebrew.KINDS), "x_count", "x_ed_bundle", "x_series", "x_more", "x_sort", "x_undo", "x_lib_finished", "x_lib_owned", "x_lib_playing", "x_lib_wanted", 
         "x_reviews", "x_where_mine", "x_tech", "x_runs_on_pc", "x_players", "x_players_local", "x_players_online", "x_m_local", "x_m_online", "x_languages", "x_voices",
         "x_features", *(f"x_f_{k}" for k in tech.FEATURES), *(f"x_deck_{k}" for k in (2, 3)), *EDITIONS,
         "x_sw2_title", "x_sw2_update", "x_sw2_system", "x_sw2_refused", "x_sw2_as_of", "x_sw2_list",
         "x_tid", "x_tid_other", "x_tid_copy", "x_tid_copied", "x_id", "x_ids_more")
MONTHS = ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")


# ---- What is said of a game.

def names() -> dict:
    return {row[0]: row[1] for row in platforms.STORES + platforms.CONSOLES + platforms.RETRO}


def real(day) -> int:
    """A day as the stores write it (20110419), 0 when it is none (a store's 9998-12-31, a month without a day)."""
    try:
        datetime.date(day // 10000, day // 100 % 100, day % 100)
    except (TypeError, ValueError):
        return 0
    return day if 19500101 <= day < 21000101 else 0


def day_on(entry: dict) -> int:
    """The game's day on a platform, 0 when it is another's (explore/platforms.js, dayOn)."""
    day = real(entry.get("release")) or real(entry.get("upcoming"))
    return day if day >= LAUNCH.get(entry["p"], 0) else 0


def iso(day: int) -> str:
    return f"{day // 10000}-{day // 100 % 100:02d}-{day % 100:02d}"


def rounded(value: float) -> int:
    return int(value + 0.5)         # as a browser does, a half up


def model(platform: str, gid: str, sheet: dict) -> dict:
    """The sheet of one platform's game in the shape of a unified one (site_data.unify)."""
    def named(rows):
        return [[platform, *row] for row in rows or ()]
    out = {k: sheet[k] for k in ("name", "traits", "wd", "first_release", "links", "also", "shelf", "homebrew", "series", "playtime") if sheet.get(k)}
    out["platforms"] = [{"p": platform, "id": gid, **{k: v for k, v in sheet.items() if k not in ("traits", "wd", "similar", "family", "studio", "also", "shelf", "homebrew", "series", "playtime")}}]
    out["similar"] = named(sheet.get("similar"))
    if sheet.get("family"):
        out["family"] = [sheet["family"][0], named(sheet["family"][1])]
    return out


def critics(entries: list):
    """(average, reviews, source) of the critics with the most reviews, or None (sheetparts.js, figures)."""
    found = [e["critics"] for e in entries if e.get("critics")]
    return max(found, key=lambda c: c[1]) if found else None


def players(entries: list, name: dict):
    """(value, reviews, source) of the players: the stores' reviews together, Steam's with IGDB's ratings when no store
    of the game's is read, else IGDB's alone; None when there is none (sheetparts.js, figures)."""
    own = [(e["p"], *r) for e in entries for r in (e.get("reviews"), e.get("rating")) if r and r[0]]
    voted = max((e["igdb_rating"] for e in entries if e.get("igdb_rating") and e["igdb_rating"][1] >= 20), key=lambda r: r[1], default=None)
    if own:
        many = sum(n for _, n, _ in own)
        return rounded(sum(n * p for _, n, p in own) / many), many, ", ".join(dict.fromkeys(SHORT.get(p) or name[p] for p, _, _ in own))
    spied = next((e["steam"] for e in entries if e.get("steam") and e["steam"].get("positive", 0) + e["steam"].get("negative", 0) > 0), None)
    if spied:
        many = spied["positive"] + spied["negative"]
        value = 100 * spied["positive"] / many
        if voted:
            x, y = 2 * (many / (many + 100)), voted[1] / (voted[1] + 30)
            return rounded((value * x + voted[0] * y) / (x + y)), many + voted[1], "Steam (PC), IGDB"
        return rounded(value), many, "Steam (PC)"
    return (voted[0], voted[1], "IGDB") if voted else None


def facts(entry: dict) -> dict:
    """What a platform's own store says of the game there, for g/<item>.json: a fact no source gives is not in it, and a
    false or an empty one is what the store does not list."""
    told, found = entry.get("tech") or {}, next((r for r in (entry.get("reviews"), entry.get("rating")) if r and r[0]), None)
    out = {"players": found and {"score": rounded(found[1]), "reviews": found[0]},
           "languages": told.get("langs"), "voices": told.get("voices"), "systems": told.get("os"), "steam_deck": DECK.get(told.get("deck")),
           "multiplayer": {k: bool(v) for k, v in zip(("local", "online"), told.get("play") or ()) if v is not None},
           "most_players": told.get("players"), "features": told.get("feat")}
    out = {k: v for k, v in out.items() if v}
    if entry.get("on_switch2"):
        out["on_switch2"] = entry["on_switch2"]
    if entry["p"] == "xbox":        # the only store whose subscriptions Atlas has the lists of
        out["subscriptions"] = [name for key, name in (("gamepass", "Game Pass"), ("eaplay", "EA Play")) if entry.get(key)]
    return out


def store_page(entry: dict, links: dict) -> str:
    """The game's page at a platform's store, "" when Atlas has none (explore/core.js, storePage)."""
    p, gid = entry["p"], entry["id"]
    if p in ("ps4", "ps5"):
        ids = [i for i in (links.get("ps") or ()) if i.isdigit()]
        return f"https://store.playstation.com/concept/{ids[0]}" if ids else ""
    if p in ("xboxone", "xboxseries"):
        ids = entry.get("xbox") or ()
        return f"https://www.xbox.com/games/store/-/{ids[0]}" if ids and re.match(r"^\w+$", ids[0]) else ""
    make = {"steam": ("https://store.steampowered.com/app/{}/", gid), "gog": ("https://www.gog.com/game/{}", entry.get("slug") or ""),
            "xbox": ("https://www.xbox.com/games/store/-/{}", gid)}.get(p)
    return make[0].format(make[1]) if make and re.match(r"^[\w-]+$", make[1]) else ""


def pictures(entries: list) -> tuple:
    """(cover, the picture of a link's preview), each the address at its source or ""."""
    steam = next((e["id"] for e in entries if e["p"] == "steam" and e["id"].isdigit()), "")
    cover = next((e["igdb_cover"] for e in entries if re.match(r"^\w+$", e.get("igdb_cover") or "")), "")
    art = next((e["igdb_art"] for e in entries if re.match(r"^\w+$", e.get("igdb_art") or "")), "")
    igdb = "https://images.igdb.com/igdb/image/upload/{}/{}.jpg"
    shop = f"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/{steam}/"
    return (igdb.format("t_cover_big", cover) if cover else shop + "library_600x900.jpg" if steam else "",
            shop + "header.jpg" if steam else igdb.format("t_1080p", art) if art else igdb.format("t_cover_big", cover) if cover else "")


def game(item: str, sheet: dict, generated: str, site: str, paged, name: dict, brewed=None) -> dict:
    """g/<item>.json."""
    entries, traits, links = sheet["platforms"], sheet.get("traits") or {}, sheet.get("links") or {}
    known = max(((e["popular"] or [0])[0] for e in entries if e.get("popular")), default=0)
    press, crowd = critics(entries), players(entries, name)
    days = [iso(d) for d in (day_on(e) for e in entries) if d]
    first = min(days + ([sheet["first_release"]] if sheet.get("first_release") else []), default="")
    ids = {"wikidata": [item]}
    for e in entries:
        if not ITEM.match(e["id"]):
            ids.setdefault(e["p"], []).append(e["id"])
    for store, found in links.items():
        ids.setdefault(store, []).extend(i for i in found if not ITEM.match(i) and i not in ids.get(store, ()))

    def near(rows):
        return [{"id": q, "name": row[2]} for q, row in rows if q != item]
    body = {
        "schema": GAME_SCHEMA, "generated": generated, "id": item, "name": sheet["name"], "url": f"{site}g/{item}/",
        "released": first, **{k: traits.get(k) for k in ("genres", "modes", "developers", "publishers")}, "series": (sheet.get("family") or [""])[0],
        "renown": known, "critics": press and {"score": press[0], "reviews": press[1], "source": press[2]},
        "players": crowd and {"score": crowd[0], "reviews": crowd[1], "source": crowd[2]},
        "platforms": [{k: v for k, v in (("id", e["p"]), ("name", name[e["p"]]), ("release", iso(day_on(e)) if day_on(e) else ""),
                                         ("renown", (e.get("popular") or [0])[0]), ("store", store_page(e, links))) if v} | facts(e) for e in entries],
        "also_on": [{"platform": place, "name": label, **({"id": ref} if ITEM.match(ref) else {})} for place, _, ref, label in sheet.get("also") or ()],
        "ids": {k: v for k, v in ids.items() if v}, "cover": pictures(entries)[0],
        **{k: [{f: v for f, v in row.items() if f != "pic"} for row in rows] for k, rows in (sheet.get("shelf") or {}).items()},
        "homebrew": [{"id": gid, "name": app["name"], "kind": kind, "summary": app.get("summary", ""), "consoles": app["consoles"], "url": app["page"]}
                     for gid, kind in sheet.get("homebrew") or () if (app := (brewed or {}).get(gid))],
        "series_pages": [{"id": q, "name": label, "games": n, "url": f"{site}s/{q}/"} for q, label, n in sheet.get("series") or ()],
        "in_series": near(paged((sheet.get("family") or ["", []])[1])), "similar": near(paged(sheet.get("similar") or [])),
        "terms": "https://github.com/boreale-labs/Atlas/blob/main/docs/data-files.md"}
    return {k: v for k, v in body.items() if v}


def json_schema(site: str) -> dict:
    """g/schema.json: what a g/<item>.json holds. A field that is not there is not known."""
    day = {"type": "string", "pattern": r"^\d{4}(-\d{2}(-\d{2})?)?$"}
    words, text = {"type": "array", "items": {"type": "string"}}, {"type": "string"}
    score = {"type": "object", "required": ["score", "reviews", "source"],
             "properties": {"score": {"type": "integer", "minimum": 0, "maximum": 100}, "reviews": {"type": "integer"}, "source": text}}
    rated = {"type": "object", "required": ["score", "reviews"], "description": "This store's own reviews, in % of positive ones.",
             "properties": {"score": {"type": "integer", "minimum": 0, "maximum": 100}, "reviews": {"type": "integer"}}}
    sold = {"type": "array", "items": {"type": "object", "required": ["name"], "description": "`id` is its Wikidata item, or its id on `platform`.",
                                       "properties": {"name": text, "id": text, "platform": text, "year": {"type": "integer"}}}}
    near = {"type": "array", "items": {"type": "object", "required": ["id", "name"], "properties": {"id": text, "name": text}}}
    return {
        "$schema": "https://json-schema.org/draft/2020-12/schema", "$id": f"{site}g/schema.json", "title": "A game of Atlas (g/<Wikidata item>.json)",
        "type": "object", "required": ["schema", "generated", "id", "name", "url", "platforms", "ids", "terms"],
        "properties": {
            "schema": {"const": GAME_SCHEMA}, "generated": day, "id": {"type": "string", "pattern": r"^Q\d+$"}, "name": text, "url": text,
            "released": {**day, "description": "The first release anywhere, as far as it is known: a day, a month or a year."},
            "genres": {**words, "description": "Atlas's own keys, the same for every source (docs/data-files.md)."}, "modes": words,
            "developers": words, "publishers": words, "series": text,
            "renown": {"type": "integer", "minimum": 1, "maximum": 100, "description": "How well known the game is, on its best known platform."},
            "critics": score, "players": {**score, "description": "The stores' reviews together, in % of positive ones, or IGDB's ratings."},
            "platforms": {"type": "array", "items": {"type": "object", "required": ["id", "name"], "properties": {
                "id": text, "name": text, "release": day, "renown": {"type": "integer"}, "store": text,
                "players": rated,
                "languages": {**words, "description": "On screen (BCP 47)."}, "voices": words,
                "systems": {**words, "description": "windows, mac, linux, xbox."}, "steam_deck": {"enum": list(DECK.values())},
                "multiplayer": {"type": "object", "description": "Several on one screen, online: false is what the store does not list, a missing one is unknown.",
                                "properties": {"local": {"type": "boolean"}, "online": {"type": "boolean"}}},
                "most_players": {"type": "object", "properties": {"local": {"type": "integer"}, "online": {"type": "integer"}}},
                "features": words,
                "on_switch2": {"type": "object", "description": "A Switch 2 does not start this Switch game as it is (`rule` update: up to the game's version `above`; system: up to the system `above`; refused), as of the system `firmware`, read on `checked`.",
                               "required": ["rule"], "properties": {"rule": text, "above": {"type": ["integer", "string"]}, "firmware": text, "checked": day}},
                "subscriptions": {**words, "description": "Those the store's version is in; an empty list is none, a missing one unknown."}}}},
            "also_on": {"type": "array", "description": "The other platforms it is on, as another version, whose facts are not in this file.", "items": {
                "type": "object", "required": ["platform", "name"], "properties": {
                    "platform": {**text, "description": "A platform's id, or a shop's: epic, msstore, eaplay."}, "name": {**text, "description": "The version's own."},
                    "id": {**text, "description": "The version's own Wikidata item."}}}},
            "ids": {"type": "object", "additionalProperties": words, "description": "The game's ids, by store."},
            "editions": {"type": "array", "description": "The game's editions, each once whatever stores sell it.", "items": {
                "type": "object", "required": ["name", "label", "on"], "properties": {
                    "name": text, "label": {**text, "description": "The name without the game's."},
                    "main": {"type": "boolean", "description": "True: the game itself, sold as this one."},
                    "id": {**text, "description": "Its own Wikidata item."},
                    "on": {"type": "array", "items": {"type": "object", "required": ["platform", "id"], "properties": {
                        "platform": text, "id": text, "release": day, "players": rated, "store": text,
                        "adds": {**words, "description": "What the store says it has besides the game: empty, nothing; missing, not known."}}}}}}},
            "bundles": {"type": "array", "description": "The products of several games it is sold in.", "items": {
                "type": "object", "required": ["name", "platform", "id"],
                "properties": {"name": text, "platform": text, "id": text, "games": {"type": "integer"}}}},
            "contains": {**sold, "description": "The games in it, when it is a bundle."},
            "remake_of": {**sold, "description": "The game it was made anew from (Wikidata)."},
            "remakes": {**sold, "description": "The games made anew from it (Wikidata)."},
            "homebrew": {"type": "array", "description": "Made for this game by its players, each on Bivouac (g/homebrew.json has the author's words that say so).",
                         "items": {"type": "object", "required": ["id", "name", "kind", "url"], "properties": {
                             "id": text, "name": text, "summary": text, "consoles": words, "url": text,
                             "kind": {**text, "description": "engine: plays the game from the player's own files; remake; mods; tool. Others may come."}}}},
            "series_pages": {"type": "array", "description": "The series it is in, each with its games in order at s/<id>.json.", "items": {
                "type": "object", "required": ["id", "name", "games", "url"], "properties": {"id": text, "name": text, "games": {"type": "integer"}, "url": text}}},
            "cover": text, "in_series": near, "similar": near, "terms": text}}


# ---- The page.

def esc(text) -> str:
    return html.escape(str(text), quote=True)


def said_day(text: str) -> str:
    """"2011-04-18" in English, as the browsers write it: "Apr 18, 2011"; a month or a year as far as it is known."""
    y, m, d = (text.split("-") + ["", ""])[:3]
    return f"{MONTHS[int(m) - 1]} {int(d)}, {y}" if d else f"{MONTHS[int(m) - 1]} {y}" if m else y


def hours(minutes: int) -> str:
    """A time to finish in English, as explore/length.js says it: "40 min", "4.5 hr"."""
    if minutes < 57:
        return f"{max(5, round(minutes / 5) * 5)} min"
    n = minutes / 60
    return f"{rounded(n * 2) / 2:g} hr" if n < 9.75 else f"{rounded(n):,} hr"


def compact(n: int) -> str:
    """397864: "398K", as the browsers write it in English, three figures at most."""
    for size, unit in ((1_000_000_000, "B"), (1_000_000, "M"), (1_000, "K")):
        if n >= size * 0.9995:
            return f"{float(f'{n / size:.3g}'):g}{unit}"
    return str(n)


def said(key: str, catalog: dict, **values) -> str:
    text = catalog[key]
    for k, v in values.items():
        text = text.replace(f"{{{k}}}", str(v))
    return text


def when(day: str, generated: str, catalog: dict) -> str:
    """A day on the page: game.js writes it in the visitor's language."""
    if not day:
        return f'<span data-t="x_no_day">{esc(catalog["x_no_day"])}</span>'
    soon = day > generated[:len(day)]
    text = said("x_coming", catalog, date=said_day(day)) if soon else said_day(day)
    return f'<time datetime="{day}"{" data-soon" if soon else ""}>{esc(text)}</time>'


def noise(seed: str, n: int) -> float:
    """The same number between 0 and 1 for the same game and rank, wherever it is built."""
    h = 2166136261
    for c in f"{seed}/{n}":
        h = (h ^ ord(c)) * 16777619 & 0xFFFFFFFF
    return (h ^ h >> 15) % 1000 / 1000


def constellation(item: str, rows: list, label: str) -> str:
    """The game's releases as a constellation, a star a date: `rows`, [(day, platform)] in order. Its places are parts of
    the drawing (%), so it is as wide as the screen and its words keep their size. The faint stars behind it are game.css's."""
    stars = []
    for day, platform in rows:
        if not stars or stars[-1][0] != day:
            stars.append((day, []))
        stars[-1][1].append(SHORT.get(platform) or names().get(platform, platform))
    # Five stars have room for their names on a phone: the two closest dates are one until there are no more.
    while len(stars) > 5:
        i = min(range(1, len(stars)), key=lambda k: int(stars[k][0][:4]) * 12 + int(stars[k][0][5:7]) - int(stars[k - 1][0][:4]) * 12 - int(stars[k - 1][0][5:7]))
        stars[i - 1:i + 1] = [(stars[i - 1][0], stars[i - 1][1] + stars[i][1])]
    if not stars:
        return '<svg class="gp-sky one" aria-hidden="true"></svg>'
    time = [datetime.date.fromisoformat(d).toordinal() for d, _ in stars]
    span, last = max(1, time[-1] - time[0]), len(stars) - 1
    # Half where the dates fall, half evenly spread.
    x = [50.0] if not last else [14 + 72 * (0.35 * (t - time[0]) / span + 0.65 * i / last) for i, t in enumerate(time)]
    y = [46 + (13 if i % 2 else -9) + 8 * (noise(item, 200 + i) - 0.5) for i in range(len(stars))] if last else [58.0]
    lines = "".join(f'<line x1="{x[i]:.1f}%" y1="{y[i]:.1f}%" x2="{x[i + 1]:.1f}%" y2="{y[i + 1]:.1f}%"/>' for i in range(last))
    out = []
    for i, (day, on) in enumerate(stars):
        name = on[0] + (f" +{len(on) - 1}" if len(on) > 1 else "")
        # The name goes away from the line: under a low star, over a high one. The year is on the other side of the name.
        low = i % 2
        out.append(f'<circle class="h" cx="{x[i]:.1f}%" cy="{y[i]:.1f}%" r="13"/><circle cx="{x[i]:.1f}%" cy="{y[i]:.1f}%" r="{5 if i else 6.5}"/>'
                   f'<text x="{x[i]:.1f}%" y="{y[i]:.1f}%" dy="{30 if low else -36}">{esc(name)}</text>'
                   f'<text class="y" x="{x[i]:.1f}%" y="{y[i]:.1f}%" dy="{48 if low else -18}">{day[:4]}</text>')
    return f'<svg class="gp-sky{" one" if not last else ""}" role="img" aria-label="{esc(label)}">{lines}{"".join(out)}</svg>'


def proxied(origin: str, width: int, height: int, other: str = "") -> str:
    """A picture through wsrv.nl, as the explorer asks for it (explore/media.js): the visitor's browser never asks a store."""
    more = f"&default={quote(quote(other, safe=''), safe='')}" if other else ""
    return f"https://wsrv.nl/?url={quote(origin, safe='')}&w={width}&h={height}&fit=cover&output=webp&q=75{more}"


def page(body: dict, sheet: dict, catalog: dict, frame: dict, brewed=None) -> str:
    """g/<item>/index.html of its data. `frame`: what every page has, made once (build)."""
    item, name, generated = body["id"], body["name"], body["generated"]
    entries = sheet["platforms"]
    cover, preview = pictures(entries)
    rows = [(p.get("release", ""), p["id"], p) for p in body["platforms"]]
    on = {p for _, p, _ in rows}
    # The Microsoft Store's own entry says nothing its consoles' do not, but its page.
    if on & {"xboxone", "xboxseries"}:
        shop = next((p.get("store", "") for _, k, p in rows if k == "xbox"), "")
        said_there = next(({f: p[f] for f in ("players", "subscriptions") if p.get(f)} for _, k, p in rows if k == "xbox"), {})
        rows = [(d, k, {**p, **said_there, **({"store": p.get("store") or shop} if shop else {})} if k in ("xboxone", "xboxseries") else p) for d, k, p in rows if k != "xbox"]
    rows.sort(key=lambda r: (r[0] or "9999", -r[2].get("renown", 0)))
    genre = (body.get("genres") or [""])[0]
    maker = (body.get("developers") or body.get("publishers") or [""])[0]
    first = body.get("released", "")
    out = first and first <= generated[:len(first)]
    bits = [f"{name}: {'first out' if out else 'coming'} {said_day(first)}." if first else f"{name}, a game without a known date.",
            f"On {', '.join(p['name'] for _, _, p in rows[:4])}{' and more' if len(rows) > 4 else ''}.",
            f"Critics {body['critics']['score']}/100." if body.get("critics") else "",
            "Release dates, where to play it, and the games like it."]
    description = esc(" ".join(b for b in bits if b))
    title = esc(f"{name}: release dates, platforms and scores · Atlas")

    figures = []
    for key, label, unit in (("critics", "x_critics", "/ 100"), ("players", "x_players_rating", "%"), ("renown", "x_score", "/ 100")):
        found = body.get(key)
        if found:
            rated = isinstance(found, dict)
            many = esc(said("x_review_count", catalog, n=compact(found["reviews"]))) if rated else ""
            small = f'<small>{esc(found["source"])} <span data-t="x_review_count" data-n="{found["reviews"]}">{many}</span></small>' if rated else ""
            figures.append(f'<div><dt data-t="{label}">{esc(catalog[label])}</dt><dd><b>{found["score"] if rated else found}</b> {"/ 100" if rated and "IGDB" in found["source"] else unit}{small}</dd></div>')
    figs = f'<dl class="gp-figs">{"".join(figures)}</dl>\n' if figures else ""

    def place(day, platform, p):
        shop = (f'<a class="shop" href="{esc(p["store"])}" rel="noreferrer noopener" aria-label="{esc(catalog["x_store"])}: {esc(said("x_open_store", catalog, store=p["name"]))}" data-store="{esc(p["name"])}">'
                f'<span data-t="x_store">{esc(catalog["x_store"])}</span> ↗</a>') if p.get("store") else ""
        rated, deck = p.get("players"), next((k for k, word in DECK.items() if k > 1 and word == p.get("steam_deck")), 0)
        notes = [f'<span data-t="x_reviews" data-n="{rated["reviews"]}" data-p="{rated["score"]}">{esc(said("x_reviews", catalog, n=compact(rated["reviews"]), p=rated["score"]))}</span>' if rated else "",
                 *(f"<b>{esc(x)}</b>" for x in p.get("subscriptions") or ()), f'<span>Steam Deck · <span data-t="x_deck_{deck}">{esc(catalog[f"x_deck_{deck}"])}</span></span>' if deck else ""]
        noted = "".join(notes)
        return f'<li data-on="{platform}{" xbox" if platform in ("xboxone", "xboxseries") else ""}"><b>{esc(p["name"])}</b><span>{when(day, generated, catalog)}</span>{shop}{f"<p>{noted}</p>" if noted else ""}</li>'

    def version(place, kind, ref, label):
        """A platform it is on as another entry (sky.elsewhere()): a link to that one's sheet."""
        at = f"#game/{ref}" if kind == "u" else f'#{kind}/game/{quote(ref, safe="")}'
        return f'<li><b>{esc(names().get(place) or dict(platforms.SHOPS)[place])}</b><a data-at="{esc(at)}" href="../../explore/{esc(at)}">{esc(label)}</a></li>'

    def about_it():
        """The facts, its platforms' put together, in English: game.js names the languages in the visitor's."""
        def every(key):
            return list(dict.fromkeys(x for p in body["platforms"] for x in p.get(key) or ()))

        def together(key):
            most = max((p["most_players"].get(key, 0) for p in body["platforms"] if p.get("most_players")), default=0)
            if most:
                return f'<span data-t="x_players_{key}" data-n="{most}">{esc(said(f"x_players_{key}", catalog, n=most))}</span>'
            return worded(f"x_m_{key}") if any((p.get("multiplayer") or {}).get(key) for p in body["platforms"]) else ""

        def worded(key):
            return f'<span data-t="{key}">{esc(catalog[key])}</span>'

        def tongues(key):
            codes = every(key)
            return f'<span data-langs="{esc(" ".join(codes))}">{esc(", ".join(TONGUES.get(c, c) for c in codes))}</span>' if codes else ""
        lines = [("x_runs_on_pc", ", ".join(OS[o] for o in every("systems") if o in OS)), ("x_players", ", ".join(x for x in (together("local"), together("online")) if x)),
                 ("x_languages", tongues("languages")), ("x_voices", tongues("voices")),
                 ("x_features", ", ".join(worded(f"x_f_{f}") for f in tech.ordered(every("features"))))]
        told = "".join(f'<div><dt data-t="{key}">{esc(catalog[key])}</dt><dd>{text}</dd></div>' for key, text in lines if text)
        return f'<section class="gp-tech"><h2 data-t="x_tech">{esc(catalog["x_tech"])}</h2><dl>{told}</dl></section>\n' if told else ""

    def brew(h):
        """A line of explore/homebrew.js, in English."""
        icon = brewed[h["id"]].get("icon")
        tile = f'<img src="{esc(proxied(icon, 104, 104))}" alt="" width="104" height="104" loading="lazy" decoding="async">' if icon else esc(h["name"][0].upper())
        return (f'<li><a href="{esc(h["url"])}" rel="noreferrer noopener"><span class="hb-tile" aria-hidden="true">{tile}</span><span class="hb-body"><b>{esc(h["name"])}</b>'
                f'<span class="hb-kind">{esc(catalog["x_hb_" + h["kind"]])}</span><span class="hb-sum">{esc(h["summary"])}</span>'
                f'<small>{esc(" · ".join(homebrew.CONSOLES[c] for c in h["consoles"]))}</small></span><span class="hb-go" aria-hidden="true">↗</span></a></li>')
    pairs = " ".join(f'{h["id"]}:{h["kind"]}' for h in body.get("homebrew") or ())
    brews = (f'<section class="hb" data-hb="{esc(pairs)}"><h2 data-t="x_hb_title">{esc(catalog["x_hb_title"])}</h2><ul class="hb-list">{"".join(map(brew, body["homebrew"]))}</ul>'
             f'<p class="hb-what" data-t="x_hb_what">{esc(catalog["x_hb_what"])}</p></section>\n') if pairs else ""

    def linked(key, title_key, first=""):
        found = body.get(key) or []
        return (f'<section><h2 data-t="{title_key}">{esc(catalog[title_key])}</h2><ul class="gp-near">{first}'
                + "".join(f'<li><a href="../{g["id"]}/">{esc(g["name"])}</a></li>' for g in found) + "</ul></section>\n") if found or first else ""

    def finish(times):
        """How long it takes, in English: game.js draws it in its place (explore/length.js)."""
        said_ = [f'<li>{esc(catalog[key])}: <b>{hours(minutes)}</b></li>' for key, minutes in zip(("x_tf_story", "x_tf_extras", "x_tf_all"), times) if minutes]
        at = f'<a href="https://www.igdb.com/games/{quote(times[4])}" rel="noreferrer noopener">IGDB.com ↗</a>' if times[4] else '<a href="https://www.igdb.com/" rel="noreferrer noopener">IGDB.com ↗</a>'
        few = times[3] < playtime.SOLID
        by = esc(said(f"x_tf_by_{times[3]}" if few else "x_tf_by", catalog, n=f"{times[3]:,}")).replace("{site}", at) + (f' <span>{esc(catalog["x_tf_few"])}</span>' if few else "")
        return (f'<section class="tf" data-tf="{esc(",".join(map(str, times)))}"><h2>{esc(catalog["x_tf_title"])}</h2><ul>{"".join(said_)}</ul><p class="tf-by">{by}</p></section>\n')

    def edition(e):
        """An edition in English: game.js puts the comparison in its place (explore/editions.js)."""
        first, adds = e["on"][0], next((o["adds"] for o in e["on"] if o.get("adds")), [])
        where = ", ".join(name_of.get(o["platform"], o["platform"]) for o in e["on"]) + (f", {first['release'][:4]}" if first.get("release") else "")
        rest = f" and {len(adds) - ADDS} more" if len(adds) > ADDS else ""
        return f'<li><b>{esc(e["label"])}</b> {esc(where)}{esc(": " + ", ".join(adds[:ADDS]) + rest) if adds else ""}</li>'

    def beside(key, title_key):
        """What the game goes with, each a link to the explorer, whose address game.js puts in the visitor's language."""
        found = body.get(key) or []

        def one(g):
            more = (f' <small data-t="x_ed_bundle" data-n="{g["games"]}">{esc(said("x_ed_bundle", catalog, n=g["games"]))}</small>' if g.get("games")
                    else f' <small>{g["year"]}</small>' if g.get("year") else "")
            if not g.get("id"):
                return f'<li><span>{esc(g["name"])}</span></li>'
            at = f'#{g["platform"]}/game/{quote(g["id"], safe="")}' if g.get("platform") else f'#game/{g["id"]}'
            return f'<li><a data-at="{esc(at)}" href="../../explore/{esc(at)}">{esc(g["name"])}{more}</a></li>'
        return (f'<section><h2 data-t="{title_key}">{esc(catalog[title_key])}</h2><ul class="gp-near">{"".join(map(one, found))}</ul></section>\n') if found else ""
    def held_back():
        """What a Switch 2 does not start as it is (tools/switch2_launch.py), in English: game.js writes it in the visitor's."""
        held = next((p["on_switch2"] for p in body["platforms"] if p.get("on_switch2")), None)
        if not held or f'x_sw2_{held["rule"]}' not in catalog:
            return ""
        key, above = f'x_sw2_{held["rule"]}', held.get("above", "")
        return (f'<section class="gp-sw2" data-day="{held["checked"]}" data-firmware="{esc(held["firmware"])}" data-system="{esc(str(above))}"><h2 data-t="x_sw2_title">{esc(catalog["x_sw2_title"])}</h2>'
                f'<p class="gp-held" data-key="{key}">{esc(said(key, catalog, system=above))}</p>'
                f'<p class="gp-as-of"><span>{esc(said("x_sw2_as_of", catalog, firmware=held["firmware"], date=said_day(held["checked"])))}</span> '
                f'<a href="{SW2_LIST}" rel="noreferrer noopener"><span data-t="x_sw2_list">{esc(catalog["x_sw2_list"])}</span> ↗</a></p></section>\n')
    def ids_of():
        """The ids, as explore/sheetparts.js shows them: a store's main one, then the others."""
        found, said_ = body.get("ids") or {}, []

        def on(*platforms_, key):
            return [x for e in entries if e["p"] in platforms_ for x in (e.get(key) if isinstance(e.get(key), list) else [e.get(key)])]
        per = {"switch": on("switch", key="id") + on("switch", key="regions"), "switch2": on("switch2", key="title_ids") + on("switch2", key="id"),
               "steam": found.get("steam", []), "gog": [*found.get("gog", []), *on("gog", key="slug")],
               "xbox": [*found.get("xbox", []), *on("xbox", "xboxone", "xboxseries", key="xbox")],
               "ps": [*found.get("ps", []), *found.get("ps_product", [])], "epic": found.get("epic", []), "3ds": found.get("3ds", []),
               "wikidata": found.get("wikidata", [])}
        for platform, shape, label in ID_ROWS:
            ids = [i for i in dict.fromkeys(per[platform]) if i and re.fullmatch(shape, i)]
            if not ids:
                continue
            title = platform in ("switch", "switch2")
            more_key = "x_tid_other" if title else "x_ids_more"
            rows_ = [f'<li><code>{esc(i)}</code><button type="button" class="gp-copy" data-t="x_tid_copy" hidden>{esc(catalog["x_tid_copy"])}</button></li>' for i in ids]
            others = ""
            if ids[1:]:
                more = f'<span data-t="{more_key}">{esc(catalog[more_key])}</span>'
                listed = f'<ul class="gp-others">{"".join(rows_[1:])}</ul>'
                others = f'<details><summary>{more} ({len(ids) - 1})</summary>{listed}</details>' if len(ids) > 3 else f'<p class="gp-others">{more}</p>{listed}'
            heading = f'{esc(label)} · <span data-t="x_tid">{esc(catalog["x_tid"])}</span>' if title else esc(label)
            said_.append(f'<div><h3>{heading}</h3><ul>{rows_[0]}</ul>{others}</div>')
        return f'<section class="gp-tid"><h2 data-t="x_id">{esc(catalog["x_id"])}</h2>{"".join(said_)}</section>\n' if said_ else ""

    name_of, sold_as = names(), body.get("editions") or []
    editions = (f'<section class="eds"><h2 data-t="x_editions">{esc(catalog["x_editions"])}</h2><ul>{"".join(map(edition, sold_as))}</ul></section>\n') if sold_as else ""

    wd, more = sheet.get("wd") or {}, []
    if re.match(r"^https?://", wd.get("web") or ""):
        more.append((wd["web"], f'<span data-t="x_official_site">{esc(catalog["x_official_site"])}</span>'))
    if (wd.get("wiki") or {}).get("en"):
        more.append((f'https://en.wikipedia.org/wiki/{wd["wiki"]["en"]}', "Wikipedia"))
    more.append((f"https://www.wikidata.org/wiki/{item}", "Wikidata"))
    if wd.get("pcgw"):
        more.append((f'https://www.pcgamingwiki.com/wiki/{quote(wd["pcgw"])}', "PCGamingWiki"))
    outside = "".join(f'<li><a href="{esc(u)}" rel="noreferrer noopener">{text} ↗</a></li>' for u, text in more)

    whole = "".join(f'<li class="gp-whole"><a href="../../s/{s["id"]}/">{esc(s["name"])} <small data-t="x_count" data-n="{s["games"]}">{esc(said("x_count", catalog, n=s["games"]))}</small></a></li>'
                    for s in body.get("series_pages") or ())
    dated = [(d, p) for d, p, _ in rows if d]
    soon = first and not out and len(first) == 10
    about = {"@context": "https://schema.org", "@type": "VideoGame", "name": name, "url": body["url"],
             "gamePlatform": [p["name"] for _, _, p in rows], "genre": [catalog.get(f"x_g_{g}", g) for g in body.get("genres") or ()], "datePublished": first,
             "author": [{"@type": "Organization", "name": n} for n in body.get("developers") or ()],
             "publisher": [{"@type": "Organization", "name": n} for n in body.get("publishers") or ()],
             "playMode": [m for k, m in (("single", "SinglePlayer"), ("multiplayer", "MultiPlayer"), ("coop", "CoOp")) if k in (body.get("modes") or ())],
             "isPartOf": [{"@type": "VideoGameSeries", "name": s["name"], "url": s["url"]} for s in body["series_pages"]] if body.get("series_pages") else body.get("series") and {"@type": "VideoGameSeries", "name": body["series"]}, "image": preview, "sameAs": [u for u, _ in more]}
    data = json.dumps({k: v for k, v in about.items() if v}, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    picture = (f'<meta property="og:image" content="{esc(preview)}"><meta name="twitter:card" content="{"summary_large_image" if "header" in preview or "1080p" in preview else "summary"}">'
               if preview else frame["share"])
    steam = next((e["id"] for e in entries if e["p"] == "steam" and e["id"].isdigit()), "")
    other = f"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/{steam}/header.jpg" if steam else ""
    art = f'<img class="gp-cover" src="{esc(proxied(cover, 300, 400, other))}" alt="" width="150" height="200" decoding="async">' if cover else ""
    by, size = f"<p>{esc(maker)}</p>" if maker else "", ' class="long"' if len(name) > 34 else ""
    remind = f'<button type="button" class="button" data-ics="{first}" data-t="x_ics" hidden>{esc(catalog["x_ics"])}</button>' if soon else ""
    line = [f'<span data-t="x_g_{genre}">{esc(catalog.get(f"x_g_{genre}", genre))}</span>' if genre else "", when(first, generated, catalog)]
    return (f'{frame["head"]}<title>{title}</title>\n<meta name="description" content="{description}">\n<link rel="canonical" href="{body["url"]}">\n'
            f'<link rel="alternate" type="application/json" href="../{item}.json">\n'
            f'<meta property="og:title" content="{esc(name)} · Atlas"><meta property="og:description" content="{description}">{picture}\n'
            f'<script type="application/ld+json">{data}</script>\n</head>\n<body class="gp" data-item="{item}" data-name="{esc(name)}">\n{frame["top"]}'
            f'<main>\n<header class="gp-head">{constellation(item, dated, catalog["gp_sky"])}\n<div class="gp-who">{art}<div><h1{size}>{esc(name)}</h1><p>{" · ".join(x for x in line if x)}</p>'
            f'{by}</div></div></header>\n<div class="gp-body">\n'
            f'<p class="gp-acts"><a class="button primary" data-sheet href="../../explore/#game/{item}" data-t="gp_sheet">{esc(catalog["gp_sheet"])}</a>'
            f'<button type="button" class="button" data-share data-t="x_share" hidden>{esc(catalog["x_share"])}</button>'
            f'{remind}</p>\n{figs}'
            f'{held_back()}<section><h2 data-t="x_where">{esc(catalog["x_where"])}</h2><ul class="gp-where">{"".join(place(*r) for r in rows)}{"".join(version(*r) for r in sheet.get("also") or ())}</ul></section>\n{ids_of()}{finish(sheet["playtime"]) if sheet.get("playtime") else ""}{editions}{beside("contains", "x_ed_inside")}{beside("bundles", "x_ed_bundles")}{brews}'
            f'{beside("remake_of", "x_ed_remake_of")}{beside("remakes", "x_ed_remakes")}{linked("in_series", "x_same_series", whole)}{linked("similar", "x_similar")}{about_it()}'
            f'<section><h2 data-t="x_links">{esc(catalog["x_links"])}</h2><ul class="gp-near">{outside}</ul></section>\n'
            f'<section class="gp-use"><h2 data-t="gp_use">{esc(catalog["gp_use"])}</h2><p data-t="gp_use_text">{esc(catalog["gp_use_text"])}</p><dl></dl></section>\n'
            f'</div>\n</main>\n{frame["foot"]}')


GAME_STYLES = ("boreale", "landscape", "game", "editions", "homebrew", "length")


def framed(atlas, theme: str, catalog: dict, root: str = "../../", styles=GAME_STYLES, script: str = "game") -> dict:
    """What every game's page has: its head, the bar with the search, the last lines. They are short: a visitor comes
    from a search or a chat to read about one game, and the site's own header and footer weigh three times the page.
    `root`, `styles`, `script`: its own, for the series' pages (tools/series.py)."""
    year = datetime.date.today().year
    head = ('<!doctype html>\n<html lang="en-US">\n<head>\n<meta charset="utf-8">\n<meta name="referrer" content="no-referrer">\n'
            '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n'
            '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'self\'; style-src \'self\'; font-src \'self\'; '
            'img-src \'self\' https://wsrv.nl; connect-src \'self\' https://gateway.umami.is; base-uri \'none\'; form-action \'none\'">\n'
            f'{theme}\n<link rel="icon" href="{root}assets/favicon.svg" type="image/svg+xml">\n<link rel="apple-touch-icon" href="{root}assets/apple-touch-icon.png">\n'
            + "".join(f'<link rel="stylesheet" href="{root}assets/{name}.css">' for name in styles)
            + f'\n<script src="{root}assets/lang.js"></script><script type="module" src="{root}assets/{script}.js"></script>\n{atlas.audience(root)}\n'
            '<meta property="og:type" content="website"><meta property="og:site_name" content="Atlas">\n')
    field = esc(catalog["find_hint"])
    top = (f'<div class="gp-top"><a class="brand" data-home href="{root}"><img src="{root}assets/marks/atlas.svg" alt="" width="30" height="30">Atlas</a>'
           f'<form class="gp-find" role="search"><input type="search" name="q" data-audience="search" data-hint placeholder="{field}" aria-label="{field}" autocomplete="off" spellcheck="false" enterkeyhint="search">'
           f'<button type="submit" data-t="x_search">{esc(catalog["x_search"])}</button></form></div>\n')
    foot = (f'<footer class="gp-foot"><p>© {year} JigSawFr · <a data-in="status/#early-preview" href="{root}status/#early-preview" data-t="preview_badge">{esc(catalog["preview_badge"])}</a> · '
            f'<a data-in="takedown/" href="{root}takedown/" data-t="chrome_takedown">{esc(catalog["chrome_takedown"])}</a> · '
            f'<a href="https://boreale.dev/legal/?utm_source=atlas&amp;utm_medium=footer" referrerpolicy="strict-origin" data-t="chrome_legal">{esc(catalog["chrome_legal"])}</a></p>'
            f'<p data-t="footer_trademarks">{esc(catalog["footer_trademarks"])}</p></footer>\n</body>\n</html>\n')
    return {"site": atlas.url, "head": head, "top": top, "foot": foot,
            "share": f'<meta property="og:image" content="{atlas.url}assets/social/en-US.jpg"><meta name="twitter:card" content="summary_large_image">'}


# ---- Which games, and the files the explorer reads.

def write(path: str, body) -> None:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        f.write(body if isinstance(body, str) else json.dumps(body, ensure_ascii=False, separators=(",", ":")))


def item_of(platform: str, gid: str, sheet: dict) -> str:
    found = sheet.get("qid") or gid
    return found if ITEM.match(found) else ""


def successor(ids: dict, item: str, one: dict, sheets_of: dict):
    """(item, (platform, id) or None) of the game that has one of the store ids links.json gives `item`, an item that
    has no sheet of its own any more: its address moved with it. None when there is none."""
    for platform, values in ids.items():
        sheets = sheets_of.get(platform) or {}
        for value in values:
            value = str(value)
            # (links.json names a GOG game by its slug)
            gid = value if value in sheets else next((g for g, s in sheets.items() if s.get("slug") == value), None) if platform == "gog" else None
            found = item_of(platform, gid, sheets[gid]) if gid else ""
            if found and found != item:
                at = None if found in one else (platform, gid)
                if (one[found] if at is None else sheets[gid]).get("name"):
                    return found, at
    return None


def choose(out_dir: str, one: dict, sheets_of: dict, editions_of: dict, given=(), links=None) -> dict:
    """{item: (platform, id), or None for a game with a sheet of all its platforms} of the games that get a page, the best
    known first, then those of `given` (the items that had one); their sheets say so (`page`), for the explorer's share button. Writes x/q/ and g/moved.json
    (see the top), the second from `links`: links.json's games."""
    folder = os.path.join(out_dir, "x", "sky")
    refs = []
    for n in range(sum(name[:-5].isdigit() for name in os.listdir(folder))):
        with open(os.path.join(folder, f"{n}.json"), encoding="utf-8") as f:
            refs += [row[0] for row in json.load(f)["games"]]
    with open(os.path.join(folder, "places.json"), encoding="utf-8") as f:
        places = json.load(f)
    with open(os.path.join(out_dir, "x", "releases.json"), encoding="utf-8") as f:
        released = [row for _, rows in json.load(f)["days"] for row in rows]
    found = {}
    for ref in refs[:PAGES] + [row[1] for row in places["week"] + places["soon"] + released]:
        if "/" in ref:
            platform, gid = ref.split("/", 1)
            sheet = sheets_of[platform][gid]
            item, at = item_of(platform, gid, sheet), (platform, gid)
        else:
            # (a game its stores alone tie together, "igdb:418272", has no address of its own yet)
            sheet, item, at = one[ref], ref if ITEM.match(ref) else "", None
        if item and item not in found and sheet.get("name"):
            found[item] = at
            sheet["page"] = 1
    alone, other = {}, {}
    for platform, sheets in sheets_of.items():
        for gid, sheet in sheets.items():
            item = item_of(platform, gid, sheet)
            if item and item not in one:
                (other if gid in editions_of[platform] else alone).setdefault(item, f"{platform}/{gid}")
    moved = {}
    for old in given:
        item = old
        at = None if item in one else (alone.get(item) or other.get(item) or "").partition("/")[::2]
        sheet = one[item] if at is None else sheets_of.get(at[0], {}).get(at[1]) or {}
        if item not in found and not sheet.get("name"):
            new = successor((links or {}).get(old) or {}, old, one, sheets_of)
            if new:
                item, at = new
                moved[old] = item
                sheet = one[item] if at is None else sheets_of[at[0]][at[1]]
        if item not in found and sheet.get("name"):
            found[item] = at
            sheet["page"] = 1
    write(os.path.join(out_dir, "g", "moved.json"), {"schema": GIVEN_SCHEMA, "games": moved})
    alone.update({q: "/".join(at) for q, at in found.items() if at})
    import site_data
    os.makedirs(os.path.join(out_dir, "x"), exist_ok=True)
    write(os.path.join(out_dir, "x", "q", "meta.json"), {"shards": site_data.sharded(os.path.join(out_dir, "x"), "q", alone), "games": len(alone)})
    return found


def resolver(out_dir: str, links: dict, one: dict, sheets_of: dict, switch2=None) -> None:
    """x/ids/<store>.json (see the top): the ids of the stores the explorer does not key its games by. `switch2`: that
    platform's games.json, whose title ids are not its keys either. And, for KEYED, the platforms whose ids are its own:
    which of them have a sheet of all their platforms, so that a list of thousands is read without their sheets."""
    several = {p: {gid.lower(): s["qid"] for gid, s in (sheets_of.get(p) or {}).items() if s.get("unified")} for p in KEYED}
    # A Switch game's title ids in the other regions are its too.
    regions = [(q, e) for q, sheet in one.items() for e in sheet["platforms"] if e["p"] == "switch"]
    regions += [(f"switch/{gid}", s) for gid, s in (sheets_of.get("switch") or {}).items() if not s.get("unified")]
    for ref, entry in regions:
        for title in entry.get("regions") or ():
            several["switch"].setdefault(title.lower(), ref)
    here = set(one) | {item_of(p, g, s) for p, sheets in sheets_of.items() for g, s in sheets.items()}
    for store in RESOLVED:
        found = {i.lower(): q for q, ids in ((links or {}).get("games") or {}).items() if q in here for i in ids.get(store) or ()}
        if store == "gog":
            for gid, sheet in (sheets_of.get("gog") or {}).items():
                # By its number and by its address's word, one with no Wikidata item too.
                for own in filter(None, (gid, sheet.get("slug"))):
                    found.setdefault(own.lower(), item_of("gog", gid, sheet) or f"gog/{gid}")
            found.update(several["gog"])
        write(os.path.join(out_dir, "x", "ids", f"{store}.json"), {"schema": IDS_SCHEMA, "store": store, "games": dict(sorted(found.items()))})
    for store in KEYED[1:]:
        write(os.path.join(out_dir, "x", "ids", f"{store}.json"), {"schema": IDS_SCHEMA, "store": store, "games": dict(sorted(several[store].items()))})
    found = {i.lower(): q for q, g in (switch2 or {}).items() if q in here for i in g.get("title_ids") or ()}
    write(os.path.join(out_dir, "x", "ids", "switch2.json"), {"schema": IDS_SCHEMA, "store": "switch2", "games": dict(sorted(found.items()))})


# ---- The calendars.

def folded(line: str) -> str:
    """A calendar's line cut at 75 bytes, never inside a letter (RFC 5545, 3.1)."""
    out, size = [""], 0
    for c in line:
        n = len(c.encode("utf-8"))
        if size + n > 74:
            out.append(" ")
            size = 1
        out[-1] += c
        size += n
    return "\r\n".join(out)


def plain(text: str) -> str:
    return text.replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\n", " ")


def calendar(title: str, events: list, generated: str, host: str) -> str:
    """An iCalendar of [(day, key, name, text, address)]: a whole day each, whose UID does not change with its date."""
    stamp = generated.replace("-", "") + "T000000Z"
    lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Atlas//Releases//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", f"X-WR-CALNAME:{plain(title)}",
             f"NAME:{plain(title)}", "REFRESH-INTERVAL;VALUE=DURATION:P1D", "X-PUBLISHED-TTL:P1D"]
    for day, key, name, text, address in sorted(events):
        after = datetime.date.fromisoformat(day) + datetime.timedelta(days=1)
        lines += ["BEGIN:VEVENT", f"UID:{key}.{host}", f"DTSTAMP:{stamp}", f"DTSTART;VALUE=DATE:{day.replace('-', '')}", f"DTEND;VALUE=DATE:{after:%Y%m%d}",
                  f"SUMMARY:{plain(name)}", *([f"DESCRIPTION:{plain(text)}"] if text else []), f"URL:{address}", "TRANSP:TRANSPARENT", "END:VEVENT"]
    return "\r\n".join(folded(x) for x in lines + ["END:VCALENDAR"]) + "\r\n"


def kept(events: list, generated: str) -> list:
    """Of the best known first, the ones a calendar has room for: a release out this week never takes the place of one to come."""
    coming = [e for e in events if e[0] > generated]
    return coming[:EVENTS] + [e for e in events if e[0] <= generated][:OUT]


def calendars(out_dir: str, sheets_of: dict, editions_of: dict, paged: dict, generated: str, site: str, host: str, name: dict) -> None:
    """Writes calendar/: all.ics, and one for each platform games still come out on."""
    start = (datetime.date.fromisoformat(generated) - datetime.timedelta(days=QUIET)).isoformat()
    every, old = {}, {row[0] for row in platforms.RETRO}
    for platform, sheets in sheets_of.items():
        rows = []
        for gid, sheet in sheets.items():
            day = day_on({"p": platform, **sheet})
            if day and iso(day) >= start and sheet.get("name") and gid not in editions_of[platform]:
                rows.append((-(sheet.get("popular") or [0])[0], gid, iso(day), sheet))
        crowd = Counter(day for _, _, day, _ in rows if day > generated)
        rows = [r for r in rows if crowd[r[2]] <= CROWD]
        events = []
        for known, gid, day, sheet in sorted(rows, key=lambda r: r[:3]):
            item = item_of(platform, gid, sheet)
            address = f"{site}g/{item}/" if item in paged else f"{site}explore/#{platform}/game/{gid}"
            events.append((day, f"{item or gid}-{platform}", sheet["name"], "", address))
            first = every.setdefault(item or f"{platform}/{gid}", [known, day, sheet["name"], address, []])
            first[:2] = min(first[0], known), min(first[1], day)
            first[4].append(name[platform])
        if platform not in old:         # the explorer offers it even on a day with nothing to come
            write(os.path.join(out_dir, "calendar", f"{platform}.ics"), calendar(f"Atlas · {name[platform]}", kept(events, generated), generated, host))
    best = [(day, key.replace("/", "-"), title, ", ".join(on), address) for key, (_, day, title, address, on) in sorted(every.items(), key=lambda kv: (kv[1][0], kv[0]))]
    write(os.path.join(out_dir, "calendar", "all.ics"), calendar("Atlas", kept(best, generated), generated, host))


# ---- All of it.

def build(out_dir: str, one: dict, sheets_of: dict, editions_of: dict, paged: dict, generated: str, atlas, theme: str, catalogs: dict, folder, given=()) -> int:
    """Writes g/, calendar/ and sitemap-games.xml; returns how many games have a page. `folder(language)`: a language's.
    `given`: the items that had a page before; one no source has any more has none, and is kept for the day it is back."""
    english, name = catalogs["en-US"], names()
    frame, site = framed(atlas, theme, english), atlas.url
    generated = generated or datetime.date.today().isoformat()

    def near(rows):
        """The games a sheet names that have a page: [(item, row)], each once."""
        out = {}
        for row in rows:
            item = row[1] if row[0] == "u" else item_of(row[0], row[1], sheets_of[row[0]].get(row[1]) or {})
            if item in paged:
                out.setdefault(item, row)
        return list(out.items())
    with open(os.path.join(out_dir, "g", "homebrew.json"), encoding="utf-8") as f:
        brewed = json.load(f)["homebrew"]
    for item, at in paged.items():
        sheet = one[item] if at is None else model(*at, sheets_of[at[0]][at[1]])
        body = game(item, sheet, generated, site, near, name, brewed)
        write(os.path.join(out_dir, "g", f"{item}.json"), body)
        write(os.path.join(out_dir, "g", item, "index.html"), page(body, sheet, english, frame, brewed))
    write(os.path.join(out_dir, "g", "schema.json"), json_schema(site))
    with open(os.path.join(out_dir, "g", "moved.json"), encoding="utf-8") as f:
        moved = json.load(f)["games"]
    for old, new in moved.items():
        write(os.path.join(out_dir, "g", old, "index.html"), forward(site, new))
    kept = [q for q in given if q not in paged]
    write(os.path.join(out_dir, "g", "given.json"), {"schema": GIVEN_SCHEMA, "games": sorted({*paged, *kept}, key=lambda q: int(q[1:]))})
    gone = [q for q in kept if q not in moved]
    if gone:
        print(f"::warning::game_pages: {len(gone)} games that had a page have no sheet in this data, and none now: {', '.join(gone[:20])}")
    for language, catalog in catalogs.items():
        write(os.path.join(out_dir, "g", "i18n", f"{folder(language).rstrip('/') or 'en-US'}.json"),
              {k: v for k, v in catalog.items() if k in TEXTS or k.startswith(("x_g_", "x_se_", "x_tf_"))})
    calendars(out_dir, sheets_of, editions_of, paged, generated, site, atlas.host, name)
    write(os.path.join(out_dir, "sitemap-games.xml"), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
          + "".join(f"<url><loc>{site}g/{q}/</loc></url>\n" for q in paged) + "</urlset>\n")
    return len(paged)


def forward(site: str, item: str) -> str:
    """The page left at an address whose game has another now: it sends there, and tells a search engine to."""
    return ('<!doctype html>\n<html lang="en-US">\n<head>\n<meta charset="utf-8">\n<meta name="referrer" content="no-referrer">\n'
            f'<meta http-equiv="refresh" content="0; url=../{item}/">\n<link rel="canonical" href="{site}g/{item}/">\n'
            f'<title>Atlas</title>\n</head>\n<body>\n<p><a href="../{item}/">Atlas</a></p>\n</body>\n</html>\n')


def errors(site) -> list:
    """What is wrong with a built site's game pages (check_site.py): a page without its data or the reverse, one whose
    data is another's, a link to a game with no page, a calendar that is not whole, an id that opens nothing."""
    folder, out = os.path.join(site, "g"), []
    if not os.path.isdir(folder):
        return []
    files = os.listdir(folder)
    pages, data = {f for f in files if ITEM.match(f)}, {f[:-5] for f in files if f.endswith(".json") and ITEM.match(f[:-5])}
    moved = {}
    if os.path.exists(os.path.join(folder, "moved.json")):
        with open(os.path.join(folder, "moved.json"), encoding="utf-8") as f:
            moved = json.load(f)["games"]
    for old, new in moved.items():
        path = os.path.join(folder, old, "index.html")
        with open(path, encoding="utf-8") as f:
            if new not in pages or f'url=../{new}/"' not in f.read():
                out.append(f"g/{old}/: does not lead to a page")
    pages -= set(moved)
    if pages != data:
        out.append(f"g/: {len(pages ^ data)} games with a page or data, not both")
    required, known = json_schema("")["required"], set(json_schema("")["properties"])
    for item in sorted(pages & data):
        with open(os.path.join(folder, f"{item}.json"), encoding="utf-8") as f:
            body = json.load(f)
        with open(os.path.join(folder, item, "index.html"), encoding="utf-8") as f:
            text = f.read()
        if body.get("id") != item or any(k not in body for k in required) or set(body) - known:
            out.append(f"g/{item}.json: not the game it says, or not what g/schema.json describes")
        if f'<link rel="canonical" href="{body.get("url")}">' not in text or 'content="no-referrer"' not in text or "{{" in text:
            out.append(f"g/{item}/: not a whole page")
        out += [f"g/{item}/: a link to {q}, which has no page" for q in set(re.findall(r'href="\.\./(Q\d+)/"', text)) - pages]
    with open(os.path.join(folder, "given.json"), encoding="utf-8") as f:
        lost = pages - set(json.load(f)["games"])
    if lost:
        out.append(f"g/given.json: {len(lost)} games' addresses are not in it, and the next build would not keep them")
    with open(os.path.join(site, "sitemap-games.xml"), encoding="utf-8") as f:
        if f.read().count("<loc>") != len(pages):
            out.append("sitemap-games.xml: not the games that have a page")
    for name in sorted(os.listdir(os.path.join(site, "calendar"))):
        with open(os.path.join(site, "calendar", name), encoding="utf-8", newline="") as f:
            lines = f.read().split("\r\n")
        uids = [x for x in lines if x.startswith("UID:")]
        if lines[0] != "BEGIN:VCALENDAR" or lines[-2:] != ["END:VCALENDAR", ""] or len(uids) != len(set(uids)) or any(len(x.encode()) > 75 for x in lines):
            out.append(f"calendar/{name}: not a whole calendar")
    return out[:50]
