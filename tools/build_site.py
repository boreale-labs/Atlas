#!/usr/bin/env python3
"""Builds Atlas's website (the PlayInsights repository's) into <out-dir> (site/README.md).

    python3 tools/build_site.py <out-dir> [<data-dir> [<given> [<homebrew> [<playtime>]]]]

<data-dir> is a copy of the data branch (git clone -b data): it is
published as it is under data/, cut for the explorer under x/
(tools/site_data.py), and its index.json gives the files' page its rows,
their sizes and days. Without it the pages are built with no figures.
<given> is what tools/given.py read of the live site: the games whose address was
given, which keep their page. A build that is put online needs it.
<homebrew> is what tools/homebrew.py read of Bivouac: the homebrew made for a game.
<playtime> is what tools/playtime.py read of IGDB: how long a game takes to finish.

site/template.html is the page around site/home.html (the project),
site/files.html (files/: what is published and how to read it), site/news.html,
site/status.html, site/takedown.html (takedown/: removal and copyright requests)
and site/explore.html (explore/: the explorer, assets/explore/,
a module a screen); each {{key}} is the key's text in the language's catalog,
site/i18n/<language>.json. What the home page draws from the data is
tools/site_home.py's.
The fifteen languages of Boréale's sites (LANGUAGES): English at the root,
each other one in its folder (fr/, fr-ca/, de/ ... zh-hant/).

SITE_URL is the site's address (https://atlas.boreale.dev/ by default);
the links inside the site are relative, so it works at another one
(https://jigsawfr.github.io/Atlas/) too. Python's standard library only.
"""
import base64
import gc
import html
import json
import os
import re
import shutil
import sys
from datetime import date
from pathlib import Path
from urllib.parse import quote, urlparse

sys.path.insert(0, str(Path(__file__).resolve().parent))
import common  # noqa: E402
import game_pages  # noqa: E402
import given  # noqa: E402
import news  # noqa: E402
import platforms  # noqa: E402
import playtime  # noqa: E402
from common import REPORT_SCHEMA  # noqa: E402
import series  # noqa: E402
import site_data  # noqa: E402
import site_home  # noqa: E402
import sky  # noqa: E402
import taxonomy  # noqa: E402
import use_examples  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "site"
# What Boréale's sites share (library/boreale-site, a submodule): the
# languages, the header's menus, the links out and their UTM tags, the
# audience (Umami), the common texts and assets.
sys.path.insert(0, str(ROOT / "library" / "boreale-site"))
import boreale_site as boreale  # noqa: E402
from boreale_site import LANGUAGES, OG_LOCALES, fill, folder, landscape  # noqa: E402
from boreale_site.product import json_ld  # noqa: E402

ATLAS = boreale.Site("atlas", os.environ.get("SITE_URL"))
# What the files are for, on the home page: an idea (idea_<key> of the catalogs) and the file that holds it.
IDEAS = [("alike", "similar.json"), ("soon", "upcoming.json"), ("links", "links.json")]
VERSIONS = {}  # the projects' latest releases, for the menu of Boréale's sites (main())
SITE_URL = ATLAS.url
GITHUB = "https://github.com/boreale-labs/Atlas"
# The platforms, in their order: those the data has are live, the others coming.
PLATFORMS = [(p[0], p[1]) for p in platforms.STORES + platforms.CONSOLES] + [(p[0], p[1]) for p in platforms.RETRO]
STORE_IDS = {p[0] for p in platforms.STORES + platforms.CONSOLES}   # the status page has them first
UI_ICONS = ["search", "chevron-down", "chevron-left", "sliders-horizontal", "layout-grid", "list", "ellipsis", "x", "arrow-up", "arrow-down", "share-2", "house", "compass", "heart", "git-compare-arrows", "minus", "plus", "check",
            "sparkles", "flame", "calendar", "mountain", "text-quote", "gamepad-2", "library", "gift", "flag", "server", "monitor-smartphone", "dices",
            "layers", "orbit", "move-horizontal", "hourglass", "moon"]
MACHINES = "|".join(re.escape(p[0]) for p in platforms.RETRO)
# The pages, by their path under each language's folder.
PAGES = {"": "home", "explore/": "explore", "files/": "files", "news/": "news", "status/": "status", "open/": "open", "quiz/": "quiz", "takedown/": "takedown"}
SCRIPTS = {"explore": "explore/main", "open": "open", "quiz": "quiz"}      # the pages with a module of their own
FED = {"home", "news", "status"}      # the pages whose words also change with the data
# A file made every day; the others every week (late past 2 and 9 days).
# The sources collected every day (in part: wikidata's pages, wikipedia's
# daily views; tools/collect.py); the others every week. The status page
# marks one late past 2 days, or 9.
DAILY_SOURCES = {"wikipedia", "wikidata"}
# The daily run (daily.yml) also writes the trends' reach.json and, at each
# publication, changes.json, report.json and index.json.
DAILY = re.compile(r"^platforms/(switch|steam)/(popular|reach)\.json$|^(changes|report|index)\.json$"
                   r"|^sources/wikipedia/daily\.json$|^sources/wikidata/[a-z0-9]+-pages\.json$")

# Numbers and sizes as each language writes them: the thousands' and the
# decimals' marks, the units.
MARKS = {"en-US": (",", "."), "fr": (" ", ","), "fr-CA": (" ", ","), "de": (".", ","), "es": (".", ","),
         "es-419": (",", "."), "it": (".", ","), "nl": (".", ","), "pt": (" ", ","), "pt-BR": (".", ","),
         "ru": (" ", ","), "ja": (",", "."), "ko": (",", "."), "zh-Hans": (",", "."), "zh-Hant": (",", ".")}
UNITS = {"fr": ("ko", "Mo"), "fr-CA": ("ko", "Mo"), "ru": ("КБ", "МБ")}
def number(n: int, language: str) -> str:
    return f"{n:,}".replace(",", MARKS[language][0])


def size(n: int, language: str) -> str:
    kb, mb = UNITS.get(language, ("kB", "MB"))
    if n < 1_000_000:
        return f"{max(1, round(n / 1000))} {kb}"
    return f"{n / 1_000_000:.1f}".replace(".", MARKS[language][1]) + f" {mb}"


def day(text: str, language: str) -> str:
    """A YYYY-MM-DD as the language writes it, short."""
    try:
        return boreale.day(date.fromisoformat(text), language)
    except (TypeError, ValueError):
        return ""


def families(catalog: dict) -> list:
    """platforms.FAMILIES as [(id, title, ids)], the titles in the page's language. The home page's directory and the
    explorer's lists follow it."""
    return [(family, catalog.get(name, name), ids) for family, name, ids in platforms.FAMILIES]


def platform_names(catalog: dict) -> dict:
    """Each platform's name, by its id: brand names, but the one with a word in it."""
    names = dict(PLATFORMS)
    if catalog.get("x_xbox_store"):
        names["xbox"] = catalog["x_xbox_store"]
    return names


SHOPS = dict(platforms.SHOPS)


def in_family(ids: list, summary: dict, drawn: dict) -> list:
    """A family's platforms the data has, and the shops the sky has games of, as [(id, page in the explorer, games)]:
    a shop has no page of its own, it is a filter of the page of all the games. The games are the sky's, as the
    family's are; the Microsoft Store's folder counts its own, the Xbox's and the PC's."""
    lit = drawn.get("lit") or {}

    def games(k):
        return lit[k] if k in lit and k != "xbox" else (summary.get(k) or {}).get("games")
    return [(k, f"#all/home?platform={k}" if k in SHOPS else f"#{k}/home", games(k))
            for k in ids if (k in lit if k in SHOPS else k in summary or not summary)]


def home_values(language: str, catalog: dict, root: str, summary: dict, drawn: dict) -> dict:
    """The home page's parts made from the data (site_home.py): {{facts}}, {{stars_section}}, {{trends_section}} and
    {{platforms_section}}. A build without data has only the facts that need none."""
    base, names = root + folder(language), platform_names(catalog)

    def section(anchor: str, body: str, action: str = "", css: str = "") -> str:
        lede = catalog[f"{anchor}_lede"]
        return (f'  <section id="{anchor}" class="section{css}">\n    <div class="section-head">\n      <h2>{catalog[f"{anchor}_title"]}</h2>\n'
                f'      <p>{lede}</p>{action}\n    </div>\n{body}\n  </section>\n')

    facts = [(catalog["fact_sources"], catalog["fact_sources_text"])]
    if summary:
        facts = [(catalog["fact_platforms"].replace("{n}", number(len(summary), language)), catalog["fact_platforms_text"]),
                 (catalog["fact_linked"].replace("{n}", number(drawn["linked"], language)), catalog["fact_linked_text"]), *facts]
    parts = {"facts": landscape.facts(facts), "stars_section": "", "trends_section": "", "platforms_section": ""}
    if drawn.get("games"):
        parts["stars_section"] = section("stars", site_home.constellations(
            drawn["games"], catalog, base, names, lambda text: day(text, language)))
    if drawn.get("trends"):
        more = f'\n      <p><a href="{base}explore/#all/trending">{catalog["trends_all"]}</a></p>'
        parts["trends_section"] = section("trends", "    " + site_home.trend_list(
            drawn["trends"], base, names, lambda share: percent(share, language)), more, " split")
    parts["platforms_section"] = section("platforms", "    " + site_home.directory(
        [(family, title, in_family(ids, summary, drawn)) for family, title, ids in families(catalog)], base, {**names, **SHOPS},
        catalog["x_fam_all"], drawn.get("lit") or {}, lambda n: number(n, language)))
    return parts


def file_kind(name: str) -> str:
    if name.startswith("sources/"):
        return "source"
    base = name.rsplit("/", 1)[-1]
    return base[:-5] if base.endswith(".json") else base


def file_rows(language: str, catalog: dict, index: dict) -> str:
    """index.json's files, a source's or the old machines' kind in one row."""
    groups = {}
    for name, f in sorted(((index or {}).get("files") or {}).items()):
        # A source's files in one row (they are not copied here: sources/ is on the `sources` branch).
        key = re.sub(r"^(sources/[^/]+/).*$", r"\1…", name)
        # The old machines' files, one row a kind of file.
        key = re.sub(rf"^platforms/({MACHINES})/", "platforms/<machine>/", key)
        g = groups.setdefault(key, {"bytes": 0, "generated": "", "n": 0, "name": name})
        g["bytes"] += f.get("bytes", 0)
        g["generated"] = max(g["generated"], f.get("generated") or "")
        g["n"] += 1
    groups["index.json"] = {"bytes": 0, "generated": "", "n": 1, "name": "index.json"}
    # The root files stay in view; each platform's files, the old machines' and the sources' fold under their folder.
    folds, root = {}, []
    for key, g in groups.items():
        kind = file_kind(g["name"])
        what = catalog.get(f"file_{kind}", "")
        daily = bool(DAILY.search(g["name"]))
        rhythm = catalog["files_daily"] if daily else catalog["files_weekly"]
        shown = html.escape(key) + (f' <small>×{g["n"]}</small>' if g["n"] > 1 else "")
        when = (f'<time datetime="{g["generated"]}" data-age="{2 if daily else 9}" data-late="{catalog["files_late"]}">'
                f'{day(g["generated"], language)}</time>') if g["generated"] else "—"
        row = (f'<tr><td><code>{shown}</code></td><td>{what}</td><td>{rhythm}</td>'
               f'<td class="num">{size(g["bytes"], language) if g["bytes"] else "—"}</td><td>{when}</td></tr>')
        folder = key.split("/")[0:2] if key.startswith("platforms/") and key.count("/") > 1 else key.split("/")[0:1]
        if "/" not in key:
            root.append(row)
        else:
            folds.setdefault("/".join(folder) + "/", []).append((row, g))
    head = ("<colgroup><col class=\"c-file\"><col class=\"c-what\"><col class=\"c-made\"><col class=\"c-size\"><col class=\"c-upd\"></colgroup>")
    def table(rows, thead=""):
        return f'<table class="files">{head}{thead}<tbody>\n' + "\n".join(rows) + "\n</tbody></table>"
    thead = (f'<thead><tr><th scope="col">{catalog["files_file"]}</th><th scope="col">{catalog["files_what"]}</th>'
             f'<th scope="col">{catalog["files_rhythm"]}</th><th scope="col">{catalog["files_size"]}</th>'
             f'<th scope="col">{catalog["files_updated"]}</th></tr></thead>')
    names, machines = platform_names(catalog), len({n.split("/")[1] for n in (index or {}).get("files") or {}
                                                    if re.match(rf"platforms/({MACHINES})/", n)})
    out = [f'    <div class="table" tabindex="0" role="region" aria-label="{catalog["nav_files"]}">{table(root, thead)}</div>']
    for name, items in sorted(folds.items(), key=lambda kv: (kv[0].startswith("sources/"), "<" in kv[0], kv[0])):
        # What the folder holds, in words, before it is opened, with its files, their size and the last day.
        platform = name.split("/")[1]
        what = (catalog["fold_sources"] if name.startswith("sources/")
                else catalog["fold_machines"].replace("{n}", number(machines, language)) if platform == "<machine>"
                else catalog["fold_platform"].replace("{name}", html.escape(names.get(platform, platform))))
        count = catalog["fold_count"].replace("{n}", number(sum(g["n"] for _, g in items), language))
        total = size(sum(g["bytes"] for _, g in items), language)
        last = day(max(g["generated"] for _, g in items), language)
        out.append(f'    <details class="files-fold"><summary><code>{html.escape(name)}</code><span class="what">{what}</span>'
                   f'<span>{count}</span><span class="num">{total}</span><span>{last}</span></summary>'
                   f'<div class="table" tabindex="0" role="region" aria-label="{html.escape(name, quote=True)}">'
                   + table([r for r, _ in items], thead) + "</div></details>")
    return "\n".join(out)


def percent(share, language: str) -> str:
    n = round((share or 0) * 100)
    return f"{n}\u202f%" if language in ("fr", "fr-CA") else (f"{n} %" if language in ("de", "ru") else f"{n}%")


def age(made: str, report: str):
    """Days between a day and the report's, None when either is missing."""
    try:
        return (date.fromisoformat(report) - date.fromisoformat(made)).days
    except (TypeError, ValueError):
        return None


def state(made: str, report: str, days: int, empty: bool, catalog: dict) -> str:
    """Up to date, late (older than its rhythm allows when the report was
    made: the run left it behind), or no data."""
    late = age(made, report)
    if empty or late is None:
        return f'<span class="state missing">{catalog["status_missing"]}</span>'
    if late > days:
        return f'<span class="state late">{catalog["status_late"]}</span>'
    return f'<span class="state ok">{catalog["status_ok"]}</span>'


def when(made: str, days: int, catalog: dict, language: str) -> str:
    """A day, marked late by site.js when older than `days` today, and
    followed by its age today (data-ago: Intl.RelativeTimeFormat, in the
    page's language)."""
    if not made:
        return "—"
    return (f'<time datetime="{made}" data-age="{days}" data-ago data-late="{catalog["files_late"]}">'
            f'{day(made, language)}</time>')


def late_names(report: dict, made: str) -> list:
    """The sources and platforms of the report that are late or without data (the table's own test)."""
    names = dict(PLATFORMS)
    out = []
    for name, src in sorted((report.get("sources") or {}).items()):
        days = 2 if name in DAILY_SOURCES else 9
        late = age(src.get("generated") or "", made)
        if not src.get("records") or late is None or late > days:
            out.append(name)
    for pid, p in (report.get("platforms") or {}).items():
        late = age(p.get("generated") or "", made)
        if not p.get("games") or late is None or late > 9:
            out.append(names.get(pid, pid))
    return out


def verdict(report: dict, made: str, catalog: dict, language: str) -> str:
    """The page's answer in one line, before the tables: all up to date, or what is late."""
    late = late_names(report, made)
    n_sources, n_platforms = len(report.get("sources") or {}), len(report.get("platforms") or {})
    key = "status_verdict_late" if late else "status_verdict_ok"
    text = (catalog[key].replace("{late}", number(len(late), language)).replace("{sources}", number(n_sources, language))
            .replace("{platforms}", number(n_platforms, language)).replace("{names}", html.escape(", ".join(late))))
    return f'    <p class="verdict {"late" if late else "ok"}">{text}</p>'


def linked_cell(name: str, share, catalog: dict, language: str) -> str:
    """A platform's share of linked games. Below half it carries its why (a store's games mostly have no twin
    elsewhere), as a tooltip and a focusable label for the keyboard and screen readers."""
    text = percent(share, language)
    if (share or 0) >= 0.5:
        return f'<td class="num">{text}</td>'
    hint = html.escape(catalog["status_linked_hint"].replace("{platform}", name), quote=True)
    return f'<td class="num"><span class="hint" tabindex="0" title="{hint}" aria-label="{text}. {hint}">{text}</span></td>'


def branches_section(branches, catalog: dict, language: str) -> list:
    """The size of each branch against the 50 MB jsDelivr serves, from the report's `branches` (none in an older
    report: no section). A branch at 80 % or more is marked, as the run's alert says it."""
    if not isinstance(branches, dict) or not branches:
        return []
    rows = []
    for name, b in sorted(branches.items(), key=lambda kv: -(kv[1].get("share") or 0) if isinstance(kv[1], dict) else 0):
        if not isinstance(b, dict):
            continue
        share = b.get("share") or 0
        # Over the limit jsDelivr serves none of it (`sources` is, on purpose: GitHub serves it).
        key, css = (("over", "missing") if share > 1 else ("near", "late") if share >= common.BRANCH_WARN else ("ok", "ok"))
        cell = f'<span class="state {css}">{catalog[f"status_branch_{key}"]}</span>'
        rows.append(f'          <tr><th scope="row"><code>{html.escape(str(name))}</code></th><td>{cell}</td>'
                    f'<td class="num">{size(b.get("bytes") or 0, language)}</td>'
                    f'<td class="num">{percent(share, language)}</td></tr>')
    if not rows:
        return []
    label = catalog["status_branches_title"]
    return ['  <section id="branches" class="section">', '    <div class="section-head">',
            f'      <h2>{label}</h2>',
            f'      <p>{catalog["status_branches_lede"].replace("{limit}", size(common.BRANCH_LIMIT, language))}</p>', '    </div>',
            f'    <div class="table" tabindex="0" role="region" aria-label="{label}">', '      <table class="status">',
            f'        <thead><tr><th scope="col">{catalog["status_branch"]}</th><th scope="col">{catalog["status_state"]}</th>'
            f'<th scope="col" class="num">{catalog["files_size"]}</th>'
            f'<th scope="col" class="num">{catalog["status_branch_share"]}</th></tr></thead>',
            '        <tbody>', *rows, '        </tbody>', '      </table>', '    </div>', '  </section>', '']


def status_body(language: str, catalog: dict, root: str, report: dict, index: dict) -> str:
    """The data's status (status/), from report.json (tools/report.py) and
    index.json: the run, each source's and platform's last update and state,
    each platform's games linked and reviewed. Without a report (a
    build without data, a branch from before report.json), a note."""
    if not report:
        return (f'  <section id="status" class="section">\n    <p class="note empty">{catalog["status_none"]} '
                f'<a href="{root}{folder(language)}files/">{catalog["nav_files"]}</a></p>\n  </section>')
    made = report.get("generated") or ""
    files = (index or {}).get("files") or {}
    run = catalog.get(f'status_run_{report.get("run")}', html.escape(str(report.get("run") or "—")))
    stats = [(catalog["status_generated"], when(made, 2, catalog, language)), (catalog["status_run"], run)]
    if files:
        stats += [(catalog["status_files_count"], number(len(files), language)),
                  (catalog["files_size"], size(sum(f.get("bytes", 0) for f in files.values()), language))]
    out = ['  <section id="run" class="section">', verdict(report, made, catalog, language), '    <dl class="stats">']
    out += [f"      <div><dt>{k}</dt><dd>{v}</dd></div>" for k, v in stats]
    out += ['    </dl>', '  </section>', '']
    head = (f'<th scope="col">{catalog["status_state"]}</th>')
    rows = []
    for name, s in sorted((report.get("sources") or {}).items()):
        days = 2 if name in DAILY_SOURCES else 9
        rhythm = catalog["files_daily"] if days == 2 else catalog["files_weekly"]
        rows.append(f'          <tr><th scope="row"><code>{html.escape(name)}</code></th>'
                    f'<td>{state(s.get("generated") or "", made, days, not s.get("records"), catalog)}</td><td>{rhythm}</td>'
                    f'<td class="num">{number(s.get("records") or 0, language)}</td>'
                    f'<td class="num">{size(s.get("bytes") or 0, language)}</td>'
                    f'<td>{when(s.get("generated") or "", days, catalog, language)}</td></tr>')
    out += ['  <section id="sources" class="section">', '    <div class="section-head">',
            f'      <h2>{catalog["status_sources_title"]}</h2>', f'      <p>{catalog["status_sources_lede"]}</p>', '    </div>',
            f'    <div class="table" tabindex="0" role="region" aria-label="{catalog["status_sources_title"]}">',
            '      <table class="status">',
            f'        <thead><tr><th scope="col">{catalog["status_source"]}</th>{head}<th scope="col">{catalog["files_rhythm"]}</th>'
            f'<th scope="col" class="num">{catalog["status_records"]}</th><th scope="col" class="num">{catalog["files_size"]}</th>'
            f'<th scope="col">{catalog["files_updated"]}</th></tr></thead>',
            '        <tbody>', *rows, '        </tbody>', '      </table>', '    </div>', '  </section>', '']
    out += branches_section(report.get("branches"), catalog, language)
    names = dict(PLATFORMS)
    reported = report.get("platforms") or {}

    def table(ids, label):
        rows = []
        for pid in ids:
            p = reported[pid]
            days = 9  # a platform's file is made by the weekly build (popular.json, the daily one, is another file)
            rows.append(f'          <tr><th scope="row">{html.escape(names.get(pid, pid))}</th>'
                        f'<td>{state(p.get("generated") or "", made, days, not p.get("games"), catalog)}</td>'
                        f'<td class="num">{number(p.get("games") or 0, language)}</td>'
                        + linked_cell(names.get(pid, pid), p.get("linked"), catalog, language)
                        + f'<td class="num">{percent(p.get("reviewed"), language)}</td>'
                        + f'<td>{when(p.get("generated") or "", days, catalog, language)}</td></tr>')
        return [f'    <div class="table" tabindex="0" role="region" aria-label="{label}">', '      <table class="status">',
                f'        <thead><tr><th scope="col">{catalog["status_platform"]}</th>{head}'
                f'<th scope="col" class="num">{catalog["status_games"]}</th><th scope="col" class="num">{catalog["status_linked"]}</th>'
                f'<th scope="col" class="num">{catalog["status_reviewed"]}</th>'
                f'<th scope="col">{catalog["files_updated"]}</th></tr></thead>',
                '        <tbody>', *rows, '        </tbody>', '      </table>', '    </div>']

    order = [k for k, _ in PLATFORMS]
    known = sorted(reported, key=lambda k: (order.index(k) if k in order else len(order), k))
    stores = [k for k in known if k not in names or k in STORE_IDS]
    machines = [k for k in known if k in names and k not in STORE_IDS]
    out += ['  <section id="platforms" class="section">', '    <div class="section-head">',
            f'      <h2>{catalog["status_platforms_title"]}</h2>', f'      <p>{catalog["status_platforms_lede"]}</p>', '    </div>']
    out += table(stores, catalog["status_platforms_title"])
    if machines:
        retro = catalog["status_retro"].replace("{n}", str(len(machines)))
        behind = [k for k in machines if late_names({"platforms": {k: reported[k]}}, made)]
        state_text = (catalog["status_retro_late"].replace("{n}", number(len(behind), language)) if behind
                      else catalog["status_retro_ok"])
        out += [f'    <details class="retro"><summary>{retro}<span class="retro-state {"late" if behind else "ok"}">'
                f'{state_text}</span></summary>', *table(machines, retro), '    </details>']
    out += [f'    <p class="note">{catalog["status_note"]} <a href="{root}data/report.json">report.json</a></p>',
            f'    <p class="note">{catalog["status_linked_why"]}</p>', '  </section>']
    return "\n".join(out)


def news_body(language: str, catalog: dict, root: str, found: dict) -> str:
    """The week's releases and the next one's (news/), day by day (tools/news.py), and the ways to the other weeks, to
    the calendar and to the feed."""
    home = root + folder(language)
    ways = (f'    <div class="actions"><a class="button primary" href="{home}explore/#all/releases">{catalog["news_open"]}</a>\n'
            + (f'      <a class="button" href="{root}calendar/all.ics">{catalog["x_ics_follow"]}</a>\n' if found else "") +
            f'      <a class="button" href="{home}news/feed.xml" type="application/atom+xml">{catalog["news_feed"]}</a></div>')
    out = ['  <section id="news" class="section">', ways]
    for (start, days), title in zip((found or {}).get("weeks") or [], ("x_place_week", "news_next")):
        out += [f'    <div class="news-week" id="w-{news.iso(start)}">',
                f'      <h2>{catalog[title]} <span class="count">{day(news.iso(start), language)} – {day(news.iso(start + 6), language)}</span></h2>', "      <div>"]
        for number_of, games in days:
            rest = len(games) - news.DAY_LIST
            more = (f'<a href="{home}explore/#all/releases?week={news.iso(number_of)}">{catalog["news_more"].replace("{n}", number(rest, language))}</a>'
                    if rest > 0 else "")
            out += [f'      <h3><time datetime="{news.iso(number_of)}">{day(news.iso(number_of), language)}</time></h3>',
                    "      " + news.games_list(games[:news.DAY_LIST], root, folder(language), more).replace("<li", "\n        <li").replace("</ul>", "\n      </ul>")]
        out += [*([] if days else [f'      <p class="note empty">{catalog["x_rel_none"]}</p>']), "      </div></div>"]
    if not (found or {}).get("weeks"):
        out.append(f'    <p class="note empty">{catalog["x_rel_none"]}</p>')
    return "\n".join([*out, "  </section>"])


def first_rows(out: Path) -> str:
    """The first games of the explorer's list, written in the page so that a phone shows them before the scripts and the
    data are read: skyhome.js draws the same rows again, with their covers and what is under their names."""
    games = (site_home.read(out / "x" / "sky" / "0.json") or {}).get("games") or []
    stars = (site_home.read(out / "x" / "sky.json") or {}).get("stars") or {}
    renown = base64.b64decode(stars.get("renown", ""))
    rows = []
    for star, (ref, name, *_) in enumerate(games[:12]):
        figure = f'<span class="ks-n">{renown[star]}</span>' if star < len(renown) else ""
        kind, _, key = ref.rpartition("/")
        href = f"#{kind}/game/{quote(key, safe='')}" if kind else f"#game/{quote(key, safe='')}"
        rows.append(f'<li><a class="ks-row" href="{html.escape(href)}"><span class="g-cov"></span><span class="ks-t">'
                    f'<span class="name">{html.escape(name, quote=False)}</span><small>&#160;</small></span>{figure}</a></li>')
    return "".join(rows)


# The files a data set's description points at; every other one is listed by index.json.
MAIN_FILES = ("index.json", "platforms.json", "links.json")


def structured(page: str, language: str, catalog: dict, url: str) -> str:
    """schema.org's description of the home page (the site) and of the files page (the open data), in its language. The
    files come under their sources' terms, which index.json says file by file: no one licence is claimed for them."""
    if page not in ("home", "files"):
        return ""
    hl = next(h for c, _, _, h in LANGUAGES if c == language)
    about = catalog[f"description_{page}"]
    dataset = {"@type": "Dataset", "name": "Atlas", "description": about, "url": ATLAS.address(language, "files/"),
               "inLanguage": "en", "isAccessibleForFree": True, "creator": {"@type": "Organization", "name": "Boréale", "url": "https://boreale.dev/"},
               "distribution": [{"@type": "DataDownload", "name": name, "encodingFormat": "application/json",
                                 "contentUrl": f"{SITE_URL}data/{name}"} for name in MAIN_FILES]}
    if page == "files":
        return json_ld({"@context": "https://schema.org", **dataset})
    return json_ld({"@context": "https://schema.org", "@graph": [
        {"@type": "WebSite", "name": "Atlas", "url": url, "description": about, "inLanguage": hl}, dataset]})


def llms_txt(catalogs: dict) -> str:
    """llms.txt (llmstxt.org): what Atlas is and where its files are, for a program that reads it for someone."""
    return ATLAS.llms("Atlas", f"{catalogs['en-US']['description_home']} {catalogs['en-US']['preview_badge']}.",
                      {code: catalogs[code]["description_home"] for code, *_ in LANGUAGES},
                      [("Explorer", f"{SITE_URL}explore/", catalogs["en-US"]["description_explore"]),
                       ("Files", f"{SITE_URL}files/", catalogs["en-US"]["description_files"]),
                       ("Index of the files", f"{SITE_URL}data/index.json", "Every file, its size, its day, its source and its terms (JSON)."),
                       ("How to read the files", f"{GITHUB}/blob/main/docs/data-files.md", "Each file's fields."),
                       ("Source code", GITHUB, "The tools that make the files and this site.")])


def hero(page: str, catalog: dict, root: str, language: str) -> str:
    """The page's title over the sky; the explorer has its own (explore.html). The home page's has the search and its scene (landscape.scene(), site_home.observatory())."""
    if page == "explore":
        return ""
    if page != "home":
        title = catalog["files_page" if page == "files" else f"{page}_title"]
        return (f'<section class="hero hero-inner">\n    <h1>{title}</h1>\n    <p class="lede">{catalog[f"{page}_lede"]}</p>\n  </section>')
    base = root + folder(language)
    field = html.escape(catalog["find_label"], quote=True)
    return (f'<section class="hero">\n    <h1>{catalog["hero_title"]}</h1>\n    <p class="lede">{catalog["hero_lede"]}</p>\n'
            f'    <div class="actions">\n      <form class="finder" role="search" action="{base}explore/">'
            f'<input type="search" name="q" data-audience="search" aria-label="{field}" placeholder="{html.escape(catalog["find_hint"], quote=True)}" '
            f'autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search">'
            f'<button class="button primary" type="submit">{catalog["x_search"]}</button></form>\n'
            f'      <small>{catalog["hero_note"]} <a href="{base}status/#early-preview">{catalog["preview_title"]}</a></small>\n    </div>\n  </section>\n'
            + "  " + landscape.scene(site_home.observatory(), catalog["scene_label"]))


def header(language: str, catalog: dict, root: str, path: str, page: str) -> str:
    """The header: the project's links, "Explore" as its call to action, GitHub. The explorer's own has its three pages
    that are no list, the releases, the figures and the games to play, beside the files and their status."""
    home = root + folder(language)
    own = [("x_releases", f"{home}explore/#all/releases"), ("x_stats", f"{home}explore/#all/stats"), ("x_play", f"{home}explore/#all/play")]
    links = {"platforms": ("status_platforms_title", f"{home}#platforms"), "files": ("nav_files", f"{home}files/"),
             "news": ("x_releases", f"{home}news/"), "status": ("nav_status", f"{home}status/")}
    return landscape.header(ATLAS, language, catalog, root, path,
                            links=[*own, links["files"], links["status"]] if page == "explore" else list(links.values()),
                            cta=("nav_try", f"{home}explore/"), github=GITHUB, latest=VERSIONS,
                            current={"explore": "nav_try", "files": "nav_files", "news": "x_releases", "status": "nav_status"}.get(page))


def footer(language: str, catalog: dict, root: str) -> str:
    home = root + folder(language)
    return landscape.footer(ATLAS, language, catalog, root,
                            columns=[(catalog["nav_project"], [(catalog["nav_explore"], f"{home}explore/"),
                                                               (catalog["x_stats"], f"{home}explore/#all/stats"),
                                                               (catalog["x_play"], f"{home}explore/#all/play"),
                                                               (catalog["x_releases"], f"{home}news/"),
                                                               (catalog["preview_badge"], f"{home}status/#early-preview"),
                                                               ("GitHub", GITHUB), (catalog["footer_issues"], f"{GITHUB}/issues")]),
                                     (catalog["footer_data"], [(catalog["nav_files"], f"{home}files/"),
                                                               (catalog["nav_status"], f"{home}status/"),
                                                               (catalog["status_sources_title"], f"{home}files/#sources"),
                                                               (catalog["footer_releases"], f"{GITHUB}/releases")])],
                            about=[catalog["footer_about"]], fine=catalog["footer_trademarks"],
                            takedown=(catalog["chrome_takedown"], f"{home}takedown/"))


def icon_sprite() -> str:
    """The icons the explorer draws, as the <symbol>s of one sprite the page holds: one per notion
    of the taxonomy (i-<kind letter>-<key>) and one per kind of facet (i-k-<kind>), drawn by
    Lucide's icons (site/icons/)."""
    def drawing(name: str) -> str:
        text = (SITE / "icons" / f"{name}.svg").read_text(encoding="utf-8")
        return " ".join(re.search(r"<svg[^>]*>(.*)</svg>", text, re.S).group(1).split())

    symbols = [(f"i-{letter}-{key}", icon) for letter, key, icon, _ in taxonomy.CONCEPTS]
    symbols += [(f"i-k-{kind}", icon) for kind, icon in taxonomy.KIND_ICONS.items()]
    # The explorer's controls (i-ui-<name>).
    symbols += [(f"i-ui-{name}", name) for name in UI_ICONS]
    return "".join(f'<symbol id="{name}" viewBox="0 0 24 24">{drawing(icon)}</symbol>' for name, icon in symbols)


def send_guide(language: str) -> str:
    """The Bridge's page on sending a game from here to a console, in the language: its folders are named like Atlas's."""
    return f"https://bridge.lantern.boreale.dev/{folder(language)}send/"


def strings(catalog: dict, language: str, summary: dict) -> str:
    """The explorer's texts and settings, as JSON in the page (data, not a script)."""
    body = {k: v for k, v in catalog.items() if k.startswith("x_")}
    body["_platforms"] = {k: summary[k]["shards"] for k in summary}
    body["_folder"] = folder(language)    # Bivouac's pages are in the same folders (explore/homebrew.js)
    body["_guide"] = html.unescape(ATLAS.utm(send_guide(language), "link"))      # the link of explore/bridge.js
    body["_names"] = platform_names(catalog)
    body["_partial"] = sorted(platforms.PARTIAL & set(summary))
    body["_families"] = {family: {"name": title, "ids": ids} for family, title, ids in families(catalog)}
    return json.dumps(body, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")


def takedown_values(catalog: dict) -> dict:
    """The lists of takedown/: what Atlas holds, what it can do, what a request says."""
    said = lambda *keys: landscape.rows((catalog[f"tk_{key}"], catalog[f"tk_{key}_text"]) for key in keys)   # noqa: E731
    return {"tk_holds": said("data", "texts", "pictures"), "tk_can_rows": said("can", "cannot", "releases"),
            "tk_ask_rows": said("which", "what", "proof")}


def page_html(template: str, language: str, catalog: dict, path: str, page: str, summary: dict, index: dict,
              report: dict = None, found: dict = None, drawn: dict = None) -> str:
    depth = path.count("/") + (1 if language != "en-US" else 0)
    root = "../" * depth
    body = (SITE / f"{page}.html").read_text(encoding="utf-8")
    hl = next(h for c, _, _, h in LANGUAGES if c == language)
    values = dict(catalog)
    values.update({
        "lang": hl, "root": root, "home": folder(language), "site": SITE_URL, "page": page,
        "url": SITE_URL + folder(language) + path,
        "title": catalog[f"title_{page}"], "description": html.escape(catalog[f"description_{page}"], quote=True),
        "og_locale": OG_LOCALES[language],
        "share_image": ATLAS.share_image(language, catalog["title_home"]),
        "structured": structured(page, language, catalog, ATLAS.address(language, path)),
        "first_visit": ' data-first-visit=""' if language == "en-US" and path == "" else "",
        "indexing": ATLAS.indexing(language, path), "first_script": "",
        # The page's chrome (boreale-site's landscape.css and chrome.js): both themes, the skip link, the sky
        # (around the scene on the home page, a quieter one elsewhere), the header and the footer.
        "theme": landscape.theme(root if page == "home" else None),
        "skip": ATLAS.skip(catalog),
        "sky": landscape.sky() if page == "home" else ATLAS.sky(),
        "header": header(language, catalog, root, path, page),
        "footer": footer(language, catalog, root),
        "status_body": status_body(language, catalog, root, report, index) if page == "status" else "",
        "news_body": news_body(language, catalog, root, found or {}) if page == "news" else "",
        "feed_link": f'<link rel="alternate" type="application/atom+xml" title="{html.escape(catalog["title_news"], quote=True)}" '
                     f'href="{root}{folder(language)}news/feed.xml">',
        # The explorer's own: its styles and its modules.
        "styles": "\n".join(f'<link rel="stylesheet" href="{root}assets/{name}.css">' for name in ("explorer", "sheet", "editions", "homebrew", "length", "sky", "screens", "library", "path", "quiz", "releases")) if page == "explore" else "",
        "scripts": f'<script type="module" src="{root}assets/{SCRIPTS[page]}.js"></script>' if page in SCRIPTS else "",
        "audience": ATLAS.audience(root, before_send="atlasSeen"),      # assets/site.js
        "hero": hero(page, catalog, root, language),
        **(home_values(language, catalog, root, summary, drawn or {}) if page == "home" else {}),
        "file_rows": file_rows(language, catalog, index) if page == "files" else "",
        **(takedown_values(catalog) if page == "takedown" else {}),
        "use_examples": use_examples.panels(catalog) if page == "home" else "",
        "send_guide": send_guide(language) if page == "home" else "",
        "ideas": landscape.rows((catalog[f"idea_{k}"], f'<code>{f}</code> {catalog[f"idea_{k}_text"]}') for k, f in IDEAS) if page == "home" else "",
        "strings": strings(catalog, language, summary) if page == "explore" else "",
        # The explorer opens on its sky (sky.css, before any script): how many games are in it.
        "body_class": " explorer-page x-sky" if page == "explore" else "",
        "sky_count": catalog["x_count"].replace("{n}", number((drawn or {}).get("sky") or 0, language)) if page == "explore" else "",
        "icons": icon_sprite() if page == "explore" else "",
        "sky_rows": (drawn or {}).get("rows", "") if page == "explore" else "",
    })
    values["body"] = fill(body, values)
    return ATLAS.links_out(fill(template, values))


def lost_page(template: str, language: str, catalog: dict) -> str:
    """404.html, the page not found. GitHub Pages serves the root's, the English one, at any address: its links start
    from the site's root, and boreale-site's lang.js sends a visitor reading another language to that language's."""
    root = urlparse(SITE_URL).path
    values = dict(catalog)
    values.update({
        "lang": next(h for c, _, _, h in LANGUAGES if c == language), "root": root, "page": "lost",
        "url": SITE_URL + folder(language), "title": catalog["lost_page_title"],
        "description": html.escape(catalog["lost_text"], quote=True), "og_locale": OG_LOCALES[language],
        "share_image": ATLAS.share_image(language, catalog["title_home"]),
        "first_visit": f' data-lost="{root}"' if language == "en-US" else "",
        "indexing": ATLAS.indexing(language, "", True), "theme": landscape.theme(), "skip": ATLAS.skip(catalog), "sky": ATLAS.sky(),
        "header": header(language, catalog, root, "", "lost"), "footer": footer(language, catalog, root),
        "feed_link": "", "structured": "", "styles": "", "body_class": "", "audience": ATLAS.audience(root), "body": "", "scripts": "",
        # An address of a game that has no page opens its sheet: before lang.js, which goes to another language's 404.html.
        "first_script": f'<script src="{root}assets/lost.js"></script>\n' if language == "en-US" else "",
        "hero": f'<section class="hero hero-inner">\n    <h1>{catalog["lost_title"]}</h1>\n    <p class="lede">{catalog["lost_text"]}</p>\n'
                f'    <div class="actions"><a class="button primary" href="{root}{folder(language)}">{catalog["lost_back"]}</a></div>\n  </section>',
    })
    return ATLAS.links_out(fill(template, values))


def lastmod(page: str, language: str, made: str):
    """The day a page last changed, for the sitemap: its sources' last commit, or the data's day where the page shows
    it. None where neither is known (a shallow clone without data)."""
    days = [boreale.changed(SITE.parent, SITE / f"{page}.html", SITE / "template.html", SITE / "i18n" / f"{language}.json"),
            made[:10] if page in FED else None]
    return max(filter(None, days), default=None)


def main() -> None:
    global VERSIONS
    # The build makes millions of small objects and no cycles worth collecting: the collector's passes over them cost a
    # tenth of its time, for a process that ends with it.
    gc.disable()
    if len(sys.argv) not in (2, 3, 4, 5, 6):
        sys.exit(__doc__)
    VERSIONS = boreale.latest_versions()
    out = Path(sys.argv[1])
    data = Path(sys.argv[2]) if len(sys.argv) > 2 else None
    kept = json.loads(Path(sys.argv[3]).read_text(encoding="utf-8")) if len(sys.argv) > 3 else None
    known, known_series = (given.items(kept), given.items(kept, "series")) if kept else ([], [])
    brewed = json.loads(Path(sys.argv[4]).read_text(encoding="utf-8")) if len(sys.argv) > 4 else None
    played = playtime.load(sys.argv[5]).get("games") or {} if len(sys.argv) > 5 else {}
    if out.exists():
        shutil.rmtree(out)
    out.mkdir(parents=True)
    shutil.copytree(SITE / "assets", out / "assets")
    shutil.copy(SITE / "assets" / "favicon.ico", out / "favicon.ico")  # asked for at the root by old browsers
    shutil.move(out / "assets" / "sw.js", out / "sw.js")              # a worker acts for the folder it is served from
    boreale.copy_assets(out)
    summary, index, report, found, drawn = {}, {}, {}, {}, {}
    catalogs = boreale.catalogs(SITE / "i18n")
    of_games = 0
    if data:
        # The sources are not the explorer's: left on their branch, the site smaller.
        shutil.copytree(data, out / "data", ignore=lambda d, names: [n for n in names if n.startswith(".git")
                                                                   or (Path(d) == data and n == "sources")])

        def pages(one, sheets_of, outside_of, paged, generated, whole):
            nonlocal of_games
            of_games = game_pages.build(str(out), one, sheets_of, outside_of, paged, generated, ATLAS, landscape.theme(), catalogs, folder, known)
            series.pages(str(out), whole, paged, generated, SITE_URL, catalogs["en-US"], known_series, frames=lambda root: game_pages.framed(
                ATLAS, landscape.theme(), catalogs["en-US"], root, ("boreale", "landscape", "game", "series"), "series"))
        summary = site_data.build(str(data), str(out), pages, known, brewed, known_series, played)
        # The number the explorer shows: a game and its editions are one.
        for platform, games, *_ in (site_home.read(out / "x" / "stats.json") or {}).get("platforms") or []:
            if platform in summary:
                summary[platform]["games"] = games
        index = site_data.read(str(data / "index.json")) or {}
        # report.json has its own schema (common.REPORT_SCHEMA): one of another reads as none.
        report = site_data.read(str(data / "report.json"), REPORT_SCHEMA) or {}
        found = news.load(str(out), {**dict(PLATFORMS), **SHOPS})
        stars = site_home.read(out / "x" / "sky.json") or {}
        drawn = {"games": site_home.games(out), "trends": site_home.trends(out), "linked": site_home.linked(out),
                 "sky": stars.get("games"), "rows": first_rows(out), "lit": sky.tally(stars, platforms.FAMILIES[:-1]) if stars else {}}
    template = (SITE / "template.html").read_text(encoding="utf-8")
    urls = []
    for language, _, _, _ in LANGUAGES:
        for path, page in PAGES.items():
            target = out / folder(language) / path / "index.html"
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(page_html(template, language, catalogs[language], path, page, summary, index, report, found, drawn),
                              encoding="utf-8")
            urls.append((SITE_URL + folder(language) + path, lastmod(page, language, index.get("generated") or "")))
        (out / folder(language) / "404.html").write_text(lost_page(template, language, catalogs[language]), encoding="utf-8")
        hreflang = next(h for c, _, _, h in LANGUAGES if c == language)
        (out / folder(language) / "news" / "feed.xml").write_text(
            news.feed(found, catalogs[language], SITE_URL, folder(language), hreflang, urlparse(SITE_URL).hostname or "atlas",
                      lambda text: day(text, language), date.today().isoformat()), encoding="utf-8")
    (out / "embed").mkdir()
    (out / "embed" / "index.html").write_text(fill((SITE / "embed.html").read_text(encoding="utf-8"), {
        "theme": landscape.theme(), "audience": ATLAS.audience("../"), "title": catalogs["en-US"]["title_home"]}), encoding="utf-8")
    (out / "sitemap.xml").write_text(
        '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        + "".join(f"  <url><loc>{html.escape(u)}</loc>{f'<lastmod>{d}</lastmod>' if d else ''}</url>\n" for u, d in urls)
        + "</urlset>\n", encoding="utf-8")
    if data:      # it leads to the files, which a build without data does not have
        (out / "llms.txt").write_text(llms_txt(catalogs), encoding="utf-8")
    (out / "robots.txt").write_text(f"User-agent: *\nAllow: /\nSitemap: {SITE_URL}sitemap.xml\n"
                                    + (f"Sitemap: {SITE_URL}sitemap-games.xml\nSitemap: {SITE_URL}sitemap-series.xml\n" if of_games else ""), encoding="utf-8")
    host = urlparse(SITE_URL).hostname or ""
    if host and host != "github.io" and not host.endswith(".github.io"):
        (out / "CNAME").write_text(host + "\n", encoding="utf-8")
    (out / ".nojekyll").write_text("", encoding="utf-8")
    total = sum(p.stat().st_size for p in out.rglob("*") if p.is_file())
    print(f"build_site: {len(urls)} pages, {of_games} games' pages, {', '.join(summary) or 'no data'}, {total / 1e6:.1f} MB in {out}")


if __name__ == "__main__":
    main()
