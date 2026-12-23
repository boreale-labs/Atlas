<div align="center">

<picture>
  <source media="(prefers-color-scheme: light)" srcset=".github/readme/banner-light.webp">
  <img src=".github/readme/banner-dark.webp" alt="Atlas: a map of games, from platform to platform" width="100%">
</picture>

### Atlas — A map of every game, on every platform

Look a game up: where and when it came out, how well known it is<br>on each platform, and which games are like it. Free, with no account.

[![status: early preview](https://img.shields.io/badge/status-early%20preview-orange.svg)](https://atlas.boreale.dev/status/?utm_source=github&utm_medium=readme)
[![license: AGPLv3](https://img.shields.io/badge/license-AGPLv3-blue.svg)](LICENSE)

[**Explore&nbsp;the&nbsp;map**](https://atlas.boreale.dev/?utm_source=github&utm_medium=readme) ·
[**Use&nbsp;the&nbsp;files**](#one-file-no-key) ·
[**Documentation**](docs/data-files.md) ·
[**How&nbsp;fresh&nbsp;it&nbsp;is**](https://atlas.boreale.dev/status/?utm_source=github&utm_medium=readme)

</div>

## Find your way, game by game

[The explorer](https://atlas.boreale.dev/?utm_source=github&utm_medium=readme) needs nothing but a browser. Search a game, see what each platform says of it, keep favourites, share a list, in fifteen languages.

- **What is well known**, and what is read about more this week.
- **What comes out** over the next year, by date.
- **What a game is**: its series, studios, genres and age ratings, and the games most like it.
- **One map, platform after platform**: the Nintendo Switch, Steam, GOG, Xbox, the 3DS, the PS4 and PS5, and older machines from the NES to the Dreamcast.

No prices and no sales: they are not what Atlas is about.

## One file, no key

The explorer is made of plain JSON files that anyone can read. Take the one you need:

| To | Read |
|---|---|
| suggest a similar game | `similar.json`: the games most like each one |
| keep a release calendar | `upcoming.json`: what comes out over the next year, by date |
| recognize a game everywhere | `links.json`: the same game's ids on the Switch, Steam, PlayStation, Xbox, GOG and Epic |
| know what players know | `popular.json`: each game's renown, its trend and its critics' score |

The five best-known Switch games, from the live file:

```sh
curl -s https://cdn.jsdelivr.net/gh/boreale-labs/Atlas@data/platforms/switch/popular.json \
  | jq -r '.games | to_entries | sort_by(-.value[0])[:5][] | "\(.key)\t\(.value[0])"'
```

[The same in Python, JavaScript and SQL](docs/data-files.md#where-the-files-are), with the address of every file. The trends are made again every day and the rest every week; each Monday's files are kept for good as [a release](https://github.com/boreale-labs/Atlas/releases/latest).

> [!NOTE]
> **Early preview.** The map is live and fed every day, but still being filled in, and a field can be added. A field that changes meaning bumps its file's `schema`, so what you read today keeps working. [Pulka](https://github.com/boreale-labs/Pulka) reads the Switch's files; anything else may too.

## Documentation

- [The data files](docs/data-files.md): where each file is, its fields, the archives and what changed.
- [The sources](docs/sources.md): mostly Wikidata and how often Wikipedia's pages are read, completed by what the stores publish.
- [Running it](docs/running.md): the commands, in order, and the checks. No account is needed; IGDB's and Steam's keys only add detail.
- [The website](site/README.md): how [atlas.boreale.dev](https://atlas.boreale.dev/?utm_source=github&utm_medium=readme) is built.

## Contributing

[![test](https://github.com/boreale-labs/Atlas/actions/workflows/test.yml/badge.svg)](https://github.com/boreale-labs/Atlas/actions/workflows/test.yml)

[CONTRIBUTING.md](CONTRIBUTING.md) · [Code of conduct](CODE_OF_CONDUCT.md) · [Security](SECURITY.md)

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
- Data from [Wikidata](https://www.wikidata.org), Wikipedia, Steam, GOG, IGDB and the other [sources](docs/sources.md), under their own terms.

</details>

<sub>Atlas is not affiliated with or endorsed by any platform it lists. Nintendo Switch is a trademark of Nintendo.</sub>
