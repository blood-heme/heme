#!/bin/bash
# Run ./heme editor --build first. Package the editor without the developer checkout.
set -euo pipefail
cd "$(dirname "$0")/../.."
version=${1:?Pass a version such as 0.1.0-alpha.4}
if [[ ! "$version" =~ ^([0-9]+\.[0-9]+\.[0-9]+)-alpha\.([1-9][0-9]*)$ ]]; then
    echo "Expected X.Y.Z-alpha.N" >&2
    exit 1
fi
base=${BASH_REMATCH[1]}
build=${BASH_REMATCH[2]}
bash tools/build/release-check.sh "$version"
mkdir -p build/releases
stage=$(mktemp -d "$PWD/build/releases/stage.XXXXXX")
folder="$stage/HEME"
app="$folder/HEMEEditor.app"
zip="HEME-$version-macOS-arm64.zip"
mkdir -p "$folder/Ion Wake/Modules"
ditto --noextattr --noqtn build/editor/HEMEEditor.app "$app"
unlink "$app/Contents/Resources/BuilderRoot"
plutil -replace CFBundleShortVersionString -string "$base" "$app/Contents/Info.plist"
plutil -replace CFBundleVersion -string "$build" "$app/Contents/Info.plist"
plutil -replace LSMinimumSystemVersion -string 15.0 "$app/Contents/Info.plist"
for file in "$app/Contents/Resources/Blood/blood" "$app"/Contents/MacOS/* "$app"; do
    codesign --force --sign - "$file"
done
for item in project.heme Scenes Resources Arena.lua Wake.wgsl Wake.cpu.js README.md; do
    ditto --noextattr --noqtn "examples/G01. Ion Wake/$item" "$folder/Ion Wake/$item"
done
cat > "$folder/Read Me.txt" <<END
HEME Editor $version
Apple Silicon, macOS 15 or later. This alpha is ad hoc signed and not notarized.
Move HEMEEditor.app to Applications and keep Ion Wake in a writable folder.
In HEME, choose File > Open and select the Ion Wake folder. Switch to Interact
and click inside the game. Move with WASD, aim and fire with the mouse, and
press Space after five kills. Switch to Edit to inspect the scene.

This preview is for editing and running scenes. Desktop and web exports
require a development build from a HEME checkout. Back up projects before
editing. Only load projects and native modules you trust.

Documentation at https://heme.jameslandrum.com/docs/
Blood licenses and notices are in HEMEEditor.app/Contents/Resources/Blood.
END
cargo metadata --offline --locked --manifest-path tools/naga/Cargo.toml --format-version 1 --filter-platform aarch64-apple-darwin |
python3 -c '
import json,sys
from pathlib import Path
for dep in json.load(sys.stdin)["packages"]:
    if not dep["source"]: continue
    print(dep["name"],dep["version"],dep["license"])
    print("https://crates.io/crates/"+dep["name"]+"/"+dep["version"])
    for path in sorted(Path(dep["manifest_path"]).parent.iterdir()):
        if path.name.upper().startswith(("LICENSE","NOTICE","COPYING")) and path.is_file():
            print(path.read_text())
' > "$folder/Shader compiler notices.txt"
ditto -c -k --keepParent --noextattr --noqtn "$folder" "$stage/$zip"
ditto -x -k "$stage/$zip" "$stage/check"
check="$stage/check/HEME/HEMEEditor.app"
codesign --verify --deep --strict "$check"
icon=$(plutil -extract CFBundleIconFile raw "$check/Contents/Info.plist")
cmp tools/editor/assets/HEME.icns "$check/Contents/Resources/$icon"
test -x "$check/Contents/MacOS/HEMEEditor"
test -f "$stage/check/HEME/Ion Wake/project.heme"
"$check/Contents/Resources/Blood/blood" --version
mv "$stage/$zip" build/releases/
cd build/releases
shasum -a 256 "$zip" | tee "$zip.sha256"
