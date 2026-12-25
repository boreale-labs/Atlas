"""tools/playtime.py: how long a game takes, read, cleaned and kept (made-up games and times)."""
import datetime
import json
import os
import sys
import tempfile
import unittest
from unittest import mock

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "tools"))
import playtime  # noqa: E402

TODAY = datetime.date(2026, 12, 25)
H = 3600


def record(game, story=0, extras=0, whole=0, count=5, number=None):
    return {k: v for k, v in (("id", number or game), ("game_id", game), ("hastily", story), ("normally", extras), ("completely", whole), ("count", count)) if v}


FILES = {
    "igdb/games.json": {"items": [{"id": 1, "slug": "amber-lantern"}]},
    "igdb/others.json": {"items": [{"id": 2, "slug": "moss"}]},
    "igdb/external.json": {"items": [[1, "steam", "900010"], [3, "steam", "900020"], [4, "gog", "77"], [5, "gog", "77"]]},
    "wikidata/others-igdb.json": {"rows": [{"tid": "http://www.wikidata.org/entity/Q900001", "slug": "amber-lantern"}, {"tid": "http://www.wikidata.org/entity/Q900002", "slug": "moss"}]},
}


class Client:
    """IGDB, `size` records a page."""

    def __init__(self, records, size=2):
        self.records, self.size, self.asked = records, size, []

    def query(self, endpoint, text):
        self.asked.append((endpoint, text))
        if endpoint == "games":
            return [{"id": 3, "slug": "owl-quest"}]
        after = int(text.split("id > ")[1].split(";")[0])
        return [r for r in self.records if r["id"] > after][:self.size]


class Cleaned(unittest.TestCase):
    def test_minutes_and_players(self):
        self.assertEqual(playtime.clean(record(1, 4.5 * H, 10 * H, 27 * H, 37)), [270, 600, 1620, 37])
        self.assertEqual(playtime.clean(record(1, whole=12 * H, count=1)), [0, 0, 720, 1])

    def test_what_is_out_of_bounds_is_left_out(self):
        self.assertEqual(playtime.clean(record(1, 60, 2 * H)), [0, 120, 0, 5])
        self.assertEqual(playtime.clean(record(1, 8 * H, 15000 * H, 900 * H)), [480, 0, 54000, 5])
        self.assertIsNone(playtime.clean(record(1, 15000 * H)))

    def test_times_that_contradict_each_other(self):
        self.assertEqual(playtime.clean(record(1, 8 * H, 5 * H, 20 * H)), [480, 0, 1200, 5])     # the extras alone are wrong
        self.assertIsNone(playtime.clean(record(1, 8 * H, 0, 5 * H)))                             # which one is, nothing says
        self.assertIsNone(playtime.clean(record(1, 8 * H, 5 * H)))

    def test_no_time_or_nobody(self):
        self.assertIsNone(playtime.clean(record(1)))
        self.assertIsNone(playtime.clean(record(1, 8 * H, count=0)))


class Lengths(unittest.TestCase):
    def test_the_story_first_everything_never(self):
        self.assertEqual([playtime.main_time(t) for t in ([270, 600, 0, 3], [0, 600, 900, 3], [0, 0, 900, 3], None)], [270, 600, 0, 0])

    def test_a_byte(self):
        self.assertEqual([playtime.packed(m) for m in (0, 4, 94, 600, 660, 18000)], [0, 1, 9, 60, 61, 255])

    def test_bands(self):
        self.assertEqual([playtime.band(m) for m in (0, 5, 180, 184, 190, 600, 640, 1500, 3600, 3700)],
                         ["", "evening", "evening", "evening", "weekend", "weekend", "weeks", "weeks", "month", "long"])

    def test_a_game_with_no_end(self):
        for modes in (["multiplayer"], ["multiplayer", "coop", "pvp"], ["mmo"], ["battle_royale", "coop"], ["online"]):
            self.assertTrue(playtime.endless(modes), modes)
        for modes in ([], None, ["single"], ["single", "multiplayer", "pvp"], ["multiplayer", "coop"], ["local"]):
            self.assertFalse(playtime.endless(modes), modes)


class Collected(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.client = Client([record(1, 2 * H), record(2, 9 * H, count=1), record(3, 5 * H), record(4, 5 * H, count=2), record(5, 6 * H, count=8), record(6, 7 * H)])

    def collect(self, day=TODAY, client=None):
        with mock.patch("builtins.print"):
            return playtime.collect(self.tmp.name, lambda name: FILES.get(name, {}), day, client)

    def test_every_page_and_only_atlas_games(self):
        found = self.collect(client=lambda: self.client)
        self.assertEqual(found["games"], {"Q900001": [120, 0, 0, 5, "amber-lantern"], "Q900002": [540, 0, 0, 1, "moss"], "gog/77": [360, 0, 0, 8, ""],
                                          "steam/900010": [120, 0, 0, 5, "amber-lantern"], "steam/900020": [300, 0, 0, 5, "owl-quest"]})
        self.assertEqual(self.client.asked[-1][1], playtime.slug_query([3, 5]))

    def test_once_a_day(self):
        first = self.collect(client=lambda: self.client)
        self.assertEqual(self.collect(client=self.fail), first)

    def test_igdb_down_or_no_keys_the_last_table_for_a_month(self):
        first = self.collect(client=lambda: self.client)

        def down():
            raise OSError("no answer")
        for days, kept in ((1, first), (playtime.KEEP_DAYS, first), (playtime.KEEP_DAYS + 1, {})):
            for client in (None, down):
                self.assertEqual(self.collect(TODAY + datetime.timedelta(days=days), client), kept)

    def test_another_schema_or_a_broken_file_is_none(self):
        path = os.path.join(self.tmp.name, playtime.NAME)
        for text in ('{"schema": 2, "games": {"Q1": []}}', "{", "[]"):
            with open(path, "w", encoding="utf-8") as f:
                f.write(text)
            self.assertEqual(playtime.load(path), {})
        self.assertEqual(self.collect(), {})

    def test_the_time_most_players_answered_for(self):
        games = {"Q1": [60, 0, 0, 2, ""], "steam/1": [90, 0, 0, 9, ""]}
        self.assertEqual(playtime.times_of(games, ("Q1", "steam/1", "gog/1")), [90, 0, 0, 9, ""])
        self.assertIsNone(playtime.times_of(games, ("gog/1",)))

    def test_the_file_is_there_without_a_table(self):
        out = os.path.join(self.tmp.name, "a", "b.json")
        with mock.patch.dict(os.environ, {"IGDB_CLIENT_ID": "", "IGDB_CLIENT_SECRET": ""}), mock.patch("builtins.print"):
            playtime.main(["", os.path.join(self.tmp.name, "none"), self.tmp.name, out])
        with open(out, encoding="utf-8") as f:
            self.assertEqual(json.load(f), {})


if __name__ == "__main__":
    unittest.main()
