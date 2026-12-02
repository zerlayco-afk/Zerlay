#!/usr/bin/env bash
# Builds a single self-contained HTML file of the home page (for static preview hosts).
# The real site deploys normally with `npm run build`; this is only for previews.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
# copy the project without server-only routes (the app, admin, auth and API need a server + database)
tar -C "$ROOT" --exclude=node_modules --exclude=.next --exclude=out --exclude=app/api --exclude=app/app --exclude=app/admin --exclude=app/login --exclude=app/signup --exclude=app/forgot-password --exclude=app/reset-password --exclude=app/verify-email --exclude=app/pricing --exclude=app/u --exclude=app/onboarding --exclude=app/pay --exclude=app/demo -cf - . | tar -xf - -C "$WORK"
ln -s "$ROOT/node_modules" "$WORK/node_modules"
(cd "$WORK" && PREVIEW_EXPORT=1 NEXT_PUBLIC_WAITLIST_ENDPOINT=none npx next build >/dev/null)
mkdir -p "$ROOT/preview"
python3 "$ROOT/scripts/bundle-preview.py" "$WORK/out" "$ROOT/preview/index.html"
echo "Preview written to preview/index.html"
