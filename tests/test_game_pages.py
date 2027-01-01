import contextlib
import html
import io
import json
import os
import re
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock
from xml.etree import ElementTree

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "tools"))
sys.path.insert(0, os.path.dirname(__file__))
import build_site  # noqa: E402
import game_pages  # noqa: E402
import site_data  # noqa: E402
from boreale_site import folder, landscape  # noqa: E402
from test_site import put, sample  # noqa: E402

CATALOGS = build_site.boreale.catalogs(build_site.SITE / "i18n")


class GamePages(unittest.TestCase):
    """The pages of the made-up games of test_site.sample()."""
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.data, self.out = os.path.join(self.tmp.name, "data"), os.path.join(self.tmp.name, "out")
        sample(self.data)
        put(self.data, "platforms/steam/upcoming.json", {"schema": 1, "games": {
            "900040": [20261204, "Frost Harbor, <Deluxe>"], **{f"9100{n:02d}": [20261231, f"Later {n}"] for n in range(30)}}})
        put(self.data, "links.json", {"schema": 1, "games": {
            "Q900001": {"switch": ["0100A1B2C3D4E000"], "steam": ["900010"], "gog": ["Amber_Lantern"]}, "Q900004": {"steam": ["900040"], "epic": ["frost-harbor"]},
            "Q900099": {"epic": ["not-in-atlas"]}}})
        site_data.build(self.data, self.out, lambda *made: game_pages.build(self.out, *made[:-1], build_site.ATLAS, landscape.theme(), CATALOGS, folder))

    def tearDown(self):
        self.tmp.cleanup()

    def text(self, path):
        return Path(self.out, path).read_text(encoding="utf-8")

    def read(self, path):
        return json.loads(self.text(path))

    def test_a_page_and_its_data(self):
        body, page = self.read("g/Q900001.json"), self.text("g/Q900001/index.html")
        self.assertEqual((body["schema"], body["id"], body["name"]), (1, "Q900001", "Amber Lantern"))
        self.assertEqual(body["ids"], {"wikidata": ["Q900001"], "steam": ["900010"], "switch": ["0100A1B2C3D4E000"], "gog": ["Amber_Lantern"]})
        self.assertEqual([p["id"] for p in body["platforms"]], ["steam", "switch"])
        self.assertNotIn("released", body)              # no source says: not there, and said on the page
        self.assertIn('data-t="x_no_day"', page)
        self.assertIn('<link rel="canonical" href="https://atlas.boreale.dev/g/Q900001/">', page)
        self.assertIn('href="../../explore/#game/Q900001"', page)
        about = json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>', page).group(1))
        self.assertEqual((about["@type"], about["name"]), ("VideoGame", "Amber Lantern"))
        self.assertNotIn("aggregateRating", about)      # the critics are others', not Atlas's own
        self.assertIn("/g/Q900001/", self.text("sitemap-games.xml"))
        ElementTree.fromstring(self.text("sitemap-games.xml"))
        self.assertEqual(game_pages.errors(self.out), [])

    def test_how_long_it_takes_is_on_the_page_alone(self):
        self.assertNotIn("data-tf", self.text("g/Q900001/index.html"))
        self.out += "-timed"
        site_data.build(self.data, self.out, lambda *made: game_pages.build(self.out, *made[:-1], build_site.ATLAS, landscape.theme(), CATALOGS, folder),
                        played={"Q900001": [270, 600, 1620, 1234, "amber-lantern"], "steam/900040": [0, 40, 0, 1, ""]})
        page = self.text("g/Q900001/index.html")
        self.assertIn('data-tf="270,600,1620,1234,amber-lantern"', page)
        for said in ("<b>4.5 hr</b>", "<b>10 hr</b>", "<b>27 hr</b>", "1,234 players", 'href="https://www.igdb.com/games/amber-lantern" rel="noreferrer noopener"'):
            self.assertIn(said, page)
        few = self.text("g/Q900004/index.html")
        self.assertIn("<b>40 min</b>", few)
        self.assertIn(html.escape(CATALOGS["en-US"]["x_tf_few"]), few)
        self.assertNotIn(html.escape(CATALOGS["en-US"]["x_tf_few"]), page)
        for name in ("Q900001", "Q900004"):
            self.assertNotIn("playtime", self.text(f"g/{name}.json"))

    def test_the_ids_are_on_the_page(self):
        sheet = {"name": "Moss", "platforms": [{"p": "switch", "id": "0100ABCD00020000", "regions": ["0100ABCD000A0000"]},
                                               {"p": "switch2", "id": "Q5", "title_ids": ["0400ABCD00020000"]}]}
        body = game_pages.game("Q5", sheet, "2026-11-02", "https://atlas.boreale.dev/", lambda rows: [], game_pages.names())
        page = game_pages.page(body, sheet, CATALOGS["en-US"], dict.fromkeys(("head", "top", "foot", "share"), ""))
        self.assertIn('Nintendo Switch · <span data-t="x_tid">Title ID</span></h3><ul><li><code>0100ABCD00020000</code>', page)
        self.assertIn('Other regions</span></p><ul class="gp-others"><li><code>0100ABCD000A0000</code>', page)
        self.assertIn('Nintendo Switch 2 · <span data-t="x_tid">Title ID</span></h3><ul><li><code>0400ABCD00020000</code>', page)
        self.assertIn('<h3>Wikidata</h3><ul><li><code>Q5</code>', page)
        self.assertNotIn('<code>Q5</code></li></ul></div><div>', page)

    def test_a_game_of_one_platform_to_come(self):
        page = self.text("g/Q900004/index.html")
        self.assertIn("<h1>Frost Harbor, &lt;Deluxe&gt;</h1>", page)
        self.assertNotIn("<Deluxe>", page)
        self.assertIn('data-ics="2026-12-04"', page)
        self.assertIn("Coming Dec 4, 2026", page)
        self.assertIn("application/ld+json", page)
        shards = self.read("x/q/meta.json")["shards"]
        self.assertEqual(self.read(f"x/q/{site_data.shard('Q900004', shards)}.json")["Q900004"], "steam/900040")

    def test_the_sheets_know_which_games_have_a_page(self):
        lists = self.read("x/steam/lists.json")
        sheet = self.read(f"x/steam/g/{site_data.shard('900040', lists['shards'])}.json")["900040"]
        self.assertEqual(sheet["page"], 1)
        self.assertNotIn("page", self.read(f"x/steam/g/{site_data.shard('900020', lists['shards'])}.json")["900020"])     # no item: no address

    def test_the_ids_of_the_other_stores(self):
        self.assertEqual(self.read("x/ids/gog.json"), {"schema": 1, "store": "gog", "games": {"amber_lantern": "Q900001"}})
        self.assertEqual(self.read("x/ids/epic.json")["games"], {"frost-harbor": "Q900004"})     # not the game Atlas has not

    def test_a_gog_game_with_no_item_is_found_by_its_number_and_its_word(self):
        with tempfile.TemporaryDirectory() as out:
            game_pages.resolver(out, {}, {}, {"gog": {"77": {"name": "Old Stone", "slug": "Old_Stone"}, "78": {"name": "Ash Road"}}})
            found = json.loads(Path(out, "x", "ids", "gog.json").read_text(encoding="utf-8"))["games"]
        self.assertEqual(found, {"77": "gog/77", "78": "gog/78", "old_stone": "gog/77"})

    def test_the_ids_a_list_brings_find_the_game_of_all_platforms(self):
        self.assertEqual(self.read("x/ids/steam.json"), {"schema": 1, "store": "steam", "games": {"900010": "Q900001"}})    # the others are known by their own id
        self.assertEqual(self.read("x/ids/switch.json")["games"]["0100a1b2c3d4e000"], "Q900001")

    def test_the_platforms_it_is_on_as_another_version(self):
        sheet = {"name": "Moss", "platforms": [{"p": "steam", "id": "1"}], "also": [["epic", "u", "Q5", "Moss <Gold>"], ["wii", "gog", "7", "Moss"]]}
        body = game_pages.game("Q1", sheet, "2026-11-02", "https://atlas.boreale.dev/", lambda rows: [], game_pages.names())
        self.assertEqual(body["also_on"], [{"platform": "epic", "name": "Moss <Gold>", "id": "Q5"}, {"platform": "wii", "name": "Moss"}])
        page = game_pages.page(body, sheet, CATALOGS["en-US"], dict.fromkeys(("head", "top", "foot", "share"), ""))
        self.assertIn('<li><b>Epic Games</b><a data-at="#game/Q5" href="../../explore/#game/Q5">Moss &lt;Gold&gt;</a></li>', page)
        self.assertIn('data-at="#gog/game/7"', page)

    def test_the_calendars(self):
        steam = self.text("calendar/steam.ics")
        self.assertIn("SUMMARY:Frost Harbor\\, <Deluxe>\r\n", Path(self.out, "calendar/steam.ics").read_bytes().decode())
        self.assertIn("DTSTART;VALUE=DATE:20261204", steam)
        self.assertIn("DTEND;VALUE=DATE:20261205", steam)
        self.assertIn("UID:Q900004-steam.atlas.boreale.dev", steam)
        self.assertNotIn("Later", steam)                # thirty games on a quarter's last day: no real date
        self.assertIn("UID:Q900004.atlas.boreale.dev", self.text("calendar/all.ics"))
        self.assertTrue(os.path.exists(os.path.join(self.out, "calendar", "switch.ics")))

    def again(self, given=()):
        """The site built once more, its pages cut to the one best known, `given` having had one."""
        with mock.patch.object(game_pages, "PAGES", 1):
            site_data.build(self.data, self.out + "2", lambda *made: game_pages.build(self.out + "2", *made[:-1], build_site.ATLAS, landscape.theme(), CATALOGS, folder, given), given)
        return {x.name for x in Path(self.out + "2", "g").iterdir() if x.is_dir()} - {"i18n"}

    def test_an_address_given_is_kept(self):
        had = self.read("g/given.json")
        self.assertEqual((had["schema"], set(had["games"])), (1, {x.name for x in Path(self.out, "g").iterdir() if x.is_dir()} - {"i18n"}))
        with contextlib.redirect_stdout(io.StringIO()) as said:
            pages = self.again([*had["games"], "Q999999999"])
        self.assertEqual(pages, set(had["games"]))
        self.assertIn("::warning::", said.getvalue())       # a game no source has any more: said, and kept for the day it is back
        again = json.loads(Path(self.out + "2", "g/given.json").read_text(encoding="utf-8"))["games"]
        self.assertEqual(set(again), {*had["games"], "Q999999999"})
        self.assertEqual(again, sorted(again, key=lambda q: int(q[1:])))
        self.assertEqual(game_pages.errors(self.out + "2"), [])

    def test_an_address_follows_its_game_to_another_item(self):
        links = self.read_data("links.json")["games"]
        put(self.data, "links.json", {"schema": 1, "games": {"Q900098": {"steam": ["900040"]}, **links}})
        with contextlib.redirect_stdout(io.StringIO()) as said:
            self.again(["Q900098"])
        out = self.out + "2"
        self.assertEqual(json.loads(Path(out, "g/moved.json").read_text(encoding="utf-8"))["games"], {"Q900098": "Q900004"})
        self.assertIn('url=../Q900004/"', Path(out, "g/Q900098/index.html").read_text(encoding="utf-8"))
        self.assertNotIn("Q900098", Path(out, "sitemap-games.xml").read_text(encoding="utf-8"))
        self.assertIn("Q900098", json.loads(Path(out, "g/given.json").read_text(encoding="utf-8"))["games"])
        self.assertNotIn("::warning::", said.getvalue())
        self.assertEqual(game_pages.errors(out), [])

    def read_data(self, path):
        return json.loads(Path(self.data, path).read_text(encoding="utf-8"))

    def test_an_address_left_out_is_an_error(self):
        put(self.out, "g/given.json", {"schema": 1, "games": ["Q900001"]})
        self.assertIn("g/given.json: ", "\n".join(game_pages.errors(self.out)))

    def test_errors_are_seen(self):
        os.remove(os.path.join(self.out, "g", "Q900004.json"))
        put(self.out, "g/Q900001.json", {**self.read("g/Q900001.json"), "id": "Q5"})
        found = "\n".join(game_pages.errors(self.out))
        self.assertIn("1 games with a page or data", found)
        self.assertIn("g/Q900001.json: not the game it says", found)

    def test_every_text_is_in_the_catalogs(self):
        for language, catalog in CATALOGS.items():
            self.assertEqual([k for k in game_pages.TEXTS if not catalog.get(k)], [], language)
        self.assertEqual(self.read("g/i18n/fr.json")["gp_sheet"], CATALOGS["fr"]["gp_sheet"])


class Facts(unittest.TestCase):
    """What the stores say of a game, in its data and on its page."""
    CASES = json.loads((Path(__file__).parent / "facts.json").read_text(encoding="utf-8"))

    def page(self, rows):
        body = {"id": "Q900001", "name": "Amber Lantern", "url": "https://atlas.boreale.dev/g/Q900001/", "generated": "2026-12-25", "ids": {},
                "platforms": rows, "in_series": [], "similar": [], "terms": ""}
        return game_pages.page(body, {"platforms": [{"p": p["id"], "id": "1"} for p in rows]}, CATALOGS["en-US"], game_pages.framed(build_site.ATLAS, landscape.theme(), CATALOGS["en-US"]))

    def line(self, text, platform):
        return re.sub(r"<[^>]+>", "|", re.search(rf'<li data-on="{platform}[ "].*?</li>', text).group(0))

    def test_the_facts_of_a_store(self):
        for case in self.CASES:
            of = {k: case["platform"][k] for k in ("id", "name", "release", "renown")}
            self.assertEqual({**of, **game_pages.facts(case["entry"])}, case["platform"])

    def test_where_to_play_says_what_is_a_platforms_own(self):
        steam, gog, xbox, _, ps5 = (c["platform"] for c in self.CASES)
        text = self.page([steam, gog, xbox, ps5])
        self.assertIn("48.2K reviews, 97 % positive", self.line(text, "steam"))
        self.assertIn("Steam Deck · |Verified", self.line(text, "steam"))
        self.assertIn("1.2K reviews, 88 % positive", self.line(text, "gog"))
        self.assertIn("|Game Pass|", self.line(text, "xbox"))
        self.assertNotIn("<p>", re.search(r'<li data-on="ps5".*?</li>', text).group(0))
        consoles = self.page([xbox, {"id": "xboxone", "name": "Xbox One"}])
        self.assertIn("|Game Pass|", self.line(consoles, "xboxone"), "the Microsoft Store speaks for the console")

    def test_the_facts_are_the_platforms_together(self):
        text = self.page([c["platform"] for c in self.CASES])
        told = dict(re.findall(r'<dt data-t="(\w+)">.*?</dt><dd>(.*?)</dd>', text[text.index("gp-tech"):]))
        plain = {k: re.sub(r"<[^>]+>", "", v) for k, v in told.items()}
        self.assertEqual(plain, {"x_runs_on_pc": "Windows, Linux, macOS", "x_players": "Up to 4 locally, Online", "x_languages": "English, French, Simplified Chinese, Japanese",
                                 "x_voices": "English", "x_features": "Achievements, Cloud saves, Cross-play"})
        self.assertIn('data-langs="en fr zh-Hans ja"', told["x_languages"])
        self.assertNotIn("gp-tech", self.page([self.CASES[4]["platform"]]))      # nothing is known: no empty section


class Parts(unittest.TestCase):
    def test_the_players_as_the_sheet_says_them(self):
        name = game_pages.names()
        self.assertEqual(game_pages.players([{"p": "steam", "reviews": [300, 90]}, {"p": "gog", "rating": [100, 70]}], name), (85, 400, "Steam, GOG"))
        self.assertEqual(game_pages.players([{"p": "ps5", "igdb_rating": [80, 40]}], name), (80, 40, "IGDB"))
        self.assertIsNone(game_pages.players([{"p": "ps5", "igdb_rating": [80, 19]}], name))
        self.assertEqual(game_pages.players([{"p": "switch", "steam": {"positive": 90, "negative": 10}, "igdb_rating": [60, 30]}], name)[0], 80)

    def test_days(self):
        self.assertEqual(game_pages.day_on({"p": "switch", "release": 19910101}), 0)     # before the Switch: the game's own
        self.assertEqual(game_pages.day_on({"p": "xbox", "release": 99981231}), 0)
        self.assertEqual(game_pages.day_on({"p": "steam", "upcoming": 20270300}), 0)
        self.assertEqual([game_pages.said_day(d) for d in ("2011-04-18", "2011-04", "2011")], ["Apr 18, 2011", "Apr 2011", "2011"])
        self.assertEqual([game_pages.compact(n) for n in (52, 3040, 397864, 999942, 12_300_000)], ["52", "3.04K", "398K", "1M", "12.3M"])

    def test_the_launch_days_are_the_explorers(self):
        text = (build_site.SITE / "assets" / "explore" / "platforms.js").read_text(encoding="utf-8")
        listed = re.search(r"const LAUNCH = \{(.*?)\}", text, re.S).group(1)
        self.assertEqual({k.strip('"'): int(v) for k, v in re.findall(r'("[\w-]+"|\w+): (\d{8})', listed)}, game_pages.LAUNCH)

    def test_a_constellation_has_five_stars_at_most(self):
        rows = [(f"{y}-01-01", "steam") for y in range(2000, 2012)]
        svg = game_pages.constellation("Q1", rows, "x")
        self.assertEqual(svg.count('class="h"'), 5)
        self.assertEqual(svg, game_pages.constellation("Q1", rows, "x"))        # the same at each build
        self.assertNotIn("<text", game_pages.constellation("Q1", [], "x"))
        self.assertLess(len(svg), 1800)         # sixteen thousand pages have one: the faint stars are game.css's

    def test_long_lines_are_cut_between_letters(self):
        line = "SUMMARY:" + "星のカンタービレ" * 12
        cut = game_pages.folded(line)
        self.assertTrue(all(len(x.encode()) <= 75 for x in cut.split("\r\n")))
        self.assertEqual(cut.replace("\r\n ", ""), line)
        self.assertEqual(game_pages.calendar("A", [("2026-02-28", "Q1", "B", "", "https://example.org/")], "2026-01-01", "h").count("20260301"), 1)


if __name__ == "__main__":
    unittest.main()
