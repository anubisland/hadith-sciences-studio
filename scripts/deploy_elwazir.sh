#!/usr/bin/env bash
# Deploy the static site to https://hadith.elwazir.org (self-hosted Caddy on TrueNAS).
set -euo pipefail
cd "$(dirname "$0")/.."

SLUG=hadith
REMOTE=admin@ssh.elwazir.org
DEST=/mnt/ZFS/elwazir-apps/www/$SLUG
SSH_CMD='ssh -o ProxyCommand="cloudflared access ssh --hostname %h"'

OUT=$(mktemp -d)
trap 'rm -rf "$OUT"' EXIT

# Plain static site: copy only what is served at runtime.
cp index.html manifest.json sw.js "$OUT"/
cp -R assets audio css data icons js "$OUT"/
find "$OUT" -name '.*' -exec rm -rf {} +
chmod -R u=rwX,go=rX "$OUT"

if [ ! -f "$OUT/index.html" ]; then
  echo "index.html missing from build output; refusing to deploy" >&2
  exit 1
fi

eval "$SSH_CMD" "$REMOTE" "mkdir -p '$DEST'"
rsync -az --delete -e "$SSH_CMD" "$OUT"/ "$REMOTE:$DEST/"
echo "Deployed to https://$SLUG.elwazir.org/"
