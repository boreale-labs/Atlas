#!/usr/bin/env python3
"""Takes off the games whose removal was accepted (tools/removals.json), from
every file about to be published. tools/publish.sh runs it on the whole data
folder, so on every branch and on what a release archives, at each run: the
sources are collected again and give the game back, this takes it off again.
The website is built from those files.

tools/removals.json: {"schema": 1, "removals": [{"issue": 12,
"date": "2027-01-04", "ids": ["Q123", "switch:0100AAAABBBBC000"]}]}: a
Wikidata item, or <platform or store>:<id>. The whole game goes, under every
id links.json and the platforms' files tie to those, with its editions.

Usage: tools/removals.py apply <data-dir>
       tools/removals.py add <issue> <id>…
"""
import datetime
import json
import os
import re
import sys
from pathlib import Path

import platforms

LIST = Path(__file__).resolve().parent / "removals.json"
SCHEMA = 1
ITEM = re.compile(r"^Q[1-9]\d*$")
ENTITY = "http://www.wikidata.org/entity/"
# links.json's store names, and the platforms': the namespaces of the ids.
STORES = ("steam", "gog", "xbox", "switch", "ps", "ps_product", "epic")
PLACES = frozenset(STORES) | {p[0] for p in platforms.STORES + platforms.CONSOLES + platforms.RETRO}
FOLDERS = {"titledb": "switch", "steam-store": "steam", "steamspy": "steam", "steam-achievements": "steam",
           "gog": "gog", "msstore": "xbox", "nlib-ctr": "3ds"}
# The fields by which an object says which game it is about.
FIELDS = ("id", "qid", "tid", "appid", "game", "ProductId")


def read(path=LIST) -> list:
    """The removals. A list that cannot be read stops the publication: publishing without it would put games back."""
    body = json.loads(Path(path).read_text(encoding="utf-8"))
    if body.get("schema") != SCHEMA:
        raise ValueError(f"{path}: schema {body.get('schema')}, not {SCHEMA}")
    for entry in body["removals"]:
        for ref in entry["ids"]:
            check(ref)
    return body["removals"]


def check(ref: str) -> tuple:
    """(namespace, id) of an id as the list writes it; ("", item) for a Wikidata item."""
    if ITEM.match(ref):
        return "", ref
    place, _, one = ref.partition(":")
    if place not in PLACES or not one:
        raise ValueError(f"removals: {ref!r} is neither a Wikidata item nor <platform>:<id>")
    return place, one


class Gone:
    def __init__(self, refs):
        self.ids = {}          # namespace -> ids
        self.pictures = set()  # IGDB's image names of the games taken off
        for ref in refs:
            self.add(*check(ref))

    def add(self, place: str, one: str) -> None:
        self.ids.setdefault(place, set()).add(one)

    def size(self) -> int:
        return sum(map(len, self.ids.values())) + len(self.pictures)

    def names(self, value, places) -> bool:
        """Whether a string names a game taken off, where ids are those of `places`."""
        if not isinstance(value, str):
            return False
        items = self.ids.get("", ())
        if value in items or value.startswith(ENTITY) and value[len(ENTITY):] in items or value in self.pictures:
            return True
        return any(value in self.ids.get(place, ()) for place in places)

    def key(self, key: str, places) -> bool:
        """The same for an object's key; links-review.json's are two ids, "steam:620|switch:0100…"."""
        if "|" not in key:
            return self.names(key, places)
        return any(self.names(one, (place,)) for place, _, one in (part.partition(":") for part in key.split("|")))

    def about(self, value, places) -> bool:
        """Whether an object or a row is one of a game taken off."""
        if isinstance(value, list):
            return bool(value) and self.names(value[0], places)
        if not isinstance(value, dict):
            return self.names(value, places)
        cover = value.get("cover")
        if isinstance(cover, dict) and cover.get("image_id") in self.pictures:
            return True
        return any(self.names(value.get(k), places) for k in FIELDS) or any(
            self.names(v, (k,)) for k, v in value.items() if k in PLACES)


def places_of(name: str) -> tuple:
    """The namespaces of a file's ids, by its path."""
    parts = name.split("/")
    if parts[0] == "platforms" and len(parts) > 2:
        return ("switch", "switch2") if parts[1] in ("switch", "switch2") else (parts[1],)
    if parts[0] == "sources" and len(parts) > 2 and parts[1] in FOLDERS:
        return (FOLDERS[parts[1]],)
    return ()


def scrub(value, gone: Gone, places: tuple) -> tuple:
    """(value without the games taken off, whether it had any)."""
    changed = False
    if isinstance(value, dict):
        kept = {}
        for key, one in value.items():
            under = (key,) if key in PLACES else places
            if gone.key(key, under) or gone.names(one, under) or isinstance(one, dict) and gone.about(one, under):
                changed = True
                continue
            kept[key], touched = scrub(one, gone, under)
            changed |= touched
        return kept, changed
    if isinstance(value, list):
        kept = []
        for one in value:
            if gone.about(one, places):
                changed = True
                continue
            one, touched = scrub(one, gone, places)
            kept.append(one)
            changed |= touched
        return kept, changed
    return value, False


def load(path: Path):
    try:
        return json.loads(path.read_text(encoding="utf-8"), strict=False)
    except (OSError, ValueError):
        return None


def rows_of(data: Path, pattern: str):
    """(platform, the file's `games`) of each platform's file of that name."""
    for path in sorted(data.glob(f"platforms/*/{pattern}")):
        body = load(path)
        if isinstance(body, dict) and isinstance(body.get("games"), dict):
            yield path.parent.name, body["games"]


def widen(data: Path, gone: Gone) -> None:
    """Every id the data ties to those listed: the game on the other stores, its editions, its pictures' names."""
    links = (load(data / "links.json") or {}).get("games") or {}
    games = list(rows_of(data, "games.json"))
    editions = list(rows_of(data, "editions.json"))
    before = None
    while before != gone.size():
        before = gone.size()
        items = gone.ids.get("", set())
        for group, stores in links.items():
            if group in items or any(i in gone.ids.get(store, ()) for store, ids in stores.items() for i in ids):
                if ITEM.match(group):
                    gone.add("", group)
                for store, ids in stores.items():
                    for i in ids:
                        gone.add(store, i)
        for platform, rows in games:
            for gid, row in rows.items():
                item = row.get("qid") or ""
                if gid in gone.ids.get(platform, ()) or gone.names(gid, ()) or gone.names(item, ()):
                    gone.add(platform, gid)
                    if ITEM.match(item):
                        gone.add("", item)
                    gone.pictures.update(row[k] for k in ("igdb_cover", "igdb_art") if row.get(k))
        for platform, rows in editions:
            for edition, gid in rows.items():
                if gid in gone.ids.get(platform, ()):
                    gone.add(platform, edition)


def apply(data: Path, removals: list) -> list:
    """The files rewritten without the games of `removals`."""
    refs = [ref for entry in removals for ref in entry["ids"]]
    if not refs:
        return []
    gone = Gone(refs)
    widen(data, gone)
    rewritten = []
    for folder, folders, files in os.walk(data):
        folders[:] = sorted(f for f in folders if not f.startswith(".") and not (Path(folder) == data and f == "schemas"))
        for file in sorted(files):
            if not file.endswith(".json"):
                continue
            path = Path(folder) / file
            name = path.relative_to(data).as_posix()
            body = load(path)
            if body is None:
                continue
            body, changed = scrub(body, gone, places_of(name))
            if changed:
                # All or nothing, as common.write does, which counts the games a file may not have.
                part = path.with_name(f"{path.name}.tmp")
                part.write_text(json.dumps(body, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
                part.replace(path)
                rewritten.append(name)
    return rewritten


def add(issue: int, refs: list, path=LIST) -> None:
    for ref in refs:
        check(ref)
    removals = read(path) + [{"issue": issue, "date": datetime.date.today().isoformat(), "ids": refs}]
    Path(path).write_text(json.dumps({"schema": SCHEMA, "removals": removals}, indent=2) + "\n", encoding="utf-8")


def main() -> None:
    command, args = (sys.argv[1], sys.argv[2:]) if len(sys.argv) > 1 else ("", [])
    if command == "apply" and len(args) == 1:
        rewritten = apply(Path(args[0]), read())
        if rewritten:
            print(f"removals: {len(rewritten)} files rewritten")
    elif command == "add" and len(args) > 1 and args[0].isdigit():
        add(int(args[0]), args[1:])
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main()
