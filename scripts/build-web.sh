#!/bin/sh
set -eu
heme_root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
. "$heme_root/scripts/toolchain.sh"
heme_toolchain web
export HEME_WASM_LD=${BLOOD_WASM_LD:-wasm-ld}
export BLOOD_WASM_LD="$heme_root/scripts/wasm-link.sh"
heme_example=${1:-"$heme_root/examples/01. Display Sprite"}
heme_package=${2:-display_sprite}
python3 "$heme_root/scripts/generate-host.py" "$heme_example"
cd "$heme_example"
mkdir -p build/web/assets
cp assets/sprite.png build/web/assets/
blood build "$heme_package" --target wasm32-unknown-unknown --emit cdylib -o build/web/demo.wasm
cp hosts/web.js build/web/
python3 "$heme_root/scripts/bundle-web.py" "$heme_example"
printf '%s\n' "Built $heme_example/build/web/"
