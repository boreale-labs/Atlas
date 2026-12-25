"""The platforms Atlas has files of, each its folder in platforms/<id>/ on
the data branch, and platforms.json, their registry: each platform's id, its
name, its Wikidata item, its IGDB platform (slug) and Aurore's id for it,
when Aurore runs there.

The ids are Aurore's where the two meet (switch, 3ds, psv, ps4, ios,
android), a store's name for a store (steam, gog, xbox: the Microsoft
Store's games, Xbox and PC; ubisoft and battlenet, by
Wikidata item, tools/pcstores.py), and a machine's short name for the others
(the retro ones, a folder a machine, from Wikidata's P400). Each has its
kind: store, console (a machine with a folder of its own but no store's
data: the 3DS, whose eShop closed, from Nlib API and Wikidata; the PS4 and
the PS5, whose store's terms forbid collecting it, from Wikidata alone; the
Switch 2, the Xbox One and the Xbox Series X|S, by Wikidata item too) or
retro (Wikidata alone).

Each is of one family (FAMILIES): the PC's stores, a maker's consoles. The explorer, the home page and
platforms.json's `family` follow it.
"""
import datetime
import os

import common

FOLDER = "platforms"

# (id, name, Wikidata item, IGDB platform slug, Aurore's id, kind)
STORES = [
    ("switch", "Nintendo Switch", "Q19610114", "switch", "switch", "store"),
    ("steam", "Steam", "Q337535", "win", None, "store"),
    ("gog", "GOG", None, "win", None, "store"),
    ("xbox", "Xbox and Microsoft Store", None, None, None, "store"),
    ("ubisoft", "Ubisoft Connect", "Q94582474", None, None, "store"),
    ("battlenet", "Battle.net", "Q725130", None, None, "store"),
]
# The stores whose list is known not to be whole: nobody publishes theirs, and Atlas does not ask them (tools/pcstores.py).
PARTIAL = {"ubisoft", "battlenet"}
# Machines with files of their own but no store's data: the 3DS (tools/n3ds.py), the
# PS4 and the PS5 (tools/playstation.py: Wikidata alone, nothing of the PlayStation Store), the
# Switch 2 and the two last Xbox (tools/consoles.py), whose games `switch` (title ids) and `xbox`
# (the Microsoft Store's products, every Xbox and the PC) do not tell apart.
CONSOLES = [
    ("switch2", "Nintendo Switch 2", "Q122761124", "switch-2", None, "console"),
    ("3ds", "Nintendo 3DS", "Q203597", "3ds", "3ds", "console"),
    ("xboxone", "Xbox One", "Q13361286", "xboxone", None, "console"),
    ("xboxseries", "Xbox Series X|S", "Q98973368", "series-x-s", None, "console"),
    ("ps4", "PlayStation 4", "Q5014725", "ps4--1", "ps4", "console"),
    ("ps5", "PlayStation 5", "Q63184502", "ps5", None, "console"),
]
# The machines no store Atlas reads sells games of any more (tools/retro.py).
RETRO = [
    ("nes", "Nintendo Entertainment System", "Q172742", "nes", None),
    ("fds", "Famicom Disk System", "Q135321", "fds", None),
    ("snes", "Super Nintendo Entertainment System", "Q183259", "snes", None),
    ("n64", "Nintendo 64", "Q184839", "n64", None),
    ("gamecube", "Nintendo GameCube", "Q182172", "ngc", None),
    ("wii", "Wii", "Q8079", "wii", None),
    ("wiiu", "Wii U", "Q56942", "wiiu", None),
    ("gb", "Game Boy", "Q186437", "gb", None),
    ("gbc", "Game Boy Color", "Q203992", "gbc", None),
    ("gba", "Game Boy Advance", "Q188642", "gba", None),
    ("nds", "Nintendo DS", "Q170323", "nds", None),
    ("ps1", "PlayStation", "Q10677", "ps", None),
    ("ps2", "PlayStation 2", "Q10680", "ps2", None),
    ("ps3", "PlayStation 3", "Q10683", "ps3", None),
    ("psp", "PlayStation Portable", "Q170325", "psp", None),
    ("psv", "PlayStation Vita", "Q188808", "psvita", "psv"),
    ("xbox-og", "Xbox (2001)", "Q132020", "xbox", None),
    ("xbox360", "Xbox 360", "Q48263", "xbox360", None),
    ("sms", "Sega Master System", "Q209868", "sms", None),
    ("genesis", "Sega Genesis / Mega Drive", "Q10676", "genesis-slash-megadrive", None),
    ("segacd", "Sega CD / Mega-CD", "Q1047516", "segacd", None),
    ("gamegear", "Game Gear", "Q751719", "gamegear", None),
    ("saturn", "Sega Saturn", "Q200912", "saturn", None),
    ("dreamcast", "Dreamcast", "Q184198", "dc", None),
    ("atari2600", "Atari 2600", "Q206261", "atari2600", None),
    ("atarist", "Atari ST", "Q627302", "atari-st", None),
    ("colecovision", "ColecoVision", "Q1046862", "colecovision", None),
    ("turbografx16", "TurboGrafx-16 / PC Engine", "Q1057377", "turbografx16--1", None),
    ("neogeo", "Neo Geo", "Q1054350", None, None),
    ("3do", "3DO", "Q229429", "3do", None),
    ("cdi", "Philips CD-i", "Q1023103", "philips-cd-i", None),
    ("arcade", "Arcade", "Q192851", "arcade", None),
    ("c64", "Commodore 64", "Q99775", "c64", None),
    ("amiga", "Amiga", "Q100047", "amiga", None),
    ("zxspectrum", "ZX Spectrum", "Q23882", "zxs", None),
    ("amstradcpc", "Amstrad CPC", "Q478829", "acpc", None),
    ("msx", "MSX", "Q853547", "msx", None),
    ("apple2", "Apple II", "Q3017175", "appleii", None),
    ("dos", "MS-DOS", "Q47604", None, None),
]
# Shops that are no folder: what the explorer (tools/sky.py) knows of them comes from elsewhere. Epic's games are
# links.json's; the Microsoft Store's that run on a PC are platforms/xbox/'s, by their `devices`, and EA Play's (a
# subscription, its games of the PC) by their `eaplay`.
SHOPS = [("epic", "Epic Games"), ("msstore", "Microsoft Store (PC)"), ("eaplay", "EA Play (PC)")]
# The families, as (id, name, platforms and shops): a name that starts with x_ is a key of the site's catalogs, the
# others are brands. The last holds the machines of no family: a
# heading, not a choice.
FAMILIES = [
    ("pc", "PC", ["steam", "epic", "gog", "msstore", "eaplay", "ubisoft", "battlenet", "dos"]),
    ("nintendo", "Nintendo", ["switch2", "switch", "3ds", "nds", "gba", "gbc", "gb", "wiiu", "wii", "gamecube", "n64", "snes", "nes", "fds"]),
    ("playstation", "PlayStation", ["ps5", "ps4", "ps3", "ps2", "ps1", "psv", "psp"]),
    ("xbox", "Xbox", ["xboxseries", "xboxone", "xbox", "xbox360", "xbox-og"]),
    ("sega", "Sega", ["dreamcast", "saturn", "segacd", "genesis", "sms", "gamegear"]),
    ("atari", "Atari", ["atari2600", "atarist"]),
    ("computers", "x_plat_computers", ["c64", "amiga", "zxspectrum", "amstradcpc", "msx", "apple2"]),
    ("other", "x_plat_other", ["arcade", "neogeo", "turbografx16", "colecovision", "3do", "cdi"]),
]
RETRO_BY_QID = {qid: pid for pid, _, qid, _, _ in RETRO}
# What a machine of retro.py's query is not RETRO's: its own folder, its own tool (the 3DS's
# games are retro.py's rows, n3ds.py's folder; the PS4's and PS5's, playstation.py's own).
OWN = {"Q203597"}


def path(platform, name):
    """A platform's file on the data branch: platforms/<id>/<name>."""
    return f"{FOLDER}/{platform}/{name}"


def registry(today=None):
    """platforms.json's content."""
    entries, family = {}, {p: f for f, _, ids in FAMILIES for p in ids}
    for pid, name, qid, igdb, aurore, kind in STORES + CONSOLES + [r + ("retro",) for r in RETRO]:
        entries[pid] = {k: v for k, v in (("name", name), ("qid", qid), ("igdb", igdb), ("aurore", aurore),
                                          ("kind", kind), ("family", family.get(pid))) if v}
        if pid in PARTIAL:
            entries[pid]["partial"] = True
    return {"schema": common.SCHEMA, "generated": (today or datetime.date.today()).isoformat(),
            "source": "Atlas (Wikidata items, IGDB platforms, Aurore's ids)", "platforms": entries}


def write_registry(out_dir, today=None):
    """platforms.json in out_dir."""
    os.makedirs(out_dir, exist_ok=True)
    common._dump(os.path.join(out_dir, "platforms.json"), registry(today))
