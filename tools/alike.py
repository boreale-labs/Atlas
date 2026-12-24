"""A game once: what tells that two entries are one game (an edition of it, the
same game a source has twice), that two games are of one series, and that an
entry is no game (a demo, a soundtrack). tools/site_data.py uses it for a
sheet's alike games, its series and its other editions, tools/sky.py for the
sky's stars.

It reads names, so it can be wrong on an unusual one: tests/test_alike.py is
the list of the cases it must get right. tools/editions.py stays what
editions.json is made of (an edition by its publisher, on one platform); this
one goes further, for what a page shows.
"""
import collections
import functools
import re
import unicodedata

ALIKE_MIN = 30      # likeness under which a game is not proposed: a stretch (explore/sheet.js has the same)
APART_YEARS = 5     # years between two Wikidata items of one name that make them two games ("Doom", 1993 and 2016)
FEW = 3             # alike games under which a sheet also names its studio's others
STUDIO = 6          # games of the studio it names
EDITIONS = 8        # other editions it names
SERIES_MAX = 30     # a "series" of more games than this is a publisher's or a store's label, not a series

# What an edition's name adds to the game's. A word of _MORE says nothing alone ("Pokémon Gold", "Super Smash Bros.
# Ultimate" are games): it goes only with a word of _END after it.
_MORE = (r"(?:digital|deluxe|complete|definitive|ultimate|ultra|gold|golden|silver|platinum|premium|collector'?s|collectors"
         r"|special|limited|standard|enhanced|extended|expanded|legendary|royal|launch|anniversary|super|classic|remastered"
         r"|game\s+of\s+the\s+year|goty|day\s+one|director'?s\s+cut|full|\d+(?:st|nd|rd|th)|\d+\s+year|year\s+(?:\d+|one|two)"
         r"|nintendo\s+switch|xbox(?:\s+one|\s+series\s+x\s*\|?\s*s)?|ps[45]|playstation\s*[45]|pc|windows(?:\s+10)?|console)")
_END = (r"(?:edition|bundle|version|remaster(?:ed)?|goty|game\s+of\s+the\s+year|director'?s\s+cut|(?:the\s+)?final\s+cut"
        r"|(?:ultra\s+|digital\s+)?deluxe|redux|hd|vr)")
_TAIL = re.compile(rf"\s*(?:[-:–—,(\[]\s*|\s)(?:the\s+)?(?:{_MORE}\s+)*{_END}\s*[)\]]?\s*$", re.I)
_PLATFORM = re.compile(r"\s*[(\[]\s*(?:xbox\b|playstation\s*[1-5]|ps\s*[1-5]\b|pc\b|windows\b|nintendo switch|switch\b|steam\b)[^)\]]*[)\]]\s*$", re.I)
_YEAR = re.compile(r"\s*[(\[]\d{4}[)\]]\s*$")
_WITH = re.compile(r"\s*[+&]\s+[^+&]*\b(?:soundtracks?|ost|art\s?book|dlc|season pass|expansion pass|add-?ons?)\b.*$", re.I)
# A name that ends so may be an edition under words of its own ("Back to School Bundle"): see Names.
_OWN_WORDS = re.compile(r"\b(?:edition|bundle|pack)\s*[)\]]?\s*$", re.I)
_SEPARATOR = re.compile(r"\s*[:–—]\s*|\s+-\s+")
# What is not a game to propose.
_NO_GAME = re.compile(r"\b(?:soundtracks?|ost|art\s?book|demo|playtest|season pass|expansion(?: pass| pack)?|prologue|dlc|toolkit|redkit|sdk|digital contents?"
                      r"|dedicated server|(?:deluxe|edition) upgrade|modding tools?|wallpapers?)\b", re.I)
_ROMAN = {"ii": "2", "iii": "3", "iv": "4", "vi": "6", "vii": "7", "viii": "8", "ix": "9", "xi": "11", "xii": "12",
          "xiii": "13", "xiv": "14", "xv": "15", "xvi": "16"}      # not I, V and X alone: "Mega Man X" is no tenth


@functools.lru_cache(maxsize=None)
def fold(name: str) -> str:
    """A name for comparing, in any script: no accents nor signs, lower case, "and" for "&", figures for Roman ones."""
    text = unicodedata.normalize("NFKD", re.sub(r"[™®©℠]", "", name or "").casefold())
    text = unicodedata.normalize("NFC", "".join(c for c in text if not "\u0300" <= c <= "\u036f"))
    text = re.sub(r"['’`]", "", text).replace("&", " and ")
    return " ".join(_ROMAN.get(w, w) for w in re.sub(r"[\W_]+", " ", text).split())


@functools.lru_cache(maxsize=None)
def plain(name: str) -> str:
    """A name without the words that only say which edition it is."""
    out = _WITH.sub("", (name or "").replace("’", "'")).strip()
    for _ in range(3):
        cut = _TAIL.sub("", _YEAR.sub("", _PLATFORM.sub("", out))).strip(" -:–—,")
        if cut == out or not fold(cut):
            break
        out = cut
    return out if fold(out) else name or ""


@functools.lru_cache(maxsize=None)
def is_game(name: str) -> bool:
    """False for a demo, a soundtrack, an extension, a tool. "Hades + Soundtrack" is Hades."""
    return bool(name) and not _NO_GAME.search(plain(name))


class Names:
    """The names of all the games, to read one against the others: "The Coma: Back to School Bundle" is an edition
    of "The Coma" because there is a game of that name, "Penumbra: Black Plague Gold Edition" is one of "Penumbra:
    Black Plague" and not of "Penumbra"."""

    def __init__(self, names):
        self.known = {fold(n) for n in names if n and plain(n) == n}
        self.cache = {}

    def short(self, name: str) -> str:
        """The name of the game `name` is an edition of, or `name` itself."""
        if name not in self.cache:
            self.cache[name] = self._short(name or "")
        return self.cache[name]

    def _short(self, name):
        out = plain(name)
        if fold(out) in self.known or not _OWN_WORDS.search(name):
            return out
        parts = list(_SEPARATOR.finditer(out))
        words = out.split()
        for cut in ([out[:parts[-1].start()]] if parts else []) + [" ".join(words[:-n]) for n in (1, 2, 3) if len(words) > n + 1]:
            cut = cut.strip(" -:–—,")
            if len(fold(cut)) > 3 and fold(cut) in self.known:
                return cut
        return out

    def key(self, name: str) -> str:
        """What a game and its editions share."""
        return fold(self.short(name))


@functools.lru_cache(maxsize=None)
def licence(name: str) -> str:
    """The start of a name that a series' games share: "The Witcher 3: Wild Hunt" -> "witcher"."""
    return fold(re.sub(r"^the\s+", "", licence_name(name), flags=re.I))


def licence_name(name: str) -> str:
    """The same, as it is written: "The Witcher"."""
    start = _SEPARATOR.split(plain(name))[0].strip()
    cut = re.sub(r"\s+(?:\d{1,4}|[IVX]+|collection|trilogy|anthology|saga|series|franchise)$", "", start, flags=re.I).strip()
    return cut or start


def same_licence(a: str, b: str, share_company: bool) -> bool:
    """Two names of one series: the same start, or one start that goes on with the other when a company made both
    ("Portal" and "Portal Knights" are two studios')."""
    x, y = sorted((licence(a), licence(b)), key=len)
    if len(x) < 4:
        return False
    return x == y or (share_company and y.startswith(x + " "))


class Entry:
    """A game's entry as the rules read it. `ref` is (platform, id), or ("u", Wikidata item) for a game with one
    sheet for all its platforms; `home` is its {platform: id}; `item` its Wikidata item, "" when it has none; `release`
    its first day, YYYYMMDD, 0 when unknown."""
    __slots__ = ("ref", "home", "name", "key", "pic", "renown", "companies", "studio", "series", "release", "item")

    def __init__(self, ref, home, name, key, pic="", renown=0, companies=(), studio="", series="", release=0, item=""):
        self.ref, self.home, self.name, self.key, self.pic, self.renown = ref, home, name, key, pic, renown
        self.companies, self.studio, self.series, self.release = frozenset(companies), studio, series, release
        self.item = item

    def rank(self) -> tuple:
        """The order in which the entries of one game stand for it: a picture first (Steam's rows need none named:
        the id gives it), then a sheet of all the platforms, then a name with no edition in it, then the best known."""
        return (not self.pic and self.ref[0] != "steam", self.ref[0] != "u", fold(self.name) != self.key, -self.renown, self.ref)


def one_game(a: Entry, b: Entry) -> bool:
    """Two entries a page shows once: the same key, unless they are two items of Wikidata's years apart with no word of
    an edition in either ("Doom"). A store's second entry of a game has no item of its own."""
    if a.key != b.key or a.item == b.item or not a.item or not b.item or not a.release or not b.release:
        return a.key == b.key
    return abs(a.release - b.release) < APART_YEARS * 10000 or not (undated(a.name) == undated(b.name) == a.key)


def undated(name: str) -> str:
    """A name folded, without the year in brackets that tells it from its namesake: "Resident Evil 4 (2005)"."""
    return fold(_YEAR.sub("", name))


def once(entries, seen=()) -> list:
    """The entries, each game once (the first of it), the games of `seen` left out."""
    out = []
    for e in entries:
        if not any(one_game(e, o) for o in (*seen, *out)):
            out.append(e)
    return out


class Games:
    """Every entry, grouped into games: entries are one game when they have the same Wikidata item, or when a page
    shows them once and they have a company in common. The first of a group stands for it (Entry.rank())."""

    def __init__(self, entries):
        by_key, items = collections.defaultdict(list), {}
        for e in sorted(entries, key=lambda e: (e.ref[0] != "u", *e.rank())):
            if e.item and e.key:
                e.key = items.setdefault(e.item, e.key)         # one item, one game, however its platforms spell it
        self.group, self.studios, self.series = {}, collections.defaultdict(list), collections.defaultdict(list)
        for e in sorted(entries, key=Entry.rank):
            if e.key:
                by_key[e.key].append(e)
        self.all = []           # the groups
        for same in by_key.values():
            groups = []
            for e in same:
                mine = next((g for g in groups if e.item and any(e.item == o.item for o in g)), None)
                if mine is None:
                    found = [g for g in groups if e.companies & g[0].companies and one_game(e, g[0])]
                    # An edition of one of two namesakes is the nearest one's.
                    mine = min(found, key=lambda g: abs(e.release - g[0].release) if e.release and g[0].release else 0, default=None)
                if mine is None:
                    groups.append(mine := [])
                mine.append(e)
                self.group[e.ref] = mine
            self.all += groups
        for group in self.all:
            for e in group:
                if e.series and is_game(e.name):
                    self.series[e.series].append(e)
            if group[0].studio and group[0].renown > 0 and is_game(group[0].name):
                self.studios[group[0].studio].append(group[0])
        for same in self.studios.values():
            same.sort(key=lambda e: (-e.renown, e.ref))

    def stands(self, e: Entry, platform: str = "") -> Entry:
        """The entry to propose for `e`, among the ones `platform` has when the sheet is one platform's."""
        return next((o for o in self.group.get(e.ref, ()) if not platform or platform in o.home), e)

    def editions(self, me: Entry, platform: str = "") -> list:
        """The game's other editions, the best known first: each name once, none under the game's own name."""
        out, seen = [], {fold(me.name)}
        for e in sorted(self.group.get(me.ref, ()), key=lambda e: (-e.renown, e.name, e.ref)):
            if e.item and e.item == me.item and plain(e.name) == e.name:
                continue                # the game itself, as another platform spells it
            if fold(e.name) not in seen and is_game(e.name) and (not platform or platform in e.home):
                seen.add(fold(e.name))
                out.append(e)
        return out[:EDITIONS]

    def family(self, me: Entry, platform: str = "") -> list:
        """The other games of its series, each once: of all the platforms, or of the first of its own where they are
        no more than SERIES_MAX. (A "series" of more games is a publisher's or a store's label, not a series.)"""
        for where in [platform] if platform else ["", *me.home]:
            mates = once(sorted((e for e in self.series.get(me.series, ()) if not where or where in e.home), key=Entry.rank), [me])
            if mates and len(mates) < SERIES_MAX:
                return mates
        return []

    def sort_out(self, me: Entry, rows: list, platform: str = "", family=()) -> tuple:
        """(alike games, other games of its series) out of `rows`, [(entry, likeness, what they share)]: each game
        once, a series other than its own once too, nothing under ALIKE_MIN, no demo nor soundtrack. `family`: the
        games of its series already known."""
        near, kin, seen, licences = [], [], {me.key, *(e.key for e in family)}, set()
        for e, score, shared in sorted(rows, key=lambda r: (-r[1], r[0].name, r[0].ref)):
            if score < ALIKE_MIN or not is_game(e.name):
                continue
            if e.key == me.key:
                kin += once([e], [me, *family, *kin])       # its namesake of other years; an edition is in editions()
                continue
            if e.key in seen:
                continue
            seen.add(e.key)
            e = self.stands(e, platform)
            if (me.series and e.series == me.series) or same_licence(me.name, e.name, bool(me.companies & e.companies)):
                kin.append(e)
                continue
            names = {e.series and f"={e.series}", licence(e.name) or e.key} - {""}
            if not names & licences:
                near.append((e, score, shared))
            licences |= names
        return near, kin

    def studio(self, me: Entry, shown: list, platform: str = "") -> list:
        """The studio's other best known games, but those `shown` on the sheet already."""
        seen = {me.key, *(e.key for e in shown)}
        licences = {licence(e.name) for e in (me, *shown)}
        out = []
        for e in self.studios.get(me.studio, ()):
            if e.key not in seen and licence(e.name) not in licences and not same_licence(me.name, e.name, True) \
                    and (not platform or platform in e.home):
                seen.add(e.key)
                out.append(e)
                if len(out) == STUDIO:
                    break
        return out
