"""How much every game was read on Wikipedia, whatever its platform, from Wikimedia's daily dumps.

tools/trends.py asks Wikimedia's API for the best known Switch and Steam games' pages, one at a time: some 7,000
pages is what its rate allows in a day. The dumps (https://dumps.wikimedia.org/other/pageview_complete/, CC0) have
every page of every wiki in one file a day, some 480 MB: read as it comes and never kept, it gives the views of all
the games' pages in the site's languages at once. A run reads the days of the window it lacks, the newest first,
while it has time (BUDGET): one a day once the window is full, a few runs to fill it the first time.

The pages are the games' own on Wikidata (sources/wikidata/facts-wiki.json), so no game is found by its name: one
called "Inside" or "Control" is never mistaken for the word.

sources/wikipedia/all.json: {"end": the window's last day, "read": [the days read], "pages": {"lang:title": [views a
day, null for a day before the page was known]}}, [] for a page nobody read.
"""
import bz2
import concurrent.futures
import datetime
import sys
import time
import urllib.parse
import urllib.request

import common

LANGS = ("en", "fr", "de", "es", "it", "ja", "nl", "pt", "ko", "ru", "zh")
DUMP = "https://dumps.wikimedia.org/other/pageview_complete/{d:%Y}/{d:%Y-%m}/pageviews-{d:%Y%m%d}-user.bz2"
WEEK = 7
BASE = 28              # days before the last week it is compared with
WINDOW = WEEK + BASE
BUDGET = 40 * 60       # seconds after which a run starts no other day
AT_ONCE = 2            # days read at the same time (the dumps allow 3 connections)
CHUNK = 1 << 20
MIN_VIEWS = 300        # views in the last week below which a trend says nothing
MIN_WEEK, MIN_BASE = 5, 14   # days read, of the last week and of the days before, for a page to count
MAX_LATE = 3           # days the newest one read may be behind before nothing is measured
SPIKE = 0.6            # share of the week's rise one day may hold: above, a burst of a day and not a trend


def pages_of(rows):
    """{"lang:title": Wikidata item} from facts-wiki.json's rows, titles as the dumps write them."""
    out = {}
    for r in rows:
        title = urllib.parse.unquote(str(r.get("v") or "")).replace(" ", "_")
        if r.get("lang") in LANGS and title and str(r.get("qid") or "")[:1] == "Q":
            out[f"{r['lang']}:{title}"] = r["qid"]
    return out


def blocks(stream):
    """The dump's text as it is decompressed, cut at line ends."""
    reader, rest = bz2.BZ2Decompressor(), b""
    while True:
        raw = stream.read(CHUNK)
        if not raw:
            break
        while raw:
            if reader.eof:       # a file made of several streams
                reader = bz2.BZ2Decompressor()
            text = rest + reader.decompress(raw)
            raw = reader.unused_data if reader.eof else b""
            cut = text.rfind(b"\n") + 1
            rest = text[cut:]
            if cut:
                yield text[:cut]
    if not reader.eof:
        raise OSError("the dump was cut short")
    if rest:
        yield rest


def views_in(stream, wanted):
    """{"lang:title": views that day} of the `wanted` pages, from a dump: "en.wikipedia Title page-id access total hours",
    a line for each way of access, without the page's id on some."""
    by_wiki = {f"{lang}.wikipedia".encode(): {} for lang in LANGS}
    for key in wanted:
        lang, title = key.split(":", 1)
        by_wiki[f"{lang}.wikipedia".encode()][title.encode()] = key
    out = {}
    for text in blocks(stream):
        # The file goes wiki by wiki: a block of one we do not read is passed over whole.
        first = text[:text.find(b" ")]
        last = text[text.rfind(b"\n", 0, -1) + 1:]
        if first not in by_wiki and last.startswith(first + b" "):
            continue
        for line in text.split(b"\n"):
            words = line.split(b" ", 2)
            titles = by_wiki.get(words[0])
            if titles is None or len(words) < 3:
                continue
            key = titles.get(words[1])
            if key is None:
                continue
            fields = words[2].split(b" ")
            if len(fields) >= 3 and fields[-2].isdigit():
                out[key] = out.get(key, 0) + int(fields[-2])
    return out


def read_day(day, wanted):
    """views_in() of a day's dump, None when it is not there, cut short or not reached."""
    request = urllib.request.Request(DUMP.format(d=day), headers={"User-Agent": common.AGENT})
    try:
        with urllib.request.urlopen(request, timeout=120) as r:
            return views_in(r, wanted)
    except (*common.NOT_READ, EOFError) as e:
        print(f"pageviews: {day}: {common.why(e)}", file=sys.stderr)
        return None


def window(end):
    return [end - datetime.timedelta(days=WINDOW - 1 - i) for i in range(WINDOW)]


def moved(previous, wanted, days):
    """The last run's file on today's window: ({page: [views a day]}, the days it had read)."""
    pages = {}
    try:
        end = datetime.date.fromisoformat(previous["end"])
        had = {datetime.date.fromisoformat(d) for d in previous["read"]}
        old = previous["pages"]
    except (KeyError, TypeError, ValueError):
        return {}, set()
    place = {d: i for i, d in enumerate(window(end))}
    had = {d for d in had if d in days and d in place}
    if not isinstance(old, dict):
        return {}, set()
    for key in wanted:
        series = old.get(key)
        if series == []:
            pages[key] = [0 if d in had else None for d in days]
        elif isinstance(series, list) and len(series) == WINDOW:
            pages[key] = [series[place[d]] if d in had else None for d in days]
    return pages, had


def collect(wanted, previous, today, read=read_day, clock=time.monotonic, budget=BUDGET, pool=None):
    """The file's {"end", "read", "pages"}: the last run's moved to today's window, and the days it lacks."""
    days = window(today - datetime.timedelta(days=1))
    pages, had = moved(previous or {}, wanted, days)
    start = clock()
    missing = [d for d in reversed(days) if d not in had]
    pool = pool or concurrent.futures.ProcessPoolExecutor
    with pool(AT_ONCE) as workers:
        while missing and clock() - start < budget:
            batch, missing = missing[:AT_ONCE], missing[AT_ONCE:]
            for day, found in zip(batch, workers.map(read, batch, [wanted] * len(batch))):
                if not found:
                    continue
                had.add(day)
                at = days.index(day)
                for key in wanted:
                    pages.setdefault(key, [None] * WINDOW)[at] = found.get(key, 0)
    print(f"pageviews: {len(had)} of {WINDOW} days read, {len(wanted)} pages", file=sys.stderr)
    return {"end": days[-1].isoformat(), "read": sorted(d.isoformat() for d in had),
            "pages": {k: [] if all(v == (0 if d in had else None) for v, d in zip(s, days)) else s
                      for k, s in sorted(pages.items())}}


def measure(found, items):
    """{Wikidata item: {"trend", "views": [last week, a usual week], "langs": [[lang, share of the rise]], "peak"}} of
    the games read enough: the last seven days against a week of the 28 before. A page counts when enough of its
    days were read (MIN_WEEK, MIN_BASE), and a rise made in one day (SPIKE) is none."""
    try:
        end = datetime.date.fromisoformat(found["end"])
        had = {datetime.date.fromisoformat(d) for d in found["read"]}
        pages = found["pages"]
    except (KeyError, TypeError, ValueError):
        return {}
    days = window(end)
    # The week ends on the newest day read, a dump that came late moving it back.
    late = next((n for n in range(MAX_LATE + 1) if end - datetime.timedelta(days=n) in had), None)
    if late is None:
        return {}
    cut = WINDOW - late
    read = [d in had for d in days]
    if sum(read[cut - WEEK:cut]) < MIN_WEEK or sum(read[:cut - WEEK]) < MIN_BASE:
        return {}
    games = {}
    for key, item in items.items():
        series = pages.get(key)
        if not isinstance(series, list) or len(series) != WINDOW:
            continue
        last, before = series[cut - WEEK:cut], [v for v in series[:cut - WEEK] if v is not None]
        known = [v for v in last if v is not None]
        if len(known) < MIN_WEEK or len(before) < MIN_BASE:
            continue
        usual = sum(before) / len(before)
        one = games.setdefault(item, {"langs": {}, "usual": 0.0, "days": [[] for _ in range(WEEK)]})
        lang = key.split(":", 1)[0]
        one["langs"][lang] = one["langs"].get(lang, 0) + sum(known) * WEEK / len(known) - usual * WEEK
        one["usual"] += usual
        for i, v in enumerate(last):
            if v is not None:
                one["days"][i].append(v)
    out = {}
    for item, one in games.items():
        per_day = [sum(d) for d in one["days"] if d]
        week, usual = sum(per_day) * WEEK / len(per_day), one["usual"] * WEEK
        if week < MIN_VIEWS or usual <= 0:
            out[item] = {"trend": 0}
            continue
        rise = max(-100, min(999, round((week - usual) * 100 / usual)))
        over = [max(0, v - one["usual"]) for v in per_day]
        if rise > 0 and sum(over) and max(over) > SPIKE * sum(over):
            out[item] = {"trend": 0, "spike": True}
            continue
        up = {lang: d for lang, d in one["langs"].items() if d > 0}
        whole = sum(up.values())
        peak = max((i for i, d in enumerate(one["days"]) if d), key=lambda i: sum(one["days"][i]))
        out[item] = {"trend": rise, "views": [round(week), round(usual)],
                     "langs": [[lang, round(d * 100 / whole)] for lang, d in sorted(up.items(), key=lambda x: -x[1]) if d * 20 >= whole],
                     "peak": days[cut - WEEK + peak].isoformat()}
    return out
