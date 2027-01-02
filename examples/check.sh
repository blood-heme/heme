#!/bin/bash
# Run from a checkout with the desktop and web toolchains installed.
set -euo pipefail
cd "$(dirname "$0")/.."
unset HEME_WEB_SOFTWARE_RENDERER
./heme module contrib/blood-script
for project in examples/[0-9][0-9].* examples/G[0-9][0-9].*; do
    echo "Checking $project"
    case "$project" in
        examples/01.*)
            ./heme build "$project"
            node "$project/tests/web-smoke.mjs"
            ;;
        examples/02.*)
            ./heme module "$project"
            node "$project/tests/module-smoke.mjs"
            ;;
        examples/03.*)
            for scene in "$project"/*.heme; do
                ./heme build "$scene"
            done
            node "$project/tests/player.mjs"
            ;;
        *)
            if [[ -f "$project/game/package.blood" ]]; then
                ./heme module "$project/game"
            fi
            if [[ -f "$project/Wake.cpu.js" ]]; then
                HEME_WEB_SOFTWARE_RENDERER="$PWD/$project/Wake.cpu.js" ./heme build "$project"
            else
                ./heme build "$project"
            fi
            node "$project/test.mjs"
            ;;
    esac
done
