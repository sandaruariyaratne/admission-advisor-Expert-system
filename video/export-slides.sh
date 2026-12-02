#!/bin/bash
# Export every slide in slides/*.html to a 1920x1080 PNG in png/ using headless Google Chrome.
# Usage: ./export-slides.sh            (all slides)
#        ./export-slides.sh 03-why-es  (one slide)
set -euo pipefail
cd "$(dirname "$0")"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
PROFILE="$(mktemp -d)"
trap 'rm -rf "$PROFILE"' EXIT
mkdir -p png
for f in slides/${1:-*}.html; do
  name="$(basename "$f" .html)"
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
    --window-size=1920,1080 --virtual-time-budget=6000 --user-data-dir="$PROFILE" \
    --screenshot="$PWD/png/$name.png" "file://$PWD/$f?still" >/dev/null 2>&1
  echo "exported png/$name.png"
done
