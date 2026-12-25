#!/usr/bin/env bash
set -euo pipefail
# Build delight's local preview package. No deploy/publish happens here.
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT_DIR="${1:-$HOME/workspace/your_files}"
STAMP="$(date +%Y%m%d)"
NAME="elah-local-preview-${STAMP}"
WORK="$(mktemp -d /tmp/elah-preview.XXXXXX)"
trap 'rm -rf "$WORK"' EXIT
mkdir -p "$OUT_DIR" "$WORK/$NAME"
OUT_DIR="$(cd "$OUT_DIR" && pwd)" # §72 relative out dir must survive the cd below
cd "$ROOT"
node scripts/build_web.js
cp -R dist-web "$WORK/$NAME/elah-web"
cp docs/PREVIEW-PACKAGE.md "$WORK/$NAME/README-FIRST.md"
cp docs/BETA-PLAYTEST.md "$WORK/$NAME/BETA-TESTER-PACK.md"
cp docs/BETA-INVITE-RECRUITMENT.md "$WORK/$NAME/BETA-INVITE-RECRUITMENT.md"
cp docs/BETA-FEEDBACK-TRIAGE.md "$WORK/$NAME/BETA-FEEDBACK-TRIAGE.md"
cp docs/PLAY-LISTING-FINAL-DRAFT.md "$WORK/$NAME/PLAY-LISTING-FINAL-DRAFT.md"
cp docs/ANDROID-VERSION-PACKAGE-DECISION.md "$WORK/$NAME/ANDROID-VERSION-PACKAGE-DECISION.md"
cat > "$WORK/$NAME/README-FIRST.txt" <<'TXT'
ELAH local preview — read this first

1. Unzip this package.
2. Open a terminal in the unzipped folder.
3. Run: python3 -m http.server 8080 --directory elah-web
   (or: npx serve elah-web -l 8080)
4. Open http://localhost:8080/ in your browser.
5. Phone on same Wi-Fi: use your computer's local IP instead of localhost.

Strict chapter locking is on. Public online is hidden/disabled.
Realism is excluded from this public-safe preview pending per-file asset provenance; it remains a local-dev optional preview in source.
Nothing is sent automatically; beta reports are copy/download only.
TXT
(cd "$WORK/$NAME" && find . -type f ! -name SHA256SUMS.txt -print0 | sort -z | xargs -0 sha256sum > SHA256SUMS.txt)
# §73 atomic replace: a failed zip must not destroy the previous preview.
# §79: stage inside an unpredictable mktemp directory in OUT_DIR, never a
# predictable PID path a local process could pre-plant as a symlink for
# zip/sha256sum to follow.
STAGE="$(mktemp -d "$OUT_DIR/.elah-preview-stage.XXXXXX")"
TMP_ZIP="$STAGE/$NAME.zip"
TMP_SHA="$STAGE/$NAME.zip.sha256"
trap 'rm -rf "$WORK" "$STAGE"' EXIT
(cd "$WORK" && zip -qr "$TMP_ZIP" "$NAME")
mv "$TMP_ZIP" "$OUT_DIR/$NAME.zip"
sha256sum "$OUT_DIR/$NAME.zip" > "$TMP_SHA"
mv "$TMP_SHA" "$OUT_DIR/$NAME.zip.sha256"
cat "$OUT_DIR/$NAME.zip.sha256"
if command -v unzip >/dev/null 2>&1; then unzip -l "$OUT_DIR/$NAME.zip" | tail -n 5; fi
