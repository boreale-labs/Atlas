"""tools/removals.py: a game whose removal was accepted leaves every file, under all its ids, at each run."""
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "tools"))
import removals  # noqa: E402

GONE, KEPT = "0100AAAABBBBC000", "0100DDDDEEEEF000"
EDITION = "0100AAAABBBBD000"
FILES = {
    "platforms/switch/games.json": {"schema": 1, "games": {
        GONE: {"name": "Amber Lantern", "qid": "Q900001", "igdb_cover": "co1abc", "series": [["Q123", "Lanterns"]]},
        EDITION: {"name": "Amber Lantern Deluxe"},
        KEPT: {"name": "Cold Harbour", "qid": "Q900002", "release": 20240101}}},
    "platforms/switch/editions.json": {"schema": 1, "games": {EDITION: GONE}},
    "platforms/switch/similar.json": {"schema": 1, "games": {GONE: [[KEPT, 80]], KEPT: [[GONE, 80], ["0100999999999000", 40]]}},
    "platforms/switch/popular.json": {"schema": 1, "games": {GONE: [93, 12, 89], KEPT: [70, 0, 0]}},
    "platforms/steam/games.json": {"schema": 1, "games": {"900010": {"name": "Amber Lantern"}, "900020": {"name": "Cold Harbour"}}},
    # A GOG id that reads like the Steam one is another game's.
    "platforms/gog/games.json": {"schema": 1, "games": {"900010": {"name": "Another game"}}},
    "platforms/ps4/games.json": {"schema": 1, "games": {"Q900001": {"name": "Amber Lantern"}, "Q900002": {"name": "Cold Harbour"}}},
    "links.json": {"schema": 1, "games": {"Q900001": {"switch": [GONE], "steam": ["900010"]}, "Q900002": {"steam": ["900020"]}}},
    "links-review.json": {"schema": 1, "games": {f"steam:900010|switch:{GONE}": [0.6], f"steam:900020|switch:{KEPT}": [0.6]}},
    "changes.json": {"schema": 1, "platforms": {"steam": {"new": ["900010", "900020"]}}},
    "sources/titledb/US/1.json": {"schema": 1, "games": {"70010000000001": {"id": GONE, "description": "Text"},
                                                         "70010000000002": {"id": KEPT, "description": "Other"}}},
    "sources/steam-store/apps/1.json": {"schema": 1, "games": {"900010": {"appid": 900010}, "900020": {"appid": 900020}}},
    "sources/wikidata/switch.json": {"schema": 1, "rows": [{"game": "http://www.wikidata.org/entity/Q900001", "tid": GONE},
                                                           {"game": "http://www.wikidata.org/entity/Q900002", "tid": KEPT}]},
    "sources/igdb/games.json": {"schema": 1, "items": [{"id": 1, "cover": {"image_id": "co1abc"}}, {"id": 2, "cover": {"image_id": "co9"}}]},
}


class Removals(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.data = Path(self.tmp.name)
        for name, body in FILES.items():
            (self.data / name).parent.mkdir(parents=True, exist_ok=True)
            (self.data / name).write_text(json.dumps(body), encoding="utf-8")

    def tearDown(self):
        self.tmp.cleanup()

    def left(self):
        return {name: (self.data / name).read_text(encoding="utf-8") for name in FILES}

    def test_a_game_leaves_every_file_under_all_its_ids(self):
        removals.apply(self.data, [{"issue": 1, "date": "2027-01-01", "ids": [f"switch:{GONE}"]}])
        for name, text in self.left().items():
            for trace in (GONE, EDITION, "Q900001", "co1abc", "Amber Lantern", "Text"):
                self.assertNotIn(trace, text, f"{name}: {trace}")
            if name != "platforms/gog/games.json":
                self.assertNotIn("900010", text, name)

    def test_the_other_games_stay(self):
        removals.apply(self.data, [{"issue": 1, "date": "2027-01-01", "ids": ["Q900001"]}])
        left = {name: json.loads(text) for name, text in self.left().items()}
        self.assertEqual(left["platforms/switch/similar.json"]["games"], {KEPT: [["0100999999999000", 40]]})
        self.assertEqual(list(left["platforms/steam/games.json"]["games"]), ["900020"])
        self.assertEqual(list(left["platforms/gog/games.json"]["games"]), ["900010"])
        self.assertEqual(left["changes.json"]["platforms"]["steam"]["new"], ["900020"])
        self.assertEqual([row["tid"] for row in left["sources/wikidata/switch.json"]["rows"]], [KEPT])
        self.assertEqual([item["id"] for item in left["sources/igdb/games.json"]["items"]], [2])

    def test_no_removal_rewrites_nothing(self):
        self.assertEqual(removals.apply(self.data, []), [])

    def test_the_next_run_takes_it_off_again(self):
        entry = [{"issue": 1, "date": "2027-01-01", "ids": ["Q900001"]}]
        removals.apply(self.data, entry)
        for name, body in FILES.items():          # the sources collected again, the platforms' files made from them
            (self.data / name).write_text(json.dumps(body), encoding="utf-8")
        self.assertIn("platforms/switch/games.json", removals.apply(self.data, entry))
        self.assertNotIn(GONE, self.left()["platforms/switch/games.json"])

    def test_the_list_is_read_strictly(self):
        path = self.data / "removals.json"
        path.write_text('{"schema": 1, "removals": []}', encoding="utf-8")
        removals.add(7, ["Q900001", "steam:900010"], path)
        self.assertEqual(removals.read(path)[0]["ids"], ["Q900001", "steam:900010"])
        with self.assertRaises(ValueError):
            removals.add(8, ["Amber Lantern"], path)
        path.write_text('{"schema": 2, "removals": []}', encoding="utf-8")
        with self.assertRaises(ValueError):
            removals.read(path)

    def test_the_repository_s_list_reads(self):
        self.assertIsInstance(removals.read(), list)


if __name__ == "__main__":
    unittest.main()
