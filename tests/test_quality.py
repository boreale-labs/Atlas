"""tools/quality.py: what a built site may not show (made-up games)."""
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "tools"))
import quality  # noqa: E402
import sky  # noqa: E402


def put(site, path, body):
    (site / path).parent.mkdir(parents=True, exist_ok=True)
    (site / path).write_text(json.dumps(body), encoding="utf-8")


def site_of(tmp, rows, sheets=None, whole=None, recent=()):
    """A site of one platform, Steam, with `rows` in its lists and its browse view."""
    site = Path(tmp)
    put(site, "x/steam/lists.json", {"popular": rows, "recent": list(recent)})
    put(site, "x/steam/names.json", [r for r in rows if r[1]])
    put(site, "x/steam/browse/0.json", {"games": rows})
    put(site, "x/steam/g/0.json", sheets or {})
    put(site, "x/u/meta.json", {"shards": 1})
    put(site, "x/u/0.json", whole or {})
    return site


class Quality(unittest.TestCase):
    def errors(self, *args, **more):
        with tempfile.TemporaryDirectory() as tmp:
            return quality.check(site_of(tmp, *args, **more))

    def test_a_clean_site(self):
        whole = {"Q900001": {"name": "Amber Lantern", "platforms": [{"p": "steam", "id": "900010", "release": 20200300, "tech": {"img": {"h": "header.jpg"}}}]}}
        self.assertEqual(self.errors([["900010", "Amber Lantern", 70]], {"900010": {"unified": True, "qid": "Q900001"}}, whole, [["900010", "Amber Lantern", 20200301]]), ([], []))

    def test_what_a_name_may_not_hold(self):
        for name in ("Amber <br>Lantern", "Amber &amp; Lantern", "Amber  Lantern", "\u200eAmber"):
            with self.subTest(name):
                self.assertIn("more than a name", self.errors([["900010", name, 70]])[0][0])
        self.assertEqual(self.errors([["900010", "Me <3 You & I", 70]])[0], [])

    def test_a_list_shows_games_with_a_name_once(self):
        found = "\n".join(self.errors([["900010", "", 70], ["900020", "Amber Lantern Demo", 60], ["900030", "Moss", 9], ["900030", "Moss", 9]])[0])
        for said in ("without a name in the list popular", "no game, in the browse view: 1, such as 900020", "twice in the list popular: 1, such as 900030"):
            self.assertIn(said, found)

    def test_what_stands_beside_a_game(self):
        def beside(**shelf):
            return "\n".join(self.errors([["900010", "Amber Lantern", 70]], {"900010": {"name": "Amber Lantern", "shelf": shelf}, "900011": {"name": "Amber Lantern Gold"}})[0])
        gold = {"name": "Amber Lantern Gold", "label": "Gold", "on": [{"platform": "steam", "id": "900011", "release": "2020-03", "adds": ["Artbook"]}]}
        self.assertEqual(beside(editions=[gold], contains=[{"name": "A game with no sheet"}]), "")
        found = beside(editions=[gold, {**gold, "on": [{"platform": "steam", "id": "900012", "release": "2020-02-31", "adds": ["Art <b>book"]}]}], remakes=[{"name": "Moss", "id": "Q900009"}])
        for said in ("more than a name: 1, such as 900010 'Art <b>book'", "twice beside a game: 1", "days that are none: 1, such as 900010 2020-02-31",
                     "links to no sheet: 2, such as 900010 steam/900012, 900010 /Q900009"):
            self.assertIn(said, found)

    def test_days(self):
        self.assertFalse(any(map(quality.day_error, (None, 0, 20200229, 20200000, 20201200))))
        self.assertTrue(all(map(quality.day_error, (20210229, 99991231, 20201300, "2020-01-01"))))
        self.assertIn("before the platform", self.errors([], recent=[["900010", "Moss", 19990101]])[0][0])

    def test_a_game_has_one_entry_a_platform_and_pictures_that_read_back(self):
        entry = {"p": "steam", "id": "1", "tech": {"img": {"s": ["~short!"]}}}
        found = "\n".join(self.errors([], whole={"Q900001": {"name": "Moss", "platforms": [entry, entry]}})[0])
        self.assertIn("two entries", found)
        self.assertIn("read back", found)

    def test_the_sky_the_sheet_and_the_data_name_the_same_platforms(self):
        def found(ref, on, whole, data=None, wii=None):
            with tempfile.TemporaryDirectory() as tmp:
                site = site_of(tmp, [], {}, whole)
                put(site, "x/wii/lists.json", {})
                put(site, "x/wii/g/0.json", wii or {})
                put(site, "x/sky/0.json", {"games": [[ref, "Moss"]]})
                put(site, "x/sky.json", {"games": 1, "page": 5000, "platforms": ["steam", "wii", "epic"], "sets": {"platforms": [on]},
                                         "stars": {"platforms": sky.column("H", [0])}})
                if data:
                    put(site, f"g/{ref}.json", data)
                return "\n".join(quality.platforms_errors(site))
        both = {"Q1": {"name": "Moss", "platforms": [{"p": "steam", "id": "1"}, {"p": "wii", "id": "Q1"}]}}
        steam = {"Q1": {"name": "Moss", "platforms": [{"p": "steam", "id": "1"}]}}
        to = {"Q1": {"unified": True, "qid": "Q1"}}
        self.assertEqual(found("Q1", [0, 1], both, wii=to), "")
        self.assertEqual(found("Q1", [0, 1], {"Q1": {**steam["Q1"], "also": [["wii", "wii", "Q2", "Moss"]]}}), "")
        self.assertEqual(found("Q1", [0, 2], {"Q1": {**steam["Q1"], "links": {"epic": ["moss"]}}}), "")
        self.assertIn("same platforms: 1, such as Q1 wii", found("Q1", [0, 1], steam))
        self.assertIn("a sheet for one of them: 1, such as Q1 wii", found("Q1", [0], steam, wii={"Q1": {"name": "Moss"}}))
        self.assertIn("a sheet without them: 1, such as wii/Q1", found("Q1", [0], steam, wii=to))
        self.assertIn("the data does not: 1, such as Q1.json wii", found("Q1", [0, 1], both, {"platforms": [{"id": "steam"}], "ids": {}}))

    def test_the_times_to_finish(self):
        def times(*said):
            sheet = {"name": "Moss", "playtime": list(said)}
            return [e.split(":")[0] for e in self.errors([["900030", "Moss", 9]], {"900030": sheet}, {"Q900001": {**sheet, "platforms": []}})[0]]
        self.assertEqual(times(270, 600, 0, 3, "moss"), [])
        for wrong in ((600, 270, 0, 3, "moss"), (0, 0, 0, 3, "moss"), (270, 0, 0, 0, "moss"), (270, 600, 0, 3), (270, 0, 0, 3, "../moss"), (99999, 0, 0, 3, "")):
            self.assertEqual(times(*wrong), ["x/u", "x/steam"], wrong)

    def test_no_time_to_finish_in_an_open_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            site = site_of(tmp, [])
            put(site, "g/Q900001.json", {"name": "Moss"})
            self.assertEqual(quality.open_errors(site), [])
            put(site, "g/Q900001.json", {"name": "Moss", "playtime": [270, 0, 0, 3, ""]})
            self.assertIn("g/Q900001.json", quality.open_errors(site)[0])

    def test_many_sheets_without_a_name_are_said(self):
        errors, warnings = self.errors([], {str(i): {"popular": [1, 0, 0]} for i in range(quality.NAMELESS + 1)})
        self.assertEqual((errors, len(warnings)), ([], 1))


if __name__ == "__main__":
    unittest.main()
