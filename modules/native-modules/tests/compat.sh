#!/bin/sh
set -eu
[ "$(uname -s)" = Darwin ] || exit 0
cd "$(dirname "$0")/../../.."
out=build/native-compat
mkdir -p "$out"
src=modules/native-modules/tests
cc -Wall -Wextra -Werror -dynamiclib "$src/frozen.c" -o "$out/frozen.dylib"
cc -Wall -Wextra -Werror "$src/compat.c" -o "$out/compat"
"$out/compat" "$out/frozen.dylib"
