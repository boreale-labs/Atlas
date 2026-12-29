import os
import sys
import unittest
import urllib.parse

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "tools"))
import extracts  # noqa: E402

LONG = "A tale of lanterns. " + "It follows a keeper across the marshes. " * 20


class Extracts(unittest.TestCase):
    def test_ranked(self):
        pages = {"Q5": {"en": "A"}, "Q2": {"en": "B", "fr": "C", "de": "D"}, "Q9": {"de": "X"}, "Q1": {"fr": "Y"}}
        self.assertEqual(extracts.ranked(pages), ["Q2", "Q1", "Q5"])    # most translated first; none in en or fr: out

    def test_trim(self):
        self.assertEqual(extracts.trim("Short."), "")
        self.assertLessEqual(len(extracts.trim(LONG)), extracts.LIMIT + 1)
        self.assertTrue(extracts.trim(LONG).startswith("A tale of lanterns. It follows"))

    def test_read(self):
        answer = {"query": {"normalized": [{"from": "Lantern_Tale", "to": "Lantern Tale"}],
                            "redirects": [{"from": "Lantern Tale", "to": "Lantern Tale (game)"}],
                            "pages": [{"title": "Lantern Tale (game)", "extract": LONG},
                                      {"title": "Pond", "extract": LONG, "pageprops": {"disambiguation": ""}},
                                      {"title": "Gone", "missing": True}]}}
        got = extracts.read(answer, ["Lantern_Tale", "Pond", "Gone"])
        self.assertEqual(list(got), ["Lantern_Tale"])      # by the title asked; no list page, no missing one
        self.assertEqual(extracts.read(None, ["Pond"]), {})

    def fetcher(self, asked):
        def fetch(url):
            query = urllib.parse.parse_qs(urllib.parse.urlsplit(url).query)
            titles = query["titles"][0].split("|")
            asked.append((urllib.parse.urlsplit(url).hostname[:2], titles))
            return {"query": {"pages": [{"title": t, "extract": LONG} for t in titles]}}
        return fetch

    def test_collect(self):
        asked = []
        pages = {"Q1": {"en": "Lantern_Tale", "fr": "Lanterne%27s"}, "Q2": {"en": "Pond"}}
        got = extracts.collect(pages, {"Q2": {"en": "kept text"}}, self.fetcher(asked), limit=2)
        self.assertEqual(sorted(got["Q1"]), ["en", "fr"])         # those with none first, within the limit
        self.assertEqual(got["Q2"], {"en": "kept text"})          # a known one is kept, not asked again
        self.assertEqual(asked, [("en", ["Lantern_Tale"]), ("fr", ["Lanterne's"])])

        def refused(url):
            raise OSError()
        self.assertEqual(extracts.collect(pages, {}, refused, limit=5), {})      # none answers: none

    def test_collect_batches(self):
        asked = []
        pages = {f"Q{n}": {"en": f"Game_{n}"} for n in range(1, 46)}
        got = extracts.collect(pages, {}, self.fetcher(asked))
        self.assertEqual([len(t) for _, t in asked], [extracts.BATCH, extracts.BATCH, 5])
        self.assertEqual(len(got), 45)

    def test_first_come_first(self):
        pages = {"Q1": {"en": "A", "fr": "A", "de": "A"}, "Q7": {"en": "B"}}
        asked = []
        extracts.collect(pages, {}, self.fetcher(asked), limit=1, first={"Q7"})
        self.assertEqual(asked, [("en", ["B"])])

    def test_summaries_credit_their_page(self):
        files = {"wikidata/facts-wiki.json": {"rows": [{"qid": "Q1", "p": "wiki", "lang": "en", "v": "Lantern_Tale_(game)"},
                                                       {"qid": "Q1", "p": "wiki", "lang": "de", "v": "Laterne"}]},
                 "wikipedia/extracts.json": {"items": {"Q1": {"en": "A tale.", "fr": "Un conte."}, "Q2": {"en": "Unnamed."}}}}
        got = extracts.summaries(lambda name: files.get(name, {}))
        # French has no page Wikidata names any more, Q2 none at all: nothing uncredited is published.
        self.assertEqual(got, {"Q1": {"en": {"text": "A tale.", "url": "https://en.wikipedia.org/wiki/Lantern_Tale_(game)"}}})


if __name__ == "__main__":
    unittest.main()
