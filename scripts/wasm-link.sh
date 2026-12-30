#!/bin/sh
set -eu
exec "${HEME_WASM_LD:-/opt/homebrew/opt/lld/bin/wasm-ld}" --allow-undefined "$@"
