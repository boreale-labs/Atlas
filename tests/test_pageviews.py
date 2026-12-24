"""tools/pageviews.py and tools/reasons.py without the network: a small dump, the window's days, a trend's measure, why."""
import bz2
import contextlib
import datetime
import io
import json
import os
import sys
import tempfile
import unittest
from unittest import mock

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "tools"))
import collect  # noqa: E402
import common  # noqa: E402
import pageviews  # noqa: E402
import reasons  # noqa: E402
import schemas  # noqa: E402
import trends  # noqa: E402

TODAY = datetime.date(2026, 12, 24)
YESTERDAY = TODAY - datetime.timedelta(days=1)
DUMP = b"""de.wikipedia Laterne 11 desktop 5 A5
en.wikipedia Inside_(video_game) 7 desktop 40 A40
en.wikipedia Inside_(video_game) 7 mobile-web 60 B60
en.wikipedia Inside 8 desktop 900 A900
en.wikipedia Lantern_Tale mobile-app 3 C3
en.wiktionary Lantern_Tale 9 desktop 70 A70
ja.wikipedia \xe7\x81\xaf 12 desktop 21 A21
"""


class Pool:
    """A process pool's stand-in: the days read here, in turn."""

    def __init__(self, workers):
        pass

    def __enter__(self):
        return self

    def __exit__(self, *_):
        return False

    map = staticmethod(map)


def collected(wanted, previous=None, today=TODAY, read=None, **more):
    with contextlib.redirect_stderr(io.StringIO()):
        return pageviews.collect(wanted, previous, today, read=read, pool=Pool, **more)


def found_of(pages, end=YESTERDAY, read=None):
    days = pageviews.window(end)
    return {"end": end.isoformat(), "read": [d.isoformat() for d in (read or days)], "pages": pages}


class Dump(unittest.TestCase):
    WANTED = {"en:Inside_(video_game)", "en:Lantern_Tale", "ja:灯", "fr:Nobody"}

    def test_the_wanted_pages_only_every_access_added(self):
        for size in (1, 7, 1 << 20):
            with mock.patch.object(pageviews, "CHUNK", size):
                got = pageviews.views_in(io.BytesIO(bz2.compress(DUMP)), self.WANTED)
            self.assertEqual(got, {"en:Inside_(video_game)": 100, "en:Lantern_Tale": 3, "ja:灯": 21})

    def test_several_streams_and_a_last_line_without_its_end(self):
        cut = DUMP.index(b"en.wikipedia Inside 8")
        raw = bz2.compress(DUMP[:cut]) + bz2.compress(DUMP[cut:].rstrip(b"\n"))
        self.assertEqual(pageviews.views_in(io.BytesIO(raw), self.WANTED)["ja:灯"], 21)

    def test_a_dump_cut_short_is_no_day(self):
        with self.assertRaises(OSError):
            pageviews.views_in(io.BytesIO(bz2.compress(DUMP)[:-20]), self.WANTED)

    def test_the_pages_are_the_games_own(self):
        rows = [{"qid": "Q1", "p": "wiki", "lang": "en", "v": "Inside_%28video_game%29"}, {"qid": "Q2", "lang": "sv", "v": "X"},
                {"qid": "Q3", "lang": "ja", "v": "%E7%81%AF"}, {"qid": "", "lang": "en", "v": "Y"}]
        self.assertEqual(pageviews.pages_of(rows), {"en:Inside_(video_game)": "Q1", "ja:灯": "Q3"})


class Window(unittest.TestCase):
    def test_the_newest_days_first_then_only_the_ones_it_lacks(self):
        asked = []

        def read(day, wanted):
            asked.append(day)
            return {"en:A": 5}
        first = collected({"en:A", "en:B"}, read=read)
        self.assertEqual((asked[0], len(asked)), (YESTERDAY, pageviews.WINDOW))
        self.assertEqual((first["pages"]["en:A"], first["pages"]["en:B"]), ([5] * pageviews.WINDOW, []))
        asked.clear()
        later = collected({"en:A", "en:B", "en:New"}, first, TODAY + datetime.timedelta(days=2), read=read)
        self.assertEqual(sorted(asked), [TODAY, TODAY + datetime.timedelta(days=1)])
        self.assertEqual(later["pages"]["en:A"], [5] * pageviews.WINDOW)
        # A page not known on the days read before: nothing is said of them, not that nobody read it.
        self.assertEqual(later["pages"]["en:New"], [None] * (pageviews.WINDOW - 2) + [0, 0])

    def test_a_day_not_there_is_asked_again(self):
        lost = YESTERDAY
        got = collected({"en:A"}, read=lambda d, w: None if d == lost else {"en:A": 1})
        self.assertNotIn(lost.isoformat(), got["read"])
        self.assertIsNone(got["pages"]["en:A"][-1])
        asked = []
        collected({"en:A"}, got, read=lambda d, w: asked.append(d) or {"en:A": 1})
        self.assertEqual(asked, [lost])

    def test_no_other_day_once_the_time_is_spent(self):
        ticks = iter(range(0, 10_000, 100))
        got = collected({"en:A"}, read=lambda d, w: {"en:A": 1}, clock=lambda: next(ticks), budget=250)
        self.assertEqual(len(got["read"]), 2 * pageviews.AT_ONCE)

    def test_a_file_of_another_shape_starts_again(self):
        for bad in ({}, {"end": "x", "read": [], "pages": {}}, {"end": "2026-12-01", "read": ["2026-12-01"], "pages": []}):
            self.assertEqual(pageviews.moved(bad, {"en:A"}, pageviews.window(YESTERDAY)), ({}, set()))


class Measure(unittest.TestCase):
    def one(self, pages, items=None, **more):
        return pageviews.measure(found_of(pages, **more), items or {k: "Q1" for k in pages})

    def test_a_rise_with_its_languages_and_its_day(self):
        got = self.one({"en:A": [100] * 28 + [100] * 7, "ja:A": [20] * 28 + [60, 60, 60, 60, 100, 60, 60]})["Q1"]
        self.assertEqual((got["trend"], got["views"]), (38, [1160, 840]))
        self.assertEqual((got["langs"], got["peak"]), ([["ja", 100]], "2026-12-21"))

    def test_too_little_read_or_a_burst_of_a_day_is_no_trend(self):
        self.assertEqual(self.one({"en:A": [1] * 28 + [40] * 7})["Q1"], {"trend": 0})
        self.assertEqual(self.one({"en:A": [50] * 28 + [50] * 5 + [9000, 50]})["Q1"]["trend"], 0)
        self.assertGreater(self.one({"en:A": [50] * 28 + [50] * 3 + [900, 700, 500, 300]})["Q1"]["trend"], 0)

    def test_a_page_known_too_lately_does_not_count(self):
        # Its first days would read as a rise of the whole game.
        got = self.one({"en:A": [100] * 35, "fr:A": [None] * 25 + [400] * 10})["Q1"]
        self.assertEqual(got["trend"], 0)
        self.assertEqual(self.one({"en:A": [None] * 25 + [400] * 10}), {})

    def test_the_days_read_make_the_week(self):
        days = pageviews.window(YESTERDAY)
        read = days[:7] + days[14:21] + days[28:]
        series = [100 if d in read else None for d in days[:28]] + [200] * 7
        self.assertEqual(self.one({"en:A": series}, read=read)["Q1"]["trend"], 100)
        self.assertEqual(self.one({"en:A": series}, read=days[28:]), {})          # nothing to compare with
        late = [100] * 27 + [200] * 7 + [None]
        self.assertEqual(self.one({"en:A": late}, read=days[:-1])["Q1"]["trend"], 100)
        self.assertEqual(self.one({"en:A": late}, read=days[:-5]), {})            # too old to say this week

    def test_no_file(self):
        self.assertEqual(pageviews.measure({}, {"en:A": "Q1"}), {})


class Why(unittest.TestCase):
    def calendar(self):
        c = reasons.Calendar()
        games = {"1": {"name": "Lantern Tale", "release": 20261218, "series": [["Q9", "Lantern"]]},
                 "2": {"name": "Lantern Tale Zero", "release": 20101224, "series": [["Q9", "Lantern"]]},
                 "3": {"name": "Quiet Pond", "release": 20210101}}
        c.add("steam", games, {"4": [20270102, "Moss Road"]}, {"1": "Q1", "2": "Q2", "3": "Q3", "4": "Q4"}.get)
        c.add("nes", {"Q5": {"name": "Owl Quest", "first_release": "1986-12-20"}, "Q6": {"first_release": "1986"}}, {}, lambda g: g)
        return c

    def test_what_the_calendar_says(self):
        c = self.calendar()
        self.assertEqual(c.why("Q1", TODAY), [["out", 20261218, "steam"]])
        self.assertEqual(c.why("Q2", TODAY), [["series", 20261218, "steam", "1", "Lantern Tale"]])
        self.assertEqual(c.why("Q4", TODAY), [["soon", 20270102, "steam"]])
        self.assertEqual(c.why("Q5", TODAY), [["years", 40]])
        for silent in ("Q3", "Q6", "Q7"):       # a first of January, a year alone, an unknown game
            self.assertEqual(c.why(silent, datetime.date(2026, 1, 3)), [])

    def test_an_old_game_on_one_more_store_is_not_new_in_the_series(self):
        c = self.calendar()
        c.add("gog", {"9": {"name": "Lantern Tale Zero", "release": 20261220}}, {}, {"9": "Q2"}.get)
        self.assertEqual(c.why("Q1", TODAY), [["out", 20261218, "steam"]])


class EveryPlatform(unittest.TestCase):
    """The daily run's trends on a platform that had none, with trending.json, and what it leaves alone."""

    def run_with(self, generated, late=0):
        files = {"wikidata/facts-wiki.json": {"rows": [{"qid": "Q5", "lang": "en", "v": "Owl_Quest"}]},
                 "wikipedia/all.json": {"generated": generated, **found_of({"en:Owl_Quest": [100] * 28 + [300] * 7})}}
        with tempfile.TemporaryDirectory() as tmp:
            last, out = os.path.join(tmp, "last"), os.path.join(tmp, "out")
            folder = os.path.join(last, "platforms", "nes")
            os.makedirs(folder)
            for name, games in (("popular", {"Q5": [40, -7, 0], "Q6": [30, 55, 0]}), ("games", {"Q5": {"name": "Owl Quest", "first_release": "1986-12-20"}})):
                with open(os.path.join(folder, f"{name}.json"), "w", encoding="utf-8") as f:
                    json.dump({"schema": common.SCHEMA, "platform": "nes", "games": games}, f)
            with contextlib.redirect_stderr(io.StringIO()):
                trends.consolidate(lambda name: files.get(name, {}), out, last, TODAY, late)
            got = {}
            for name in ("popular", "trending"):
                path = os.path.join(out, "platforms", "nes", f"{name}.json")
                if os.path.isfile(path):
                    with open(path, encoding="utf-8") as f:
                        got[name] = json.load(f)
            return got

    def test_measured(self):
        got = self.run_with(TODAY.isoformat())
        # Q6 was not measured: last month's trend does not stand beside this week's.
        self.assertEqual(got["popular"]["games"], {"Q5": [40, 200, 0], "Q6": [30, 0, 0]})
        self.assertEqual(got["trending"]["games"], {"Q5": {"trend": 200, "views": [2100, 700], "langs": [["en", 100]],
                                                           "peak": "2026-12-17", "why": [["years", 40]]}})
        self.assertEqual(schemas.kind_of("platforms/nes/trending.json"), "trending")

    def test_views_of_another_day(self):
        self.assertEqual(self.run_with("2026-12-22"), {})
        self.assertIn("trending", self.run_with("2026-12-22", trends.LATE))      # the weekly build takes the last ones
        self.assertEqual(self.run_with("2026-12-10", trends.LATE), {})


class Collect(unittest.TestCase):
    def test_without_the_pages_nothing_is_asked(self):
        with tempfile.TemporaryDirectory() as tmp, mock.patch.object(pageviews, "collect") as asked, \
                contextlib.redirect_stderr(io.StringIO()):
            collect.collect_wikipedia("all", tmp, tmp, [tmp], TODAY, [])
        asked.assert_not_called()


if __name__ == "__main__":
    unittest.main()
