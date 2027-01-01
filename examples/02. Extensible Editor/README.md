# Dynamically loaded Dial module

```sh
./heme module "examples/02. Extensible Editor"
./heme editor
```

In the standard editor, choose **File → Settings → Project → Modules → Add** and select
`build/module/dial_module.hemod` from this folder. **Node → Add → Examples → Dial** creates the
node. Rotation has a custom Angle control, wheel input and a preset popup;
Degrees is a normal Number field. Fields bind using the standard editor controls.
Reset and Delete are declared by Dial itself.

The ZIP archive contains `module.json`, a native `macos-arm64` library, a `wasm32`
module, and `module.mjs`, a browser/Node loader. The manifest lists the available
targets. Settings displays them and selects the native target on macOS.
Right-click Scene or Graph and choose **Add Node → Examples → Dial** to add it
there; Graph uses the clicked position.

`src/main.blood` exports the native module tables and the portable web entry.
`../shared/dial` owns runtime schemas
and behavior and depends only on HEME. `../shared/editor-extension` supplies the
optional controls. Removing the UI table leaves a usable generic inspector.
The WebAssembly interface exposes schemas, construction, typed values, ports and
actions as JSON; optional Blood UI controls remain native. Run the bundle smoke
check with `node "examples/02. Extensible Editor/tests/module-smoke.mjs"` from the
HEME root. See [the module API](../../modules/native-modules/README.md).

The native library and editor must use Blood 0.0.30 and the same HEME revision. Rebuild
both after changing engine/editor API layouts. Restart the editor to replace or
remove a loaded library. The build accepts an explicit folder outside HEME too;
no engine workspace registration is required.
