"""tools/critics.py: which of Wikidata's review scores (P444) make a game's critics' average."""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "tools"))
import critics  # noqa: E402

E = "http://www.wikidata.org/entity/"
OPENCRITIC, CRITICDB, KRITIKANSTVO, METACRITIC = (E + q for q in critics.BY)
AVERAGE, RECOMMEND, METASCORE = E + "Q114712322", E + "Q119576498", E + "Q106515043"


def row(game, by, score, count, method=None, on=""):
    out = {"game": E + game, "by": by, "score": score, "count": count, "on": on}
    return {**out, "method": method} if method else out


def read(platform, *rows):
    return critics.read(lambda name: {"rows": list(rows)} if name == critics.SOURCE else {}, platform)


class Critics(unittest.TestCase):
    def test_score_of(self):
        self.assertEqual([critics.score_of(v) for v in ("80/100", "80.5 / 100", "0/100")], [80, 80.5, 0])
        for bad in ("84%", "8.5/10", "101/100", "-1/100", "nan/100", "84", "A+", "", None):
            self.assertIsNone(critics.score_of(bad), bad)

    def test_count_of(self):
        blank = "http://www.wikidata.org/.well-known/genid/06bbd14e8fb318f31861d45c712357df"      # Wikidata's "unknown value"
        self.assertEqual([critics.count_of(v) for v in ("12", "3.0", "-4", "inf", "nan", "", None, blank)], [12, 3, 0, 0, 0, 0, 0, 0])

    def test_the_most_reviews_win(self):
        self.assertEqual(read("ps5", row("Q1", CRITICDB, "74/100", "13", E + "Q132178503"), row("Q1", OPENCRITIC, "70.6/100", "50", AVERAGE),
                              row("Q2", KRITIKANSTVO, "81/100", "15")),
                         {"Q1": [71, 50, "OpenCritic"], "Q2": [81, 15, "Kritikanstvo"]})

    def test_a_share_of_recommendations_is_no_average(self):
        self.assertEqual(read("switch", row("Q1", OPENCRITIC, "71/100", "50", AVERAGE), row("Q1", OPENCRITIC, "39%", "54", RECOMMEND)),
                         {"Q1": [71, 50, "OpenCritic"]})
        self.assertEqual(read("switch", row("Q1", OPENCRITIC, "39/100", "54", RECOMMEND), row("Q2", OPENCRITIC, "60/100", "9")), {})

    def test_what_is_left_out(self):
        self.assertEqual(read("ps4", row("Q1", OPENCRITIC, "90/100", "2", AVERAGE),       # too few reviews
                              row("Q2", E + "Q337535", "95/100", "90000"),                # Steam's players
                              row("Q3", METACRITIC, "8.4/10", "900", on="Q5014725")), {})   # Metacritic's players
        self.assertEqual(critics.read(lambda name: {}, "ps4"), {})                         # not collected yet

    def test_metacritic_is_a_machines(self):
        rows = [row("Q1", METACRITIC, "88/100", "40", METASCORE, on="Q5014725 Q1406"), row("Q2", METACRITIC, "77/100", "20", METASCORE)]
        self.assertEqual(read("ps4", *rows), {"Q1": [88, 40, "Metacritic"]})
        self.assertEqual(read("switch", *rows), {})

    def test_by_a_platforms_ids(self):
        scores = critics.of({"Q1": [71, 50, "OpenCritic"]}, {"900010": "Q1", "900020": "Q2"})
        games = {"900010": {"name": "Amber Lantern"}, "900020": {"name": "Quiet Pond"}}
        self.assertEqual(critics.attach(games, scores), 1)
        self.assertEqual(games["900010"]["critics"], [71, 50, "OpenCritic"])
        self.assertNotIn("critics", games["900020"])
        self.assertEqual(critics.weighed(scores), {"900010": (50, 71)})


if __name__ == "__main__":
    unittest.main()
