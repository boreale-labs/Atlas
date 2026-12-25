"""The series (tools/series.py), the games like a game (tools/nearby.py) and the ties between games (tools/paths.py). The games are made up."""
import json
import os
import re
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "tools"))
import alike  # noqa: E402
import game_pages  # noqa: E402
import nearby  # noqa: E402
import paths  # noqa: E402
import series  # noqa: E402
from alike import Entry, Games  # noqa: E402

FRAME = {k: "" for k in ("head", "top", "foot", "share")}
CATALOG = {"x_count": "{n} games", "x_no_day": "Date unknown", "x_series": "Series"}


class World:
    """Games of two platforms: `add(id, name, …)` for one of its own on a platform, with its sheet."""

    def __init__(self):
        self.entries, self.sheets, self.raw = [], {"steam": {}, "gog": {}}, {"steam": {}, "gog": {}}

    def add(self, gid, name, day="", series_=(), platform="steam", renown=50, companies=("fern studio",), traits=None, **more):
        sheet = {"name": name, "traits": {"developers": ["Fern Studio"], **(traits or {})}, **({"first_release": day} if day else {})}
        self.sheets[platform][gid] = sheet
        self.raw[platform][gid] = [list(s) for s in series_]
        self.entries.append(Entry((platform, gid), {platform: gid}, name, alike.key(name), renown=renown, companies=companies, studio=more.pop("studio", ""), item=more.pop("item", ""), **more))

    def build(self, out, given=(), bundles=()):
        games = Games(self.entries)
        return games, series.build(out, games, {}, self.sheets, {"steam": set(), "gog": set()}, self.raw, bundles, {}, "2026-12-25", given)


MOSS = ("Q10", "Moss")


class Series(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.out, self.world = self.tmp.name, World()

    def names(self, given=(), bundles=(), item="Q10"):
        return [g["name"] for g in self.world.build(self.out, given, bundles)[1][item]["games"]]

    def three(self):
        for gid, name, day in (("3", "Moss 3", "2012-05"), ("1", "Moss", "2001-02-03"), ("2", "Moss 2", "2006")):
            self.world.add(gid, name, day, [MOSS])

    def test_in_the_order_they_came_out_those_without_a_date_last(self):
        self.three()
        self.world.add("9", "Moss Tactics", "", [MOSS])
        self.assertEqual(self.names(), ["Moss", "Moss 2", "Moss 3", "Moss Tactics"])

    def test_neither_date_nor_renown_is_left_out(self):
        self.three()
        self.world.add("9", "Moss Mobile", "", [MOSS], renown=0)
        self.assertNotIn("Moss Mobile", self.names())

    def test_two_are_no_series_unless_its_address_was_given(self):
        self.world.add("1", "Moss", "2001", [MOSS])
        self.world.add("2", "Moss 2", "2003", [MOSS])
        self.assertEqual(self.world.build(self.out)[1], {})
        self.assertEqual(self.names(given=["Q10"]), ["Moss", "Moss 2"])

    def test_a_game_and_its_versions_no_source_ties_are_one(self):
        self.three()
        self.world.add("7", "Moss 2", "2006-08-01", [MOSS], platform="gog", renown=20, companies=("other",), item="Q7")
        found = next(g for g in self.world.build(self.out)[1]["Q10"]["games"] if g["name"] == "Moss 2")
        self.assertEqual(found["platforms"], {"steam": "2", "gog": "7"})
        with open(os.path.join(self.out, "x", "series.json"), encoding="utf-8") as f:
            keys = json.load(f)["series"]["Q10"]
        self.assertTrue(any({"steam/2", "gog/7"} <= set(k.split()) for k in keys))

    def test_a_remake_of_the_same_name_years_later_stays(self):
        self.three()
        self.world.entries[1].item = "Q1"
        self.world.add("8", "Moss", "2020-01-01", [MOSS], renown=60, item="Q8", remakes=("Q1",))
        games = self.world.build(self.out)[1]["Q10"]["games"]
        self.assertEqual([g["name"] for g in games].count("Moss"), 2)
        self.assertEqual(next(g for g in games if g.get("released") == "2020-01-01")["remake_of"], {"id": "Q1", "name": "Moss"})

    def test_two_items_of_one_name_are_one_series_and_both_addresses_lead_there(self):
        self.three()
        for gid in "456":
            self.world.add(gid, f"Moss {gid}", f"201{gid}", [("Q11", "MOSS")])
        whole = self.world.build(self.out)[1]
        self.assertEqual(list(whole), ["Q10"])
        self.assertEqual(whole["Q10"]["one"].others, ["Q11"])
        self.assertEqual(list(self.world.build(self.out, given=["Q11"])[1]), ["Q11"], "the one given first keeps its address")

    def test_namesakes_of_two_companies_are_two(self):
        self.three()
        for gid in "456":
            self.world.add(gid, f"Moss Racer {gid}", f"201{gid}", [("Q11", "Moss")], companies=("stone works",))
        self.assertEqual(set(self.world.build(self.out)[1]), {"Q10", "Q11"})

    def test_a_crossover_of_igdb_is_none(self):
        for gid in "123":
            self.world.add(gid, f"Moss {gid}", f"200{gid}", [("igdb:franchise:5", "Moss")])
        self.assertEqual(self.world.build(self.out)[1], {})

    def test_the_words_that_only_file_a_series_are_left_out(self):
        self.assertEqual([series.said(n) for n in ("Moss video game", "list of Moss video games", "Angry Video Game Moss", "Moss Series")], ["Moss", "Moss", "Angry Video Game Moss", "Moss Series"])

    def test_a_sheet_says_its_series(self):
        self.three()
        self.world.build(self.out)
        self.assertEqual(self.world.sheets["steam"]["2"]["series"], [["Q10", "Moss", 3]])

    def site(self, given=()):
        self.three()
        whole = self.world.build(self.out, given)[1]
        for p, sheets in self.world.sheets.items():
            game_pages.write(os.path.join(self.out, "x", p, "g", "0.json"), sheets)
        series.pages(self.out, whole, {}, "2026-12-25", "https://atlas.test/", CATALOG, given, lambda root: FRAME)
        return lambda *at: os.path.join(self.out, "s", *at)

    def test_the_pages_are_whole(self):
        at = self.site(given=["Q99"])
        self.assertEqual(series.errors(self.out), [])
        self.assertEqual(series.errors(os.path.relpath(self.out)), [], "asked from the folder above, as the workflow does")
        with open(at("Q10", "index.html"), encoding="utf-8") as f:
            text = f.read()
        self.assertLess(text.index("Moss 2"), text.index("Moss 3"))
        self.assertIn("VideoGameSeries", text)
        with open(at("given.json"), encoding="utf-8") as f:
            self.assertEqual(json.load(f), {"schema": 1, "series": ["Q10", "Q99"]}, "an address given is kept for the day it is back")

    def test_how_long_they_take_is_on_the_page_alone(self):
        self.three()
        self.world.sheets["steam"]["1"]["playtime"] = [270, 600, 1620, 12, "moss"]
        self.world.sheets["steam"]["2"]["playtime"] = [0, 0, 1620, 2, "moss-2"]        # everything alone is no length
        whole = self.world.build(self.out)[1]
        self.assertEqual(whole["Q10"]["times"], {"steam/1": [270, 12]})
        series.pages(self.out, whole, {}, "2026-12-25", "https://atlas.test/", CATALOG, (), lambda root: FRAME)
        with open(os.path.join(self.out, "s", "Q10", "index.html"), encoding="utf-8") as f:
            self.assertIn('<script type="application/json" id="times">{"steam/1":[270,12]}</script>', f.read())
        with open(os.path.join(self.out, "s", "Q10.json"), encoding="utf-8") as f:
            self.assertNotIn("270", f.read())

    def test_errors_are_seen(self):
        at = self.site()
        with open(at("Q10.json"), encoding="utf-8") as f:
            body = json.load(f)
        body["games"] = [{**body["games"][1], "key": "steam/404"}, body["games"][0], body["games"][0]]
        game_pages.write(at("Q10.json"), body)
        found = " ".join(series.errors(self.out))
        self.assertIn("a game twice, or not in the order", found)
        self.assertIn("steam/404 opens no sheet", found)


class Words(unittest.TestCase):
    def test_every_word_the_pages_say_is_published(self):
        root = os.path.join(os.path.dirname(__file__), "..", "site", "assets")
        for script in ("series.js", "pagedress.js"):
            with open(os.path.join(root, script), encoding="utf-8") as f:
                said = set(re.findall(r'say\("(\w+)"', f.read()))
            self.assertTrue(said)
            self.assertEqual({k for k in said if k not in game_pages.TEXTS and not k.startswith(("x_g_", "x_se_", "x_tf_"))}, set(), script)


def notions(*genres):
    return {"genres": list(genres), "themes": ["dark"], "moods": ["quiet"], "gameplay": ["maps"]}


class Nearby(unittest.TestCase):
    def setUp(self):
        self.world = World()
        self.world.add("1", "Moss", traits=notions("caves", "jumping"), studio="fern", series="Moss")
        self.world.add("2", "Moss 2", traits=notions("caves", "jumping"), studio="fern", series="Moss")
        self.world.add("3", "Amber Lantern", traits=notions("caves", "jumping"), companies=("stone",), studio="stone")
        self.world.add("4", "Duskfall", traits=notions("caves"), companies=("reed",), studio="reed", renown=20)
        for i in range(10, 40):
            self.world.add(str(i), f"Racer {i} of Hills", traits={"genres": ["racing"], "themes": ["sport"], "moods": ["loud"], "gameplay": ["laps"]}, companies=(f"c{i}",), studio=f"c{i}")
        self.games = Games(self.world.entries)
        self.near = nearby.Nearby(self.games, self.world.sheets, {})
        self.me = self.world.entries[0]

    def test_the_nearest_first_and_none_that_is_of_another_kind(self):
        names = [e.name for e, _ in self.near.of(self.me)]
        self.assertEqual([n for n in names if n not in ("Moss", "Moss 2")], ["Amber Lantern", "Duskfall"])

    def test_they_fill_the_row_without_its_series(self):
        found, _ = self.games.sort_out(self.me, [], more=self.near.rows(self.me), most=6)
        self.assertEqual([e.name for e, *_ in found], ["Amber Lantern", "Duskfall"])
        self.assertEqual(self.games.sort_out(self.me, [(self.world.entries[2], 60, [])], more=self.near.rows(self.me), most=1)[0][0][0].name, "Amber Lantern")

    def test_what_two_share_the_rarest_first(self):
        self.assertEqual(self.near.shared(self.me, self.world.entries[2])[0], "g:jumping")

    def test_little_known_of_gives_none(self):
        self.world.sheets["steam"]["1"]["traits"] = {"genres": ["caves"]}
        self.assertEqual(nearby.Nearby(self.games, self.world.sheets, {}).of(self.me), [])

    def test_the_ties_between_games(self):
        with tempfile.TemporaryDirectory() as out:
            refs = [f"{e.ref[0]}/{e.ref[1]}" for e in self.world.entries]
            game_pages.write(os.path.join(out, "x", "sky", "0.json"), {"games": [[r, "", ""] for r in refs]})
            paths.build(out, self.games, self.world.sheets, self.near, {})
            self.assertEqual(paths.errors(out), [])
            with open(os.path.join(out, "x", "paths.json"), encoding="utf-8") as f:
                body = json.load(f)
            self.assertEqual(body["studios"], [["Fern Studio", [0, 1]]])
            self.assertIn(2, [t[0] for t in body["near"][0]])
            self.assertNotIn(1, [t[0] for t in body["near"][0]], "its own series is a tie of its own")
            body["near"][0].append([0, 0])
            game_pages.write(os.path.join(out, "x", "paths.json"), body)
            self.assertIn("tied to none", paths.errors(out)[0])


if __name__ == "__main__":
    unittest.main()
