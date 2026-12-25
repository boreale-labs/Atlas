"""tools/quality.py: what a built site may not show (made-up games)."""
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "tools"))
import quality  # noqa: E402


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

    def test_days(self):
        self.assertFalse(any(map(quality.day_error, (None, 0, 20200229, 20200000, 20201200))))
        self.assertTrue(all(map(quality.day_error, (20210229, 99991231, 20201300, "2020-01-01"))))
        self.assertIn("before the platform", self.errors([], recent=[["900010", "Moss", 19990101]])[0][0])

    def test_a_game_has_one_entry_a_platform_and_pictures_that_read_back(self):
        entry = {"p": "steam", "id": "1", "tech": {"img": {"s": ["~short!"]}}}
        found = "\n".join(self.errors([], whole={"Q900001": {"name": "Moss", "platforms": [entry, entry]}})[0])
        self.assertIn("two entries", found)
        self.assertIn("read back", found)

    def test_many_sheets_without_a_name_are_said(self):
        errors, warnings = self.errors([], {str(i): {"popular": [1, 0, 0]} for i in range(quality.NAMELESS + 1)})
        self.assertEqual((errors, len(warnings)), ([], 1))


if __name__ == "__main__":
    unittest.main()
