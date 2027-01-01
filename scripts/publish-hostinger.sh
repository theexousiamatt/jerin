#!/usr/bin/env bash
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
case "${1:-}" in
  staging) branch=codex/jerin-staging-static ;;
  production) branch=codex/hostinger-static ;;
  *) echo "Usage: $0 staging|production --publish" >&2; exit 2 ;;
esac
[ "${2:-}" = "--publish" ] || { echo "Use scripts/build-jerin-release.sh for a preview build" >&2; exit 2; }
: "${JERIN_APPROVED_RELEASE_SHA:?Set the approved exact source commit}"
: "${JERIN_EXPECTED_ARTIFACT_SHA:?Set the current target artifact commit as rollback anchor}"
[ "$(git rev-parse HEAD)" = "$JERIN_APPROVED_RELEASE_SHA" ] || { echo "Source changed after approval" >&2; exit 1; }
[ -z "$(git status --porcelain)" ] || { echo "Working tree not clean" >&2; exit 1; }
npm run test
npm run verify:access:local
npx tsc -p tsconfig.app.json --noEmit
bash scripts/build-jerin-release.sh "$1"
publish_dir="$(mktemp -d)"
trap 'rm -rf "$publish_dir"' EXIT
remote_url="$(git remote get-url origin)"
git clone --quiet --single-branch --branch "$branch" "$remote_url" "$publish_dir"
[ "$(git -C "$publish_dir" rev-parse HEAD)" = "$JERIN_EXPECTED_ARTIFACT_SHA" ] || { echo "Artifact changed after approval; refusing overwrite" >&2; exit 1; }
git -C "$publish_dir" rm -r --ignore-unmatch . >/dev/null
cp -a dist/. "$publish_dir/"
git -C "$publish_dir" add -A
if git -C "$publish_dir" diff --cached --quiet; then
  echo 'Hostinger build is already current.'
  exit 0
fi
git -C "$publish_dir" commit -m "Publish Jerin $1 release from $JERIN_APPROVED_RELEASE_SHA"
# Normal fast-forward push; remote changes cause a refusal, never a force push.
git -C "$publish_dir" push origin "HEAD:refs/heads/$branch"
