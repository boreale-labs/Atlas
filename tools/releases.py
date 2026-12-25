"""The releases week by week, for the explorer (#all/releases) and the site's news/ and its feed (tools/news.py):

x/releases.json (RELEASES_SCHEMA, `schema`): the games that came out in the last BACK weeks, this week, and those to
come in the next AHEAD, by day.
    generated   the data's day
    from, to    the first and the last day held (days since 1970-01-01): whole weeks, from a Monday to a Sunday
    platforms   the platforms' and the shops' ids (as in x/sky.json)
    days        [[day, [[star, ref, name, picture, [numbers in `platforms`]], …]], …]: the days that have some, in
                order; a day's games the best known first. `star`, `ref` and `picture` as in x/sky.json's files

A day is a platform's own, known to the day: a game out elsewhere for years is there the week it reaches a new
platform. Stores a day apart (SAME days) are one release, at its first day.
"""
import datetime
import json
import os
from collections import Counter

import game_pages

RELEASES_SCHEMA = 1
BACK, AHEAD = 8, 8      # weeks before and after this one
SAME = 1                # days between two stores' dates of one release, at most
EPOCH = datetime.date(1970, 1, 1)
# Where a game is by a link or a subscription alone: a row has them for the filters, no text says it came out there.
SILENT = {"epic", "eaplay"}


def monday(day: int) -> int:
    """The Monday of a day's week, both as days since EPOCH (a Thursday)."""
    return day - (day + 3) % 7


def number(day: str) -> int:
    return (datetime.date.fromisoformat(day) - EPOCH).days


def own_day(platform: str, sheet: dict) -> str:
    """A sheet's day on its platform, "" when none is known to the day."""
    n = game_pages.day_on({"p": platform, **sheet})
    try:
        return datetime.date(n // 10000, n // 100 % 100, n % 100).isoformat() if n else ""
    except ValueError:
        return ""


def grouped(days: dict) -> list:
    """[(day, places)] of {place: day}: the places SAME days or less after a release's first are of that one."""
    out = []
    for day, place in sorted((day, place) for place, day in days.items()):
        if out and day - out[-1][0] <= SAME:
            out[-1][1].append(place)
        else:
            out.append((day, [place]))
    return out


def body(found: list, generated: str) -> dict:
    """x/releases.json of sky.stars()."""
    today = number(generated)
    start = monday(today) - 7 * BACK
    end = monday(today) + 7 * AHEAD + 6
    rows, crowd = [], Counter()
    for i, star in enumerate(found):
        days = {place: n for place, day in star["days"].items() if start <= (n := number(day)) <= end}
        crowd.update((place, day) for place, day in days.items() if day > today)
        if days:
            rows.append((i, star, days))
    by_day, names = {}, set()
    for i, star, days in rows:
        # A store writes "this quarter" as its last day: a crowd on one day to come is no release day.
        for day, places in grouped({p: d for p, d in days.items() if crowd[p, d] <= game_pages.CROWD}):
            if SILENT.issuperset(places):
                continue
            by_day.setdefault(day, []).append([i, star["ref"], star["name"], star["pic"], sorted(places)])
            names.update(places)
    platforms = sorted(names)
    at = {name: k for k, name in enumerate(platforms)}
    return {"schema": RELEASES_SCHEMA, "generated": generated, "from": start, "to": end, "platforms": platforms,
            "days": [[day, [[*row[:4], [at[p] for p in row[4]]] for row in by_day[day]]] for day in sorted(by_day)]}


def errors(site, refs: list) -> list:
    """What is wrong with a built site's x/releases.json. `refs`: the stars', in their order (sky.errors())."""
    with open(os.path.join(site, "x", "releases.json"), encoding="utf-8") as f:
        made = json.load(f)
    days, out = [day for day, _ in made["days"]], []
    if days != sorted(set(days)) or any(not made["from"] <= day <= made["to"] for day in days) or made["from"] != monday(made["from"]):
        out.append("x/releases.json: its days are not in order, or not in its weeks")
    for day, rows in made["days"]:
        if any(refs[i:i + 1] != [ref] for i, ref, *_ in rows):
            out.append(f"x/releases.json: a game of day {day} that is not the star it says")
        if not rows or len({row[0] for row in rows}) != len(rows) or any(not row[2] or not row[4] for row in rows):
            out.append(f"x/releases.json: day {day} has no game, one twice, or one with no name or platform")
    return out
