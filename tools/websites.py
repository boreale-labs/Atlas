"""Which of the games' official websites (Wikidata's P856, wdfacts.py) no longer answer, so that the site
links none that is dead. Wikidata keeps an address long after its site is gone.

The weekly collection asks every address (tools/collect.py websites) and keeps those that failed in
sources/websites/answers.json: {"pages": {url: {"since", "last", "checks", "gone_since"}}}, the days of its
first and last failures in a row, how many there were, and since when it has answered that there is nothing
there (404, 410, a name that does not resolve). One answer that is a page takes it out.

A single failure drops nothing: a site can be down for a day. dead() leaves a link out once it has answered
"nothing there" twice, DEAD_GONE days apart, or failed any other way DEAD_CHECKS times over DEAD_DAYS days.
A server that turns a program away (SOFT) answers, so its page is kept. It is still asked afterwards, and
comes back when it answers again. Python's standard library only.
"""
import concurrent.futures
import datetime
import ipaddress
import os
import random
import socket
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

import common

NAME = "websites/answers.json"
INPUT = "wikidata/facts-website.json"
# What a server answers a program it turns away: the page may be fine in a browser.
SOFT = {401, 403, 429, 999}
GONE = {404, 410}
DEAD_GONE = 6            # days between the first "nothing there" and the one that drops the link (a weekly run)
DEAD_CHECKS = 4          # failures in a row of any other kind that drop it
DEAD_DAYS = 21           # and the days they must span
WORKERS = 48
TIMEOUT = 10.0
# Said as a browser would read it: some servers answer an unknown program with an error.
AGENT = "Mozilla/5.0 (compatible; Atlas/1.0; +https://github.com/boreale-labs/Atlas)"
BUDGET = 80 * 60         # seconds: an address not asked by then keeps what the last run knew
TOO_MANY = 0.5           # more failures than this share of the answers: the runner's network, not the sites
ENOUGH = 100             # answers under which that share says nothing
UNRESOLVED = {socket.EAI_NONAME, getattr(socket, "EAI_NODATA", socket.EAI_NONAME)}


def linkable(url) -> bool:
    """Whether Atlas shows this address as a website."""
    return isinstance(url, str) and url.startswith(("https://", "http://")) and " " not in url and len(url) <= 300


def ascii_url(url: str) -> str:
    """The address as a request carries it (a browser does the same for accents and non-Latin names)."""
    parts = urllib.parse.urlsplit(url)
    host = parts.netloc if parts.netloc.isascii() else parts.netloc.encode("idna").decode("ascii")
    keep = "!#$%&'()*+,/:;=?@[]~-._"
    return urllib.parse.urlunsplit((parts.scheme, host, urllib.parse.quote(parts.path, safe=keep),
                                    urllib.parse.quote(parts.query, safe=keep), ""))


def private(url: str) -> bool:
    host = (urllib.parse.urlsplit(url).hostname or "").lower()
    try:
        address = ipaddress.ip_address(host)
    except ValueError:
        return host == "localhost"
    return not address.is_global


def answer(url: str, method: str) -> int:
    request = urllib.request.Request(url, method=method, headers={"User-Agent": AGENT, "Accept": "*/*"})
    try:
        with urllib.request.urlopen(request, timeout=TIMEOUT) as response:  # noqa: S310 (http and https only)
            return response.status
    except urllib.error.HTTPError as error:
        return error.code


def ask(url: str):
    """"ok", "gone" (nothing there) or "failed" for one address; None when it could not be asked."""
    try:
        if private(url):
            return None
        target = ascii_url(url)
        status = answer(target, "HEAD")
        if status >= 400:
            status = answer(target, "GET")      # some servers refuse HEAD, with any error
    except (urllib.error.URLError, OSError) as error:
        reason = getattr(error, "reason", error)
        return "gone" if isinstance(reason, socket.gaierror) and reason.errno in UNRESOLVED else "failed"
    except Exception as error:      # noqa: BLE001 (an address the library cannot read is not a dead one)
        print(f"websites: {url}: {type(error).__name__}: {error}", file=sys.stderr)
        return None
    if status < 400 or status in SOFT:
        return "ok"
    return "gone" if status in GONE else "failed"


def noted(before, said: str, today: str):
    """An address's entry after an answer, None when it answered with a page."""
    if said == "ok":
        return None
    entry = dict(before or {"since": today, "checks": 0})
    if entry.get("last") != today:          # two runs of a day are one failure
        entry["checks"] += 1
    entry["last"] = today
    if said == "gone":
        entry.setdefault("gone_since", today)
    else:
        entry.pop("gone_since", None)
    return entry


def days(first: str, last: str) -> int:
    return (datetime.date.fromisoformat(last) - datetime.date.fromisoformat(first)).days


def is_dead(entry) -> bool:
    try:
        if entry.get("gone_since") and days(entry["gone_since"], entry["last"]) >= DEAD_GONE:
            return True
        return entry["checks"] >= DEAD_CHECKS and days(entry["since"], entry["last"]) >= DEAD_DAYS
    except (AttributeError, KeyError, TypeError, ValueError):
        return False


def dead(src) -> set:
    """The addresses the site links no more; `src(name)` reads sources/<name>."""
    return {url for url, entry in (src(NAME).get("pages") or {}).items() if is_dead(entry)}


def check(urls, known, today: str, ask_one=ask, budget=BUDGET):
    """(the entries after asking `urls`, how many answered, how many of those failed). The addresses that
    failed last time are asked first, so that a run short of time still settles them."""
    urls = sorted(set(urls))
    random.Random(today).shuffle(urls)
    urls.sort(key=lambda u: u not in known)
    end = time.monotonic() + budget

    def one(url):
        return ask_one(url) if time.monotonic() < end else None

    entries, answered, failed = {}, 0, 0
    with concurrent.futures.ThreadPoolExecutor(max_workers=WORKERS) as pool:
        for url, said in zip(urls, pool.map(one, urls)):
            if said is None:
                entry = known.get(url)
            else:
                answered += 1
                failed += said != "ok"
                entry = noted(known.get(url), said, today)
            if entry:
                entries[url] = entry
    return dict(sorted(entries.items())), answered, failed


def collect(out_dir, previous_dir, fresh, today, report, ask_one=ask):
    """sources/websites/answers.json, from this run's addresses (else the last run's) and the last run's answers."""
    src = common.reader(*fresh, previous_dir)
    urls = [r["v"] for r in src(INPUT).get("rows") or [] if isinstance(r, dict) and linkable(r.get("v"))]
    if not urls:
        print("websites: no addresses, the last run's answers are kept", file=sys.stderr)
        return
    last = common.reader(previous_dir)(NAME)
    known = last.get("pages") or {}
    entries, answered, failed = check(urls, known, today.isoformat(), ask_one)
    if answered >= ENOUGH and failed > answered * TOO_MANY:
        line = f"websites: {failed} of {answered} addresses failed: the run's network, its answers are not kept."
        print(f"::warning::{line}", file=sys.stderr)
        if os.environ.get("ALERTS"):
            with open(os.environ["ALERTS"], "a", encoding="utf-8") as f:
                f.write(line + "\n")
        return
    path = os.path.join(out_dir, common.SOURCES, NAME)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    common._dump(path, {"source_id": "websites", "generated": today.isoformat(),
                               "source": "Atlas, the answers of the games' official websites", "license": "CC0",
                               "pages": entries, "schema": common.SOURCE_SCHEMA})
    gone = sum(map(is_dead, entries.values()))
    print(f"websites: {len(set(urls))} addresses, {answered} answered, {failed} failed, {gone} dead", file=sys.stderr)
    report.append((f"{common.SOURCES}/{NAME}", len(known) or None, len(entries), False))
