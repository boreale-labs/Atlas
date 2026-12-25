"""tools/named.py: the names the sky does not have, a game once."""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "tools"))
import alike  # noqa: E402
import named  # noqa: E402


def entry(ref, home, name, item="", companies=("fernworks",), pic=""):
    return alike.Entry(ref, home, name, alike.key(name), pic, item=item, companies=companies)


class Named(unittest.TestCase):
    def setUp(self):
        moss = entry(("u", "Q1"), {"switch": "01", "n64": "Q1"}, "Moss Road", "Q1", pic="i1")
        owl = entry(("u", "Q2"), {"wii": "Q2", "ps1": "Q2"}, "Owl Quest", "Q2")
        tin = entry(("steam", "30"), {"steam": "30"}, "Tin Boat", companies=())
        moss_pc = entry(("steam", "40"), {"steam": "40"}, "Moss Road")
        self.home = {("switch", "01"): moss, ("n64", "Q1"): moss, ("wii", "Q2"): owl, ("ps1", "Q2"): owl, ("steam", "30"): tin, ("steam", "40"): moss_pc}
        self.games = alike.Games([moss, owl, tin, moss_pc])
        self.found = [{"ref": "Q0", "name": "Amber", "beside": ""}, {"ref": "Q1", "name": "Moss Road", "beside": ["Gold Edition"]}]
        self.sheets = {"switch": {"01": {}}, "n64": {"Q1": {}}, "wii": {"Q2": {"first_release": "2007"}}, "ps1": {"Q2": {"first_release": "1999-05"}}, "steam": {"30": {}, "40": {}}}
        self.rows = {"switch": [("01", "Moss Road", "01"), ("02", "Kokemichi", "02"), ("03", "Nobody's", "03"), ("04", "MOSS ROAD: Gold Edition", "01")],
                     "n64": [("Q1", "Moss Road", "Q1")], "wii": [("Q2", "Owl Quest", "Q2")], "ps1": [("Q2", "Owl Quest: The Night", "Q2")]}

    def body(self):
        # The Switch's "02" is another country's title of the first game: its item says so.
        return named.body(self.rows, {"steam": [("30", "Tin Boat", "30"), ("40", "Moss Road", "40")]}, self.found, self.games, self.home, self.sheets,
                          lambda platform, gid: "Q1" if gid == "02" else "", "2026-11-02")

    def test_a_game_once_with_its_platforms(self):
        got = self.body()
        self.assertEqual(got["platforms"], ["ps1", "wii"])
        self.assertEqual(got["games"], [["Q2", "Owl Quest", "", [0, 1], 1999, "Owl Quest: The Night"]])

    def test_a_star_is_found_by_its_other_names(self):
        self.assertEqual(self.body()["stars"], [[1, "Kokemichi"]])           # an edition the star says is not one of them

    def test_the_names_kept_apart_leave_out_what_is_listed(self):
        self.assertEqual(self.body()["apart"], {"steam": ["40"]})

    def test_what_is_wrong(self):
        got = self.body()
        self.assertEqual(named.errors(got, ["Q0", "Q1"]), [])
        self.assertIn("the sky has", named.errors(got, ["Q0", "Q2"])[0])
        self.assertIn("not there", named.errors(got, ["Q0"])[0])
        got["games"][0][3] = []
        self.assertIn("without a name or a platform", named.errors(got, ["Q0", "Q1"])[0])


if __name__ == "__main__":
    unittest.main()
