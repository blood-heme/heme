#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
scene="examples/14. Stillwater"
./heme build "$scene" web
node "$scene/test.mjs"
cp "$scene/build/project.heme/build/web/game.js" website/public/stillwater.js

game="examples/G01. Ion Wake"
HEME_WEB_SOFTWARE_RENDERER="$PWD/$game/Wake.cpu.js" ./heme build "$game" web
node "$game/test.mjs"
cp "$game/build/project.heme/build/web/game.js" website/public/ion-wake.js

game="examples/G02. Last Fare"
./heme module "$game/game"
./heme build "$game" web
node "$game/test.mjs"
cp "$game/build/project.heme/build/web/game.js" website/public/night-ferry.js
