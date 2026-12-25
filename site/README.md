# Atlas's website

`https://atlas.boreale.dev/` (until its domain is set: `https://jigsawfr.github.io/Atlas/`; every link inside it is relative, so it works at both) hosts the project page and the explorer, in the fifteen languages of Boréale's sites.

## Build and checks

```sh
git submodule update --init               # library/boreale-site, what Boréale's sites share
git clone --depth 1 -b data https://github.com/boreale-labs/Atlas data   # the data branch
tools/side-branches.sh data                # and the branches beside it (tools/branches.conf)
python3 tools/given.py given.json         # the games' addresses the live site has given, to keep them
python3 tools/homebrew.py homebrew.json   # the homebrew made for a game, from Bivouac's open list
python3 tools/playtime.py playtime data playtime.json   # how long the games take, from IGDB (its keys; none without them)
python3 tools/build_site.py build data given.json homebrew.json playtime.json   # the pages, data/, x/, g/ and calendar/ (some 430 MB)
python3 tools/check_site.py build         # links, catalogs, CSP, the explorer's shards, its size (Pages: 1 GB)
python3 -m http.server -d build           # then http://localhost:8000/
SITE_AXE=axe.min.js python3 library/boreale-site/tools/site_layout.py build --skip data --skip x --skip g --skip s --skip embed   # phones to desktop, with axe (Playwright; site.yml's adds the explorer's views)
SITE=http://localhost:8000 npm run smoke  # the explorer in a browser, and axe (WCAG 2.2 A and AA, targets of 24 px) on the pages, wide and on a phone
SITE=http://localhost:8000 npm run pace   # what the sky costs a phone, under a budget (`-- webkit` for Safari's engine, `-- chromium peaks` for the mountains, `words` for the sentence)
```

- `.github/workflows/site.yml` builds the site and publishes it to GitHub Pages after each successful `build` or `daily` run, at each push to main touching it, and on demand. Its build and checks are `.github/workflows/site-build.yml`, which `test.yml` also calls on a pull request touching the site: `ci-ok`, the required check, waits for them.

## Files

- `template.html` is every page's frame: boreale-site's landscape (`landscape.css`, the header, the ground and the footer of `boreale_site.landscape`), then `assets/site.css`, and on the explorer `assets/explorer.css`, `assets/sheet.css` (a game's sheet) and `assets/sky.css` (its first page).
- The top of a page is `hero()` in `build_site.py`. The project page's has a search box, which `assets/site.js` sends to the explorer (`#all/search/<words>`), over a drawing of its own: an observatory whose telescope looks at the folded map of the mark (`observatory()` in `tools/site_home.py`).
- `home.html` is the rest of the project page. What the day's data draws in it is made at the build by `tools/site_home.py`:
  - A game's constellation: a star a platform, further right the later it came out there, higher the better known it is there, with the same figures in a table beside it. The games are the list `GAMES`, chosen by hand; one the data no longer has is left out.
  - The week's trends, one game a series.
  - The platforms by family, each a link to its first page, with the explorer's own count of its games; a phone folds the families.
  - Three ideas of what the files are for, each with its file (`IDEAS` in `build_site.py`, `idea_*` of the catalogs).
- `files.html` is the files page: the files table (`file_rows()` in `build_site.py`), how to read them, their sources, the optional keys. The root files are in view; each platform's, the old machines' and the sources' are folded under their folder, whose line says what it holds (`fold_*` of the catalogs), how many files, their size and their last day.
- The "Use it" examples of the project page are four ways to ask the same question (`tools/use_examples.py`: curl, Python, JavaScript, DuckDB), tabs made by `assets/site.js` (all four show without it), each code block with a copy button; `tests/test_use_examples.py` runs each against a fixture, so an example that breaks fails the tests.
- `explore.html` is the explorer (`assets/explore/`: ES modules, `main.js` is the entry; see "The explorer's modules").
- "Early preview" (the sites' rule for Atlas) is said under the project page's search box, in its questions, and in every page's footer. The links go to Status's `#early-preview` section (`preview_title`, `preview_text` of the catalogs).
- `news.html` is the releases of this week and of the next one, day by day (`news_body()` in `build_site.py`, `tools/news.py`), from the built site's `x/releases.json` (`tools/releases.py`): the 12 best known of a day, then "and N more", which opens that week in the explorer. A game leads to its page, or to its sheet when it has none. Each language also has `news/feed.xml`, an Atom feed with an entry a day for the last seven days that had a release (id `tag:<host>,<day>:releases`); its format is `FEED_SCHEMA` (the generator's `version`). Every page links the feed (`<link rel="alternate">`), and the header and the footer link the page.
- `status.html` is the data's status (`status_body()` in `build_site.py`, from the data branch's `report.json` and `index.json`): each source's and platform's last day, marked late past its rhythm (2 days or 9) against the report's day, and by `assets/site.js` against today. A "Branch sizes" table (`branches_section()`, from the report's `branches`) shows each branch against the 50 MB jsDelivr serves, marked from 80 %; an older report without it shows no table. A note appears when there is no report.
- Each `{{key}}` is a text of `i18n/<language>.json`. The explorer's texts are the catalog's `x_` keys, put in the page as JSON data.
- `build_site.py` publishes the data branch as it is under `data/`.
- `site_data.py` cuts the data for the explorer under `x/<platform>/`:
  - `lists.json`: the best known, the trending, the coming soon.
  - `names.json`: for the search, `[id, name, renown]`, and a fourth value on the rows that stand for more than a game: an edition's own name ("Gold Edition"), or how many games a bundle has. `more.json`: the names of the games known by their name and renown alone (Steam's past the 40 000 of its `games.json`, some 55 000), which the search asks for when it found few games. They have a sheet, and are in no list, nor the browse view, the figures and the sky.
  - `facets.json`: each facet (genre, mode, series, developer, publisher, theme, perspective, tag and year), with its values and their game counts. It feeds the filters' menus and weighs some 26 kB.
  - `browse/<page>.json`: every named game, best known first, 5 000 a page of some 380 kB, with the rows of the page that have each facet value. The explorer fetches the next page only when it needs more.
  - `u/<shard>.json` with `u/meta.json`: one sheet for each game on several of the platforms the data has, by its Wikidata item. It holds the platforms' figures side by side, the traits' union, the games alike and the other stores, and in `also` the platforms the game is on as another entry (`[place, kind, id, name]`, `elsewhere()` of `tools/sky.py`). In the platform's own file the game is only `{"unified": true, "qid": …}`, a pointer to it (`readSheet()` of `explore/game.js` follows it).
  - `g/<shard>.json`: each game's sheet, what every file says of it, its ids on the other stores, what stands beside it (`shelf`, `tools/shelf.py`).
  - The pictures' names are packed (`packed()` in `tools/tech.py`, `unpacked()` in `explore/media.js`): a store names them by a hash in hexadecimal, twenty on a sheet, written here in base64url.
  - A game a store sells as several products has one entry on its sheet, the same at each build (`main_entries()`): the best known one that is the game itself. The others lead to it.
  - `tools/quality.py` (run by `check_site.py`) keeps it clean: names without markup, lists of games only, each with its name, days that exist, links from a game to its editions that open, the same platforms on a game's star, its sheet and its data.
  - `x/sky.json` and `x/sky/<page>.json` (`tools/sky.py`, whose head describes the format): every game of every platform once, for the sky the explorer opens on ("The sky", below). `x/sky/times.json`: how long their stories take, read at the first length asked for or at "My games", not with the first screen.
    - `sky.json` is the stars, best known first, as columns of numbers: date and its precision, renown, trend, platforms. Some 64 000 games, 175 kB gzipped; `check_site.py` stops past 260 kB gzipped (`BUDGET`).
    - `x/sky/genres.json`: their genres, 155 kB gzipped, read when one is asked for (`columnsFor()` of `skydata.js`), as `times.json` for the lengths. A new column that the first screen does not show goes the same way.
    - `x/sky/by/<kind>.json` and `x/sky/scores.json` (`tools/sift.py`): the other kinds of filter (themes, modes, moods, studios…) and the critics' and Atlas scores, for Browse over every platform. A file a kind, 11 to 60 kB gzipped, read when the visitor opens that filter or an address asks for it; `check_site.py` stops one past 100 kB (`BUDGET`). 2.3 MB of the site in all.
    - A page holds 5 000 games' sheet, name and picture, in the same order: some 240 kB, 108 kB gzipped.
    - The games with no date (some 2 900) are there with no day: for the search and the list, not the sky.
    - `places.json`: the games of "This week" (the first of each series, then the others, with how much more each is read) and those of "Coming soon", by their star's number, with their sheet, name and picture. Some 70 kB, 28 kB gzipped, so that neither place needs the names pages.
  - `x/q/<shard>.json` with `x/q/meta.json`: which platform's sheet a Wikidata item has, for the games on one platform only, so that `#game/<item>` opens any game.
  - `x/ids/{gog,epic,ps,ps_product,switch2}.json`: a game by its store's id, for the stores whose address does not hold the id the data has.
- A sheet costs one small file. The explorer reads nothing else from anywhere.

### The games' pages

`tools/game_pages.py` writes what a game has outside the explorer; `docs/data-files.md` ("One game") is the contract for those who read it.

- **`g/<Wikidata item>/`**, one page a game, for the `PAGES` best known, every game of "This week" and "Coming soon", and every game that had one. `choose()` picks them and marks their sheets `page: 1`, which is how the explorer knows that a game has one.
  - **An address given is kept.** The best known change every week, and an address may be in someone's links. The site publishes the list of those it gave, `g/given.json`; the next build reads it first (`tools/given.py`, called by `site-build.yml`) and keeps their pages. A read that fails stops the build, since one that knew nothing of them would take them away. A game no source has any more has no page, stays in the list for the day it is back, and is a warning of the build. Without the file, as in a build by hand, only the best known have a page.
  - Sixteen thousand of them weigh more than anything else on the site: what is the same on all goes to `game.css` (the faint stars) and `game.js` (the codes to use the game elsewhere).
  - Its sky is the game's own constellation: a star a year it came out, the platforms of that year on it. Three labels at most on a phone.
  - It is written once, in English, and `assets/game.js` puts the visitor's language in it from `g/i18n/<language>.json` (the platforms, the traits, the dates and the figures too): fifteen pages a game would not fit GitHub Pages' 1 GB. Without script it reads in English.
  - Its head holds the preview's picture and schema.org's `VideoGame`. No `aggregateRating`: the figures are other sites', and search engines ask that a rating be the page's own.
  - `sitemap-games.xml` lists them; `robots.txt` names both sitemaps.
- **`g/<item>.json`** is the same game as data, and `g/schema.json` its JSON Schema.
- **The homebrew made for a game** (`tools/homebrew.py`, `explore/homebrew.js`, `homebrew.css`) is on its sheet and on its page. `tools/homebrew-games.json` says by hand which goes with which game, each with its author's words; Bivouac's open list, read before the build, gives the rest. `g/homebrew.json` is both together. Bivouac's address is in `tools/homebrew.py` alone (`BIVOUAC`). When it does not answer, what the live site has is kept.
- **How long a game takes to finish** (`tools/playtime.py`, `explore/length.js`, `length.css`): its story, its extras and everything, as the players of IGDB say it, drawn as three summits on its sheet and on its page.
  - **It is on the pages alone**, never in a file Atlas offers (`g/<item>.json`, `s/<item>.json`, the data branch, the releases): IGDB lets a site show its data to visitors with its name beside it, and does not let it be handed on as data. A series' page keeps its games' times in a `<script id="times">` of its own. `quality.open_errors()` refuses a build where one slipped out.
  - **Nothing is estimated**: a game no player timed has no time, and no list pretends otherwise. Under three answers (`SOLID`), how many there are stands beside the time everywhere, and a draw among the games of a length leaves the game out.
  - A game only played against others has none (`playtime.endless()`, from the modes of all its platforms): what its players answered is the time of something else.
  - The story's time files a game under a length (`BANDS`, the same in `length.js`): an evening (3 hours), a weekend (10), a few weeks (25), a month or two (60), a long journey. The first page's "Length" button, `length=` in its address, "Short games for tonight" beside the filters, and the browse view's facet all use it.
  - The build asks IGDB once a day (job `playtime` of `site-build.yml`, its answer in the workflow's cache). When IGDB does not answer, the last table serves for 30 days, then the site goes without.
- **A series' pages** (`tools/series.py`, `assets/series.js`, `assets/series.css`; `docs/data-files.md`, "A series", is the contract): `s/<Wikidata item>/`, `s/<item>.json`, the list of them all at `s/`, `sitemap-series.xml`.
  - A series has one address, this one: the explorer has no view of its own for it, and leads here (the sheet, the search, the Ctrl+K box, the first page).
  - Its games are in the order they came out, or the best known first, over the series' sky: a star a game, further right the later it is, lit once the visitor has finished it. The star beside a game in the list is a button: it marks the game as finished in the library of "My games" (`explore/library.js`).
  - **What comes next** (`nextOf()` in `explore/seriesnext.js`): the first game out after the last one finished, else the first left behind; one the series is known for goes before one few have heard of. A bundle, a game not out and the original of a remake finished are never proposed.
  - Two items under one name with a company in common are one series; the other item's address leads to it. Two games of one name out the same year with no tie between them are one game (`also`). What has neither a date nor any renown is left out.
  - An address given is kept (`s/given.json`), as a game's is.
  - `x/series.json` has the keys of each series' games: the list shows first the series the visitor has begun, with how far they are.
  - `assets/pagedress.js` is what these pages and the games' share: the language, the links, the search.
- **`embed/`** (`site/embed.html`, `embed.css`, `embed.js`) is a game's card for other sites, the only page that may be framed. It reads `g/<item>.json`, follows the reader's light or dark, and sends no visit.
- **`open/`** (`site/open.html`, `open.js`) opens a game from its store's address or id. The reading of an address is `explore/storelink.js`, which the explorer's search uses too: a store's link pasted there opens the game.
- **`calendar/all.ics`** and **`calendar/<platform>.ics`** are the releases to come, for a calendar application to follow. A day with over `CROWD` games on one platform is a store's placeholder and is left out; a day known to the month or the year only has no event.
- **`lost.js`** is on the 404 page: an address in `g/` with no page (a game less known, or the share pages of before, `g/<platform>/<id>/`) goes to the game in the explorer.

## The explorer

### The explorer's modules

`assets/explore/` is ES modules (no build step; the page loads `main.js` with `<script type="module">`, which imports the rest). One module is one screen or one concern, 450 lines at most (a test holds it). A name is declared once across them; what another module needs is exported and imported by name. State that other modules change (`from`, `cards`, `keepScroll`, `restore`, `flying`, `fromAll`) is read through the import and written through the owner's `set…()`.

| Module | What it holds |
|---|---|
| `core.js` | The page's texts and elements, `t()`, `el()`, `get()` (the data reader), icons, store links |
| `router.js` | `route()`, `go()`, `setStatus()`, the empty state |
| `show.js` | `show()` and `render()` (which view the address asks for), the saved views |
| `tiles.js` | A game as a row, a tile or a card; trend, critics, score, bars; the lean toward the pointer |
| `asked.js` | What is asked (platform, genre, length, years, words) as an address says it, one way for every screen |
| `stage.js` | The scene at the head of every screen: the look chosen, over the whole first page or as a band; the screen in front says what it lights (`onStage()`) |
| `filterbar.js` | The search and the filters, the same on every screen: the screen in front gives a source (`useBar()`), a filter changes that screen |
| `band.js` | The head of the other screens: the scene, the places, the search and the filters as a band, with a title. A new screen is a line in `SCREENS` |
| `starrow.js` | A game of the sky as the lists show it: its address, its cover, the line under its name |
| `skyhome.js` | The first page: what is asked of the games, the list that follows, the address |
| `skylooks.js` | The looks (`LOOKS`): which scene stands over the screens, the one chosen, its words; what is asked, as a sentence (`sayingOf()`) |
| `skypick.js` | The dialog the filters' lists open in; the platforms by family (`familyRows()`) |
| `skydata.js` | The sky's data: the stars, the names, `choose()` and `counts()`, of a platform or of a family (`family:<id>`), each game once |
| `length.js` | How long a game takes: the lengths, a time in the visitor's words, the drawing with the summits. Stands alone, for `game.js` and `series.js` too |
| `skylength.js` | The lengths on the first page: the filter's choices, the time of a row, "Short games for tonight", what is left to finish |
| `skyplaces.js` | The sky's places: what each says, a game's figure and heading in its list, what it asks the scene to draw |
| `skytrip.js` | What the scenes over the years share: the clock that draws only while something moves, the travelling (finger, wheel, keys), the line of the years |
| `peaks.js` | The scene "mountains", loaded on demand: a platform a mountain |
| `words.js` | The scene "a sentence", loaded on demand: the filters said in words, the answers on the shore |
| `sky.js`, `skygl.js`, `skymarks.js` | The scene "sky", loaded on demand: the stars, the aurora, the names; its two WebGL drawings; the trails, the constellation and the glints over them |
| `home.js` | The rows under the first page's scene, for all the platforms or the one asked; the confetti, the roulette |
| `names.js` | How words find a name: as typed, apart, a slip away (`fits()`, `near()`). Stands alone |
| `search.js` | The search of every name, a game once; the arrows in a list |
| `myplatforms.js` | "My platforms": the ones the visitor plays on, kept in the browser, one choice in the platforms' list of every screen |
| `browse.js`, `controls.js` | The games of a platform, or of all, with all the filters (facets, sort, pages); the filters as a phone's panel, the "More" menu |
| `skybrowse.js` | What `browse.js` lists over every platform: the sky's games, a kind of filter read when it is needed; how picked values combine (`sift()`); the questions to start from (`IDEAS`) |
| `sheet.js`, `game.js` | A game's sheet: its bar, its head and its order (`renderSheet()`); one sheet a game, and one platform's side of it |
| `sheetparts.js` | The sheet's sections: figures, where to play, the rows of games, interest, traits, facts, standing, editions, links |
| `versions.js` | Which version to pick: the stores' facts side by side, and what the visitor marked. Stands alone, for `game.js` too |
| `editions.js` | Which edition to pick: what each has besides the game, side by side. Stands alone too |
| `bridge.js`, `bridgelist.js` | The game on the visitor's own Bridge: the address and the list it keeps, the link, the section; the page of the Bridge that sends the list |
| `land.js` | What is drawn when there is no picture, and the sky: the landscape, the cover with the game's name, the releases as stars, the interest curve |
| `facts.js`, `media.js`, `platforms.js`, `sheetnav.js` | What a sheet says (technical facts, trailer, distribution, score); its pictures and their colour, the screenshots' viewer; its platforms' dates and stores; its pager and back to top |
| `stats.js`, `skystats.js` | The figures, of a platform's file or of the sky's games with what is asked, loaded on demand; the second works them out, with no drawing |
| `links.js`, `storelink.js` | A store's link pasted in the search opens its game; which game an address or an id is |
| `calendar.js`, `ics.js` | The buttons that put a release in a calendar, or follow a platform's; the iCalendar file they save |
| `library.js` | The visitor's own games, in one document of the browser: hearts, lists, states, platforms, and when to speak of a copy. Stands alone, for `game.js` too |
| `readlist.js`, `bring.js` | A list brought in: what a file or a pasted text says, which games of Atlas those are; the dialog that shows it, and the copies saved |
| `devices.js`, `devicejoin.js` | The visitor's games on all their devices by way of their own Bridge, loaded on demand: the dialog and the talk with the Bridge's page; what each device changed, joined, with no drawing |
| `keeper.js`, `mygames.js` | The button on a sheet that says what a game is to the visitor; the parts of their place in the sky |
| `favs.js`, `favorites.js`, `favimage.js` | The heart, sharing and comparing; the favourites view with its lists; its picture, made on demand |
| `releases.js` | The releases, week by week, loaded on demand: the week asked, its days, the weeks around it |
| `play.js`, `quiz.js`, `quizcode.js` | The games to play, loaded on demand: the duel; the quiz, its clues and what is kept of it; its link and the day's games, with no drawing. The last stands alone |
| `gamepick.js` | The field that finds a game by its name, for the path and the quiz |
| `chrome.js` | Toasts, the phone's thin bar, the help dialog, the Ctrl+K palette |
| `path.js`, `pathfind.js` | From one game to another: the two pickers and the way drawn; the way itself, worked out over `x/paths.json`, with no drawing |
| `seriesfind.js`, `seriesnext.js` | A series found by its name; what a series is to the visitor (finished, next, where its stars stand). The second stands alone, for `series.js` too |
| `main.js` | The entry: loads every module, then `show()`; registers the service worker |

Order: the modules evaluate depth first from `main.js`, as written there, so a listener added at load keeps its place. A top-level statement that runs at load may use only what its module imports from a module that is already evaluated (`const x = f()` at the top of a module needs `f` from a module without a cycle back).

Tests: `tests/js/explore.test.mjs` runs the pure helpers (jsdom does not run module scripts, so `tests/js/load.mjs` joins the modules into one script in the browser's order); `tests/js/modules.test.mjs` links the real module graph in Node; `npm run smoke` opens the built site in Chromium.

### Views and addresses

`assets/explore/` (`show.js`, `router.js`) decides what is shown from the address:

- The first page and its places, for all the platforms or the one asked: `#all/home`, `#all/trending`, `#all/upcoming`, `#all/favorites`, with what is asked after them ("The sky", below). `#<platform>` and `#<platform>/trending` are read as `#all/home?platform=<platform>`, `#all/trending?platform=<platform>`, and written so.
- The search by name: `#<platform>/search/<words>`, or `#all/search/<words>` for every platform.
- The way from one game to another: `#all/path?from=<game>&to=<game>`, a game being its Wikidata item or `<platform>/<id>`.
- A game's sheet: `#<platform>/game/<id>`, or `#game/<Wikidata item>` for a game on several platforms.
- **Browse**: `#<platform>/browse?genres=…&tags=…&length=…&years=<from>-<to>&sort=critics`. The genre, the length and the years are said as on the first page (`asked.js`), so that what is asked goes from one to the other. Over every platform it is `#all/browse?…`, with `platform=<id>`, `platform=<id>.<id>` for a few, or `family=<id>`.
- The releases: `#all/releases?week=<day>&…` ("Releases", below).
- The figures and the games to play: `#all/stats?…` and `#all/play?…`, with the same filters as `#all/browse?…` after them (`skyHref()`). One platform and nothing else is `#<platform>/stats`, the platform's own file. `#<platform>/play` is read as `#all/play?platform=<platform>`, and written so. `quiz=<code>` is a quiz ("Play", below).

Browse works like this:

- The facet sections come from `facets.json`, the games from `browse/<page>.json`, a page at a time (the first one, then the next when the list wants more, 50 games at a time).
- Every value picked narrows the list: a game must have all of them. Of the platforms, the lengths and the years, one of those picked is enough (`ANY`), and each of their values is counted as if it were the one picked.
- Over every platform (`#all/browse`, `skybrowse.js`) a game is one line, whatever its platforms, and all of them are there at once: no pages, exact counts. The kinds are the same; a platform's list goes there with its filters when the platform is let go, or when nothing is left. A game on several platforms leads there from its sheet's traits.
- With nothing picked, `#all/browse` offers a few questions to start from (`IDEAS`: a key of the texts, an icon, the filters).
- "My platforms" (`atlas-platforms` in `localStorage`: `{"schema": 1, "on": ["switch", …]}`): said once in the platforms' list, then one press on every screen that has it. The address names the platforms, so that a link shows the same to everyone. A higher `schema` reads as none and is never written over.
- The counts follow the loaded pages, shown as `≥ n` while some are not in yet.
- The sorts other than the best known cover what is loaded, until "Load every game".
- The facets' values are Wikidata's and the stores' words, not translated.

### One head for every screen

The first page, Browse, the search, Stats, Play, the path between two games, the favourites and the comparison have the same head: the scene of the look chosen, the four places, the search, the filters, and what the screen shows lit in the scene. On the first page the scene takes the whole height; on the others it is a band (`x-band` on `body`, `screens.css`) with the screen's title in the place of the count. A game's sheet has its own head.

- **A screen** gives three things: its line in `SCREENS` (`band.js`: a title, the filters it has, whether the sentence says what is asked), its view in `show.js`, and its count (`sayBand()`) once its list is drawn. The scene, the search, the filters, the bar at the foot of a phone and the looks come with it.
- **A filter** changes the screen it is on: another platform in Stats stays in Stats. What a screen cannot ask leads to the one that can: a family in Browse opens the first page with it. The search has all of them.
- **From the first page to all the filters**: a platform asked, the "Filters" button opens Browse with what is asked already.
- **The scene in a band** has no names nor years on it (`quiet()`), does not travel, and is read last, once the list is there; never when the visitor saves data. The sentence is there whole: its words are the filters.
- **On a phone** the band is its title over 40 px of scene, so that a game is on the first screen (the smoke test holds it, for the three looks).
- **A list's game** is one line everywhere (`.ks-row`, `sky.css`): cover, name, what is known, figure; in two columns where there is room. The button beside the sort turns it into a wall of covers (`.ks-wall`; `atlas-cards` in the browser).

### The sky

The first page of all the platforms (`#all/home`, or no address) opens on a sky where every star is a game: further right the newer, higher the better known, an aurora over the years many came out. The page is built with `x-sky` on `body` and its count in the heading, so it stands before any script.

- **The panel** (`skyhome.js`, `filterbar.js`) is what finds a game, and needs no scene: the search, the platform, the genre, the length, the years, and the list, best known first. The list is drawn from the first names page; the stars' file brings the filters; the scene is asked last. On a phone the scene is a strip of 40 % of the height at most, so that the first games are on the first screen (the smoke test holds it).
- **The address** keeps what is asked: `#all/home?q=<words>&platform=<id>&genre=<key>&length=<key>&years=<from>-<to>`; `family=<id>` in place of `platform` asks all of a family's platforms, and `platform` also takes the shops that have no folder (`epic`, `msstore`, `eaplay`). A sheet opened from the list or a star has the list in its pager, and the way back finds it as it was.
- **The search** reads the 13 names pages at the first letter (some 1.4 MB gzipped, kept); the best known answer at once. A search with no match tries the names a letter or two away (`near()`).
- **Moving about**: drag or a sideways wheel to travel, pinch or Ctrl+wheel to zoom, a press on the shore to go nearer; the arrows, `+`, `-` and `0` when the sky has the focus. The wheel alone scrolls the page. The years' button does the same without any gesture. On a phone a touched star shows its card, which opens the game.
- **The places** (`PLACES` in `router.js`; `skyplaces.js`): four parts of the same page, in a row of tabs over the count, and in the bottom bar of a phone. Going from one to the other keeps the platform and the genre, and moves the sky without loading it again.
  - `#all/home`, the whole sky.
  - `#all/trending`, **This week**: a trail under each game that rises, longer the more it is read. The list has the first of each series, then the others of those series.
  - `#all/upcoming`, **Coming soon**: the sky from today to a year ahead, the most awaited with a glint; the list by month, each game with the days left. Many games dated the same day (a quarter's last) are spread over the weeks before it in the drawing only.
  - `#all/favorites`, **My games**: the visitor's library (see "My games" below), up to 60 of them joined in order of release. `?in=<part>` shows a part of it: `fav`, `playing`, `owned`, `wanted`, `finished`, or `server`, the list the visitor's Bridge sent. A game the sky does not have is in the list. `?share=<code>` shows a list someone shared, with a button that adds it to one's own.
  - With a platform, "This week" and "Coming soon" are that platform's own (`x/on/<choice>.json`, `tools/sky.py`): what rises there may be far from the most risen of all, and a game out elsewhere for years is still to come there. `places.json` says how many each has (`on`), for the list of the platforms.
  - A search in a place looks among its games, and offers the same words in the whole sky.
- **What it costs**: a frame is drawn only while something moves; the aurora drifts some 15 times a second and stops with the pause button, off the screen, in a hidden tab, with reduced motion, and on a device that cannot keep up (which also gets fewer pixels, until the sky is opened again). Left alone for 20 seconds (`REST` in `sky.js`) it slows down and stands still; a finger, a scroll or a key starts it again. A game's drawn landscape rests after half a minute as well. Without WebGL the 2 500 best known are drawn as dots.
- **Its budget** (`tests/js/pace.mjs`, in `test.yml`'s `smoke` job, Chromium slowed six times and WebKit): what the first screen loads, what the scene keeps in memory, the script's work in a frame, the longest wait while loading, and no drawing at all when the sky is left alone, scrolled away or under a game's sheet. A change that goes over it fails the check; raise a figure only on purpose. Another scene is held to the same.
- **The looks** (`LOOKS` in `skylooks.js`): the button at the foot of the scene, at its head on a phone, opens the list of them. The one chosen is kept in the browser (`atlas-look`), the sky being the one that opens at first; the search, the filters, the place, the address and the list are the same under each, and only the module of the one chosen is loaded.
- **The mountains** (`peaks.js`): every platform is a mountain, as high at each year as it had games then.
  - The genre asked changes their shape. The heights go by a root of the number of games (`LOW`), or Steam alone would be seen, and the highest on screen takes the whole height: going nearer the old machines makes them grow. The number under a name is the platform's games.
  - A game counts at its first release, wherever that was, as in the sky: its date on each platform is not in `sky.json`.
  - Those drawn are the highest of each part of the years on screen, then the highest: 15, or 8 on a phone.
  - A press on a mountain asks for its platform, a second one or a press on the open sky for all of them.
  - The platform's best known games, and those of a search or of a place, are lights on the slopes, the better known the higher up.
  - One canvas, no WebGL. On a wide screen the mist is two elements moved by CSS, which wait while anything else moves and rest after `REST` as the aurora does; a phone has none, nor the mountains' image in the lake.
- **The sentence** (`words.js`): "I'm looking for a role-playing game from the 1990s on Steam." The underlined words are the filters: each opens the list its button opened, and the buttons are gone.
  - It is written for each language, never put together from words. `x_say_<place>` is the whole sentence (all, week, soon, mine, shared) with `{genre}`, `{years}`, `{platform}` and `{length}` in that language's order. What goes there is a phrase of its own: `x_say_g_<genre>` has the article and the case (German "einen Shooter", Russian "ролевую игру", Korean "RPG를"), `x_say_on…` the platform, `x_say_in…` the years, `x_say_len_<key>` the length, which brings its own comma or space and is nothing when none is asked. `[ ]` holds what is underlined.
  - **A new genre** needs its `x_say_g_<key>` in the 15 catalogs beside its name; `explore.test.mjs` fails without it.
  - The words are as large as they can be over the games of the shore, or in a phone's strip.
  - On a wide screen the best known answers stand on the shore; they are the list's first ones, so a screen reader and the keyboard skip them. A phone has the list right below instead.
  - Elements, no canvas: a word or a cover moves once when it changes, and nothing runs between two answers, so there is no pause button.
- **Another look** is a line in `LOOKS`, its texts, and a module with the same `openScene(stage, host)` (described at the head of `sky.js`), `close()` included. One over the years takes its clock and its travelling from `skytrip.js`. What a place asks of it beside the stars to light (`near`, `span`, `tall`, `trails`, `path`, `bright`) may be ignored. The data, the panel and the address are not its business. Its budget is the sky's: add it to the `pace` step of `test.yml`.
- The mountains and the lake are `assets/sky/night.webp` and `dawn.webp`, drawn by `tools/draw_shore.py` from boreale-site's landscape. The observatory is the project page's, its telescope turned to the star pointed at.
- The games with no date (some 2 900) are in the list and the count, not in the sky.

### First page

Under the sky are the platforms, then the doors: Browse, Releases, Stats, Play, the path and the series. With a platform asked, its own rows are there, and the doors lead to its screens:

- Rows of covers that scroll sideways: seen recently, trending, coming soon, the best known. Each has "See all n" toward its list.
- Coming soon is grouped by month, each game with how far away it is (`Intl.RelativeTimeFormat`).
- **More rows and close names** (`explore/` `homeView()`, `near()`, `favoritesView()`; `tools/site_data.py` `by_release()`):
  - "Just out": `lists.json` `recent`, the games out in the last 60 days, the page showing the last 14.
  - "My games, coming soon": the favorites and the wanted games found in the coming-soon list.
  - "On this day", asked after the page is up: `x/<platform>/days.json`, the 4 best known games released that day of the year before this year (Steam 69 kB, 28 kB gzipped).
  - A search with no match offers the names a slip away: every word within 1 or 2 letters of a word of the name (`x_near`).
- **Seen recently, help** (`explore/` `noteRecent()`, the `?` dialog):
  - The last 12 sheets opened are kept in this browser (`atlas-recent`), a row of the first page (`x_recent`).
  - `?` opens a dialog of the keys (`x_help_*`).
  - The screenshots' places shimmer until the pictures come.
  - From a list to a sheet, the picture pressed flies into the sheet's (View Transitions, `view-transition-name: game-pic`, only where the browser has them and motion is not reduced).
- **Since your last visit** (`atlas-visit`): per platform, the trending and just-out ids of the last day seen. The row holds those that are new since, so it is empty on a first visit.
- **Surprises** (`explore/` `confetti()`, `roulette()`):
  - A favorite out today gets a line above the rows and a burst of paper, once a day (`atlas-confetti`).
  - "A random game" draws like a wheel: names go by, slower and slower, then the sheet opens (straight there with reduced motion).
- **Where the explorer opens** (`explore/` `FIRST_VISIT`, `homeRows()`; `site_data.py` `all_lists()`):
  - An empty address opens the first page of **all the platforms** (`#all/home`), always, whatever was visited before. `x/all/lists.json` is written by the build when there are two platforms or more: the popular, trending, coming-soon and just-out lists of every platform in one. A game on several platforms appears once, on the better ranked platform's row, today's big platforms winning a tie. A row has its platform in front, and `explore/` puts it on the row as `row.p`.
  - No platform is kept in the browser any more: `atlas-platform` was, and is removed on the first visit after this change. That line of `explore/` goes after 2026-12-31.
  - The lists of one platform need one. From `#all/…` they show the one last looked at (`lastReal`, else the first of `FIRST_VISIT` the data has: Steam, Switch, PS5, Xbox, GOG).
  - `check_site.py` checks that every row of `x/all/lists.json` has a platform with a folder and is there once.

### Lists and rows

- **Rows, filters, keys** (`explore/` `row()`, `drawActive()`; `sky.css`, `screens.css`):
  - The values picked in Browse are chips above the list, except those the buttons of the head already say. Each is a link to the view without it (text `x_remove_filter`).
  - A value the data does not know says "No game found" rather than waiting for pages.
  - `/` goes to the search and Escape empties it.
- **Cards** (`explore/` `tile()`, `card()`; `explorer.css`):
  - A sheet's alike games and editions are cards with a picture.
  - A tile's picture is Steam's `header.jpg` by the app id (through `wsrv.nl`) for Steam games. The other platforms' rows end with the name of one (`site_data.py` `picture()`): `s<app>` Steam's header of the same game, by `links.json` or the game's own Steam app; `i<id>` IGDB's cover, its top kept; and in the three lists only `g<name>` GOG's own cover, whose names would make a page of the browse index half again as heavy. The sheets' alike games carry the short ones too. Else a cover drawn by the page.
  - **No sheet is fetched for a tile.** A shard of sheets is some 160 kB and a page of 50 games would touch dozens.
  - Measured on the 2026-11-07 data: the browse pages 12 % heavier for the Switch, Xbox and PlayStation 4, GOG's `lists.json` 16 to 41 kB. 161 of the Switch's 200 best known games have a picture, 175 of Xbox's, all of GOG's.
  - Texts `x_as_cards`, `x_as_list`: machine-translated, not proofread.
- **The games beside a game** (`explore/sheetparts.js` `coverRow()`; `tools/site_data.py` `shared_traits()`):
  - Three rows of covers, all the same size: its series (`family`, the game itself marked), the games alike (`similar`), its studio's others (`studio`). A name holds two lines, then is cut; its whole name is the link's tooltip. A game with no picture has the cover drawn with its name (`namedCover()`), a store's wide banner is laid across a ground of the page's colour.
  - Under an alike game's name, the first notion it shares with this one; how alike it is (`x_alike_pct`) and all they share are in the tooltip.
  - **A game is named once on a sheet** (`tools/alike.py`, `others()` in `site_data.py`; `tests/test_alike.py` has the names it must read right). The names without their edition's words are the key: an alike game is proposed once, as its best known entry with a picture. The game's own editions go to its `shelf`, the games of its series to `family`, and another series takes one place. Demos, soundtracks, extensions and tools are never proposed.
    - In doubt two entries stay two games. A figure or a word the rules do not know is never cut ("Quest 3 Gold Edition" is Quest 3's), "Bundle" alone may be several games, a VR version is a game. On a machine without a store today, only a remaster is told by its name. A remake by Wikidata (`sources/wikidata/remakes.json`) is a game, in the series of the first. An edition is never one of a game out five years or more after it.
    - The rows name a game without its edition's words; the `shelf` keeps the whole names.
    - `studio` is the studio's others, `[id, name, picture]`, the row "From the same studio" (`x_studio`).
  - The notions the two games share come the rarest first, three at most. The build adds them to each alike row as `"<letter>:<key>"`, in `[id, name, similarity, picture, shared]`, the empty tail left out. Sheets are 8 to 13 % heavier: Switch 7.0 to 7.6 MB, Steam 69 to 77 MB, `u/` 23 to 26 MB.
  - On a phone, the long rows of cards (alike games, best rated, gems) scroll sideways.
  - On a fine pointer that hovers, a card leans toward the pointer and catches a glint (custom properties `--rx --ry --mx --my` set by script, none with reduced motion).
- **Similar games by what they are** (`tools/nearby.py`): a well-known game's twelve places in `similar.json` go to its series and its studio, which have rows of their own, so that nothing was left of the row. It is filled up to `FILLED` with the games that share the most notions, the rare ones weighing the most, among the best known. A game little is known of gets none rather than a guess.
- **The whole series on a sheet**: the row's title leads to the series' page, with how many of its games the visitor has finished, and a mark on the covers of those that are theirs.
- **Interest** (`views` on a platform's sheet, from `tools/trends.py`'s `curves()`):
  - For the 400 best known Switch and Steam games, a curve of the Wikipedia views a week over the last 13 weeks (the pages of all 8 languages added up, from `sources/wikipedia/daily.json`).
  - It is drawn as an SVG with a text for screen readers.
  - A game read fewer than 100 times in all, or with less than 4 weeks of views, has none.
  - Under the curve, **this week's rise** (`rise`, from the platform's `trending.json`, `risen()` in `sheetparts.js`) says why a game is trending: how much more it is read than in a usual week, what the calendar says of that time (it came out, a game of its series did, an anniversary), the languages the rise comes from, its busiest day and how much more it is visited on IGDB. The words (`x_rise_*`) state facts beside the rise and never call them its cause. It shows only when `trending.json` and `popular.json` are of the same day.

### Search

- **Comfort** (`explore/` `placeholders()`):
  - The field is the first page's. There it narrows the list at each letter; on another screen its words open the search of the platform looked at, and one search is one step of the way back.
  - In a list, the arrows move from one game to the next (up and down by line, left and right too in cards). Up from the first goes back to the search.
  - A list being read shows grey **placeholders** after 150 ms.
  - A search or a Browse that finds nothing shows a box with the next step: clear filters, search every platform, browse with filters.
- **The search of every name** (`#all/search/<words>`, or `#<platform>/search/<words>` for one; `search.js`) is where a platform's screens and the project page's search lead, and the first page under its own list. A game has one line: its cover, its year, all its platforms, as on the first page.
  - It reads the sky's names (`x/sky/<page>.json`, already there after the first page) and `x/all/names.json` (`tools/named.py`), which has what the sky leaves out: some 14 000 games nothing ranks, and the other names a game goes by on a platform. Some 370 kB gzipped, in place of the 2.3 MB of every platform's `names.json`.
  - When it finds few games, it also asks for the names a platform keeps apart (Steam's `more.json`), without those that are already listed.
  - It has the first page's filters, said the same way in its address (`?genre=&length=&years=`, and `family=` or a shop's `platform=` after `#all`), and their lists count the games the words find. A game that is no star has no genre nor length: none is listed when one is asked.
  - `x/all/names.json` has its own `schema`; `tools/quality.py` refuses a game twice in it, or one the sky has.
- **How words find a name** (`names.js`, `keyOf()` of `core.js`), the same in the sky, the search and Ctrl+K over all the platforms: accents, case and signs do not count, "&" is "and", "VII" is "7". The very name comes first, then the names that start with the words, then those that have them, then those that have them apart ("moss gold", `worded()`). With none, the names a letter or two away.
- An edition is found by its name and opens its game. The line under the game says the edition or the other name it was found by, else how many editions it has (`besideText()`), and of a bundle how many games.
- **Ctrl+K** (`explore/` `openPalette()`): opens a box to jump to a view, a platform or a game: of the platform being looked at (`names.json`), or of all of them from their page, each game once with its year (the sky's names, `x/sky/<page>.json`, a page at a time until there are enough). 6 at most, the best known first. Arrows and Enter; Escape closes.

### Controls and lists

- **The filters** (`explore/` `filterbar.js`, `buildFacets()`, `browseUi()`; `screens.css`):
  - The head's buttons (platform, genre, length, years) open a list each in a dialog, a phone's from the bottom. The platforms are by family (`FAMILIES` in `tools/platforms.py`: PC, Nintendo, PlayStation, Xbox, Sega…), each with its game count and a box to find one. A family's name leads to all its games (`#all/home?family=<id>`), its platforms open under its chevron. Epic Games, the Microsoft Store on the PC and EA Play's games of the PC (`SHOPS`) have no folder: they lead to the first page, filtered.
  - A store whose list is not whole (`PARTIAL` in `tools/platforms.py`: Ubisoft Connect, Battle.net) says so: under its name in that dialog (`x_partial_short`) and at the head of its own first page (`x_partial`).
  - In Browse, the other **filters stand in a column** beside the games, sticky from 900px. A facet is a folded section (the first, Genres, is open) with the count of what is picked, its first 6 values, and a "See all n" with a box to find one when it has more than 8.
  - Under 900px the column is a panel rising from the bottom, opened by a "Filters · n" button and closed by its X, the scrim, Escape or "Show n games".
  - Above the games: the count, the values picked as chips (with "Clear filters"), the sort, the cards or rows toggle, and a menu (random game, save this view, load every game).
  - What the counts cover is small print under the list. How much was read is no longer shown.
  - The filters' counts already follow the other filters ticked, and values that would give nothing are greyed.
  - Under 900px, once the controls are scrolled away, a thin bar (`#x-mini`) keeps the platform, the search and the filters at hand. The first two take the page back to the top.
  - Texts `x_empty_*`, `x_plat_*`, `x_show_n`, `x_more_options`, `x_see_all`, `x_see_less`, `x_say_len_*`: machine-translated, not proofread.
- **Saved views** (`explore/`): "Save this view" names the browse view's filters and sort and keeps them in this browser (`localStorage` key `atlas-views`, 50 at most, a link each with a remove button). Nothing is sent anywhere, and without storage the button keeps nothing.
- **A row's figures** say what they are: under the name the year, the critics' average and the trend, in words; at the end the figure the list is sorted by.

### Sheets

#### The sheet

A game's sheet is the whole page (`x-game` on `body`): no site header, no controls. It is written for a phone first, in its own style sheet (`sheet.css`, classes `g-*`; `l-*`, `c-*` and `k-*` are the drawings').

- **The bar** (`.g-bar`) stays at the top: the way back to the list, the pager from 760px, and round buttons. On a phone everything but the heart waits behind "…" (search, which opens the Ctrl+K palette, compare, share). It is over the picture at first; once the head has gone under it, it takes a ground and the game's name (`.down`).
- **The head** (`.g-head`) is half the window's height: a wide picture that runs into the page, the cover, the name, then genre and date, studio, and the platform when there is one only.
  - The picture is Steam's `library_hero.jpg` by its fixed name, else a store's wide picture, else IGDB's artwork (`pictures()`, `headPicture()`). The first that loads wins.
  - **With none, a landscape is drawn** (`landscape()`): three ranges of mountains, pines and a sun, at night in the dark theme (stars and a slow aurora), at dawn in the light one. It comes from the game's id, so a game always has the same one. It is there from the first moment, so the head is never empty while a picture loads.
  - **The page takes the game's colour** (`--h`, `--c`, read by `tint()` from the wide picture, else the cover, else worked out from the id). The picture is asked at 32 x 18 through wsrv.nl with its CORS header, its pixels averaged with the vivid ones counting most.
  - The name has three sizes (`l`, `xl`) by its length; it is never cut by a hyphen of ours.
- **The players on the sheet of a console whose store Atlas has no reviews of** (the PlayStation's, the Switch's): Steam's share of good reviews for the same game and IGDB's rating (20 ratings or more) make one figure out of 100, with each source and its count under it. Steam weighs 2 × n / (n + 100) and IGDB n / (n + 30), as in the Atlas score. With one of the two only, that one is shown alone.
- **The order on a phone**: the figures (critics, players, renown), the screenshots, where to play, the visitor's Bridge, which version to pick, which edition to pick, the trailer, the text, the series, the games alike, the studio's, the interest, the traits, the facts, the standing, the bundles and the remakes, the links. `order` in `sheet.css` sets it. From 1000px, two columns: the game on the left, where to play and the facts on the right.
- **Where to play** (`whereToPlay()`, `smallSky()`): a small sky, a star a platform placed by its date, joined in order. It is drawn only when the releases are more than 60 days apart. Under it, a line a platform: its date, its reviews, Game Pass, Steam Deck, its store. When the versions are compared (below), its reviews, subscriptions and Steam Deck are said there only. PlayStation 4 and 5 with the same date and score are one line.
  - Wikidata gives one first date for every machine when it names none, so a date **before the platform's launch** is left off (`LAUNCH`).
  - The platform's name leads to what it says of the game (`?p=`, below).
- **Which version to pick** (`explore/versions.js`, `versions.css`, the section `.vs`), on a game two stores at least say something of, on its sheet and on its page (`g/<item>/`, where `game.js` puts it in the place of a plain list in English):
  - A column a version, a line a thing that tells them apart: the players' reviews, texts and voices in the visitor's language, several on one screen, online, on a handheld, macOS, Linux, in a subscription, cloud saves, cross-platform play, achievements. What they all have is a sentence under the table.
  - **A line's name is a button**: it marks what matters to the visitor. The versions that have the most of it come first, tinted, with how many they have ("2/3"), and a sentence above says which. Nothing is put forward before something is marked, and a tie is said as one.
  - The marks hold for every game. They are kept in `localStorage` (`atlas-picks`: `{"schema": 1, "picks": ["texts", …]}`), sent nowhere. A higher `schema` reads as none and is never written over; an unknown field stays.
  - **Three answers**: ✓, – ("No, or not listed by the store") and ? ("Unknown to Atlas"). A store's silence is a – only on what it lists for its other games (`LISTED`): the Microsoft Store often leaves out achievements and cloud saves, and the Switch's languages are the American shop's, so both are a ?.
  - A version nothing is known of but its date (PlayStation, Switch 2) is named under the table, not in it. The Microsoft Store's entry speaks for the Xbox consoles. When one version alone is known, "Where to play" says there is nothing to compare it with (`x_vs_few`).
  - The critics' average is the game's on all its machines, so it is no line, and the notes say so.
  - The facts are those of `g/<item>.json`: `facts()` in `game_pages.py`, `factsOf()` in `versions.js` for the sheet. Both are held to the cases of `tests/versions.json`.
  - From four versions on, a phone has each thing's name on a line of its own and the answers under it (`.many`).
  - Texts `x_vs_*`: machine-translated in the languages other than English and French, not proofread.
- **Which edition to pick** (`explore/editions.js`, the section `.vs.eds`, in the look of the versions and right after them), on a game's sheet, on its editions' own (theirs marked) and on its page:
  - Only what a store says. A column an edition, a line a thing (a DLC, an artbook) that some have and others have not, the most shared first. What they all have is a sentence under the table, and a column is tinted when it has everything the others have. A – is "No, or not listed by the store", as for the versions.
  - A table is one store's, since two stores do not name things alike. It is there when that store tells the content of two editions that differ. A list as long as `relations.py` keeps (40) may be cut, so no edition is then said to have it all.
  - The other editions are a list under "Other editions": their stores, dates and reviews, and what they add where it is known. Nothing is said of the content of an edition whose store says nothing of it.
  - 8 lines, then a button. From three editions on, a phone has each thing's name on a line of its own (`.many`).
  - A bundle's sheet has the covers of its games; a game's says the bundles it is in, the game it was made anew from and its remakes, in the facts' column on a computer.
  - `tools/shelf.py` makes it all, for the sheets (`shelf`), `g/<item>.json` and the lists. An edition's name there is the product's without the game's ("Deluxe Edition").
  - Texts `x_ed_*`: machine-translated in the languages other than English and French, not proofread.
- **The game on one's own Bridge** (`onMyBridge()` in `bridge.js`, the section `.bridge`), on a game the Switch has:
  - Whoever has given no address sees one folded line under "Where to play", nothing else. It opens on what a Bridge is, a link to the Bridge's guide on sending a game (`_guide`, `send_guide()` in `build_site.py`; the home page's questions have it too) and a field for its address.
  - With an address, a button opens `https://<server>/.well-known/lantern-title?platform=switch&title_id=ID[,ID…]` in a new tab ([Lantern spec](https://github.com/boreale-labs/lantern) § 24.1), and the server's name is said beside it. The visitor signs in there, then sends the game to one of their consoles, asks for it or adds it to their wishes. An older Bridge answers "not found": the form says to update it.
  - The ids are the game's own, eight at most: the sheet's first, then those of its other regions (`regions`, which `site_data.py` puts on the `switch` entry from `links.json`), never an edition's.
  - The address is typed by the visitor and comes from nowhere else, never a link or a file: a trapped link could lead to a false server. `https://` only, with no name or password; only its origin is kept (`bridgeAddress()`).
  - It is kept in `localStorage` (`atlas-bridges`: `{"schema": 1, "bridges": [{"url": "https://…"}]}`), a list for the day there are several: each has its button. A higher `schema` reads as none and is never written over; an unknown field stays. "Forget this address" takes it away.
  - "See which games I already have" (`askList()` in `bridgelist.js`) opens `https://<server>/.well-known/lantern-share?platform=switch&origin=…&state=…` (spec § 24.2), the only window here that keeps its opener. The visitor signs in there and presses a button, and the page sends this one the list of their games' ids in one message, then closes.
    - `listFrom()` takes only the message of that window, from that server, with that `state`; one wrong id and the whole of it is dropped. It stops listening after the first it takes.
    - The list is kept with the address (`"games": {"day": "2026-12-24", "ids": […], "complete": true}`). The sheet of a game that is in it says "Already on your server", by any of its regions' ids, above the day of the list and how many games it has. It is a memory: a game that is not in it gets no word, since the server may have it by now or hide it.
    - "Update" asks again, "Erase the list" takes it away and keeps the address. Another address, or none, takes the list away too, and what was shared of the visitor's own games ("My games").
    - A window closed without a message is no error: the visitor changed their mind. Atlas cannot know why a page did not send (a Bridge that is off, older than this page, or whose owner does not share with Atlas), so what to look at is said while it is open, and goes with it.
  - Atlas asks the Bridge nothing (no `fetch`, no frame; the Content-Security-Policy is unchanged) and learns nothing back. The address is in no address of the site and no figure of the audience, and the link says not where it comes from (`noreferrer`).
  - Texts `x_bridge_*`: machine-translated in the languages other than English and French, not proofread.
- **Screenshots** slide sideways. One opens in a `<dialog>`: its place among them ("3 / 6"), and the next one fetched ahead (`openViewer()`). Arrows, Escape, swipe; the large picture is fetched only then. A middle or Ctrl click still opens it in a tab.
- **The interest curve** reads the week under the pointer (`x_read_week`, `x_views_ago`), and folds the languages where the game is read.
- **What moves**: the picture settles, the name comes up, the sky is joined star by star and the curve drawn once they are looked at, the picture leaves slower than the page. All of it is under `prefers-reduced-motion: no-preference`.
- **A game that is not there** (`noSheet()`) has the same page: a landscape, and the way back.
- No new request host: all through `wsrv.nl`.
- Texts `x_where`, `x_same_series`, `x_studio`, `x_first_out`, `x_also`, `x_traits`, `x_figures`, `x_id`, `x_pooled`, `x_read_week`: machine-translated in the languages other than English and French, not proofread.
- **The content of a sheet**:
  - A long list of facts folds after a few behind "See all n".
  - The interest curve marks its peak and its latest week, and reads the week under the pointer (`x_views_peak`, `x_views_ago`).
  - The links are named for what they are ("Wikidata", "Trailer" `x_trailer`).
  - The release timeline appears only when the dates are more than 14 days apart (the tiles already say "+1 day").
- **Editions** (`tools/editions.py` `by_name()`, `tools/site_data.py` `edition_map()`, `alike()`):
  - A game's other editions ("X - Gold Edition", "X Deluxe") are one game with it. A season pass goes with its game too, but is no edition on its sheet.
  - Titledb's mapping (the Switch) and, on the platforms of today's stores (`MODERN`), a name that is another's plus edition words from a company they share (a developer or a publisher), give `edition -> game`.
  - What the store says of its packs (`platforms/<id>/relations.json`, `by_store()`) goes before the names: its editions are added, whatever their name ("Olympus Edition"), and a pack of several games is no edition even when its name looks like one. A bundle keeps its whole name on a sheet, so it is not taken for a game in it.
  - Two entries of one name with two different Wikidata items stay two games, even when the store ties them.
  - A remake by Wikidata, a "Bundle" with no other word, and an edition out five years or more before the game are left apart.
  - The game is the one with no edition word in its name. A plain name is never an edition (two "Resident Evil 4" are two games). An edition with no such game stays apart.
  - Editions are out of the lists, the browse view, the figures, the alike lists (an edition becomes its game, the game itself and its own editions are dropped, once each) and the series strip.
  - A demo, a prologue or a soundtrack is out of them too, on its game's side where the platform has the game (`companions()`), and so is what is no game (`is_game()` in `tools/alike.py`: a season pass, a toolkit). The search still finds them. A prologue whose game is not there is a game.
  - A Microsoft Store name loses what it says of the machine ("(Xbox Series X|S)", "for Windows 10"), but where two games would then have one name (`off_machine()`).
  - A game is at least as well known as the best known edition its store ties to it (`lifted()`): Wikipedia's readers may be counted on the edition's entry.
  - The game's sheet compares them ("Which edition to pick", above). An edition's sheet says it is one (`edition_of`) and is not part of the sheet of all platforms.
  - Steam is the least covered: 25 here, since its editions often come from another publisher. Real DLC is not in the data.
- **Entry points** (`explore/`): each genre, theme, mode, perspective, style, mood, gameplay, content, access, series, developer and publisher chip on a sheet links to the sheet's platform browse view, filtered by it (`#<platform>/browse?developers=<value>`). That is a studio's, a series' or a genre's page. A value too rare for the platform's facets (`FACET_MIN`) shows no game there. A search across all platforms at once is not done: each platform has its own list of names.
- **Counts and standing** (`explore/` `distribution()`):
  - Each notion's chip says how many games of the platform have it (`x/<platform>/facets.json`, the browse view's own, asked after the sheet is drawn; `x_trait_count` as its tooltip).
  - A small histogram puts the score among the platform's: the 101 cut points of `stats.json`'s `renown.q`, in bands of 5, one line for the game. It is linear, because the skew (most games are little known) is the point. The sentence under it is its text.
  - New texts: `x_trait_count`, `x_dist_title`, `x_dist_help`. Machine-translated, not proofread.
- **Where it is read** (`tools/site_data.py` `reach_of()`, from `platforms/<platform>/reach.json`; `explore/`):
  - A sheet's `reach` is `[[language, percent], …]`: its six first languages by share of its Wikipedia pages' views. It is drawn as bars, with the visitor's own language marked.
  - The shares say where a game is read, not a rank among a language's games (the data has none).
  - Each language also has its **rank** among the platform's best known games read in it ("No. 3 of 310": `reach.json`'s `ranks` and `counts`).
  - When it differs much, a **ratio**: ▲ ×1.6 is its share of the game's views against the language's share of all of them (`base`); ▼ ×0.7 is below. The game is read more or less there than games are. That is how "more popular in French than in English" shows.
- **What Wikidata says** (`tools/wdfacts.py`, from `sources/wikidata/facts-*.json`):
  - Background: where and when it is set (P840 and P2408); the work it is based on (P144); the copies sold (P2664), the most any source says and only when believable. It appears in a "Background" section.
  - A game's official site; age ratings (the stores' first, Wikidata's for the systems they do not give).
  - Director, composer and screenwriter (three at most each); engine; PCGamingWiki page; trailers on YouTube (three at most).
  - The sheet draws them as *Credits*, *Engine* and *Links*. The links are outgoing (`noreferrer`).
  - No player is embedded, so the visitor does not contact YouTube until they click. The trailer is covered under "Privacy and the trailer".
  - One query for each property or group, so a failed one costs only its own file. The facts are the game's, the same on each platform (`wd`, once on a sheet of all its platforms).
- **About** (`wd.about`, from `tools/extracts.py`): the first few hundred characters of the game's Wikipedia page (Wikipedia's summary service), in the visitor's language when it is English or French, else English. It is Wikipedia's text, CC BY-SA 4.0: the sheet says so and links the page. It is the only description on a sheet: the stores' are not kept.
- **Awards** (`wd.awards`, from Wikidata's P166 through `tools/wdfacts.py`'s `awards_query()`): the awards a game won whose name says game of the year or best game, the newest first, 6 at most, with their year when Wikidata gives it. The query chooses the awards by name before joining anything, which is what makes it light enough (the earlier try over every award was too heavy). It was written without access to the service: see "Not tried yet".
- **Technical details** (`tools/tech.py`, from the stores' own sources in `sources/`, which `site_data.py` reads: `steam-store/apps`, `gog/catalog`, `msstore/products`):
  - Where a game runs; the Steam Deck's verdict; the most players (Microsoft).
  - What it offers: achievements, cloud saves, controller support, cross-play, Play Anywhere, 4K, HDR, 60 fps…
  - Its accessibility options: Steam's categories 13 and 64 to 79 (`STEAM_ACCESS`). The page's words are Steam's own, in its 14 languages, written once into the catalogs (`x_access_*`). Categories 80 to 82 have no words in Steam's list yet.
  - Its languages and voices: Steam's language numbers as BCP 47 codes, the Switch's two `zh` as `zh-Hans` and `zh-Hant`. The page writes their names with `Intl.DisplayNames`, puts the visitor's own language first and marks it (`ownLanguage()`, the same rule as `tech.matches()`).
  - Its age ratings (PEGI, ESRB, USK, CERO).
  - The *names* of its pictures (`img`: `h` horizontal, `v` vertical, `t` thumbnail, `s` screenshots), which the page does not draw yet.
  - Each store's words become one set (Steam's category numbers, GOG's slugs, Microsoft's capability names). A key is left out when the store says nothing. The sheet of a game on several platforms keeps each one's.
  - On a sheet of all its platforms, the first row is "On PC", with the PC's systems only. "Runs on Windows" read as if the consoles were out.
- **Figures** (`#<platform>/stats`; `site_data.py` `stats()`, `explore/` `statsView()`; `explorer.css`):
  - Condensed at the build into `x/<platform>/stats.json` (some 3 kB) and `x/stats.json` (every platform's headline figures, 1.5 kB). The page reads two small files.
  - Content: the named games; the critics' average and median and their spread in tens; the share with a critics' score; the renown's average and its 101 quantiles; the releases of the last 30 years with their critics' average; the 12 most common genres; studios and publishers (3 rated games at least) with theirs; the modes; the best rated (the best known quarter's, by renown: a score from a handful of critics is noise among the unknown); the hidden gems (85 or more, renown between its first quartile and its median).
  - Drawn in one hue, Boréale's ice, one measure a chart: headline numbers that count up, columns with a tooltip and a table under them (`<details>`), horizontal bars that link to the browse view filtered, cards.
  - A sheet says where its game stands on its best known platform (`x_rank`, from the quantiles; `x_vs_above`/`x_vs_below`, against the critics' average), asked after the sheet is drawn.
  - 22 texts (`x_stats`, `x_st_*`, `x_rank`, `x_vs_*`): machine-translated, not proofread.
- **Figures of all the games** (`#all/stats?…`; `skystats.js`): the same page over the sky's games, with every filter Browse has.
  - Nothing is made for it at the build: the browser counts over what Browse reads. A part is drawn, and its files read, when the visitor comes near it.
  - Every bar leads to its games in Browse, with what was asked; "Figures of these games" and "Play with these games" in Browse's "More" menu lead back.
  - *What set each decade apart* (`eras()`): the genres that had a larger share of a decade's games than of all the years', a game in twenty at least, for decades of 40 games or more. Not shown when a genre or years are asked.
  - The sky's files name the 300 most common studios and publishers only: one is listed when it has more games than the last of those has in all, so that no larger one can be missing.
- **Timeline and map on the stats page** (`explore/` `statsView()`; `tools/site_data.py` `stats()`; `explorer.css`, "The stats page: a timeline"):
  - `x/<platform>/stats.json` gains `by_year`: for each of the latest 30 years, its 3 best known games, `[id, name, renown, picture]`. About 3 kB.
  - It is drawn as a track to scroll sideways, a column a year, newest first (`x_st_timeline`).
  - The most common genres are also drawn as a map of bubbles, whose area follows their number of games. Each opens the genre in Browse (`x_st_map`).
  - New texts: machine-translated, not proofread.
- **A sheet of several platforms stands among all of them, 2026-11-11** (`explore/` `renderSheet()`, `distribution()`; `tools/site_data.py` `overall()`, `x/all/stats.json`):
  - "Better known than N % of all games", the critics' gap and the chart compare with **every game of every platform, each once**. A game's renown is the best of its platforms, its critics' score their mean, not the platform where it is best known.
  - A game on one platform stands among its platform's (`x/<platform>/stats.json`).
  - Its renown line is the best of its platforms. The mean of them was pulled down by a platform where it is little known.
  - "Release" and the year under the title skip a date from before the platform existed.
- **One sheet a game, 2026-11-11** (`explore/` `game()`, `renderSheet()`):
  - A game on several platforms has one sheet, `#game/<Wikidata item>`. The address of one of its platforms' (`#switch/game/<id>`, a list's row) goes to it (replaced).
  - No page of a platform alone is reachable: `?alone` is gone.
  - What was only on those pages is on the sheet: the technical sheet (where it runs, Steam Deck, players, features, accessibility, ages, languages and voices of all the platforms together), the Steam figures, where the game stands among its best platform's games, and the traits' counts.
  - What stays a platform's own is on its line of "Where to play": reviews, release, Game Pass, Steam Deck, store; and what its store says of it is compared with the others under "Which version to pick".
  - A game with no link to another platform has the sheet of its platform, as before (`m.unified` empty).
  - The browse lists stay a platform's: a row opens the game's sheet.
- **A sheet's views** (`explore/` `unified()`, `renderSheet()` `views`): on a game of several platforms, each platform's name under "Where to play" passes from the game as a whole to what that platform says of it (`#game/<item>?p=<platform>`): its own reviews, its trend, its release, its languages and options, its standing among its platform's games. It is the same sheet drawn with that platform's entry alone: no other page. The address is replaced (the way back leaves the sheet in one step) and the scroll kept. It is a link all the same (new tab, sharing).
- **The game's sheet and a platform's** (`explore/` `renderSheet()` `multi`, `atlasScore()`, `recipe()`):
  - A game on several platforms has a sheet of the whole (`#game/<Wikidata item>`). It holds what they share (pictures, traits, text, team, links, the releases) and what is worked out across them: an **Atlas score**, the stores' reviews pooled, how many platforms, the renown on average.
  - **Atlas score** = the mean of four signals, each 0 to 100, weighted then renormalised over those that exist (at least one of the first three is needed):
    - critics, 35 % (mean of the platforms' scores);
    - store reviews, 30 % × n / (n + 100) (positive shares pooled by review count, pulled toward 70 as if 40 reviews at 70 had been added);
    - players, 15 % × n / (n + 30) (IGDB's rating from 20 ratings, 30 at 70 added);
    - reach, 20 % (square root of the best renown, back on 100).
  - The sheet shows the table. It is worked out in the browser from the sheet's own figures, so a list cannot sort on it yet.
  - New texts: `x_atlas_score`, `x_atlas_help`, `x_atlas_how`, `x_atlas_note`, `x_sig_store`, `x_sig_reach`, `x_signal`, `x_value`, `x_weight`, `x_score_avg`, `x_global_sheet`. Machine-translated, not proofread.
- **Share and cards**: a round button beside the heart (`share()`, `x_share`, `x_link_copied`, the Lucide `share-2` icon) opens the system's sheet where there is one, and else copies the address. The address is the game's page (`g/<Wikidata item>/`) when it has one: a link to it shows its cover and its name wherever it is pasted.
- **Sheet compare and favorites** (see "Favorites, compare and shared lists" below): a heart on a sheet keeps the game in favorites; a compare button sits among the round ones.
- **More on a sheet** (`explore/` `pager()`, `heart()`, `favoritesView()`, `compareView()`; `tools/site_data.py` `families()`):
  - The build adds `family` to the sheet of a game whose series has other named games (`[series, [[id, name, release, picture], …]]`, on a sheet of several platforms with the row's kind in front: the 12 out nearest to it, the game itself among them). None for a "series" of more than 30 games: on Steam those are publishers' and stores' labels.
  - Texts `x_prev`, `x_next`: machine-translated, not proofread.
- **Pager** (`explore/` `pager()`): a row clicked in a list remembers the list in `sessionStorage` (`atlas-trail`: its address, scroll, how many rows, its games in order, 400 at most). The sheet shows `‹ n / N ›`, and the left and right arrows step through it. The back link brings the list back scrolled and as long as it was.
- **Pictures on the sheet**: see "Pictures" below.

#### The sheet's chrome on a phone and at the top

- **A phone's chrome** (`explorer.css`, "The explorer on a phone"; `explore/` `toTopBtn`): under 700px the page header is one slim row on the explorer's pages. The lede under the title goes, and so does the page's nav: the bar at the foot is the explorer's, the logo leads home and the footer lists the pages. The nav of the other pages keeps its sideways scroll, with a fade at the edge where more is hidden.
- A round arrow (`.totop`, text `x_to_top`, machine-translated, not proofread, in the 15 languages) appears above the bottom bar once a screen has been scrolled, and goes back to the top (not animated with reduced motion). It is hidden from 700px.
- **Help and folds**: Browse's facet menus fold under one "Filters" summary that counts the values picked. They are open on a wide screen and folded on a phone at first.

### My games

What the visitor owns, plays, has finished or wants, in this browser (`library.js`; the document and the file are described in `docs/data-files.md`, "A visitor's library"). No account, and nothing goes to Atlas. The list leaves the browser in one case, when the visitor shares it with their own Bridge ("My devices", below); the page says which it is (`keptNote()` in `bridge.js`).

- **On a sheet** (`keeper.js`): one button under the title opens the four states and the platforms the game is owned on. Those platforms are marked "yours" in "Which version?" (`versions.js`), on the sheet and on the game's page.
- **Bringing a list** (`readlist.js`, `bring.js`): a file chosen, or dropped anywhere on the place, or a pasted text. It is read in the page. A copy saved here, what Steam (`dynamicstore/userdata`) and GOG (`user/data/games`) say of the account signed in there, an export of Pulka or of PlayGuard, any CSV or JSON with a column of names, or lines of links, numbers and names.
  - The numbers go through `x/ids/<store>.json`, so a list of thousands asks for a file a store. The names are compared whole, without marks or signs; a game found by its name alone is shown to be checked before it is added, and what Atlas has not is listed.
  - A list joins the library and never undoes it: a state only moves forward (wanted, owned, playing, finished).
  - The two store pages are not documented by the stores. If one changes its answer, `ofJson()` is where it is read.
- **A copy**: a browser may erase what a site keeps, and Safari does after seven days of use without a visit. The place offers to save a file when many changes are in none (8 on Safari, 25 elsewhere), not on the day a list was brought, and not for a fortnight after "Later" or after sharing with the visitor's Bridge. `navigator.storage.persist()` is asked where it asks the visitor nothing.
- **My devices** (`devices.js`, on demand): the visitor's own Bridge keeps the list in their account there, for their other devices. A page of the Bridge, `/account/site-list/open` ([its contract](https://github.com/boreale-labs/lantern-bridge/blob/main/docs/site-lists.md)), opens on a press, and hands over what it keeps once the visitor signed in and confirmed. The two lists are joined here, the Bridge keeps the result, and this device takes it when the Bridge says it is done.
  - Nothing goes by itself: a press here and one on the Bridge, each time. The messages go to the Bridge's origin alone, by the opened window; there is no `fetch`, and the audience's figures have nothing of it.
  - **Both devices changed the list** (`joinDevices()` in `devicejoin.js`): the version agreed last (`token`) and what the list was then are kept with the Bridge's address (`atlas-bridges`, `mine`). While the Bridge knows that version, what each side changed since is told apart, a field at a time: a game taken off goes, unless the other side changed it since; of two states the later one is kept. Without that version (first time, another account, a list erased on the Bridge), or when this browser has no game left, games are only added.
  - Another device writing at the same moment makes the Bridge ask again: the lists are joined anew. What is changed here while the page is open is kept too.
  - A Bridge that is off, too old for the page (it answers "not found") or not sharing with Atlas cannot be told apart from here: what to look at is said while the page is open (`x_bridge_wait`). A page closed before the end changes nothing. A list of a newer `schema` is left alone, and the visitor is told.
  - Another address, or none, forgets what was agreed. When the browser has no room for it, only the day and the version are kept, and the next time games are only added.
  - Texts `x_dev_*`: machine-translated in the languages other than English and French, not proofread.
- **On my server** is the list of `bridgelist.js`, shown as a part and never copied into the library.
- Texts `x_lib_*`, `x_mine_*`: machine-translated, not proofread.

### Favorites, compare and shared lists

- **Favorites**: a heart on a sheet adds or removes the game; it is a mark of the library, below. `#<platform>/favorites` lists them.
- **Lists and the comparison** (`explore/` `favoritesView()`, `compareView()`):
  - The favorites page has tabs: the first list, and up to 12 of the visitor's own (names of 24 letters at most, this browser only).
  - A favorite carries the name of its list (`l`, none for the first). A menu on each row moves it. Deleting a list sends its games back to the first.
  - Two or three games ticked open `#<platform>/compare?g=…`: a table, a game a column, the highest of each figure starred. In the comparison the cell with the highest figure, and the latest release, is tinted as well as starred (`td.win`).
  - New texts: `x_list_new`, `x_list_name`, `x_list_move`, `x_list_delete`. Machine-translated, not proofread.
- **Compare** (`localStorage`, `atlas-compare`, three at most, `<platform>/<id>` or `u/<Wikidata item>` and a name; this browser only): a compare button on a sheet (`comparer()`, `.cmp.fab`, the Lucide `git-compare-arrows` icon) adds or takes off the game, and shows how many are picked. From two, its message opens `#<platform>/compare?g=…`. The favorites page ticks the same games, and its boxes change that list. Texts `x_cmp_add`, `x_cmp_remove`, `x_cmp_added`, `x_cmp_removed`, `x_cmp_full`: machine-translated, not proofread.
- **Favorites: share as image**:
  - "Share as image": a canvas of 1080 x 1350 with the five latest favorites. Covers are read through wsrv.nl's CORS header where the store has one, else a colour from the name. It is handed to the system's share sheet where it takes files, else downloaded as a PNG. Nothing leaves the page.
  - Texts `x_fav_imported`, `x_fav_image*`: machine-translated, not proofread.
- **Shared lists** (`explore/` `listSharer()`, `skyView()`): "Share the list" puts the current list in the address (`#all/favorites?share=<base64url of [[key, name], …]>`, 60 games at most; nothing is sent anywhere). Whoever opens it sees the games in the sky and can add them to their own favorites. An address shared as `#<platform>/favorites?share=…` goes there. A code that is not a list shows nothing. Texts `x_since`, `x_fav_share`, `x_fav_shared`, `x_fav_shared_add`: machine-translated, not proofread.
- **Favorite out today** (`atlas-confetti`): see "A first page that stands out".
- **Interface feedback** (`explore/` `toast()`, `placeholders()`, the `.skip` link; `explorer.css`, "Interface"):
  - Adding or removing a favorite (the heart, or × on the favorites page) says so in a line at the foot of the window, with "Undo" (5 s; `x_fav_added`, `x_fav_removed`, `x_undo`). The heart pulses (not with reduced motion).
  - The stats and play pages hold their place with shimmering blocks while they load.
  - Focus is drawn in two tones (a white outline and a blue halo) so it reads on any picture.
  - "Skip to results" (`x_skip`) is the first stop of the explorer. It moves the focus to the status line, and does not touch the address, which is the router's.
  - New texts: machine-translated, not proofread.

### From one game to another

`#all/path` (`explore/path.js`, `path.css`) draws what leads from one game to another as a constellation of covers, each tie saying what it is: the same series, the same studio, or what the two share.

- `x/paths.json` (`tools/paths.py`, whose head describes the format) has the ties of the 20 000 best known games, some 460 kB gzipped, read on that page only. `check_site.py` holds it to the sky's games: each tie leads to a game that is there.
- The way is the lightest (`findWay()`): a series weighs the least, a studio the most, and a little-known game on the way counts more. "Another way" makes the ties already met heavier. A game outside the ties starts from those its sheet names.
- The address holds the two games, so that a way can be sent. "Two at random" picks among the best known. A sheet has a link that starts from its game.

### Releases

**Releases** (`#all/releases?week=<a day of it>&…`, `#x-releases`; `releases.js`, `releases.css`) is a week, day by day, with the platform, the genre and the length as filters. Without `week` it is this week, Monday to Sunday everywhere; a day outside the weeks held gives the nearest one.

- `x/releases.json` (`tools/releases.py`) has the 8 weeks before this one and the 8 after, some 25 kB gzipped, read when the screen opens. Past them, "Coming soon" goes on by month.
- **A day is a platform's own**, never the game's first one: a game out elsewhere since 2018 is there the week it reaches a new platform, and its line says "First released: 2018". Two stores a day apart are one release. A date known to the month alone is in no week.
- A day to come with over `CROWD` games on one platform is a store's placeholder, left out as in the calendars. Epic and EA Play are known by a link or a subscription: the filters have them, no line says a game came out there.
- The weeks over the days are the way from one to another, each as high as the root of its games, with what is asked applied. The platforms' list counts the week's own releases (`per`, `sayBand()`), not the platforms the games are on.
- The scene lights the week's games.

### Play

**Play** (`#all/play?…`, `#x-play`; `play.js`, `quiz.js`, `quiz.css`) is over the sky's games, with every filter Browse has.

- **The quiz** is five games, each to find from its clues: genres, year, platforms, studio, then the shape of its name, with other notions where one is not known (`cluesOf()`). Its cover is blurred, less at each clue. A game found at its first clue is worth 5 points, at its last 1. A wrong answer brings the next clue, and says what the two games share and which came out later (`hintsOf()`). The answer is picked with the path's field, among all the names.
  - With nothing asked it is **the day's**, the same for everyone: of the 400 best known games, those the day gives the lowest numbers (`dayRefs()`), so that a game which joins or leaves them changes nothing for the others. The day is UTC's. With filters, five of the games asked for, at random.
  - **A quiz is whole in its link** (`quizcode.js` describes the code: its schema, its day, its games, the sender's points). No account, no server: what follows the `#` is sent to no one, and the audience's count is told only that a quiz was begun, ended or shared. The link leads to `quiz/` (`quiz.html`, `assets/quiz.js`), a page in each language so that a message shows the quiz's title, which goes on to Play. The one who opens it has the score to beat, and is told at the end who did better.
  - A code of another schema, or cut short, reads as none: another quiz is there, and the page says so. A game Atlas no longer has is left out of both scores.
  - `atlas-quiz` in `localStorage`: `{"schema": 1, "streak", "last", "today": {"d", "code"}, "done": {"<code>": {"p", "k", "g"}}}`: the days in a row, the points of the 40 latest quizzes and where each was left. A higher `schema` reads as none and is never written over.
- **The duel** shows two of the 200 best known games asked for and keeps the choice (`atlas-duel`: per game its name, wins and duels, 200 games at most, this browser only). It builds a ranking of the ten best by win rate.
- Texts `x_play`, `x_duel*`, `x_quiz*`, `x_q_*`, `x_clue_*`, `quiz_*`: machine-translated, not proofread.

## Pictures

The names come from `tech.py`'s `img`. The explorer (`explore/`) draws:

- **A cover**: the first store that has a landscape picture (Steam's header, GOG's cover, the Microsoft Store's hero art); else a vertical one (GOG's or Microsoft's poster, else IGDB's cover, which the consoles' games have too).
  - `igdb_cover`: the name of the picture on IGDB's image service, asked with the other IGDB fields and only the name kept.
  - `igdb_art`: IGDB's first artwork, asked with it and drawn at `t_1080p`. It is the last picture asked for the head of a sheet whose games no store has a wide picture for.
- **Screenshots**: a strip of up to 6 (the first store that has some), each linking to a larger one in a new tab (`noreferrer`).
- **The visitor's browser asks only `wsrv.nl`**: an open source image cache and resize service in the European Union, which asks the store, sends WebP of 8 to 20 kB back, and sends nothing about the visitor on.
  - The Content-Security-Policy's `img-src` is `'self' data: https://wsrv.nl`.
  - The images carry `referrerpolicy="no-referrer"`; the screenshots `loading="lazy"`.
  - wsrv.nl sees the visitor's address and the picture's. boreale.dev's privacy notice (`privacy_atlas`) says so, and has to be live before this is. See "Not tried yet".
  - If wsrv.nl goes, the pictures are drawn covers again, and `weserv/images` (BSD) can be hosted.
- **No picture is copied** into this repository, the `data` branch or the site: the stores' terms do not say we may, and the stores' own servers serve them.
- Where a game has none, or one does not load, the page draws a cover itself (a colour from its name, its first genre's icon). Nothing is asked.
- A store whose pictures are not on the list in `STORE_PICTURES`, and the games neither the stores' sources nor IGDB cover, have the drawn cover.
- Texts and the cover logic for cards: see "Cards" above.

## The taxonomy and the names

- **One name for one thing** (`tools/taxonomy.py`): each source has its own words for a game's kind (Wikidata's "role-playing video game", the Microsoft Store's "Role-playing (RPG)", Steam's tag "RPG").
  - `site_data.py` ties them to one *notion* (114 of them, with the words the sources use for each; 564 words), whatever kind the source filed the game under. For example, Steam's tag "Singleplayer" is a mode, IGDB's theme "Action" a genre, and Steam's tag "Pixel Graphics" a visual style.
  - The notion kinds: *genres* (with their parents: a platformer is also an action game in the filters, though not on the sheet), *themes*, *modes*, *perspectives*, and what the players' tags say, in *styles* (visual), *moods*, *gameplay*, *content* and *access* (indie, free to play, early access).
  - A word followed by "video game" or "game" is the word without it.
  - Each notion has its name in every language (`x_<letter>_<key>`: g genres, t themes, m modes, p perspectives, y styles, o moods, h gameplay, c content, a access) and its icon (Lucide's, `site/icons/`, drawn from a sprite the explorer's page holds: `i-<letter>-<key>`, and `i-k-<kind>` for the kinds of facets).
  - What no notion names stays as the sources wrote it, tidied (a capital, no "video game").
  - Studios and publishers are one by their name without its legal words ("Nintendo Co., Ltd.", "NINTENDO" and "Nintendo"). Series and tags that differ only by case or signs are one, all in the spelling most games use.
  - Names lose the trademark signs and the stray spaces.
  - **To add a notion**: a line in `CONCEPTS` with its icon (copy it from Lucide into `site/icons/`) and its 15 names in the catalogs. `tests/test_taxonomy.py` checks all three.

## The header, the branding and the footer

- **The header**, as PlayGuard's: the home page's sections and the status as plain links, **Explore** lit by the aurora to the explorer, GitHub, then the languages. On a phone the links sit on a second row to scroll, Explore first.
- The header, the footer and the sky come from boreale-site (`Site.header()`, `Site.footer()`, `Site.sky()`, written by `build_site.py`). The home page has the aurora drawn by `chrome.js` behind its header and hero; the other pages a quieter sky.
- The name opens the menu of Boréale's sites (boreale-site's `Site.switcher()` and `sites.json`), a popover placed by its `boreale.js`.
- A link to another of them keeps the origin and carries `utm_source=atlas&utm_medium=nav` (`Site.links_out()`, over every page).
- Unlike Lantern's, it shows no versions: the build reads nothing from boreale.dev.
- **Branding**: the look is Boréale's (`branding/README.md` in boreale-labs/boreale), and so are the icons and the favicons in `assets/`. They come from `branding/atlas/`, copied by its `tools/sync_branding.py`: change them there. The night, the aurora once at the top, Sora, Figtree and JetBrains Mono are served with the site.
- What Boréale's sites share is [boreale-site](https://github.com/boreale-labs/boreale-site), the submodule `library/boreale-site`: the fonts; the marks (`marks/atlas.svg` is Atlas's: the frame in the aurora's colours, a folded map and the pole star in snow); `boreale.css` and `boreale.js` (the colours, the language menu and the menu of Boréale's sites); `chrome.css` and `chrome.js` (the page chrome: sky and aurora, header, sections, buttons, cards, band, footer); `lang.js`; `umami.js`; and the texts of the two menus. They are copied into `assets/` at the build (`boreale.copy_assets()`).
- `assets/social/` holds the picture of a shared link in each language. `tools/share_images.py` of `library/boreale-site` draws them from the built home pages: the scene, and the page's title. Draw them again when one of those changes (Playwright for Python, and the package `fonts-noto-cjk`): `python3 tools/build_site.py build && python3 library/boreale-site/tools/share_images.py build site/assets/social`.

## Privacy, security and the audience

- **Content-Security-Policy**: it allows nothing but the site itself.
  - No inline script (the explorer's texts are `application/json` data), no style attribute, no font or script from elsewhere.
  - The one address a page may send to is Umami's (`connect-src`).
  - The one frame it allows is YouTube's privacy-enhanced player (`frame-src https://www.youtube-nocookie.com`).
- **Privacy and the trailer** (`trailerPlayer()`, `.trailer`, texts `x_trailer_play`, `x_trailer_note`):
  - A sheet with a trailer (`wd.yt`) draws a button. Nothing is asked of YouTube until it is pressed.
  - Then a sandboxed frame plays the first trailer, in the main column right after the screenshots. The others stay links under Links.
  - The frame has `referrerpolicy="strict-origin"`: YouTube's player refuses to start without a referrer ("error 153"), so it is told the site's address, never the page's.
  - YouTube sees the visitor's address, and that the video plays from atlas.boreale.dev, at that moment. The note under the button says so, and boreale.dev's privacy notice (`privacy_atlas`) has to say it before this is live (maintainer's decision of 2026-11-13). See "Not tried yet".
- **The audience**, counted by Umami Cloud (<https://cloud.umami.is>):
  - `assets/umami.js` (boreale-site's copy) is its tracker, served with the site. It sends each page seen to `gateway.umami.is`, without cookie, and only from the site's own address (`SITE_URL`'s, not a local copy).
  - It is told a page's path and our links' UTM tags, never what follows `?` or `#` (`borealeSeen()`, in boreale-site's `umami.js`). `atlasSeen()` (`assets/site.js`), called after it, adds the explorer's screen (`#all/stats`) and, on a sheet, the game's public id (`#game/Q42`); never what follows them. `show.js` asks for a count at each screen, which the tracker does not see by itself.
  - What is done is counted by name (boreale-site's `docs/reference.md`, "What a visitor does"): the words searched for once the search is over, the filters and the sort, a quiz begun, ended and shared, a comparison, a path, a duel, a trailer, a calendar, a copy. Never sent: a link pasted in *Open a game*, a quiz's code or a guess, the visitor's own games and lists (not even that one was added), their Bridge's address, what they import (`data-audience="private"`).
  - Its site in Umami (boreale-site's `UMAMI_WEBSITE`) is Boréale's, shared with the other projects' sites. Umami's *Hostname* filter tells them apart.
  - The footer links to boreale.dev's privacy and legal notice, which says what it counts.

## Translations

- The page's texts are in fifteen languages (`i18n/`). The explorer's new texts are machine-translated and not proofread, in the 13 languages other than English and French, unless a line says otherwise.
- Every text marked "machine-translated, not proofread" above waits for a native reading before it is called done.

## Not tried yet

Things the build and the stores have not confirmed yet:

- **The head's fixed picture names** (`library_hero.jpg`, `logo.png`, Steam's convention for games that have them): not tried against the real stores.
- **IGDB's artwork field** (`igdb_art`, `artworks.image_id`): not tried against the real service until Monday's `build` (2026-12-07). If IGDB refuses the field, the batch fails, and the `igdb:` lines of the journal say so.
- **The awards query** (`awards_query()`): written without access to the service. The first `build` shows whether it answers.
- **The privacy notice** (`privacy_atlas`, boreale.dev): has to say that pictures come through wsrv.nl, and that the trailer plays from YouTube's player, before either is live.
- **The `atlas-platform` cleanup line** in `explore/`: goes after 2026-12-31.
