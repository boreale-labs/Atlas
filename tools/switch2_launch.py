#!/usr/bin/env python3
"""The Switch games a Switch 2 does not start as they are.

tools/switch2-launch.json is written by hand from the list of titles the console holds back (its system data
0400000000000828, `blacklist.json`), as documented in its `sources`, for the system version in `firmware`, read on
`checked`. Only an entry a second source agrees with is in it: Nintendo's own pages for a title refused, switchbrew or
the versions the eShop served for an update required. A `rule`:

- `update`: refused up to the game's version `above` (titledb's number, as in versions.json); a later one starts;
- `system`: refused up to the console's system `above`;
- `refused`: refused whatever its version.

A title that is not there is not known to start: the list changes with system updates, and between them.

tools/build.py publishes it as platforms/switch/switch2.json; the site's sheets and pages say it (on_switch2).
"""
import json
from pathlib import Path

import common

PATH = Path(__file__).with_name("switch2-launch.json")
NAME = "switch2.json"
RULES = ("update", "system", "refused")
SOURCE = "the Switch 2's list of held back titles (system data 0400000000000828), with switchbrew and Nintendo's pages"


def table() -> dict:
    """The hand-written file."""
    return json.loads(PATH.read_text(encoding="utf-8"))


def rows(doc: dict) -> dict:
    """{title id: {rule, above?}}, without the names written for the reader."""
    return {tid: {k: row[k] for k in ("rule", "above") if k in row} for tid, row in sorted(doc["games"].items())}


def body(doc: dict) -> dict:
    """platforms/switch/switch2.json."""
    return {"schema": common.SCHEMA, "platform": "switch", "generated": doc["checked"], "source": SOURCE,
            "firmware": doc["firmware"], "sources": doc["sources"], "games": rows(doc)}


def said(doc: dict) -> dict:
    """{title id: what a sheet says of it}: its rule, and of which system and day it is known."""
    return {tid: {**row, "firmware": doc["firmware"], "checked": doc["checked"]} for tid, row in rows(doc).items()}
