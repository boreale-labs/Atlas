"""tools/archive.sh against a repository whose releases are locked once published (GitHub's immutable releases): a
second run of a day leaves the first release and its tag as they are, and only drafts are deleted."""
import json
import os
import subprocess
import tempfile
import unittest

ROOT = os.path.join(os.path.dirname(__file__), "..")
# `gh`, as far as archive.sh uses it, on the releases kept in $STATE; a published one is never deleted nor changed.
GH = """#!/usr/bin/env python3
import json, os, subprocess, sys
path = os.environ["STATE"]
releases = json.load(open(path))
args = sys.argv[1:]
if args[0] == "api" and "DELETE" in args:
    ident = int(args[-1].rsplit("/", 1)[1])
    assert all(r["draft"] for r in releases if r["id"] == ident), "a published release deleted"
    releases = [r for r in releases if r["id"] != ident]
elif args[0] == "api":
    sys.exit(subprocess.run(["jq", "-r", args[args.index("--jq") + 1]], input=json.dumps(releases), text=True).returncode)
elif args[1] == "create":
    releases.append({"id": len(releases) + 100, "tag_name": args[2], "draft": True, "files": []})
else:
    one = next(r for r in releases if r["tag_name"] == args[2])
    assert one["draft"], "a published release changed"
    if args[1] == "upload":
        one["files"].append(os.path.basename(args[3]))
    else:
        one["draft"] = False
json.dump(releases, open(path, "w"))
"""


class Archive(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        at = lambda *p: os.path.join(self.tmp.name, *p)
        for directory in ("bin", "data"):
            os.mkdir(at(directory))
        for name, body in (("bin/gh", GH), ("bin/sleep", "#!/bin/sh\n"), ("data/popular.json", "{}"),
                           ("releases.json", "[]")):
            with open(at(name), "w", encoding="utf-8") as f:
                f.write(body)
        os.chmod(at("bin/gh"), 0o755)
        os.chmod(at("bin/sleep"), 0o755)
        self.env = {**os.environ, "PATH": at("bin") + os.pathsep + os.environ["PATH"], "STATE": at("releases.json"),
                    "GITHUB_REPOSITORY": "owner/repo", "GIT_AUTHOR_NAME": "t", "GIT_AUTHOR_EMAIL": "t@example.org",
                    "GIT_COMMITTER_NAME": "t", "GIT_COMMITTER_EMAIL": "t@example.org",
                    "GIT_CONFIG_GLOBAL": os.devnull, "GIT_CONFIG_SYSTEM": os.devnull}
        self.run_in(self.tmp.name, "git", "init", "-q", "--bare", "-b", "main", at("origin.git"))
        self.run_in(self.tmp.name, "git", "clone", "-q", at("origin.git"), at("work"))
        self.commit()

    def run_in(self, cwd, *command):
        return subprocess.run(command, cwd=cwd, env=self.env, check=True, capture_output=True, text=True).stdout

    def commit(self):
        work = os.path.join(self.tmp.name, "work")
        self.run_in(work, "git", "commit", "-q", "--allow-empty", "-m", "main")
        self.run_in(work, "git", "push", "-q", "origin", "HEAD:main")
        self.env["GITHUB_SHA"] = self.run_in(work, "git", "rev-parse", "HEAD").strip()
        return self.env["GITHUB_SHA"]

    def archive(self):
        self.run_in(os.path.join(self.tmp.name, "work"), "bash", os.path.abspath(os.path.join(ROOT, "tools/archive.sh")),
                    os.path.join(self.tmp.name, "data"), "2026-11-02", os.path.join(self.tmp.name, "out"))

    def releases(self):
        with open(self.env["STATE"], encoding="utf-8") as f:
            return {r["tag_name"]: r for r in json.load(f)}

    def tag(self, name):
        return self.run_in(os.path.join(self.tmp.name, "origin.git"), "git", "rev-parse", name).strip()

    def test_a_second_run_of_the_day_keeps_the_first_release_and_its_tag(self):
        first = self.env["GITHUB_SHA"]
        self.archive()
        second = self.commit()
        self.archive()
        releases = self.releases()
        self.assertEqual(sorted(releases), ["data-2026-11-02", "data-2026-11-02-2"])
        self.assertEqual([r["draft"] for r in releases.values()], [False, False])
        self.assertIn("atlas-data-2026-11-02.zip", releases["data-2026-11-02"]["files"])
        self.assertEqual((self.tag("data-2026-11-02"), self.tag("data-2026-11-02-2")), (first, second))

    def test_a_draft_left_by_a_failed_run_is_deleted_and_its_name_taken_again(self):
        with open(self.env["STATE"], "w", encoding="utf-8") as f:
            json.dump([{"id": 1, "tag_name": "data-2026-11-02", "draft": True, "files": []}], f)
        self.archive()
        releases = self.releases()
        self.assertEqual(list(releases), ["data-2026-11-02"])
        self.assertFalse(releases["data-2026-11-02"]["draft"])


if __name__ == "__main__":
    unittest.main()
