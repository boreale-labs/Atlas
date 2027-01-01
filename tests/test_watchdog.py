"""tools/watchdog.py: when the data branch's report.json says a run did not come."""
import datetime
import json
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "tools"))

import common  # noqa: E402
import watchdog  # noqa: E402

TODAY = datetime.date(2026, 12, 2)


def report(day, run="daily", schema=common.REPORT_SCHEMA):
    return {"schema": schema, "generated": day, "run": run}


class Watchdog(unittest.TestCase):
    def test_today_is_fine(self):
        self.assertEqual(watchdog.problems(report("2026-12-02"), TODAY), [])

    def test_a_day_behind(self):
        lines = watchdog.problems(report("2026-12-01"), TODAY)
        self.assertEqual(len(lines), 1)
        self.assertIn("2026-12-01, 1 day ago", lines[0])

    def test_days_behind_in_plural(self):
        self.assertIn("3 days ago", watchdog.problems(report("2026-11-29", "build"), TODAY)[0])

    def test_a_run_going_is_not_late(self):
        self.assertEqual(watchdog.problems(report("2026-12-01"), TODAY, running=True), [])

    def test_no_report_is_said(self):
        self.assertIn("missing", watchdog.problems({}, TODAY)[0])

    def test_no_day_is_said(self):
        self.assertIn("no valid", watchdog.problems({"schema": 2, "generated": "soon"}, TODAY)[0])

    def test_a_newer_schema_reads_as_none(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, "report.json")
            with open(path, "w") as f:
                json.dump(report("2026-12-02", schema=common.REPORT_SCHEMA + 1), f)
            self.assertIn("another schema", watchdog.problems(watchdog.read(path, common.REPORT_SCHEMA), TODAY)[0])

    def test_unknown_field_is_skipped(self):
        self.assertEqual(watchdog.problems({**report("2026-12-02"), "future": 1}, TODAY), [])

    def test_a_few_pages_gone_are_delisted_games(self):
        self.assertEqual(watchdog.pages({f"Q{n}" for n in range(watchdog.LOST_MOST)}), [])

    def test_many_pages_gone_are_said(self):
        lines = watchdog.pages({f"Q{n}" for n in range(1, watchdog.LOST_MOST + 2)})
        self.assertIn(f"{watchdog.LOST_MOST + 1} games' pages answer 404", lines[0])
        self.assertIn("Q1, Q2, ", lines[0])

    def test_main_writes_the_alerts_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, "report.json")
            alerts = os.path.join(tmp, "alerts.md")
            with open(path, "w") as f:
                json.dump(report("2026-11-30"), f)
            os.environ["ALERTS"] = alerts
            try:
                watchdog.main(["watchdog", path, "2026-12-02"])
            finally:
                del os.environ["ALERTS"]
            with open(alerts) as f:
                self.assertIn("2 days ago", f.read())


if __name__ == "__main__":
    unittest.main()
