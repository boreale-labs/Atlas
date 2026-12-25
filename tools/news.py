#!/usr/bin/env python3
"""The releases of the week, for the site: x/releases.json (tools/releases.py) as a page (news/) and an Atom feed
(news/feed.xml) in each language.

The page has this week and the next one, day by day; the explorer's screen (#all/releases) has the other weeks and
the filters. The feed has an entry a day for the last FEED_DAYS days that had a release, each with an id that stays.

FEED_SCHEMA is the feed's format as the site makes it (the generator's `version` in the feed): the entry ids, the
title and the content's markup. It moves up only when one of them changes meaning (2: an entry is a day's releases;
it was a platform's changes since the last run).
"""
import datetime
import html
from pathlib import Path
from urllib.parse import quote
from xml.sax.saxutils import escape

import releases
import site_data

FEED_SCHEMA = 2
FEED_DAYS = 7
DAY_LIST = 12      # games the page names a day, the best known; a feed entry has them all


def iso(day: int) -> str:
    return (releases.EPOCH + datetime.timedelta(days=day)).isoformat()


def load(out_dir, names: dict) -> dict:
    """{"generated": day, "weeks": [(its Monday, [(day, games)]), …], "last": [(day, games)]} of a built site's
    releases: this week and the next, and the last FEED_DAYS days, the newest first. A game is (name, the end of its
    address, whether that is in the language's folder, its platforms' names). {} when there is none to read."""
    body = site_data.read(str(Path(out_dir, "x", "releases.json")))
    if not body:
        return {}
    said = [None if p in releases.SILENT else names.get(p, p) for p in body["platforms"]]

    def game(row):
        _, ref, name, _, on = row
        page = ref.rpartition("/")[2]
        if Path(out_dir, "g", page, "index.html").is_file():
            where = (f"g/{page}/", False)
        else:
            kind, _, gid = ref.rpartition("/")
            where = (f"explore/#{f'{quote(kind)}/' if kind else ''}game/{quote(gid)}", True)
        # The Microsoft Store's Xbox is not said beside the console the game is on (explore/platforms.js, namedOn()).
        console = any(body["platforms"][k] in ("xboxone", "xboxseries") for k in on)
        return (name, *where, [said[k] for k in on if said[k] and not (console and body["platforms"][k] == "xbox")])
    today = releases.number(body["generated"])
    first = releases.monday(today)
    days = [(day, [game(row) for row in rows]) for day, rows in body["days"] if today - FEED_DAYS < day < first + 14]
    return {"generated": body["generated"], "last": [d for d in reversed(days) if d[0] <= today],
            "weeks": [(start, [d for d in days if start <= d[0] < start + 7]) for start in (first, first + 7)]}


def games_list(games: list, root: str, language_folder: str, rest: str = "") -> str:
    """The <ul> of a day's games, each with its platforms; `rest`: the HTML of a last line."""
    items = [f'<li><a href="{html.escape(root + (language_folder if own else "") + end, quote=True)}">{html.escape(name)}</a>'
             + (f' <span class="on">{html.escape(", ".join(on))}</span>' if on else "") + "</li>" for name, end, own, on in games]
    return "<ul>" + "".join(items + ([f'<li class="rest">{rest}</li>'] if rest else [])) + "</ul>"


def feed(news: dict, catalog: dict, site_url: str, language_folder: str, hreflang: str, host: str, day_text, updated: str) -> str:
    """The Atom feed of a language: an entry a day with a release, its id fixed by the day. `day_text(day)`: a
    YYYY-MM-DD as the language writes it."""
    base = site_url + language_folder
    head = [
        '<?xml version="1.0" encoding="utf-8"?>',
        f'<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="{escape(hreflang)}">',
        f'  <title>{escape(catalog["title_news"])}</title>',
        f'  <subtitle>{escape(catalog["description_news"])}</subtitle>',
        f'  <id>{escape(base)}news/</id>',
        f'  <link rel="self" type="application/atom+xml" href="{escape(base)}news/feed.xml"/>',
        f'  <link rel="alternate" type="text/html" href="{escape(base)}news/"/>',
        f'  <updated>{news.get("generated") or updated}T00:00:00Z</updated>',
        f'  <generator uri="https://github.com/boreale-labs/Atlas" version="{FEED_SCHEMA}">Atlas</generator>']
    for number, games in news.get("last") or []:
        day = iso(number)
        head += ["  <entry>",
                 f'    <title>{escape(catalog["news_day"].replace("{date}", day_text(day)).replace("{n}", str(len(games))))}</title>',
                 f'    <id>tag:{escape(host)},{day}:releases</id>',
                 f'    <link rel="alternate" type="text/html" href="{escape(base)}explore/#all/releases?week={day}"/>',
                 f'    <updated>{day}T00:00:00Z</updated>',
                 f'    <content type="html">{escape(games_list(games, site_url, language_folder))}</content>',
                 "  </entry>"]
    head.append("</feed>")
    return "\n".join(head) + "\n"
