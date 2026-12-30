#!/bin/sh
set -eu
heme_scripts=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
. "$heme_scripts/toolchain.sh"
heme_toolchain native
exec blood "$@"
