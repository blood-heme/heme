#!/bin/sh
set -eu
# LLVM 23's class-selector stubs require a newer linker than this Mac's SDK.
for argument in "$@"; do
    case "$argument" in
        *.m|*.mm)
            exec "${HEME_IR_CC:-/opt/homebrew/opt/llvm/bin/clang}" -fno-objc-msgsend-class-selector-stubs "$@"
            ;;
    esac
done
exec "${HEME_IR_CC:-/opt/homebrew/opt/llvm/bin/clang}" "$@"
