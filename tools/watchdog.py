#!/usr/bin/env python3
"""A run that never happened leaves no failed job to alert on (the daily of
2026-12-01 did not start): this reads the data branch's report.json, which
every daily and build run writes, and says when its day is behind.

The daily runs at 06:41 UTC and the watchdog at 10:00, so by then
`generated` is today's date; yesterday's or older means today's run did not
come (the report is a date, not a time: a day behind is 27 hours or more,
so waiting 36 hours would only say it a day late). A run still going (RUNNING=1,
the workflow asked GitHub) is not late. A report that is missing or of another schema
reads as none, and is said too.

Writes the lines in the file ALERTS (what tools/alert.sh then says on GitHub as
an issue labelled data-alert) and prints them; nothing wrong: writes nothing.

Usage: tools/watchdog.py <report.json> [YYYY-MM-DD]   (env ALERTS: the file; RUNNING=1)
"""
import datetime
import os
import sys

import common
from report import read


def problems(report, today, running=False):
    """The lines to say about a report (a dict, {} when none) on the day `today`."""
    if not report:
        return ["`report.json` is missing or of another schema than %d: the last run cannot be told." % common.REPORT_SCHEMA]
    try:
        day = datetime.date.fromisoformat(report.get("generated") or "")
    except ValueError:
        return ["`report.json` has no valid `generated` day: the last run cannot be told."]
    late = (today - day).days
    if late < 1 or running:
        return []
    return ["The last run (%s) was on %s, %d day%s ago: today's daily run did not come."
            % (report.get("run") or "?", day.isoformat(), late, "" if late == 1 else "s")]


def main(argv):
    today = datetime.date.fromisoformat(argv[2]) if len(argv) > 2 else datetime.datetime.now(datetime.timezone.utc).date()
    lines = problems(read(argv[1], common.REPORT_SCHEMA), today, os.environ.get("RUNNING") == "1")
    for line in lines:
        print(line)
    if lines and os.environ.get("ALERTS"):
        with open(os.environ["ALERTS"], "a", encoding="utf-8") as f:
            f.write("".join(line + "\n" for line in lines))


if __name__ == "__main__":
    main(sys.argv)
