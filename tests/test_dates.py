import datetime
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "tools"))

import dates  # noqa: E402
import schemas  # noqa: E402

TODAY = datetime.date(2026, 12, 31)
GAME, OLD, TBA, NATIVE = "0100AAAAAAAAA000", "0100BBBBBBBBB000", "0100CCCCCCCCC000", "0400DDDDDDDDD000"
EDITION = "0400AAAAAAAAA001"


def shop(*rows):
    return {"games": {nsuid: {"id": tid, "name": name, "releaseDate": day} for nsuid, tid, name, day in rows}}


def rows(*pairs):
    return {"rows": [{"tid": tid, "slug": slug} for tid, slug in pairs]}


def source(**files):
    return lambda name: files.get(name, {})


class Releases(unittest.TestCase):
    def run_it(self, sheets=None, table=None, **files):
        return dates.releases(source(**files), table or {}, sheets or {}, TODAY)

    def test_each_region_has_its_day_and_id(self):
        got = self.run_it(table={GAME: {"qid": "Q1"}}, **{
            "titledb/US.json": shop(("700101", GAME, "Quiet Pond™", 20270105),
                                    ("700102", GAME, "Quiet Pond Deluxe Edition", 20270105),
                                    ("700103", OLD, "Old Game", 20250101)),
            "titledb/JP.json": shop(("700104", GAME, "静かな池", 20270107))})
        self.assertEqual(got, {GAME: {"name": "Quiet Pond™", "qid": "Q1",
                                      "eshop": {"US": [20270105, "700101"], "JP": [20270107, "700104"]}}})

    def test_sixty_days_back_and_no_further(self):
        got = self.run_it(**{"titledb/US.json": shop(("1", GAME, "A", 20261101), ("2", OLD, "B", 20261031))})
        self.assertEqual(list(got), [GAME])

    def test_a_switch_2_edition_is_its_own_game(self):
        got = self.run_it(sheets={"Q2": {"name": "Quiet Pond"}}, **{"titledb/US.json": shop(
            ("1", GAME, "Quiet Pond", 20200101), ("2", GAME, "Quiet Pond – Nintendo Switch 2 Edition", 20270105))})
        self.assertEqual(got, {EDITION: {"name": "Quiet Pond – Nintendo Switch 2 Edition", "qid": "Q2",
                                         "eshop": {"US": [20270105, "2"]}}})

    def test_games_the_eshop_does_not_list(self):
        sheets = {"Q3": {"name": "Far Star", "release": 20270301},
                  "Q4": {"name": "Deep Well"},
                  "Q5": {"name": "Long Gone", "release": 20260101},
                  "Q6": {"name": "No Word"}}
        got = self.run_it(sheets=sheets, **{
            "igdb/releases.json": {"items": [{"slug": "deep-well", "days": {}, "vague": {"switch-2": [20270101, "year"]}}]},
            "wikidata/others-igdb.json": rows(("Q4", "deep-well"))})
        self.assertEqual(got, {"Q3": {"name": "Far Star", "qid": "Q3", "expected": [20270301, "day"]},
                               "Q4": {"name": "Deep Well", "qid": "Q4", "expected": [20270101, "year"]}})

    def test_a_placeholder_is_not_a_day(self):
        got = self.run_it(**{
            "titledb/US.json": shop(("1", TBA, "Someday", 20261231), ("2", NATIVE, "That Day", 20261231)),
            "igdb/releases.json": {"items": [{"slug": "someday", "days": {}, "vague": {"switch": [20270101, "quarter"]}}]},
            "wikidata/switch-igdb.json": rows((TBA, "someday"))})
        self.assertEqual(got[TBA], {"name": "Someday", "eshop": {"US": [0, "1"]}, "expected": [20270101, "quarter"]})
        self.assertEqual(got[NATIVE]["eshop"], {"US": [20261231, "2"]})

    def test_the_end_of_a_period(self):
        self.assertEqual(dates.last_day([20270101, "quarter"]), 20270331)
        self.assertEqual(dates.last_day([20280201, "month"]), 20280229)
        self.assertEqual(dates.last_day([20270101, "year"]), 20271231)

    def test_the_schema_takes_it(self):
        body = {"schema": 1, "generated": "2026-12-31", "games": {GAME: {"name": "A", "eshop": {"US": [20270105, "1"]}},
                                                                  "Q4": {"name": "B", "qid": "Q4", "expected": [20270101, "year"]}}}
        self.assertEqual(schemas.errors(body, schemas.KINDS["dates"]), [])


if __name__ == "__main__":
    unittest.main()
