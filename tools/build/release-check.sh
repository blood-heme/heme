#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
tracked=$(git ls-files -ci --exclude-standard)
if [[ -n "$tracked" ]]; then
    printf 'Ignored outputs still tracked by Git\n%s\n' "$tracked" >&2
    exit 1
fi
if [[ $# -gt 0 ]]; then
    version=$1
    awk -v version="$version" '
        /^[0-9]+\.[0-9]+\.[0-9]+/ {
            if (++sections == 1 && $1 == version && $2 ~ /^\([0-9]{4}-[0-9]{2}-[0-9]{2}\)$/) found=1
        }
        found && sections == 1 && /^- .+/ { notes=1 }
        END { exit !notes }
    ' CHANGELOG || { echo "Add dated release notes for $version at the top of CHANGELOG below Unreleased." >&2; exit 1; }
    if git rev-parse -q --verify "refs/tags/v$version" >/dev/null || [[ -e "build/releases/HEME-$version-macOS-arm64.zip" ]]; then
        echo "Release already tagged or packaged. Choose a new version." >&2
        exit 1
    fi
fi
