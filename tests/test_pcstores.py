"""tools/pcstores.py: Ubisoft Connect's and Battle.net's files, from Wikidata's rows and the accounts Steam's pages ask for."""
import contextlib
import datetime
import io
import json
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "tools"))
import collect  # noqa: E402
import pcstores  # noqa: E402
import platforms  # noqa: E402
import schemas  # noqa: E402

UBISOFT, BATTLENET = (pcstores.MACHINES[p][0] for p in ("ubisoft", "battlenet"))
ITEM = "http://www.wikidata.org/entity/"


def app(name, maker, kind=0):
    return {"type": kind, "name": name, "basic_info": {"developers": [{"name": maker}], "publishers": [{"name": maker}]}}


APPS = {"900010": app("Amber Lantern", "Ubisoft Montreal"), "900011": app("Moss Road", "Ubisoft"), "900012": app("Frost Harbor", "Blizzard Entertainment"),
        "900013": app("Quiet Pond", "Tiny Owl"), "900014": app("Amber Lantern Pass", "Ubisoft", 4), "900015": app("Lone Kite", "Ubisoft")}
SOURCES = {
    "wikidata/pcstores.json": {"rows": [
        {"tid": f"{ITEM}Q1", "platform": ITEM + UBISOFT, "links": "20", "name": "Amber Lantern", "article": "https://en.wikipedia.org/wiki/Amber_Lantern"},
        {"tid": f"{ITEM}Q3", "platform": ITEM + BATTLENET, "links": "9", "nameMul": "Echo"}]},
    "wikidata/pcstores-dates.json": {"rows": [{"tid": f"{ITEM}Q1", "date": "2020-05-01T00:00:00Z", "precision": "11"}]},
    "wikidata/pcstores-genres.json": {"rows": [{"tid": f"{ITEM}Q1", "value": f"{ITEM}Q900100", "valueLabel": "platformer"}]},
    "wikidata/steam.json": {"rows": [{"tid": a, "item": f"{ITEM}{q}", "links": "5"} for a, q in (("900010", "Q1"), ("900011", "Q2"), ("900012", "Q4"))]},
    "steam-store/apps.json": {"games": APPS},
    "steam-store/accounts.json": {"games": {"900010": "Ubisoft Account (Supports Linking to Steam Account)", "900011": "Uplay Account Required",
                                            "900012": "Battle.net Account", "900013": "Tiny Owl Account", "900015": "Ubisoft Account"}}}


def src(name):
    return SOURCES.get(name, {})


def quiet(call):
    with contextlib.redirect_stderr(io.StringIO()) as said:
        return call(), said.getvalue()


class Stores(unittest.TestCase):
    def test_games(self):
        got, said = quiet(lambda: pcstores.machines_of(src))
        self.assertEqual({p: sorted(g) for p, g in got.items()}, {"ubisoft": ["Q1", "Q2"], "battlenet": ["Q3", "Q4"]})
        self.assertEqual(got["ubisoft"]["Q1"], {"name": "Amber Lantern", "first_release": "2020-05-01", "steam_account": ["900010"],
                                                "genres": [["Q900100", "platformer"]]})        # its day is the game's, not the store's
        self.assertEqual(got["ubisoft"]["Q2"]["name"], "Moss Road")
        self.assertEqual(got["ubisoft"]["Q2"]["publishers"], [["name:ubisoft", "Ubisoft"]])
        self.assertEqual(got["battlenet"]["Q3"]["name"], "Echo")
        self.assertIn("of 1 Wikidata does not know", said)

    def test_machines_by_game(self):
        got, _ = quiet(lambda: pcstores.machines_by_game(src))
        self.assertEqual(got, {"Q1": ["ubisoft"], "Q2": ["ubisoft"], "Q3": ["battlenet"], "Q4": ["battlenet"]})

    def test_the_pages_of_both(self):
        got, _ = quiet(lambda: pcstores.views_known(src))
        self.assertEqual(got, {"Q1": (20, "Amber_Lantern"), "Q3": (9, None), "Q2": (5, None), "Q4": (5, None)})

    def test_files(self):
        with tempfile.TemporaryDirectory() as out:
            quiet(lambda: pcstores.consolidate(src, out, None, datetime.date(2026, 12, 25)))
            for pid in pcstores.MACHINES:
                for kind in ("games", "popular", "similar", "upcoming"):
                    with open(os.path.join(out, f"platforms/{pid}/{kind}.json"), encoding="utf-8") as f:
                        self.assertEqual(schemas.errors(json.load(f), schemas.KINDS[kind]), [], f"{pid} {kind}")

    def test_nothing_collected(self):
        self.assertEqual(quiet(lambda: pcstores.machines_of(lambda name: {}))[0], {"ubisoft": {}, "battlenet": {}})

    def test_the_lists_are_said_partial(self):
        got = platforms.registry(datetime.date(2026, 12, 25))["platforms"]
        self.assertEqual(sorted(p for p, e in got.items() if e.get("partial")), sorted(pcstores.MACHINES))
        self.assertIn(f"wd:{pcstores.ADDED['battlenet'][0]}", pcstores.GAMES)


class Accounts(unittest.TestCase):
    def test_whose_pages_are_read(self):
        self.assertEqual(pcstores.asked(APPS), ["900010", "900011", "900012", "900015"])

    def test_a_quarter_a_week(self):
        asked = []

        def fetch(url):
            asked.append(url)
            return {url.split("=")[1].split("&")[0]: {"data": {"ext_user_account_notice": "Ubisoft Account"}}}
        first, _ = quiet(lambda: collect.steam_accounts(APPS, {}, 0, fetch))
        self.assertEqual((len(asked), set(first.values())), (4, {"Ubisoft Account"}))
        for week in range(4):
            quiet(lambda week=week: collect.steam_accounts(APPS, first, week, fetch))
        self.assertEqual(len(asked), 8)                       # each once more in the four weeks

    def test_a_page_not_read_keeps_the_last_answer(self):
        def fetch(url):
            raise OSError("refused")
        got, _ = quiet(lambda: [collect.steam_accounts(APPS, {"900010": "Ubisoft Account"}, w, fetch) for w in range(4)])
        self.assertEqual(got, [{"900010": "Ubisoft Account"}] * 4)
        self.assertEqual(quiet(lambda: collect.steam_accounts(APPS, {}, 0, lambda url: {"900010": {"success": False}}))[0], {})


if __name__ == "__main__":
    unittest.main()
