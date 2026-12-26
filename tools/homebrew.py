#!/usr/bin/env python3
"""The homebrew made for a game: a rebuilt engine, a remake, its mods, a tool that goes with it.

Two halves, joined when the site is built:

- tools/homebrew-games.json, written by hand: which homebrew goes with which game, its `kind` (KINDS), and the sentence of
  its author that says so, with its address at a commit. Never a match by names. A game is its Wikidata item, or
  "<platform>/<id>" where Atlas knows none; the name beside it is for the reader, and check() compares it;
- Bivouac's open list of homebrew (its docs/source.md): the names, summaries in every language, consoles and icons.
  One that leaves Bivouac (its author asked, its project is gone) leaves Atlas at the next build.

    python3 tools/homebrew.py <file>

reads Bivouac and writes <file> for tools/build_site.py. When Bivouac does not answer, what the live site says is kept;
when neither does, the file is empty and the site has no homebrew that day: it is no reason to stop a build.

For the ports, tools/homebrew_ports.py proposes the links, each under the same rule: a person reads them before they are merged.

The site publishes both together as g/homebrew.json (docs/data-files.md), which Bivouac can read to link back.

Python's standard library only.
"""
import hashlib
import json
import re
import sys
import urllib.request
from pathlib import Path
from urllib.parse import urljoin

import common

SCHEMA = 1
BIVOUAC = "https://bivouac.boreale.dev/"               # the only place its address is written: the rest comes from its source.json
LIVE = "https://atlas.boreale.dev/g/homebrew.json"
GAMES = Path(__file__).with_name("homebrew-games.json")
KINDS = ("engine", "remake", "mods", "tool")            # the order a game shows them in
CONSOLES = {"switch": "Switch", "switch2": "Switch 2", "n3ds": "3DS", "nds": "DS", "wiiu": "Wii U", "wii": "Wii", "gamecube": "GameCube",
            "psp": "PSP", "vita": "PS Vita", "ps2": "PS2", "ps3": "PS3", "ps4": "PS4", "ps5": "PS5",
            "xbox": "Xbox", "xbox360": "Xbox 360", "xboxone": "Xbox One", "webos": "webOS", "tizen": "Tizen"}
LIMITS = {"source": 64 << 10, "list": 4 << 20}          # what a reader of the format refuses to go past
_ID = re.compile(r"^[a-z0-9][a-z0-9._-]{0,63}$")
_LANGUAGE = re.compile(r"^[a-z]{2}(-[A-Za-z0-9]{2,4})?$")


def links() -> dict:
    """{homebrew: [{kind, games: {game: name}, quote, source}]}, as written by hand."""
    return json.loads(GAMES.read_text(encoding="utf-8"))["homebrew"]


# ---- Bivouac's list.

def secure(url) -> str:
    return url if isinstance(url, str) and url.startswith("https://") else ""


def text(value, longest=200) -> str:
    """A name or a summary as plain text, "" when it is none."""
    return " ".join(value.split())[:longest] if isinstance(value, str) else ""


def ask(url: str, limit: int) -> bytes:
    request = urllib.request.Request(url, headers={"User-Agent": common.AGENT, "Accept": "application/json"})
    with urllib.request.urlopen(request, timeout=30) as r:
        body = r.read(limit + 1)
        if not secure(r.url) or len(body) > limit:
            raise ValueError(f"{url}: not on https, or over {limit} bytes")
    return body


def known(body: bytes, url: str) -> dict:
    """A file of the format; one of a newer schema is refused, not guessed."""
    doc = json.loads(body)
    if not isinstance(doc, dict) or doc.get("schema") != SCHEMA:
        raise ValueError(f"{url}: not of schema {SCHEMA}")
    return doc


def read(wanted, get=ask) -> dict:
    """What Bivouac says of the homebrew `wanted`: {schema, source, homebrew: {id: …}}, in the shape of g/homebrew.json."""
    at = f"{BIVOUAC}api/1/source.json"
    source = known(get(at, LIMITS["source"]), at)
    if secure(source.get("moved")):
        print(f"::warning::homebrew: Bivouac's source is now at {source['moved']} (BIVOUAC in tools/homebrew.py)")
    home, pictures = secure(source.get("home")) or BIVOUAC, urljoin(at, source.get("pictures") or "./")
    languages = [tag for tag in source.get("languages") or () if isinstance(tag, str) and _LANGUAGE.match(tag)]
    found = {}
    for entry in source.get("lists") or ():
        if entry.get("console") not in CONSOLES:
            continue
        url = urljoin(at, entry["file"])
        body = get(url, LIMITS["list"])
        if entry.get("sha256") and hashlib.sha256(body).hexdigest() != entry["sha256"]:
            raise ValueError(f"{url}: not the file its source.json describes")
        here = []
        for app in known(body, url).get("apps") or ():
            gid = app.get("id")
            if gid not in wanted or not _ID.match(gid) or not text(app.get("name")):
                continue
            icon = secure(urljoin(pictures, app["icon"])) if app.get("icon") else ""
            one = found.setdefault(gid, {k: v for k, v in (("name", text(app["name"], 80)), ("summary", text(app.get("summary"))), ("icon", icon),
                                                           ("page", f"{home}app/{gid}/"), ("consoles", []), ("texts", {})) if v or k in ("consoles", "texts")})
            one["consoles"].append(entry["console"])
            here.append(gid)
        if here and source.get("texts"):
            for tag in languages:
                its = urljoin(at, source["texts"].replace("{language}", tag).replace("{file}", entry["file"]))
                try:
                    said = known(get(its, LIMITS["list"]), its).get("summaries") or {}
                except (OSError, ValueError):
                    continue            # shown in English
                for gid in here:
                    if text(said.get(gid)):
                        found[gid]["texts"][tag] = text(said[gid])
    return {"schema": SCHEMA, "source": {"name": text(source.get("name"), 40) or "Bivouac", "home": home, "api": at, "updated": text(source.get("updated"), 10)},
            "homebrew": dict(sorted(found.items()))}


def collected(wanted, get=ask) -> dict:
    """read(), else what the live site has, else none."""
    try:
        return read(wanted, get)
    except (OSError, ValueError, KeyError, TypeError, AttributeError) as e:
        print(f"::warning::homebrew: Bivouac cannot be read ({e}), what the site has is kept")
    try:
        live = known(get(LIVE, LIMITS["list"]), LIVE)
        return {"schema": SCHEMA, "source": live["source"], "homebrew": {k: {f: v for f, v in one.items() if f != "games"} for k, one in live["homebrew"].items() if k in wanted}}
    except (OSError, ValueError, KeyError, TypeError, AttributeError) as e:
        print(f"::warning::homebrew: nor can the live site's ({e}), no homebrew is shown")
    return {"schema": SCHEMA, "source": {}, "homebrew": {}}


# ---- On the games.

def mark(doc: dict, made: dict, one: dict, sheets_of: dict, item_of) -> dict:
    """Puts on each game's sheets its homebrew, `homebrew: [[id, kind], …]`, and returns g/homebrew.json: `doc` with the
    games of each. `made`: links(). A game that no source has any more is left out, and said."""
    shown, apps, lost = {}, {}, []
    by_item = {}
    for platform, sheets in sheets_of.items():
        for gid, sheet in sheets.items():
            item = item_of(platform, gid, sheet)
            if item:
                by_item.setdefault(item, []).append(sheet)
    for gid, app in (doc.get("homebrew") or {}).items():
        games = []
        for link in made.get(gid) or ():
            for ref, name in link["games"].items():
                platform, _, own = ref.partition("/")
                alone = (sheets_of.get(platform) or {}).get(own) if own else None
                sheets = ([alone] if alone else []) if own else [s for s in (one.get(ref), *by_item.get(ref, ())) if s]
                if not sheets:
                    lost.append(f"{gid}: {ref} ({name})")
                    continue
                if not any(alike_name(name, s.get("name")) for s in sheets):
                    lost.append(f"{gid}: {ref} is {sheets[0].get('name')!r}, not {name!r}")
                    continue
                games.append({"game": ref, "name": name, "kind": link["kind"], "quote": link["quote"], "source": link["source"]})
                for sheet in sheets:
                    shown.setdefault(id(sheet), (sheet, {}))[1][gid] = link["kind"]
        if games:
            apps[gid] = {**app, "games": games}
    for sheet, its in shown.values():
        sheet["homebrew"] = [[gid, kind] for gid, kind in sorted(its.items(), key=lambda kv: (KINDS.index(kv[1]), apps[kv[0]]["name"].casefold()))]
    if lost:
        print(f"::warning::homebrew: {len(lost)} games of tools/homebrew-games.json are not Atlas's any more: {'; '.join(lost[:10])}")
    return {"schema": SCHEMA, "source": doc.get("source") or {}, "homebrew": apps}


def alike_name(a, b) -> bool:
    """Whether two names are one game's: the same words, or those of one at the start of the other. An id that came to mean
    another game is caught here."""
    x, y = (re.findall(r"\w+", (n or "").casefold()) for n in (a, b))
    n = min(len(x), len(y))
    return n > 0 and x[:n] == y[:n]


def main() -> None:
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    doc = collected(set(links()))
    Path(sys.argv[1]).write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"homebrew: {len(doc['homebrew'])} of the {len(links())} linked to a game")


if __name__ == "__main__":
    main()
