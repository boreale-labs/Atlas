"""The "Use it" examples (tools/use_examples.py): each one is run against a fixture
served from this machine, and has to print the same five lines."""
import functools
import http.server
import json
import os
import shutil
import subprocess
import sys
import tempfile
import threading
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "tools"))
import use_examples  # noqa: E402

# Seven made-up games: the five best known come out, best first; the two tied are kept in file order.
GAMES = {"0100A1B2C3D4E000": [80, 12, 90], "0100B1B2C3D4E000": [70, 0, 0], "0100C1B2C3D4E000": [60, -3, 0],
         "0100D1B2C3D4E000": [50, 0, 0], "0100E1B2C3D4E000": [40, 1, 0], "0100F1B2C3D4E000": [30, 0, 0],
         "0100F2B2C3D4E000": [20, 0, 0]}
EXPECTED = [f"{game}\t{row[0]}" for game, row in list(GAMES.items())[:5]]


def lines(out: str) -> list:
    """Each tool's output as `game<TAB>score` (Python and Node join with a space, DuckDB prints a table)."""
    rows = []
    for line in out.splitlines():
        parts = line.replace("│", " ").replace("|", " ").split()
        if len(parts) == 2 and parts[0].startswith("0100") and parts[1].isdigit():
            rows.append(f"{parts[0]}\t{parts[1]}")
    return rows


class Examples(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.mkdtemp()
        path = os.path.join(cls.tmp, "platforms", "switch")
        os.makedirs(path)
        with open(os.path.join(path, "popular.json"), "w", encoding="utf-8") as f:
            json.dump({"schema": 1, "generated": "2026-11-02", "games": GAMES}, f)
        class Quiet(http.server.SimpleHTTPRequestHandler):
            def log_message(self, *args):
                pass
        handler = functools.partial(Quiet, directory=cls.tmp)
        cls.server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        cls.url = f"http://127.0.0.1:{cls.server.server_address[1]}/platforms/switch/popular.json"
        cls.file = os.path.join(path, "popular.json")

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        shutil.rmtree(cls.tmp)

    def run_cmd(self, cmd, **kw):
        done = subprocess.run(cmd, capture_output=True, text=True, timeout=60, **kw)
        self.assertEqual(done.returncode, 0, done.stderr)
        return lines(done.stdout)

    def test_the_address_is_the_one_the_docs_give(self):
        self.assertEqual(use_examples.URL, "https://cdn.jsdelivr.net/gh/boreale-labs/Atlas@data/platforms/switch/popular.json")
        with open(os.path.join(os.path.dirname(__file__), "..", "docs", "data-files.md"), encoding="utf-8") as f:
            self.assertIn(use_examples.URL, f.read())

    def test_curl(self):
        if not (shutil.which("curl") and shutil.which("jq")):
            self.skipTest("curl and jq are needed")
        self.assertEqual(self.run_cmd(["bash", "-c", use_examples.code("curl", self.url)]), EXPECTED)

    def test_python(self):
        self.assertEqual(self.run_cmd([sys.executable, "-I", "-c", use_examples.code("python", self.url)]), EXPECTED)

    def test_javascript(self):
        node = shutil.which("node")
        if not node:
            self.skipTest("node is needed")
        script = os.path.join(self.tmp, "example.mjs")   # top-level await: a module
        with open(script, "w", encoding="utf-8") as f:
            f.write(use_examples.code("javascript", self.url))
        self.assertEqual(self.run_cmd([node, script]), EXPECTED)

    def test_duckdb(self):
        try:
            import duckdb
        except ImportError:
            self.skipTest("duckdb is needed")
        # The file's path rather than its address: DuckDB reads an address through its httpfs extension,
        # which it downloads on first use, and a test does not wait on that.
        rows = duckdb.sql(use_examples.code("duckdb", self.file).rstrip(";")).fetchall()
        self.assertEqual([f"{g}\t{s}" for g, s in rows], EXPECTED)


if __name__ == "__main__":
    unittest.main()
