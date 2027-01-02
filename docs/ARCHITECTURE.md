# Architecture and design rules

These design notes describe the engine as of December 2026. See the [project README](../README.md) for current workflows.

## Runtime and application model

An application has an ordinary main that creates a Window, Renderer2D, Timer,
Sprite2D and their connections, then calls `heme.run()`. HEME owns scheduling and
the platform loop. Examples must not own a second loop, raw host state or timer
dispatch. Example-specific bobbing lives in `examples/shared/motion`, using
composition; it is not a Sprite2D method. Blood structs do not provide class
inheritance.

Rendering is explicit: timer tick can invoke render, and render completion can
invoke presentation. Connections are opt-in. Renderer/window relationships are
associations. `Window.embedded` lets the editor display a runtime framebuffer
without creating another top-level window.

Positions have an explicit optional target. A null target means world space;
a target makes the coordinate relative to that anchor. **There is no spatial
parenting.** Groups only describe graph membership and composite boundaries.
Scene and Graph are two views of the same active graph.

Sprite scale is a signed floating-point number: fractional, negative and zero
values are allowed without an arbitrary upper cap. Drawing clips iteration to
the visible framebuffer. Texture2D is an instanced shared resource, not a file
path stored on every sprite. Resource changes affect its users; UVRect belongs
to each sprite; Copy creates a separate resource.

## Schemas and extensions

Each node declares its own properties, value types, constraints, ports, actions,
category and constructors through `heme.schema`. Callbacks operate on runtime
Frame and never receive editor State, Preview or Blood UI. Built-ins use the
same public APIs as plugins. Do not introduce switches on node kind/name in the
core, editor, persistence or shared interactions.

`NodeType.describe` returns a Description. A Property contains an Input with a
whole Field, optional member fields, columns/span hints and related keys. Fields
own stable keys, type IDs, limits, steps, validation and read/write callbacks.
Ports own payload metadata, invocation/association callbacks and multiplicity.
Actions own callbacks or generic document commands such as `node.delete`.
Numeric metadata can use `@derive(heme.schema.Numeric)` and
`@heme.schema.Numeric(min: 0, max: 100, step: "0.5")`. Blood 0.0.24 attributes
accept integer min/max literals; direct Field metadata supports decimal bounds.

Pure `NodeType.construct` factories return Blueprint cells, initialization, jobs
and links. Static assembly also supports the open Constructors service.
`Description.activate` rebuilds jobs and resets cached associations after loading.
Do not serialize callbacks or native addresses.

The editor Catalog imports runtime declarations. Optional registered ValueType
controls add inline editors, popups, events, wheel handling and preparation;
they do not define a node's properties. ResourceType supplies resource listing,
inspection, typed drags, preparation and snapshot/restore. ValueEffects handles
filesystem work through an open service. New node/value/resource types must not
require editing central engine/editor dispatch.

`examples/shared/dial` is the runtime-only plugin and depends only on HEME.
`examples/shared/editor-extension` adds optional Angle UI controls. Dial must
remain usable with the generic inspector when those controls are absent.

## Bindings and graph interaction

Any compatible value field can bind, including whole values and components.
Value binding is distinct from assigning a coordinate target. The generic Bindings
graph applies typed field adapters and rejects cycles. Chain buttons belong next
to inputs; a whole vector binding is separate from X/Y/Z component bindings.
Bound inputs show their source, become read-only, and double-click to unlink.

Scene drags and Cmd/Ctrl graph drags can supply typed reference/value candidates.
Hovering a destination node exposes its inspector while preserving the dragged
source. Valid targets highlight; invalid drops do nothing. Field types remain
visible. Numbers support wheel steps and modifiers. Colors use a popup with alpha.

Graph supports zoom, pinch, pan, port dragging, multiselection and grouping.
A group becomes one composite node with relevant boundary ports; double-click
enters its internal graph. Dashed implicit boundary links cannot be disconnected
inside the group. Change the real connection in the enclosing graph.

File/Edit/View are native menus. Node → Add and Scene/Graph context menus derive
their category groups from NodeType.category. Scene collapses at the left edge;
Graph toggles at the bottom. Settings is a modal over the workspace.
Keep standard text-editing and Window menus working. Use native file pickers.
The bottom status bar shows the latest error/notice without instruction clutter.

## Projects and modules

`.heme` project files are versioned JSON. They retain stable cell slots, property
snapshots and opaque value data, resource payloads/texture pixels, graph membership
and positions, port-name connections and property/member-key bindings. The file
and runtime layout versions are currently both 1.

Modules can be global or project-specific. Global paths stay in user settings. Relative module paths resolve against the project
file and rebase on Save As. Switching projects rebuilds the catalog from its base
plus global modules and that project's module list. Native image residency must not imply global
catalog availability. Saves are atomic; failed/cancelled operations preserve the
current document.

An unavailable module makes its nodes read-only placeholders. Saving must retain
their opaque data, state slots, resources and inactive connections/bindings.
Locate/Reload recovers compatible nodes and links. Unknown types/ports are also
retained. An explicit user deletion can remove a placeholder.

Current `.hemod` bundles are ZIP archives with module.json, native and WASM
targets, and module.mjs. Native modules expose runtime registration and optional
editor UI function tables through independent v2 requests under v1 discovery.
Registration submits module-local descriptors to a host sink. The runtime and
editor pass nonescaping borrows with fixed dispatch tables. Private host
storage can change independently. Public Blood 0.0.30 SDK layouts are
negotiated at load time. See the
[native protocol](../modules/native-modules/README.md).
Native images remain pinned until exit. Unloading/hot replacement is not supported.

The portable WASM entry uses JSON requests/responses and calls schema callbacks
inside the instance. Native function addresses never cross that boundary. Frame
integer slots/revisions use decimal strings for JavaScript 64-bit fidelity.
Optional native Blood UI controls remain platform-specific. **Ordinary Blood
dependencies still compile into web applications normally.** This dynamic module
interface is not a restriction on application compilation and is not a complete
browser editor.

## Source map

| Area | Source |
| --- | --- |
| Public built-in registrations | `src/builtins.blood` |
| Runtime frames, scheduling, graph, signals, bindings | `src/runtime/`, `src/core/` |
| Node schema APIs and numeric deriver | `src/schema/` |
| Built-in behavior and node schemas | `src/nodes/`, `src/runtime/*_schema.blood` |
| Public value types | `src/types/` |
| Engine-owned app hosts and generated entry templates | `modules/app/` |
| Optional PNG loading | `modules/png/` |
| Build/staging/package logic | `tools/build/src/` |
| Module bundle build | `tools/build/src/module.blood` |
| Module manifest resolution and native loader | `modules/native-modules/src/bundle.blood`, `modules/native-modules/native/loader.c` |
| Portable module protocol and host | `modules/native-modules/src/web*.blood`, `modules/native-modules/web/module.mjs` |
| Editor catalog/schema adaptation | `tools/editor/src/catalog*.blood`, `tools/editor/src/schema_adapter.blood` |
| Editor project persistence and settings | `tools/editor/src/project*.blood` |
| Editor module loading | `tools/editor/src/modules.blood` |
| Graph paint/input, composites and connections | `tools/editor/src/graph*.blood`, `composites.blood`, `connections.blood`, `boundary_view.blood` |
| Native menus and context menus | `tools/editor/src/menu.blood`, `node_categories.blood`, `context_view.blood`, `tools/editor/native/menu.m` |
| Native dialogs and pinch events | `tools/editor/native/files.m`, `gestures.m` |
| Runtime-only plugin and optional controls | `examples/shared/dial/`, `examples/shared/editor-extension/` |

See [module details](../modules/native-modules/README.md) and
[extension APIs](../examples/shared/editor-extension/README.md) for more.
