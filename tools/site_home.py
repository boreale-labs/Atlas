"""What the project page draws from the day's own data (site/README.md, "The project page"): a game's
constellation, the week's trends, the platforms' directory. Everything is made at the build, as HTML and
inline SVG in the classes of site/assets/site.css; the page asks for nothing.

A constellation is a game on several platforms, from its unified sheet (x/u/, tools/site_data.py): a star a
platform, further right the later the game came out there, higher the better known it is there, joined in the
order of their dates.
"""
import html
import json
import random
import sys
from datetime import date
from pathlib import Path

import site_data  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "library" / "boreale-site"))
from boreale_site import landscape  # noqa: E402

# The games drawn, by Wikidata item: known ones, on three dates or more, whose dates are the right ones on
# every platform (read on 2026-12-23). One the data no longer has, or not on three dates, is left out.
GAMES = [
    "Q21039924",    # Undertale
    "Q15297043",    # No Man's Sky
    "Q18149495",    # Cuphead
    "Q96417649",    # Among Us
    "Q29300592",    # Hollow Knight
    "Q20031743",    # Rocket League
]
TRENDS = 6
# A platform's short name, on its star (site/assets/explore/platforms.js has the same).
SHORT = {"switch": "Switch", "ps4": "PS4", "ps5": "PS5", "3ds": "3DS", "psv": "Vita", "wiiu": "Wii U", "ps3": "PS3",
         "xbox": "Xbox", "xbox360": "Xbox 360", "switch2": "Switch 2", "xboxone": "Xbox One", "xboxseries": "Xbox Series"}
LONG = {"xbox": "Xbox"}
# The drawing's two sizes, in pixels as they show, so that its words keep theirs: a wide screen's, a phone's.
SIZES = {"wide": (680, 460), "small": (346, 330)}


def read(path: Path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def as_day(number) -> date:
    """20160812 as a date, None for what is not a day."""
    try:
        return date(number // 10000, number // 100 % 100, number % 100)
    except (TypeError, ValueError):
        return None


def stars(sheet: dict) -> list:
    """A sheet's platforms with a date and a renown, the oldest first: {platforms, day, renown}. Two with the
    same of both (the PlayStation 4 and 5, from one item) are one star."""
    found = {}
    for entry in sheet.get("platforms") or []:
        day, renown = as_day(entry.get("release")), (entry.get("popular") or [0])[0]
        if day and renown:
            found.setdefault((day, renown), []).append(entry["p"])
    return [{"platforms": sorted(p), "day": day, "renown": renown}
            for (day, renown), p in sorted(found.items(), key=lambda kv: (kv[0][0], -kv[0][1]))]


def games(site: Path) -> list:
    """GAMES as the built site's data has them: [{qid, name, stars}]."""
    meta = read(site / "x" / "u" / "meta.json") or {}
    out = []
    for qid in GAMES if meta.get("shards") else ():
        sheet = (read(site / "x" / "u" / f"{site_data.shard(qid, meta['shards'])}.json") or {}).get(qid)
        found = stars(sheet) if sheet else []
        if len({s["day"] for s in found}) >= 3:
            out.append({"qid": qid, "name": sheet["name"], "stars": found})
    return out


def linked(site: Path) -> int:
    """How many games have a sheet over several platforms (x/u/)."""
    shards = (read(site / "x" / "u" / "meta.json") or {}).get("shards") or 0
    return sum(len({e["p"] for e in sheet.get("platforms") or []}) > 1
               for n in range(shards) for sheet in (read(site / "x" / "u" / f"{n}.json") or {}).values())


def trends(site: Path, count: int = TRENDS) -> list:
    """The week's games of all the platforms (x/all/lists.json), one a series, the most risen first:
    [platform, id, name, renown, rise...]."""
    seen, out = set(), []
    for row in (read(site / "x" / "all" / "lists.json") or {}).get("trending") or []:
        platform, gid = row[0], str(row[1])
        shards = (read(site / "x" / platform / "lists.json") or {}).get("shards") or 0
        sheet = (read(site / "x" / platform / "g" / f"{site_data.shard(gid, shards)}.json") or {}).get(gid) if shards else None
        series = ((sheet or {}).get("traits") or {}).get("series") or [row[2]]
        if row[4] <= 0 or seen & set(series):
            continue
        seen |= set(series)
        out.append(row)
        if len(out) == count:
            break
    return sorted(out, key=lambda row: -row[4])


def place(points: list, names: list, width: int, height: int) -> list:
    """Where each star's name goes, beside it, over or under it: the first place that touches no star, no other
    name nor the edge, else the one that touches the least. (x, y, anchor) each, y its baseline."""
    taken, out = [], []
    dots = [(x - 11, y - 11, x + 11, y + 11) for x, y in points]

    def over(a, b):
        return max(0, min(a[2], b[2]) - max(a[0], b[0])) * max(0, min(a[3], b[3]) - max(a[1], b[1]))

    for i, ((x, y), name) in enumerate(zip(points, names)):
        wide = len(name) * 8.6 + 4
        best = None
        for tx, ty, anchor, left in ((x + 17, y + 5, "start", x + 17), (x, y - 19, "middle", x - wide / 2),
                                     (x, y + 30, "middle", x - wide / 2), (x - 17, y + 5, "end", x - 17 - wide),
                                     # A long name by an edge: over or under its star, on the side that has room.
                                     (x + 11, y - 19, "end", x + 11 - wide), (x + 11, y + 30, "end", x + 11 - wide),
                                     (x - 11, y - 19, "start", x - 11), (x - 11, y + 30, "start", x - 11)):
            box = (left, ty - 14, left + wide, ty + 5)
            cost = sum(over(box, d) for j, d in enumerate(dots) if j != i) + sum(over(box, t) for t in taken)
            cost += 1000 * (max(0, 6 - box[0]) + max(0, box[2] - width + 6) + max(0, 6 - box[1]) + max(0, box[3] - height + 40))
            # A line of the constellation through the name costs a little.
            for a, b in zip(points, points[1:]):
                for k in range(1, 20):
                    px, py = a[0] + (b[0] - a[0]) * k / 20, a[1] + (b[1] - a[1]) * k / 20
                    cost += 12 * (box[0] <= px <= box[2] and box[1] <= py <= box[3])
            if best is None or cost < best[0]:
                best = (cost, (tx, ty, anchor), box)
        taken.append(best[2])
        out.append(best[1])
    return out


def drawing(game: dict, size: str) -> str:
    """The constellation as SVG, for one of SIZES."""
    width, height = SIZES[size]
    found = game["stars"]
    left, right, top, bottom = (56, 70, 58, 74) if size == "wide" else (34, 46, 44, 64)
    first, last = found[0]["day"], found[-1]["day"]
    days = max(1, (last - first).days)
    low, high = min(s["renown"] for s in found), max(s["renown"] for s in found)
    span = max(24, high - low)
    points = [(left + (s["day"] - first).days / days * (width - left - right),
               height - bottom - (s["renown"] - low + (span - high + low) / 2) / span * (height - top - bottom)) for s in found]
    names = [", ".join(SHORT.get(p, p.upper() if p == "gog" else p.title()) for p in s["platforms"]) for s in found]
    # The sky behind: faint stars, the same at each build.
    far = random.Random(game["qid"] + size)
    out = [f'<circle class="c-far" cx="{far.uniform(8, width - 8):.0f}" cy="{far.uniform(8, height - 44):.0f}" r="{far.uniform(.5, 1.3):.1f}"/>'
           for _ in range(70 if size == "wide" else 38)]
    # The years, a line each at its first of January, as many as their words leave room for.
    years = range(first.year + (first > date(first.year, 1, 1)), last.year + 1)
    every = next((n for n in (1, 2, 5, 10) if len(years) / n * 52 <= width - left - right), 10)
    for year in years[::every]:
        x = left + (date(year, 1, 1) - first).days / days * (width - left - right)
        out.append(f'<path class="c-year" d="M{x:.1f} 16V{height - 38}"/><text class="c-when" x="{x:.1f}" y="{height - 16}">{year}</text>')
    out.append('<path class="c-line" pathLength="1" d="M' + "L".join(f"{x:.1f} {y:.1f}" for x, y in points) + '"/>')
    for i, ((x, y), (tx, ty, anchor), name) in enumerate(zip(points, place(points, names, width, height), names)):
        lit = " c-best" if found[i]["renown"] == high else ""
        out.append(f'<g class="c-star{lit}"><circle class="c-halo" cx="{x:.1f}" cy="{y:.1f}" r="{20 if lit else 14}"/>'
                   f'<circle class="c-core" cx="{x:.1f}" cy="{y:.1f}" r="{3 + found[i]["renown"] / 22:.1f}"/>'
                   f'<text class="c-name c-{anchor}" x="{tx:.1f}" y="{ty:.1f}">{html.escape(name)}</text></g>')
    return f'<svg class="c-{size}" viewBox="0 0 {width} {height}" aria-hidden="true">{"".join(out)}</svg>'


def constellations(found: list, catalog: dict, base: str, names: dict, day) -> str:
    """The games' names, then a panel each: its constellation and the same in words. The first shows; site.js makes
    the names tabs, which without it lead to each game's sheet."""
    tabs, panels = [], []
    for i, game in enumerate(found):
        sheet = f'{base}explore/#game/{game["qid"]}'
        name = html.escape(game["name"])
        tabs.append(f'<a href="{sheet}" data-panel="sky-{game["qid"]}">{name}</a>')
        best = max(s["renown"] for s in game["stars"])
        rows = "".join(
            f'<tr{" class=c-top" if s["renown"] == best else ""}><th scope="row">{", ".join(html.escape(LONG.get(p, names.get(p, p))) for p in s["platforms"])}</th>'
            f'<td><time datetime="{s["day"].isoformat()}">{day(s["day"].isoformat())}</time></td><td class="num">{s["renown"]}</td></tr>'
            for s in game["stars"])
        panels.append(
            f'      <div class="constellation" id="sky-{game["qid"]}"{"" if i == 0 else " hidden"}>\n'
            f'        <div class="chart">{drawing(game, "wide")}{drawing(game, "small")}</div>\n'
            f'        <div class="chart-words"><h3>{name}</h3>\n        <table><thead><tr><th scope="col">{catalog["status_platform"]}</th>'
            f'<th scope="col">{catalog["x_release"]}</th><th scope="col" class="num">{catalog["x_score"]}</th></tr></thead><tbody>{rows}</tbody></table>\n'
            f'        <p><a href="{sheet}">{catalog["stars_open"]}</a></p></div>\n      </div>')
    return f'<div class="choices" data-label="{html.escape(catalog["stars_title"], quote=True)}">{"".join(tabs)}</div>\n' + "\n".join(panels)


def trend_list(rows: list, base: str, names: dict, percent) -> str:
    """The week's games, the first the most: a name, its platform, how much more it is read."""
    return '<ol class="trends">' + "".join(
        f'<li><a href="{base}explore/#{row[0]}/game/{html.escape(str(row[1]), quote=True)}"><strong>{html.escape(row[2])}</strong>'
        f'<span>{html.escape(LONG.get(row[0], names.get(row[0], row[0])))}</span></a><b>+{percent(row[4] / 100)}</b></li>' for row in rows) + "</ol>"


def directory(groups: list, base: str, names: dict, all_games: str, lit: dict, number) -> str:
    """The platforms by family, [(id, title, [(platform, page in the explorer, games or None)])], each a way into the
    explorer, with its games once the data is there; first all the family's, each game once (`lit`: tools/sky.py, tally()).
    On a phone, each family opens its own (boreale-site's `fold`)."""
    out = []
    for family, title, found in groups:
        whole = lit.get(f"family:{family}")
        rows = ([(all_games, f"#all/home?family={family}", whole)] if whole and len(found) > 1 else []) + [(names[p], page, n) for p, page, n in found]
        links = "".join(f'<li><a href="{base}explore/{page}">{html.escape(name)}' + (f" <small>{number(n)}</small>" if n is not None else "") + "</a></li>"
                        for name, page, n in rows)
        if links:
            out.append((html.escape(title), f"<ul>{links}</ul>"))
    return '<dl class="rows fold families">' + "".join(f"<div><dt>{t}</dt><dd>{d}</dd></div>" for t, d in out) + "</dl>"


# ---- The place (docs/design.md of boreale-site): an observatory on the shore, its telescope on a constellation
# that draws the folded map of Atlas's mark, the pole star on it.

def observatory() -> str:
    """The home page's drawing, in the scene's coordinates and landscape.css's classes."""
    # The map's corners and folds as the mark has them, then to the sky.
    corners = [(70, 88), (104, 76), (152, 92), (186, 80), (186, 172), (152, 184), (104, 168), (70, 180)]
    at = [(690 + (x - 70) * 2.0, 258 + (y - 76) * 1.3) for x, y in corners]
    dot = lambda x, y, r, more="": f'<circle class="a-star{more}" cx="{x:.0f}" cy="{y:.0f}" r="{r}"/>'  # noqa: E731
    line = ("M" + "L".join(f"{x:.0f} {y:.0f}" for x, y in at) + "Z"
            + "".join(f"M{at[a][0]:.0f} {at[a][1]:.0f}L{at[b][0]:.0f} {at[b][1]:.0f}" for a, b in ((1, 6), (2, 5))))
    cx, cy = 690 + 58 * 2.0, 258 + 47 * 1.3
    pole = f"M{cx} {cy - 19}L{cx + 4.5} {cy - 4.5}L{cx + 19} {cy}L{cx + 4.5} {cy + 4.5}L{cx} {cy + 19}L{cx - 4.5} {cy + 4.5}L{cx - 19} {cy}L{cx - 4.5} {cy - 4.5}Z"
    sky = (f'<path class="a-link" d="{line}"/>' + "".join(dot(x, y, r, f" a-seen-{k}" if k < 3 else "") for k, ((x, y), r) in enumerate(zip(at, (5, 4, 6, 4.5, 5.5, 4, 5, 4))))
           + f'<path class="a-star" d="{pole}"/>')
    x, y = 588, 428   # the dome's middle, on its drum
    building = (
        landscape.glow(x + 24, y - 34, 120)
        # A wing, lower, with its windows; the drum; the dome and its rim.
        + f'<path class="s-build" d="M{x - 150} 486V450L{x - 144} 444H{x - 40}V486Z"/>'
        + "".join(f'<rect class="s-window" x="{x - 132 + k * 24}" y="456" width="13" height="15"/>' for k in range(3))
        + f'<path class="s-build" d="M{x - 58} 486V{y}H{x + 58}V486Z"/>'
        + f'<path class="s-build-2" d="M{x - 64} {y}A64 64 0 0 1 {x + 64} {y}Z"/>'
        # The opening, lit, and the telescope in it, on the map.
        # It goes from one of the map's stars to the next (site.css, .a-turn, about the dome's middle).
        + f'<g class="a-turn"><path class="s-window" d="M{x + 6} {y - 8}L{x + 17.1:.1f} {y - 61.7:.1f}A64 64 0 0 1 {x + 49.8:.1f} {y - 40.3:.1f}L{x + 20} {y - 8}Z"/>'
        + f'<path class="s-build" d="M{x + 5} {y - 12}L{x + 54} {y - 81}L{x + 68} {y - 71}L{x + 19} {y - 2}Z"/></g>'
        + f'<path class="s-build" d="M{x - 68} {y - 3}H{x + 68}V{y + 5}H{x - 68}Z"/>'
        + f'<path class="s-window" d="M{x + 22} 486V462A8 8 0 0 1 {x + 38} 462V486Z"/>')
    trees = "".join(landscape.pine(px, h) for px, h in ((330, 74), (352, 108), (381, 62), (770, 58), (792, 96), (822, 70), (1010, 48), (1034, 82), (1068, 56)))
    return trees + building + sky
