"""tools/shelf.py: what stands beside a game, from made-up games."""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "tools"))
import alike  # noqa: E402
import shelf  # noqa: E402
import site_data  # noqa: E402


def shelf_of(sheets, relations, editions, items=None, remakes=None):
    """The Shelf of GOG's `sheets`, {id: name or sheet}, and {(platform, id): entry}."""
    sheets = {"gog": {i: s if isinstance(s, dict) else {"name": s} for i, s in sheets.items()}}
    for i, q in (items or {}).items():
        sheets["gog"][i]["qid"] = q
    packs = {("gog", i) for i, r in relations.items() if r["kind"] == "bundle"}
    games, home = site_data.entries_of(sheets, {}, {"gog": editions}, {}, remakes or {}, packs)
    return shelf.Shelf(games, home, sheets, {"gog": editions}, {"gog": {"games": relations, "names": {}}}), home


class Labels(unittest.TestCase):
    def test_a_product_without_the_name_of_its_game(self):
        for name, game, want in (("Moss: Deluxe Edition", "Moss", "Deluxe Edition"), ("Moss - deluxe Edition", "Moss", "Deluxe Edition"),
                                 ("Owl's Quest™ (Gold Edition)", "Owls Quest", "Gold Edition"), ("The Owl Gold", "Owl", "Gold"),
                                 ("Mossy: Gold", "Moss", "Mossy: Gold"), ("Moss 2", "Moss", "Moss 2"), ("Moss", "Moss", "Moss"),
                                 ("Gold Edition", "Moss", "Gold Edition"), ("Royal\u2028Moss", "Fern", "Royal Moss")):
            with self.subTest(name):
                self.assertEqual(shelf.label(name, game), want)

    def test_what_is_an_edition_to_name(self):
        self.assertTrue(shelf.is_edition("Moss: Gold Edition", "Moss"))
        for name in ("", "MOSS", "Moss Demo", "Moss: Season Pass"):
            with self.subTest(name):
                self.assertFalse(shelf.is_edition(name, "Moss"))


class Shelves(unittest.TestCase):
    def test_the_editions_and_what_each_adds(self):
        made, home = shelf_of({"1": "Moss", "2": {"name": "Moss: Gold Edition", "release": 20210304}, "3": "Moss: Deluxe Edition", "4": "Moss: Season Pass"},
                              {"2": {"kind": "edition", "of": ["1"], "adds": ["Moss Artbook", "Moss: Fern", "Moss Artbook"]}, "3": {"kind": "edition", "of": ["1"], "adds": ["Moss Artbook"]}},
                              {"2": "1", "3": "1", "4": "1"})
        rows = made.of(home["gog", "1"])["editions"]
        self.assertEqual([(r["label"], r["on"][0]["adds"]) for r in rows], [("Deluxe Edition", ["Artbook"]), ("Gold Edition", ["Artbook", "Fern"])])
        self.assertEqual(rows[1]["on"][0]["release"], "2021-03-04")
        self.assertEqual(made.said({"editions": rows}), ["Deluxe Edition", "Gold Edition"])

    def test_nothing_is_said_of_an_edition_the_store_says_nothing_of(self):
        made, home = shelf_of({"1": "Moss", "2": "Moss: Gold Edition"}, {}, {"2": "1"})
        self.assertNotIn("adds", made.of(home["gog", "1"])["editions"][0]["on"][0])

    def test_a_bundle_and_its_games_know_each_other(self):
        made, home = shelf_of({"1": "Moss", "2": "Fern", "3": "Green Bundle"}, {"3": {"kind": "bundle", "of": ["1", "2"]}}, {})
        pack = made.of(home["gog", "3"])
        self.assertEqual([g["name"] for g in pack["contains"]], ["Moss", "Fern"])
        self.assertEqual(made.said(pack), 2)
        self.assertEqual(made.of(home["gog", "1"])["bundles"], [{"name": "Green Bundle", "platform": "gog", "id": "3", "games": 2}])

    def test_a_bundle_with_one_known_game_does_not_count_them(self):
        made, home = shelf_of({"1": "Moss", "3": "Green Bundle"}, {"3": {"kind": "bundle", "of": ["1", "9"]}}, {})
        self.assertNotIn("contains", made.of(home["gog", "3"]))
        self.assertEqual(made.of(home["gog", "1"])["bundles"], [{"name": "Green Bundle", "platform": "gog", "id": "3"}])

    def test_a_game_alone_has_no_shelf(self):
        made, home = shelf_of({"1": "Moss"}, {}, {})
        self.assertEqual(made.of(home["gog", "1"]), {})
        self.assertTrue(alike.is_game("Moss"))


if __name__ == "__main__":
    unittest.main()
