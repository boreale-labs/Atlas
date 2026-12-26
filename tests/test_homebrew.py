import contextlib
import hashlib
import io
import json
import os
import re
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "tools"))
import homebrew  # noqa: E402

AT = homebrew.BIVOUAC + "api/1/"


def served(files):
    """`files` as Bivouac serves them: {path under api/1/: document}."""
    def get(url, limit):
        if url not in files:
            raise OSError(f"{url}: 404")
        return files[url]
    return get


def bivouac(apps, **more):
    body = json.dumps({"schema": 1, "console": "switch", "apps": apps}).encode()
    source = {"schema": 1, "name": "Bivouac", "home": "https://homebrew.example.org/", "pictures": "../../", "updated": "2026-12-25",
              "lists": [{"console": "switch", "file": "apps-switch.json", "sha256": hashlib.sha256(body).hexdigest()},
                        {"console": "later", "file": "apps-later.json"}],
              "languages": ["fr", "de"], "texts": "text/{language}/{file}", **more}
    return {AT + "source.json": json.dumps(source).encode(), AT + "apps-switch.json": body,
            AT + "text/fr/apps-switch.json": json.dumps({"schema": 1, "summaries": {"lamp": "Une lampe"}}).encode()}


LAMP = {"id": "lamp", "name": "Paper Lamp", "summary": "A lamp", "icon": "pictures/lamp/icon.webp"}


class Table(unittest.TestCase):
    """tools/homebrew-games.json, written by hand."""
    def test_every_link_has_its_proof(self):
        table = homebrew.links()
        self.assertEqual(list(table), sorted(table))
        for gid, links in table.items():
            for link in links:
                with self.subTest(homebrew=gid, games=link["games"]):
                    self.assertEqual(set(link), {"kind", "games", "quote", "source"})
                    self.assertIn(link["kind"], homebrew.KINDS)
                    self.assertTrue(link["quote"].strip())
                    self.assertRegex(link["source"], r"^https://github\.com/[\w.-]+/[\w.-]+/blob/(?:[0-9a-f]{40}|[0-9a-f]{64})/\S+#L\d+$")
                    self.assertTrue(link["games"])
                    for ref, name in link["games"].items():
                        self.assertRegex(ref, r"^(Q[1-9]\d*|[a-z0-9-]+/[\w-]+)$")
                        self.assertTrue(name)

    def test_a_game_is_linked_once_to_a_homebrew(self):
        for gid, links in homebrew.links().items():
            refs = [ref for link in links for ref in link["games"]]
            self.assertEqual(len(refs), len(set(refs)), gid)


class Reading(unittest.TestCase):
    def quiet(self, *args):
        with contextlib.redirect_stdout(io.StringIO()) as said:
            return homebrew.collected(*args), said.getvalue()

    def test_what_bivouac_says(self):
        found = homebrew.read({"lamp"}, served(bivouac([LAMP, {"id": "other", "name": "Not linked"}])))
        self.assertEqual(found["homebrew"], {"lamp": {
            "name": "Paper Lamp", "summary": "A lamp", "icon": homebrew.BIVOUAC + "pictures/lamp/icon.webp",
            "page": "https://homebrew.example.org/app/lamp/", "consoles": ["switch"], "texts": {"fr": "Une lampe"}}})
        self.assertEqual(found["source"]["home"], "https://homebrew.example.org/")

    def test_the_address_is_written_once(self):
        """Bivouac moved once already: one line to change."""
        root, seen = os.path.join(os.path.dirname(__file__), ".."), []
        for folder in ("tools", "site", ".github"):
            for base, _, files in os.walk(os.path.join(root, folder)):
                for name in files:
                    if name.endswith((".py", ".js", ".html", ".json", ".css", ".yml")):
                        with open(os.path.join(base, name), encoding="utf-8") as f:
                            seen += [name] * len(re.findall(r"boreale-labs\.github\.io/Bivouac|bivouac\.boreale\.dev", f.read()))
        self.assertEqual(seen, ["homebrew.py"])

    def test_a_newer_schema_or_another_file_is_refused(self):
        files = bivouac([LAMP])
        with self.assertRaises(ValueError):
            homebrew.read({"lamp"}, served({**files, AT + "source.json": files[AT + "source.json"].replace(b'"schema": 1', b'"schema": 2')}))
        with self.assertRaises(ValueError):
            homebrew.read({"lamp"}, served({**files, AT + "apps-switch.json": files[AT + "apps-switch.json"] + b" "}))

    def test_a_home_not_on_https_is_not_followed(self):
        found = homebrew.read({"lamp"}, served(bivouac([LAMP], home="http://homebrew.example.org/")))
        self.assertEqual(found["homebrew"]["lamp"]["page"], homebrew.BIVOUAC + "app/lamp/")

    def test_without_bivouac_what_the_site_had_is_kept(self):
        live = {"schema": 1, "source": {"name": "Bivouac"}, "homebrew": {"lamp": {"name": "Paper Lamp", "games": [1]}, "gone": {"name": "Unlinked"}}}
        found, said = self.quiet({"lamp"}, served({homebrew.LIVE: json.dumps(live).encode()}))
        self.assertEqual(found["homebrew"], {"lamp": {"name": "Paper Lamp"}})
        self.assertIn("::warning::", said)
        self.assertEqual(self.quiet({"lamp"}, served({}))[0]["homebrew"], {})


class Marking(unittest.TestCase):
    def mark(self, made, one, sheets, apps=("lamp", "lens")):
        doc = {"schema": 1, "source": {}, "homebrew": {k: {"name": k.title(), "consoles": ["switch"], "page": f"https://example.org/{k}"} for k in apps}}
        with contextlib.redirect_stdout(io.StringIO()) as said:
            out = homebrew.mark(doc, made, one, sheets, lambda p, g, s: s.get("qid") or (g if g.startswith("Q") else ""))
        return out["homebrew"], said.getvalue()

    @staticmethod
    def link(kind, **games):
        return {"kind": kind, "games": games, "quote": "q", "source": "s"}

    def test_every_sheet_of_the_game_says_it(self):
        one = {"Q1": {"name": "Amber Lantern"}}
        sheets = {"steam": {"10": {"name": "Amber Lantern", "qid": "Q1"}, "11": {"name": "Amber Lantern II", "qid": "Q2"}}, "nes": {"Q1": {"name": "Amber Lantern"}}}
        out, said = self.mark({"lamp": [self.link("tool", Q1="Amber Lantern")], "lens": [self.link("engine", Q1="Amber Lantern")]}, one, sheets)
        rows = [["lens", "engine"], ["lamp", "tool"]]
        self.assertEqual([one["Q1"]["homebrew"], sheets["steam"]["10"]["homebrew"], sheets["nes"]["Q1"]["homebrew"]], [rows] * 3)
        self.assertNotIn("homebrew", sheets["steam"]["11"])
        self.assertEqual(out["lamp"]["games"], [{"game": "Q1", "name": "Amber Lantern", "kind": "tool", "quote": "q", "source": "s"}])
        self.assertEqual(said, "")

    def test_a_game_that_is_gone_or_another_is_left_out_and_said(self):
        sheets = {"steam": {"10": {"name": "Frost Harbor"}}}
        out, said = self.mark({"lamp": [{**self.link("tool"), "games": {"steam/10": "Amber Lantern", "Q9": "Gone"}}]}, {}, sheets)
        self.assertEqual((out, sheets["steam"]["10"]), ({}, {"name": "Frost Harbor"}))
        self.assertIn("2 games", said)

    def test_a_homebrew_that_left_bivouac_leaves(self):
        sheets = {"steam": {"10": {"name": "Amber Lantern"}}}
        self.assertEqual(self.mark({"lamp": [{**self.link("tool"), "games": {"steam/10": "Amber Lantern"}}]}, {}, sheets, apps=())[0], {})
        self.assertNotIn("homebrew", sheets["steam"]["10"])


if __name__ == "__main__":
    unittest.main()
