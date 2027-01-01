# Module bundles

`./heme module /path/to/package` builds a `.hemod` ZIP archive under that
package's `build/module/`. The package exports a native entry and a portable
`<package>.web` entry; Example 02 demonstrates both. Outputs stay outside `src`.

| File | Purpose |
| --- | --- |
| `module.json` | Version, module ID and available target entries |
| `macos-arm64/<package>.dylib` | Native runtime schemas and optional editor controls |
| `wasm32/<package>.wasm` | Portable runtime module |
| `module.mjs` | Browser/Node loader for the portable entry |

Each manifest target declares `name`, its relative `file`, and its interface
`api` revision. The current native API is 5 and portable API is 1. The desktop
editor resolves `macos-arm64`; unavailable targets produce a project module
status and retain saved node data. Only `.hemod` files are accepted. Rebuild older modules and use
Locate in Settings to update existing project references. Only load
trusted archives. The native loader writes the verified target to a unique
temporary file, opens it, then unlinks it. The process reuses loaded libraries
by content digest until exit.
Native tables require Blood 0.0.30 and the same HEME revision as their host.

Nodes declare `NodeType.category`, defaulting to `General`. The editor uses the
same catalog categories for Node → Add and right-click Add Node menus. The Dial
example declares `Examples`; adding a type requires no menu changes.

## Shared SDK

Native API 5 and source runtime API 3 use
`pub fn register(api: heme.sdk.Api) -> heme.schema.Registry`.
Rebuild older archives. The ABI tag covers the host table, frame, registration
types and native exports. The editor ABI separately covers editor structures.
Keep `heme.modules.Exports { register }` in the native entry. See
[the Math module](../../stdlib/math/src/runtime.blood) for a complete runtime.

The loader hands each registration the host's typed callback table. Every
host-created frame also supplies it as `frame.sdk`. Bind a field to a local
function before calling it, for example `let add = api.add_node` followed by
`let _ = add(mut registry,node)`. Use `api.add_type` for conversions,
`frame.sdk.signal` for numeric descriptors, `frame.sdk.num(x)` for a
number, and `frame.sdk.read_tick` for the timer. The
[table definitions](../../src/sdk.blood) list the shared operations.
Keep callback addresses out of project data. Capture stable IDs and values.

Blood uses the HEME package for types at compile time. Direct calls to engine
functions can still link their implementation into a module. Prefer the SDK
table for shared work. Custom generic payload codecs specialize in the module.
Portable Wasm modules have independent memory and use the local SDK through
the JSON bridge. Standalone players link a single host with the required
runtime sources.

## Global Settings extensions

An editor module can pass an optional `global_settings` callback in
`heme.editor.ModuleUI`. The Global tab draws each loaded provider in its own
UI scope. The callback receives the module path, SDK availability, build
activity, the view and editor styles. It can use ordinary editor messages.
Global preferences remain accessible when a global module is disabled for
one project. Removing the module removes its settings section.

[Blood Script](../../contrib/blood-script/src/main.blood) demonstrates this
with **Fetch SDK**. Its `sdk-packages.json` lists the staged dependencies
included in the optional archive. The installer checks the module and editor
ABI, extracts the SDK under a content digest and switches the per-user
installation only after the files are in place. The compiler and standard
library remain part of the editor. No network connection is required.

## Versions and compatibility

Declare a semantic release in the package manifest alongside the name,
for example `version: "0.1.0"`. Rebuild with `./heme module <package-folder>`.
The builder writes the following independent values to `module.json`.

| Field | Meaning |
| --- | --- |
| `version` | ZIP manifest format. Current hosts require format 2. |
| `module_version` | Module author's release from the package manifest. |
| `engine_version` | HEME release used to build the archive, for diagnostics. |
| `native_abi` | Exact native layout identifier, stored as a decimal string to preserve all 64 bits. |
| `editor_abi` | Exact UI layout identifier for packages that depend on the editor. Empty for runtime-only packages. |
| `targets[].api` | Interface revision for the selected native or WebAssembly target. |
| `runtime_api` | API revision required for compiling bundled Blood source into a player. |

The editor checks the native target and ABI before opening a library. The
library still verifies the ABI and table size during registration. The web
loader checks its own target before instantiation. Standalone scene exports
check the portable runtime API before compiling module source.

A saved project-local requirement records the module ID and the release
last loaded successfully. Reopening accepts the same ID and versions in
the corresponding SemVer caret range. For example, 0.1.0 accepts 0.1.4 but
excludes 0.2.0. A compatible upgrade becomes the new minimum when saved.
Older projects without a recorded release acquire one on successful load.
Global discovery still follows configured archive paths.

Rebuild format 1 archives from source. Use **Locate** to restore a compatible
release for an unavailable module. Existing node data stays in the project.

## Value compatibility

Register a `heme.schema.Type` alongside the node types that consume it. The
editor and scene player consult these declarations when binding properties.
A shared representation uses `base`. Assignment to the base is implicit.
Opt in to the reverse direction with `accept_base`. For example, this type
stores exactly the same four numeric components as Vector4.

```blood
@derive(std.Json, heme.schema.ValueType)
@heme.schema.ValueType(id: "example.channels", label: "Channels",
    base: "heme.vector4", accept_base: true, columns: 2)
pub struct Channels { pub x: f64, pub y: f64, pub z: f64, pub w: f64 }
```

Register the result of `heme.schema.ValueType.contract<Channels>()` via the
SDK's `add_type` callback. Use `opaque: true` for a handle whose storage fields
should stay private. To reuse an existing editor, set its registry ID on the
type or property. For example, an integer-coded value can declare
`editor: "heme.control.choice", choices: "First|Second"`.
For a resource with one-based IDs, use `editor: "heme.control.resource"`
with `empty_label` and register the resource provider under the same type ID.


Color uses this same declaration with an optional `normalize` callback to
validate components and read older packed colors. The callback receives the
source value on either direction and returns a canonical payload or `.None`.
The registry assigns the destination type tag.

For a different representation, supply a direct conversion callback. The Dial
example declares these rules on its Angle type.

```blood
let angle = heme.schema.ValueType.contract<Angle>()
angle.conversions = [
    heme.schema.Conversion { other: heme.schema.NUMBER_VALUE, convert: as_degrees },
    heme.schema.Conversion { other: heme.schema.NUMBER_VALUE, incoming: true,
        explicit: true, convert: from_degrees }
]
let add_type = api.add_type
let _ = add_type(mut registry,angle)
```

Callbacks have signature `fn(heme.schema.Value) -> Option<heme.schema.Value>`.
Return a value tagged with the destination type, or `.None` to reject the input.
Keep callbacks pure. The editor also runs them to discover available bindings.
See [Dial callbacks](../../examples/shared/dial/src/node.blood).

Use `value.for_type(target, registry.values)` for automatic conversions.
Pass `true` as the third argument to permit an explicit conversion. In the
inspector, choose **Convert** beside a field in the binding picker. The saved
binding records that choice. Direct drag links only use implicit conversions.
Rules never chain, and ambiguous conversions fail. Event ports still require
the same kind because their callbacks exchange cell references, not values.

The Wasm catalog describes each type's base and rules. Call
`module.call({op: 'convert', kind: target, value, explicit: true}).value`
to request an explicit conversion inside the module. For standalone exports,
include the type declarations and callbacks in the module's `runtime.blood`.

## Portable entry

Export a public function with `@export("heme_module_web")` that forwards its
request and response byte slices to `heme.modules.web.call(register(heme.sdk.host()), request,
mut response)`. The bridge invokes the module's registered schema callbacks
inside the Wasm instance. It never serializes function pointers.

Use the host copy of `web/module.mjs` to read a HEME archive directly.
For example, `await loadArchive(await response.arrayBuffer())` loads the WASM
target in a browser with raw DEFLATE support. In Node, pass the Buffer from
`readFile`. The loader supports the builder's classic ZIP layout and checks
entry sizes and CRCs before instantiation.

The bundled loader also exports `loadModule(manifest, loadBytes)`. The second argument
loads a target's relative filename into bytes. The returned object's `call`
method accepts a request object and returns its decoded response. Supported
operations include catalog, convert, construct, describe, write, action, port,
connect/disconnect, activate, tick and preview. See `src/web_types.blood` for the
request/response structures and Example 02's `tests/module-smoke.mjs` for calls.

Frame integer slots and revisions use decimal strings to preserve all 64 bits
through JavaScript. The host retains the returned frame between calls. Custom
values use their registered codecs; the generic field metadata supplies types,
numeric constraints, vector members, ports and actions for a host inspector.
Optional native Blood UI widgets are not part of this portable interface.

Applications that statically depend on a Blood module compile it into their
normal web target. They do not need this dynamic-loading interface.
