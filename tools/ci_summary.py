#!/usr/bin/env python3
"""The test workflow's job summaries (.github/workflows/test.yml), as Markdown
on stdout, in the layout of the layout check's (library/boreale-site/tools/
layout_summary.py): read on a phone, so the verdict and what failed come first,
as short lists, and the numbers last. Standard library only.

    tools/ci_summary.py tests <output.txt>
    tools/ci_summary.py explorer <output.txt>
    tools/ci_summary.py pace <pace.jsonl>
    tools/ci_summary.py run <needs.json>

`tests`: what `python -m unittest` printed. `explorer`: what tests/js/smoke.mjs
printed. `pace`: a line of JSON per view and engine from tests/js/pace.mjs
(PACE_JSON). `run`: ci-ok's `toJSON(needs)`. A missing file is a step that
stopped before the end, and fails the verdict.
"""
import json
import re
import sys
from pathlib import Path

SHOWN = 10          # lines listed before the rest is folded
VIEWS = 6           # what the pace check runs: three looks in two engines


def code(text):
    """In a code span: a test's or a page's own words are not Markdown."""
    return "`" + " ".join(str(text).split()).replace("`", "'")[:300] + "`"


def folded(title, lines):
    return [f"<details><summary>{title}</summary>", "", *lines, "", "</details>", ""]


def short_list(lines, what):
    out = lines[:SHOWN] + [""]
    if len(lines) > SHOWN:
        out += folded(f"{len(lines) - SHOWN} more {what}", lines[SHOWN:])
    return out


def read(path):
    try:
        return Path(path).read_text(encoding="utf-8", errors="replace")
    except OSError:
        return ""


def tests(text):
    ran = re.search(r"^Ran (\d+) tests? in ([\d.]+)s", text, re.M)
    end = re.search(r"^(OK|FAILED)(?: \((.*)\))?\s*$", text[ran.end():], re.M) if ran else None
    failed = list(dict.fromkeys(re.findall(r"^(?:FAIL|ERROR): (.+)$", text, re.M)))
    counts = dict(re.findall(r"([\w ]+)=(\d+)", end[2] or "")) if end else {}
    counts = {key.strip(): int(n) for key, n in counts.items()}
    if failed or (end and end[1] != "OK"):
        head = f"## ❌ Tests: {len(failed) or 'some'} failed"
    elif not end:
        head = "## ❌ Tests: did not finish"
    else:
        head = f"## ✅ Tests: {int(ran[1]) - counts.get('skipped', 0)} passed"
    out = [head, ""]
    if failed:
        out += short_list([f"- {code(name)}" for name in failed], "tests")
    if not end:
        out += ["See the job's log.", ""]
    slowest = re.search(r"^Slowest test durations\n-+\n((?:[\d.]+s +.+\n)+)", text, re.M)
    if slowest:
        out += folded("Slowest tests", [f"- {s} · {code(name)}" for s, name in re.findall(r"^([\d.]+s) +(.+)$", slowest[1], re.M)])
    if ran:
        out += [f"<sub>{ran[1]} tests · {counts.get('skipped', 0)} skipped · {float(ran[2]):.0f} s</sub>", ""]
    return "\n".join(out)


def explorer(text):
    lines = [line.rstrip() for line in text.splitlines()]
    if "explorer smoke: ok" in lines:
        return "## ✅ Explorer: every view opened and answered\n"
    problems = [line for line in lines if re.match(r"^[^:]+: (script error|console|\d{3} )", line)]
    asserted = next((line for line in lines if re.search(r"(Assertion|Timeout)Error|^Error\b|^\S+\.\w+: Timeout", line)), "")
    found = ([asserted] if asserted else []) + problems
    out = [f"## ❌ Explorer: {'did not finish' if not problems else f'{len(problems)} problem' + 's' * (len(problems) > 1)}", ""]
    if found:
        out += short_list([f"- {code(line)}" for line in dict.fromkeys(found)], "lines")
    else:
        out += ["See the job's log.", ""]
    return "\n".join(out)


def number(value):
    return f"{round(value, 1):g}"


def pace(text):
    views = []
    for line in text.splitlines():
        try:
            views.append(json.loads(line))
        except ValueError:
            continue
    over = [(v, k, n) for v in views for k, n in v["found"].items() if n > v["budget"][k]]
    missing = VIEWS - len(views)
    if over:
        head = f"## ❌ Sky's cost: {len(over)} budget{'s' * (len(over) > 1)} exceeded"
    elif missing > 0:
        head = f"## ❌ Sky's cost: {missing} of {VIEWS} views did not finish"
    else:
        head = f"## ✅ Sky's cost: {len(views)} views within budget"
    out = [head, ""]
    if over:
        out += short_list([f"- **{v['look']}, {v['engine']}**: {k} is {number(n)}, budget {v['budget'][k]}" for v, k, n in over], "budgets")
    for view in views:
        rows = [f"| {k} | {number(n)} | {view['budget'].get(k, '')} |" for k, n in {**view["found"], **view["told"]}.items()]
        out += folded(f"{view['look']}, {view['engine']}", ["| | Measured | Budget |", "|---|---:|---:|", *rows])
    return "\n".join(out)


def run(text):
    try:
        needs = json.loads(text)
        results = {job: need["result"] for job, need in needs.items()}
    except (ValueError, KeyError, TypeError, AttributeError):
        results = {}
    bad = {job: result for job, result in results.items() if result not in ("success", "skipped")}
    if not results:
        head = "## ❌ CI: no result read"
    elif bad:
        head = f"## ❌ CI: {', '.join(bad)} did not pass"
    else:
        head = "## ✅ CI: every check passed"
    out = [head, ""]
    if bad:
        out += [f"- **{job}**: {result}" for job, result in bad.items()] + [""]
    ran = [job for job, result in results.items() if result == "success"]
    idle = [job for job, result in results.items() if result == "skipped"]
    facts = ([f"passed: {', '.join(ran)}"] if ran else []) + ([f"nothing to check: {', '.join(idle)}"] if idle else [])
    if facts:
        out += [f"<sub>{' · '.join(facts)}</sub>", ""]
    return "\n".join(out)


KINDS = {"tests": tests, "explorer": explorer, "pace": pace, "run": run}


def main(argv):
    if len(argv) != 2 or argv[0] not in KINDS:
        sys.exit(__doc__)
    sys.stdout.write(KINDS[argv[0]](read(argv[1])).rstrip("\n") + "\n")


if __name__ == "__main__":
    main(sys.argv[1:])
