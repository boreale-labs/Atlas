<div align="center">

<picture>
  <source media="(prefers-color-scheme: light)" srcset=".github/readme/banner-light.webp">
  <img src=".github/readme/banner-dark.webp" alt="Atlas: open data on games, platform by platform" width="760">
</picture>

</div>

# Atlas

Open data on video games, one folder per platform: renown, trends, critics, upcoming releases, traits (series, studios, genres, ratings), similar games, and the ids of a game across stores. Plain JSON files with a schema, rebuilt every week, with trends every day. No key and no account. No prices nor sales.

[![status: early preview](https://img.shields.io/badge/status-early%20preview-orange.svg)](https://atlas.boreale.dev/status/?utm_source=github&utm_medium=readme)
[![test](https://github.com/boreale-labs/Atlas/actions/workflows/test.yml/badge.svg)](https://github.com/boreale-labs/Atlas/actions/workflows/test.yml)
[![license: AGPLv3](https://img.shields.io/badge/license-AGPLv3-blue.svg)](LICENSE)

[Explorer](https://atlas.boreale.dev/?utm_source=github&utm_medium=readme) · [Data files](docs/data-files.md) · [Sources](docs/sources.md) · [Data status](https://atlas.boreale.dev/status/?utm_source=github&utm_medium=readme)

> [!NOTE]
> **Early preview.** Coverage still grows and a field can be added. A field that changes meaning bumps its file's `schema`. [Pulka](https://github.com/boreale-labs/Pulka) reads the Switch's files.

## Use the data

The five best-known Switch games, as title id and score:

```sh
curl -s https://cdn.jsdelivr.net/gh/boreale-labs/Atlas@data/platforms/switch/popular.json \
  | jq -r '.games | to_entries | sort_by(-.value[0])[:5][] | "\(.key)\t\(.value[0])"'
```

[The same in Python, JavaScript and SQL (DuckDB)](docs/data-files.md#where-the-files-are).

| File | Content |
|---|---|
| `platforms/<id>/popular.json` | renown score, trend, critics' score |
| `platforms/<id>/trending.json` | the games that rise most on Wikipedia this week, in which languages, and what came out then |
| `platforms/<id>/games.json` | series, studios, genres, tags, ratings |
| `platforms/<id>/similar.json` | the most similar games of each game |
| `platforms/<id>/upcoming.json` | releases of the next twelve months, by date |
| `platforms/switch/dates.json` | Switch and Switch 2 release dates by eShop region, lately and to come |
| `links.json` | ids of the same game on the Switch, Steam, PlayStation, Xbox, GOG and Epic, by Wikidata item |
| `index.json` | every file, with its date, size and hash |

Not every platform has every file, and the largest ones (Steam, GOG, `links.json`) are on another branch: [addresses and fields](docs/data-files.md). Each file has a JSON Schema. Every Monday's files are also kept as [a release](https://github.com/boreale-labs/Atlas/releases/latest), with attestations.

**Platforms**: Nintendo Switch, Steam, GOG, Xbox and Microsoft Store (with the Game Pass and EA Play), Ubisoft Connect and Battle.net (partial lists), 3DS, Switch 2, Xbox One, Xbox Series X|S, PS4, PS5, and older machines from the NES to the Dreamcast (`platforms.json`).

## How it is built

- `tools/collect.py` asks each source once; the other scripts of [`tools/`](tools/) build the platforms' files from what was collected, without any request. Python 3.12, standard library only.
- [Sources](docs/sources.md): mostly Wikidata and Wikipedia's page views, completed by the stores. IGDB's and Steam's keys are optional and add detail.
- GitHub Actions run it and publish to the `data` branch, served by jsDelivr. A file with less than 70 % of the previous run's games is not published.
- [`site/`](site/README.md) is the explorer, static pages that read the same files. The best known games each have [a page, their data as JSON, a card to embed and an address by store id](docs/data-files.md#one-game).

```sh
python3 tools/collect.py wikidata weekly out/ last/   # one source
python3 tools/build.py out/ last/ out/                # the Switch's files
python3 -m unittest discover -s tests
```

[Every command, in order](docs/running.md)

## Contributing

[CONTRIBUTING.md](CONTRIBUTING.md) · [Code of conduct](CODE_OF_CONDUCT.md) · [Security](SECURITY.md) · [Removal requests (DMCA)](https://atlas.boreale.dev/takedown/)

Atlas was called PlayInsights until 2026-10-30; the data's formats and paths didn't change with the name.

## How it's made

[![Human-led, AI-assisted](https://raw.githubusercontent.com/boreale-labs/boreale/main/branding/badge-ai.svg)](https://boreale.dev/how/?utm_source=github&utm_medium=readme)

Atlas is built by [JigSawFr](https://github.com/JigSawFr), a full-stack engineer who has shipped production software for years, with AI coding assistants as part of the toolbox.

- **I decide**: architecture, scope, what ships and what doesn't.
- **AI helps write**: first drafts of code and tests, docs, and the translations.
- **I review everything**: every change is read, tested and signed before it reaches `main`.

Nothing in Atlas calls an AI service. More on [boreale.dev](https://boreale.dev/how/?utm_source=github&utm_medium=readme).

## License and credits

**AGPL-3.0-only**, see [`LICENSE`](LICENSE), © 2026 JigSawFr, for Atlas's code (`tools/`, `site/`, `tests/`, the workflows). It covers the code, not the data: the files Atlas collects and publishes come from Steam, IGDB, SteamSpy, Wikidata and the other [sources](docs/sources.md) and stay under each source's own terms, which `index.json` and each file's `license` and `attribution` say. Maintained by [JigSawFr](https://github.com/JigSawFr), part of [Boréale](https://boreale.dev/?utm_source=github&utm_medium=readme).

<details>
<summary>Credits</summary>
<br>

- The site's shared pages (`library/boreale-site`) are a separate project with its own licence.
- The explorer's icons are [Lucide](https://lucide.dev)'s (ISC, `site/icons/LICENSE`).
- Data from [Wikidata](https://www.wikidata.org), Wikipedia (its texts under CC BY-SA 4.0), Steam, GOG, IGDB and the other [sources](docs/sources.md), under their own terms.

</details>

<sub>Atlas is not affiliated with or endorsed by any platform it lists. Nintendo Switch is a trademark of Nintendo.</sub>
