"""Why a game is trending, as far as the data says: what tools/trends.py puts beside each rising game in
platforms/<platform>/trending.json, `why`. Facts from Atlas's own files, dated, that fall at the time of the rise; they
are not said to be its cause:

- ["out", YYYYMMDD, platform]: it came out on that platform in the last three weeks;
- ["series", YYYYMMDD, platform, id, name]: another game of its series did, or does within a week;
- ["soon", YYYYMMDD, platform]: it comes out there within two weeks;
- ["years", n]: its first release was n years ago this week (every five years, from ten).
"""
import datetime

OUT, SOON, MATE_SOON = 21, 14, 7   # days
YEARS_FROM, YEARS_STEP = 10, 5
WEEK = 7
SERIES_MAX = 120                    # games of a "series" above which it is a label, not a series
KEPT = 2


def day_of(value):
    """The day of YYYYMMDD, or of a full YYYY-MM-DD; None for anything else (a year alone is not a day)."""
    text = str(value or "").replace("-", "")
    try:
        return datetime.datetime.strptime(text, "%Y%m%d").date() if len(text) == 8 else None
    except ValueError:
        return None


class Calendar:
    """The releases of every platform's games, by Wikidata item."""

    def __init__(self):
        self.releases = {}      # item: [(day, platform, id, name)]
        self.first = {}         # item: its first release anywhere
        self.series = {}        # item: {series}
        self.mates = {}         # series: {item}

    def add(self, platform, games, upcoming, item_of):
        for gid, entry in games.items():
            item = item_of(gid)
            if not item or not isinstance(entry, dict):
                continue
            day = day_of(entry.get("release"))
            if day:
                self.releases.setdefault(item, []).append((day, platform, gid, entry.get("name") or ""))
            for d in (day, day_of(entry.get("first_release"))):
                if d and (item not in self.first or d < self.first[item]):
                    self.first[item] = d
            for trait in entry.get("series") or []:
                if isinstance(trait, list) and trait:
                    self.series.setdefault(item, set()).add(trait[0])
                    self.mates.setdefault(trait[0], set()).add(item)
        for gid, row in upcoming.items():
            item, day = item_of(gid), day_of(row[0]) if isinstance(row, list) and row else None
            if item and day and not any(p == platform and g == gid for _, p, g, _ in self.releases.get(item, ())):
                self.releases.setdefault(item, []).append((day, platform, gid, row[1] if len(row) > 1 else ""))

    def why(self, item, today):
        out = []
        ago = sorted(((today - d).days, p, d) for d, p, _, _ in self.releases.get(item, ()))
        done = [x for x in ago if 0 <= x[0] <= OUT]
        soon = [x for x in ago if -SOON <= x[0] < 0]
        if done:
            out.append(["out", int(done[0][2].strftime("%Y%m%d")), done[0][1]])
        mates = []
        for s in self.series.get(item, ()):
            if len(self.mates[s]) > SERIES_MAX:
                continue
            for other in self.mates[s] - {item}:
                # A new game, not an old one that reaches one more store.
                mates += [(abs((today - d).days), other, d, p, g, n) for d, p, g, n in self.releases.get(other, ())
                          if n and -MATE_SOON <= (today - d).days <= OUT and d == self.first.get(other, d)]
        if mates:
            _, _, d, p, g, n = min(mates)
            out.append(["series", int(d.strftime("%Y%m%d")), p, g, n])
        if soon:
            out.append(["soon", int(soon[-1][2].strftime("%Y%m%d")), soon[-1][1]])
        first = self.first.get(item)
        if first and first.strftime("%m%d") != "0101":      # the first of January is often a year alone
            for back in range(WEEK + 1):
                d = today - datetime.timedelta(days=back)
                n = d.year - first.year
                if (d.month, d.day) == (first.month, first.day) and n >= YEARS_FROM and n % YEARS_STEP == 0:
                    out.append(["years", n])
        return out[:KEPT]
