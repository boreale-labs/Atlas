import json
import os
import subprocess
import sys
import tempfile
import unittest
from xml.etree import ElementTree

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "tools"))
import alike  # noqa: E402
import editions  # noqa: E402
import schemas  # noqa: E402
import platforms  # noqa: E402
import site_data  # noqa: E402
import sky  # noqa: E402

ROOT = os.path.join(os.path.dirname(__file__), "..")


def put(base, path, body):
    path = os.path.join(base, path)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(body, f)


def sample(base):
    """A data branch of made-up games: two Switch games, three Steam ones."""
    put(base, "platforms/switch/popular.json", {"schema": 1, "generated": "2026-11-02",
                                      "games": {"0100A1B2C3D4E000": [80, 12, 90], "0100F0F0F0F0F000": [20, 0, 0], "0100D0D0D0D0D000": [30, 0, 0]}})
    put(base, "platforms/switch/games.json", {"schema": 1, "games": {"0100A1B2C3D4E000": {
        "series": [["Q900100", "Amber Saga"]], "developers": [["Q900200", "Tiny Owl"]], "steam": {"app": 900010, "owners": 5000}}}})
    put(base, "platforms/switch/upcoming.json", {"schema": 1, "games": {"0100C0C0C0C0C000": [20261204, "Frost Harbor"]}})
    put(base, "platforms/switch/similar.json", {"schema": 1, "games": {"0100A1B2C3D4E000": [["0100C0C0C0C0C000", 55]]}})
    put(base, "platforms/switch/editions.json", {"schema": 1, "games": {"0100F0F0F0F0F000": "0100A1B2C3D4E000"}})
    put(base, "platforms/steam/popular.json", {"schema": 1, "generated": "2026-11-02",
                                     "games": {"900010": [70, 5, 0], "900020": [40, -3, 0], "900030": [10, 0, 0]}})
    put(base, "platforms/steam/games.json", {"schema": 1, "tags": {"19": "Action"},
                                   "games": {"900010": {"name": "Amber Lantern", "qid": "Q900001", "tags": [19]},
                                             "900020": {"name": "Moss & Märchen"}}})
    put(base, "links.json", {"schema": 1, "games": {"Q900001": {"switch": ["0100A1B2C3D4E000"], "steam": ["900010"],
                                                                "gog": ["amber_lantern"]}}})
    put(base, "index.json", {"schema": 1, "files": {"platforms/switch/popular.json": {"generated": "2026-11-02", "bytes": 120, "sha256": "0" * 16},
                                                    "platforms/switch/games.json": {"generated": "2026-11-02", "bytes": 90, "sha256": "1" * 16}}})


class SiteData(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.data = os.path.join(self.tmp.name, "data")
        self.out = os.path.join(self.tmp.name, "out")
        sample(self.data)
        self.summary = site_data.build(self.data, self.out)

    def tearDown(self):
        self.tmp.cleanup()

    def read(self, path):
        with open(os.path.join(self.out, path), encoding="utf-8") as f:
            return json.load(f)

    def sheet(self, platform, gid):
        lists = self.read(f"x/{platform}/lists.json")
        found = self.read(f"x/{platform}/g/{site_data.shard(gid, lists['shards'])}.json")[gid]
        if not found.get("unified"):
            return found
        # A game on several platforms: its file points to the sheet of all of them, what this one says is an entry there.
        self.assertEqual(sorted(found), ["qid", "unified"])
        whole = self.read(f"x/u/{site_data.shard(found['qid'], self.read('x/u/meta.json')['shards'])}.json")[found["qid"]]
        return {**whole, **next(e for e in whole["platforms"] if e["p"] == platform), **found}

    def test_how_long_a_game_takes(self):
        """One time for every sheet of a game, the one most players answered for; none for a game without an end."""
        times, few = [270, 600, 0, 12, "amber-lantern"], [300, 0, 0, 2, ""]
        site_data.build(self.data, self.out, played={"Q900001": few, "steam/900010": times, "steam/900020": few})
        self.assertEqual([self.sheet(p, g).get("playtime") for p, g in (("steam", "900010"), ("switch", "0100A1B2C3D4E000"), ("steam", "900020"), ("switch", "0100C0C0C0C0C000"))],
                         [times, times, few, None])
        with open(os.path.join(self.data, "platforms/steam/games.json"), encoding="utf-8") as f:
            games = json.load(f)
        games["tags"]["20"], games["tags"]["21"] = "PvP", "Multiplayer"
        games["games"]["900010"]["tags"] = games["games"]["900020"]["tags"] = [20, 21]
        put(self.data, "platforms/steam/games.json", games)
        site_data.build(self.data, self.out, played={"Q900001": few, "steam/900010": times, "steam/900020": few})
        self.assertEqual([self.sheet(p, g).get("playtime") for p, g in (("steam", "900010"), ("switch", "0100A1B2C3D4E000"), ("steam", "900020"))], [None] * 3)

    def test_platforms_and_lists(self):
        self.assertEqual(sorted(self.summary), ["steam", "switch"])
        lists = self.read("x/steam/lists.json")
        self.assertEqual([g[0] for g in lists["popular"]], ["900010", "900020"])      # 900030 has no name to show
        self.assertEqual([g[0] for g in lists["trending"]], ["900010"])
        self.assertEqual(lists["popular"][0][1], "Amber Lantern")
        self.assertEqual(self.read("x/switch/lists.json")["upcoming"][0][:3], ["0100C0C0C0C0C000", "Frost Harbor", 20261204])

    def test_the_first_page_of_all_the_platforms(self):
        everything = self.read("x/all/lists.json")
        self.assertEqual(everything["platform"], "all")
        popular = everything["popular"]
        # A row is its platform's, the platform in front; a game on both platforms is one row, the better ranked's.
        self.assertTrue(all(row[0] in ("steam", "switch") for row in popular))
        # Amber Lantern is on both (links.json): one row, not two.
        self.assertEqual(sum(1 for row in popular if row[1] in ("900010", "0100A1B2C3D4E000")), 1)

    def test_all_lists_keeps_a_game_once_and_the_better_ranked_row(self):
        pool = {"popular": [("Q1", "switch", ["a", "Game", 70, 0, 0]), ("Q1", "steam", ["1", "Game", 80, 0, 0]), ("steam:2", "steam", ["2", "Other", 60, 0, 0])],
                "trending": [("Q1", "switch", ["a", "Game", 70, 5]), ("Q1", "steam", ["1", "Game", 80, 5])],
                "upcoming": [("Q2", "steam", ["3", "Soon", 20270101, 0]), ("Q2", "switch", ["b", "Soon", 20270101, 0])],
                "recent": []}
        lists = site_data.all_lists(pool)
        self.assertEqual([r[:3] for r in lists["popular"]], [["steam", "1", "Game"], ["steam", "2", "Other"]])
        self.assertEqual(lists["trending"][0][:2], ["steam", "1"])     # the same trend: the better known row
        self.assertEqual(lists["upcoming"][0][:2], ["steam", "3"])     # a tie on the day: the big platform
        self.assertEqual(lists["recent"], [])

    def test_all_lists_trending_weighs_the_renown_with_the_rise(self):
        pool = {"trending": [("a", "steam", ["1", "Unknown", 20, 600]), ("b", "steam", ["2", "Known", 80, 150]), ("c", "steam", ["3", "Flat", 90, 0])]}
        lists = site_data.all_lists(pool)
        # 600 % on a renown of 20 is worth less than 150 % on 80 (and no rise is last, whatever the renown).
        self.assertEqual([r[1] for r in lists["trending"]], ["2", "1", "3"])

    def test_sheet(self):
        s = self.sheet("switch", "0100A1B2C3D4E000")
        self.assertEqual(s["popular"], [80, 12, 90])
        self.assertEqual(s["traits"]["series"], ["Amber Saga"])
        self.assertEqual(s["similar"], [["switch", "0100C0C0C0C0C000", "Frost Harbor", 55]])
        self.assertNotIn("editions", s)
        self.assertEqual(s["qid"], "Q900001")
        self.assertEqual(self.sheet("switch", "0100F0F0F0F0F000")["edition_of"], ["0100A1B2C3D4E000", "Amber Lantern"])
        self.assertEqual(self.sheet("steam", "900010")["traits"]["genres"], ["action"])    # the tag "Action" is the genre

    def test_a_switch_sheet_keeps_its_other_regions_ids(self):
        # The same game's title ids in the other regions, for the link to a Bridge: an edition's is not one of them.
        put(self.data, "links.json", {"schema": 1, "games": {"Q900001": {"switch": ["0100A1B2C3D4E000", "0100E0E0E0E0E000", "0100F0F0F0F0F000"], "steam": ["900010"]}}})
        site_data.build(self.data, self.out)
        self.assertEqual(self.sheet("switch", "0100A1B2C3D4E000")["regions"], ["0100E0E0E0E0E000"])
        self.assertNotIn("regions", self.sheet("switch", "0100F0F0F0F0F000"))
        meta = self.read("x/u/meta.json")
        both = next(u for n in range(meta["shards"]) for q, u in self.read(f"x/u/{n}.json").items() if q == "Q900001")
        self.assertEqual({e["p"]: e.get("regions") for e in both["platforms"]}, {"steam": None, "switch": ["0100E0E0E0E0E000"]})

    def test_a_gog_sheet_keeps_the_slug_for_its_store_page(self):
        # GOG's games are keyed by number; the store page wants the slug.
        with tempfile.TemporaryDirectory() as tmp:
            data, out = os.path.join(tmp, "data"), os.path.join(tmp, "out")
            sample(data)
            put(data, "platforms/gog/popular.json", {"schema": 1, "generated": "2026-11-02", "games": {"1207000001": [50, 0, 0]}})
            put(data, "platforms/gog/games.json", {"schema": 1, "games": {
                "1207000001": {"name": "Amber Lantern", "slug": "amber_lantern", "qid": "Q900001"}}})
            site_data.build(data, out)
            self.out = out
            self.assertEqual(self.sheet("gog", "1207000001")["slug"], "amber_lantern")
            with open(os.path.join(out, "x/u/meta.json"), encoding="utf-8") as f:
                meta = json.load(f)
            with open(os.path.join(out, f"x/u/{site_data.shard('Q900001', meta['shards'])}.json"), encoding="utf-8") as f:
                unified = json.load(f)["Q900001"]
            self.assertEqual([e["slug"] for e in unified["platforms"] if e["p"] == "gog"], ["amber_lantern"])

    def unified(self, qid):
        meta = self.read("x/u/meta.json")
        return self.read(f"x/u/{site_data.shard(qid, meta['shards'])}.json")[qid]

    def test_unified_sheet(self):
        u = self.unified("Q900001")
        self.assertEqual(u["qid"], "Q900001")
        self.assertEqual(u["name"], "Amber Lantern")
        self.assertEqual([e["p"] for e in u["platforms"]], ["steam", "switch"])
        self.assertEqual(u["platforms"][0]["popular"], [70, 5, 0])
        self.assertEqual(u["platforms"][1]["popular"], [80, 12, 90])
        self.assertEqual(u["platforms"][1]["steam"]["app"], 900010)
        self.assertEqual(u["traits"], {"genres": ["action"], "series": ["Amber Saga"], "developers": ["Tiny Owl"]})
        self.assertEqual(u["similar"], [["switch", "0100C0C0C0C0C000", "Frost Harbor", 55]])
        self.assertEqual(u["links"], {"gog": ["amber_lantern"]})        # the stores the data has no platform for
        self.assertTrue(self.sheet("switch", "0100A1B2C3D4E000")["unified"])
        self.assertTrue(self.sheet("steam", "900010")["unified"])
        self.assertNotIn("unified", self.sheet("steam", "900020"))      # one platform, no unified sheet
        self.assertEqual(self.read("x/u/meta.json")["games"], 1)

    def test_the_stores_sources_give_the_sheet_its_technical_part(self):
        put(self.data, "sources/steam-store/apps.json", {"schema": 1, "games": {
            "900010": {"appid": 900010, "platforms": {"windows": True, "steam_deck_compat_category": 2}, "languages": [[0, 1], [2, 0]]},
            "900020": {"appid": 900020, "name": "says nothing"}}})
        site_data.build(self.data, self.out)
        self.assertEqual(self.sheet("steam", "900010")["tech"], {"os": ["windows"], "deck": 2, "langs": ["en", "fr"], "voices": ["en"]})
        self.assertNotIn("tech", self.sheet("steam", "900020"))
        self.assertNotIn("tech", self.sheet("switch", "0100A1B2C3D4E000"))
        steam = [e for e in self.unified("Q900001")["platforms"] if e["p"] == "steam"][0]
        self.assertEqual(steam["tech"]["deck"], 2)                      # the sheet of all its platforms keeps each one's

    def test_a_company_is_one_whatever_its_legal_form(self):
        put(self.data, "platforms/steam/games.json", {"schema": 1, "games": {
            "900010": {"name": "A", "developers": [["Q1", "Sega Corporation"]], "publishers": [["Q2", "Sega"]]},
            "900020": {"name": "B", "developers": [["Q1", "SEGA"]], "publishers": [["Q2", "Sega Co., Ltd."]]},
            "900030": {"name": "C", "developers": [["Q1", "Sega"]], "publishers": [["Q2", "Sega"]]}}})
        site_data.build(self.data, self.out)
        facets = self.facets("steam")["facets"]
        self.assertEqual(facets["developers"], [["Sega", 3]])        # the spelling most games use
        self.assertEqual(facets["publishers"], [["Sega", 3]])
        self.assertEqual(self.sheet("steam", "900020")["traits"]["developers"], ["Sega"])

    def test_wikidata_facts_reach_the_sheets(self):
        put(self.data, "sources/wikidata/facts-website.json", {"schema": 1, "rows": [{"qid": "Q900001", "v": "https://example.org/amber"}]})
        put(self.data, "sources/wikidata/facts-age.json", {"schema": 1, "rows": [{"qid": "Q900001", "p": "P908", "label": "PEGI 7"}]})
        site_data.build(self.data, self.out)
        want = {"web": "https://example.org/amber", "age": [["PEGI", "7"]]}
        self.assertEqual(self.sheet("steam", "900010")["wd"], want)
        self.assertEqual(self.sheet("switch", "0100A1B2C3D4E000")["wd"], want)
        self.assertEqual(self.unified("Q900001")["wd"], want)                      # once, for the game
        self.assertNotIn("wd", self.unified("Q900001")["platforms"][0])
        self.assertNotIn("wd", self.sheet("steam", "900020"))

    def test_unify_spellings_and_order(self):
        steam = ("1", {"name": "Amber", "traits": {"developers": ["INNERSLOTH"], "genres": ["action", "puzzle"]}})
        switch = ("2", {"name": "Amber", "traits": {"developers": ["Innersloth", "Tiny Owl"], "genres": ["puzzle"]},
                        "links": {"steam": ["1"], "gog": ["amber"]}})
        u = site_data.unify({"switch": switch, "steam": steam})
        self.assertEqual([e["p"] for e in u["platforms"]], ["steam", "switch"])        # steam first
        self.assertEqual(u["traits"]["developers"], ["INNERSLOTH", "Tiny Owl"])        # one spelling, the first platform's
        self.assertEqual(u["traits"]["genres"], ["puzzle", "action"])                   # on both platforms first
        self.assertEqual(u["links"], {"gog": ["amber"]})

    def test_companies_in_other_scripts_stay_apart_and_notes_go(self):
        games = {"1": {"developers": [[1, "橘子班"]], "publishers": [[9, "Feral Interactive (Mac)"]]},
                 "2": {"developers": [[2, "乌鸦大仙"]], "publishers": [[9, "Feral Interactive"]]},
                 "3": {"developers": [[2, "乌鸦大仙"]], "publishers": [[9, "Feral Interactive (Linux)"]]}}
        spelled = site_data.spellings(games, {})
        self.assertEqual(site_data.trait_names(games["1"], {}, spelled)["developers"], ["橘子班"])
        self.assertEqual(site_data.trait_names(games["2"], {}, spelled)["developers"], ["乌鸦大仙"])
        for gid in games:
            self.assertEqual(site_data.trait_names(games[gid], {}, spelled)["publishers"], ["Feral Interactive"])

    def test_one_spelling_across_games_and_credits(self):
        games = {"1": {"developers": [[1, "Konami"]], "publishers": [[3, "Konami"]]},
                 "2": {"developers": [[2, "Konami Digital Entertainment Co., Ltd."]]},
                 "3": {"developers": [[4, "id Software / Nightdive Studios"]]}}
        spelled = site_data.spellings(games, {})
        self.assertEqual(site_data.trait_names(games["2"], {}, spelled)["developers"], ["Konami"])
        self.assertEqual(site_data.trait_names(games["3"], {}, spelled)["developers"], ["id Software", "Nightdive Studios"])

    def facets(self, platform):
        return self.read(f"x/{platform}/facets.json")

    def page(self, platform, n=0):
        return self.read(f"x/{platform}/browse/{n}.json")

    def rows_of(self, platform, kind, value, n=0):
        """The rows of page n that have a facet value, the gaps added up."""
        number = [v for v, _ in self.facets(platform)["facets"][kind]].index(value)
        for found, gaps in self.page(platform, n)["facets"].get(kind, []):
            if found == number:
                at, last = [], 0
                for gap in gaps:
                    last += gap
                    at.append(last)
                return at
        return []

    def steam_games(self):
        put(self.data, "platforms/steam/games.json", {"schema": 1, "tags": {"19": "Action", "21": "Rare", "22": "Great Soundtrack", "23": "Singleplayer"}, "games": {
            "900010": {"name": "Amber Lantern™", "tags": [19, 21, 22, 23], "release": 20240115, "genres": [["Q1", "Puzzle"], ["Q1", "Puzzle"]],
                       "developers": [["Q5", "SEGA"]], "something_new": {"a": 1}},
            "900020": {"name": "Moss & Märchen", "tags": [19, 22], "release": 20240820, "developers": [["Q6", "Sega"]]},
            "900030": {"name": "Old Stone", "tags": [19, 22, 23], "release": 19991231, "developers": [["Q6", "Sega"]]}}})

    def test_what_two_alike_games_share(self):
        rarity = {("genres", "action"): 900, ("genres", "farm"): 12, ("styles", "pixel_art"): 40}
        mine = {"genres": ["action", "farm"], "styles": ["pixel_art"], "modes": ["single"]}
        other = {"genres": ["farm", "action", "puzzle"], "styles": ["pixel_art"], "modes": ["single"]}
        self.assertEqual(site_data.shared_traits(mine, other, rarity), ["g:farm", "y:pixel_art", "g:action"])   # the rarest first; modes left out
        self.assertEqual(site_data.shared_traits(mine, {}, rarity), [])

    def test_just_out_and_on_this_day(self):
        scores = {"a": [50, 0, 0], "b": [40, 0, 0], "c": [30, 0, 0], "d": [20, 0, 0], "e": [0, 0, 0], "f": [10, 0, 0]}
        games = {"a": {"release": 20261020}, "b": {"release": 20241102}, "c": {"release": 20010101}, "d": {"release": 20200102},
                 "e": {"release": 20261030}, "f": {"release": 20261101}}
        recent, days = site_data.by_release(scores, games, {"f": "a"}, "2026-11-02")
        self.assertEqual(recent, [("a", 20261020)])      # out in the last days; an unscored game and an edition are left out
        self.assertEqual(days["1102"], [("b", 20241102)])
        self.assertNotIn("1020", days)                   # this year's releases are not "on this day"
        self.assertEqual(site_data.by_release(scores, games, {}, None), ([], {}))
        self.assertEqual(self.read("x/steam/days.json")["days"], {})

    def test_an_edition_is_one_game_with_its_game(self):
        names = {"a": "Venetica", "b": "Venetica - Gold Edition", "c": "Venetica: Deluxe Edition", "d": "Other - Gold Edition",
                 "e": "Resident Evil 4", "f": "Resident Evil 4", "g": "Resident Evil 4 Deluxe Edition", "h": "Venetica Gold"}
        companies = {"a": {"deck"}, "b": {"deck"}, "c": {"other studio"}, "d": {"deck"}, "e": {"capcom"}, "f": {"capcom"}, "g": {"capcom"}, "h": {"deck"}}
        order = {"a": 20090101, "e": 20050101, "f": 20230101}
        got = editions.by_name(names, companies, order)
        self.assertEqual(got["b"], "a")
        self.assertEqual(got["h"], "a")
        self.assertNotIn("c", got)                      # another company: another game
        self.assertNotIn("d", got)                      # no game of that name to belong to
        self.assertEqual(got["g"], "e")                 # two games of that name: the one out first
        self.assertNotIn("f", got)                      # a plain name is never an edition
        self.assertEqual(editions.by_name({"a": "Venetica", "b": "Venetica Enhanced Bundle", "c": "Venetica Gold"}, dict.fromkeys("abc", {"deck"}),
                                          {"a": 20230101, "c": 19940101}), {})       # out years before the game: another's
        games = {g: {"developers": ["Deck"]} for g in "ab"}
        pair = {"a": "Venetica", "b": "Venetica: Definitive Edition"}
        self.assertEqual(site_data.edition_map("steam", pair, games, {}), {"b": "a"})
        self.assertEqual(site_data.edition_map("steam", pair, games, {}, {"a": "Q1", "b": "Q2"}.get, {"Q2": {"Q1"}}), {})    # a remake
        self.assertEqual(site_data.edition_map("arcade", pair, games, {"x": "y"}), {"x": "y"})      # an old machine: what its source says
        self.assertEqual(site_data.without_editions("x", [("b", 80), ("a", 70), ("y", 60), ("x", 99)], {"b": "a"}), [("a", 80), ("y", 60)])
        self.assertEqual(site_data.without_editions("a", [("b", 80), ("y", 60)], {"b": "a"}), [("y", 60)])      # its own edition is not a game like it

    def test_the_store_goes_before_the_names(self):
        names = {"a": "Venetica", "b": "Venetica - Gold Edition", "c": "Venetica: Carnival Edition", "d": "Venetica Collection", "e": "Venetica"}
        made = {"c": {"kind": "edition", "of": ["a"]}, "b": {"kind": "bundle", "of": ["a", "z"]}, "x": {"kind": "edition", "of": ["a"]}}
        self.assertEqual(site_data.by_store({"b": "a"}, names, made), {"c": "a"})       # several games: no edition, whatever its name
        self.assertEqual(site_data.by_store({"a": "e"}, names, {"e": {"kind": "edition", "of": ["a"]}}), {"e": "a"})     # not both ways
        # One name, two Wikidata items: two games. An item on one side only: that entry stands for the game.
        same = {"e": {"kind": "edition", "of": ["a"]}}
        self.assertEqual(site_data.by_store({}, names, same, {"a": "Q1", "e": "Q2"}.get), {})
        self.assertEqual(site_data.by_store({}, names, same, lambda g: {"e": "Q2"}.get(g, "")), {"a": "e"})
        # A game sold in packs only: the plainest stands for it, a kind not known is skipped.
        packs = {"b": {"kind": "edition", "of": ["z"]}, "c": {"kind": "edition", "of": ["z"]}, "d": {"kind": "demo", "of": ["a"]}}
        self.assertEqual(site_data.by_store({}, names, packs), {"c": "b"})

    def test_a_bundle_is_not_an_edition_of_a_game_in_it(self):
        sheets = {"gog": {"1": {"name": "Venetica"}, "2": {"name": "Venetica Legendary Edition"}}}
        for bundles, shared in ((set(), True), ({("gog", "2")}, False)):
            _, home = site_data.entries_of(sheets, {}, {"gog": {}}, {}, {}, bundles)
            self.assertEqual(home["gog", "1"].key == home["gog", "2"].key, shared)

    def relations(self, platform, *entries):
        """others() of the first of `entries`, all of them alike 90, 89…"""
        for e in entries:
            e.key = alike.key(e.name)
        return site_data.others(entries[0], [(e, 90 - i, ["g:rpg"] if i else []) for i, e in enumerate(entries[1:])], 
                                alike.Games(entries), platform)

    def test_the_rows_of_a_sheet(self):
        def entry(kind, ref, name, **more):
            return alike.Entry((kind, ref), more.pop("home", {kind: ref}), name, "", **more)
        me = entry("u", "Q1", "Quest 2", home={"steam": "1", "gog": "2"}, companies={"owl"}, release=20100000, item="Q1")
        first = entry("steam", "3", "Quest", release=20050101, companies={"owl"})
        gold = entry("gog", "4", "Quest 2 - Gold Edition", companies={"owl"})
        moss = entry("gog", "5", "Moss: Deluxe Edition", pic="gf00.png")
        found = self.relations("", me, first, gold, moss)
        self.assertEqual(found["family"], ["Quest", [["steam", "3", "Quest", 20050101], ["u", "Q1", "Quest 2", 20100000]]])
        self.assertNotIn("editions", found)                                                          # they are on its shelf (shelf.py)
        self.assertEqual(found["similar"], [["gog", "5", "Moss", 88, "gf00.png", ["g:rpg"]]])        # without its edition's words
        self.assertNotIn("studio", found)

    def test_a_game_is_as_well_known_as_its_edition(self):
        store = {"2": {"kind": "edition"}, "4": {"kind": "bundle"}}
        got = site_data.lifted({"1": [20, 1, 75], "2": [60, 5, 0], "3": [10, 0, 0], "4": [90, 0, 0]}, {"2": "1", "4": "3"}, store)
        self.assertEqual(got["1"], [60, 5, 75])
        self.assertEqual(got["3"], [10, 0, 0])          # a bundle's renown is not that of a game in it

    def test_a_series_is_shown_around_the_game(self):
        mates = [alike.Entry(("steam", str(n)), {"steam": str(n)}, f"Q{n:02d}", f"q{n:02d}", release=20000101 + n * 10000) for n in range(20)]
        undated = alike.Entry(("steam", "x"), {"steam": "x"}, "X", "x")
        self.assertEqual([e.name for e in site_data.around([*mates, undated], mates[10])], [f"Q{n:02d}" for n in range(4, 16)])
        self.assertEqual(site_data.around([*mates, undated], mates[0])[0], mates[0])
        self.assertEqual(site_data.around([*mates, undated], undated)[-1], undated)
        self.assertEqual(site_data.around(mates[:3], mates[1]), mates[:3])

    def test_a_games_first_release_is_the_earliest_its_platforms_say(self):
        got = site_data.unify({"gog": ("1", {"name": "Lantern", "release": 20110310, "first_release": "1999-06-01"}),
                               "ps4": ("Q1", {"name": "Lantern", "first_release": "2001"}), "steam": ("2", {"name": "Lantern"})})
        self.assertEqual(got["first_release"], "1999-06-01")
        self.assertEqual({e["p"]: e.get("release") for e in got["platforms"]}, {"gog": 20110310, "ps4": None, "steam": None})

    def test_first_day(self):
        self.assertEqual(site_data.first_day({"release": 20160102, "first_release": "1986"}), 19860000)
        self.assertEqual(site_data.first_day({"release": 19850102, "first_release": "1986-09"}), 19850102)
        self.assertEqual(site_data.first_day({"release": 99991231}), 0)
        self.assertEqual(site_data.first_day({}), 0)

    def test_gogs_numbers_lead_to_the_links_slugs(self):
        links = {"gog": {"amber": ("Q1", {"steam": ["7"]})}}
        site_data.by_slug(links, {"12": {"slug": "amber"}, "13": {"slug": "moss"}, "14": {}})
        self.assertEqual(links["gog"]["12"][0], "Q1")
        self.assertNotIn("13", links["gog"])

    def test_a_rows_picture(self):
        lists = self.read("x/switch/lists.json")
        self.assertEqual(lists["popular"][0], ["0100A1B2C3D4E000", "Amber Lantern", 80, 12, 90, "s900010"])   # its name on Steam, Steam's header of the same game
        self.assertEqual([r[0] for r in lists["popular"]], ["0100A1B2C3D4E000"])                  # neither its edition nor the game without a name
        self.assertEqual([r[0] for r in lists["trending"]], ["0100A1B2C3D4E000"])
        self.assertEqual([len(r) for r in self.read("x/steam/lists.json")["popular"]], [5, 5])   # Steam's id is the app
        self.assertEqual(site_data.picture("switch", "a", {"igdb_cover": "co1abc"}, None, {}, False), "ico1abc")
        self.assertEqual(site_data.picture("gog", "a", {}, ("Q1", {"steam": ["7"]}), {"img": {"h": "f00.png"}}, True), "gf00.png")
        self.assertEqual(site_data.picture("gog", "a", {}, ("Q1", {"steam": ["7"]}), {"img": {"h": "f00.png"}}, False), "s7")

    def test_stats(self):
        self.steam_games()
        put(self.data, "platforms/steam/popular.json", {"schema": 1, "generated": "2026-11-02",
                                              "games": {"900010": [70, 5, 92], "900020": [40, -3, 86], "900030": [10, 0, 0]}})
        site_data.build(self.data, self.out)
        st = self.read("x/steam/stats.json")
        self.assertEqual(st["games"], 3)
        # the timeline: each year of `years` has its best known games first
        self.assertEqual(sorted(st["by_year"]), sorted(str(y) for y, _, _ in st["years"]))
        self.assertEqual(st["by_year"]["2024"][0][:3], ["900010", "Amber Lantern", 70])
        self.assertEqual(st["critics"], {"n": 2, "mean": 89.0, "median": 89.0, "hist": [0] * 8 + [1, 1]})
        self.assertEqual(st["renown"]["mean"], 40.0)
        self.assertEqual((len(st["renown"]["q"]), st["renown"]["q"][0], st["renown"]["q"][50], st["renown"]["q"][100]), (101, 10, 40, 70))
        self.assertEqual(st["genres"][0][:3], ["action", 3, 89.0])                        # its games' critics' average
        self.assertEqual([g[0] for g in st["best"]], ["900010"])                            # the best known quarter; unrated left out
        self.assertEqual([g[0] for g in st["gems"]], ["900020"])                            # 85 or more, known less than most
        self.assertEqual(st["years"][-1][:2], [2024, 2])
        every = self.read("x/stats.json")["platforms"]
        self.assertEqual(every[0][:4], ["steam", 3, 2, 89.0])
        self.assertEqual((site_data.mean([]), site_data.median([3, 1, 2]), site_data.median([1, 2])), (None, 2, 1.5))

    def test_reach_on_a_sheet(self):
        body = {"schema": 1, "languages": ["en", "fr", "ja", "ko"], "games": {"1": [63, 8, 29, 0], "2": [0, 0, 0, 0], "3": [50, 50], "4": "x"}}
        self.assertEqual(site_data.reach_of(body), {"1": [["en", 63], ["ja", 29], ["fr", 8]]})    # by share, none at 0, a row of another length left out
        # With the file's standing: the rank, how many games have one, and the share against the language's.
        full = dict(body, ranks={"1": [3, 40, 7, 0], "2": [0, 0, 0, 0]}, counts=[380, 300, 150, 0], base=[40.0, 20.0, 10.0, 0])
        self.assertEqual(site_data.reach_of(full)["1"], [["en", 63, 3, 380, 1.6], ["ja", 29, 7, 150, 2.9], ["fr", 8, 40, 300, 0.4]])
        self.assertEqual(site_data.reach_of(dict(full, ranks={"1": [0, 0, 5, 0]}))["1"][1], ["ja", 29, 5, 150, 2.9])   # none in English: no rank there
        for other in ({}, {"languages": "en", "games": {}}, {"languages": ["en"], "games": []}):
            self.assertEqual(site_data.reach_of(other), {})
        put(self.data, "platforms/switch/reach.json", {"schema": 1, "languages": ["en", "fr"], "games": {"0100A1B2C3D4E000": [75, 25]}})
        site_data.build(self.data, self.out)
        self.assertEqual(self.sheet("switch", "0100A1B2C3D4E000")["reach"], [["en", 75], ["fr", 25]])
        unified = [u for n in os.listdir(os.path.join(self.out, "x", "u")) if n != "meta.json" for u in self.read(f"x/u/{n}").values()]
        self.assertEqual([e.get("reach") for u in unified for e in u["platforms"] if e["p"] == "switch"], [[["en", 75], ["fr", 25]]])

    def test_overall_stats_count_a_game_once(self):
        """x/all/stats.json: every game once across the platforms, its renown the best of them, its critics' the mean."""
        sc = site_data.overall({"Q1": [[80, 0, 90], [60, 0, 70]], "Q2": [[40, 0, 0]], "steam:9": [[10, 0, 50]], "Q3": [[100, 0, 0], [20, 0, 0]]})
        self.assertEqual(sc["games"], 4)                                                 # a game on two platforms is one
        self.assertEqual(sc["renown"]["q"][100], 100)                                    # its best renown: Q3's 100, not the 20
        self.assertEqual(sc["renown"]["q"][0], 10)
        self.assertEqual(sc["critics"], {"n": 2, "mean": 65.0, "median": 65.0})          # Q1's mean 80, steam:9's 50
        self.assertEqual(site_data.overall({})["renown"]["q"], [])

    def test_browse(self):
        self.steam_games()
        summary = site_data.build(self.data, self.out)
        page = self.page("steam")
        self.assertEqual([r[:2] for r in page["games"]], [["900010", "Amber Lantern"], ["900020", "Moss & Märchen"], ["900030", "Old Stone"]])
        self.assertEqual(page["games"][0], ["900010", "Amber Lantern", 70, 5, 0, 2024, 0])   # no trademark sign, no signal for an Atlas score
        facets = self.facets("steam")
        self.assertEqual((facets["pages"], facets["games"]), (1, 3))
        self.assertEqual(facets["facets"]["genres"], [["action", 3]])                        # the tag is the genre; "puzzle" has one game
        self.assertEqual(facets["facets"]["modes"], [["single", 2]])                         # "Singleplayer" is the mode
        self.assertEqual(facets["facets"]["tags"], [["Great Soundtrack", 3]])                # "Rare" has one game only
        self.assertEqual(facets["facets"]["developers"], [["Sega", 3]])                      # "SEGA" is "Sega"
        self.assertEqual(facets["facets"]["year"], [["2024", 2]])                            # 1999 has one game
        self.assertEqual(self.rows_of("steam", "genres", "action"), [0, 1, 2])
        self.assertEqual(self.rows_of("steam", "modes", "single"), [0, 2])
        self.assertEqual(self.rows_of("steam", "year", "2024"), [0, 1])
        self.assertEqual((summary["steam"]["browse"], summary["steam"]["pages"]), (3, 1))

    def test_the_atlas_score_of_a_row(self):
        # The same weights as atlasScore() of explore/ (worked out by hand: 28 + 12.64 + 16 over 0.7).
        self.assertEqual(site_data.atlas_score([64, 0, 80], {"reviews": [100, 90]}), 81)
        self.assertEqual(site_data.atlas_score([64, 0, 0], {}), 0)                    # renown alone is no quality signal
        self.assertEqual(site_data.atlas_score([0, 0, 0], {"igdb_rating": [80, 10]}), 0)   # under 20 ratings
        self.assertEqual(site_data.atlas_score([0, 0, 0], {"igdb_rating": [80, 30]}), 75)  # (30*80+30*70)/60, alone
        self.assertEqual(site_data.atlas_score([50], None), 0)

    def test_the_tags_the_taxonomy_names_and_a_genre_in_its_parents(self):
        put(self.data, "platforms/steam/games.json", {"schema": 1, "tags": {"1": "Pixel Graphics", "2": "Cozy", "3": "Indie", "4": "Violent"}, "games": {
            "900010": {"name": "A", "tags": [1, 2, 3], "genres": [["Q1", "platform game"]]},
            "900020": {"name": "B", "tags": [1, 3, 4], "genres": [["Q1", "platform game"], ["Q2", "role-playing video game"]]}}})
        site_data.build(self.data, self.out)
        facets = self.facets("steam")["facets"]
        self.assertEqual(facets["styles"], [["pixel_art", 2]])
        self.assertEqual(facets["access"], [["indie", 2]])
        self.assertNotIn("tags", facets)                                          # none left that no notion names
        genres = dict(facets["genres"])
        self.assertEqual((genres["platformer"], genres["action"]), (2, 2))        # a platformer is an action game too
        self.assertNotIn("rpg", genres)                                           # one game only
        self.assertEqual(self.sheet("steam", "900020")["traits"]["genres"], ["platformer", "rpg"])     # the sheet says what it is
        self.assertEqual(self.sheet("steam", "900010")["traits"]["moods"], ["cozy"])

    def test_sheet_normalized(self):
        self.steam_games()
        site_data.build(self.data, self.out)
        sheet = self.sheet("steam", "900010")
        self.assertEqual(sheet["name"], "Amber Lantern")
        self.assertEqual(sheet["traits"], {"genres": ["puzzle", "action"], "modes": ["single"], "series": ["Amber Saga"],
                                           "developers": ["Sega", "Tiny Owl"], "tags": ["Rare", "Great Soundtrack"]})

    def test_the_games_known_by_their_name_alone(self):
        put(self.data, "platforms/steam/names.json", {"schema": 1, "games": {"900030": "Quiet <br>Ferry"}})
        site_data.build(self.data, self.out)
        self.assertEqual(self.read("x/steam/more.json"), [["900030", "Quiet Ferry", 10]])
        self.assertNotIn("900030", [r[0] for r in self.read("x/steam/names.json")])
        self.assertEqual(self.read("x/steam/lists.json")["more"], 1)
        self.assertNotIn("900030", [r[0] for r in self.read("x/steam/lists.json")["popular"]])
        self.assertEqual(self.facets("steam")["games"], 2)
        self.assertEqual(self.sheet("steam", "900030")["name"], "Quiet Ferry")

    def test_a_demo_goes_with_its_game(self):
        put(self.data, "platforms/steam/games.json", {"schema": 1, "games": {
            "900010": {"name": "Amber Lantern", "qid": "Q900001", "developers": [["a", "Tiny Owl"]]},
            "900020": {"name": "Amber Lantern - Demo", "developers": [["a", "Tiny Owl"]]},
            "900030": {"name": "Quiet Ferry Demo"}, "900040": {"name": "Quiet Ferry: Prologue"}}})
        put(self.data, "platforms/steam/popular.json", {"schema": 1, "generated": "2026-11-02",
                                                        "games": {"900010": [70, 5, 0], "900020": [40, 0, 0], "900030": [10, 0, 0], "900040": [9, 0, 0]}})
        site_data.build(self.data, self.out)
        self.assertEqual([r[0] for r in self.read("x/steam/lists.json")["popular"]], ["900010", "900040"])     # a prologue alone is a game
        self.assertEqual(self.sheet("steam", "900020")["edition_of"], ["900010", "Amber Lantern"])
        self.assertIn(["900030", "Quiet Ferry Demo", 10], self.read("x/steam/names.json"))                     # found by the search all the same

    def test_the_entry_that_stands_for_a_game(self):
        games = {"1": {"name": "Amber Lantern for PC"}, "2": {"name": "Amber Lantern"}, "3": {"name": "Amber Lantern Demo"}, "4": {"name": "Amber Lantern"}}
        names = {g: e["name"] for g, e in games.items()}
        scores = {"1": [20], "2": [30], "3": [90], "4": [30]}
        for order in (("1", "2", "3", "4"), ("4", "3", "2", "1")):
            self.assertEqual(site_data.main_entries({g: "Q1" for g in order}, scores, names, games), {"Q1": "2"})

    def test_a_name_without_its_machine(self):
        cases = {"Moss (Xbox Series X|S)": "Moss", "Moss for Windows 10": "Moss", "Moss - Xbox One Edition": "Moss", "Moss (Game Preview)": "Moss",
                 "Moss Xbox One & Xbox Series X|S": "Moss", "Moss (PC)": "Moss", "Broken Windows": "Broken Windows", "Moss (2014)": "Moss (2014)",
                 "Xbox": "Xbox", "The Console": "The Console", "Moss Windows Edition": "Moss"}
        for name, want in cases.items():
            with self.subTest(name):
                self.assertEqual(site_data.off_machine({"1": name}, {}, set()), {"1": want})
        two = {"1": "Moss (Xbox One)", "2": "Moss (Xbox Series X|S)"}
        self.assertEqual(site_data.off_machine(two, {}, set()), two)            # two games of one name keep what tells them apart
        self.assertEqual(site_data.off_machine(two, {"2": "1"}, set()), {"1": "Moss", "2": "Moss"})
        self.assertEqual(site_data.off_machine(two, {}, {"2"}), {"1": "Moss", "2": "Moss (Xbox Series X|S)"})      # one game sold twice

    def test_browse_pages(self):
        self.steam_games()
        site_data.PAGE = 2
        try:
            site_data.build(self.data, self.out)
        finally:
            site_data.PAGE = 5000
        facets = self.facets("steam")
        self.assertEqual((facets["pages"], facets["page"], facets["games"]), (2, 2, 3))
        self.assertEqual([len(self.page("steam", n)["games"]) for n in (0, 1)], [2, 1])
        self.assertEqual(self.rows_of("steam", "genres", "action", 0), [0, 1])
        self.assertEqual(self.rows_of("steam", "genres", "action", 1), [0])                  # numbered in its page
        self.assertEqual(self.rows_of("steam", "year", "2024", 1), [])
        self.assertEqual(self.page("steam", 1)["games"][0][1], "Old Stone")
        import check_site
        from pathlib import Path
        site = Path(self.out)
        self.assertEqual(check_site.browse_errors(site / "x" / "steam", site), [])

    def test_browse_without_traits(self):
        self.assertEqual(self.facets("switch")["facets"], {})
        self.assertEqual((self.facets("switch")["pages"], self.facets("switch")["games"]), (1, 1))   # the one with a name

    def test_browse_check(self):
        import check_site
        from pathlib import Path
        self.steam_games()
        site_data.build(self.data, self.out)
        site = Path(self.out)
        folder = site / "x" / "steam"
        self.assertEqual(check_site.browse_errors(folder, site), [])
        page = self.page("steam")
        page["facets"]["genres"] = [[0, [1, 9]], [7, [0]]]
        put(self.out, "x/steam/browse/0.json", page)
        errors = check_site.browse_errors(folder, site)
        self.assertEqual(len([e for e in errors if "points at nothing" in e]), 2)
        self.assertTrue(any("adds up" in e for e in errors))
        os.remove(folder / "browse" / "0.json")
        self.assertTrue(any("0.json" in e for e in check_site.browse_errors(folder, site)))
        self.assertEqual(len(check_site.browse_errors(site / "x" / "gog", site)), 1)

    def test_no_prices(self):
        # A prices/ folder or a history/ left on the data branch (until the one-time cleanup) is not read.
        put(self.data, "platforms/switch/prices/FR.json", {"schema": 1, "country": "FR", "currency": "EUR",
                                                           "games": {"0100A1B2C3D4E000": [39.99, 19.99, 0, 19.99, 0]}})
        put(self.data, "history/switch/2026-10.json", {"schema": 1, "games": {"0100A1B2C3D4E000": {"FR": [[20261020, 39.99, 0]]}}})
        site_data.build(self.data, self.out)
        lists = self.read("x/switch/lists.json")
        self.assertNotIn("countries", lists)
        self.assertNotIn("history_shards", lists)
        self.assertNotIn("prices", self.sheet("switch", "0100A1B2C3D4E000"))
        self.assertEqual(sorted(os.listdir(os.path.join(self.out, "x", "switch"))), ["browse", "days.json", "facets.json", "g", "lists.json", "names.json", "stats.json"])

    def test_names(self):
        names = self.read("x/steam/names.json")
        self.assertEqual([n[1] for n in names], ["Amber Lantern", "Moss & Märchen"])

    def test_another_schema(self):
        # A file of a later schema, or with none, reads as no file: its platform is left out.
        put(self.data, "platforms/gog/popular.json", {"schema": site_data.SCHEMA + 1, "games": {"900040": [60, 0, 0]}})
        put(self.data, "platforms/xbox/popular.json", {"games": {"9N0000000001": [60, 0, 0]}})
        self.assertIsNone(site_data.read(os.path.join(self.data, "platforms", "gog", "popular.json")))
        self.assertIsNone(site_data.read(os.path.join(self.data, "platforms", "xbox", "popular.json")))
        self.assertEqual(site_data.read(os.path.join(self.data, "index.json"))["schema"], site_data.SCHEMA)
        self.assertEqual(site_data.platforms(self.data), ["steam", "switch"])

    def test_shard_matches_explorer(self):
        # explore/: h = imul(h, 31) + code, unsigned 32 bits.
        self.assertEqual(site_data.shard("620", 256), (((ord("6") * 31 + ord("2")) * 31 + ord("0")) % 2 ** 32) % 256)
        self.assertLess(site_data.shard("0100A1B2C3D4E000", 64), 64)


class Build(unittest.TestCase):
    def test_build_and_check(self):
        with tempfile.TemporaryDirectory() as tmp:
            data = os.path.join(tmp, "data")
            sample(data)
            out = os.path.join(tmp, "site")
            subprocess.run([sys.executable, os.path.join(ROOT, "tools/build_site.py"), out, data], check=True,
                           capture_output=True)
            subprocess.run([sys.executable, os.path.join(ROOT, "tools/check_site.py"), out], check=True,
                           capture_output=True)
            with open(os.path.join(out, "explore/index.html"), encoding="utf-8") as f:
                self.assertIn('<ol id="ks-rows"><li><a class="ks-row" href="#', f.read())   # a list before any script
            with open(os.path.join(out, "llms.txt"), encoding="utf-8") as f:
                self.assertIn("/data/index.json)", f.read())
            # The project page counts a platform's games as the explorer's first page does.
            with open(os.path.join(out, "x/sky.json"), encoding="utf-8") as f:
                sizes = sky.tally(json.load(f), platforms.FAMILIES)
            with open(os.path.join(out, "index.html"), encoding="utf-8") as f:
                self.assertIn(f'explore/#switch/home">Nintendo Switch <small>{sizes["switch"]}</small>', f.read())
            with open(os.path.join(out, "fr/explore/index.html"), encoding="utf-8") as f:
                page = f.read()
            self.assertIn('<html lang="fr"', page)
            # It opens on the sky, with its games counted, before any script.
            with open(os.path.join(out, "x/sky.json"), encoding="utf-8") as f:
                self.assertIn(f'<h1 id="ks-count">{json.load(f)["games"]} jeux</h1>', page)
            self.assertIn('<body class="reset-margins explorer-page x-sky"', page)
            self.assertNotIn('"_country"', page)
            self.assertNotIn('data-view="deals"', page)
            # The one site the page's pictures come from besides its own: wsrv.nl (the notice says so, boreale.dev's privacy).
            self.assertIn("img-src 'self' data: https://wsrv.nl;", page)
            self.assertNotIn("img-src *", page)
            # The icons: one symbol for each notion of the taxonomy and each kind of facet, and the names in the page's language.
            self.assertIn('<symbol id="i-g-rpg" viewBox="0 0 24 24">', page)
            self.assertIn('<symbol id="i-k-developers" viewBox="0 0 24 24">', page)
            self.assertIn('"x_g_rpg":"Jeu de rôle"', page)
            # The header's menu of Boréale's sites: Atlas leads home, the others carry their UTM tags.
            self.assertIn('<a href="../../fr/" aria-current="true"><img src="../../assets/marks/atlas.svg"', page)
            self.assertIn('href="https://lantern.boreale.dev/fr/?utm_source=atlas&amp;utm_medium=nav" '
                          'referrerpolicy="strict-origin"', page)
            self.assertIn('<p class="sites-title">Données et protocoles ouverts</p>', page)
            # The guide on sending a game to a console: the explorer's link and the home page's, in the page's language.
            self.assertIn('"_guide":"https://bridge.lantern.boreale.dev/fr/send/?utm_source=atlas&utm_medium=link"', page)
            with open(os.path.join(out, "fr/index.html"), encoding="utf-8") as f:
                self.assertIn('<a href="https://bridge.lantern.boreale.dev/fr/send/?utm_source=atlas&amp;utm_medium=link" referrerpolicy="strict-origin">', f.read())
            self.assertTrue(os.path.isfile(os.path.join(out, "data/platforms/switch/games.json")))
            with open(os.path.join(out, "CNAME"), encoding="utf-8") as f:
                self.assertEqual(f.read().strip(), "atlas.boreale.dev")

    def test_news_page_and_feed(self):
        # The week's releases (news/) and their Atom feed, from x/releases.json: an entry a day, a stable id.
        with tempfile.TemporaryDirectory() as tmp:
            data = os.path.join(tmp, "data")
            sample(data)
            out = os.path.join(tmp, "site")

            def build():
                subprocess.run([sys.executable, os.path.join(ROOT, "tools/build_site.py"), out, data], check=True, capture_output=True)

            def read(path):
                with open(os.path.join(out, path), encoding="utf-8") as f:
                    return f.read()

            build()      # nothing out near the data's day: a note, a feed with no entries
            self.assertIn("No release known for this week.", read("news/index.html"))
            self.assertNotIn("<entry>", read("news/feed.xml"))
            put(data, "platforms/steam/games.json", {"schema": 1, "tags": {}, "games": {
                "900010": {"name": "Amber Lantern", "qid": "Q900001", "release": 20261102}, "900020": {"name": "Moss & Märchen", "release": 20261031}}})
            put(data, "platforms/switch/upcoming.json", {"schema": 1, "games": {"0100C0C0C0C0C000": [20261111, "Frost Harbor"]}})
            build()
            subprocess.run([sys.executable, os.path.join(ROOT, "tools/check_site.py"), out], check=True, capture_output=True)
            page, feed = read("news/index.html"), read("news/feed.xml")
            self.assertIn('href="../g/Q900001/">Amber Lantern</a> <span class="on">Steam</span>', page)     # its own page
            self.assertIn('href="../explore/#switch/game/0100C0C0C0C0C000">Frost Harbor</a>', page)         # none: its sheet
            self.assertIn('href="../../explore/#switch/game/0100C0C0C0C0C000"', read("fr/news/index.html").replace("../../fr/", "../../"))
            self.assertNotIn("Märchen", page)                   # last week's is the explorer's
            self.assertLess(page.index("Amber Lantern"), page.index("Next week"))
            self.assertLess(page.index("Next week"), page.index("Frost Harbor"))
            self.assertIn('<generator uri="https://github.com/boreale-labs/Atlas" version="2">', feed)
            self.assertEqual(feed.count("<entry>"), 2)          # what is out, not what is to come
            self.assertIn("<id>tag:atlas.boreale.dev,2026-11-02:releases</id>", feed)
            self.assertIn("<updated>2026-10-31T00:00:00Z</updated>", feed)
            self.assertIn("#all/releases?week=2026-11-02", feed)
            self.assertIn("rel=\"alternate\" type=\"application/atom+xml\"", read("index.html"))
            ElementTree.fromstring(feed.encode("utf-8"))        # well formed
            self.assertIn("Sorties du", read("fr/news/feed.xml"))
            self.assertIn('xml:lang="fr"', read("fr/news/feed.xml"))

    def test_status_page(self):
        # The data's status (status/): each source's and platform's state against the report's day.
        with tempfile.TemporaryDirectory() as tmp:
            data = os.path.join(tmp, "data")
            sample(data)
            put(data, "report.json", {"schema": 2, "generated": "2026-11-02", "run": "build", "sources": {
                "wikipedia": {"files": 2, "records": 2000, "bytes": 9000, "generated": "2026-11-02"},
                "wikidata": {"files": 30, "records": 900, "bytes": 5000, "generated": "2026-10-28"},
                "steamspy": {"files": 1, "records": 500, "bytes": 3000, "generated": "2026-10-28"},
                "igdb": {"files": 0, "records": 0, "bytes": 0, "generated": ""}},
                "platforms": {"switch": {"games": 2, "linked": 0.5, "reviewed": 0.5, "generated": "2026-10-28"},
                              "nes": {"games": 7, "linked": 0.25, "reviewed": 0, "generated": "2026-11-02"}},
                "branches": {"data": {"bytes": 41_000_000, "limit": 50_000_000, "share": 0.82},
                             "sources": {"bytes": 12_000_000, "limit": 50_000_000, "share": 0.24}}})
            out = os.path.join(tmp, "site")
            subprocess.run([sys.executable, os.path.join(ROOT, "tools/build_site.py"), out, data], check=True,
                           capture_output=True)
            subprocess.run([sys.executable, os.path.join(ROOT, "tools/check_site.py"), out], check=True,
                           capture_output=True)
            with open(os.path.join(out, "status/index.html"), encoding="utf-8") as f:
                page = f.read()
            row = lambda name: page.split(f"<code>{name}</code>", 1)[1].split("</tr>", 1)[0]  # noqa: E731
            self.assertIn('class="state ok"', row("wikipedia"))
            self.assertIn('class="state late"', row("wikidata"))      # daily, 5 days behind the report
            self.assertIn('class="state ok"', row("steamspy"))        # weekly, 5 days is in time
            self.assertIn('class="state missing"', row("igdb"))
            self.assertIn("weekly build", page)
            # The branches' sizes against jsDelivr's limit: the fullest first, marked from 80 %.
            self.assertIn("Branch sizes", page)
            self.assertIn('class="state late">Near the limit', row("data"))
            self.assertIn('<td class="num">82%</td>', row("data"))
            self.assertIn('class="state ok"', row("sources"))
            self.assertLess(page.index("<code>data</code>"), page.index("<code>sources</code></th><td><span"))
            # A platform's file is weekly: 5 days behind the report is in time, even for switch (its popular.json is daily).
            self.assertIn('class="state ok"', page.split("Nintendo Switch</th>", 1)[1].split("</tr>", 1)[0])
            self.assertIn("data-ago", row("wikipedia"))
            self.assertIn("<td class=\"num\">50%</td>", page)
            self.assertIn("The old machines (1)", page)
            # The verdict leads: wikidata is behind (late), igdb has no data.
            self.assertIn('<p class="verdict late">2 late or without data, out of 4 sources and 2 platforms: igdb, wikidata.</p>', page)
            self.assertLess(page.index('class="verdict late"'), page.index('<dl class="stats">'))
            # A share under half carries its why; the old machines' summary says where they stand.
            self.assertIn('<span class="hint" tabindex="0" title="Most Nintendo Entertainment System games have no twin', page)
            self.assertIn('<td class="num">50%</td>', page.split("Nintendo Switch</th>", 1)[1].split("</tr>", 1)[0])  # half or more: no hint
            self.assertIn('<span class="retro-state ok">all up to date</span>', page)
            self.assertNotIn("With prices", page)
            self.assertIn('href="../data/report.json"', page)
            with open(os.path.join(out, "fr/status/index.html"), encoding="utf-8") as f:
                self.assertIn("50\u202f%", f.read())
            # A report of another schema (1: with `priced`; a later one) reads as none: the page says so.
            for other in (1, 3):
                put(data, "report.json", {"schema": other, "generated": "2026-11-02", "run": "build", "sources": {},
                                          "platforms": {"switch": {"games": 2, "linked": 0.5, "priced": 1, "reviewed": 0.5}}})
                subprocess.run([sys.executable, os.path.join(ROOT, "tools/build_site.py"), out, data], check=True,
                               capture_output=True)
                with open(os.path.join(out, "status/index.html"), encoding="utf-8") as f:
                    page = f.read()
                self.assertIn('class="note empty"', page)
                self.assertNotIn("<code>wikipedia</code>", page)

    def test_build_without_data(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = os.path.join(tmp, "site")
            subprocess.run([sys.executable, os.path.join(ROOT, "tools/build_site.py"), out], check=True, capture_output=True)
            subprocess.run([sys.executable, os.path.join(ROOT, "tools/check_site.py"), out], check=True, capture_output=True)
            with open(os.path.join(out, "status/index.html"), encoding="utf-8") as f:
                self.assertIn("No report yet", f.read())


class Findable(unittest.TestCase):
    """What search engines and assistants are told about the site."""

    def test_the_home_and_files_pages_describe_the_open_data(self):
        import build_site
        catalog = build_site.boreale.catalogs(build_site.SITE / "i18n")["en-US"]
        for page, types in (("home", ["WebSite", "Dataset"]), ("files", ["Dataset"])):
            text = build_site.structured(page, "en-US", catalog, build_site.SITE_URL)
            told = json.loads(text.split(">", 1)[1].rsplit("</script>", 1)[0])
            nodes = told.get("@graph", [told])
            self.assertEqual([n["@type"] for n in nodes], types)
            self.assertNotIn("license", nodes[-1])          # each file has its sources' terms
        self.assertEqual(build_site.structured("status", "en-US", catalog, build_site.SITE_URL), "")


class HomePage(unittest.TestCase):
    """What the project page draws from the data (tools/site_home.py)."""

    def test_the_platforms_lead_to_the_explorer_with_their_games(self):
        import site_home
        names = {"switch": "Nintendo Switch", "nes": "NES", "steam": "Steam"}
        groups = [("nintendo", "Nintendo", [("switch", "#switch/home", 10), ("nes", "#nes/home", 4)]), ("pc", "PC", [("steam", "#steam/home", None)]),
                  ("sega", "Sega", [])]
        page = site_home.directory(groups, "../", names, "All games", {"family:nintendo": 12, "family:pc": 7}, str)
        self.assertIn('<a href="../explore/#switch/home">Nintendo Switch <small>10</small></a>', page)
        self.assertIn('<a href="../explore/#all/home?family=nintendo">All games <small>12</small></a>', page)   # each once
        self.assertIn(">Steam</a>", page)                   # a build without data names it, with no count
        self.assertNotIn("family=pc", page)                 # one platform: the family says no more than it
        self.assertNotIn("Sega", page)                      # nothing in it: not offered

    def test_a_star_a_date_and_score(self):
        import site_home
        sheet = {"platforms": [{"p": "ps5", "release": 20200301, "popular": [40]}, {"p": "ps4", "release": 20200301, "popular": [40]},
                               {"p": "steam", "release": 20180101, "popular": [70]}, {"p": "gog", "popular": [50]}]}
        found = site_home.stars(sheet)
        self.assertEqual([s["platforms"] for s in found], [["steam"], ["ps4", "ps5"]])   # by date; no date, no star
        svg = site_home.drawing({"qid": "Q900001", "stars": found}, "wide")
        self.assertEqual(svg.count("c-core"), 2)
        self.assertEqual(svg.count("c-best"), 1)
        self.assertEqual(svg, site_home.drawing({"qid": "Q900001", "stars": found}, "wide"))   # the same at each build

    def test_names_keep_off_the_stars_and_each_other(self):
        import site_home
        points = [(60, 200), (74, 206), (500, 60)]
        spots = site_home.place(points, ["GOG", "Steam", "Switch"], 560, 400)
        self.assertEqual(len(set(spots)), 3)
        self.assertEqual(spots[2][2] in ("start", "middle", "end"), True)


class FilesPage(unittest.TestCase):
    def test_each_folder_says_what_it_holds(self):
        import build_site
        catalog = build_site.boreale.catalogs(build_site.SITE / "i18n")["en-US"]
        f = {"bytes": 1000, "generated": "2026-11-02"}
        rows = build_site.file_rows("en-US", catalog, {"files": {
            "links.json": f, "platforms/switch/games.json": f, "platforms/switch/popular.json": f,
            "platforms/nes/games.json": f, "platforms/snes/games.json": f, "sources/gog/a.json": f}})
        self.assertIn("Nintendo Switch: its games, their renown and the games like each one.", rows)
        self.assertIn("each of the 2 older machines", rows)
        self.assertIn(catalog["fold_sources"], rows)
        self.assertEqual(rows.count('<details class="files-fold">'), 3)
        self.assertEqual(rows.count('<span class="what">'), 3)   # none without its words


if __name__ == "__main__":
    unittest.main()


class MenuVersions(unittest.TestCase):
    def test_header_shows_the_projects_latest_releases(self):
        import build_site  # puts library/boreale-site on the path
        catalog = build_site.boreale.catalogs(build_site.SITE / "i18n")["en-US"]
        saved = build_site.VERSIONS
        try:
            build_site.VERSIONS = {"aurore": "1.3.1", "playguard": "1.3.0"}
            page = build_site.header("en-US", catalog, "../", "explore/", "explore")
            self.assertIn('<span class="sites-version">1.3.1</span>', page)
            self.assertIn('<span class="sites-version">1.3.0</span>', page)
            build_site.VERSIONS = {}  # offline or unreadable: no versions, no error
            self.assertNotIn("sites-version", build_site.header("en-US", catalog, "../", "explore/", "explore"))
        finally:
            build_site.VERSIONS = saved


class FileDescriptions(unittest.TestCase):
    def test_every_kind_of_data_file_is_described_in_the_files_table(self):
        with open(os.path.join(ROOT, "site", "i18n", "en-US.json"), encoding="utf-8") as f:
            catalog = json.load(f)
        # games.lite.json has a schema of games' kind but its own row.
        for kind in [*schemas.KINDS, "games.lite"]:
            self.assertTrue(catalog.get(f"file_{kind}"), kind)

    def test_the_files_the_daily_run_writes_are_said_made_every_day(self):
        import build_site
        for name in ("platforms/switch/popular.json", "platforms/steam/reach.json", "changes.json", "report.json", "index.json"):
            self.assertTrue(build_site.DAILY.search(name), name)
        for name in ("platforms/switch/games.json", "platforms/gog/popular.json", "links.json", "platforms.json"):
            self.assertFalse(build_site.DAILY.search(name), name)


class Size(unittest.TestCase):
    """The site's size against what GitHub Pages takes (1 GB)."""

    def test_size(self):
        import check_site
        with tempfile.TemporaryDirectory() as tmp:
            os.makedirs(os.path.join(tmp, "x", "steam"))
            for name, n in (("index.html", 100), ("x/steam/lists.json", 250)):
                with open(os.path.join(tmp, name), "wb") as f:
                    f.write(b"a" * n)
            from pathlib import Path
            self.assertEqual(check_site.size(Path(tmp)), 350)
        self.assertLess(check_site.SIZE_WARN, check_site.SIZE_MAX)
        self.assertLess(check_site.SIZE_MAX, 1000 ** 3)


class GameNames(unittest.TestCase):
    def test_names_of_cases_a_shouting_title(self):
        files = {"names": {"games": {"1": "THE WITCHER 3: WILD HUNT", "2": "Hades"}}, "upcoming": {}, "games": {}}
        self.assertEqual(site_data.names_of(files), {"1": "The Witcher 3: Wild Hunt", "2": "Hades"})

    def test_unify_takes_the_mixed_case_spelling(self):
        entries = {"steam": ("1", {"name": "Doom"}), "switch": ("2", {"name": "DOOM"}), "gog": ("3", {"name": "DOOM"})}
        self.assertEqual(site_data.unify(entries)["name"], "Doom")


class Licence(unittest.TestCase):
    """The footer names the licence the repository's LICENSE file is under."""

    def test_the_footer_names_the_agpl_of_the_licence_file(self):
        with open(os.path.join(ROOT, "LICENSE"), encoding="utf-8") as f:
            self.assertIn("GNU AFFERO GENERAL PUBLIC LICENSE", f.read())
        i18n = os.path.join(ROOT, "site", "i18n")
        for name in sorted(os.listdir(i18n)):
            with open(os.path.join(i18n, name), encoding="utf-8") as f:
                footer = json.load(f)["footer_about"]
            self.assertIn("AGPL-3.0", footer, name)
            self.assertNotRegex(footer, r"(?<!A)GPL-3\.0", name)

class EarlyPreview(unittest.TestCase):
    def test_every_page_says_it_in_every_language(self):
        import build_site
        catalogs = build_site.boreale.catalogs(build_site.SITE / "i18n")
        self.assertEqual(len(catalogs), 15)
        with tempfile.TemporaryDirectory() as tmp:
            out = os.path.join(tmp, "site")
            subprocess.run([sys.executable, os.path.join(ROOT, "tools/build_site.py"), out], check=True, capture_output=True)
            for code, catalog in catalogs.items():
                for key in ("preview_badge", "preview_title", "preview_text"):
                    self.assertTrue(catalog.get(key), f"{code}: {key}")
                for path in build_site.PAGES:
                    with open(os.path.join(out, build_site.folder(code) + path, "index.html"), encoding="utf-8") as f:
                        page = f.read()
                    self.assertRegex(page, r'href="[^"]*status/#early-preview"[^>]*>' + catalog["preview_badge"] + "</a>", f"{code} {path}")
        self.assertIn('id="early-preview"', (build_site.SITE / "status.html").read_text(encoding="utf-8"))

class Takedown(unittest.TestCase):
    def test_removal_requests_have_their_page_in_every_language_and_are_led_to(self):
        import build_site
        with tempfile.TemporaryDirectory() as tmp:
            out = os.path.join(tmp, "site")
            subprocess.run([sys.executable, os.path.join(ROOT, "tools/build_site.py"), out], check=True, capture_output=True)
            for code, *_ in build_site.LANGUAGES:
                with open(os.path.join(out, build_site.folder(code) + "takedown", "index.html"), encoding="utf-8") as f:
                    page = f.read()
                self.assertIn('href="https://github.com/boreale-labs/Atlas/issues/new?template=removal.yml"', page, code)
                self.assertNotIn("{{", page, code)
                with open(os.path.join(out, build_site.folder(code) + "index.html"), encoding="utf-8") as f:
                    self.assertIn('takedown/"', f.read(), code)
