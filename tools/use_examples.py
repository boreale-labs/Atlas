"""The "Use it" section's examples (site/home.html, #use): the same question
asked four ways, "the five best-known Switch games", of the file anyone can
read from jsDelivr. They are text, the same in every language of the site;
tests/test_use_examples.py runs each one against a fixture, so an example
that stops working stops the build.

`URL` is where the snippets read from; the tests put a local server's address
in its place.
"""
import html

URL = "https://cdn.jsdelivr.net/gh/boreale-labs/Atlas@data/platforms/switch/popular.json"

# (id, label, code). popular.json is {"games": {title id: [score, rise, ...]}}.
EXAMPLES = [
    ("curl", "curl", """curl -s {url} \\
  | jq -r '.games | to_entries | sort_by(-.value[0])[:5][] | "\\(.key)\\t\\(.value[0])"'"""),
    ("python", "Python", """import json, urllib.request

data = json.load(urllib.request.urlopen("{url}"))
for game, row in sorted(data["games"].items(), key=lambda g: -g[1][0])[:5]:
    print(game, row[0])"""),
    ("javascript", "JavaScript", """const data = await (await fetch("{url}")).json();
Object.entries(data.games)
  .sort((a, b) => b[1][0] - a[1][0])
  .slice(0, 5)
  .forEach(([game, row]) => console.log(game, row[0]));"""),
    ("duckdb", "DuckDB", """SELECT j.key AS game, CAST(j.value->>0 AS INTEGER) AS score
FROM read_json('{url}') AS t, json_each(t.games) AS j
ORDER BY score DESC LIMIT 5;"""),
]


def code(example_id: str, url: str = URL) -> str:
    """One example's text, reading from `url`."""
    return next(c for i, _, c in EXAMPLES if i == example_id).replace("{url}", url)


def panels(catalog: dict) -> str:
    """The examples as the page holds them: one figure each, all in view. site.js turns them
    into tabs (and gives every code block its copy button), so without it all four show."""
    figures = "\n".join(
        f'        <figure id="try-{i}"><figcaption>{label}</figcaption>'
        f'<pre tabindex="0"><code>{html.escape(code(i), quote=False)}</code></pre></figure>'
        for i, label, _ in EXAMPLES)
    return (f'      <div class="try" data-try data-copy="{html.escape(catalog["use_copy"], quote=True)}" '
            f'data-copied="{html.escape(catalog["use_copied"], quote=True)}" '
            f'data-tabs="{html.escape(catalog["use_try_title"], quote=True)}">\n{figures}\n      </div>')
