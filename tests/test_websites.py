import contextlib
import datetime
import io
import json
import os
import socket
import sys
import tempfile
import unittest
import urllib.error
from unittest import mock

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "tools"))
import common  # noqa: E402
import websites  # noqa: E402

URL = "https://example.org/game"


def after(*answers):
    """An address's entry after these (day, answer) in turn."""
    entry = None
    for day, said in answers:
        entry = websites.noted(entry, said, day)
    return entry


class Dead(unittest.TestCase):
    def test_one_failure_drops_nothing(self):
        self.assertFalse(websites.is_dead(after(("2027-01-04", "gone"))))

    def test_nothing_there_twice_a_week_apart(self):
        self.assertTrue(websites.is_dead(after(("2027-01-04", "gone"), ("2027-01-11", "gone"))))
        self.assertFalse(websites.is_dead(after(("2027-01-04", "gone"), ("2027-01-05", "gone"))))

    def test_another_failure_takes_four_over_three_weeks(self):
        weeks = [("2027-01-04", "failed"), ("2027-01-11", "failed"), ("2027-01-18", "failed")]
        self.assertFalse(websites.is_dead(after(*weeks)))
        self.assertTrue(websites.is_dead(after(*weeks, ("2027-01-25", "failed"))))

    def test_a_page_clears_the_entry_and_a_day_counts_once(self):
        self.assertIsNone(after(("2027-01-04", "gone"), ("2027-01-11", "ok")))
        self.assertEqual(after(("2027-01-04", "failed"), ("2027-01-04", "failed"))["checks"], 1)

    def test_an_entry_that_is_not_one_of_ours_keeps_the_link(self):
        src = lambda name: {"pages": {URL: {"later": True}, "https://example.org/b": "?"}}   # noqa: E731
        self.assertEqual(websites.dead(src), set())
        self.assertEqual(websites.dead(lambda name: {}), set())


class Ask(unittest.TestCase):
    def said(self, *answers):
        with mock.patch.object(websites, "answer", side_effect=list(answers)):
            return websites.ask(URL)

    def test_statuses(self):
        self.assertEqual(self.said(200), "ok")
        self.assertEqual(self.said(405, 200), "ok")
        self.assertEqual(self.said(403, 403), "ok")
        self.assertEqual(self.said(404, 404), "gone")
        self.assertEqual(self.said(503, 503), "failed")

    def test_no_answer(self):
        self.assertEqual(self.said(urllib.error.URLError(socket.gaierror(socket.EAI_NONAME, "no name"))), "gone")
        self.assertEqual(self.said(urllib.error.URLError(socket.gaierror(socket.EAI_AGAIN, "later"))), "failed")
        self.assertEqual(self.said(TimeoutError()), "failed")

    def test_what_cannot_be_asked_is_not_dead(self):
        with contextlib.redirect_stderr(io.StringIO()):
            self.assertIsNone(self.said(RuntimeError("unreadable")))
        self.assertIsNone(websites.ask("http://127.0.0.1/"))

    def test_an_address_with_accents(self):
        self.assertEqual(websites.ascii_url("https://bücher.example/é?q=a b#x"),
                         "https://xn--bcher-kva.example/%C3%A9?q=a%20b")


class Collect(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.last, self.out = os.path.join(tmp.name, "last"), os.path.join(tmp.name, "out")

    def put(self, name, body):
        path = os.path.join(self.last, "sources", name)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", encoding="utf-8") as f:
            json.dump({"schema": 1, **body}, f)

    def run_on(self, urls, said):
        self.put(websites.INPUT, {"rows": [{"qid": f"Q{n}", "v": u} for n, u in enumerate(urls)]})
        with contextlib.redirect_stderr(io.StringIO()), mock.patch.dict(os.environ, {"ALERTS": ""}):
            websites.collect(self.out, self.last, [], datetime.date(2027, 1, 11), [], ask_one=said)
        return common.reader(self.out)(websites.NAME)

    def test_keeps_the_failures_and_forgets_the_addresses_wikidata_no_longer_gives(self):
        before = {"since": "2027-01-04", "last": "2027-01-04", "checks": 1, "gone_since": "2027-01-04"}
        self.put(websites.NAME, {"pages": {URL: before, "https://example.org/left": before}})
        found = self.run_on([URL, "https://example.org/fine"], lambda u: "gone" if u == URL else "ok")
        self.assertEqual(list(found["pages"]), [URL])
        self.assertEqual(websites.dead(common.reader(self.out)), {URL})

    def test_an_address_not_asked_keeps_what_was_known(self):
        before = {"since": "2027-01-04", "last": "2027-01-04", "checks": 1}
        entries, answered, _ = websites.check([URL], {URL: before}, "2027-01-11", lambda u: "ok", budget=0)
        self.assertEqual((entries, answered), ({URL: before}, 0))

    def test_a_run_where_most_fail_is_not_kept(self):
        urls = [f"https://example.org/{n}" for n in range(websites.ENOUGH)]
        self.assertEqual(self.run_on(urls, lambda u: "failed"), {})


if __name__ == "__main__":
    unittest.main()
