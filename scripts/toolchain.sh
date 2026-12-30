#!/bin/sh
# Select existing tools without changing the machine's Xcode selection.
heme_toolchain() {
    if [ -z "${BLOOD_CC:-}" ]; then
        if [ "$1" = web ]; then
            for heme_clang in /opt/homebrew/opt/llvm/bin/clang /usr/local/opt/llvm/bin/clang; do
                if [ -x "$heme_clang" ]; then BLOOD_CC=$heme_clang; break; fi
            done
        elif [ -x /Library/Developer/CommandLineTools/usr/bin/clang ]; then
            BLOOD_CC=/Library/Developer/CommandLineTools/usr/bin/clang
        fi
        BLOOD_CC=${BLOOD_CC:-clang}
    fi
    export BLOOD_CC
    if [ "$(uname -s)" = Darwin ] && [ -z "${SDKROOT:-}" ]; then
        if [ -d /Library/Developer/CommandLineTools/SDKs/MacOSX.sdk ]; then
            SDKROOT=/Library/Developer/CommandLineTools/SDKs/MacOSX.sdk
        else
            SDKROOT=$(xcrun --show-sdk-path)
        fi
        export SDKROOT
    fi
    if [ "$1" = web ] && [ -z "${BLOOD_WASM_LD:-}" ]; then
        for heme_linker in /opt/homebrew/opt/lld/bin/wasm-ld /usr/local/opt/lld/bin/wasm-ld; do
            if [ -x "$heme_linker" ]; then export BLOOD_WASM_LD=$heme_linker; break; fi
        done
    fi
}
