"""tools/consoles.py: the Switch 2's, Xbox One's and Xbox Series X|S's files, from Wikidata's rows, IGDB's days and
what the Microsoft Store says each product is made for (fictional games)."""
import datetime
import json
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "tools"))
import common  # noqa: E402
import consoles  # noqa: E402
import platforms  # noqa: E402
import schemas  # noqa: E402

E = "http://www.wikidata.org/entity/"
P = "http://www.wikidata.org/prop/direct/"
SWITCH2, ONE, SERIES = consoles.ITEMS
TODAY = datetime.date(2026, 10, 30)
OLD, BOTH, LAST, ONLY = "9ZZZZZZZZZZ1", "9ZZZZZZZZZZ2", "9ZZZZZZZZZZ3", "9ZZZZZZZZZZ4"
GEN8, GEN9 = "ConsoleGen8", "ConsoleGen9"


def game(qid, machine, name, links=10):
    return {"tid": E + qid, "platform": E + machine, "links": str(links), "name": name}


def date(qid, value, on):
    return {"tid": E + qid, "date": value + "T00:00:00Z", "precision": "11", "on": E + on}


def product(pid, title, day, made, runs, family="LanternWorks.Game_1"):
    return {"ProductId": pid, "ProductKind": "Game", "LocalizedProperties": [{"ProductTitle": title}],
            "MarketProperties": [{"OriginalReleaseDate": f"{day}T00:00:00Z"}],
            "Properties": {"XboxConsoleGenOptimized": made, "XboxConsoleGenCompatible": runs, "PackageFamilyName": family}}


SOURCES = {
    "wikidata/consoles.json": {"rows": [
        game("Q1", ONE, "Amber Lantern"), game("Q1", SERIES, "Amber Lantern"),       # the store: made for the Xbox One alone
        game("Q2", ONE, "Quiet Pond"), game("Q2", SERIES, "Quiet Pond"),
        game("Q3", ONE, "Moss Road"),                                                # the store: an Xbox 360 game
        game("Q4", SWITCH2, "Ember Vale"), game("Q4", ONE, "Ember Vale"),            # the store adds the Series
        game("Q5", SERIES, "Tin Harbor")]},
    "wikidata/consoles-dates.json": {"rows": [
        date("Q2", "2020-03-14", ONE), date("Q2", "2021-06-01", SERIES), date("Q4", "2025-06-05", SWITCH2),
        date("Q5", "2019-01-01", SERIES)]},                                          # before the console: not a day there
    "wikidata/xbox.json": {"rows": [{"tid": pid, "item": E + q, "links": "10"} for pid, q in
                                    ((ONLY, "Q1"), (BOTH, "Q2"), (OLD, "Q3"), (LAST, "Q4"))]},
    "wikidata/links.json": {"rows": [
        {"item": E + "Q4", "prop": P + "P11072", "v": "0400000000010000"},
        {"item": E + "Q4", "prop": P + "P11072", "v": "0100000000010000"}]},
    "msstore/products.json": {"games": {
        ONLY: product(ONLY, "Amber Lantern", "2018-02-01", [GEN8], [GEN8, GEN9]),
        BOTH: product(BOTH, "Quiet Pond", "2020-03-14", [GEN8, GEN9], [GEN8, GEN9]),
        OLD: product(OLD, "Moss Road", "2018-04-23", [GEN8], [GEN8, GEN9], "Xbox360BackwardCompatibil.MossRoad_1"),
        LAST: product(LAST, "Ember Vale", "2022-05-05", [GEN9], [GEN9])}},
}
src = lambda name: SOURCES.get(name, {})   # noqa: E731


class Consoles(unittest.TestCase):
    def setUp(self):
        self.got = consoles.machines_of(src, TODAY)

    def test_a_game_that_only_runs_there_is_not_out_there(self):
        self.assertNotIn("Q1", self.got["xboxseries"])
        self.assertEqual(self.got["xboxone"]["Q1"]["compatible"], ["xboxseries"])
        self.assertEqual(self.got["xboxone"]["Q1"]["release"], 20180201)      # made for this one alone: the store's day is its
        self.assertNotIn("Q3", self.got["xboxone"])                           # an Xbox 360's

    def test_a_game_of_both_has_a_day_on_each(self):
        self.assertEqual([self.got[p]["Q2"]["release"] for p in ("xboxone", "xboxseries")], [20200314, 20210601])
        self.assertNotIn("compatible", self.got["xboxone"]["Q2"])
        self.assertEqual(self.got["xboxseries"]["Q2"]["xbox"], [BOTH])

    def test_the_store_adds_a_console(self):
        self.assertEqual(self.got["xboxseries"]["Q4"]["release"], 20220505)
        self.assertNotIn("release", self.got["xboxone"]["Q4"])                # nothing says its day there
        early = consoles.machines_of(src, datetime.date(2022, 1, 1))
        self.assertNotIn("Q4", early["xboxseries"])                           # still to come: what the store says may change

    def test_switch_2(self):
        self.assertEqual(self.got["switch2"], {"Q4": dict(self.got["switch2"]["Q4"], release=20250605, title_ids=["0400000000010000"])})

    def test_a_day_before_the_console(self):
        self.assertNotIn("release", self.got["xboxseries"]["Q5"])

    def test_by_game(self):
        self.assertEqual(consoles.machines_by_game(src)["Q4"], ["switch2", "xboxone", "xboxseries"])

    def test_nothing_collected_yet(self):
        self.assertEqual(consoles.machines_of(lambda name: {}), {"switch2": {}, "xboxone": {}, "xboxseries": {}})

    def test_files(self):
        with tempfile.TemporaryDirectory() as out:
            consoles.consolidate(src, out, None, TODAY)
            for pid in consoles.MACHINES:
                for name in ("games", "popular", "similar", "upcoming"):
                    with open(os.path.join(out, "platforms", pid, f"{name}.json")) as f:
                        body = json.load(f)
                    self.assertEqual((body["platform"], body["schema"]), (pid, common.SCHEMA))
                    self.assertEqual(schemas.errors(body, schemas.KINDS[name]), [], (pid, name))

    def test_items(self):
        registry = platforms.registry()["platforms"]
        self.assertEqual([registry[p]["igdb"] for p in consoles.MACHINES], ["switch-2", "xboxone", "series-x-s"])
        self.assertIn(f"wd:{SWITCH2} wd:{ONE} wd:{SERIES}", consoles.query("series"))


if __name__ == "__main__":
    unittest.main()
