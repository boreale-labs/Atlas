"""tools/gog.py's parts that need no network: GOG's catalog read, a game's
entry, the scores."""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "tools"))
import gog  # noqa: E402


def product(pid, title, rating=43, count=120, release="2023.09.26"):
    return {"id": str(pid), "slug": title.lower().replace(" ", "_"), "title": title, "releaseDate": release, "storeReleaseDate": release,
            "productType": "game", "developers": ["Lantern Works"], "publishers": ["Tiny Owl"],
            "genres": [{"name": "Role-playing", "slug": "rpg"}], "tags": [{"name": "Cozy", "slug": "cozy"}],
            "reviewsRating": rating, "reviewsCount": count}


class Gog(unittest.TestCase):
    def test_entry(self):
        self.assertEqual(gog.entry(product(900010, "Amber Lantern"), "Q900001"), {
            "name": "Amber Lantern", "slug": "amber_lantern", "qid": "Q900001", "release": 20230926,
            "reviews": [120, 86], "developers": [["name:lantern works", "Lantern Works"]],
            "publishers": [["name:tiny owl", "Tiny Owl"]], "genres": [["genre:rpg", "Role-playing"]],
            "tags": [["tag:cozy", "Cozy"]]})

    def test_the_day_on_gog_is_not_the_games(self):
        def dates(store, game, today=20261224):
            out = gog.entry(dict(product(900010, "Amber Lantern"), releaseDate=game, storeReleaseDate=store), today=today)
            return {k: out[k] for k in ("release", "first_release") if k in out}
        self.assertEqual(dates("2011.03.10", "2004.09.09"), {"release": 20110310, "first_release": "2004-09-09"})
        self.assertEqual(dates("2020.10.06", "2023.08.03"), {"release": 20201006})      # sold there before it was finished
        self.assertEqual(dates(None, "1999.06.01"), {"first_release": "1999-06-01"})    # GOG gives no day of its own
        self.assertEqual(dates(None, "2027.03.25"), {"release": 20270325})              # announced
        self.assertEqual(dates("2014.01.02", None), {"release": 20140102})
        self.assertEqual(dates(None, None), {})

    def test_read_catalog(self):
        pages = {1: {"pages": 2, "products": [product(900010, "A"), product(900011, "B")]},
                 2: {"pages": 2, "products": [product(900011, "B"), product(900012, "C")]}}

        def fetch(url):
            self.assertIn("countryCode=US", url)
            self.assertNotIn("currencyCode", url)
            return pages[int(url.split("page=")[1].split("&")[0])]
        got = gog.read_catalog(fetch, workers=1, pause=0)
        self.assertEqual([(p["id"], rank) for p, rank in got], [("900010", 1), ("900011", 2), ("900012", 3)])

    def test_read_contents(self):
        def page(title, kind, *made):
            return {"_embedded": {"productType": kind, "product": {"title": title}},
                    "_links": {"includesGames": [{"href": f"https://api.gog.com/v2/games/{i}?locale=en-US"} for i in made]}}
        pages = {"1": page("Amber Lantern Gold", "PACK", 2, 3), "3": page("Night Outfit", "DLC"), "4": page("Amber Bundle", "PACK", 5),
                 "5": page("Amber Pack", "PACK", 3)}
        asked = []

        def fetch(url):
            asked.append(url.split("/")[-1].split("?")[0])
            return pages.get(asked[-1])
        catalog = {"1": {"productType": "pack"}, "2": {"productType": "game"}, "4": {"productType": "pack"}, "6": {"productType": "pack"}}
        got = gog.read_contents(catalog, {}, fetch, 1, workers=1)
        self.assertEqual(got["1"], {"type": "pack", "title": "Amber Lantern Gold", "includes": ["2", "3"]})
        self.assertEqual(sorted(got), ["1", "3", "4", "5"])          # not the catalog's own game, nor the page GOG does not have
        self.assertEqual(sorted(asked), ["1", "3", "4", "5", "6"])
        # Known, each is asked again one week in four, and keeps its last answer when GOG gives none.
        weeks = []
        for week in range(gog.REFRESH):
            asked.clear()
            self.assertEqual(gog.read_contents(catalog, got, lambda url: fetch(url) and None, week, workers=1), got)
            weeks += [i for i in asked if i != "6"]
        self.assertEqual(sorted(weeks), ["1", "4"])

    def test_slug_of(self):
        self.assertEqual(gog.slug_of("game/Amber_Lantern"), "amber_lantern")
        self.assertIsNone(gog.slug_of(""))

    def test_popular(self):
        games = {"900010": {"slug": "a", "reviews": [5000, 90]}, "900011": {"slug": "b", "reviews": [5, 60]},
                 "900012": {"slug": "c"}}
        table = gog.popular({"a": (30, None)}, {}, {}, games, {"900012": 1})
        self.assertGreater(table["900010"][0], table["900011"][0])
        self.assertIn("900012", table)   # first in GOG's trending order


if __name__ == "__main__":
    unittest.main()
