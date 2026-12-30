import json
import os
import re
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "tools"))
import common
import game_pages
import schemas
import switch2_launch

I18N = os.path.join(os.path.dirname(__file__), "..", "site", "i18n")


class Table(unittest.TestCase):
    def setUp(self):
        self.doc = switch2_launch.table()

    def test_every_row_is_a_switch_game_with_a_rule_said_in_full(self):
        self.assertEqual(self.doc["schema"], common.SCHEMA)
        for tid, row in self.doc["games"].items():
            self.assertRegex(tid, r"^01[0-9A-F]{14}$")
            self.assertIn(row["rule"], switch2_launch.RULES, tid)
            self.assertTrue(row["name"], tid)
            if row["rule"] == "update":
                self.assertIsInstance(row["above"], int, tid)
            elif row["rule"] == "system":
                self.assertRegex(row["above"], r"^\d+\.\d+\.\d+$", tid)
            else:
                self.assertNotIn("above", row, tid)

    def test_the_published_file_says_its_system_and_matches_its_schema(self):
        body = switch2_launch.body(self.doc)
        self.assertEqual(body["firmware"], self.doc["firmware"])
        self.assertEqual(schemas.errors(body, schemas.KINDS["switch2"]), [])
        self.assertEqual(schemas.kind_of("platforms/switch/switch2.json"), "switch2")
        self.assertNotIn("name", json.dumps(body["games"]))

    def test_a_sheet_and_its_page_data_say_it(self):
        held = switch2_launch.said(self.doc)["0100152000022000"]
        self.assertEqual(held, {"rule": "update", "above": 1245184, "firmware": self.doc["firmware"], "checked": self.doc["checked"]})
        self.assertEqual(game_pages.facts({"p": "switch", "on_switch2": held})["on_switch2"], held)
        self.assertNotIn("on_switch2", game_pages.facts({"p": "switch"}))

    def test_every_language_has_the_words(self):
        for name in sorted(os.listdir(I18N)):
            with open(os.path.join(I18N, name), encoding="utf-8") as f:
                words = json.load(f)
            for rule in switch2_launch.RULES:
                self.assertIn(f"x_sw2_{rule}", words, name)
            self.assertIn("{system}", words["x_sw2_system"], name)
            self.assertEqual(sorted(re.findall(r"\{\w+\}", words["x_sw2_as_of"])), ["{date}", "{firmware}"], name)


if __name__ == "__main__":
    unittest.main()
