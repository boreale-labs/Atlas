import json
import os
import sys
import tempfile
import unittest
from unittest import mock

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "tools"))
import given  # noqa: E402


class Given(unittest.TestCase):
    def run_with(self, body, series=None):
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, "given.json")
            with mock.patch.object(given.common, "fetch", side_effect=[body, series]), mock.patch.object(given, "first", return_value=["Q7"]), \
                    mock.patch.object(given, "SEED", ("Q3",)), mock.patch.object(sys, "argv", ["given.py", path]), mock.patch("builtins.print"):
                given.main()
            with open(path, encoding="utf-8") as f:
                return json.load(f)

    def test_the_live_sites(self):
        self.assertEqual(self.run_with({"schema": 1, "games": ["Q1", "Q22", "../x", 5]}, {"schema": 1, "series": ["Q9", "../y"]}), {"schema": 1, "games": ["Q1", "Q3", "Q22"], "series": ["Q9"]})

    def test_a_site_of_before_it(self):
        self.assertEqual(self.run_with(None), {"schema": 1, "games": ["Q3", "Q7"], "series": []})

    def test_what_is_not_one_stops_the_build(self):
        for body in ({"schema": 2, "games": []}, {"schema": 1}, [], {"schema": 1, "games": {}}):
            with self.assertRaises(ValueError):
                given.items(body)

    def test_the_first_time(self):
        answer = mock.MagicMock()
        answer.__enter__.return_value.read.return_value = b"<url><loc>https://atlas.boreale.dev/g/Q42/</loc></url>"
        with mock.patch.object(given.urllib.request, "urlopen", return_value=answer):
            self.assertEqual(given.first(), ["Q42"])

    def test_the_addresses_lost_before_it(self):
        self.assertTrue(given.SEED)
        self.assertEqual([q for q in given.SEED if not given._ITEM.match(q)], [])


if __name__ == "__main__":
    unittest.main()
