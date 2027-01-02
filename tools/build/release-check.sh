#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
versions=modules/native-modules/src/project_versions.blood
editor=$(awk -F'"' '/^pub const EDITOR_VERSION:/ {print $2}' "$versions")
engine=$(awk -F'"' '/^pub const ENGINE_VERSION:/ {print $2}' "$versions")
blood=$(awk -F'"' '/^pub const BLOOD_VERSION:/ {print $2}' "$versions")
web=$(awk -F"'" '/^export const ENGINE_VERSION =/ {print $2}' modules/native-modules/web/module.mjs)
if [[ -z "$editor" || -z "$engine" || -z "$blood" || "$engine" != "$web" ||
      "$engine" != "$(awk -F'"' '/version:/ {print $2}' package.blood)" ||
      "$blood" != "$(awk -F'"' '/toolchain:/ {print $2}' workspace.blood)" ]]; then
    echo "Sync $versions and the web module host with package.blood and workspace.blood." >&2
    exit 1
fi
tracked=$(git ls-files -ci --exclude-standard)
if [[ -n "$tracked" ]]; then
    printf 'Ignored outputs still tracked by Git\n%s\n' "$tracked" >&2
    exit 1
fi
if [[ $# -gt 0 ]]; then
    version=$1
    if [[ "$editor" != "$version" ]]; then
        echo "Set EDITOR_VERSION in $versions to $version before building." >&2
        exit 1
    fi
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
