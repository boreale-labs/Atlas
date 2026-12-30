#!/bin/bash
# The data branch's files as they are in <data-dir>, kept as a GitHub
# release: data-YYYY-MM-DD (data-YYYY-MM-DD-2… when a release already has
# the day's tag), tagged on the commit of main that made them, with
# each file attached on its own (platforms/switch/popular.json as
# platforms-switch-popular.json: a
# release's files have no folders), all of them in one zip
# (atlas-data-YYYY-MM-DD.zip, with its folders), and a SHA256SUMS.txt. The data branch
# keeps no history; these releases are its history, one a week, kept for
# good. Run again the same day, another release is made and the first one stays.
#
# Not all of sources/ goes in: its catalogs (Steam's apps, titledb, the
# stores', Wikidata's...) are collected again each week and weighed 309 MB of
# the 435 MB of the first release (2026-11-07). Only what cannot be collected
# again stays, the day's signals, listed below.
#
# Usage: tools/archive.sh <data-dir> <day> <out-dir>   (GH_TOKEN, GITHUB_SHA set)
set -eu
dir=$1; day=$2; out=$3
tag="data-$day"
rm -rf "$out"; mkdir -p "$out"
keep_sources="sources/igdb/games.json sources/igdb/popularity.json
  sources/msstore/gamepass.json sources/msstore/eaplay.json sources/steam-store/most-played.json
  sources/steamspy/apps.json sources/wikipedia/daily.json
  sources/wikipedia/monthly.json"
list=$(mktemp); trap 'rm -f "$list"' EXIT
(cd "$dir" && find . -type f -not -name .git -not -path './.git/*' -printf '%P\n') | sort |
  while IFS= read -r f; do
    case $f in
      sources/*) case " $(echo $keep_sources) " in *" $f "*) echo "$f";; esac;;
      *) echo "$f";;
    esac
  done > "$list"
while IFS= read -r f; do cp "$dir/$f" "$out/${f//\//-}"; done < "$list"
# The same files give the same zip: sorted, dates fixed.
python3 - "$dir" "$day" "$out/atlas-data-$day.zip" "$list" <<'PY'
import os, sys, zipfile
src, day, dest, listing = sys.argv[1:]
stamp = tuple(int(x) for x in day.split("-")) + (0, 0, 0)
names = sorted(l.rstrip("\n") for l in open(listing) if l.strip())
with zipfile.ZipFile(dest, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for n in names:
        info = zipfile.ZipInfo(n, stamp)
        info.compress_type = zipfile.ZIP_DEFLATED
        info.external_attr = 0o644 << 16
        with open(os.path.join(src, n), "rb") as f:
            z.writestr(info, f.read(), compresslevel=9)
PY
(cd "$out" && sha256sum -- * > ../SHA256SUMS.txt && mv ../SHA256SUMS.txt . && cat SHA256SUMS.txt)

files=$(wc -l < "$list" | tr -d ' ')
notes="Atlas' data files as published on $day: $files files, those of the \`data\` branch but the catalogs of \`sources/\` that every build collects again (\`platforms/switch/popular.json\` is \`platforms-switch-popular.json\` here; the zip keeps the folders). Their format is in docs/data-files.md."
# The tag pushed by git first, the release then made on it: the first run
# (2026-10-30) had the API refuse a release that made its own tag (403).
# Refused too when main moved during the run and changed a workflow ("without
# `workflows` permission", twice on 2026-12-24): the tag then goes on main as
# it is now, and the notes say which commit made the files.
push_tag() {
  git push --force origin "$GITHUB_SHA:refs/tags/$1" && return
  git fetch --quiet --depth 1 origin main
  git push --force origin "FETCH_HEAD^{commit}:refs/tags/$1" || return 1
  later=" Made by commit $GITHUB_SHA; the tag is on a later one."
}
later=""
# A published release is locked (GitHub's immutable releases): its files and its
# tag stay as they are, and its tag's name is never used again. So it is kept,
# and a second run of the day makes another one beside it. A draft left by a run
# that failed half way (the release made, not all its files sent) is of no use:
# deleted by id if GitHub lets us. It does not always: a draft answered 502 from
# the API and from the web page (2026-11-07), and `gh release delete` on its tag
# stopped the whole archive. A draft not deleted is left alone.
gh api --paginate "repos/$GITHUB_REPOSITORY/releases" --jq '.[] | select(.draft) | .id' |
  while IFS= read -r id; do
    gh api -X DELETE "repos/$GITHUB_REPOSITORY/releases/$id" >/dev/null ||
      echo "archive: draft $id not deleted, its tag is not reused" >&2
  done
# A tag a release still holds is not reused (nor can two drafts on one tag be
# told apart by `gh release upload`): data-YYYY-MM-DD-2, -3...
base=$tag; version=1
taken=$(gh api --paginate "repos/$GITHUB_REPOSITORY/releases" --jq '.[].tag_name')
while grep -qxF "$tag" <<<"$taken"; do
  version=$((version + 1)); tag="$base-$version"
done
push_tag "$tag"
title="Data of $day"
[ "$version" -eq 1 ] || title="$title, version $version"
# Made as a draft, the files sent one by one, then published: sending 200
# files in one `gh release create` ran into GitHub's secondary rate limit
# (403 on 2026-11-07, the release left as a draft). One file a second, and a
# file that gets the limit is sent again after a wait.
gh release create "$tag" --draft --verify-tag \
  --title "$title" --notes "$notes$later"
for f in "$out"/*; do
  n=0
  until gh release upload "$tag" "$f" --clobber; do
    n=$((n + 1))
    [ "$n" -lt 5 ] || { echo "archive: $f not sent after $n tries" >&2; exit 1; }
    sleep $((60 * n))
  done
  sleep 1
done
gh release edit "$tag" --draft=false --latest
