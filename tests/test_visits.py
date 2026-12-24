import contextlib
import datetime
import io
import json
import os
import sys
import tempfile
import unittest
import urllib.error
from unittest import mock

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "tools"))

import collect  # noqa: E402
import common  # noqa: E402
import schemas  # noqa: E402
import trends  # noqa: E402
import visits  # noqa: E402

TODAY = datetime.date(2026, 12, 24)


def day(back):
    return (TODAY - datetime.timedelta(days=back)).isoformat()


def history(week, base, **more):
    """A game's visits on the days of the last week (the newest first), then before."""
    return {day(i): {"total": 1000, "games": {"7": n, "8": 1}, **more} for i, n in [*enumerate(week), *enumerate(base, 7)]}


class Counted(unittest.TestCase):
    def test_the_smallest_share_is_one_visit(self):
        records = [{"game_id": g, "popularity_type": 1, "value": n / 440000} for g, n in ((1, 1), (2, 3), (3, 281))]
        records.append({"game_id": 4, "popularity_type": 2, "value": 1e-9})       # another popularity
        self.assertEqual(visits.counted(records), {"total": 440000, "games": {"1": 1, "2": 3, "3": 281}})
        self.assertIsNone(visits.counted([]))


class Measure(unittest.TestCase):
    def rise(self, week, base, **more):
        return visits.measure(history(week, base, **more), {7: ["Q7"], 8: ["Q8"]}, TODAY).get("Q7")

    def test_a_rise(self):
        self.assertEqual(self.rise([40] * 7, [20] * 28), 100)

    def test_a_few_visits_say_nothing(self):
        self.assertIsNone(self.rise([14] * 7, [5] * 28))
        self.assertIsNone(self.rise([100] * 7, [3] * 28))

    def test_one_day_alone_is_no_rise(self):
        self.assertEqual(self.rise([400] + [20] * 6, [20] * 28), 0)
        self.assertEqual(self.rise([400, 18], [20] * 28), 0)
        self.assertEqual(self.rise([60, 60], [20] * 28), 200)

    def test_not_enough_days(self):
        self.assertIsNone(self.rise([200], [100] * 28))
        self.assertIsNone(self.rise([200] * 7, [100] * 2))

    def test_a_game_the_archive_did_not_ask_for_is_not_known(self):
        self.assertIsNone(self.rise([200] * 7, [100] * 4, asked=[8]))
        self.assertEqual(self.rise([200] * 7, [100] * 4, asked=[7]), 100)

    def test_a_busier_day_of_all_igdb_is_not_a_rise(self):
        days = {**history([], [20] * 28), **{day(i): {"total": 2000, "games": {"7": 40}} for i in range(7)}}
        self.assertEqual(visits.measure(days, {7: ["Q7"]}, TODAY), {"Q7": 0})


class Joined(unittest.TestCase):
    ONE = {"trend": 100, "views": [2000, 1000], "langs": [["en", 100]], "peak": "2026-12-20"}

    def test_each_source_has_one_voice(self):
        self.assertEqual(visits.joined({"Q1": self.ONE}, {"Q1": 300})["Q1"]["trend"], 183)      # the root of 2 x 4, less one
        self.assertEqual(visits.joined({"Q1": self.ONE}, {"Q1": -50})["Q1"]["trend"], 0)        # twice as much, half as much

    def test_a_source_that_does_not_know_the_game_changes_nothing(self):
        self.assertEqual(visits.joined({"Q1": self.ONE}, {}), {"Q1": self.ONE})
        self.assertEqual(visits.joined({"Q1": {"trend": 0}}, {"Q1": 80, "Q2": 40}),
                         {"Q1": {"trend": 80, "igdb": 80}, "Q2": {"trend": 40, "igdb": 40}})

    def test_a_burst_on_wikipedia_is_a_voice_for_no_rise(self):
        self.assertEqual(visits.joined({"Q1": {"trend": 0, "spike": True}}, {"Q1": 300})["Q1"]["trend"], 100)


class History(unittest.TestCase):
    def test_kept_within_the_window(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = os.path.join(tmp, "visits")
            self.assertEqual(visits.load(folder), {})
            visits.save(folder, {day(40): {"total": 1, "games": {}}, day(1): {"total": 2, "games": {}}}, TODAY)
            self.assertEqual(visits.load(folder), {day(1): {"total": 2, "games": {}}})
            with open(os.path.join(folder, visits.NAME), "w", encoding="utf-8") as f:
                json.dump({"schema": common.SOURCE_SCHEMA + 1, "days": {day(1): {}}}, f)
            self.assertEqual(visits.load(folder), {})

    def test_the_archives_mondays(self):
        def fetch(url):
            if "2026-12-14" in url:
                raise urllib.error.HTTPError(url, 500, "no", {}, None)
            return {"items": [{"game_id": 7, "popularity_type": 1, "value": 0.5}, {"game_id": 9, "popularity_type": 2, "value": 0.1}]}
        with contextlib.redirect_stderr(io.StringIO()):
            found = visits.archived(TODAY, fetch)
        self.assertEqual(sorted(found), ["2026-11-23", "2026-11-30", "2026-12-07", "2026-12-21"])
        self.assertEqual(found["2026-12-21"], {"total": 2, "games": {"7": 1}, "asked": [7, 9]})


class Client:
    def __init__(self):
        self.asked = []

    def query(self, endpoint, text):
        self.asked.append((endpoint, text))
        return [{"game_id": 7, "popularity_type": 1, "value": 0.06}, {"game_id": 8, "popularity_type": 1, "value": 0.001}]


class Run(unittest.TestCase):
    """The collection, then the trends made from it."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.last, self.out, self.folder = (os.path.join(self.tmp.name, n) for n in ("last", "out", "visits"))
        for name, body in {
                "platforms/nes/games.json": {"schema": common.SCHEMA, "games": {"Q5": {"name": "Owl Quest"}}},
                "platforms/nes/popular.json": {"schema": common.SCHEMA, "platform": "nes", "games": {"Q5": [40, 0, 0]}},
                "sources/igdb/others.json": {"schema": common.SOURCE_SCHEMA, "items": [{"id": 7, "slug": "owl-quest"}]},
                "sources/wikidata/others-igdb.json": {"schema": common.SOURCE_SCHEMA, "rows": [{"tid": "http://www.wikidata.org/entity/Q5", "slug": "owl-quest"}]},
        }.items():
            path = os.path.join(self.last, name)
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, "w", encoding="utf-8") as f:
                json.dump(body, f)
        visits.save(self.folder, history([], [20] * 28), TODAY)
        visits.save(self.folder, {**visits.load(self.folder), **{day(i): {"total": 1000, "games": {"7": 60}} for i in range(1, 7)}}, TODAY)

    def collect(self, client):
        with mock.patch.dict(os.environ, {"HISTORY": self.folder}), contextlib.redirect_stderr(io.StringIO()):
            collect.collect_visits(self.out, self.last, [self.out], TODAY, [], client, fetch=None)

    def test_only_the_rise_is_published(self):
        client = Client()
        self.collect(client)
        self.assertEqual(client.asked, [("popularity_primitives", visits.query([7]))])
        with open(os.path.join(self.out, "sources/igdb/visits.json"), encoding="utf-8") as f:
            self.assertEqual(json.load(f)["games"], {"Q5": 200})
        self.assertIn(TODAY.isoformat(), visits.load(self.folder))

    def test_without_an_answer_nothing_is_written(self):
        self.collect(mock.Mock(query=lambda *a: []))
        self.assertFalse(os.path.exists(os.path.join(self.out, "sources")))

    def trending(self, generated):
        read = [d.isoformat() for d in trends.pageviews.window(TODAY - datetime.timedelta(days=1))]
        files = {"wikidata/facts-wiki.json": {"rows": [{"qid": "Q5", "lang": "en", "v": "Owl_Quest"}]},
                 "wikipedia/all.json": {"generated": TODAY.isoformat(), "end": read[-1], "read": read, "pages": {"en:Owl_Quest": [100] * 35}},
                 "igdb/visits.json": {"generated": generated, "games": {"Q5": 300}}}
        out = os.path.join(self.tmp.name, "made")
        with contextlib.redirect_stderr(io.StringIO()):
            trends.consolidate(lambda name: files.get(name, {}), out, self.last, TODAY)
        with open(os.path.join(out, "platforms/nes/trending.json"), encoding="utf-8") as f:
            return json.load(f)

    def test_the_trends_take_todays_visits(self):
        found = self.trending(TODAY.isoformat())
        # Read as usual on Wikipedia: no language nor day to say.
        self.assertEqual(found["games"], {"Q5": {"trend": 100, "views": [700, 700], "igdb": 300, "why": []}})
        self.assertEqual(list(schemas.errors(found, schemas.KINDS["trending"])), [])

    def test_older_visits_leave_wikipedia_alone(self):
        self.assertEqual(self.trending(day(1))["games"], {})


if __name__ == "__main__":
    unittest.main()
