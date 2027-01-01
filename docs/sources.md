# The sources

Where the data comes from, how Atlas asks for it, what happens when a source fails, and the keys that are optional. Back to the [README](../README.md); the files built from it are in [data-files.md](data-files.md).

## What each source gives

Each source is asked once a run, and what it answered is published as it
came, only the fields Atlas uses, under `sources/<source>/` on the
[`sources`](https://github.com/boreale-labs/Atlas/tree/sources) branch: the platforms' files are then made
from these, asking nothing more (`tools/collect.py`). They were on the `data`
branch until 2026-11-10 and left it because they weigh several hundred MB,
which kept jsDelivr from serving that branch: read them from GitHub, at
`https://raw.githubusercontent.com/boreale-labs/Atlas/sources/sources/<source>/<file>`
(the tools get both branches in one folder: `tools/data-branch.sh`). `index.json`,
on `data`, still lists them with the others, and their schemas are with the
others' in `schemas/`. A file larger than 15 MB is cut in parts
(`sources/titledb/US/1.json`…), each with the same fields, its `part` and
`parts`; read together they are the one file.

| Folder | What it keeps | When |
|---|---|---|
| `sources/wikidata/` | Each query's rows, `{variable: value}`: `switch`, `switch-<series, developers, publishers, genres, modes>`, `switch-steam`, `switch-igdb`, `others-igdb` (every console's games' IGDB slugs), `steam`, `gog`, `xbox`, `critics` (the aggregators' averages of the press), `links`, `retro`, `retro-<kind>`, `retro-dates`, `playstation`, `playstation-<kind>`, `playstation-dates`, `consoles`, `consoles-<kind>`, `consoles-dates` (the Switch 2, the Xbox One and the Xbox Series X\|S), `pcstores`, `pcstores-<kind>`, `pcstores-dates` (Ubisoft Connect and Battle.net), `labels` (the names, in 22 languages, of the games the queries before it leave without one: Wikidata has no English label for them), `3ds` (the 3DS games' Japanese labels, English aliases, dates, GameTDB codes); `facts-age`, `facts-people`, `facts-engine`, `facts-setting` (where and when a game is set), `facts-origin` (the work it is based on), `facts-sales` (copies sold), `facts-website`, `facts-pcgw`, `facts-youtube`, `facts-awards` (the awards for the game of the year or the best game, with their year), `remakes` (the games Wikidata says are remakes, `v` the original's item), `facts-wiki` (for the games with a platform: age ratings, director, composer and screenwriter, engine, official site, PCGamingWiki page, trailers and Wikipedia pages in the site's 11 wikis, `{qid, p, label}` or `{qid, p, v}`); `switch-pages`, `steam-pages` (daily) | Monday, every day |
| `sources/titledb/` | `versions.json` (every version of every game, `{title id: [[version, YYYYMMDD]]}`, the 100 newest of a game); `US.json`, `GB.json`, `JP.json`: titledb's lists by its key (the US one with names, the `words` of each game's eShop intro and description with their weights, not the texts, categories, publishers, languages, number of players and age rating; the others with ids and names; each with `upstream_updated`, the day of the list's last upstream commit, and `newest_release`, the latest base game out) | Monday |
| `sources/steam-store/` | `apps.json` (GetItems by app id: its names, reviews, release, franchise, developers, publishers, tags, and for the sheets the platforms it runs on, the Steam Deck's verdict, the player and feature categories, the names of its header, small capsule and first 6 screenshots, and its languages with the voiced ones), `tags.json`, `most-played.json`, `accounts.json` (by app id, the account the pages of Ubisoft's and Blizzard's games ask for, `""` for none; a quarter of them read again each week); the games of a request the store refused twice (429) stay as the last run had them | Monday |
| `sources/pages/` | `given.json`: the items of the games the website has given a page (`g/given.json`); Steam keeps them in `games.json` whatever their rank | Monday |
| `sources/steamspy/` | `apps.json`: owners and players by app id; the games not known first, then 250 of the known ones a week, a different slice each week (all in about two months), the others keeping the last run's figures in `games.json` | Monday |
| `sources/steam-achievements/` | `apps.json`: for the 400 best known Steam games, `[achievements, mean percent of the players who have one, rare ones (under 5 %)]` by app id; one request a game the first time, then a quarter of them each week (a game's rates move slowly), none for a game without achievements | Monday |
| `sources/gog/` | `catalog/US.json`: the catalog's products by product id, in its trending order, with their systems, features, age ratings and the names of their cover, poster and first 6 screenshots; `contents.json`: what each pack is made of (`type`, `title`, `includes`), with the DLCs and games the catalog does not list (all the first time, some 5,100 pages, then the new packs and a quarter of the others each week) | Monday |
| `sources/msstore/` | `products.json` (with each product's age ratings, capabilities, platforms and the names of its box art, poster, hero art and first 6 screenshots, and what a bundle is made of), `contents.json` (the products in the bundles that are not among those), `gamepass.json`, `eaplay.json` | Monday |
| `sources/nlib-ctr/` | `categories.json` (the 3DS's title ids by category), `titles.json` (each base game's name, region, publisher, product code, first day; kept from run to run) | Monday |
| `sources/igdb/` | `games.json`, `popularity.json`: IGDB's records of the Switch's games; `others.json`, of every console's (with its keys only); `releases.json`, the first day (or month, quarter, year) on each platform of the Switch's and the recent consoles' games; `visits.json`, how much more each game's page is visited there than in a usual week, in percent (`tools/visits.py`; the visits themselves are not published) | Monday, `visits` every day |
| `sources/websites/` | `answers.json`: the games' official websites (Wikidata's [P856](https://www.wikidata.org/wiki/Property:P856)) that failed the last time they were asked (`tools/websites.py`), with the days of their failures; `atlas.boreale.dev` links none that answered "nothing there" (404, 410, a name that does not resolve) twice, six days apart, or failed any other way four times over three weeks | Monday |
| `sources/wikipedia/` | `monthly.json` (the best known games' English pages' views a month: the last three whole months, so the pages are asked once a month, and the weeks between keep the last run's), `daily.json` (the Switch's and Steam's best known games' pages' views a day, in the site's 11 languages; a page read little is asked once in 3 or 7 days, each on a day of its own, and the last run's series moved forward between two readings: about 45 % of the requests of asking every page every day, for under 1.1 % of the views moved), `all.json` (every game's pages, on every platform, in the same 11 languages: their views on each of the last 35 days, from Wikimedia's daily dumps; `read` lists the days read, `[]` is a page nobody read, `null` a day before the page was known), `extracts.json` (the first lines of the best known games' English and French pages, `{qid: {lang: text}}`, CC BY-SA 4.0: 6,000 pages a Monday, 20 a request, the Switch's and the Switch 2's first, then the most-translated, the known ones kept; the sheet credits Wikipedia and links the page; the Switch's and the Switch 2's are also published with their page's address, `platforms/<id>/summaries.json`) | Monday, every day |

Each file says its source, its licence or terms, the day it was
collected (`generated`) and its `schema` (1), which moves up like a
platform file's: a new field keeps it, a field changing meaning moves it.
A tool reads a source file of another schema as no file (the guard lets
the new one through, the platform's file is made from the last run's or
left as it was), and skips the fields it does not know.

| Source | What it gives | Licence |
|---|---|---|
| [Wikidata](https://www.wikidata.org/) | The stores' ids for `links.json` ([P1733](https://www.wikidata.org/wiki/Property:P1733) Steam, [P12332](https://www.wikidata.org/wiki/Property:P12332), [P5944](https://www.wikidata.org/wiki/Property:P5944), [P5971](https://www.wikidata.org/wiki/Property:P5971), [P5999](https://www.wikidata.org/wiki/Property:P5999) PlayStation, [P5885](https://www.wikidata.org/wiki/Property:P5885) Microsoft, [P2725](https://www.wikidata.org/wiki/Property:P2725) GOG, [P6278](https://www.wikidata.org/wiki/Property:P6278) Epic); Switch title ids ([P11072](https://www.wikidata.org/wiki/Property:P11072)), sitelinks, English pages, review scores ([P444](https://www.wikidata.org/wiki/Property:P444)) and their number of reviews ([P7887](https://www.wikidata.org/wiki/Property:P7887)) by aggregator ([P447](https://www.wikidata.org/wiki/Property:P447)); the games of each machine ([P400](https://www.wikidata.org/wiki/Property:P400)), their traits and, for the old machines, the PS4 and the PS5, their publication dates ([P577](https://www.wikidata.org/wiki/Property:P577)) | CC0 |
| [Wikimedia pageviews](https://wikitech.wikimedia.org/wiki/Analytics/AQS/Pageviews) | Monthly views of each English Wikipedia page, daily views of the best known games' pages; every page's daily views from the [dumps](https://dumps.wikimedia.org/other/pageview_complete/readme.html) ("All Analytics datasets are available under the Creative Commons CC0 dedication") | CC0 |
| [blawar/titledb](https://github.com/blawar/titledb) | The US eShop's release dates and names, and each game's categories, publisher and the words of its description (for `similar.json`; the texts are read and not published) | as published there |
| [SteamSpy](https://steamspy.com/api.php) | Steam owners and players, for the games also on Steam (Wikidata's Steam id, [P1733](https://www.wikidata.org/wiki/Property:P1733)) | as published there |
| [Steam's store](https://store.steampowered.com/) (`IStoreBrowseService/GetItems`, `IStoreService/GetTagList`, `ISteamChartsService/GetMostPlayedGames`, `store.steampowered.com/api/appdetails`, no key) | Steam's games: names, reviews, releases, franchises, developers, publishers, tags, most played; which of Ubisoft's and Blizzard's ask for an Ubisoft or a Battle.net account | [Steam Web API terms](https://steamcommunity.com/dev/apiterms); data from Valve, not endorsed by it |
| [GOG's catalog](https://www.gog.com/) (`catalog.gog.com`, `api.gog.com`, no key) | GOG's games: names, releases, reviews, developers, publishers, genres, tags, trending order, what a pack is made of | as published there; data from GOG |
| [Microsoft Store's catalog](https://www.xbox.com/) (`displaycatalog.mp.microsoft.com`, `catalog.gamepass.com`, no key) | The Xbox and PC games: names, releases, players' ratings, developers, publishers, genres, the Xbox a product is made for or only runs on, what a bundle is made of, the Game Pass, EA Play | as published there; data from Microsoft |
| [Nlib API](https://api.nlib.cc/ctr/) (3DS, no key; asked as `Atlas/1.0 (+https://atlas.boreale.dev)`, two requests at a time) | The 3DS's titles: names, regions, publishers, product codes, first days on the eShop; their updates', add-ons' and demos' title ids | as published there (no terms stated) |
| [IGDB](https://www.igdb.com/) (only with its keys) | Themes, keywords, player perspectives, popularity and hype of the Switch's games, the consoles' missing traits, every game's players' rating and, on the site alone, how long a game takes to finish, for the games Wikidata links to it ([P5794](https://www.wikidata.org/wiki/Property:P5794)) | [IGDB's API terms](https://api-docs.igdb.com/#about); data from IGDB.com |

## Manners with the services

Every request goes through `common.fetch`, which keeps a service's requests apart and does what the service
asks when it refuses (`PACING` in `tools/common.py`; the workflows share one concurrency group, so a build and
a daily run never ask at the same time):

| Host | Between two requests | Why |
|---|---|---|
| `query.wikidata.org`, `qlever.dev` | 5 s, and as long as the last answer took | Wikidata's query service allows about a minute of compute for each minute, one query at a time: a 20-second query is followed by 20 seconds of quiet |
| `api.steampowered.com` | 0.4 s | the store API refuses a burst: what it refused is asked again up to four times, ever slower; the terms allow 100 000 calls a day, a run asks some 200 |
| `store.steampowered.com` | 1.5 s | no limit published for its pages' data, a burst is refused: some 180 games the first time, then a quarter of them a week |
| `steamspy.com` | 1.05 s | a request a second |
| `catalog.gog.com`, `displaycatalog.mp.microsoft.com`, `catalog.gamepass.com`, `api.nlib.cc` | 0.2 to 0.25 s | no limit published: a few a second, a few at a time |
| `api.gog.com` | 0.1 s | no limit published: one page a pack, some 500 a week once they are known |
| `wikimedia.org` (pageviews) | 0.1 s | far below its limit |
| `wikipedia.org` (introductions) | 1 s | 200 requests a minute for a client that says who it is ([Wikimedia's limits](https://www.mediawiki.org/wiki/Wikimedia_APIs/Rate_limits)); some 300 a run at most, 20 pages each |
| `dumps.wikimedia.org` | two files at a time, one file (some 480 MB) a day once the first 35 are read, 40 minutes a run at most | the dumps allow 3 connections an address; reading one file replaces some 100 000 requests to the API |

IGDB keeps its own pace (4 requests a second, its limit). A **429** waits what `Retry-After` says, a minute
at least, and is raised at once when it would be longer than half an hour; a **502, 503 or 504** waits what it
says, or 5, 10, 20 seconds with some jitter. All the waits for one host in a run stop at 45 minutes: past
that its refusals are raised, and the caller keeps the last run's file (see below), so a service that will not
answer cannot hold the run. The requests say who asks (`Atlas/1.0 (https://github.com/boreale-labs/Atlas)`).

## What the trends do not use

Other signals of what people play or look for were read for the trends and left out, for what their terms say of a
public data set that anyone may copy:

| Source | Why not |
|---|---|
| Google Trends | its API is an alpha one applies to, with no published terms or quota; its pages are not for programs (`robots.txt` refuses `/explore`) |
| Twitch | "Re-syndication and re-distribution of Program Materials or data as available from a Twitch API is prohibited" |
| YouTube | API data kept 30 days at most, and no "new or derived data or metrics" from it |
| Reddit | a licence to show content in one's own app, nothing kept beyond it |
| Steam's players at the moment | given "to end users for their personal use via your Application"; Steam only |
| GDELT (the press) | open, but it finds a game by its name: "Control" or "Inside" would trend with the news |

## When a source fails

A file that comes out with fewer than 70 % of the games (or, for a source's
file, of the records; Wikidata's rows of games count by game) the last run's had (a source down or answering half,
rather than the world changing) is not published: the last run's file stays on the `data` branch, the run says so
with a warning, and the workflow's summary lists each file's games against
the last run's.

A source that fails leaves its last run's file, and the platforms' files are
made from that; a daily file (the trends) is made only from what was
collected that day, else left as it was.

Whatever goes wrong in a run — the job failing, one of the daily steps
failing on its own, a source's job failing or running out of time (it says
which), a file kept by the guard, a published file that more than doubled
or fell under half its size against the last run's (`tools/index.py`:
still published, but worth a look; files under 50 kB, `changes.json` and
`report.json` not weighed), a branch jsDelivr serves (those named `data…`) at 80 % or more
of its 50 MB limit, or that took more than 2 MB in one run (`branches` of
`report.json`; past the limit, every file of the branch answers 403) — opens an issue labelled
`data-alert` (`tools/alert.sh`), or adds a comment to the one still open,
so it does not go unseen.

A source that still answers but no longer changes is told apart too: `sources/titledb/US.json` carries
`upstream_updated` (the day of blawar/titledb's last commit on that list, from GitHub) and `newest_release`
(the latest base game out, YYYYMMDD). When the list was last touched more than 45 days ago, the weekly run says so
in a `data-alert` issue (once a run, not once a region); the files keep being made from it, so the Switch's
newest games are missing their names and dates until another source feeds them. blawar/titledb has had no
commit since 2026-10-16.

A run that never starts fails nothing, so nothing alerts: the `watchdog` workflow (10:00 UTC, `tools/watchdog.py`) reads `report.json` on the data branch, which every daily and build run writes, and opens the same issue (or comments on it) when its day is not today's, unless a run is still going.

GitHub turns off a public repository's schedules after 60 days without activity: the daily run enables the three workflows (daily, build, watchdog) again each day, which starts those 60 days over.

## Titles a Switch 2 holds back

`tools/switch2-launch.json` is not collected: it is written by hand from the Switch 2's `blacklist.json` (system data
`0400000000000828`), as [the NS2 firmware wiki](https://github.com/SafeNut/NS2-Firmware-File-Documentation/wiki/blacklisted-titles)
lists it, with [switchbrew](https://switchbrew.org/wiki/Shared_Database_services#FunctionBlackList) for its format. A Switch
game's entry is added only when a second source agrees (Nintendo's pages for a title refused; switchbrew or the eShop's
versions for an update). To refresh it: read the list again, change `firmware` and `checked`, and run the tests. No
firmware or key is downloaded.

## Keys

Every source works without a key, but IGDB, which needs one:

| Platform | Source | Key | Where | Secret |
|---|---|---|---|---|
| Switch, Switch 2, 3DS, PS4, PS5, Xbox, retro | IGDB | optional (more traits, popularity and hype on the Switch, players' rating) | [Twitch's developer console](https://dev.twitch.tv/console/apps) | `IGDB_CLIENT_ID`, `IGDB_CLIENT_SECRET` |
| GOG | GOG's catalog | none | — | — |
| Xbox / Microsoft Store | the store's catalog, the Game Pass's lists | none | — | — |
| Retro | Wikidata | none | — | — |
| Steam | Steam's store | none (a key, `STEAM_API_KEY`, would only add Steam's full list of apps; not read yet) | [steamcommunity.com/dev/apikey](https://steamcommunity.com/dev/apikey) | `STEAM_API_KEY` |

Each key is read only when its secret is set; without it, the files are made
from the other sources.

### IGDB

IGDB is asked only when `IGDB_CLIENT_ID` and `IGDB_CLIENT_SECRET` are set: a
[Twitch application](https://dev.twitch.tv/console/apps)'s client id and
secret, kept in the repository's Actions secrets (the workflow passes them to
the build). Without them, or when IGDB fails, the files are made from the
other sources alone. IGDB answers 4 requests a second, which the build keeps
to.

Every day, the visits of some 62,000 games' pages (PopScore, some 125 requests) make the trends' second source
(`tools/visits.py`). The days read stay in the workflow's cache; only each game's rise, worked out from them, is
published. When the cache is lost, the window starts again from the Mondays in the releases. To stop it, set the
repository's Actions variable `IGDB_TRENDS` to `off`: the next daily trends are Wikipedia's alone.

Wikidata may link several IGDB games to one item (a fan demake under the same
name, `…--1`): the one with the most players' ratings, then followers, then a
slug without a number gives the cover, the artwork, the rating and the traits;
the others only fill what it lacks.

Beyond the Switch, every console's games Wikidata links to IGDB (P5794 of
the games of the 3DS, the PS4, the PS5, the old machines, P400, and of the
Microsoft Store's, P5885; some 29,000 on 2026-10-30) are asked by their slug,
500 a request (some 60 requests the first week, a quarter of that after:
each game is asked again every four weeks, the others kept from the last
run), and take in their `games.json` what Wikidata does not give them:
`series` (IGDB's collections and franchises), `developers`, `publishers`,
`genres`, `modes`, each trait `["igdb:<kind>:<id>", name]` (`igdb:genre:12`,
`igdb:company:300`…) where Wikidata's is `[QID, label]`, and `igdb_rating`.
Steam's and GOG's games keep their stores' traits.

How long the games take to finish (`game_time_to_beats`, some 20 requests) is asked by the site's build and not by
this one (`tools/playtime.py`, once a day): it is shown on the site, credited to IGDB.com, and is **in none of the
files Atlas publishes**, because IGDB's terms let a site show its data and not hand it on. A reader that wants the
times asks IGDB with keys of its own, by the slugs or the ids Atlas gives.

The PS4's and PS5's games are also asked their release dates (`release_dates`),
all of them every week, some 15 requests: `sources/igdb/releases.json` keeps
each game's first day on each platform, by IGDB's slugs, when it is said to the
day (not an alpha's or a beta's, nor a cancelled one). It gives their `release`
to the games Wikidata dates for no machine in particular; without IGDB's keys,
those have their `first_release` alone.

