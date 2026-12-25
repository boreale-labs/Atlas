"""tools/relations.py: what a store's product is to a game, from what it is made of (made-up games only)."""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "tools"))
import relations  # noqa: E402
import schemas  # noqa: E402


def store(**products):
    """{id: Product} from id=(name, "game" or "dlc", ids of what it is made of)."""
    return {i: relations.Product(name, kind == "game", made) for i, (name, kind, *made) in products.items()}


def of(products, *hidden):
    return relations.of(products, [i for i in products if i not in hidden])


class Relations(unittest.TestCase):
    def test_an_edition_and_what_it_adds(self):
        found = of(store(a=("Amber Lantern", "game"), d=("Amber Lantern - Night Outfit", "dlc"), s=("Amber Lantern Soundtrack", "game"),
                         e=("Amber Lantern: Keeper Edition", "game", "a", "d", "s")))
        self.assertEqual(found, {"e": {"kind": "edition", "of": ["a"], "by": "store",
                                       "adds": ["Amber Lantern - Night Outfit", "Amber Lantern Soundtrack"]}})

    def test_several_games_or_none(self):
        found = of(store(a=("Amber Lantern", "game"), b=("Amber Lantern II", "game"), d=("Amber Lantern - Night Outfit", "dlc"),
                         both=("Amber Lantern Collection", "game", "a", "b"), season=("Amber Lantern - Season Pass", "game", "d")))
        self.assertEqual(found, {"both": {"kind": "bundle", "of": ["a", "b"], "by": "store"}, "season": {"kind": "addon", "by": "store"}})

    def test_a_pack_in_a_pack_is_opened(self):
        found = of(store(a=("Amber Lantern", "game"), d=("Amber Lantern - Night Outfit", "dlc"), gold=("Amber Lantern Gold", "game", "a", "d"),
                         all=("Amber Lantern Ultimate Edition", "game", "gold", "all")))
        self.assertEqual(found["all"]["of"], ["a"])

    def test_in_doubt_nothing(self):
        # Another game's name, a sequel by its number, an episode, a part the store no longer shows.
        self.assertEqual(of(store(a=("Moss Harbor", "game"), e=("Amber Lantern Gold Edition", "game", "a"))), {})
        self.assertEqual(of(store(a=("Warfront", "game"), e=("Warfront 6", "game", "a"))), {})
        self.assertEqual(of(store(a=("Dusk Road - Episode 1: Rain", "game"), e=("Dusk Road - Complete Season", "game", "a"))), {})
        self.assertEqual(of(store(e=("Amber Lantern Gold Edition", "game", "gone"))), {})
        self.assertEqual(of(store(a=("Amber Lantern", "game"), e=("Amber Lantern Gold Edition", "game", "a", "gone"))), {})
        # But an anniversary is no sequel.
        self.assertIn("e", of(store(a=("Warfront", "game"), e=("Warfront: 20 Year Celebration", "game", "a"))))

    def test_a_launcher_has_no_editions(self):
        titles = {f"t{i}": (f"Iron Call: {t} - Cross-Gen Bundle", "game", "hub") for i, t in enumerate(("Dawn", "Noon", "Dusk"))}
        self.assertEqual(of(store(hub=("Iron Call", "game"), **titles)), {})
        named = {f"t{i}": (f"Iron Call - {t} Edition", "game", "hub") for i, t in enumerate(("Sergeant", "Captain", "Major"))}
        self.assertEqual(len(of(store(hub=("Iron Call", "game"), **named))), 3)

    def test_a_game_given_with_another(self):
        found = of(store(a=("Quiet Pond", "game"), vr=("Quiet Pond VR", "game"), e=("Quiet Pond Deluxe Edition", "game", "a", "vr")))
        self.assertEqual(found["e"], {"kind": "edition", "of": ["a"], "adds": ["Quiet Pond VR"], "by": "store"})
        # With its sequel: two games.
        found = of(store(a=("Quiet Pond", "game"), b=("Quiet Pond II", "game"), e=("Quiet Pond: Collector's Edition", "game", "a", "b")))
        self.assertEqual(found["e"], {"kind": "bundle", "of": ["a", "b"], "by": "store"})
        # Two games of one name, told apart by a year.
        found = of(store(a=("Quiet Pond (1997)", "game"), b=("Quiet Pond", "game"), e=("Quiet Pond: The Complete Collection", "game", "a", "b")))
        self.assertEqual(found["e"]["kind"], "bundle")
        # One game in parts is not several.
        self.assertEqual(of(store(a=("Quiet Pond: Campaign", "game"), b=("Quiet Pond: Arena", "game"), e=("Quiet Pond", "game", "a", "b"))), {})

    def test_one_game_on_two_machines(self):
        found = of(store(a=("Rally 9 Xbox One", "game"), b=("Rally 9 for Xbox Series X|S", "game"), l=("Rally Launcher", "game"),
                         e=("Rally 9 Deluxe Edition Xbox One & Xbox Series X|S", "game", "a", "b", "l"), p=("Rally 9 Pre-Order", "game", "a")))
        self.assertEqual(found["e"]["of"], ["a", "b"])
        self.assertEqual(found["p"]["of"], ["a"])

    def test_a_game_sold_as_a_pack_is_the_game(self):
        products = store(h=("Old Tower 2", "game"), pack=("Old Tower 2", "game", "h"), gold=("Old Tower 2 Gold Edition", "game", "h"),
                         k=("Lone Hill", "game"), k1=("Lone Hill Deluxe Edition", "game", "k"))
        found = of(products, "h", "k")
        self.assertNotIn("pack", found)
        self.assertEqual(found["gold"]["of"], ["pack"])
        self.assertEqual(found["k1"]["of"], ["k"])              # no product is it: its own id, with its name
        body = relations.payload("gog", "2026-12-25", "GOG", products, {"pack", "gold", "k1"})
        self.assertEqual(body["names"], {"k": "Lone Hill"})
        self.assertEqual(schemas.errors(body, schemas.KINDS["relations"]), [])
        self.assertEqual(schemas.kind_of("platforms/gog/relations.json"), "relations")

    def test_read(self):
        got = relations.read({"1": relations.Product("Amber Lantern Gold", True)}, {
            "1": {"type": "pack", "title": "Amber Lantern Gold", "includes": ["2", "3"]}, "2": {"type": "game", "title": "Amber Lantern"},
            "3": {"type": "dlc", "title": "Night Outfit"}})
        self.assertEqual((got["1"].includes, got["2"].game, got["3"].game), (("2", "3"), True, False))


if __name__ == "__main__":
    unittest.main()
