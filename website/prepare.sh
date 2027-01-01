#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
game="examples/13. Ion Wake"
HEME_WEB_SOFTWARE_RENDERER="$PWD/$game/Wake.cpu.js" ./heme build "$game" web
node "$game/test.mjs"
cp "$game/build/project.heme/build/web/game.js" website/public/ion-wake.js
