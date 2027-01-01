# Status, validation and pending work

Snapshot: December 30, 2026. This records the last implementation session's
results, checked against local source and available logs while writing the
handoff. No builds were rerun for this documentation-only handoff.

## Implemented

- Example 01 displays a real PNG on native macOS and the web. Main configures
  nodes and calls `heme.run()`; engine-owned hosts and generated glue live outside
  application src. Explicit external project folders are supported.
- Nodes own runtime schemas, types, numeric constraints, ports, actions,
  construction and activation. Built-ins and plugins share the registration APIs.
  Catalog, value controls and resource editors are extensible.
- Editor provides embedded preview, resizable panels, Scene sidebar and Resources dock,
  toggleable bottom Graph, property inspector, typed whole/member bindings,
  texture instances/UV editing, popup color/Angle controls, alpha, numeric wheel
  input, pinch/pan/zoom, multiselection and composite groups.
- Window fullscreen is a bindable node property. It controls the application
  window/embedded preview, rather than being a command to fullscreen the editor.
- Projects save/open through native dialogs, track unsaved changes, and manage
  project-local modules. Missing module data survives save and can be recovered.
- Native File/Edit/View menus, modal Project Settings and dock panel toggles
  replace the earlier horizontal action strips.
- Right-click Scene or Graph opens Add Node → Category → Type. Nodes declare
  category; new Graph nodes use the click's world coordinates. Applicable targets
  also offer Disconnect. Outside click dismisses the native context menu.
- Graph cards now have separate paint groups. A front card covers rear text;
  this fixes the user's screenshot where Timer/Sprite labels bled through Dial.
- Example 02 builds one module bundle with macos-arm64 and wasm32 targets plus
  a manifest and portable loader. The standard editor loads its native target;
  Project Settings displays available targets. This is not another custom editor.

## Verified baseline

| Check | Last observed result |
| --- | --- |
| `./heme test` | 60 passed, 0 failed, 0 refused; 15 results cached |
| `./heme check` | Passed |
| `./heme lint` | Passed; existing advice-level diagnostics remain |
| `./heme editor --build` | Signed macOS app built |
| `./heme module "examples/02. Extensible Editor"` | Native and WASM targets built |
| Example 02 `tests/module-smoke.mjs` | Passed target files, catalog/category, construction, typed field edits, uint64 preservation, ports and actions; WASM imports empty |
| `./heme smoke "examples/01. Display Sprite"` | Native and WASM: 120 frames, 3384 sprite pixels, matching hash `a96089cd` |
| Temporary native module/project host | Loaded custom UI, saved two connected/bound Dial nodes, moved bundle, reopened missing, saved without loss, relocated bundle, restored fields/edges/bindings, switched to an isolated blank project |
| Native GUI review | Verified menus, settings modal, panel controls, overlapping cards, Scene/Graph nested add menus, graph placement and outside-click dismissal |

The GUI review used `/tmp/heme-menu-review/HEMEEditor.app`, with a separate bundle
identifier `dev.heme.editor.menuReview`. Original user sessions were preserved.
Temporary files and logs are evidence, not permanent dependencies or new tooling
that Codex must maintain.

Available logs from that session include:

- `/tmp/heme-final-tests.log`, `/tmp/heme-final-check.log`, `/tmp/heme-final-lint.log`
- `/tmp/heme-final-editor.log`, `/tmp/heme-final-bundle.log`
- `/tmp/heme-final-wasm-module.log`, `/tmp/heme-final-app-smoke.log`
- `/tmp/heme-final-project-build.log`, `/tmp/heme-final-project-run.log`

The temporary native project fixture is `/tmp/heme-module-host/src/main.blood`.
Its generated app was run as a headless test host. Its disposable project data is
under `/tmp/heme-project-smoke/`; the fixture moves a copied bundle. Reusing the
fixture requires resetting those test inputs. Do not rely on `/tmp` surviving a
restart; a durable regression test can be added if the next change needs it.

## Module packaging update

The builder and editor now use `.hemod` ZIP archives exclusively. See
[the module guide](../../modules/native-modules/README.md) for the format,
native image lifetime and portable loader.

## Deferred by request — CPU execution of custom WGSL

Keep custom shader CPU compilation on the backlog. The CPU fallback currently
treats custom materials as Unlit. Revisit lowering Naga IR to Cranelift for
native CPU execution, with compiled shader caching. Verify parameter values,
indexed sampleSlot reads, per-object overrides and UV behavior against the GPU
using the Tidal Opal demo. Browser CPU fallback needs a separate execution path.

## Known limitations and cleanup observations

- Native host/loader/editor integrations currently target macOS ARM64. The bundle
  manifest can describe targets but Windows/Linux native targets are not provided.
- The portable WASM protocol is implemented and exercised in Node. A full web
  editor and cross-instance runtime module graph host are not delivered. Native
  custom Blood UI widgets do not become portable simply by packaging the module.
- Module unloading and hot replacement are not supported. Restart the host to
  replace a loaded native image; rebuild host/module after ABI changes.
- Current runtime ABI: `0x48454d4500240004` in
  `modules/native-modules/src/modules.blood`. Editor UI ABI:
  `0x48454d4500241006` in `tools/editor/src/modules.blood`. Bundle format version 1;
  manifest target API revisions native 4 / WASM 1. These are different version axes.
- Project format/runtime versions are both 1. Stable runtime slots are persisted;
  do not promise layout-independent migration or blindly bump versions.
- Runtime storage is bounded. Rendering supports Metal, WebGPU and CPU. Do not infer mature 3D
  or unrestricted multiwindow support from the long-term engine goals.
- Category menus currently group one category string per node; slash-separated
  recursive category paths are not implemented. A recursive Menu callback attempt
  hit compiler limitations; the current category submenu implementation passes.
- In the portable JSON protocol, frame integer slots and revisions are strings.
  Some IDs/sentinels and reaction `seen` values remain numeric u64. Audit that
  boundary if generalizing it to composite ROOT sentinels or large counters;
  the current Dial smoke does not cover every protocol operation.
- A `tools/editor/src/field_drop.blood.tmp` file exists. It is not the active Blood
  source. Review it before cleanup; it was left untouched by this handoff.
- The current workspace has no `.git` directory. Previous requests to push to a
  private personal GitHub repository are conversation history, not verified local
  repository state. Do not overwrite or discard the working files to recover Git.

## Implementation pitfalls already encountered

- Native Blood callback tables need matching compiler/layouts. `std.hot` boxes
  rejected function values as Storable; the working implementation uses a Copy
  function table passed through the native ABI. Native module build uses `--dev
  --emit dylib --state-type heme.modules.Exports`; host exports its runtime with
  `--export-rt`. Read the builder before changing these flags.
- Blood 0.0.24 rejects a standalone `--export-memory` build flag. WASM memory and
  allocation exports needed by the loader are already emitted by the working build.
- Native context popup creation cannot assume `NSApp.keyWindow` exists: Blood's
  visible editor had neither key nor main window. `native/menu.m` falls back to
  a visible ordered window. Right-click events were arriving correctly.
- Graph text and marks shared in one paint group produced rear text above front
  cards. Keep separate per-card groups and marquee ordering.
- Launch GUI apps through Finder/Launch Services or an appropriate desktop tool;
  invoking the GUI executable directly from the earlier sandbox aborted AppKit
  initialization. Headless test executables are a separate case.
- Rebuilding the same app bundle does not refresh an already running process.
  GUI tests need the new binary in a separate review app, without terminating the
  user's original session. Do not leave temporary logging in production source.

## Future improvements for numeric graphs

- Measure memory per node and per undo step on large arithmetic graphs. Explore compact storage for scalar inputs and intermediate values in place of full runtime cells.
- Compile pure expression chains into an evaluation plan. Reuse intermediate results, fold constants and preserve editable nodes and bindings for debugging. Compare the results and memory costs with the current evaluator.
