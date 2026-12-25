"""tools/alike.py: a game once, on names of the shapes the stores give (made-up games)."""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "tools"))
import alike  # noqa: E402
from alike import Entry, Games  # noqa: E402

# (a store's name, the game it is an edition of).
CASES = [
    ("Amber Lantern - Gold Edition", "Amber Lantern"),
    ("Amber Lantern: Digital Deluxe Edition", "Amber Lantern"),
    ("Amber Lantern Game of the Year Edition", "Amber Lantern"),
    ("Amber Lantern GOTY", "Amber Lantern"),
    ("Amber Lantern — Complete Edition", "Amber Lantern"),
    ("Amber Lantern™: Director’s Cut", "Amber Lantern"),
    ("Amber Lantern - The Final Cut", "Amber Lantern"),
    ("Amber Lantern Remastered", "Amber Lantern"),
    ("Amber Lantern HD", "Amber Lantern"),
    ("Amber Lantern (2016)", "Amber Lantern"),
    ("Amber Lantern (Xbox Series X|S)", "Amber Lantern"),
    ("Amber Lantern 10th Anniversary Edition", "Amber Lantern"),
    ("Amber Lantern + Soundtrack", "Amber Lantern"),
    ("Amber Lantern + Expansion", "Amber Lantern"),
    ("Amber Lantern - Digital Deluxe Edition with Soundtrack", "Amber Lantern"),
    ("Amber Lantern & Original Soundtracks", "Amber Lantern"),
    ("Amber Lantern - Digital Supporter Edition", "Amber Lantern"),
    ("Amber Lantern Soundtrack Edition", "Amber Lantern"),
    ("Amber Lantern - Deluxe Edition Bundle", "Amber Lantern"),
    ("Amber Lantern - Cross-Gen Bundle", "Amber Lantern"),
    ("Moss: Black Tide Gold Edition", "Moss: Black Tide"),          # not an edition of "Moss"
    ("Iron Vale III: Wild Marsh – Complete Edition", "Iron Vale 3: Wild Marsh"),
    # Games of their own.
    ("Moss: Red Tide", "Moss: Red Tide"),
    ("Moss 2", "Moss 2"),
    ("Moss Remake", "Moss Remake"),
    ("Duskfall 3D", "Duskfall 3D"),
    ("Pocket Beasts Gold", "Pocket Beasts Gold"),
    ("Super Brawl Ultimate", "Super Brawl Ultimate"),
    ("The Party Pack 3", "The Party Pack 3"),
    ("Nobody's Edition", "Nobody's Edition"),
    # Never a figure nor a word it does not know, cut to reach a shorter name.
    ("Moss 3 Gold Edition", "Moss 3"),
    ("Moss 7: History Edition", "Moss 7: History Edition"),
    ("Moss - The Black Tide Ultimate Reed Edition", "Moss - The Black Tide Ultimate Reed Edition"),
    ("Moss: Digital 5th Edition", "Moss: Digital 5th Edition"),
    ("Moss (LIGHTSPEED EDITION)", "Moss (LIGHTSPEED EDITION)"),
    ("The Owl: Back to School Bundle", "The Owl: Back to School Bundle"),
    # Several games, often.
    ("Moss Bundle", "Moss Bundle"),
    ("Moss Classic Bundle", "Moss Classic Bundle"),
    ("Moss I-VI Bundle", "Moss I-VI Bundle"),
    # A game of its own.
    ("Moss VR", "Moss VR"),
    ("Moss - VR Edition", "Moss - VR Edition"),
    ("Edition", "Edition"),
    ("橘子物語", "橘子物語"),
]


def entry(ref, name, key=None, **more):
    ref = tuple(ref.split("/"))
    return Entry(ref, more.pop("home", {ref[0]: ref[1]}), name, key or alike.key(name), **more)


class Reading(unittest.TestCase):
    def test_the_game_a_name_is_an_edition_of(self):
        for name, game in CASES:
            with self.subTest(name):
                self.assertEqual(alike.key(name), alike.fold(game))

    def test_what_is_no_game(self):
        for name in ("Amber Lantern Soundtrack", "Amber Lantern - Demo", "Amber Lantern: Season Pass", "Amber Lantern Playtest",
                     "Amber Lantern - Expansion Pack", "Amber Lantern Digital Artbook", "Amber Lantern Dedicated Server", "Amber Lantern: DLC Bundle",
                     "Amber Lantern Costume Pack Bundle", "Amber Lantern - Complete Edition Upgrade Bundle", ""):
            self.assertFalse(alike.is_game(name), name)
        for name in ("Amber Lantern - Free Demo", "Amber Lantern Demo Version", "Amber Lantern (Demo)", "Amber Lantern OST", "Amber Lantern DLC"):
            self.assertFalse(alike.is_game(name), name)
        for name in ("Amber Lantern", "Amber Lantern + Soundtrack", "Demolition Yard", "Ghost Post", "DLC Quest", "Expansion Yard", "Moss 4: Prologue", "Der Ost",
                     "Doko Demo Moss", "Demo", "Prologue"):
            self.assertTrue(alike.is_game(name), name)

    def test_the_game_a_demo_goes_with(self):
        for name, game in (("Amber Lantern - Demo", "Amber Lantern"), ("Amber Lantern: Prologue", "Amber Lantern"), ("Amber Lantern (Free Demo)", "Amber Lantern"),
                           ("Amber Lantern Original Soundtrack", "Amber Lantern"), ("Amber Lantern", ""), ("Demo", ""), ("Demolition Yard", "")):
            self.assertEqual(alike.companion_of(name), game, name)

    def test_the_licence(self):
        self.assertEqual(alike.licence("The Iron Vale 3: Wild Marsh - Gold Edition"), "iron vale")
        self.assertEqual(alike.licence_name("The Iron Vale 3: Wild Marsh"), "The Iron Vale")
        self.assertTrue(alike.same_licence("Iron Vale 3: Wild Marsh", "Iron Vale", False))
        self.assertTrue(alike.same_licence("Iron Vale", "Iron Vale Stories", True))
        self.assertFalse(alike.same_licence("Iron Vale", "Iron Vale Stories", False))      # another studio's
        self.assertFalse(alike.same_licence("Owl", "Owl: Night", True))                    # too short a word to tell


class Grouping(unittest.TestCase):
    def test_editions_and_a_stores_second_entry_are_one_game(self):
        a = entry("u/Q1", "Amber Lantern", pic="s1", renown=60, companies={"owl"}, item="Q1", release=20160101)
        gold = entry("steam/2", "Amber Lantern - Gold Edition", renown=90, companies={"owl"})
        again = entry("gog/3", "Amber Lantern", pic="g3", renown=5, companies={"owl"}, release=20220101)
        other = entry("steam/4", "Amber Lantern", renown=1, companies={"fox"})
        games = Games([gold, a, again, other])
        self.assertIs(games.stands(gold), a)
        self.assertIs(games.stands(again), a)               # years later, but no item of its own
        self.assertIs(games.stands(other), other)           # another studio's
        self.assertIs(games.stands(a, "steam"), gold)       # the one the platform has
        self.assertEqual(games.editions(a), [gold])         # the same name is not an edition

    def test_two_items_of_one_name_years_apart_are_two_games(self):
        old = entry("u/Q1", "Duskfall", renown=9, companies={"id"}, item="Q1", release=19930101)
        new = entry("u/Q2", "Duskfall (2016)", renown=9, companies={"id"}, item="Q2", release=20160101)
        gold = entry("gog/3", "Duskfall Gold Edition", companies={"id"}, release=20170101)
        port = entry("u/Q4", "Duskfall", companies={"id"}, item="Q4", release=19950101)
        games = Games([old, new, gold, port])
        self.assertEqual(games.editions(new), [gold])       # the nearest one's
        self.assertEqual(games.editions(old), [])
        self.assertIs(games.stands(port), old)
        self.assertEqual(games.sort_out(old, [(new, 80, []), (port, 90, [])]), ([], [new]))     # its namesake is in its series

    def test_a_remake_is_a_game_of_its_own(self):
        old = entry("u/Q1", "Duskfall", renown=9, companies={"id"}, item="Q1", release=20020101)
        new = entry("u/Q2", "Duskfall: Definitive Edition", renown=5, companies={"id"}, item="Q2", home={"steam": "2"}, release=20040101, remakes={"Q1"})
        again = entry("gog/3", "Duskfall: Definitive Edition", companies={"id"}, release=20020101)
        games = Games([old, new, again])
        self.assertEqual(games.editions(old), [])
        self.assertIs(games.stands(again), new)             # its very name, whatever its date
        self.assertEqual(games.sort_out(old, [(new, 80, [])]), ([], [new]))         # in its series
        hd = entry("u/Q4", "Duskfall HD Remaster", companies={"id"}, item="Q4", release=20150101, remakes={"Q1"})
        self.assertEqual(Games([old, hd]).editions(old), [hd])                      # its name says better what it is

    def test_an_edition_is_not_out_years_before_its_game(self):
        old = entry("dos/Q1", "Duskfall", companies={"id"}, item="Q1", release=19940101)
        new = entry("u/Q2", "Duskfall", renown=9, companies={"id"}, item="Q2", home={"steam": "2"}, release=20230101)
        enhanced = entry("u/Q3", "Duskfall: Enhanced Edition", companies={"id"}, item="Q3", home={"steam": "3"}, release=19950101)
        late = entry("gog/4", "Duskfall - Gold Edition", companies={"id"}, release=20300101)
        games = Games([old, new, enhanced, late])
        self.assertEqual(games.editions(new), [late])
        self.assertEqual(games.editions(old), [enhanced])
        self.assertEqual(Games([new, enhanced]).editions(new), [])

    def test_an_old_machines_name_says_nothing(self):
        rocks = entry("arcade/Q1", "Rocks", companies={"id"}, item="Q1", release=19790101)
        deluxe = entry("arcade/Q2", "Rocks Deluxe", companies={"id"}, item="Q2", release=19810101)
        today = entry("switch/3", "Rocks - Deluxe Edition", companies={"id"}, release=20200101)
        remaster = entry("ps3/Q4", "Rocks HD", companies={"id"}, item="Q4", release=20110101)
        self.assertEqual({e.name for e in Games([rocks, deluxe, today, remaster]).editions(rocks)}, {"Rocks - Deluxe Edition", "Rocks HD"})

    def test_one_item_is_one_game_however_it_is_spelled(self):
        a = entry("u/Q1", "Tiny Owl's Frost Harbor", companies={"owl"}, item="Q1")
        b = entry("nes/Q1", "Frost Harbor", item="Q1")
        games = Games([a, b])
        self.assertIs(games.stands(b), a)
        self.assertEqual(games.editions(a), [])


class Sheet(unittest.TestCase):
    def test_each_game_is_named_once(self):
        me = entry("u/Q1", "Iron Vale", companies={"owl"}, item="Q1")
        gold = entry("steam/9", "Iron Vale - Gold Edition", companies={"owl"})
        second = entry("steam/2", "Iron Vale 2", companies={"owl"})
        moss, moss_gog = entry("steam/3", "Moss", companies={"fox"}, pic="s3"), entry("gog/4", "Moss - Deluxe Edition", companies={"fox"})
        moss2, demo = entry("steam/5", "Moss 2", companies={"fox"}), entry("steam/6", "Duskfall Demo")
        far, frost = entry("steam/7", "Far Off"), entry("steam/8", "Frost Harbor")
        games = Games([me, gold, second, moss, moss_gog, moss2, demo, far, frost])
        rows = [(gold, 99, []), (moss_gog, 90, ["g:rpg"]), (moss, 80, []), (moss2, 70, []), (second, 60, []), (demo, 55, []),
                (frost, 50, []), (far, 29, [])]
        near, kin = games.sort_out(me, rows)
        self.assertEqual([(e.name, s, shared) for e, s, shared in near], [("Moss", 90, ["g:rpg"]), ("Frost Harbor", 50, [])])
        self.assertEqual(kin, [second])
        self.assertEqual(games.sort_out(me, rows, family=[second])[1], [])        # already in its series

    def test_the_series(self):
        all_ = [entry(f"steam/{n}", f"Quest {name}", series="Quest", home={"steam": str(n)}) for n, name in enumerate(["One", "Two", "Two Gold Edition", "Demo"])]
        far = entry("nes/Q9", "Quest Zero", series="Quest")
        games = Games([*all_, far])
        self.assertEqual({e.name for e in games.family(all_[0])}, {"Quest Two", "Quest Zero"})
        self.assertEqual({e.name for e in games.family(all_[0], "steam")}, {"Quest Two"})
        many = [entry(f"nes/{n}", f"Label {n} {chr(97 + n % 26)}", series="Label") for n in range(40)]
        here = [entry(f"steam/{n}", f"Label s{n}", series="Label") for n in range(3)]
        games = Games(many + here)
        self.assertEqual(len(games.family(here[0])), 2)      # too many in all: those of its own platform
        self.assertEqual(games.family(many[0]), [])          # a label, not a series

    def test_the_studios_others(self):
        me = entry("steam/1", "Amber Lantern", studio="owl", renown=9)
        others = [entry("steam/2", "Frost Harbor", studio="owl", renown=50), entry("steam/3", "Amber Lantern 2", studio="owl", renown=80),
                  entry("steam/4", "Moss", studio="owl", renown=70), entry("steam/5", "Moss 2", studio="owl", renown=60),
                  entry("steam/6", "Unknown", studio="owl")]
        games = Games([me, *others])
        self.assertEqual([e.name for e in games.studio(me, [others[2]])], ["Frost Harbor"])


if __name__ == "__main__":
    unittest.main()
