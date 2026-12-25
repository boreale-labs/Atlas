"""A page, a data file and a line of the index for each series of games (site/README.md, "The series"; the contract is
docs/data-files.md, "A series"):

- s/<item>/index.html: the series' page, its Wikidata item for address, whole without a script, in English;
  site/assets/series.js puts it in the visitor's language and draws it as the explorer does (explore/series.js);
- s/<item>.json: the same as data, but for how long its games take (tools/playtime.py), which the page alone has (SERIES_SCHEMA; s/schema.json describes it), which the explorer reads too;
- s/index.html and s/index.json: every series, the best known first; s/given.json: the addresses given so far;
- x/series.json: the library keys of each series' games, for the series the visitor has started;
- sitemap-series.xml.

A series is one of Wikidata's with FEW games at least. Two items under one name with a company in common are one (the
"Mega Man" of the first games and that of "Mega Man X"), and so are IGDB's collection and Steam's franchise of that name
when they share a game with it: they know games Wikidata has not tied yet. IGDB's franchises are left out, since they tie
a game to every world it borrows a character from. A game is there once, whatever editions and platforms it has.

An address given is kept: a series joined to another leads there, and one with fewer games now keeps its page.
"""
import collections
import html
import json
import os
import re

import alike
import game_pages
import playtime
import sky
from common import earliest

SERIES_SCHEMA = 1
INDEX_SCHEMA = 1
GIVEN_SCHEMA = 1
FEW = 3
SHEET = 3           # series a sheet names
MAIN = 0.12         # of a series' games a studio made to be named with it
COVERS = 4          # covers a line of the index has
ITEM = re.compile(r"^Q\d+$")
TERMS = "https://github.com/boreale-labs/Atlas/blob/main/docs/data-files.md"


def cover_of(pic: str) -> str:
    """The address of a tile's picture (site_data.picture()), "" for none."""
    kind, name = pic[:1], pic[1:]
    if kind == "s" and name.isdigit():
        return f"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/{name}/library_600x900.jpg"
    if kind == "i" and re.match(r"^\w+$", name):
        return f"https://images.igdb.com/igdb/image/upload/t_cover_big/{name}.jpg"
    return ""


class One:
    """A series: its item, its name, the items that lead to it, its games ({the lead's ref: a group of alike.Games})."""

    def __init__(self, item: str, name: str):
        self.item, self.name, self.others, self.games = item, name, [], {}

    def companies(self) -> collections.Counter:
        return collections.Counter(c for g in self.games.values() for c in frozenset().union(*(e.companies for e in g)))


def said(name: str) -> str:
    """A series' name without the words that only file it at Wikidata: "Moss video games", "list of Moss video games"."""
    return re.sub(r"^list of | video games?$", "", name.strip()) or name.strip()


def gather(games, raw: dict, outside_of: dict, given=()) -> list:
    """The series, the best known first. `raw`: {platform: {id: [[a series' id, its name]]}}, as the sources wrote them."""
    found, names = collections.defaultdict(dict), collections.defaultdict(collections.Counter)
    for group in games.all:
        lead = group[0]
        mine = [(p, gid) for e in group for p, gid in e.home.items()]
        if not lead.name or not alike.is_game(lead.name) or all(gid in outside_of.get(p, ()) for p, gid in mine):
            continue
        for p, gid in mine:
            for key, name in (row[:2] for row in raw.get(p, {}).get(gid) or ()):
                if name and not str(key).startswith("igdb:franchise:"):
                    found[key][lead.ref] = group
                    names[key][said(name)] += 1
    by_name = collections.defaultdict(list)
    for key in found:
        name = min(names[key], key=lambda n: (-names[key][n], n))
        if alike.fold(name):
            by_name[alike.fold(name)].append((key, name))
    out = []
    for same in by_name.values():
        items = []
        # The one that had its address first, then the one with the most games, stands for its namesakes.
        for key, name in sorted((k for k in same if ITEM.match(k[0])), key=lambda k: (k[0] not in given, -len(found[k[0]]), int(k[0][1:]))):
            one = One(key, name)
            one.games = dict(found[key])
            twin = next((o for o in items if o.games.keys() & one.games.keys() or o.companies().keys() & one.companies().keys()), None)
            if twin:
                twin.games.update(one.games)
                twin.others.append(key)
            else:
                items.append(one)
        for key, _ in same:
            if not ITEM.match(key):
                one = next((o for o in items if o.games.keys() & found[key].keys()), None)
                if one:
                    one.games.update(found[key])
        out += [o for o in items if len(o.games) >= FEW or o.item in given]
    out.sort(key=lambda o: (-known(o), -len(o.games), o.name, o.item))
    return out


def known(one) -> int:
    """How well known a series is: the renown of its three best known games together, so that one hit does not make one."""
    return sum(sorted((max(e.renown for e in g) for g in one.games.values()), reverse=True)[:3])


def rows(one, sheets_of: dict, outside_of: dict, bundles) -> list:
    """The games of s/<item>.json, in the order they came out, those of no known date last. A name is there once a year: a
    game's own versions, which no source ties together (an arcade's, a console's), and one of no date, which is one of the
    others, are the best known's. A game of neither date nor renown is left out: nothing says that it came out."""
    out, item_name = [], {e.item: g[0].name for g in one.games.values() for e in g if e.item}
    for group in one.games.values():
        lead = group[0]
        mine = [(p, gid) for e in group for p, gid in e.home.items()]
        sheets = [sheets_of[p][gid] for p, gid in mine]
        on = {}
        for p, gid in mine:
            if gid not in outside_of.get(p, ()):
                on.setdefault(p, gid)
        item = next((e.item for e in group if e.item), "")
        pack = any(m in bundles for m in lead.home.items())
        first = next((o for e in group for o in e.remakes if o in item_name and o != item), "")
        # IGDB's cover is always there; Steam's upright one is missing for some games.
        pic = next((e.pic for e in sorted(group, key=lambda e: e.pic[:1] != "i") if cover_of(e.pic)), "") or (f"s{on['steam']}" if "steam" in on else "")
        inside = len((sheets[0].get("shelf") or {}).get("contains") or ())
        row = {"key": "/".join(lead.ref), "id": lead.ref[1] if lead.ref[0] == "u" else item, "name": lead.name if pack else alike.plain(lead.name),
               "released": earliest([d for s in sheets for d in sky.said(s)]) or "", "renown": max(e.renown for e in group), "platforms": on, "cover": cover_of(pic),
               "remake_of": first and {"id": first, "name": item_name[first]}, "bundle": pack, "games": pack and inside}
        out.append({k: v for k, v in row.items() if v})
    met, kept = {}, []
    for r in sorted(out, key=lambda r: (not r.get("released"), -r.get("renown", 0), r["key"])):
        year, name = r.get("released", "")[:4], alike.fold(r["name"])
        twin = met.get((name, year)) if year else next((m for (n, _), m in met.items() if n == name), None)
        if twin:
            twin["platforms"] = {**r["platforms"], **twin["platforms"]}
            twin.setdefault("also", []).append(r["key"])
        elif year or r.get("renown"):
            met[name, year] = r
            kept.append(r)
    out = kept
    out.sort(key=lambda r: (not r.get("released"), r.get("released", ""), -r.get("renown", 0), r["name"], r["key"]))
    return out


PLATFORM_NAMES = [(p, n) for p, n in game_pages.names().items()]


def body_of(one, games: list, makers: collections.Counter, generated: str, site: str, paged) -> dict:
    """s/<item>.json. `makers`: how many of its games each studio made."""
    main = [m for m, n in sorted(makers.items(), key=lambda x: (-x[1], x[0])) if n >= max(2, MAIN * len(games)) or len(makers) < 3][:3]
    out = {"schema": SERIES_SCHEMA, "generated": generated, "id": one.item, "name": one.name, "url": f"{site}s/{one.item}/", "developers": main,
           "platforms": {p: n for p, n in PLATFORM_NAMES if any(p in g["platforms"] for g in games)},
           "games": [{**g, **({"url": f"{site}g/{g['id']}/"} if g.get("id") in paged else {})} for g in games], "terms": TERMS}
    return {k: v for k, v in out.items() if v}


def json_schema(site: str) -> dict:
    """s/schema.json: what an s/<item>.json holds. A field that is not there is not known."""
    day, text = {"type": "string", "pattern": r"^\d{4}(-\d{2}(-\d{2})?)?$"}, {"type": "string"}
    row = {"type": "object", "required": ["key", "name", "platforms"], "additionalProperties": False, "properties": {
        "key": {**text, "description": "Its key in a visitor's library: u/<Wikidata item>, or <platform>/<id>."},
        "id": {"type": "string", "pattern": r"^Q\d+$", "description": "Its Wikidata item: g/<id>.json when `url` is there."}, "name": text,
        "released": {**day, "description": "The first release anywhere, as far as it is known. The games are in this order, those without it last."},
        "renown": {"type": "integer", "minimum": 0, "maximum": 100},
        "platforms": {"type": "object", "additionalProperties": text, "description": "The platforms it is on, with its id on each."},
        "also": {"type": "array", "items": text, "description": "The keys of its versions that no source ties to it."},
        "cover": text, "url": text, "remake_of": {"type": "object", "required": ["id", "name"], "properties": {"id": text, "name": text}},
        "bundle": {"const": True, "description": "Several games sold as one."}, "games": {"type": "integer", "description": "How many it holds, when known."}}}
    return {"$schema": "https://json-schema.org/draft/2020-12/schema", "$id": f"{site}s/schema.json", "title": "A series of Atlas (s/<Wikidata item>.json)",
            "type": "object", "required": ["schema", "generated", "id", "name", "url", "games", "terms"], "additionalProperties": False,
            "properties": {"schema": {"const": SERIES_SCHEMA}, "generated": day, "id": {"type": "string", "pattern": r"^Q\d+$"}, "name": text, "url": text,
                           "developers": {"type": "array", "items": text, "description": "The studios that made the most of its games."},
                           "platforms": {"type": "object", "additionalProperties": text, "description": "The names of the platforms its games are on."},
                           "games": {"type": "array", "items": row}, "terms": text}}


def line_of(body: dict) -> dict:
    """The series' line in s/index.json."""
    games = body["games"]
    years = [g["released"][:4] for g in games if g.get("released")]
    best = sorted(games, key=lambda g: -g.get("renown", 0))
    out = {"id": body["id"], "name": body["name"], "games": len(games), "from": int(years[0]) if years else 0, "to": int(years[-1]) if years else 0,
           "covers": list(dict.fromkeys(g["cover"] for g in best if g.get("cover")))[:COVERS]}
    return {k: v for k, v in out.items() if v}


def write(path: str, body) -> None:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        f.write(body if isinstance(body, str) else json.dumps(body, ensure_ascii=False, separators=(",", ":")))


def build(out_dir: str, games, one: dict, sheets_of: dict, outside_of: dict, raw: dict, bundles, paged, generated: str, given=()) -> dict:
    """Tells each sheet its series (`series`: [[item, name, how many games]], SHEET at most, the one its row of covers is of
    first), writes x/series.json, and returns {item: {"one", "games", "makers", "times"}} for pages() and tools/paths.py."""
    told, out, keys = {}, {}, {}
    for s in gather(games, raw, outside_of, set(given)):
        found = rows(s, sheets_of, outside_of, bundles)
        makers, shown = collections.Counter(), {k for g in found for k in (g["key"], *g.get("also", ()))}
        for g in s.games.values():
            if "/".join(g[0].ref) not in shown:
                continue
            makers.update({d for e in g for p, gid in e.home.items() for d in ((sheets_of[p][gid].get("traits") or {}).get("developers") or ())[:1]})
        if len(found) < FEW and s.item not in given:
            continue
        out[s.item] = {"one": s, "games": found, "makers": makers, "times": times_of(found, one, sheets_of)}
        refs = {"/".join(g[0].ref): ["/".join(e.ref) for e in g] for g in s.games.values()}
        keys[s.item] = [" ".join(dict.fromkeys(k for key in (g["key"], *g.get("also", ())) for k in refs[key])) for g in found]
        for g in s.games.values():
            for e in g if "/".join(g[0].ref) in shown else ():
                for sheet in [one[e.ref[1]]] if e.ref[0] == "u" else [sheets_of[p][gid] for p, gid in e.home.items()]:
                    told.setdefault(id(sheet), (sheet, []))[1].append([s.item, s.name, len(found)])
    for sheet, mine in told.values():
        title = alike.fold((sheet.get("family") or [""])[0])
        sheet["series"] = sorted(mine, key=lambda m: (alike.fold(m[1]) != title, -m[2], m[1]))[:SHEET]
    write(os.path.join(out_dir, "x", "series.json"), {"schema": INDEX_SCHEMA, "series": keys})
    return out


# ---- The pages.

def esc(text) -> str:
    return html.escape(str(text), quote=True)


def years_of(line: dict) -> str:
    """"1986–2026", "2011", "" when no date is known."""
    a, b = line.get("from"), line.get("to")
    return "" if not a else str(a) if a == b else f"{a}–{b}"


def times_of(games: list, one: dict, sheets_of: dict) -> dict:
    """{a game's key: [the minutes its story takes, how many players say so]} of the games whose time is known."""
    out = {}
    for g in games:
        kind, _, ref = g["key"].partition("/")
        times = ((one if kind == "u" else sheets_of[kind]).get(ref) or {}).get("playtime")
        if playtime.main_time(times):
            out[g["key"]] = [playtime.main_time(times), times[3]]
    return out


def page(body: dict, frame: dict, catalog: dict, times=None) -> str:
    """s/<item>/index.html of its data: the list alone, which site/assets/series.js draws over. `times`: times_of()'s."""
    line = line_of(body)
    count = catalog["x_count"].replace("{n}", str(line["games"]))
    about = " ".join(x for x in (f"The {body['name']} series in release order: {line['games']} games{', ' + years_of(line) if years_of(line) else ''}.",
                                 "What to play next, on which platform, and what each one is a remake of.") if x)

    def row(g):
        at = f'../../g/{g["id"]}/' if g.get("url") else f'../../explore/{address(g["key"])}'
        more = " · ".join(x for x in (g.get("released", "")[:4] or catalog["x_no_day"], f"Remake of {g['remake_of']['name']}" if g.get("remake_of") else "") if x)
        return f'<li><a href="{esc(at)}">{esc(g["name"])}</a> <small>{esc(more)}</small></li>'
    data = {"@context": "https://schema.org", "@type": "VideoGameSeries", "name": body["name"], "url": body["url"], "sameAs": f"https://www.wikidata.org/wiki/{body['id']}",
            "author": [{"@type": "Organization", "name": d} for d in body.get("developers") or ()], "image": (line.get("covers") or [""])[0]}
    told = json.dumps({k: v for k, v in data.items() if v}, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    known_times = f'<script type="application/json" id="times">{json.dumps(times, separators=(",", ":"))}</script>\n' if times else ""
    return (f'{frame["head"]}<title>{esc(body["name"])}: every game in order · Atlas</title>\n<meta name="description" content="{esc(about)}">\n<link rel="canonical" href="{body["url"]}">\n'
            f'<link rel="alternate" type="application/json" href="../{body["id"]}.json">\n<meta property="og:title" content="{esc(body["name"])} · Atlas">'
            f'<meta property="og:description" content="{esc(about)}">{frame["share"]}\n<script type="application/ld+json">{told}</script>\n</head>\n'
            f'<body class="gp" data-series="{body["id"]}">\n{frame["top"]}<main class="se-page" id="series"><header class="se-head"><h1>{esc(body["name"])}</h1>'
            f'<p>{esc(" · ".join(x for x in (count, years_of(line), ", ".join(body.get("developers") or ())) if x))}</p></header>\n'
            f'<ol class="se-plain">{"".join(map(row, body["games"]))}</ol></main>\n{known_times}{frame["foot"]}')


def index_page(lines: list, frame: dict, catalog: dict, site: str) -> str:
    """s/index.html: every series."""
    about = f"{len(lines)} series of games, each with its games in release order and what you have finished of it."
    found = "".join(f'<li><a href="{x["id"]}/">{esc(x["name"])}</a> <small>{esc(" · ".join(y for y in (catalog["x_count"].replace("{n}", str(x["games"])), years_of(x)) if y))}</small></li>' for x in lines)
    return (f'{frame["head"]}<title>{esc(catalog["x_series"])} · Atlas</title>\n<meta name="description" content="{about}">\n<link rel="canonical" href="{site}s/">\n'
            f'<meta property="og:title" content="{esc(catalog["x_series"])} · Atlas"><meta property="og:description" content="{about}">{frame["share"]}\n</head>\n'
            f'<body class="gp" data-series="">\n{frame["top"]}<main class="se-page" id="series"><header class="se-head"><h1>{esc(catalog["x_series"])}</h1></header>\n'
            f'<ol class="se-plain">{found}</ol></main>\n{frame["foot"]}')


def moved(item: str, to: str, site: str) -> str:
    """The address of a series that is one with another now."""
    return (f'<!doctype html>\n<html lang="en-US"><head><meta charset="utf-8"><meta name="referrer" content="no-referrer"><title>Atlas</title>'
            f'<link rel="canonical" href="{site}s/{to}/"><meta http-equiv="refresh" content="0; url=../{to}/"></head><body><a href="../{to}/">{site}s/{to}/</a></body></html>\n')


def address(key: str) -> str:
    """A game's sheet in the explorer, by its key."""
    kind, _, ref = key.partition("/")
    return f"#game/{ref}" if kind == "u" else f"#{kind}/game/{ref}"


def pages(out_dir: str, whole: dict, paged, generated: str, site: str, catalog: dict, given=(), frames=None) -> int:
    """Writes s/ and sitemap-series.xml; returns how many series have a page. `frames(root)`: what every page has
    (game_pages.framed()), its files at `root`. An address given to a series no source has any more stays in given.json."""
    frame, lines = frames("../../"), []
    for item, s in whole.items():
        body = body_of(s["one"], s["games"], s["makers"], generated, site, paged)
        write(os.path.join(out_dir, "s", f"{item}.json"), body)
        write(os.path.join(out_dir, "s", item, "index.html"), page(body, frame, catalog, s["times"]))
        lines.append(line_of(body))
    joined = {q: item for item, s in whole.items() for q in s["one"].others if q not in whole}
    for q, item in joined.items():
        write(os.path.join(out_dir, "s", q, "index.html"), moved(q, item, site))
    write(os.path.join(out_dir, "s", "schema.json"), json_schema(site))
    write(os.path.join(out_dir, "s", "index.json"), {"schema": INDEX_SCHEMA, "generated": generated, "series": lines, "joined": joined})
    write(os.path.join(out_dir, "s", "index.html"), index_page(lines, frames("../"), catalog, site))
    write(os.path.join(out_dir, "s", "given.json"), {"schema": GIVEN_SCHEMA, "series": sorted({*whole, *joined, *given}, key=lambda q: int(q[1:]))})
    write(os.path.join(out_dir, "sitemap-series.xml"), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
          + "".join(f"<url><loc>{site}{at}</loc></url>\n" for at in ("s/", *(f"s/{q}/" for q in whole))) + "</urlset>\n")
    return len(whole)


def errors(site) -> list:
    """What is wrong with a built site's series (check_site.py): a page without its data, a game twice or that opens nothing,
    games out of order, a line of the index that is not its series'."""
    folder, out = os.path.join(site, "s"), []
    if not os.path.isdir(folder):
        return []

    def read(*path):
        with open(os.path.join(site, *path), encoding="utf-8") as f:
            return json.load(f)
    index, known = read("s", "index.json"), json_schema("")
    lines, fields, of_game = {x["id"]: x for x in index["series"]}, set(known["properties"]), set(known["properties"]["games"]["items"]["properties"])
    sheets = {}

    def opens(key) -> bool:
        kind, _, ref = key.partition("/")
        if kind not in sheets:
            at = os.path.join("x", kind, "" if kind == "u" else "g")
            sheets[kind] = {k for f in os.listdir(os.path.join(site, at)) if f[0].isdigit() for k in read(at, f)} if os.path.isdir(os.path.join(site, at)) else set()
        return ref in sheets[kind]
    if set(lines) != {f[:-5] for f in os.listdir(folder) if ITEM.match(f[:-5]) and f.endswith(".json")}:
        out.append("s/index.json: not the series that have a file")
    for item, line in lines.items():
        body = read("s", f"{item}.json")
        games, keys = body["games"], [g["key"] for g in body["games"]]
        days = [g["released"] for g in games if g.get("released")]
        if body["id"] != item or set(body) - fields or any(set(g) - of_game for g in games) or not os.path.isfile(os.path.join(folder, item, "index.html")):
            out.append(f"s/{item}.json: not the series it says, or not what s/schema.json describes, or it has no page")
        if len(set(keys)) < len(keys) or days != sorted(days) or any(g.get("released") for g in games[len(days):]) or line["games"] != len(games):
            out.append(f"s/{item}.json: a game twice, or not in the order they came out")
        out += [f"s/{item}.json: {k} opens no sheet" for k in keys if not opens(k)]
        out += [f"s/{item}.json: {g['id']} has no page" for g in games if g.get("url") and not os.path.isdir(os.path.join(site, "g", g["id"]))]
    out += [f"s/{q}/: leads to no series" for q, to in index["joined"].items() if to not in lines]
    lost = {*lines, *index["joined"]} - set(read("s", "given.json")["series"])
    if lost:
        out.append(f"s/given.json: {len(lost)} series' addresses are not in it, and the next build would not keep them")
    return out[:50]
