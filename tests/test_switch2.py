"""tools/switch2.py: the Switch 2's title ids in the Switch's files (fictional games)."""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "tools"))
import build  # noqa: E402
import switch2  # noqa: E402

OWN, UPGRADE, BASE = "04000000AAAA0000", "04000000BBBB2001", "01000000BBBB2000"
UNKNOWN = "01000000CCCC4000"
SHEETS = {"Q1": {"name": "Ember Vale", "genres": [["Q9", "puzzle"]], "igdb_cover": "coember", "release": 20250605},
          "Q2": {"name": "Moss Road", "igdb_cover": "comoss1"},
          "Q3": {"name": "Tin Harbor"}, "Q4": {"name": "Tin Harbor"}}


def entry(tid, name, **more):
    return {"id": tid, "name": name, **more}


TITLEDB = {"titledb/US.json": {"games": {
    "1": entry(OWN, "Ember Vale™", releaseDate=20250605, languages=["en", "fr"]),
    "0": entry(BASE, "Quiet Pond"),
    "2": entry(BASE, "Quiet Pond – Nintendo Switch™ 2 Edition + Extra", numberOfPlayers=2),
    "3": entry(UNKNOWN, "Moss Road - Nintendo Switch 2 Edition"),
    "4": entry("04000000DDDD0000", "Tin Harbor"),
    "5": entry("04000000EEEE0000", "Demo", isDemo=True),
}}, "titledb/versions.json": {"games": {BASE: [[65536, 20200101]]}}}
src = lambda name: TITLEDB.get(name, {})   # noqa: E731


class Switch2(unittest.TestCase):
    def test_key(self):
        self.assertEqual(switch2.key("Pokémon™ Vale – Nintendo Switch™ 2 Edition + Extra"), "pokemon vale")

    def test_claim_by_a_name_one_sheet_has(self):
        sheets = {q: dict(s) for q, s in SHEETS.items()}
        switch2.claim(sheets, switch2.entries(src))
        self.assertEqual(sheets["Q1"]["title_ids"], [OWN])
        self.assertNotIn("title_ids", sheets["Q3"])      # two sheets of one name: neither
        self.assertNotIn("title_ids", sheets["Q4"])

    def test_added_to_the_switchs_files(self):
        sheets = {q: dict(s) for q, s in SHEETS.items()}
        switch2.claim(sheets, switch2.entries(src))
        table = {BASE: {"name": "Quiet Pond"}}
        names, of, versions = {}, {}, {}
        build.add_switch2(src, sheets, table, names, {}, of, versions)
        self.assertEqual(table[OWN], {"name": "Ember Vale™", "qid": "Q1", "genres": [["Q9", "puzzle"]],
                                      "igdb_cover": "coember", "release": 20250605})
        self.assertEqual(names[OWN], "Ember Vale™")
        self.assertEqual(names[UPGRADE], "Quiet Pond – Nintendo Switch™ 2 Edition + Extra")
        self.assertEqual(of, {UPGRADE: BASE, "04000000CCCC4001": UNKNOWN})
        self.assertEqual(table[UNKNOWN]["igdb_cover"], "comoss1")      # a Switch game Wikidata gives no id: its sheet's
        self.assertEqual(versions[UPGRADE], {"players": 2})             # no version: the Switch game's are not its own
        self.assertEqual(table[UPGRADE]["name"], "Quiet Pond – Nintendo Switch™ 2 Edition + Extra")
        self.assertIn("04000000CCCC4001", table)                        # a sheet of its own, Switch sheet or not
        self.assertNotIn("04000000EEEE0000", table)
        self.assertEqual(sorted(switch2.ours(table)), [BASE, UNKNOWN])

    def test_an_editions_row(self):
        game = {"name": "Quiet Pond", "release": 20200101, "genres": [["Q9", "puzzle"]], "igdb_cover": "coold", "critics": [70, 3, "x"]}
        got = switch2.edition_row(game, "Quiet Pond 2E", {"releaseDate": 20250605}, "Q2", {"igdb_cover": "conew"})
        self.assertEqual(got, {"name": "Quiet Pond 2E", "release": 20250605, "qid": "Q2", "genres": [["Q9", "puzzle"]],
                               "igdb_cover": "conew", "critics": [70, 3, "x"]})
        self.assertNotIn("release", switch2.edition_row(game, "Quiet Pond 2E", {}, None, None))   # never the Switch's day
        self.assertEqual(game["name"], "Quiet Pond")


if __name__ == "__main__":
    unittest.main()
