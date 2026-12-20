"""tools/matching.py: games tied by their stores' titles, years and makers, on made-up games."""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "tools"))
import matching  # noqa: E402

SW = "0100A1B2C3D4E000"
SW2 = "0100A1B2C3D5E000"


def cats(**kw):
    return {p: kw.get(p, []) for p in matching.PLATFORMS}


def mk(*names):
    return matching.makers_of(*names)


class Keys(unittest.TestCase):
    def test_title_keys(self):
        self.assertEqual(matching.title_keys("The Amber Lantern™")[0], "amber lantern")
        self.assertEqual(matching.title_keys("Café Noël: Pebble & Pilots")[0], "cafe noel pebble and pilots")
        key, loose = matching.title_keys("Amber Lantern - Definitive Edition")
        self.assertEqual((key, loose), ("amber lantern definitive edition", "amber lantern"))
        self.assertIsNone(matching.title_keys("Amber Lantern")[1])

    def test_makers(self):
        self.assertEqual(mk("Pebble Pilots Games, Inc."), {"pebble"})
        self.assertEqual(mk("Pebble Games", "Lantern Studios"), {"pebble", "lantern"})
        self.assertEqual(mk(None, ""), set())

    def test_year_of(self):
        self.assertEqual(matching.year_of(20210314), 2021)
        self.assertEqual(matching.year_of(1689693009), 2023)       # a Unix time, as Steam gives it
        self.assertEqual(matching.year_of("2012.04.17"), 2012)
        self.assertEqual(matching.year_of("2019-05-01T00:00:00Z"), 2019)
        self.assertEqual((matching.year_of(0), matching.year_of(None), matching.year_of("")), (0, 0, 0))

    def test_score(self):
        same = ((2020, {"pebble"}), (2021, {"pebble"}))
        self.assertEqual(matching.score(*same), (0.95, "title+year+maker"))
        self.assertEqual(matching.score((2020, {"a"}), (2021, {"b"})), (0.8, "title+year"))
        self.assertEqual(matching.score((2020, {"a"}), (2024, {"b"}))[0], 0.4)
        self.assertEqual(matching.score((2020, {"a"}), (2030, {"b"}))[0], 0.0)      # a remake's years apart
        self.assertEqual(matching.score((2020, {"a"}), (0, {"b"}))[0], 0.5)         # no year, no maker: a title
        self.assertEqual(matching.score(*same, loose=True)[0], 0.85)


class Link(unittest.TestCase):
    def link(self, games, **kw):
        return matching.link(games, cats(**kw))

    def test_new_group_and_confidence(self):
        games, inferred, review, report = self.link(
            {}, steam=[("900010", "Amber Lantern", 2020, mk("Pebble Games"))],
            switch=[(SW, "AMBER LANTERN™", 2021, mk("Pebble Games Inc"))])
        key = next(iter(games))
        self.assertTrue(key.startswith("match:"))
        self.assertEqual(games[key], {"steam": ["900010"], "switch": [SW]})
        self.assertEqual(inferred[key]["steam"], {"confidence": 0.95, "by": "title+year+maker"})
        self.assertEqual((report["new"], report["linked"], review), (1, 1, []))
        self.assertEqual(self.link({}, steam=[("900010", "Amber Lantern", 2020, mk("Pebble"))],
                                   switch=[(SW, "Amber Lantern", 2021, mk("Pebble"))])[0].keys(), games.keys())   # stable

    def test_joins_the_group_that_has_one_side(self):
        games, inferred, _, report = self.link(
            {"Q900001": {"steam": ["900010"]}},
            steam=[("900010", "Amber Lantern", 2020, set())],
            switch=[(SW, "Amber Lantern", 2020, set())])
        self.assertEqual(games, {"Q900001": {"steam": ["900010"], "switch": [SW]}})
        self.assertEqual(inferred, {"Q900001": {"switch": {"confidence": 0.8, "by": "title+year"}}})
        self.assertEqual(report["joined"], 1)

    def test_two_games_of_one_platform_are_not_guessed(self):
        games, inferred, _, report = self.link(
            {}, steam=[("1", "Amber Lantern", 2020, mk("Pebble")), ("2", "Amber Lantern", 2020, mk("Pebble"))],
            switch=[(SW, "Amber Lantern", 2020, mk("Pebble"))])
        self.assertEqual((games, inferred, report["ambiguous"]), ({}, {}, 1))

    def test_a_short_title_needs_a_maker(self):
        steam, switch = ("1", "Rush", 2020, mk("A")), (SW, "Rush", 2020, mk("B"))
        games, _, review, _ = self.link({}, steam=[steam], switch=[switch])
        self.assertEqual((games, review), ({}, []))                       # 0.4: counted, not even listed
        games, _, _, _ = self.link({}, steam=[("1", "Rush", 2020, mk("A"))], switch=[(SW, "Rush", 2020, mk("A"))])
        self.assertEqual(len(games), 1)

    def test_years_too_far_apart(self):
        games, _, review, _ = self.link({}, steam=[("1", "Amber Lantern", 2010, mk("A"))],
                                        switch=[(SW, "Amber Lantern", 2024, mk("B"))])
        self.assertEqual((games, review), ({}, []))

    def test_below_the_threshold_is_listed_not_written(self):
        games, inferred, review, report = self.link(
            {}, steam=[("1", "Amber Lantern", 2020, mk("A"))], switch=[(SW, "Amber Lantern", 2022, mk("B"))])
        self.assertEqual((games, inferred, report["review"]), ({}, {}, 1))
        self.assertEqual(review[0][:2], [0.65, "title+years"])
        self.assertEqual([review[0][2][:2], review[0][3][:2]], [["steam", "1"], ["switch", SW]])

    def test_two_groups_already_are_left_alone(self):
        games, inferred, _, report = self.link(
            {"Q1": {"steam": ["1"]}, "Q2": {"switch": [SW]}},
            steam=[("1", "Amber Lantern", 2020, mk("A"))], switch=[(SW, "Amber Lantern", 2020, mk("A"))])
        self.assertEqual((games, inferred, report["conflict"]), ({"Q1": {"steam": ["1"]}, "Q2": {"switch": [SW]}}, {}, 1))

    def test_a_group_with_another_id_there_is_left_alone(self):
        start = {"Q1": {"steam": ["1"], "switch": [SW2]}}
        games, inferred, _, report = self.link(
            start, steam=[("1", "Amber Lantern", 2020, mk("A")), ("2", "Other", 2020, mk("A"))],
            switch=[(SW, "Amber Lantern", 2020, mk("A"))])
        self.assertEqual((games, inferred, report["conflict"]), (start, {}, 1))

    def test_already_tied_is_not_inferred(self):
        games, inferred, _, report = self.link(
            {"Q1": {"steam": ["1"], "switch": [SW]}},
            steam=[("1", "Amber Lantern", 2020, mk("A"))], switch=[(SW, "Amber Lantern", 2020, mk("A"))])
        self.assertEqual((inferred, report.get("already")), ({}, 1))

    def test_an_edition_is_one_step_less_sure(self):
        games, inferred, _, _ = self.link(
            {}, steam=[("1", "Amber Lantern", 2020, mk("A"))],
            switch=[(SW, "Amber Lantern: Definitive Edition", 2020, mk("A"))])
        self.assertEqual(next(iter(inferred.values()))["steam"], {"confidence": 0.85, "by": "title+year+maker+edition"})
        games, _, review, _ = self.link({}, steam=[("1", "Amber Lantern", 2020, mk("A"))],
                                        switch=[(SW, "Amber Lantern Remastered", 2020, mk("B"))])
        self.assertEqual((games, len(review)), ({}, 1))                   # 0.7: for a person

    def test_the_3ds_and_three_stores(self):
        games, inferred, _, _ = self.link(
            {}, **{"3ds": [("CTR-ABC", "Pebble Pilots", 2014, mk("Lantern"))]},
            switch=[(SW, "Pebble Pilots", 2019, mk("Lantern"))], steam=[("5", "Pebble Pilots", 2019, mk("Lantern"))])
        self.assertEqual(list(games.values()), [{"3ds": ["CTR-ABC"], "steam": ["5"], "switch": [SW]}])

    def test_the_input_is_not_changed(self):
        start = {"Q1": {"steam": ["1"]}}
        self.link(start, steam=[("1", "Amber Lantern", 2020, set())], switch=[(SW, "Amber Lantern", 2020, set())])
        self.assertEqual(start, {"Q1": {"steam": ["1"]}})


class Formats(unittest.TestCase):
    """links.json's `inferred` and links-review.json keep their JSON Schemas (tools/schemas.py)."""

    def test_schemas(self):
        import schemas
        head = {"schema": 1, "generated": "2026-12-15"}
        links = dict(head, games={"match:0123456789ab": {"steam": ["1"], "switch": [SW]}},
                     inferred={"match:0123456789ab": {"switch": {"confidence": 0.95, "by": "title+year+maker"}}})
        self.assertEqual(schemas.errors(links, schemas.KINDS["links"]), [])
        self.assertEqual(schemas.errors(dict(head, games=links["games"]), schemas.KINDS["links"]), [])   # none: as before
        bad = dict(links, inferred={"Q1": {"steam": {"confidence": 2, "by": "x"}}})
        self.assertTrue(schemas.errors(bad, schemas.KINDS["links"]))
        review = dict(head, publish=0.8, games={"steam:1|switch:" + SW: [0.65, "title+years", "A", "A"]})
        self.assertEqual(schemas.errors(review, schemas.KINDS["links-review"]), [])
        self.assertEqual(schemas.kind_of("links-review.json"), "links-review")


if __name__ == "__main__":
    unittest.main()
