#!/usr/bin/env python3
"""Proposes the games of Bivouac's ports for tools/homebrew-games.json: the homebrew that plays a game from the
player's own copy.

Nothing is guessed. A link is written only when all of this holds:

- Bivouac's sheet says the homebrew needs the player's copy (`warns: game`) and names the game;
- exactly one game of Atlas has that very name, on the platform the sheet names when it names one;
- the author's README names the game too: that line is the quote, at the commit it was read.

A homebrew already in the file is left as it is. Run by .github/workflows/homebrew-ports.yml, which reads the
repositories; what it adds is read before it is merged.

    python3 tools/homebrew_ports.py <Bivouac clone> <data folder> [--match-only]

<data folder> holds platforms/<id>/games.json of the data branches. --match-only reads no repository and says what
would be looked for. GITHUB_TOKEN reads the repositories.

Python's standard library only.
"""
import glob
import json
import os
import re
import sys
import time
import unicodedata
import urllib.parse
import urllib.request

import common
import switch2
import homebrew

# The platform a sheet names, and the folders of Atlas that hold its games.
PLATFORMS = {
    "Xbox 360": ("xbox360",), "PC": ("steam", "gog", "dos"), "Nintendo 64": ("n64",), "GameCube": ("gamecube",), "Xbox": ("xbox-og",),
    "PlayStation": ("ps1",), "Super Nintendo": ("snes",), "Game Boy Advance": ("gba",), "PlayStation 2": ("ps2",), "arcade": ("arcade",),
    "Wii": ("wii",), "Dreamcast": ("dreamcast",), "Nintendo 3DS": ("3ds",), "DS": ("nds",), "PlayStation 3": ("ps3",), "Game Boy": ("gb",),
    "Game Boy Color": ("gbc",), "Switch": ("switch",), "PC Engine": ("turbografx16",), "Wii U": ("wiiu",), "Saturn": ("saturn",),
}
NEEDS = re.compile(r"Your own (?:copy|disc|files) of (.+?) \(([^()]+)\)")
SUMMARY = (
    re.compile(r"^Runs the .+? version of (.+?), from the user's own (?:copy|disc|files?)$"),
    re.compile(r"^Plays (.+?) (?:with an engine rebuilt|with its own code rebuilt|on an engine written anew|on its own engine)\b"),
    re.compile(r"^Port of (.+?), from the user's own (?:copy|disc|files?)$"),
    re.compile(r"^(?:New|Rebuilt) engine for (.+?), from the user's own (?:copy|disc|files?)$"),
)
# Refused after reading: the same name, another game (a phone's own game under its console namesake's).
LEFT_OUT = {"batman-arkham-origins-vita", "bc2-vita", "hawx-vita", "nfshp-vita", "pop-warriorwithin-vita", "pop2-vita"}
BATCH = 10
LONGEST = 200


def words(name: str) -> tuple:
    """A name as its words: the marks of a trademark, the case and the punctuation aside."""
    plain = unicodedata.normalize("NFKC", re.sub("[™®©]", "", name or "")).casefold()
    return tuple(re.findall(r"\w+", plain))


def wanted(sheet: dict):
    """(title, the folders its platform means, or None) of a port's sheet, or None when it names no game."""
    if "game" not in (sheet.get("warns") or ()):
        return None
    if found := NEEDS.fullmatch(sheet.get("needs") or ""):
        return found[1], PLATFORMS.get(found[2])
    for pattern in SUMMARY:
        if found := pattern.match(sheet.get("summary") or ""):
            return found[1], None
    return None


def games_of(data: str) -> dict:
    """{words of a name: {(ref, name, folder)}} of every game the data branches have."""
    found = {}
    for path in sorted(glob.glob(os.path.join(data, "platforms", "*", "games.json"))):
        folder = os.path.basename(os.path.dirname(path))
        with open(path, encoding="utf-8") as f:
            games = json.load(f).get("games") or {}
        if folder == "switch":
            games = switch2.ours(games)
        for gid, game in games.items():
            name = game.get("name")
            if not name:
                continue
            item = game.get("qid") or gid
            ref = item if re.fullmatch(r"Q[1-9]\d*", item) else f"{folder}/{gid}"
            found.setdefault(words(name), set()).add((ref, name, folder))
    return found


def one_game(title: str, folders, games: dict):
    """(ref, name) of the only game of that name, or None."""
    every = games.get(words(title)) or set()
    there = [g for g in every if not folders or g[2] in folders]
    items = {ref for ref, _, _ in there if ref.startswith("Q")}
    refs = items or {ref for ref, _, _ in there}
    if len(refs) != 1:
        return None
    ref = refs.pop()
    return ref, min(name for r, name, _ in there if r == ref)


def quoted(readme: str, title: str):
    """(line number, words of the author) where the README names the game, the line that says most first."""
    goal = words(title)
    best = None
    for number, line in enumerate(readme.splitlines(), 1):
        said = words(line)
        if not any(said[at:at + len(goal)] == goal for at in range(len(said) - len(goal) + 1)):
            continue
        text = line.strip()
        if len(text) > LONGEST:
            at = max(0, text.casefold().find(title.casefold()) - LONGEST // 2)
            text = text[at:at + LONGEST].strip()
        if "http" in text and len(said) <= len(goal) + 4:
            continue            # a link's address, not a sentence
        score = bool(re.search(r"\b(port|recomp|decomp|engine|copy|own|play)", text, re.IGNORECASE))
        if not best or score > best[0]:
            best = score, number, text
    return best and (best[1], best[2])


def read(repositories: list, token: str) -> dict:
    """{repository: (commit, README's name, its text)}, BATCH by question."""
    names = ("README.md", "readme.md", "README.MD", "Readme.md", "README", "README.txt", "README.rst")
    found = {}
    for start in range(0, len(repositories), BATCH):
        asked = repositories[start:start + BATCH]
        parts = []
        for n, repository in enumerate(asked):
            owner, name = repository.split("/", 1)
            files = " ".join(f'f{i}: object(expression: {json.dumps("HEAD:" + one)}) {{ ... on Blob {{ text }} }}' for i, one in enumerate(names))
            parts.append(f"r{n}: repository(owner: {json.dumps(owner)}, name: {json.dumps(name)}) {{ defaultBranchRef {{ target {{ oid }} }} {files} }}")
        request = urllib.request.Request("https://api.github.com/graphql", data=json.dumps({"query": "query {" + " ".join(parts) + "}"}).encode(),
                                         headers={"User-Agent": common.AGENT, "Authorization": f"Bearer {token}"})
        data = asked_again(request)
        for n, repository in enumerate(asked):
            one = data.get(f"r{n}") or {}
            commit = ((one.get("defaultBranchRef") or {}).get("target") or {}).get("oid")
            for i, file in enumerate(names):
                body = (one.get(f"f{i}") or {}).get("text")
                if commit and body:
                    found[repository] = commit, file, body
                    break
    return found


def asked_again(request) -> dict:
    """GitHub's answer; a gateway that gives up on a heavy question is asked again, a little later."""
    for wait in (5, 20, 60, None):
        try:
            with urllib.request.urlopen(request, timeout=90) as answer:
                return json.load(answer).get("data") or {}
        except OSError as error:
            if wait is None:
                raise
            print(f"::warning::GitHub: {error}, asked again in {wait} s")
            time.sleep(wait)


def main() -> None:
    args = [a for a in sys.argv[1:] if a != "--match-only"]
    if len(args) != 2:
        sys.exit(__doc__)
    bivouac, data = args
    games, table = games_of(data), homebrew.links()
    matched, unnamed, unknown = {}, 0, []
    for path in sorted(glob.glob(os.path.join(bivouac, "apps", "**", "*.json"), recursive=True)):
        with open(path, encoding="utf-8") as f:
            sheet = json.load(f)
        if sheet["id"] in table or sheet["id"] in LEFT_OUT or "game" not in (sheet.get("warns") or ()):
            continue
        asked = wanted(sheet)
        if not asked:
            unnamed += 1
        elif game := one_game(*asked, games):
            matched[sheet["id"]] = sheet, asked[0], game
        else:
            unknown.append(f"{sheet['id']}: {asked[0]}")
    print(f"ports: {len(matched)} with one game of Atlas, {len(unknown)} with none or several, {unnamed} name none")
    if "--match-only" in sys.argv:
        print("\n".join(unknown))
        return
    readmes = read(sorted({sheet["repository"]["name"] for sheet, _, _ in matched.values()}), os.environ["GITHUB_TOKEN"])
    silent = []
    for gid, (sheet, title, (ref, name)) in matched.items():
        repository = sheet["repository"]["name"]
        said = repository in readmes and quoted(readmes[repository][2], title)
        if not said:
            silent.append(gid)
            continue
        commit, file, _ = readmes[repository]
        kind = {"games": "engine", "mods": "mods"}.get(sheet.get("category"), "tool")
        table[gid] = [{"kind": kind, "games": {ref: name}, "quote": said[1],
                       "source": f"https://github.com/{repository}/blob/{commit}/{urllib.parse.quote(file)}?plain=1#L{said[0]}"}]
    homebrew.GAMES.write_text(json.dumps({"schema": 1, "homebrew": dict(sorted(table.items()))}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"ports: {len(matched) - len(silent)} written, {len(silent)} whose README does not name the game: {' '.join(silent)}")


if __name__ == "__main__":
    main()
