"""tools/ci_summary.py: the verdict each summary opens on, and what it lists."""
import json
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "tools"))
import ci_summary  # noqa: E402


def first(text):
    return text.splitlines()[0]


def view(frame):
    return json.dumps({"look": "sky", "engine": "webkit", "found": {"frame": frame}, "budget": {"frame": 4}, "told": {"fps": 12.34}})


class Tests(unittest.TestCase):
    def test_passed(self):
        text = "..s\n" + "-" * 70 + "\nRan 3 tests in 1.500s\n\nOK (skipped=1)\n"
        self.assertEqual(first(ci_summary.tests(text)), "## ✅ Tests: 2 passed")

    def test_failed(self):
        text = "FAIL: test_a (mod.Case.test_a)\nRan 3 tests in 1.500s\n\nFAILED (failures=1)\n"
        out = ci_summary.tests(text)
        self.assertEqual(first(out), "## ❌ Tests: 1 failed")
        self.assertIn("- `test_a (mod.Case.test_a)`", out)

    def test_cut_short(self):
        self.assertEqual(first(ci_summary.tests("")), "## ❌ Tests: did not finish")


class Explorer(unittest.TestCase):
    def test_ok(self):
        self.assertIn("✅", ci_summary.explorer("explorer smoke: ok\n"))

    def test_problems(self):
        out = ci_summary.explorer("sky: script error: boom\npage: 404 http://localhost/x\n")
        self.assertEqual(first(out), "## ❌ Explorer: 2 problems")


class Pace(unittest.TestCase):
    def test_within(self):
        self.assertEqual(first(ci_summary.pace("\n".join([view(3)] * 6))), "## ✅ Sky's cost: 6 views within budget")

    def test_over(self):
        out = ci_summary.pace(view(5))
        self.assertEqual(first(out), "## ❌ Sky's cost: 1 budget exceeded")
        self.assertIn("**sky, webkit**: frame is 5, budget 4", out)

    def test_missing(self):
        self.assertEqual(first(ci_summary.pace(view(3))), "## ❌ Sky's cost: 5 of 6 views did not finish")


class Run(unittest.TestCase):
    def test_passed_and_skipped(self):
        out = ci_summary.run(json.dumps({"lint": {"result": "success"}, "site": {"result": "skipped"}}))
        self.assertEqual(first(out), "## ✅ CI: every check passed")
        self.assertIn("nothing to check: site", out)

    def test_failed(self):
        self.assertEqual(first(ci_summary.run(json.dumps({"lint": {"result": "failure"}}))), "## ❌ CI: lint did not pass")


if __name__ == "__main__":
    unittest.main()
