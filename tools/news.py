#!/usr/bin/env python3
"""What's new, for the site: the run's changes (changes.json, tools/changes.py)
as a page (news/) and an Atom feed (news/feed.xml) in each language.

Only the run's own changes: the data branch keeps no history, so a reader
that wants last week's keeps the feed's entries (each has a stable id, one per
platform and day). A changes.json of another schema (or none) reads as no
news, and the feed then has no entries.

FEED_SCHEMA is the feed's format as the site makes it (the generator's
`version` in the feed): the entry ids, the title and the content's markup. It
moves up only when one of them changes meaning.
"""
import html
import os
from urllib.parse import quote
from xml.sax.saxutils import escape

import site_data

FEED_SCHEMA = 1
PAGE_LIST = 12     # games of each kind the page and a feed entry name, the first ones
KINDS = ("new", "out_today", "trends")


def load(data_dir: str, names: dict) -> dict:
    """{"generated": day, "platforms": [{id, name, new: [(id, name)], out_today: [...], trends: [(id, name, before, now)],
    totals: {kind: n}}]} of data_dir's changes.json; names is {platform id: name}, whose order the platforms keep. A game
    whose name is not known yet is left out: its id says nothing to a reader. {} when there is none to read."""
    body = site_data.read(os.path.join(data_dir, "changes.json"))
    if not body or not isinstance(body.get("platforms"), dict):
        return {}
    out = []
    for pid in [p for p in names if p in body["platforms"]]:
        found = body["platforms"][pid]
        if not isinstance(found, dict):
            continue
        titles = site_data.names_of(site_data.platform_files(data_dir, pid))
        entry = {"id": pid, "name": names[pid], "totals": {}}
        for kind in ("new", "out_today"):
            ids = [g for g in found.get(kind) or [] if isinstance(g, str) and titles.get(g)]
            entry["totals"][kind] = len(ids)
            entry[kind] = [(g, titles[g]) for g in ids[:PAGE_LIST]]
        moved = [m for m in found.get("trends") or [] if isinstance(m, list) and len(m) == 3 and isinstance(m[0], str) and titles.get(m[0])]
        entry["totals"]["trends"] = len(moved)
        entry["trends"] = [(g, titles[g], a, b) for g, a, b in moved[:PAGE_LIST]]
        if any(entry["totals"].values()):
            out.append(entry)
    return {"generated": str(body.get("generated") or ""), "platforms": out}


def game_url(base: str, pid: str, gid: str) -> str:
    """The game's sheet in the explorer, under base (the site's address, with its language's folder)."""
    return f"{base}explore/#{quote(pid)}/game/{quote(gid)}"


def move(a: int, b: int, percent=lambda n: f"{n}%") -> str:
    """A trend's two measures, the older first, each with its sign: a share more or less than the weeks before."""
    return " → ".join(("+" if n > 0 else "−" if n < 0 else "") + percent(abs(n)) for n in (a, b))


def kind_list(entry: dict, kind: str, base: str, catalog: dict, number, percent=lambda n: f"{n}%") -> str:
    """The <ul> of a kind's games, with its "and N more" line, "" when there are none."""
    rows = entry[kind]
    if not rows:
        return ""
    items = []
    for row in rows:
        link = f'<a href="{html.escape(game_url(base, entry["id"], row[0]), quote=True)}">{html.escape(row[1])}</a>'
        items.append(f"<li>{link}" + (f' <span class="move">{move(row[2], row[3], percent)}</span>' if kind == "trends" else "") + "</li>")
    rest = entry["totals"][kind] - len(rows)
    if rest > 0:
        items.append(f'<li class="rest">{html.escape(catalog["news_more"].replace("{n}", number(rest)))}</li>')
    return "<ul>" + "".join(items) + "</ul>"


def feed(news: dict, catalog: dict, site_url: str, language_folder: str, hreflang: str, host: str, number, updated: str) -> str:
    """The Atom feed of a language: one entry per platform with news, its id fixed by platform and day."""
    base = site_url + language_folder
    day = news.get("generated") or updated
    stamp = f"{day}T00:00:00Z"
    head = [
        '<?xml version="1.0" encoding="utf-8"?>',
        f'<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="{escape(hreflang)}">',
        f'  <title>{escape(catalog["title_news"])}</title>',
        f'  <subtitle>{escape(catalog["description_news"])}</subtitle>',
        f'  <id>{escape(base)}news/</id>',
        f'  <link rel="self" type="application/atom+xml" href="{escape(base)}news/feed.xml"/>',
        f'  <link rel="alternate" type="text/html" href="{escape(base)}news/"/>',
        f'  <updated>{stamp}</updated>',
        f'  <generator uri="https://github.com/boreale-labs/Atlas" version="{FEED_SCHEMA}">Atlas</generator>']
    labels = {"new": catalog["news_new"], "out_today": catalog["news_out"], "trends": catalog["news_trends"]}
    for entry in news.get("platforms") or []:
        title = f'{entry["name"]} · ' + " · ".join(
            f'{labels[k]}: {number(entry["totals"][k])}' for k in KINDS if entry["totals"][k])
        body = "".join(f"<h3>{html.escape(labels[k])}</h3>" + kind_list(entry, k, base, catalog, number)
                       for k in KINDS if entry[k])
        head += ["  <entry>",
                 f'    <title>{escape(title)}</title>',
                 f'    <id>tag:{escape(host)},{escape(day)}:{escape(entry["id"])}</id>',
                 f'    <link rel="alternate" type="text/html" href="{escape(base)}news/#p-{escape(quote(entry["id"]))}"/>',
                 f'    <updated>{stamp}</updated>',
                 f'    <content type="html">{escape(body)}</content>',
                 "  </entry>"]
    head.append("</feed>")
    return "\n".join(head) + "\n"
