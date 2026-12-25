"""tools/sky.py: the stars and their names, from made-up games."""
import array
import base64
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "tools"))
import alike  # noqa: E402
import quality  # noqa: E402
import sift  # noqa: E402
import sky  # noqa: E402
import site_data  # noqa: E402
from test_site import put, sample  # noqa: E402


class Dates(unittest.TestCase):
    def test_a_day_a_month_a_year(self):
        self.assertEqual(sky.day_of("1970-01-02"), (1, 0))
        self.assertEqual(sky.day_of("1986-09"), ((sky.datetime.date(1986, 9, 1) - sky.EPOCH).days, 1))
        self.assertEqual(sky.day_of("1969"), (-365, 2))
        for no in ("", "1986-02-31", "9999-12-31", "0001"):
            self.assertEqual(sky.day_of(no), (sky.NO_DAY, 0))

    def test_what_a_sheet_says(self):
        self.assertEqual(sky.said({"release": 20160102, "first_release": "1986"}), ["1986", "2016-01-02"])
        self.assertEqual(sky.said({"upcoming": 20270000}), ["2027"])
        self.assertEqual(sky.said({"release": 99991231}), [])


class Sky(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.out = os.path.join(self.tmp.name, "out")
        data = os.path.join(self.tmp.name, "data")
        sample(data)
        put(data, "platforms/nes/popular.json", {"schema": 1, "generated": "2026-11-02", "games": {"Q900005": [40, 0, 0]}})
        put(data, "platforms/nes/games.json", {"schema": 1, "games": {
            "Q900005": {"name": "Owl Quest", "first_release": "1986", "genres": [["Q1", "platformer"]]},
            "Q900006": {"name": "Unranked"}}})
        site_data.build(data, self.out)
        self.data = data
        self.sky = self.read("x/sky.json")
        self.names = self.read("x/sky/0.json")["games"]

    def read(self, path):
        with open(os.path.join(self.out, path), encoding="utf-8") as f:
            return json.load(f)

    def column(self, name, kind):
        return list(array.array(kind, base64.b64decode(self.sky["stars"][name])))

    def test_every_game_once_best_known_first(self):
        self.assertEqual(self.sky["schema"], sky.SKY_SCHEMA)
        self.assertEqual(self.sky["generated"], "2026-11-02")
        # The game on two platforms is one star; its edition, the Switch game with no name and the unranked one are none.
        self.assertEqual(self.names, [["Q900001", "Amber Lantern", "s900010"], ["steam/900020", "Moss & Märchen"],
                                      ["nes/Q900005", "Owl Quest"], ["switch/0100C0C0C0C0C000", "Frost Harbor"]])
        self.assertEqual(self.column("renown", "B"), [80, 40, 40, 0])
        self.assertEqual(self.column("trend", "B"), [12, 0, 0, 0])

    def test_dates_platforms_and_genres(self):
        day = self.column("day", "h")
        self.assertEqual(day[:3], [sky.NO_DAY, sky.NO_DAY, (sky.datetime.date(1986, 1, 1) - sky.EPOCH).days])
        self.assertEqual(self.column("precision", "B"), [0, 0, 2, 0])
        self.assertEqual(day[3], (sky.datetime.date(2026, 12, 4) - sky.EPOCH).days)      # still to come
        genres = self.read("x/sky/genres.json")      # a file of their own: the first screen shows none
        self.assertEqual((genres["schema"], genres["generated"]), (sky.SKY_SCHEMA, "2026-11-02"))
        sets = {**self.sky["sets"], "genres": genres["sets"]}
        self.sky["stars"]["genres"] = genres["stars"]

        def named(kind, star):
            return {self.sky[kind][n] for n in sets[kind][self.column(kind, "H")[star]]}
        self.assertEqual(named("platforms", 0), {"steam", "switch"})
        self.assertEqual(named("genres", 2), {"platformer", "action"})                   # in the larger genre too
        self.assertEqual(named("genres", 1), set())

    def test_the_shops_of_a_sheet(self):
        self.assertEqual(sky.shops("steam", {"links": {"epic": "amber-lantern"}}), {"steam", "epic"})
        self.assertEqual(sky.shops("xbox", {"devices": ["pc"]}), {"msstore"})
        self.assertEqual(sky.shops("xbox", {"devices": ["pc", "xbox"]}), {"msstore", "xbox"})
        self.assertEqual(sky.shops("xbox", {"devices": ["pc", "xbox"], "eaplay": ["console", "pc"]}), {"msstore", "xbox", "eaplay"})
        self.assertEqual(sky.shops("xbox", {"devices": ["xbox"], "eaplay": ["console"]}), {"xbox"})      # EA Play (PC): the PC's games
        self.assertEqual(sky.shops("xbox", {}), {"xbox"})                                # data from before `devices`

    def test_how_long_the_games_take(self):
        """A file of their own, there only when a time is: the story's in a byte, and how many say so, three at most."""
        self.assertNotIn("timed", self.sky)
        self.assertFalse(os.path.exists(os.path.join(self.out, "x/sky/times.json")))
        data = os.path.join(self.tmp.name, "data")
        site_data.build(data, self.out, played={"Q900001": [270, 600, 0, 40, "amber-lantern"], "steam/900020": [0, 1200, 0, 1, ""], "nes/Q900005": [0, 0, 900, 9, ""]})
        self.sky = self.read("x/sky.json")
        self.assertEqual(self.sky["timed"], 2)
        said = {"schema": sky.SKY_SCHEMA, "generated": "2026-11-02", "after": [0, 0], "length": [27, 70], "answers": [3, 1]}
        self.assertEqual(self.read("x/sky/times.json"), said)
        self.assertEqual(sky.times([{"length": n, "answers": 1} for n in (0, 0, 9, 0, 5)], "")["after"], [2, 1])
        self.assertEqual(sky.errors(self.out), [])
        put(self.out, "x/sky/times.json", {**said, "length": [27]})
        self.assertIn("times.json", sky.errors(self.out)[0])

    def test_a_family_counts_a_game_once(self):
        got = sky.tally(self.sky, [("pc", "PC", ["steam", "gog"]), ("nintendo", "Nintendo", ["switch", "nes"]), ("sega", "Sega", ["saturn"])])
        self.assertEqual(got, {"steam": 2, "switch": 2, "nes": 1, "family:pc": 2, "family:nintendo": 3})
        both = sky.tally(self.sky, [("all", "All", ["steam", "switch", "nes"])])
        self.assertEqual(both["family:all"], self.sky["games"])

    def test_the_places(self):
        """The week's games and the ones to come carry their names, and the star each is."""
        named = self.read("x/sky/places.json")
        self.assertEqual({k: named["on"][k] for k in ("steam", "switch", "nes", "family-nintendo")}, {"steam": [1, 0], "switch": [1, 1], "nes": [0, 0], "family-nintendo": [1, 1]})
        self.assertEqual({k: v for k, v in named.items() if k != "on"}, {
            "schema": sky.SKY_SCHEMA, "generated": "2026-11-02", "series": 1,
            "week": [[0, "Q900001", "Amber Lantern", "s900010", 12]], "soon": [[3, "switch/0100C0C0C0C0C000", "Frost Harbor", ""]]})

    def test_an_older_machine_is_on_the_sheet_of_all_the_platforms(self):
        # links.json has no word of the NES: its game's id is the item.
        amber = {"name": "Amber Lantern", "first_release": "1986"}
        put(self.data, "platforms/nes/popular.json", {"schema": 1, "generated": "2026-11-02", "games": {"Q900001": [30, 0, 0], "Q900007": [20, 0, 0]}})
        put(self.data, "platforms/nes/games.json", {"schema": 1, "games": {"Q900001": amber, "Q900007": {"name": "Tin Boat"}}})
        put(self.data, "platforms/snes/popular.json", {"schema": 1, "generated": "2026-11-02", "games": {"Q900007": [20, 0, 0]}})
        put(self.data, "platforms/snes/games.json", {"schema": 1, "games": {"Q900007": {"name": "Tin Boat"}}})
        site_data.build(self.data, self.out)
        whole = self.read("x/u/0.json")
        self.assertEqual({e["p"] for e in whole["Q900001"]["platforms"]}, {"steam", "switch", "nes"})
        self.assertEqual({e["p"] for e in whole["Q900007"]["platforms"]}, {"nes", "snes"})      # and one of older machines only
        self.assertEqual(self.read("x/nes/g/0.json")["Q900001"], {"unified": True, "qid": "Q900001"})
        self.assertEqual(quality.platforms_errors(Path(self.out)), [])

    def test_a_game_is_elsewhere_by_another_entry(self):
        def made(ref, name, **home):
            return alike.Entry(ref, home or {ref[0]: ref[1]}, name, "moss")
        sheets = {"steam": {"1": {"name": "Moss"}}, "gog": {"2": {"name": "Moss Gold"}, "3": {"name": "Moss"}}, "wii": {"Q5": {}},
                  "xbox": {"4": {"name": "Moss Soundtrack", "devices": ["pc"]}}}
        group = [made(("steam", "1"), "Moss"), made(("gog", "2"), "Moss Gold"), made(("gog", "3"), "Moss"), made(("wii", "Q5"), "Moss"), made(("xbox", "4"), "Moss Soundtrack")]
        self.assertEqual(sky.elsewhere(group, sheets), [["gog", "gog", "3", "Moss"], ["wii", "wii", "Q5", "Moss"]])
        self.assertEqual(sky.elsewhere(group[:1], sheets), [])

    def test_the_first_of_a_series_leads(self):
        def star(name, trend, date="", series=()):
            return {"ref": name, "name": name, "pic": "", "trend": trend, "date": date, "series": set(series)}
        found = [star("Owl II", 40, "2026-11-02", ["owl"]), star("Owl", 90, "2026", ["owl"]), star("Moss", 400, "2027"), star("Calm", 9, "2026-11"),
                 star("Late", 0, "2026-12"), star("Past", 0, "2026-11-01"), star("Undated", 0)]
        got = sky.places(found, "2026-11-02")
        self.assertEqual([(r[2], r[4]) for r in got["week"]], [("Moss", 400), ("Owl", 90), ("Owl II", 40)])
        self.assertEqual(got["series"], 2)
        self.assertEqual([r[2] for r in got["soon"]], ["Owl II", "Moss", "Late"])        # this year's and this month's may be out

    def test_the_places_of_a_platform(self):
        """What rises on one platform, and a game out for years elsewhere that is to come there, with its day there."""
        def star(name, on, trend=0, date="", coming=None):
            return {"ref": name, "name": name, "pic": "", "trend": trend, "date": date, "series": set(), "platforms": on, "coming": coming or {}}
        found = [star("Moss", ("steam",), 400), star("Owl", ("nes", "steam"), 20), star("Port", ("steam", "switch2"), 0, "2019-03-01", {"switch2": "2026-12-04"}),
                 star("New", ("switch2",), 0, "2027", {"switch2": "2027"})]
        with mock.patch.object(sky, "WEEK", 1):
            self.assertEqual([r[2] for r in sky.places(found, "2026-11-02")["week"]], ["Moss"])
            self.assertEqual([r[2] for r in sky.places(found, "2026-11-02", {"nes"})["week"]], ["Owl"])
        self.assertEqual([r[2] for r in sky.places(found, "2026-11-02", {"steam"})["soon"]], [])
        self.assertEqual(sky.places(found, "2026-11-02", {"switch2"})["soon"], [[2, "Port", "Port", "", *sky.day_of("2026-12-04")], [3, "New", "New", ""]])
        self.assertEqual(self.read("x/on/switch.json")["soon"], self.read("x/sky/places.json")["soon"])
        self.assertEqual(self.read("x/on/family-nintendo.json")["week"], self.read("x/sky/places.json")["week"])

    def test_what_they_are_sifted_by(self):
        def star(on=(), **traits):
            return {"traits": traits, "platforms": on, "critics": 0, "atlas": 71}
        found = [star(modes={"coop", "local"}, developers={"Lone"}), star(modes={"coop"}), star(modes={"local"}), star(modes={"coop"})]
        self.assertEqual(sift.kept(found, "modes"), ["coop", "local"])
        self.assertEqual(sift.kept(found, "developers"), [])                 # one game's alone is no filter
        with tempfile.TemporaryDirectory() as folder:
            sift.build(folder, found, "2026-11-02", sky.numbered, sky.column)
            self.assertEqual(sorted(os.listdir(os.path.join(folder, "by"))), ["modes.json"])
            with open(os.path.join(folder, "by", "modes.json"), encoding="utf-8") as f:
                body = json.load(f)
            stars = array.array("H", base64.b64decode(body["stars"]))
            self.assertEqual([[body["values"][v] for v in body["sets"][n]] for n in stars], [["coop", "local"], ["coop"], ["local"], ["coop"]])
            self.assertEqual(sift.errors(Path(folder), 4), [])
            self.assertIn("4 stars, not 5", sift.errors(Path(folder), 5)[0])
            with mock.patch.object(sift, "BUDGET", 10):
                self.assertIn("more than 10", sift.errors(Path(folder), 4)[0])
            put(folder, "by/modes.json", {**body, "values": ["local", "coop"], "sets": [[0, 1], [1], [0]]})
            self.assertIn("not the most common first", sift.errors(Path(folder), 4)[0])
            put(folder, "by/modes.json", {**body, "values": ["coop", "local", "versus"]})
            self.assertIn("values no game has", sift.errors(Path(folder), 4)[0])

    def test_the_scores_the_lists_are_sorted_by(self):
        scores = self.read("x/sky/scores.json")
        self.assertEqual(scores["schema"], sift.SCHEMA)
        for name in ("critics", "atlas"):
            self.assertEqual(len(array.array("B", base64.b64decode(scores[name]))), self.sky["games"])
        # The critics alone, then with the players, then a game no one judged.
        self.assertEqual(sift.score([{"popular": [0, 0, 80]}]), 80)
        self.assertLess(sift.score([{"popular": [0, 0, 80], "igdb_rating": [60, 500]}]), 80)
        self.assertEqual(sift.score([{"popular": [90, 0, 0]}]), 0)

    def test_the_check(self):
        self.assertEqual(sky.errors(self.out), [])
        with mock.patch.object(sky, "BUDGET", 10):
            self.assertIn("more than 10", sky.errors(self.out)[0])
        put(self.out, "x/sky/0.json", {"games": self.names[:-1] + [self.names[0]]})
        self.assertIn("3 of them once", sky.errors(self.out)[0])
        self.assertIn("not the star", sky.errors(self.out)[1])
        os.remove(os.path.join(self.out, "x/sky/0.json"))
        self.assertIn("FileNotFoundError", sky.errors(self.out)[0])


if __name__ == "__main__":
    unittest.main()
