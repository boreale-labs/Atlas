# The data files

What Atlas publishes, where to read it and how it is shaped. The [README](../README.md) is the short tour; the sources are in [sources.md](sources.md) and the commands to rebuild everything in [running.md](running.md).

## Where the files are

They live on the [`data`](https://github.com/boreale-labs/Atlas/tree/data) branch, made again every Monday by
[`build.yml`](../.github/workflows/build.yml) (and on demand), and are served by
jsDelivr: read them at `https://cdn.jsdelivr.net/gh/boreale-labs/Atlas@data/<file>`
rather than from GitHub (a CDN, cached, with no limit on the requests of one
address). jsDelivr serves no branch over 50 MB (over it, it answers 403 for
any file not in its cache yet), so the branch holds the current platforms' files, the
registry, the index and the schemas, and nothing else. The heaviest files are
on branches beside it ([`tools/branches.conf`](../tools/branches.conf)): the PC
stores' (`platforms/steam/`, `platforms/gog/`) and `links.json` on
[`data-stores`](https://github.com/boreale-labs/Atlas/tree/data-stores), read at
`https://cdn.jsdelivr.net/gh/boreale-labs/Atlas@data-stores/<file>` since
2026-11-13 (their addresses on `@data` stopped then); the old machines' (every platform
of kind `retro` in `platforms.json`: `nes`, `snes`, `gba`, `ps2`, `ps3`,
`psv`, `wiiu`, `xbox360`…) on
[`data-retro`](https://github.com/boreale-labs/Atlas/tree/data-retro), read at
`https://cdn.jsdelivr.net/gh/boreale-labs/Atlas@data-retro/<file>` since
2026-12-24 (**their addresses on `@data` stopped then**: a reader changes
`@data` to `@data-retro`, the paths and the files are the same); and what the sources
answered on a branch of its own (see [The sources](sources.md)). `index.json`
lists every file, whatever its branch. Each platform has a folder of its own in `platforms/`, by its id
(`platforms.json` lists them); the Switch's is `platforms/switch/`:

| File | Address |
|---|---|
| `platforms/switch/popular.json` | `https://cdn.jsdelivr.net/gh/boreale-labs/Atlas@data/platforms/switch/popular.json` |
| `platforms/switch/upcoming.json` | `https://cdn.jsdelivr.net/gh/boreale-labs/Atlas@data/platforms/switch/upcoming.json` |
| `platforms/switch/dates.json` | `https://cdn.jsdelivr.net/gh/boreale-labs/Atlas@data/platforms/switch/dates.json` |
| `platforms/switch/games.json` | `https://cdn.jsdelivr.net/gh/boreale-labs/Atlas@data/platforms/switch/games.json` |
| `platforms/switch/covers.json` | `https://cdn.jsdelivr.net/gh/boreale-labs/Atlas@data/platforms/switch/covers.json` |
| `platforms/switch/similar.json` | `https://cdn.jsdelivr.net/gh/boreale-labs/Atlas@data/platforms/switch/similar.json` |
| `platforms/switch/names.json` | `https://cdn.jsdelivr.net/gh/boreale-labs/Atlas@data/platforms/switch/names.json` |
| `platforms/switch/versions.json` | `https://cdn.jsdelivr.net/gh/boreale-labs/Atlas@data/platforms/switch/versions.json` |
| `platforms/switch/summaries.json` (and `platforms/switch2/`) | `https://cdn.jsdelivr.net/gh/boreale-labs/Atlas@data/platforms/switch/summaries.json` |
| `platforms/switch/editions.json` | `https://cdn.jsdelivr.net/gh/boreale-labs/Atlas@data/platforms/switch/editions.json` |
| `platforms/switch/reach.json` (and `platforms/steam/reach.json`, on `@data-stores`) | `https://cdn.jsdelivr.net/gh/boreale-labs/Atlas@data/platforms/switch/reach.json` |
| `platforms/switch/also.json` | `https://cdn.jsdelivr.net/gh/boreale-labs/Atlas@data/platforms/switch/also.json` |
| `platforms/steam/popular.json` | `https://cdn.jsdelivr.net/gh/boreale-labs/Atlas@data-stores/platforms/steam/popular.json` |
| `platforms/steam/games.json` | `https://cdn.jsdelivr.net/gh/boreale-labs/Atlas@data-stores/platforms/steam/games.json` |
| `platforms/steam/names.json` | `https://cdn.jsdelivr.net/gh/boreale-labs/Atlas@data-stores/platforms/steam/names.json` |
| `platforms/steam/upcoming.json` | `https://cdn.jsdelivr.net/gh/boreale-labs/Atlas@data-stores/platforms/steam/upcoming.json` |
| `platforms/steam/similar.json` | `https://cdn.jsdelivr.net/gh/boreale-labs/Atlas@data-stores/platforms/steam/similar.json` |
| `platforms/gog/popular.json`, `platforms/gog/games.json`, `platforms/gog/upcoming.json`, `platforms/gog/similar.json`, `platforms/gog/relations.json` | `https://cdn.jsdelivr.net/gh/boreale-labs/Atlas@data-stores/platforms/gog/popular.json`… |
| `platforms/xbox/popular.json`, `platforms/xbox/games.json`, `platforms/xbox/gamepass.json`, `platforms/xbox/eaplay.json`, `platforms/xbox/upcoming.json`, `platforms/xbox/similar.json`, `platforms/xbox/relations.json` | `https://cdn.jsdelivr.net/gh/boreale-labs/Atlas@data/platforms/xbox/popular.json`… |
| `platforms/3ds/games.json`, `popular.json`, `similar.json` | `https://cdn.jsdelivr.net/gh/boreale-labs/Atlas@data/platforms/3ds/games.json`… |
| `platforms/ps4/games.json`, `popular.json`, `similar.json`, `upcoming.json` (and `platforms/ps5/`) | `https://cdn.jsdelivr.net/gh/boreale-labs/Atlas@data/platforms/ps4/games.json`… |
| `platforms/switch2/games.json`, `popular.json`, `similar.json`, `upcoming.json` (and `platforms/xboxone/`, `platforms/xboxseries/`) | `https://cdn.jsdelivr.net/gh/boreale-labs/Atlas@data/platforms/switch2/games.json`… |
| `platforms/ubisoft/games.json`, `popular.json`, `similar.json`, `upcoming.json` (and `platforms/battlenet/`) | `https://cdn.jsdelivr.net/gh/boreale-labs/Atlas@data/platforms/ubisoft/games.json`… |
| `platforms/<machine>/popular.json`, `games.json`, `similar.json` (the old machines: `nes`, `snes`, `gba`, `ps2`…) | `https://cdn.jsdelivr.net/gh/boreale-labs/Atlas@data-retro/platforms/nes/popular.json`… |
| `platforms.json` | `https://cdn.jsdelivr.net/gh/boreale-labs/Atlas@data/platforms.json` |
| `links.json` | `https://cdn.jsdelivr.net/gh/boreale-labs/Atlas@data-stores/links.json` |
| `index.json` | `https://cdn.jsdelivr.net/gh/boreale-labs/Atlas@data/index.json` |

The five best-known Switch games, in four ways (the same examples as the
site's "Use it" section, `tools/use_examples.py`; `tests/test_use_examples.py` runs
each one against a fixture). `popular.json` is `{"games": {title id: [score, rise, …]}}`:

```sh
curl -s https://cdn.jsdelivr.net/gh/boreale-labs/Atlas@data/platforms/switch/popular.json \
  | jq -r '.games | to_entries | sort_by(-.value[0])[:5][] | "\(.key)\t\(.value[0])"'
```

```python
import json, urllib.request

data = json.load(urllib.request.urlopen("https://cdn.jsdelivr.net/gh/boreale-labs/Atlas@data/platforms/switch/popular.json"))
for game, row in sorted(data["games"].items(), key=lambda g: -g[1][0])[:5]:
    print(game, row[0])
```

```js
const data = await (await fetch("https://cdn.jsdelivr.net/gh/boreale-labs/Atlas@data/platforms/switch/popular.json")).json();
Object.entries(data.games)
  .sort((a, b) => b[1][0] - a[1][0])
  .slice(0, 5)
  .forEach(([game, row]) => console.log(game, row[0]));
```

```sql
SELECT j.key AS game, CAST(j.value->>0 AS INTEGER) AS score
FROM read_json('https://cdn.jsdelivr.net/gh/boreale-labs/Atlas@data/platforms/switch/popular.json') AS t, json_each(t.games) AS j
ORDER BY score DESC LIMIT 5;
```

The files have moved twice: until 2026-10-30 the Switch's were at the
branch's root (`popular.json`, `upcoming.json`…), then each platform's
folder was (`switch/`, `steam/`, `gog/`, `xbox/`, and `retro/` for every old
machine together). The first run after each move put them in their new
place, keeping them as the last run's for the guard
and the trends; `retro/` made way for a folder a machine.

`platforms.json` is the platforms' registry, `{"platforms": {id: {name,
qid, igdb, aurore, kind, family, partial}}}`: its Wikidata item, its IGDB platform (slug),
[Aurore](https://github.com/boreale-labs/Aurore)'s id when Aurore runs there
(`switch`, `3ds`, `psv`, `ps4`…: the same ids), and its kind: `store`, `console`
(a folder of its own but no store's data: the 3DS, whose eShop closed; the
PS4 and the PS5, whose store Atlas does not read; the Switch 2, the Xbox One
and the Xbox Series X|S, by game rather than by store id)
or `retro` (Wikidata alone), and its family (`pc`, `nintendo`, `playstation`, `xbox`,
`sega`, `atari`, `computers`, `other`), by which the site groups it. `partial` is
`true` for a store whose list Atlas knows not to be whole (Ubisoft Connect, Battle.net). It has a
`schema` like every file: a reader skips an entry's fields, and a kind, it
does not know.

`index.json` lists every file with the day it was made, its size and a hash of its content: a reader can ask for it every day and fetch only the files whose hash changed.
Each entry also says the file's `source`, its `license` (the terms of the
sources it was made from: CC0-1.0 for Wikidata's and Wikimedia's, the
store's own terms for a store's) and its `attribution` (whom to credit).

`schemas/` has a [JSON Schema](https://json-schema.org/) (2020-12) for every
file, at the same path (`schemas/platforms/switch/popular.schema.json` for
`platforms/switch/popular.json`). Every file is checked against its own
before it is published: one that does not match is not published (the last
run's stays) and the run says so; the tests also check the data branch's
files against this branch's schemas.

`report.json` says how the data is: for each source its files, records,
size and the last day it answered; for each platform its games, how many
have a name, a score, a link to another platform (`linked`) and reviews or
a rating (`reviewed`), as shares of 1; for each branch (`data`, `data-stores`, `data-retro`, `sources`) its size
in bytes, the 50 MB limit jsDelivr serves (`limit`) and the share of it used
(`branches`, added with no new schema: a reader that does not know it skips
it); and how long each step of the run took. A file of another schema
counts as none there. Its own `schema` is 2 since 2026-10-30, when its
`priced` and `countries` went (no schema 1 kept: its one reader is the
website's status page, which reads 2 and takes any other as no report).

The `data` branch is one commit with no history, replaced at each run (`tools/publish.sh`), and so are the branches beside it (`data-stores`, `data-retro`, `sources`): each run only needs the last files, and keeping every day's files would grow the repository by hundreds of MB a year.

Each has a `schema` (1 for now: a new field may come, an old one keeps its
meaning), the day it was `generated` and its `source`; a platform's files
also have their `platform` (its id in `platforms.json`: `switch`, `steam`, `gog`, `xbox`, `nes`…). In `platforms/switch/`, a game is a base game's
title id (16 hex digits, upper case, ending in `000`).

`platforms/switch/switch2.json` lists the Switch games a **Switch 2 does not
start as they are**, `{title id: {rule, above}}`. `rule` is `update` (refused up
to the game's version `above`, the number of `versions.json`; a later one
starts), `system` (refused up to the console's system `above`, `"20.3.0"`) or
`refused` (whatever its version); a reader skips a rule it does not know.
`firmware` is the console's system the list was read in, `generated` the day, and
`sources` where. It is the console's own list (system data
`0400000000000828`, `blacklist.json`), written into `tools/switch2-launch.json`
by hand, an entry only when a second source agrees; Nintendo changes it with
system updates and between them. **A game that is not there is not known to
start.** `g/<item>.json` says the same in a platform's `on_switch2`, with the
`firmware` and the day it was `checked`.

`platforms/switch/` also carries the **Switch 2**'s title ids (`0400…`), for a
reader that knows a game by the id of its package (a console's app, Lantern
Bridge). A game of the Switch 2 alone is in `games.json` and `names.json` under
its `0400…000` id, with what `platforms/switch2/` says of it when its sheet is
found (by Wikidata's title id, else by a name only one sheet has). A "Nintendo
Switch 2 Edition" is under its package id (`0400…001`), with its own entry in
`games.json`: its name and day, what the game's Switch 2 sheet says (cover,
critics' score, Wikidata item) when one is found by name, and the rest from the
Switch game. `editions.json` points it to the Switch game's id (`0100…000`),
the same digits in the middle (seen on a few games, documented by nobody). Its
`versions.json` entry has its languages and players but no version: no open
source gives the updates of an Edition (titledb has none for any `0400…` id),
and the Switch game's are not its own. A reader
that wants the Switch's games alone leaves out the ids that start with `04`, as
the site does.

The schema moves up only when a field changes meaning (its unit, its type,
or it goes). A reader skips the fields it does not know, and takes a file
of another schema as no file. Schema 2 of a file will be published at a
path of its own, `platforms/switch/v2/popular.json` next to
`platforms/switch/popular.json`,
both made at each run until the readers of schema 1 (Pulka's
installed versions) are gone; only then does the old path stop. The tools
read the last run's files back the same way: one of another schema counts
as none (the guard lets the new file through, the daily trends wait for
the weekly build).

`links.json`, made every Monday:

```json
{"schema": 1, "generated": "2026-11-02", "source": "Wikidata (P11072, P1733, …)",
 "games": {"Q900001": {"switch": ["0100A1B2C3D4E000"], "steam": ["900010"], "ps": ["10900001"],
                       "ps_product": ["EP0001-PPSA00001_00-AMBERLANTERN0000"], "xbox": ["9ZZZZZZZZZZ1"],
                       "gog": ["amber_lantern"], "epic": ["amber-lantern"]}}}
```

Every Wikidata item with an id on one of the stores, by its Wikidata id (some
131,000; a few are software rather than games), with its ids on each: a
Switch base game's title id (`switch`), a Steam app id (`steam`), a
PlayStation Store concept (`ps`) and its products in North America, Europe
and Japan (`ps_product`), a Microsoft Store product id, Xbox and PC (`xbox`),
a GOG page's slug (`gog`), an Epic Games Store page's slug (`epic`). A
platform the game has no id on is left out; a game may have several of one
(editions, regions). It takes one Wikidata query; when Wikidata's service
turns the run away, [QLever](https://qlever.dev)'s copy of Wikidata is asked.
With IGDB's keys, its pages of a game on Steam, GOG, Epic and the Microsoft Store
(`sources/igdb/external.json`) add the ids Wikidata lacks, and a game only IGDB
knows is listed under `igdb:<IGDB id>` instead of a Wikidata item. An id two
games claim, or a group that would join two Wikidata items, is left out.

What no id ties is tied by the stores' titles (`tools/matching.py`): Steam's
games, the Switch's base games (titledb), the Microsoft Store's, GOG's and the
3DS's families that carry the same title, with years close together and a
publisher or developer in common. Each such link is *inferred*: `links.json`
has, beside `games`, an `inferred` object, `{group: {platform: {"confidence":
0.95, "by": "title+year+maker"}}}`, naming the ids a title tied (the ids stay
in `games`, where a reader sees them as any other). Only a link of 0.8 or more
is written; `schema` stays 1 (a field is added, a reader that does not know it
skips it). A group made of inferred ids alone is keyed `match:<hash>`. Left
alone on purpose: a title two games of one platform share, a short title
without a publisher in common, years more than 8 apart, two groups already
made (Wikidata's and IGDB's to settle). `platforms/switch/also.json` is cut
from the ids Wikidata and IGDB tie only.

| `by` | Confidence |
|---|---|
| `title+year+maker` | 0.95 |
| `title+maker+years`, `title+maker` | 0.9, 0.8 |
| `title+year` | 0.8 |
| the same, tied through an edition's name ("Definitive Edition", "Remastered") | 0.1 less |

`links-review.json` (weekly, schema 1) lists the ties between 0.5 and 0.8, for
a person to read, best first: `{"steam:900010|switch:0100A1B2C3D4E000": [0.65,
"title+years", "Amber Lantern", "Amber Lantern"]}`. None of them is in `links.json`.

`platforms/switch/popular.json`:

```json
{"schema": 1, "generated": "2026-10-28", "month": "2026-09", "views": true, "source": "...",
 "games": {"0100B0C013912000": [93, 12, 89], "010025400AECE000": [80, 0, 0]}}
```

Each game is `[score, trend, critics]`:

- **score**, 1 to 100: how well known it is. It weighs how many Wikipedias have a page on the game (Wikidata's sitelinks), how many critics reviewed it (Wikidata's review scores and their number of reviews, OpenCritic's mostly) and, when `views` is true, how often its English Wikipedia page was read last month. Each is on a log scale against the most of all. A game also sold on Steam can be lifted by its Steam reviews (a quarter of the score at most), never lowered; with IGDB, a game can be lifted the same way by its popularity there (its rank among the games for its visits on IGDB and the players who want to play it, play it or have played it).
- **trend**, -100 to 999: how much more (or less) the game was read on Wikipedia in the last seven days than in a week of the four before, in percent, its pages in the site's 11 languages (`en`, `fr`, `de`, `es`, `it`, `ja`, `nl`, `pt`, `ko`, `ru`, `zh`) added up. Its visits on IGDB, when enough of them are counted (100 in the week, and before), are a second voice: the two rises are averaged as logarithms, one voice each, and a source that does not know the game changes nothing. It is measured every day, on every platform, for every game with a Wikipedia page ([`daily.yml`](../.github/workflows/daily.yml), `tools/pageviews.py`, from Wikimedia's daily dumps), and `trends` gives the day. A game has one trend on all its platforms: a page is about the game. It is 0 when the game was read fewer than 300 times in the week, when too few days are known to compare it with, or when one day alone made more than 60 % of the rise: a burst, or a robot, is not a trend. The games are found by their Wikidata item, never by their name, so one named after a common word does not take the word's readers. While the dumps are not enough to measure (their first days, a week without them), the Switch and Steam have the trends of their 400 best known games' pages asked one by one (`tools/trends.py`), and the other platforms the weekly build's: last month's English views against the two months before.
- **critics**, 0 to 100: the critics' average, `games.json`'s `critics` below without its source (0 when none is known).

For the score, Wikimedia's pageviews are asked for the 400 best known games, one at a time (a page turned away for too many requests asked again once, after the time Wikimedia says, 30 s to 2 minutes). When too many are turned away (fewer than half read), `views` is false: every game is scored by its sitelinks and reviews alone.

`platforms/switch/upcoming.json`:

```json
{"schema": 1, "generated": "2026-10-28", "source": "blawar/titledb (US.en.json)",
 "games": {"0100000000010000": [20261204, "A game"]}}
```

The games whose release date, as the US eShop gives it, is in the next year: `[YYYYMMDD, name]`, or `[YYYYMMDD, name, hypes]` when IGDB says how many people follow the game.

`platforms/switch/dates.json`:

```json
{"schema": 1, "platform": "switch", "generated": "2026-12-31", "source": "...",
 "games": {
   "0100000000010000": {"name": "A game", "qid": "Q900002",
     "eshop": {"US": [20270105, "70010000000001"], "GB": [20270105, "70010000000002"], "JP": [20270107, "70010000000003"]}},
   "0100000000020000": {"name": "Another", "eshop": {"US": [0, "70010000000004"]}, "expected": [20270101, "quarter"]},
   "Q900003": {"name": "A third", "qid": "Q900003", "expected": [20270318, "day"]}}}
```

When each game of the Switch and the Switch 2 comes out: those out in the last 60 days or still to come, for a reader that says a wished game is out. It is made every Monday.

- **The key** is the title id (`0100…000`; `0400…000` for a game of the Switch 2 alone, `0400…001` for a Switch 2 Edition), or the Wikidata item (`Q…`) of a Switch 2 game that has no title id yet. A reader skips a key it does not know.
- **`eshop`**, by region (`US`, `GB` for Europe, `JP`; a region without the game is absent): `[YYYYMMDD, NSUID]`, the day titledb's list of that eShop gives and the game's id there. The day is `0` when the store's is a placeholder (a 31 December while IGDB knows only a month, a quarter or a year).
- **`expected`**, only without a day in the eShop: `[YYYYMMDD, precision]`, the first day of the period and `day`, `month`, `quarter` or `year`, from IGDB's release dates (or, for a day, the Switch 2 game's sheet). Only a `day` is a date to announce.

No text of the eShop and no price is in it. A weekly file is late by up to a week on a date that moves.

`platforms/switch/games.json`:

```json
{"schema": 1, "generated": "2026-10-29", "source": "...",
 "games": {"0100000000010000": {"name": "Lantern Tale", "qid": "Q900002", "release": 20231114, "series": [["Q123", "A series"]], "developers": [["Q456", "A studio"]],
   "publishers": [...], "genres": [...], "modes": [...],
   "steam": {"app": 504230, "positive": 117545, "negative": 3057, "owners": 2000000, "ccu": 1174}}}}
```

A game has its `name` (titledb's US list's, else the British or the Japanese one's) and its `release` (YYYYMMDD: the eShop's date, the same lists in the same order); `platforms/switch/names.json` gives every base game titledb knows its name, `{title id: name}`; `platforms/switch/versions.json` gives each base game its versions, languages and players (below). `qid` is the game's Wikidata item (`"Q900002"`, the one with the most Wikipedias when several claim its title id), for a reader that wants to join Atlas's other files or Wikidata itself; a game Wikidata does not know has none. Each trait is `[Wikidata id, English label]` (the label is empty when Wikidata has none), 12 at most of a kind. With IGDB, a game may also have `themes`, `keywords` and `perspectives`, each trait `[IGDB id, name]`, and `igdb_rating`: `[players' rating 0..100, how many rated]` (IGDB's users, not the critics), and `igdb_cover` and `igdb_art`: the names of its cover and of its first artwork (a wide picture) on IGDB's image service (names only; no picture is copied). `steam` is there for a game also sold on Steam: its reviews (`positive`, `negative`), from Steam's store at every run (its count and share of positive reviews), and the lower bound of its `owners` and its players at once (`ccu`) when SteamSpy last saw it (0 when it never did). SteamSpy allows a request a second, so each run asks it for as many games as 10 minutes allow, the ones not known yet first, and keeps the last run's figures for the others.

`platforms/switch/summaries.json` (and `platforms/switch2/summaries.json`):

```json
{"schema": 1, "platform": "switch", "generated": "2027-01-04", "source": "Wikipedia (en and fr: the introductions of the games' own pages)",
 "license": "CC-BY-SA-4.0 (Wikipedia)",
 "games": {"0100000000010000": {"en": {"text": "Super Mario Odyssey is a 2017 platform game…",
                                       "url": "https://en.wikipedia.org/wiki/Super_Mario_Odyssey"}}}}
```

The first sentences (420 characters at most) of each game's Wikipedia page, in English and French, by title id (the Switch 2's file by game id, as its `games.json`). The text is Wikipedia's, under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/): whoever shows it credits Wikipedia, links the page (`url`) and names the licence. A game has a language only when its page in it has been read, so one, the other or both; a game without a page has no entry. The text was shortened to whole sentences and is otherwise untouched.

`platforms/switch/covers.json`:

```json
{"schema": 1, "platform": "switch", "generated": "2026-12-28", "source": "IGDB (cover.image_id), by Wikidata (P11072, P5794)",
 "games": {"0100000000010000": "co1abc", "0100000000020000": "co2def"}}
```

Each game's cover, by its base game's title id: `games.json`'s `igdb_cover` and nothing else, some 75 KB where that file is 1.5 MB, for a reader that only draws covers (a console). The value is the cover's name on IGDB's image service; the picture is at `https://images.igdb.com/igdb/image/upload/t_cover_big/<name>.jpg` (a JPEG 264 pixels wide, 352 high for most; IGDB's [other sizes](https://api-docs.igdb.com/#images) replace `t_cover_big`). Atlas publishes the names only and copies no picture: the covers are their owners', served by IGDB under its [API terms](https://api-docs.igdb.com/#about), and a reader that shows them credits IGDB ("Data from IGDB.com"). A game Wikidata does not link to IGDB, or without a cover there, has no entry, nor has a homebrew. Without IGDB's keys the file is not made again: the last run's stays.

`platforms/switch/similar.json`:

```json
{"schema": 1, "generated": "2026-10-29", "source": "games.json's traits",
 "games": {"0100000000010000": [["0100000000020000", 86], ["0100000000030000", 41]]}}
```

Each game's 12 most similar, `[title id, 1..100]`, the most first. Two games are alike by the traits they share, each weighed by its kind (a series 4, a developer 2, a genre, an IGDB theme or keyword 1, a publisher, a mode or a perspective 0.5) and by how rare it is: a cosine over weighted sets. Two games sharing only a publisher, a mode or a perspective are not alike.

Wikidata describes a few thousand Switch games; the eShop has many more. For
those, games are also found alike by what the eShop says of them (titledb's
names, intros, descriptions, categories and publishers): each game's
weightiest words by tf-idf, compared as a cosine (`tools/text.py`). The
texts are read and not published: `sources/titledb/US.json` keeps, for each game,
the `words` they are made of with their weights, out of order. A
likeness by words counts four fifths of one by traits, 10 at most a game and
25 at least; a game's list keeps the best 12 of both. That brings
`similar.json` from some 2,400 games to some 14,000.

`platforms/switch/editions.json`:

```json
{"schema": 1, "generated": "2026-10-30", "source": "blawar/titledb (US.en.json)",
 "games": {"0100000000020000": "0100000000010000"}}
```

A game's other editions (a Deluxe, a Complete Edition, a Game of the Year, the game with a DLC pack), each with the game it is one of: the edition out first, under the same publisher and a name that differs only by its edition words (`tools/editions.py`). Words that make another game (Remastered, Special, Enhanced, a second title after "+") keep the games apart. `similar.json` leaves a game's own editions out of its list.

`platforms/switch/versions.json`:

```json
{"schema": 1, "generated": "2026-12-21", "source": "blawar/titledb (versions.json, US.en.json)",
 "games": {"0100000000010000": {"versions": [[65536, 20171026], [131072, 20171130]],
                                "langs": ["en", "fr", "zh-Hans"], "players": 4}}}
```

What the eShop knows of each base game that `games.json` does not carry (it lists only the games with traits, this file every game titledb says something of). `versions`: every version served, `[version, YYYYMMDD]`, the oldest first, so the last is the newest (the 100 newest at most); a version is the number the console reads (65536 is v1.0.0, 131072 v2.0.0 in the usual way). It tells a client that an update exists even for a game it has no update of. `langs`: the game's languages as BCP 47 codes (the two `zh` of titledb are `zh-Hans` and `zh-Hant`; a single `zh` stays `zh`). `players`: the most players on one console, one included. A key is left out when titledb says nothing of it, and a game with none of the three has no entry. Demos and updates are not in the file. The newest version also shows on a game's sheet on the site, "Latest version". The versions come from `sources/titledb/versions.json`, kept like the lists.

`platforms/switch/reach.json` (and Steam's), made every day with the trends:

```json
{"schema": 1, "generated": "2026-11-10", "source": "Wikimedia pageviews, Wikidata (the games' pages)",
 "languages": ["en", "fr", "de", "es", "it", "ja", "nl", "pt", "ko", "ru", "zh"],
 "games": {"0100000000010000": [25, 5, 0, 0, 0, 65, 0, 0, 0, 0, 5]}}
```

Where a game is read: for each game among the best known (the ones the trends measure) read 300 times or more in the days collected, its share of the views of its Wikipedia pages in each of `languages`, in percent and in that order (a game much read in Japanese, one much read in French). `languages` are the 11 languages of the site's 15 locales (Pulka's too): a locale's language is the part of its tag before the dash (`pt-BR` is `pt`, `zh-Hant` is `zh`). Read `languages`, not a fixed list: the first 8 keep their place, but more may come. The shares are rounded, so they may not add up to exactly 100. A game read less has none.

`platforms/<platform>/trending.json`, made with the trends, on every platform: why the games that rise most do.

```json
{"schema": 1, "platform": "switch", "generated": "2026-12-24",
 "source": "Wikimedia pageviews (daily dumps), IGDB.com (visits), Wikidata (the games' pages, their series), Atlas (releases)",
 "games": {"0100000000010000": {"trend": 138, "views": [2000, 840], "langs": [["ja", 91], ["en", 9]],
                                "peak": "2026-12-21", "igdb": 138, "why": [["out", 20261218, "steam"]]}}}
```

The 100 first at most of the games that rise by 10 % or more, by the renown times the logarithm of the rise. `trend` is `popular.json`'s; `views` the reads of the last week and of a usual one; `langs` the languages the rise comes from, with their share of it in percent (those under 5 % left out); `peak` the busiest day; `igdb` how much more its page is visited on IGDB than usual, in percent, when it is known. `views`, `langs` and `peak` are Wikipedia's: the last two are left out when it is not read more there, all three when only IGDB knows the game. `why` holds what Atlas knows of that time, two facts at most: `["out", YYYYMMDD, platform]`, the game came out there in the last three weeks; `["series", YYYYMMDD, platform, id, name]`, a new game of its series did, or does within a week; `["soon", YYYYMMDD, platform]`, it comes out there within two weeks; `["years", n]`, it first came out n years ago this week (every five years, from ten). They are dated facts beside the rise, not its proven cause; an empty `why` says nothing was found. Skip a kind you do not know.

`platforms/switch/also.json`, made every Monday with `links.json`, which it is cut from:

```json
{"schema": 1, "platform": "switch", "generated": "2026-11-09", "source": "links.json (Wikidata: P1733, P12332, P5885, P2725, P6278)",
 "games": {"0100A1B2C3D4E000": {"steam": ["900010"], "xbox": ["9ZZZZZZZZZZ1"]}}}
```

Each Switch game sold on another store, by its base game's title id, with its ids there: `steam` (app ids), `ps` (PlayStation Store concepts), `xbox` (Microsoft Store products), `gog` (page slugs), `epic` (page slugs); a store the game is not on is left out, and a game on none has no entry. It is `links.json` seen from the Switch (some kilobytes where that file is megabytes), for a reader that knows a game by its title id and wants to say "also on Steam".

`reach.json` also gives, for each language of `languages` and among the games of the file (those read 300 times or more in the days collected): `ranks`, `{game id: [rank in each language, 1 the most read, 0 when nobody read it there]}`; `counts`, how many games have a rank in each language; and `base`, each language's share of all the views, in percent: a game whose share is twice `base` is read there twice as much as games are ("more popular in French than in English" is the rank and the ratio of the French and English columns). The ranks are among the platform's best known games (400 at most), not among every game read in the language.

### Steam

`platforms/steam/` has the Switch's files' formats, by Steam app id (`"620"`), made every
Monday by `tools/steam.py` in a job of its own:

- `platforms/steam/popular.json`: `[score, trend, critics]` as `platforms/switch/popular.json`; the trend is the Switch's, measured the same way.
  The score weighs half the game's renown on Wikipedia (as the Switch's:
  sitelinks, critics, the English page's views for the 400 best known) and
  half its Steam reviews, on a log scale against the most; Steam's 100 most
  played of last week are lifted by their rank.
- `platforms/steam/games.json`: the 40,000 best known games and the upcoming ones
  (all 120,000 would make some 50 MB): each one's `name`, `release`
  (YYYYMMDD), `reviews` (`[count, percent positive]`), `qid` (its Wikidata
  item), and its traits: `series` (its franchise), `developers` and
  `publishers` as `[id, name]`, and `tags`, its players' first 10 tags, by
  Steam's tag id, whose names are in the file's `tags`.
  The 400 best known games also have `achievements`, `[how many, the mean percent of the players who have one, how many are rare (under 5 %)]`, from Steam's global achievement rates (`sources/steam-achievements/`): a low mean and many rare ones, a hard game.

  ```json
  {"schema": 1, "platform": "steam", "generated": "2026-11-02", "source": "...",
   "tags": {"19": "Action", "492": "Indie"},
   "games": {"900010": {"name": "Amber Lantern", "qid": "Q900001", "release": 20231114, "reviews": [1200, 91],
                        "series": [["franchise:lantern", "Lantern"]], "developers": [["clan:77", "Lantern Works"]],
                        "publishers": [["name:tiny owl", "Tiny Owl"]], "tags": [19, 492]}}}
  ```
- `platforms/steam/names.json`: `{app id: name}` of the games `popular.json` ranks and `games.json` does not hold (some
  55,000): the two files together name every ranked game.
- `platforms/steam/upcoming.json`: `[YYYYMMDD, name]` of the games out in the next year.
- `platforms/steam/similar.json`: the 12 most similar, `[app id, 1..100]`, of the 30,000
  best known games, by their traits as the Switch's (a tag weighs as a genre).

The games are those Wikidata gives a Steam app id (some 128,000 items) and
Steam's most played; Steam's store says which are games (not a DLC, a tool or
a soundtrack) and gives the rest, 200 apps a request.

### GOG

`platforms/gog/` has the same formats, by GOG product id (`"1207658924"`), from GOG's
catalog (`tools/gog.py`), every game and pack it sells (some 8,400):

- `platforms/gog/popular.json` (half the game's renown on Wikipedia, by
  the Wikidata item that gives its GOG page, P2725; half its GOG reviews;
  GOG's 100 first in its "trending" order lifted by their rank),
  `platforms/gog/games.json` (each game's `name`, `slug`, `release`, the day it came
  to GOG, `first_release`, the game's own first day as GOG says it (`"1999-06-01"`)
  when it is earlier or GOG gives no day of its own, `reviews` as
  `[count, percent]`, its rating out of 5 doubled into a percent, `qid`,
  `pack` for a bundle, and its traits as `[id, name]`: `developers`,
  `publishers`, `genres`, `tags`), `platforms/gog/upcoming.json`,
  `platforms/gog/similar.json` and `platforms/gog/relations.json`, every Monday.

`platforms/gog/relations.json` (and `platforms/xbox/relations.json`): what a pack is to the
games in it, as the store says what it is made of (`tools/relations.py`).

```json
{"schema": 1, "platform": "gog", "generated": "2026-12-25", "source": "GOG's product pages: what each pack is made of",
 "games": {"900011": {"kind": "edition", "of": ["900010"], "adds": ["Amber Lantern - Night Outfit"], "by": "store"},
           "900012": {"kind": "bundle", "of": ["900010", "900020"], "by": "store"},
           "900013": {"kind": "addon", "by": "store"}},
 "names": {"900020": "Quiet Pond"}}
```

- `kind`: `edition`, one game, with DLCs or not; `bundle`, several games; `addon`, no game in it (a season
  pass, a pack of outfits). Skip a kind you do not know: more may come. `by` says who tells it: `store`.
- `of`: the ids of the game, or of the bundle's games. A game may have several (the Xbox One's and the Xbox
  Series'). One the store sells in packs only is not in `games.json`: `names` gives its name, and two
  editions `of` the same id are of one game all the same.
- `adds`: what an edition has besides, by name (40 at most): DLCs, a soundtrack, another game given with it.

A product with no entry is a game, or one the rule is not sure of: an edition's name has to start as its
game's does, a launcher (one product for a whole series) is no game to be an edition of, and neither an episode
nor a number ("Warfront 6" made of "Warfront") counts. The site goes by this file before the names. The Switch's
`editions.json` stays as it is.

### Xbox and the Microsoft Store

`platforms/xbox/` has the same formats, by Microsoft Store product id (`"9N7TB1SB2M0K"`,
Xbox and PC alike), for the games Wikidata gives a Microsoft Store id (P5885)
and the Game Pass's and EA Play's (some 6,750), from the store's catalog
(`displaycatalog.mp.microsoft.com`, no key, `tools/xbox.py`):

- `platforms/xbox/popular.json` (half the game's renown on Wikipedia,
  half its players' ratings on the store; a game in the Game Pass lifted),
  `platforms/xbox/games.json` (each game's `name`, `release` (`first_release` instead,
  `"2008-10-28"`, for a day before the Xbox One's: a game of an older Xbox), `consoles`
  (the Xbox it is made for: `xboxone`, `xboxseries`) and `compatible` (those it only runs on;
  an Xbox 360's or first Xbox's game has both there, and no `release`: the day it began to run on the Xbox One is none;
  where the store's day is over 30 days after the game's on the console by Wikidata or IGDB, `release` is the
  console's: the store dates a page, and dates it again when the page is made again), `rating` as `[count,
  percent]`, its stars out of 5 into a percent, `gamepass`, `eaplay`, `devices` (where it runs, by its
  packages: `["pc"]`, `["xbox"]` or both; not there when the store does not say), `qid`, and its
  traits as `[id, name]`: `developers`, `publishers`, `genres`),
  `platforms/xbox/gamepass.json` (the games in the Game Pass: `["console", "pc"]`, from
  its public lists), `platforms/xbox/eaplay.json` (those in EA Play, the same way, from its lists served beside
  them), `platforms/xbox/upcoming.json`, `platforms/xbox/similar.json`
  and `platforms/xbox/relations.json` (the same as [GOG's](#gog)), every Monday.

EA Play's games of the PC are products of their own in the store. Atlas keeps one entry a game (`tools/eaplay.py`): the
console's product says `eaplay: ["console", "pc"]` when the PC's has its title, but for the edition, and its publisher.
One with no such product has its own entry (`eaplay: ["pc"]`), tied in `links.json` to the Steam or GOG game of its
title when there is one, marked as `inferred`; in doubt it is tied to none. EA Play is a subscription: a game in it
may leave it.

### Nintendo 3DS

`platforms/3ds/`, every Monday (`tools/n3ds.py`), a game a family: one game
across its regions, by its product code's serial (`"CTR-AKD"` for the
`CTR-N-AKDJ`, `CTR-N-AKDE`… of its cards and downloads; `KTR-` for the New
3DS's own).

- `games.json`: each family's `name` (its American or European one first),
  `regions`, `tids` (its base games' title ids by region), its `updates`',
  `dlc`'s and `demos`' title ids, `publisher`, `release` (its first day on
  the eShop), and for the ones Wikidata knows, `qid` and traits
  (`series`, `developers`, `publishers`, `genres`).
- `popular.json`: `[score, trend, critics]` as `platforms/switch/popular.json`,
  from Wikidata and Wikipedia for the games Wikidata knows; `critics` is 0.
- `similar.json`: the 12 most alike, by their traits.

No pictures nor texts. The titles come from [Nlib API](https://api.nlib.cc/ctr/)'s 3DS (its lists
of title ids by category, then each base game's name, region, publisher,
product code and first day, asked once and kept in
`sources/nlib-ctr/titles.json`: a run asks only the titles it does not know
yet, two at a time, and the first some 4,400, about 25 minutes). Wikidata
has no 3DS title id; one of its 3DS games (P400 = Q203597) is matched to
its families (`tools/n3ds.py`'s `matches`), each family to one game:

1. by its GameTDB code (P8087, `3DS/AMKE`), whose serial is the family's;
2. by its name (its English, "mul" and Japanese labels and English
   aliases, against every region's names), compared without marks
   (™, ®, accents), case, punctuation, a leading "the", a trailing "for
   Nintendo 3DS", Roman numerals from II written as figures: when one game
   has the name, every family with it (one game is often a serial a region:
   `CTR-AMK` in America, another in Japan), unless two of them share a
   region; when several games have it, the one whose year (P577, within a
   year of the family's first day) and publisher agree, if it alone does;
3. by the family's title before its subtitle (`Lantern Tale: Moon Tide`
   for Wikidata's `Lantern Tale`), when no other game nor family has that
   title and year or publisher agrees.

`links.json` gives the families as `3ds`. Measured live on 2026-10-30: 4,364
base titles in 2,198 families; of Wikidata's 814 3DS games, 647 matched
(79 %; 660 families, 30 %; by English name alone, 478 and 22 %), the others
left without `qid` rather than matched wrong. Wikidata knows fewer 3DS games
than there are families: most of the others are download-only titles it has
no item for.

### PlayStation 4 and PlayStation 5

`platforms/ps4/` and `platforms/ps5/`, every Monday (`tools/playstation.py`),
their games by Wikidata item (`"Q900001"`), from Wikidata and Wikipedia
(and, with its keys, IGDB): Wikidata's games of the machine (P400 = Q5014725, the PS4;
Q63184502, the PS5). A game on both is in both folders, and `links.json`
ties them (`ps4`, `ps5`: its item) to each other and to its other
platforms (Steam, Switch…).

- `games.json`: each game's `name`, its first day on the machine
  (`release`, YYYYMMDD: the earliest publication date,
  [P577](https://www.wikidata.org/wiki/Property:P577), Wikidata gives to the
  day *for this machine*, else the earliest IGDB gives for it; a game with
  neither has none: a date said for no machine is the game's, on a computer or
  another console as often as not, and is in `first_release` alone), its PlayStation Store ids as Wikidata
  has them, plain identifiers (`ps`: concept ids,
  [P12332](https://www.wikidata.org/wiki/Property:P12332); `ps_product`:
  the machine's products, P5944, P5971, P5999: `CUSA…` for the PS4,
  `PPSA…` for the PS5), and its traits as `[QID, name]`: `series`,
  `developers`, `publishers`, `genres`, `modes`. `first_release` is the
  game's first publication date anywhere, as the old machines' files say it
  (below): a string, to the day, the month or the year.
- `popular.json`: `[score, trend, critics]` as `platforms/switch/popular.json`,
  from the game's renown on Wikipedia (its sitelinks, and its English
  page's views for the 400 best known of both machines) and its number of
  critics' reviews, weighed among the machine's games.
- `similar.json`: the 12 most alike among the machine's games, by their traits.
- `upcoming.json`: the games whose first day is still to come, within a
  year, `[YYYYMMDD, name]` (a day Wikidata says only to the month or the
  year is left out).

No players' ratings of the store nor sales ranks (the critics' average and
IGDB's rating are the game's, see [Critics](#critics)): nothing is asked of
the PlayStation Store nor of any `playstation.com` address, whose terms of
use forbid collecting their data and building a database of it. The PS3,
PSP and Vita stay with the old machines below (Wikidata alone too, and their
stores sell nothing new).

### Switch 2, Xbox One and Xbox Series X|S

`platforms/switch2/`, `platforms/xboxone/` and `platforms/xboxseries/`, every
Monday (`tools/consoles.py`), are a console each, in the formats of the PS4's
and PS5's above, their games by Wikidata item (`"Q900001"`). They stand beside two folders that go
by a store's ids and do not change: `platforms/switch/` (the Switch's title
ids, `0100…`) and `platforms/xbox/` (the Microsoft Store's products, every
Xbox and the PC together). `links.json` ties a game's `switch2`, `xboxone` and
`xboxseries` to its other platforms.

- **A game is on a console when it was released for it**: Wikidata says so
  (P400 = Q122761124, the Switch 2; Q13361286, the Xbox One; Q98973368, the
  Xbox Series X|S), or, for an Xbox, the Microsoft Store lists a product made
  for it that is out. A game released on both generations is in both folders.
- **Its `release` is its day on that console**: Wikidata's for it, else
  IGDB's, else the store's when the product is made for that Xbox alone. A
  Switch game that came to the Switch 2 later has its Switch day in one folder
  and its Switch 2 day in the other. Without a day for the console, there is
  none: `first_release` is the game's first anywhere.
- **A game that only runs there is not released there.** The store tells the
  Xbox a product is optimized for from the ones it is compatible with. An Xbox
  One game an Xbox Series only runs is in `xboxone` alone, with
  `compatible: ["xboxseries"]`; when Wikidata puts it on the newer console
  with no day and against the store, the store is followed.
- Its ids: `xbox`, the store's products made for that console; `title_ids`,
  its Switch 2 title ids (`0400…`), Wikidata's, else titledb's for a game of
  the Switch 2 whose name no other sheet has.

Not known, and not guessed: which Switch games run well on the Switch 2 (only
those it holds back are listed, in `platforms/switch/switch2.json`), and whether a Switch 2 game is a Nintendo Switch
2 Edition or an upgrade of the Switch's: it is a game with a day on each.

### Ubisoft Connect and Battle.net

`platforms/ubisoft/` and `platforms/battlenet/`, every Monday (`tools/pcstores.py`), have the formats of the PS4's and
PS5's above, their games by Wikidata item (`"Q900001"`). `links.json` ties a game's `ubisoft` and `battlenet` to its other
platforms.

**Both lists are partial**, and `platforms.json` says so (`partial: true`): show it beside them. Neither store
is asked anything (Ubisoft's terms forbid collecting its data, Battle.net's shop turns programs away), so a game is
there when:

- Wikidata gives its id in the store (P8268, P13193) or names the store as its distributor (P750) on Windows. Video
  games only: no expansion, no pack, no edition;
- or its page on Steam, Ubisoft or Blizzard being its maker, asks for an account of the store: `steam_account` has those
  Steam apps. A game Wikidata does not know is left out;
- or it is one of the few read by hand (`ADDED`).

A game that is not in them may be sold there all the same. No source says a game's day there: there is no `release`, only
`first_release`, the game's first anywhere, and `upcoming.json` is empty.

### Critics

`critics`, in the `games.json` of the Switch, the Switch 2, the PS4, the PS5, the Xbox One, the Xbox Series X|S, Steam, GOG, Xbox, Ubisoft Connect and Battle.net, is what the press gave the
game: `[score 0..100, number of reviews, aggregator]`, such as `[71, 50, "OpenCritic"]`. It comes from Wikidata's
review scores (P444, CC0), never from the aggregators' own sites (`tools/critics.py`):

- the aggregators read are OpenCritic (its Top Critic Average), CriticDB, Kritikanstvo and Metacritic; the average
  that counts the most reviews is kept, three reviews at least;
- a share of reviews that recommend the game (OpenCritic's "Critics Recommend") and a players' score are not averages
  of the press, and are left out;
- OpenCritic, CriticDB and Kritikanstvo give one average for the game on **every machine together**: say so beside it. Metacritic's
  is one machine's, and is read only for the machine it names.

No store publishes the players' reviews of a Switch or PlayStation game in a way that lets them be shared again. A reader who wants
players' reviews finds Steam's in `platforms/steam/games.json`, through `links.json`: those of the PC game, to be shown as such.

### Retro

The consoles, handhelds and computers no store Atlas reads sells any more
have a folder each, `platforms/<machine>/` (`nes`, `snes`, `n64`, `gba`,
`ps2`, `psv`, `xbox360`, `genesis`, `arcade`, `c64`, `dos`…: 39, see
`platforms.json`; the 3DS has its own, above), their games by Wikidata item (`"Q900001"`), every Monday,
from Wikidata alone (`tools/retro.py`): some 25,000 games. A game on
several machines is in each one's folder; a game also sold today (on Steam,
say) is here too, by its Wikidata item: `links.json` gives its store ids.

- `popular.json`: `[score, trend, critics]` as `platforms/switch/popular.json`,
  from the game's renown on Wikipedia alone (its sitelinks, and its English
  page's views for the 400 best known of all), weighed among the machine's
  games; `critics` is 0.
- `games.json`: each game's `name`, `platforms` (`[[QID, name]]`) and
  traits as `[QID, name]`: `series`, `developers`, `publishers`, `genres`.
  `first_release` is the game's first publication date
  ([P577](https://www.wikidata.org/wiki/Property:P577)), a string as precise
  as Wikidata says it: `"1986-09-13"` (the day), `"1986-09"` (the month) or
  `"1986"` (the year; not the 1st of January). It is the first release *of
  the game*, on any machine and in any country, not its release on this one:
  a port has its original's date, the same in each machine's folder. It is
  therefore not named `release`, the day on the platform in the other files.
  Some 9 games in 10 have one; the others have no such field.
- `similar.json`: the 12 most alike among the machine's games, by their traits.

## One game

The website has an address for each of the some 16,000 best known games, by its
[Wikidata](https://www.wikidata.org/) item, and the same game as data beside
it. An address does not change, and one that was given is kept: a game that
leaves the best known ones still answers. When a game's item changes, its old
address sends to the new one. They are made again with the site, at
each build of the data. No key, any origin, but no guarantee of speed: for many
games, read the files above.

| Address | What it is |
|---|---|
| `https://atlas.boreale.dev/g/Q279446/` | The game's page |
| `https://atlas.boreale.dev/g/Q279446.json` | Its data |
| `https://atlas.boreale.dev/g/schema.json` | The data's JSON Schema |
| `https://atlas.boreale.dev/g/given.json` | Every address given: `schema` (1), `games` (the items) |
| `https://atlas.boreale.dev/g/moved.json` | The addresses that send to another: `schema` (1), `games` (`{old item: new item}`) |
| `https://atlas.boreale.dev/g/homebrew.json` | The homebrew made for a game |
| `https://atlas.boreale.dev/embed/?Q279446` | A card to frame in a page |
| `https://atlas.boreale.dev/open/?steam=620` | Opens the game from a store's id |
| `https://atlas.boreale.dev/calendar/all.ics` | The releases to come, for a calendar application |
| `https://atlas.boreale.dev/news/feed.xml` | The last days' releases, as an Atom feed |

- **The data** has `schema` (1), `generated`, `id`, `name`, `url`, and what is
  known of: `released` (a day, a month or a year), `genres`, `modes`,
  `developers`, `publishers`, `series`, `renown`, `critics` and `players`
  (`score`, `reviews`, `source`), `platforms` (each with its `id`, `name`,
  `release`, `renown` and `store`), `also_on`, `ids`, `cover`, `homebrew`, `series_pages` (each series it is in,
  with its `id`, `name`, `games`: how many, and `url`), `in_series` (the games
  next to it there), `similar` and `terms`. A
  field that is not known is not there. As in the other files, a field that
  changes meaning bumps `schema`: treat a newer one as absent. How long a game takes to finish
  is on its page and not here: IGDB's terms let a site show it, not hand it on ([sources.md](sources.md#igdb)).
- **A platform** also has what its own store says of its version, to compare
  one with another: `players` (`score`, `reviews`), `languages` and `voices`
  (BCP 47), `systems` (`windows`, `mac`, `linux`, `xbox`), `steam_deck`
  (`verified`, `playable`, `unsupported`), `multiplayer` (`local`: several on
  one screen, `online`), `most_players` (`local`, `online`), `features`
  (`cloud`, `crossplay`, `achievements`…) and, on the Microsoft Store,
  `subscriptions` (`Game Pass`, `EA Play`; an empty list is none). `false` is
  what the store does not list, a field left out is what Atlas does not know:
  the two are not the same. Steam, GOG, the Microsoft Store and Nintendo's say
  the most; of a PlayStation version Atlas has the date alone.
- **`also_on`** is the platforms it is on as another version, which has an entry
  of its own: `platform` (or a shop: `epic`, `msstore`, `eaplay`), the version's
  `name` and, when it has one, its Wikidata item (`id`). With `platforms`, it is
  every platform the website names for the game.
- **What stands beside the game**: `editions`, each with its whole `name`, its
  own (`label`: "Deluxe Edition"), `main` when it is this very entry, `id` when
  it has a Wikidata item, and `on`, what each store that sells it says:
  `platform`, `id`, `release`, `players`, `store`, and `adds`, the things it
  has besides the game (an empty list: the store says there are none; no
  `adds`: not known). `bundles` are the products of several games it is in
  (`name`, `platform`, `id`, `games`: how many), `contains` the games of a
  bundle, `remake_of` the games it was made anew from and `remakes` the
  games made anew from it (`name`, `id` or `platform` and `id`, `year`).
- **`ids`** are lists, by store: `wikidata`, `steam`, `gog`, `epic`, `xbox`,
  `ps` (the concept), `ps_product`, `switch` (the title id). It is what joins a
  library kept with one store's ids to another's.
- **`homebrew`** is what players made for the game, each with its `id`, `name`,
  `kind`, `summary`, `consoles` and `url` (its sheet on Bivouac). The `kind` is
  `engine` (plays the game from the player's own files), `remake`, `mods` or
  `tool`; others may come, skip the ones you do not know.
- **`g/homebrew.json`** has them all, to link the other way: `schema` (1),
  `source` (who describes them) and `homebrew`, by Bivouac's id, each with its
  `games`: `game` (a Wikidata item, or `<platform>/<id>`), `name`, `kind`, and the
  author's words that say so (`quote`, `source`). No game is matched by its name:
  the list is `tools/homebrew-games.json`, written by hand or, for the ports,
  proposed by `tools/homebrew_ports.py` and read before merging, and a pull request
  can add to it.
- **From a console**, `open/?switch=<title id>` opens the game's sheet, a
  Switch's title id (`01…`) or a Switch 2's (`04…`, for the few Wikidata has).
- **The card** follows the reader's light or dark, or takes `&theme=light` or
  `&theme=dark`, and its language, or `&lang=fr`:

  ```html
  <iframe src="https://atlas.boreale.dev/embed/?Q279446" width="420" height="200" style="border:0" loading="lazy" title="Portal 2"></iframe>
  ```

- **`open/`** takes `steam`, `gog`, `epic`, `ps`, `ps_product`, `xbox`,
  `switch` or `wikidata` with an id, or `url` with a store's whole address
  (encoded). A game it does not know shows the page where a link is pasted.
- **`x/ids/<store>.json`** is made for the website and read by it alone: `schema`
  (1), `store` and `games`, a store's ids (small letters) with the game's item, or
  `<platform>/<id>`. For `steam`, `xbox` and `switch`, only the games that are on
  several platforms, the others having the store's own id. It may change without
  notice: to join lists, use `g/<item>.json` and `links.json`.
- **The calendars**: `calendar/<platform>.ics` is one platform's
  (`steam`, `ps5`, `switch2`…). Releases known to the day only, the 300 best
  known, and those of the last days.
- **The releases**: `news/` is this week's and the next one's, day by day, in each
  language, and `news/feed.xml` an Atom feed with an entry a day for the last seven
  days that had one (`tag:atlas.boreale.dev,<day>:releases`). A game is there the
  day it comes to a platform, even if it is out elsewhere. The feed's format is the
  `version` of its `generator`: 2 since 2026-12-25 (1 was an entry a platform, of
  what the last run changed).
- **A badge**, with [shields.io](https://shields.io/badges/dynamic-json-badge)'s
  dynamic JSON:
  `https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fatlas.boreale.dev%2Fg%2FQ279446.json&query=%24.critics.score&label=critics`

## A series

Each series of three games or more has an address too, by its Wikidata item,
with its games in the order they came out. As for a game, an address given is
kept: a series joined to another leads there.

| Address | What it is |
|---|---|
| `https://atlas.boreale.dev/s/` | Every series, with a search |
| `https://atlas.boreale.dev/s/Q12393/` | The series' page |
| `https://atlas.boreale.dev/s/Q12393.json` | Its data |
| `https://atlas.boreale.dev/s/schema.json` | The data's JSON Schema |
| `https://atlas.boreale.dev/s/index.json` | Every series: `schema` (1), `generated`, `series` (`id`, `name`, `games`: how many, `from` and `to`: years, `covers`), the best known first |
| `https://atlas.boreale.dev/s/given.json` | Every address given: `schema` (1), `series` (the items) |

- **The data** has `schema` (1), `generated`, `id`, `name`, `url`,
  `developers` (the studios that made the most of its games), `platforms` (the
  names of those its games are on), `games` and `terms`. A field that is not
  known is not there, and a newer `schema` is to be treated as absent.
- **A game** has its `key` (the one of "A visitor's library", below), its
  `name`, its `platforms` (each with the game's id there) and, when they are
  known, `id` (its Wikidata item), `released` (a day, a month or a year: the
  first release anywhere), `renown`, `cover` and `url` (its page, when it has
  one). The games without a date come last.
- **A game is there once**, whatever its editions: `also` has the keys of the
  versions no source ties to it. A remake is a game of its own, and says so
  (`remake_of`: `id`, `name`). `bundle` marks several games sold as one, and
  `games` how many.
- **What makes a series** is Wikidata's word, completed by IGDB's collection
  and Steam's franchise of the same name. A game missing or misplaced is
  corrected on Wikidata.

## A visitor's library

The website keeps the games a visitor marks in their browser, and nowhere else
unless they share them with their own Bridge (below).
"Save a copy" writes them to a file, which the website reads back and which any
other tool may read or write. It is the visitor's file, not one of the data's.

```json
{ "schema": 1, "format": "atlas-library", "day": "2026-12-25", "lists": ["Winter"],
  "games": [
    { "name": "Amber Lantern", "key": "u/Q900001", "status": "playing", "favorite": true,
      "list": "Winter", "platforms": ["steam", "switch"], "url": "https://atlas.boreale.dev/explore/#game/Q900001" } ] }
```

| Field | What it is |
|---|---|
| `schema`, `format` | `1` and `atlas-library`. A newer `schema` is not read, and the visitor is told so |
| `lists` | The names of the visitor's lists, 12 at most. Not there without any |
| `key` | `u/<Wikidata item>` for a game on several platforms, else `<platform>/<id>` as in `platforms/` |
| `status` | `wanted`, `owned`, `playing` or `finished`. Not there for a favorite alone |
| `favorite`, `list` | The heart, and the list the game is in (not there: the first) |
| `platforms` | Where the visitor has it, by Atlas's platform ids |
| `name`, `url` | For a reader; the website goes by `key` |

- The browser's own document is under `atlas-library` (`localStorage`): `schema`,
  `games` (`k`, `name`, `pic`, `fav`, `l`, `s`, `on`, `at` the day it was added),
  `lists` and `copy` (the changes since the last file). Fields it does not know are
  kept; a newer `schema` is left alone and never written over.
- **On the visitor's Bridge**, when they share the list between their devices
  ([the page that keeps it](https://github.com/boreale-labs/lantern-bridge/blob/main/docs/site-lists.md)):
  the same document, with two more fields on a game, `added` (the day it was put
  there) and `picture` (its cover, in Atlas's short form). Fields the website does
  not know are kept.
- "Save as a table" has the same as CSV: `name`, `status`, `favorite`, `list`,
  `platforms` (a space between two), `key`, `url`.
- **Other lists are read too**: a list of objects in a JSON file or a CSV with a
  column for the name, and if there is one for the status and the platform, under
  their usual names in English and in the site's main languages. That is what Pulka's
  and PlayGuard's exports are (`rows`). A cell with a store's address, or a
  Switch title id as in Pulka's, finds the game by it; a name alone is shown to be
  checked.

## What changed

Every run, once its files are made (`tools/changes.py`):

- `changes.json`: by platform, the games new since the last run (`new`),
  the ones out today (`out_today`), the trends that moved by 100 points or
  more (`trends`: `[id, before, now]`), 200 of each at most:

  ```json
  {"schema": 1, "generated": "2026-11-02", "source": "Atlas (the run's files against the last run's)",
   "platforms": {"switch": {"new": ["0100000000030000"], "trends": [["0100000000010000", 10, 210]]}}}
  ```

- `platforms/<id>/games.lite.json`, beside a `games.json` over 1 MB: each
  game's `name`, `qid`, `release` and `reviews` or `rating` alone, for a
  reader that needs no more.

The last run's files of another schema count as none (nothing is said new
against them).

Until 2026-12-25 the site's `news/` page and its feed were made from `changes.json`.
They are now the releases of the week (see [One game](#one-game), "The releases").

Until 2026-10-30, `changes.json` also had by country the sales that started
and ended and the new lowest prices (`sales`), and `history/<platform>/` each
game's prices: Atlas no longer reads prices, and both went with the
`prices/` folders (the schema stays 1: no field left changed its meaning,
and `sales` was already absent on a day without one).

## Games taken off

A game whose removal was accepted ([how to ask](https://atlas.boreale.dev/takedown/)) is listed in [`tools/removals.json`](../tools/removals.json). `tools/publish.sh` takes it off every file of every branch before each publication (`tools/removals.py`): its entry under each of its ids, its editions, and the rows that name it. A reader sees a game that is no longer there, nothing else; no `schema` moves. A release already published that held it is deleted.

## The archives

The `data` branch keeps only the last files. Every Monday's build also keeps
them as a [release](https://github.com/boreale-labs/Atlas/releases), `data-YYYY-MM-DD` (`data-YYYY-MM-DD-2` for a
second run that day; a published release is never made again), tagged on the commit
that made them: each file the branch had that day, attached on its own
(`platforms/switch/popular.json` as `platforms-switch-popular.json`, a release's files having
no folders),
all of them in one zip with their folders (`atlas-data-YYYY-MM-DD.zip`,
about 17 MB), and their `SHA256SUMS.txt`. Not all of `sources/` goes in: its
catalogs (Steam's apps, titledb, the stores', Wikidata's...) are collected
again every week and weigh the most (309 MB of the 435 MB the first release
came to). Only the day's signals, which cannot be collected again, are kept:
`sources/igdb/games.json`, `sources/igdb/popularity.json`,
`sources/msstore/gamepass.json`, `sources/msstore/eaplay.json`, `sources/steam-store/most-played.json`,
`sources/steamspy/apps.json` and `sources/wikipedia/daily.json` and
`monthly.json` (the list is in `tools/archive.sh`). Some 90 MB a week, kept for
good, as the data's history: the renown and the trends of a week.

The last week's files have addresses of their own, which follow each new
release:

```
https://github.com/boreale-labs/Atlas/releases/latest/download/switch-popular.json
https://github.com/boreale-labs/Atlas/releases/download/data-2026-11-02/platforms-switch-games.json
https://github.com/boreale-labs/Atlas/releases/download/data-2026-11-02/atlas-data-2026-11-02.zip
```

Each file, and the zip, is attested:

```sh
gh attestation verify switch-popular.json -R boreale-labs/Atlas
```

