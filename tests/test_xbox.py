"""tools/xbox.py's parts that need no network: the store's products read, a
game's entry, the Game Pass, the scores."""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "tools"))
import xbox  # noqa: E402

A, B, C = "9ZZZZZZZZZZ1", "9ZZZZZZZZZZ2", "9ZZZZZZZZZZ3"


def product(pid, title, kind="Game", ratings=463):
    return {"ProductId": pid, "ProductKind": kind,
            "LocalizedProperties": [{"ProductTitle": title, "DeveloperName": "Lantern Works", "PublisherName": "Tiny Owl"}],
            "MarketProperties": [{"OriginalReleaseDate": "2020-10-23T00:00:00.0000000Z",
                                  "UsageData": [{"AggregateTimeSpan": "7Days", "AverageRating": 4.5, "RatingCount": 2},
                                                {"AggregateTimeSpan": "AllTime", "AverageRating": 4.2, "RatingCount": ratings}]}],
            "Properties": {"Categories": ["Action & adventure", "Platformer"]}}


class Xbox(unittest.TestCase):
    def test_big_id(self):
        self.assertEqual(xbox.big_id(" 9zzzzzzzzzz1 "), A)
        self.assertIsNone(xbox.big_id("9ZZZ"))

    def test_day_of(self):
        self.assertEqual(xbox.day_of("2026-11-19T00:00:00.0000000Z"), 20261119)
        self.assertEqual(xbox.day_of("9998-12-30T00:00:00.0000000Z"), 0)   # not dated yet
        self.assertEqual(xbox.day_of("1753-01-01T00:00:00Z"), 0)
        self.assertEqual(xbox.day_of(None), 0)

    def test_entry(self):
        self.assertEqual(xbox.entry(product(A, "Amber Lantern"), "Q900001", ["pc", "console"]), {
            "name": "Amber Lantern", "qid": "Q900001", "release": 20201023, "rating": [463, 84],
            "gamepass": ["console", "pc"], "developers": [["name:lantern works", "Lantern Works"]],
            "publishers": [["name:tiny owl", "Tiny Owl"]],
            "genres": [["genre:action & adventure", "Action & adventure"], ["genre:platformer", "Platformer"]],
            "devices": ["pc", "xbox"]})

    def test_where_it_runs(self):
        def on(platforms, gamepass=()):
            made = product(A, "Amber Lantern")
            made["Properties"]["Platforms"] = platforms
            return xbox.entry(made, None, gamepass).get("devices")
        self.assertEqual(on(["Windows.Desktop"]), ["pc"])
        self.assertEqual(on(["Windows.Xbox"]), ["xbox"])
        self.assertEqual(on(["Windows.Xbox", "Windows.Desktop"]), ["pc", "xbox"])
        self.assertEqual(on([], ["console"]), ["xbox"])            # a bundle has no package: the Game Pass says
        self.assertIsNone(on([]))                                  # neither: not said, the site keeps it an Xbox game

    def test_a_day_before_the_xbox_one_is_the_games(self):
        old = product(A, "Amber Lantern")
        old["MarketProperties"][0]["OriginalReleaseDate"] = "2008-10-28T00:00:00.0000000Z"
        got = xbox.entry(old)
        self.assertNotIn("release", got)
        self.assertEqual(got["first_release"], "2008-10-28")

    def test_the_day_of_a_page_made_again_is_not_the_games(self):
        def game(name, day, *consoles, qid="Q1"):
            return {"name": name, "qid": qid, "release": day, "consoles": list(consoles)}
        days = {"Q1": {"xboxone": 20161021, "xboxseries": 20201110}}
        cases = [
            ({A: game("Moss", 20261022, "xboxone", "xboxseries")}, [20161021]),                              # the first console it is made for
            ({A: game("Moss", 20210301, "xboxseries")}, [20201110]),                                         # that console's day only
            ({A: game("Moss", 20161101, "xboxone")}, [20161101]),                                            # the store's, a few days later
            ({A: game("Moss", 20261022)}, [20261022]),                                                       # the PC's: no console says
            ({A: game("Moss", 20161021, "xboxone"), B: game("Moss Gold Edition", 20180101, "xboxone")}, [20161021, 20180101]),      # a later edition
            ({A: game("Moss Gold Edition", 20180101, "xboxone"), B: game("Moss Deluxe Edition", 20190101, "xboxone")}, [20161021, 20190101]),
            ({A: game("Moss", 20190101, "xboxone"), B: game("Moss Gold Edition", 20180101, "xboxone")}, [20161021, 20161021]),
            ({A: game("Reed", 20261022, "xboxone", qid="Q2")}, [20261022])]
        for games, want in cases:
            with self.subTest(str(want)):
                xbox.set_days(games, days)
                self.assertEqual([g["release"] for g in games.values()], want)

    def test_generations(self):
        def made(optimized, compatible, family="LanternWorks.Game_1", *attributes):
            return xbox.generations({"Properties": {
                "XboxConsoleGenOptimized": optimized, "XboxConsoleGenCompatible": compatible, "PackageFamilyName": family,
                "Attributes": [{"Name": a} for a in attributes]}})
        one, both = ["ConsoleGen8"], ["ConsoleGen8", "ConsoleGen9"]
        self.assertEqual(made(one, both), (["xboxone"], ["xboxseries"]))
        self.assertEqual(made(both, both), (["xboxone", "xboxseries"], []))
        self.assertEqual(made(one, both, "x", "ConsoleGen9Optimized"), (["xboxone", "xboxseries"], []))
        self.assertEqual(made(one, both, "Xbox360BackwardCompatibil.Moss_1"), ([], ["xboxone", "xboxseries"]))
        self.assertEqual(made(["None"], None), ([], []))                    # a PC game, or one the store says nothing of

    def test_the_day_an_older_game_began_to_run_is_no_release(self):
        old = product(A, "Amber Lantern")
        old["Properties"].update({"PackageFamilyName": "Xbox360BackwardCompatibil.Amber_1", "XboxConsoleGenCompatible": ["ConsoleGen8", "ConsoleGen9"]})
        got = xbox.entry(old)
        self.assertNotIn("release", got)
        self.assertNotIn("consoles", got)
        self.assertEqual(got["compatible"], ["xboxone", "xboxseries"])

    def test_read_products(self):
        def fetch(url):
            self.assertIn("market=JP", url)
            self.assertIn("fieldsTemplate=details", url)
            return {"Products": [product(A, "A"), {"ProductId": "bad"}]}
        got = xbox.read_products([A, B], "JP", fetch, workers=1, pause=0)
        self.assertEqual(list(got), [A])

    def test_what_a_bundle_is_made_of(self):
        def bundle(pid, title, *made):
            sku = {"Sku": {"Properties": {"BundledSkus": [{"BigId": i} for i in made]}}}
            return dict(product(pid, title), DisplaySkuAvailabilities=[sku, sku, {"Sku": {}}])
        self.assertEqual(xbox.included(bundle(A, "Amber Lantern Gold", B, A, "nope", C)), [B, C])
        self.assertEqual(xbox.included(product(A, "Amber Lantern")), [])
        store = {B: bundle(B, "Amber Pack", C), C: product(C, "Night Outfit", "Durable")}
        got = xbox.read_contents({A: bundle(A, "Amber Lantern Gold", B)}, lambda ids: {i: store[i] for i in ids})
        self.assertEqual(got, {B: {"type": "game", "title": "Amber Pack", "includes": [C]}, C: {"type": "durable", "title": "Night Outfit"}})

    def test_read_gamepass(self):
        lists = {"f6f1f99f": [{"siglId": "f6f1f99f"}, {"id": A}, {"id": B}], "fdd9e2a7": [{"siglId": "fdd9e2a7"}, {"id": A}]}
        got = xbox.read_gamepass(lambda url: lists[url.split("id=")[1][:8]])
        self.assertEqual(got, {A: ["console", "pc"], B: ["console"]})

    def test_popular(self):
        games = {A: {"rating": [10000, 90]}, B: {"rating": [3, 60]}, C: {"gamepass": ["pc"]}}
        table = xbox.popular({}, {}, {}, games)
        self.assertGreater(table[A][0], table[B][0])
        self.assertIn(C, table)   # in the Game Pass, without ratings


if __name__ == "__main__":
    unittest.main()
