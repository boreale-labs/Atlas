"""tools/eaplay.py: EA Play's products of the PC, tied to the console's one of the same game or to Steam's and GOG's."""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "tools"))
import eaplay  # noqa: E402
import matching  # noqa: E402
import schemas  # noqa: E402
import xbox  # noqa: E402

CONSOLE, PC, OLD, REMAKE, OLDER, ALONE, OTHER = (f"9ZZZZZZZZZZ{n}" for n in range(1, 8))


def product(pid, title, day="2020-10-23", publisher="Electronic Arts"):
    return {"ProductId": pid, "ProductKind": "Game",
            "LocalizedProperties": [{"ProductTitle": title, "PublisherName": publisher}],
            "MarketProperties": [{"OriginalReleaseDate": f"{day}T00:00:00.0000000Z"}], "Properties": {}}


PRODUCTS = {p["ProductId"]: p for p in (
    product(CONSOLE, "Amber Lantern™ Xbox Series X|S"), product(PC, "Amber Lantern™: Deluxe Edition - PC", "9998-12-30"),
    product(OLD, "Moss Road", "2008-10-20"), product(REMAKE, "Moss Road", "2023-01-27"),
    product(OLDER, "Moss Road (2008)", "2009-01-01"), product(ALONE, "Quiet Pond™ 2 Planetary Pack", "1999-01-31"),
    product(OTHER, "Amber Lantern", publisher="Tiny Owl"))}
LISTS = {CONSOLE: ["console"], PC: ["pc"], OLDER: ["pc"], ALONE: ["pc"], REMAKE: ["console", "pc"]}
KNOWN = {CONSOLE, OLD, REMAKE, OTHER}
SOURCES = {
    "wikidata/xbox.json": {"rows": [{"tid": pid, "item": f"http://www.wikidata.org/entity/Q90000{n}", "links": "3"}
                                    for n, pid in enumerate(sorted(KNOWN), 1)]},
    "msstore/products.json": {"games": PRODUCTS}, "msstore/eaplay.json": {"games": LISTS}}


def src(name):
    return SOURCES.get(name, {})


class Titles(unittest.TestCase):
    def test_keys(self):
        self.assertEqual(eaplay.keys("Sim Harbor™ 6 - PC"), ("simharbor6", "simharbor6"))
        self.assertEqual(eaplay.keys("Quiet Pond 3 (2012 Edition)"), ("quietpond32012edition", "quietpond3"))
        self.assertEqual(eaplay.keys("Sim Harbor 2000 Special Edition")[1], "simharbor2000")     # not Sim Harbor
        self.assertEqual(eaplay.keys("Moss Road 2042 Xbox Series X|S")[0], "mossroad2042")      # a number is no edition

    def test_dated(self):
        self.assertEqual(eaplay.dated("Moss Road (2008)"), ("mossroad", 2008))
        self.assertEqual(eaplay.dated("Moss Road II"), (None, 0))


class Twins(unittest.TestCase):
    def test_the_console_s_product(self):
        got = eaplay.twins(PRODUCTS, LISTS, KNOWN)
        self.assertEqual(got[PC], CONSOLE)                    # and not Tiny Owl's of that title
        self.assertNotIn(ALONE, got)

    def test_a_year_tells_two_games_of_one_title_apart(self):
        self.assertEqual(eaplay.twins(PRODUCTS, LISTS, KNOWN)[OLDER], OLD)

    def test_one_entry_a_game(self):
        rows, known = xbox.known_of(src)
        _, games = xbox.store_games(src, rows, known)
        self.assertEqual(sorted(games), sorted([CONSOLE, OLD, REMAKE, ALONE, OTHER]))
        self.assertEqual((games[CONSOLE]["eaplay"], games[CONSOLE]["devices"]), (["console", "pc"], ["pc", "xbox"]))
        self.assertEqual((games[ALONE]["eaplay"], games[ALONE]["devices"]), (["pc"], ["pc"]))
        self.assertEqual(games[OLD]["eaplay"], ["pc"])
        self.assertNotIn("eaplay", games[OTHER])
        self.assertEqual(schemas.errors({"schema": 1, "platform": "xbox", "generated": "2026-12-25", "source": "x", "games": games},
                                        schemas.KINDS["games"]), [])


class Tie(unittest.TestCase):
    def tied(self, steam, games=None):
        games, inferred = games or {"Q1": {"steam": ["900010"]}}, {}
        n = eaplay.tie(games, inferred, {"steam": steam}, PRODUCTS, LISTS, KNOWN)
        return n, games, inferred

    def test_a_group_of_steam_s(self):
        n, games, inferred = self.tied([("900010", "Quiet Pond 2", 2024, {"electronic"})])
        self.assertEqual((n, games["Q1"]["xbox"]), (1, [ALONE]))
        self.assertEqual(inferred["Q1"]["xbox"]["by"], "title+maker+edition")

    def test_a_game_no_source_ties_yet(self):
        n, games, _ = self.tied([("900011", "Quiet Pond 2", 2024, {"electronic"})])
        self.assertEqual((n, [g for g in games.values() if "xbox" in g]), (1, [{"steam": ["900011"], "xbox": [ALONE]}]))

    def test_none_in_doubt(self):
        self.assertEqual(self.tied([("900010", "Quiet Pond 2", 2024, {"tiny"})])[0], 0)                      # another's
        self.assertEqual(self.tied([(i, "Quiet Pond 2", 2024, {"electronic"}) for i in ("900010", "900011")])[0], 0)
        self.assertEqual(self.tied([("900010", "Quiet Pond 2", 2024, {"electronic"})], {"Q1": {"steam": ["900010"], "xbox": [OTHER]}})[0], 0)

    def test_the_titles_step_leaves_them_alone(self):
        ids = [i for i, *_ in matching.catalogs(src, {})["xbox"]]
        self.assertEqual(sorted(ids), sorted(KNOWN))


if __name__ == "__main__":
    unittest.main()
