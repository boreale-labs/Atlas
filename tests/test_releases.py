"""tools/releases.py: the releases week by week, from made-up games."""
import datetime
import json
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "tools"))
import game_pages  # noqa: E402
import releases  # noqa: E402

TODAY = "2026-11-04"        # a Wednesday


def star(ref, days):
    return {"ref": ref, "name": f"Game {ref}", "pic": "", "days": days}


def rows(body):
    return {releases.EPOCH + datetime.timedelta(days=day): [(row[1], [body["platforms"][k] for k in row[4]]) for row in games]
            for day, games in body["days"]}


class Releases(unittest.TestCase):
    def test_a_week_starts_on_monday(self):
        for day in ("2026-11-02", "2026-11-04", "2026-11-08"):
            self.assertEqual(releases.monday(releases.number(day)), releases.number("2026-11-02"))
        self.assertEqual(releases.monday(releases.number("2026-11-09")), releases.number("2026-11-09"))

    def test_the_day_of_a_platform(self):
        self.assertEqual(releases.own_day("steam", {"release": 20261103}), "2026-11-03")
        self.assertEqual(releases.own_day("steam", {"upcoming": 20261200}), "")          # a month is no day
        self.assertEqual(releases.own_day("switch2", {"release": 20180101}), "")         # before the machine: another's
        self.assertEqual(releases.own_day("steam", {}), "")

    def test_the_weeks_held_and_their_days(self):
        body = releases.body([star("Q1", {"steam": "2026-11-03", "gog": "2026-11-04", "switch": "2026-11-07"}),
                              star("Q2", {"ps5": "2026-11-03"}), star("Q3", {"steam": "2026-01-01"}),
                              star("Q4", {"steam": "2026-12-28"}), star("Q5", {"steam": "2027-01-04"})], TODAY)
        self.assertEqual((body["schema"], body["generated"]), (releases.RELEASES_SCHEMA, TODAY))
        self.assertEqual(body["from"], releases.number("2026-09-07"))
        self.assertEqual(body["to"], releases.number("2027-01-03"))
        # Two stores a day apart are one release; a platform days later is another. The best known first.
        self.assertEqual(rows(body), {datetime.date(2026, 11, 3): [("Q1", ["gog", "steam"]), ("Q2", ["ps5"])],
                                      datetime.date(2026, 11, 7): [("Q1", ["switch"])], datetime.date(2026, 12, 28): [("Q4", ["steam"])]})

    def test_a_crowd_to_come_is_no_day(self):
        many = [star(f"Q{n}", {"steam": "2026-12-31", "epic": "2026-12-31"} if n < 3 else {"steam": "2026-12-31"}) for n in range(game_pages.CROWD + 1)]
        # What is left of them is on Epic by a link alone, which is no release there.
        self.assertEqual(rows(releases.body(many + [star("Q900", {"ps5": "2026-12-31"})], TODAY)), {datetime.date(2026, 12, 31): [("Q900", ["ps5"])]})
        out = [star(s["ref"], {"steam": "2026-11-03"}) for s in many]
        self.assertEqual(len(rows(releases.body(out, TODAY))[datetime.date(2026, 11, 3)]), len(out))     # they did come out

    def test_the_check(self):
        with tempfile.TemporaryDirectory() as site:
            os.makedirs(os.path.join(site, "x"))

            def errors(body, refs):
                with open(os.path.join(site, "x", "releases.json"), "w", encoding="utf-8") as f:
                    json.dump(body, f)
                return releases.errors(site, refs)
            body = releases.body([star("Q1", {"steam": "2026-11-03"}), star("Q2", {"steam": "2026-11-05"})], TODAY)
            self.assertEqual(errors(body, ["Q1", "Q2"]), [])
            self.assertEqual(len(errors(body, ["Q2", "Q1"])), 2)
            body["days"].reverse()
            self.assertIn("not in order", errors(body, ["Q1", "Q2"])[0])
            body["days"][0][1][0][4] = []
            self.assertEqual(len(errors(body, ["Q1", "Q2"])), 2)


if __name__ == "__main__":
    unittest.main()
