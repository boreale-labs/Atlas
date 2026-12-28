import contextlib
import io
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "tools"))
import wdfacts  # noqa: E402


def src_of(files):
    return lambda name: {"rows": files[name]} if name in files else {}


class Queries(unittest.TestCase):
    def test_a_query_for_each_group(self):
        names = [n for n, _ in wdfacts.queries()]
        self.assertEqual(names, list(wdfacts.GROUPS) + ["facts-wiki", "facts-awards", "remakes"])
        self.assertEqual(len(names), 12)

    def test_labels_only_where_the_value_is_an_item(self):
        with_labels = wdfacts.query(("P908",), True)
        self.assertIn("rdfs:label", with_labels)
        self.assertIn("SELECT ?qid ?p ?label", with_labels)
        plain = wdfacts.query(("P856",), False)
        self.assertNotIn("rdfs:label", plain)
        self.assertIn("SELECT ?qid ?p ?v", plain)
        self.assertIn("wdt:P400", plain)               # a game with a platform


class Ratings(unittest.TestCase):
    def test_labels(self):
        self.assertEqual(wdfacts.age("P908", "PEGI 12"), ["PEGI", "12"])
        self.assertEqual(wdfacts.age("P914", "USK 6"), ["USK", "6"])
        self.assertEqual(wdfacts.age("P852", "Everyone 10+"), ["ESRB", "E10+"])
        self.assertEqual(wdfacts.age("P852", "Mature 17+"), ["ESRB", "M"])
        self.assertEqual(wdfacts.age("P853", "B (Ages 12 and up)"), ["CERO", "B"])
        self.assertEqual(wdfacts.age("P853", "Z (Ages 18 and up only)"), ["CERO", "Z"])

    def test_what_is_none(self):
        for prop, label in (("P908", "PEGI 99"), ("P908", "Q14915515"), ("P852", "Pending"), ("P853", "Ages 12"), ("P1", "PEGI 12"), ("P908", None)):
            self.assertIsNone(wdfacts.age(prop, label), (prop, label))


class Facts(unittest.TestCase):
    FILES = {
        "wikidata/facts-website.json": [{"qid": "Q1", "v": "https://example.org/a"}, {"qid": "Q1", "v": "https://example.org/b"},
                                        {"qid": "Q2", "v": "javascript:alert(1)"}, {"qid": "Q3", "v": "http://example.org/with space"},
                                        {"qid": "not a qid", "v": "https://example.org/x"}],
        "wikidata/facts-pcgw.json": [{"qid": "Q1", "v": "Amber_Lantern"}, {"qid": "Q2", "v": "bad/id"}],
        "wikidata/facts-awards.json": [{"qid": "Q1", "p": "award", "label": "Golden Lantern Game of the Year", "v": "2021"},
                                       {"qid": "Q1", "p": "award", "label": "Marsh Award for Best Game", "v": ""},
                                       {"qid": "Q1", "p": "award", "label": "Golden Lantern Game of the Year", "v": "2021"},
                                       {"qid": "Q1", "p": "award", "label": "Q12345", "v": "2020"},
                                       {"qid": "Q1", "p": "award", "label": "Old Award for Best Game", "v": "1999"}],
        "wikidata/facts-wiki.json": [{"qid": "Q1", "p": "wiki", "lang": "fr", "v": "Lanterne_d%27ambre"},
                                     {"qid": "Q1", "p": "wiki", "lang": "en", "v": "Amber_Lantern"},
                                     {"qid": "Q1", "p": "wiki", "lang": "xx", "v": "Other"},
                                     {"qid": "Q1", "p": "wiki", "lang": "de", "v": "with space"}],
        "wikidata/facts-youtube.json": [{"qid": "Q1", "v": f"abcdefghij{i}"} for i in range(5)] + [{"qid": "Q1", "v": "short"}],
        "wikidata/facts-age.json": [{"qid": "Q1", "p": "P908", "label": "PEGI 16"}, {"qid": "Q1", "p": "P908", "label": "PEGI 12"},
                                    {"qid": "Q1", "p": "P852", "label": "Teen"}, {"qid": "Q1", "p": "P853", "label": "C (Ages 15 and up)"},
                                    {"qid": "Q1", "p": "P914", "label": "USK 12"}, {"qid": "Q2", "p": "P908", "label": "PEGI 99"}],
        "wikidata/facts-people.json": [{"qid": "Q1", "p": "P57", "label": "Ann"}, {"qid": "Q1", "p": "P57", "label": "Bo"},
                                       {"qid": "Q1", "p": "P57", "label": "Cy"}, {"qid": "Q1", "p": "P57", "label": "Di"},
                                       {"qid": "Q1", "p": "P86", "label": "Eve"}, {"qid": "Q1", "p": "P58", "label": "Q99999"},
                                       {"qid": "Q1", "p": "P1", "label": "Nobody"}],
        "wikidata/facts-engine.json": [{"qid": "Q1", "p": "P408", "label": "Unity"}, {"qid": "Q1", "p": "P408", "label": "Unity"},
                                       {"qid": "Q1", "p": "P408", "label": "Godot"}, {"qid": "Q1", "p": "P408", "label": "Source"}],
        "wikidata/facts-setting.json": [{"qid": "Q1", "p": "P840", "label": "Tokyo"}, {"qid": "Q1", "p": "P840", "label": "Oslo"},
                                        {"qid": "Q1", "p": "P2408", "label": "1980s"}, {"qid": "Q1", "p": "P840", "label": "Paris"},
                                        {"qid": "Q1", "p": "P840", "label": "Q42"}],
        "wikidata/facts-origin.json": [{"qid": "Q1", "p": "P144", "label": "A Novel"}, {"qid": "Q1", "p": "P144", "label": "A Film"},
                                       {"qid": "Q1", "p": "P144", "label": "A Comic"}],
        "wikidata/facts-sales.json": [{"qid": "Q1", "p": "P2664", "v": "1500000"}, {"qid": "Q1", "p": "P2664", "v": "4000000.0"},
                                      {"qid": "Q1", "p": "P2664", "v": "12"}, {"qid": "Q1", "p": "P2664", "v": "x"},
                                      {"qid": "Q3", "p": "P2664", "v": "99999999999"}],
    }

    def test_facts(self):
        got = wdfacts.facts(src_of(self.FILES))
        self.assertEqual(got["Q1"]["web"], "https://example.org/a")          # the first, in a fixed order
        self.assertEqual(got["Q1"]["pcgw"], "Amber_Lantern")
        self.assertEqual(got["Q1"]["wiki"], {"en": "Amber_Lantern", "fr": "Lanterne_d%27ambre"})   # the site's languages, a clean address
        self.assertEqual(got["Q1"]["awards"], [["Golden Lantern Game of the Year", 2021], ["Old Award for Best Game", 1999],
                                               ["Marsh Award for Best Game", 0]])      # newest first, a year or none, no bare item
        self.assertIn("P166", wdfacts.awards_query())
        self.assertIn("schema:about", wdfacts.wiki_query("en"))
        self.assertIn("facts-wiki", [n for n, _ in wdfacts.queries()])
        self.assertEqual(len(got["Q1"]["yt"]), wdfacts.VIDEOS)                # 11 characters, three at most
        self.assertEqual(got["Q1"]["age"], [["ESRB", "T"], ["CERO", "C"], ["PEGI", "12"], ["USK", "12"]])    # one for a system, by property
        self.assertEqual(got["Q1"]["team"], {"director": ["Ann", "Bo", "Cy"], "composer": ["Eve"]})
        self.assertEqual(got["Q1"]["engine"], ["Godot", "Source"])      # two at most, in the label order
        self.assertEqual(got["Q1"]["setting"], ["1980s", "Oslo", "Paris"])  # three at most, in the label order, no bare item
        self.assertEqual(got["Q1"]["based_on"], ["A Comic", "A Film"])       # two at most
        self.assertEqual(got["Q1"]["sold"], 4_000_000)                         # the most, a believable number
        self.assertNotIn("Q2", got)                                           # nothing it says is kept
        self.assertNotIn("Q3", got)

    def test_remakes(self):
        rows = [{"qid": "Q2", "p": "remake", "v": "Q1"}, {"qid": "Q2", "p": "remake", "v": "Q3"}, {"qid": "Q4", "p": "remake", "v": "Q4"},
                {"qid": "Q5", "p": "remake", "v": "x"}]
        self.assertEqual(wdfacts.remakes(src_of({"wikidata/remakes.json": rows})), {"Q2": {"Q1", "Q3"}})
        self.assertEqual(wdfacts.remakes(src_of({})), {})
        self.assertIn("P4969", wdfacts.remakes_query())

    def test_the_pages_a_wiki_at_a_time(self):
        asked = []

        def ask(query):
            asked.append(query)
            if len(asked) == 2:
                raise ValueError("cut short")
            return [{"qid": {"value": "Q1"}}]
        with contextlib.redirect_stderr(io.StringIO()):
            self.assertEqual(len(wdfacts.wiki_rows(ask)), len(wdfacts.WIKIS))
            self.assertEqual(len(asked), len(wdfacts.WIKIS) + 1)        # the one cut short asked again

            def never(query):
                raise ValueError("cut short")
            with self.assertRaises(ValueError):                         # the last run's file is kept, whole
                wdfacts.wiki_rows(never)

    def test_without_the_files(self):
        self.assertEqual(wdfacts.facts(lambda name: {}), {})

    def test_the_rows_order_does_not_decide(self):
        files = {k: list(reversed(v)) for k, v in self.FILES.items()}
        self.assertEqual(wdfacts.facts(src_of(files)), wdfacts.facts(src_of(self.FILES)))



class Websites(unittest.TestCase):
    def test_a_dead_one_gives_way_to_the_games_other(self):
        dead = {"since": "2027-01-04", "last": "2027-01-11", "checks": 2, "gone_since": "2027-01-04"}
        files = {"wikidata/facts-website.json": {"rows": [{"qid": "Q1", "v": "https://example.org/a"},
                                                          {"qid": "Q1", "v": "https://example.org/b"},
                                                          {"qid": "Q2", "v": "https://example.org/a"}]},
                 "websites/answers.json": {"pages": {"https://example.org/a": dead}}}
        self.assertEqual(wdfacts.facts(lambda name: files.get(name, {})), {"Q1": {"web": "https://example.org/b"}})

if __name__ == "__main__":
    unittest.main()
