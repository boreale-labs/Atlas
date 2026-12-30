// The explorer's pure helpers: favourites read from the browser, the shared list in the address, the sort, the search.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { load } from "./load.mjs";

test("the script loads without an error and exposes its helpers", () => {
  const { api, errors } = load();
  assert.deepEqual(errors, []);
  assert.equal(typeof api.favs, "function");
});

test("favourites: absent, broken or not a list read as none", () => {
  assert.deepEqual(load().api.favs(), []);
  assert.deepEqual(load({ storage: { "atlas-favs": "{not json" } }).api.favs(), []);
  assert.deepEqual(load({ storage: { "atlas-favs": { k: "switch/1" } } }).api.favs(), []);
});

test("favourites: entries without a platform/id key are dropped, the old status and note too, unknown keys kept", () => {
  const { api } = load({ storage: { "atlas-favs": [
    { k: "switch/0100", name: "A", s: "playing", n: "note", l: "Later", extra: 1 },
    { k: "nokey", name: "B" },
    { name: "C" },
    null,
    { k: 5 },
  ] } });
  assert.deepEqual(api.favs(), [{ k: "switch/0100", name: "A", l: "Later", extra: 1, fav: 1 }]);
});

test("lists: names are unique strings of 24 characters at most, 12 at most", () => {
  const names = ["a", "a", "", 3, "x".repeat(25), ...Array.from({ length: 20 }, (_, i) => `l${i}`)];
  const got = load({ storage: { "atlas-lists": names } }).api.listNames();
  assert.equal(got.length, 12);
  assert.equal(got[0], "a");
  assert.ok(!got.includes("x".repeat(25)));
  assert.deepEqual(load({ storage: { "atlas-lists": "oops" } }).api.listNames(), []);
});

test("share: a list comes back as it went", () => {
  const { api } = load();
  const list = [{ k: "switch/0100", name: "Été d'Ōkami ★" }, { k: "steam/620", name: "" }, { k: "u/Q279446", name: "Portal" }];
  const code = api.encodeShare(list);
  assert.match(code, /^[A-Za-z0-9_-]+$/, "fit for an address: no +, / or =");
  assert.deepEqual(api.decodeShare(code), list);
});

test("share: what is no list gives none, without an error", () => {
  const { api } = load();
  for (const bad of ["", "%%%", "bm90IGpzb24", btoa("{}"), btoa("[1,2]"), btoa('"text"')]) assert.deepEqual(api.decodeShare(bad), [], bad);
});

test("share: keys of an unknown platform or a bad shape are left out, names cut, 60 at most", () => {
  const { api } = load({ platforms: ["switch", "steam"] });
  const raw = [["switch/1", "ok"], ["xbox/2", "not here"], ["steam/a b", "space"], ["steam", "no id"], ["u/Q1", 7], [5, "x"], ["switch/2", "n".repeat(300)]];
  const code = btoa(JSON.stringify(raw)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const got = api.decodeShare(code);
  assert.deepEqual(got.map((g) => g.k), ["switch/1", "u/Q1", "switch/2"]);
  assert.equal(got[1].name, "");
  assert.equal(got[2].name.length, 120);
  const many = Array.from({ length: 100 }, (_, i) => [`steam/${i}`, ""]);
  assert.equal(api.decodeShare(btoa(JSON.stringify(many))).length, 60);
});

test("sort: name, then the numeric columns, ties by row, popular as it comes", () => {
  const { api } = load();
  const b = { rows: [[0, "Zelda", 0, 5, 80, 2001, 70], [1, "alpha", 0, 9, 60, 1999, 90], [2, "Beta", 0, 9, 60, 2005, 50]] };
  const ids = [0, 1, 2];
  assert.deepEqual(api.sorted(b, ids, "popular"), [0, 1, 2]);
  assert.deepEqual(api.sorted(b, ids, "name"), [1, 2, 0]);
  assert.deepEqual(api.sorted(b, ids, "trending"), [1, 2, 0]);
  assert.deepEqual(api.sorted(b, ids, "critics"), [0, 1, 2]);
  assert.deepEqual(api.sorted(b, ids, "year"), [2, 0, 1]);
  assert.deepEqual(api.sorted(b, ids, "atlas"), [1, 0, 2]);
  assert.deepEqual(ids, [0, 1, 2], "the ids given are not reordered in place");
});

test("search: fold, within and near", () => {
  const { api } = load();
  assert.equal(api.fold("Pokémon Ōkami"), "pokemon okami");
  assert.ok(api.within("portal", "portel", 1));
  assert.ok(!api.within("portal", "pxrtel", 1));
  assert.ok(!api.within("abcdefgh", "a", 2), "lengths too far apart");
  assert.ok(api.near("portel", "Portal 2"));
  assert.ok(api.near("zelda breth", "The Legend of Zelda: Breath of the Wild"));
  assert.ok(!api.near("abc", "abd"), "a word of 3 letters has no slack");
  assert.ok(!api.near("portal minecraft", "Portal 2"));
});

test("search: the names that begin with the words, then those that hold them, a game once", () => {
  const { api } = load();
  const names = [["1", "The Amber Lantern"], ["2", "Amber Yard"], ["2", "Amber Yard Gold"], ["3", "Moss"], ["4", "Ambér Two"]];
  assert.deepEqual(api.firstNames(names, "amber"), [["2", "Amber Yard"], ["4", "Ambér Two"], ["1", "The Amber Lantern"]]);
  assert.equal(api.firstNames(Array.from({ length: 20 }, (_, i) => [String(i), `Amber ${i}`]), "amber").length, 6);
});

test("pictures: the names tools/tech.py packs come back as the store's", () => {
  const { api } = load(), a = "0123456789".repeat(4), b = "abcdef0123456789".repeat(4);
  const A = Buffer.from(a, "hex").toString("base64url"), B = Buffer.from(b, "hex").toString("base64url");
  for (const [short, name] of [[`~${A}!`, `ss_${a}.jpg`], [`~${A}+`, `${a}/ss_${a}.jpg`], [`~${A}/header.jpg`, `${a}/header.jpg`], [`~${B}`, b],
    [`~${B}_product.jpg`, `${b}_product.jpg`], ["header.jpg", "header.jpg"], ["0000000814.jpg", "0000000814.jpg"]]) assert.equal(api.unpacked(short), name);
  const { shots } = api.pictures([{ p: "steam", id: "900010", tech: { img: { s: [`~${A}!`] } } }]);
  assert.deepEqual([...shots], [`https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/900010/ss_${a}.jpg`]);
});

test("shard and realDay", () => {
  const { api } = load();
  assert.equal(api.shard("620", 16), api.shard("620", 16));
  for (const id of ["0100000000010000", "620", "Q279446"]) assert.ok(api.shard(id, 8) >= 0 && api.shard(id, 8) < 8);
  assert.equal(api.realDay(20241231), 20241231);
  assert.equal(api.realDay(99991231), 0);
  assert.equal(api.realDay(0), 0);
});

test("sheet: the critics and the players say whose they are and how many reviews they rest on", () => {
  const { window: w } = load({ platforms: ["switch", "ps5", "steam"], texts: { x_review_count: "{n} reviews", x_critics_wide: "all platforms" } });
  const lines = (...a) => [...w.__ATLAS_TEST__.api.figures(...a).querySelectorAll("div")].map((d) => [d.querySelector("b").textContent, ...[...d.querySelectorAll("small span")].map((x) => x.textContent)]);
  const ps5 = { p: "ps5", id: "Q1", critics: [78, 64, "OpenCritic"], igdb_rating: [81, 140] }, steam = { p: "steam", id: "10", critics: [78, 64, "OpenCritic"], reviews: [100, 90] };
  assert.deepEqual(lines([ps5]), [["78", "/ 100", "OpenCritic", "64 reviews", "all platforms"], ["81", "/ 100", "IGDB", "140 reviews"]]);
  // Steam weighs 2 x 100/200, IGDB 140/170: (90 + 81 x 0.824) / 1.824.
  assert.deepEqual(lines([ps5], [ps5, steam])[1], ["86", "/ 100", "Steam (PC)", "100 reviews", "IGDB", "140 reviews"], "a console's players are Steam's and IGDB's together");
  const few = { ...ps5, igdb_rating: [81, 19] }, nswitch = { p: "switch", id: "2", igdb_rating: [81, 140] };
  assert.deepEqual(lines([few], [few, steam])[1], ["90\u00a0%", "Steam (PC)", "100 reviews"], "under 20 ratings IGDB does not count");
  assert.deepEqual(lines([nswitch], [nswitch, steam])[0], ["86", "/ 100", "Steam (PC)", "100 reviews", "IGDB", "140 reviews"], "the Switch's too");
  assert.deepEqual(lines([nswitch, steam])[1], ["90\u00a0%", "Steam", "100 reviews"], "with Steam itself on the sheet, its reviews stay its own");
  assert.deepEqual(lines([ps5, steam]), [["78", "/ 100", "OpenCritic", "64 reviews"], ["90\u00a0%", "Steam", "100 reviews"]]);
  assert.deepEqual(lines([{ p: "switch", id: "1", critics: [88, 40, "Metacritic"], steam: { app: 10, positive: 30, negative: 10 } }]),
    [["88", "/ 100", "Metacritic", "40 reviews"], ["75\u00a0%", "Steam (PC)", "40 reviews"]], "Metacritic's average is the machine's own");
});

test("sheet: an Xbox is said for itself, the one a game only runs on is said as such, the store has no date", () => {
  const { window: w } = load({ platforms: ["switch", "switch2", "xbox", "xboxone", "xboxseries"], texts: { x_also_runs: "runs on {platforms}", x_no_day: "no day", x_reviews: "{n} reviews" } });
  const rows = (es) => [...w.__ATLAS_TEST__.api.whereToPlay(es).querySelectorAll("li")].map((li) => [li.querySelector("b").textContent, li.querySelector(".when").textContent, ...[...li.querySelectorAll(".notes > :not([hidden])")].map((x) => x.textContent), (li.querySelector("a.shop") || { href: "" }).href.slice(-12)]);
  const store = { p: "xbox", id: "9ZZZZZZZZZZ1", release: 20180201, rating: [50, 80], compatible: ["xboxseries"] };
  assert.deepEqual(rows([store, { p: "xboxone", id: "Q1", release: 20180201, xbox: ["9ZZZZZZZZZZ1"], compatible: ["xboxseries"] }]),
    [["xboxone", "Feb 1, 2018", "runs on xboxseries", "9ZZZZZZZZZZ1"], ["xbox", "", "50 reviews", ""]]);
  assert.deepEqual(rows([{ p: "switch2", id: "Q1", release: 20250605 }, { p: "switch", id: "0100000000010000", release: 20170303 }]).map((r) => r.slice(0, 2)),
    [["switch", "Mar 3, 2017"], ["switch2", "Jun 5, 2025"]], "a day on each console");
  assert.deepEqual(rows([store, { p: "steam", id: "1", release: 20180101 }])[1].slice(0, 2), ["xbox", "Feb 1, 2018"], "without a console's own entry the store's date stays");
  assert.deepEqual(rows([{ ...store, compatible: undefined, eaplay: ["console", "pc"], devices: ["pc", "xbox"] }])[0].slice(2, 5), ["50 reviews", "Xbox, PC", "EA Play"], "a subscription is said beside its store");
});

// On another screen than the first page, which would draw these few columns as its list.
const ELSEWHERE = { hash: "#steam/stats" };

test("the sky: the search, the platform and the genre, and how many each has", () => {
  const { api } = load(ELSEWHERE), names = ["Portal", "Portal 2", "Old Portal", "Moss Road", "Pokémon"];
  const stars = { platforms: ["steam", "switch"], genres: ["puzzle", "racing"], sets: { platforms: [[0], [0, 1]], genres: [[0], [1], []] },
    platformsOf: [0, 1, 1, 0, 1], genresOf: [0, 0, 2, 1, 1], renown: [90, 95, 80, 40, 30] };
  const order = (asked) => api.choose(asked).order;
  api.setSky({ stars: null, names, folded: names.map(api.fold), n: names.length });
  assert.deepEqual(order({ q: "moss" }), [3], "the names alone can be searched, before the stars");
  api.setSky({ stars });
  assert.deepEqual(order({}), [0, 1, 2, 3, 4]);
  assert.deepEqual(order({ q: "portal" }), [0, 1, 2], "the very name first, then the ones that start with it");
  assert.deepEqual(order({ q: "pokemon" }), [4], "accents do not count");
  assert.deepEqual(order({ platform: "switch", genre: "racing" }), [4]);
  assert.deepEqual(api.counts("platforms", {}), [["steam", 5], ["switch", 3]]);
  assert.deepEqual(api.counts("platforms", { platform: "steam", genre: "racing" }), [["steam", 2], ["switch", 1]], "a filter's counts keep the other one");
  // A place has its own games, in its own order.
  const among = [4, 0, 1];
  assert.deepEqual(order({ among }), [4, 0, 1]);
  assert.deepEqual(order({ among, platform: "switch" }), [4, 1]);
  assert.deepEqual(order({ among, q: "portal" }), [0, 1], "a search in it finds its games only");
  assert.deepEqual(Object.values(api.choose({ among }).match), [1, 1, 0, 0, 1], "the others go dark");
  assert.deepEqual(api.counts("platforms", { among }), [["steam", 3], ["switch", 2]]);
});

test("a name is found however its signs, its accents and its figures are typed", () => {
  const { api } = load(ELSEWHERE), names = ["Owl’s Creed II", "Moss & Fern", "Pokémon X", "Watch_Moss", "???", "がんばれ フクロウ", "Vii"];
  assert.deepEqual(names.map(api.keyOf), ["owls creed 2", "moss and fern", "pokemon x", "watch moss", "???", "がんばれ フクロウ", "7"]);
  api.setSky({ stars: null, names, folded: names.map(api.keyOf), aka: Object.assign([], { 3: ["Moss Watch Zero"] }), n: names.length });
  const order = (q) => api.choose({ q }).order;
  assert.deepEqual(order("owl's creed 2"), [0]);
  assert.deepEqual(order("OWLS CREED II"), [0]);
  assert.deepEqual(order("moss and"), [1]);
  assert.deepEqual(order("???"), [4], "a name that is all signs");
  assert.deepEqual(order("がんばれ"), [5]);
  assert.deepEqual(order("watch zero"), [3], "by its other name");
  assert.deepEqual(order("creed owls"), [0], "the words apart");
  assert.equal(api.fits("moss", "fern"), null);
  assert.ok(api.fits("moss", "moss") > api.fits("moss", "moss road") && api.fits("moss", "moss road") > api.fits("moss", "old moss") && api.fits("moss", "old moss") > api.fits("os", "moss"));
});

test("the sky: the genres are read when one is asked, and none is known before", () => {
  const { api } = load(ELSEWHERE), stars = { platforms: ["steam"], genres: ["puzzle"], sets: { platforms: [[0]] }, platformsOf: [0, 0], renown: [2, 1] };
  api.setSky({ stars, names: ["a", "b"], folded: ["a", "b"], n: 2 });
  assert.deepEqual(api.choose({}).order, [0, 1]);
  assert.deepEqual(api.choose({ genre: "puzzle" }).order, []);
  assert.deepEqual(api.counts("platforms", {}), [["steam", 2]], "the platforms are counted without them");
});

test("the sky: a family is all its platforms' games, each once", () => {
  const { api } = load({ ...ELSEWHERE, families: { pc: { name: "PC", ids: ["steam", "gog", "msstore"] }, nintendo: { name: "Nintendo", ids: ["switch", "nes"] }, other: { name: "Others", ids: ["arcade"] } } });
  const stars = { platforms: ["steam", "gog", "switch", "arcade"], genres: ["puzzle", "racing"], sets: { platforms: [[0, 1], [1, 2], [2], [3]], genres: [[0], [1]] },
    platformsOf: [0, 1, 2, 3, 0], genresOf: [0, 1, 1, 0, 1], renown: [90, 80, 70, 60, 50] }, names = ["a", "b", "c", "d", "e"];
  api.setSky({ stars, names, folded: names, n: 5 });
  assert.deepEqual(api.choose({ platform: "family:pc" }).order, [0, 1, 4]);
  assert.deepEqual(api.choose({ platform: "family:nintendo", genre: "racing" }).order, [1, 2]);
  assert.deepEqual(api.choose({ platform: "family:pc", among: [4, 2, 1] }).order, [4, 1], "in a place, its own games");
  const games = Object.fromEntries(api.counts("platforms", {}));
  assert.deepEqual(games, { steam: 2, gog: 3, switch: 2, arcade: 1, "family:pc": 3, "family:nintendo": 2 }, "a game of two shops counts once; the machines of no family have no total");
  assert.deepEqual(api.counts("genres", { platform: "family:pc" }), [["racing", 2], ["puzzle", 1]]);
});

test("the sky: how long a game takes, chosen with the rest, and how many games each length has", () => {
  const { api } = load(ELSEWHERE), names = ["Moss", "Moss Road", "Amber", "Owl", "Fern"];
  const stars = { platforms: ["steam", "switch"], genres: [], sets: { platforms: [[0], [1]], genres: [[]] }, platformsOf: [0, 1, 0, 0, 1], genresOf: [0, 0, 0, 0, 0], renown: [90, 80, 70, 60, 50],
    lengths: [18, 19, 0, 18, 75], answers: [5, 1, 0, 2, 3] };       // 3 hr, 3 hr 10, none, 3 hr, 25 hr
  api.setSky({ stars, names, folded: names.map(api.fold), n: 5 });
  assert.deepEqual(api.choose({ length: "evening" }).order, [0, 3]);
  assert.deepEqual(api.choose({ length: "weeks", platform: "switch" }).order, [4]);
  assert.deepEqual(api.choose({ length: "evening", q: "moss" }).order, [0]);
  assert.deepEqual(api.lengthCounts({ length: "evening" }), [["evening", 2], ["weekend", 1], ["weeks", 1]], "a length's counts are not of itself, and a game without a time is in none");
  assert.deepEqual(api.lengthCounts({ platform: "steam" }), [["evening", 2]]);
  assert.deepEqual(api.counts("platforms", { length: "evening" }), [["steam", 2]]);
});

test("a time is said as players would, in every language", () => {
  const { api } = load();
  assert.deepEqual([12, 57, 100, 270, 584, 585, 2280].map((m) => api.saidTime(m, "en-US").replace("\u00a0", " ")), ["10 min", "1 hr", "1.5 hr", "4.5 hr", "9.5 hr", "10 hr", "38 hr"]);
  assert.deepEqual(["evening", "weekend", "long"].map((k) => api.saidLength(k, "en-US").replace("\u00a0", " ")), ["≤ 3 hr", "3–10 hr", "> 60 hr"]);
  assert.match(api.saidTime(270, "fr"), /^4,5\sh$/);
});

test("the sentence: written for each language, its words in their case and their order", () => {
  const dir = new URL("../../site/i18n/", import.meta.url), catalogs = Object.fromEntries(readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => [f.slice(0, -5), JSON.parse(readFileSync(new URL(f, dir), "utf8"))]));
  const say = (lang, asked) => load({ texts: catalogs[lang] }).api.sayingOf(asked).map((p) => (p.kind ? `[${p.text}]` : p.text)).join("");
  const asked = { platform: "steam", genre: "rpg", years: [1990, 1999] };
  assert.equal(say("en-US", {}), "I'm looking for a [game] from [any year] on [any platform].");
  assert.equal(say("fr", asked), "Je cherche un [jeu de rôle] des [années 1990] sur [Steam].");
  assert.equal(say("de", { ...asked, genre: "shooter", place: "week" }), "In den Trends der Woche suche ich einen [Shooter] aus den [1990er-Jahren] für [Steam].");
  assert.equal(say("ru", { ...asked, years: [1995, 1995] }), "Ищу [ролевую игру] [1995 года] для [Steam].");
  assert.equal(say("ja", asked), "[1990年代]の[Steam]で遊べる[RPG]を探しています。");
  assert.equal(say("ko", { ...asked, years: [1990, 1994] }), "[1990년~1994년] [Steam]용 [RPG]를 찾고 있습니다.");
  assert.equal(say("fr", { platform: "family:computers" }), "Je cherche un [jeu] de [n'importe quelle année] sur [micro-ordinateur].");
  assert.equal(say("en-US", { platform: "arcade", place: "mine", shared: true }), "Among these stars, I'm looking for a [game] from [any year] in the [arcades].");
  // The length is said when one is asked, and only then.
  assert.equal(say("en-US", { ...asked, length: "evening" }), "I'm looking for a [role-playing game] from the [1990s] on [Steam], to finish in [one evening].");
  assert.equal(say("fr", { length: "long" }), "Je cherche un [jeu] de [n'importe quelle année] sur [n'importe quelle plateforme], pour [un long voyage].");
  assert.equal(say("de", { ...asked, length: "weeks", place: "week" }), "In den Trends der Woche suche ich ein [Rollenspiel] aus den [1990er-Jahren] für [Steam], durchgespielt in [ein paar Wochen].");
  assert.equal(say("ja", { ...asked, length: "weekend" }), "[1990年代]の[Steam]で遊べる[週末]で終わる[RPG]を探しています。");
  assert.equal(say("ko", { ...asked, length: "evening" }), "[1990년대] [Steam]용 [하룻저녁]에 끝낼 수 있는 [RPG]를 찾고 있습니다.");
  assert.equal(say("zh-Hans", { ...asked, length: "month" }), "我想找一款能在[一两个月]内通关、[1990 年代]、[Steam] 平台的[角色扮演游戏]。");
  // Whole in every catalog: a sentence for each place with its words (no year for the games to come), one word to
  // press in each phrase, and a phrase for each genre there is.
  for (const [lang, c] of Object.entries(catalogs)) {
    for (const place of ["all", "week", "soon", "mine", "shared"]) {
      const slots = [...c[`x_say_${place}`].matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
      assert.deepEqual(slots, place === "soon" ? ["genre", "length", "platform"] : ["genre", "length", "platform", "years"], `${lang}: ${place}`);
    }
    for (const key of Object.keys(c).filter((k) => k.startsWith("x_len_"))) assert.ok(c[key.replace("x_len_", "x_say_len_")], `${lang}: no phrase for ${key}`);
    for (const key of Object.keys(c).filter((k) => k.startsWith("x_g_"))) assert.ok(c[key.replace("x_g_", "x_say_g_")], `${lang}: no phrase for ${key}`);
    for (const [key, text] of Object.entries(c)) if (/^x_say_(g|on|in|len)(_|$)/.test(key)) assert.match(text, /^[^[\]]*\[[^[\]]+\][^[\]]*$/, `${lang}: ${key}`);
  }
});

test("a Bridge's address: https only, its origin, nothing with a name and a password in it", () => {
  const { api } = load();
  for (const typed of ["https://bridge.example.org", " bridge.example.org ", "HTTPS://Bridge.example.org/account?x=1#y"]) assert.deepEqual(api.bridgeAddress(typed), { url: "https://bridge.example.org" }, typed);
  assert.deepEqual(api.bridgeAddress("192.0.2.7:8465"), { url: "https://192.0.2.7:8465" });
  assert.deepEqual(api.bridgeAddress("bridge.lan:8465/account"), { url: "https://bridge.lan:8465" });
  assert.deepEqual(api.bridgeAddress("http://bridge.lan"), { bad: "x_bridge_http" });
  for (const typed of ["", "   ", "my bridge", "javascript:alert(1)", "javascript://x/%0Aalert(1)", "data:text/html,x", "https://me:secret@bridge.example.org", "https://bridge.example.org@evil.example.net", "ftp://bridge.example.org"]) assert.deepEqual(api.bridgeAddress(typed), { bad: "x_bridge_bad" }, typed);
});

test("the Bridges kept: absent, broken and newer read as none, what is not an address is passed over, and a newer format is never written over", () => {
  const kept = (doc) => load({ storage: { "atlas-bridges": doc } });
  const one = { url: "https://bridge.example.org" };
  assert.deepEqual(load().api.bridges(), []);
  for (const doc of ["{not json", [one], { bridges: [one] }, { schema: 1 }, { schema: 2, bridges: [one] }]) assert.deepEqual(kept(doc).api.bridges(), [], JSON.stringify(doc));
  assert.deepEqual(kept({ schema: 1, bridges: [one, null, { url: 5 }, { url: "http://x.example.org" }, { url: "https://x.example.org/path" }, { url: "javascript:alert(1)" }] }).api.bridges(), [one]);

  const newer = kept({ schema: 2, bridges: "another shape" });
  newer.api.keepBridges([one]);
  assert.deepEqual(newer.api.bridges(), [one], "it holds for this visit");
  assert.deepEqual(JSON.parse(newer.window.localStorage.getItem("atlas-bridges")), { schema: 2, bridges: "another shape" });

  const more = kept({ schema: 1, bridges: [{ ...one, name: "Home" }], later: true });
  assert.deepEqual(more.api.bridges(), [{ ...one, name: "Home" }], "an unknown field stays");
  more.api.keepBridges([]);
  assert.deepEqual(JSON.parse(more.window.localStorage.getItem("atlas-bridges")), { schema: 1, bridges: [], later: true });
  const { api, window } = kept({ schema: 1, bridges: [one] });
  api.keepBridges([]);
  assert.equal(window.localStorage.getItem("atlas-bridges"), null, "forgotten, nothing is left");
});

test("the link to a Bridge: the game's Switch ids of the right form, its own first, once each, eight at most", () => {
  const { api } = load();
  const own = "0100ABCD00020000", other = "0100ABCD000A0000";
  assert.deepEqual(api.switchIds([{ p: "steam", id: "620" }]), []);
  assert.deepEqual(api.switchIds([{ p: "switch2", id: "Q900001" }]), []);
  assert.deepEqual(api.switchIds([{ p: "steam", id: "620" }, { p: "switch", id: own, regions: [other, own, "0100ABCD00020800", "0100ABCD00021000", "0100abcd00020000", "x&y=1"] }]), [own, other]);
  assert.equal(api.switchIds([{ p: "switch", id: own, regions: Array.from({ length: 12 }, (_, i) => `0100ABCD0${i.toString(16).toUpperCase()}000000`) }]).length, 8);
  assert.equal(api.bridgeLink("https://bridge.example.org", [own, other]), `https://bridge.example.org/.well-known/lantern-title?platform=switch&title_id=${own},${other}`);
});

test("no Bridge yet: one folded line, with the way to the guide, which learns nothing of the game", () => {
  const guide = "https://bridge.example.org/send/?utm_source=atlas&utm_medium=link";
  const { onMyBridge } = load({ texts: { _guide: guide, x_bridge_what: "What", x_bridge_how: "How" } }).window.__ATLAS_TEST__.api;
  const fold = onMyBridge([{ p: "switch", id: "0100ABCD00020000" }]).querySelector("details.g-bridge-ask");
  assert.equal(fold.open, false);
  const link = fold.querySelector("p a");
  assert.equal(link.getAttribute("href"), guide);
  assert.equal(link.getAttribute("referrerpolicy"), "strict-origin");
  assert.equal(link.textContent, "How");
  assert.equal(fold.querySelector("p").textContent, "What How");
  assert.equal(onMyBridge([{ p: "steam", id: "620" }]), null);
});

test("the games on a Bridge: kept with their day, read as none when they are not a list, and gone with the address", () => {
  const { api } = load();
  const url = "https://bridge.example.org", own = "0100ABCD00020000";
  const games = { day: "2026-12-24", ids: [own], complete: true };
  assert.deepEqual(api.gamesOn({ url, games }), { day: 20261224, ids: [own] });
  for (const bad of [undefined, null, 5, [], {}, { day: "2026-12-24" }, { ids: [own] }, { day: 20261224, ids: [own] }, { day: "24/12/2026", ids: [own] }, { day: "2026-12-24", ids: own }]) assert.equal(api.gamesOn({ url, games: bad }), null, JSON.stringify(bad));
  assert.deepEqual(load({ storage: { "atlas-bridges": { schema: 1, bridges: [{ url, games }] } } }).api.bridges(), [{ url, games }]);
});

test("the list a Bridge sends: only its page's own message, for this time, whole, and nothing of it when one id is wrong", () => {
  const { api } = load();
  const page = {}, state = "n5Yw0Kq2Zr8Tb1Lx7cVd3f", url = "https://bridge.example.org", ids = ["0100ABCD00020000", "0100ABCD000A0000"];
  const data = { schema: 1, lantern: "titles", state, platform: "switch", title_ids: ids, complete: true };
  const read = (more = {}, event = {}) => api.listFrom({ origin: url, source: page, data: { ...data, ...more }, ...event }, { url, page, state });
  assert.deepEqual(read(), { ids, complete: true });
  assert.deepEqual(read({ title_ids: [], complete: false, later: 1 }), { ids: [], complete: false }, "an empty one is one, a field to come is passed over");
  for (const event of [{ origin: "https://other.example.org" }, { origin: "http://bridge.example.org" }, { source: {} }, { source: null }, { data: null }, { data: "titles" }]) assert.equal(read({}, event), null, JSON.stringify(event));
  for (const more of [{ schema: 2 }, { schema: true }, { lantern: "title" }, { state: "another" }, { state: undefined }, { platform: "android" }, { complete: 1 }, { title_ids: ids[0] }, { title_ids: [...ids, ids[0]] },
    { title_ids: [...ids, "<b>"] }, { title_ids: [...ids, 5] }, { title_ids: ["0100ABCD00020800"] }, { title_ids: ["0100abcd00020000"] },
    { title_ids: Array.from({ length: 50001 }, (_, i) => `0100${(i * 2).toString(16).toUpperCase().padStart(9, "0")}000`) }]) assert.equal(read(more), null, JSON.stringify(more).slice(0, 80));
  assert.equal(api.shareLink(url, "https://atlas.example.org", state), `${url}/.well-known/lantern-share?platform=switch&origin=https%3A%2F%2Fatlas.example.org&state=${state}`);
});

test("every language says on which Bridge the game opens", () => {
  const dir = new URL("../../site/i18n/", import.meta.url);
  for (const f of readdirSync(dir)) {
    const c = JSON.parse(readFileSync(new URL(f, dir), "utf8"));
    for (const key of ["x_bridge_opens", "x_bridge_there"]) assert.equal(c[key].split("{host}").length, 2, `${f}: ${key}`);
    assert.match(c.x_bridge_listed.replace("{date}", "").replace("{n}", ""), /^[^{}]+$/, f);
    assert.ok(/\{date\}/.test(c.x_bridge_listed) && /\{n\}/.test(c.x_bridge_listed), f);
  }
});

test("where to play: the platforms a game is on as another entry are links to it, named when its name is another", () => {
  const { window: w } = load({ platforms: ["steam", "wii", "switch"] });
  const also = [["switch", "switch", "0100", "Moss Deluxe"], ["wii", "u", "Q5", "Moss"]];
  const box = w.__ATLAS_TEST__.api.whereToPlay([{ p: "steam", id: "1" }], null, "", also, "Moss");
  assert.deepEqual([...box.querySelectorAll(".also a")].map((a) => [a.getAttribute("href"), a.textContent]),
    [["#switch/game/0100", "Nintendo Switch (Moss Deluxe)"], ["#game/Q5", "wii"]]);
});

test("browse everywhere: every value picked, and one is enough of a platform, a length or a year", () => {
  const { api } = load();
  const have = { platform: [[0, 1, 2], [2, 3]], genres: [[0, 2, 3], [1, 2]], length: [[0], [3]] };
  const kept = (picks, but) => Object.values(api.sift(5, picks, have, but)).flatMap((on, i) => (on ? [i] : []));
  assert.deepEqual(kept([]), [0, 1, 2, 3, 4], "nothing picked, all of them");
  assert.deepEqual(kept([["genres", 0], ["genres", 1]]), [2], "two genres are both asked");
  assert.deepEqual(kept([["platform", 0], ["platform", 1]]), [0, 1, 2, 3], "two platforms are one or the other, a game on both once");
  assert.deepEqual(kept([["platform", 0], ["platform", 1], ["genres", 0], ["length", 0], ["length", 1]]), [0, 3]);
  assert.deepEqual(kept([["platform", 0], ["genres", 0]], "platform"), [0, 2, 3], "a kind left out, to count its values");
});

test("a few platforms are one choice: in the address, each once, what is none passed over", () => {
  const { api } = load({ platforms: ["switch", "steam", "gog"] });
  assert.equal(api.asChoice(["switch", "steam", "switch"]).split(".").length, 2);
  assert.equal(api.asChoice(["steam"]), "steam");
  assert.equal(api.asChoice([]), "");
  const on = api.asChoice(["switch", "steam"]), { api: page } = load({ platforms: ["switch", "steam", "gog"] });
  assert.equal(page.asChoice(["steam", "switch"]), on, "in one order, so that a link is one");
  assert.ok(api.choiceName(on).length > 5);
});

test("my platforms: kept in this browser, broken read as none, and a newer format never written over", () => {
  const { api, window: w } = load();
  assert.deepEqual(api.myPlatforms(), []);
  assert.equal(api.myChoice(), "");
  api.keepPlatforms(["switch", "steam", "switch", "<b>"]);
  assert.deepEqual(JSON.parse(w.localStorage.getItem("atlas-platforms")), { schema: 1, on: ["switch", "steam"] });
  for (const kept of ["{", "[]", { schema: 1, on: "switch" }]) assert.deepEqual(load({ storage: { "atlas-platforms": kept } }).api.myPlatforms(), []);
  const newer = { schema: 2, on: ["switch"], more: 1 }, later = load({ storage: { "atlas-platforms": newer } });
  assert.deepEqual(later.api.myPlatforms(), []);
  later.api.keepPlatforms(["steam"]);
  assert.deepEqual(JSON.parse(later.window.localStorage.getItem("atlas-platforms")), newer);
});

test("a few platforms' week and releases: each game once, the most risen first, at its first day", () => {
  const { api } = load();
  const a = { series: 1, week: [[1, "a", "A", "", 30], [2, "b", "B", "", 90]], soon: [[7, "s", "S", "", 200, 0]] };
  const b = { series: 1, week: [[3, "c", "C", "", 50], [1, "a", "A", "", 30]], soon: [[7, "s", "S", "", 100, 0], [8, "t", "T", ""]] };
  const both = api.joinPlaces([a, b]);
  assert.equal(both.series, 2);
  assert.deepEqual(both.week.map((r) => r[0]), [3, 1, 2]);
  assert.deepEqual(both.soon.map((r) => [r[0], r[4]]), [[7, 100], [8, undefined]]);
});

test("a sheet's ids: a row a store, its own first, and never the Wikidata item as a store's id", () => {
  const { api } = load();
  assert.deepEqual(api.idsOf([{ p: "ps5", id: "Q900001" }]), []);
  assert.deepEqual(api.idsOf([{ p: "switch2", id: "Q900001", title_ids: ["0400ABCD00020000"] }, { p: "switch", id: "0100ABCD00020000", regions: ["0100ABCD000A0000", "0100ABCD00020000", "x&y=1"] },
    { p: "steam", id: "620" }, { p: "xboxone", id: "Q900001", xbox: ["9N1VP8WDQK4D"] }], { qid: "Q900001", links: { steam: ["620"], xbox: ["9N1VP8WDQK4D"], ps: ["228748"], ps_product: ["UP0000-CUSA00000_00-AMBER"] } }),
    [{ p: "switch", ids: ["0100ABCD00020000", "0100ABCD000A0000"] }, { p: "switch2", ids: ["0400ABCD00020000"] }, { p: "steam", ids: ["620"] },
      { p: "xbox", ids: ["9N1VP8WDQK4D"] }, { p: "ps", ids: ["228748", "UP0000-CUSA00000_00-AMBER"] }, { p: "wikidata", ids: ["Q900001"] }]);
});
