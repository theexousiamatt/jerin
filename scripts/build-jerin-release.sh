#!/usr/bin/env bash
# Build, validate, and identify a release without publishing it.
set -euo pipefail
case "${1:-}" in
  staging)
    export VITE_SUPABASE_PROJECT_ID=hvnstyscziykayzadnzn
    export VITE_APP_URL=https://staging.usejerin.app
    other_ref=ilvqopsvyacegotplstw
    ;;
  production)
    export VITE_SUPABASE_PROJECT_ID=ilvqopsvyacegotplstw
    export VITE_APP_URL=https://workspace.usejerin.app
    other_ref=hvnstyscziykayzadnzn
    ;;
  *) echo "Usage: $0 staging|production" >&2; exit 2 ;;
esac
target="$1"
: "${VITE_SUPABASE_PUBLISHABLE_KEY:?Set the matching environment publishable key explicitly}"
case "$VITE_SUPABASE_PUBLISHABLE_KEY" in
  sb_publishable_*) ;;
  *) echo "Use a Supabase publishable key, not a server credential" >&2; exit 2 ;;
esac
export VITE_SUPABASE_URL="https://${VITE_SUPABASE_PROJECT_ID}.supabase.co"
export VITE_SUPABASE_ANON_KEY="$VITE_SUPABASE_PUBLISHABLE_KEY"
npm run build
test -s dist/index.html
test -f dist/.htaccess
grep -Rq "$VITE_SUPABASE_URL" dist/assets
grep -Rq "$VITE_APP_URL" dist/assets
if grep -Rq "$other_ref" dist/assets; then
  echo "Wrong environment identifier in compiled assets" >&2; exit 1
fi
if find dist -type f \( -name '.env*' -o -name '*.map' -o -name '*.pem' -o -name '*.key' \) | grep -q .; then
  echo "Unexpected private or debug files in build" >&2; exit 1
fi
if [ "$target" = staging ]; then
  printf 'User-agent: *\nDisallow: /\n' > dist/robots.txt
  if ! grep -q 'name="robots" content="noindex,nofollow"' dist/index.html; then
    sed -i 's|<head>|<head><meta name="robots" content="noindex,nofollow">|' dist/index.html
  fi
fi
sha="${GITHUB_SHA:-$(git rev-parse HEAD)}"
printf '{"source_sha":"%s","environment":"%s","app_url":"%s","project_ref":"%s"}\n' "$sha" "$target" "$VITE_APP_URL" "$VITE_SUPABASE_PROJECT_ID" > dist/release.json
echo "Verified $target build; no deployment performed."
