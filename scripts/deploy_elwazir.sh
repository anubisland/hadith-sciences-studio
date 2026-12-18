#!/usr/bin/env bash
# Deploy the static site to https://hadith.elwazir.org (self-hosted Caddy on TrueNAS).
set -euo pipefail
cd "$(dirname "$0")/.."

SLUG=hadith
REMOTE=ssh.elwazir.org
DEST=/mnt/ZFS/elwazir-apps/www/$SLUG

OUT=$(mktemp -d)
trap 'rm -rf "$OUT"' EXIT

# Plain static site: copy only what is served at runtime.
cp index.html manifest.json sw.js "$OUT"/
cp -R assets audio css data icons js "$OUT"/
find "$OUT" -name '.*' -exec rm -rf {} +

if [ ! -f "$OUT/index.html" ]; then
  echo "index.html missing from build output; refusing to deploy" >&2
  exit 1
fi

# mktemp is 0700 and macOS rsync has no --chmod: make everything world-readable for Caddy.
chmod -R u=rwX,go=rX "$OUT"
# Refuse symlinks: they could point outside the staged tree once on the server.
links=$(find "$OUT" -type l)
[ -z "$links" ] || { echo "symlinks in staged output; refusing to deploy:" >&2; echo "$links" >&2; exit 1; }

ssh "$REMOTE" "mkdir -p '$DEST'"
rsync -az --safe-links --delete-excluded --delete -e ssh "$OUT"/ "$REMOTE:$DEST/"
echo "Deployed to https://$SLUG.elwazir.org/"
