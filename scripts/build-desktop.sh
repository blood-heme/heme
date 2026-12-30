#!/bin/sh
set -eu
heme_root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
. "$heme_root/scripts/toolchain.sh"
# The image decoder needs upstream LLVM; compile Cocoa with Apple's compiler.
if [ -z "${BLOOD_CC:-}" ] && [ -x /opt/homebrew/opt/llvm/bin/clang ]; then
    export BLOOD_CC=/opt/homebrew/opt/llvm/bin/clang
fi
heme_toolchain native
heme_host_cc=${HEME_HOST_CC:-/Library/Developer/CommandLineTools/usr/bin/clang}
if [ "$(uname -s)" != Darwin ]; then
    echo 'The initial desktop host is macOS; the Blood engine and web target are portable.' >&2
    exit 1
fi
heme_example=${1:-"$heme_root/examples/01. Display Sprite"}
heme_package=${2:-display_sprite}
python3 "$heme_root/scripts/generate-host.py" "$heme_example"
cd "$heme_example"
mkdir -p build/desktop/assets
cp assets/sprite.png build/desktop/assets/
blood build "$heme_package" --emit staticlib --emit-header build/desktop/demo.h -o build/desktop/libdemo.a
"$heme_host_cc" -isysroot "$SDKROOT" -fobjc-arc -O2 -Wall -Wextra -I build/desktop \
    hosts/macos.m build/desktop/libdemo.a -framework Cocoa -framework QuartzCore \
    -o build/desktop/display-sprite
printf '%s\n' "Built $heme_example/build/desktop/display-sprite"

heme_app=build/desktop/HEME-Display-Sprite.app
mkdir -p "$heme_app/Contents/MacOS/assets"
cp build/desktop/display-sprite "$heme_app/Contents/MacOS/"
cp assets/sprite.png "$heme_app/Contents/MacOS/assets/"
cp hosts/Info.plist "$heme_app/Contents/Info.plist"
