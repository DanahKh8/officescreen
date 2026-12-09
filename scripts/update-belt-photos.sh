#!/usr/bin/env bash
# Copies the photos from the top section (hero) of the sadu.vc home page into
# images/belt/ and writes images/belt/photos.js, the list main.js reads.
#
# Run by .github/workflows/update-belt-photos.yml once a day; can also be run by hand:
#   bash scripts/update-belt-photos.sh
#
# Safe by design: if the page can't be read, too few photos are found or any
# download fails, nothing is changed and the current photos stay.
set -euo pipefail

SITE="https://sadu.vc"
PATTERN='src="/images/home/[^"]+\.webp"'   # how the hero photos appear in the page code
MIN_PHOTOS=3                                # fewer than this = something is wrong, keep current photos
DEST="images/belt"

cd "$(dirname "$0")/.."
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

curl -fsSL --retry 3 -A "OfficeScreen photo updater" "$SITE/" -o "$tmp/page.html"

# Photo paths in the order they appear on the site, each only once
grep -oE "$PATTERN" "$tmp/page.html" | sed -E 's/^src="//; s/"$//' | awk '!seen[$0]++' > "$tmp/paths.txt" || true
count=$(wc -l < "$tmp/paths.txt" | tr -d ' ')
if [ "$count" -lt "$MIN_PHOTOS" ]; then
    echo "Only $count hero photos found on $SITE - keeping the current photos." >&2
    exit 0
fi

mkdir -p "$tmp/photos"
names=()
while IFS= read -r path; do
    name="$(basename "$path" | tr -cd 'A-Za-z0-9._-')"
    curl -fsSL --retry 3 -A "OfficeScreen photo updater" "$SITE$path" -o "$tmp/photos/$name"
    # Must be a real WebP picture (starts with RIFF....WEBP), not an error page
    if [ "$(head -c 4 "$tmp/photos/$name")" != "RIFF" ] || [ "$(head -c 12 "$tmp/photos/$name" | tail -c 4)" != "WEBP" ]; then
        echo "$SITE$path is not a WebP picture - keeping the current photos." >&2
        exit 1
    fi
    names+=("$name")
done < "$tmp/paths.txt"

{
    echo "// Made by scripts/update-belt-photos.sh from the sadu.vc home page - don't edit by hand."
    printf 'var BELT_FILES = [\n'
    for n in "${names[@]}"; do printf '    "%s",\n' "$n"; done
    printf '];\n'
} > "$tmp/photos/photos.js"

rm -rf "$DEST"
mkdir -p "$DEST"
cp "$tmp/photos/"* "$DEST/"
echo "Saved ${#names[@]} photos to $DEST"
