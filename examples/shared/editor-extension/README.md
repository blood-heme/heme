# Node schemas and optional value editors

`../dial` is a runtime-only plugin. Its manifest depends only on HEME. It owns
Angle, the Dial node, Rotation and Degrees properties, typed event ports, Reset
and Delete actions, validation, and construction. It does not import the editor
or Blood UI.

This companion package supplies an optional Angle control, wheel behavior and a
popup with quarter-turn presets. The Dial works with the generic inspector even
when these custom controls are absent.

```sh
./heme module "examples/02. Extensible Editor"
./heme editor
```

Use File → Settings → Project → Modules → Add to choose `examples/02. Extensible Editor/build/module/dial_module.hemod`.
The existing editor gains Dial and the Angle controls. Example 02 is a shared-library
entry point, with no custom editor executable. Absolute project folders outside
HEME work as well. Generated sources and outputs stay in the module's `build/module/`.

## Runtime API

A package registers its value types and `heme.schema.NodeType` descriptors in a
`heme.schema.Registry`. `describe(cell, frame)` returns the node's Description:
its name metadata, properties, types, ports, actions and declared capabilities.
The built-in Window, Renderer2D, Sprite2D, Timer and Group use this same API.

Each `Property` contains an `Input`: the whole `Field`, optional member fields,
column/span hints and related-property keys. Fields declare stable keys, type
IDs, labels, numeric limits, steps, read-only flags and callbacks. Callbacks read
or modify `runtime.Frame`; they never receive editor state. `Field.set` applies
validation, numeric constraints and the node's write callback outside the editor.

Ports own payload IDs, names, multiplicity and association/invocation callbacks.
Actions own labels, affected property keys and runtime callbacks. Generic document
actions can declare commands such as `node.delete` or `graph.open`.

NodeType.construct is an optional pure factory returning a Blueprint with initial
cells, drivers, reactions, initialization and links. New cells are numbered from
Context.frame.cells.len(). The editor allocates the declared state and adapts the
description. Dial uses this path, including when loaded from a native library.

Static construction also supports the open `heme.schema.Constructors` service. Each node module
handles its own ID and delegates other IDs to the previous provider. Context
supplies the runtime arena, existing descriptions and default capabilities. A
Blueprint returns a description, optional frame initialization and declared links.
The editor adapts those records without switching on node types.
Descriptions can supply activate(cell, mut frame) to rebuild drivers/reactions and
reset cached associations when a saved project opens. ResourceType supplies
snapshot/restore callbacks for resource metadata; unknown resource payloads remain
in the project when their module is unavailable.

## Editor API

`Catalog.register_nodes(registry)` imports runtime declarations. Optional ValueType
registrations supply controls for a value type; they do not declare a node's
properties. The default editor displays and edits JSON for an unknown value type.

Controls emit `EditorEvent` messages with a name and a `heme.schema.Value` payload.
`OpenValuePopup` selects that field's registered popup. Reuse `bound_input`,
`field_input_drag` and `binding_handle` for normal binding and wheel behavior.
`editor_data` holds per-field drafts or popup state.

Resource kinds register ResourceType callbacks for listing, inspection, events,
typed drag values and preparation. Filesystem effects use the open ValueEffects
service. Resource editors can allocate an external texture slot and enqueue a
ValueUpload; the host uploads it without knowing the resource type.

The test suite verifies the runtime schema without UI dependencies, generic
inspection and action invocation without custom controls, and the optional custom
control/popup. Example 02 exports `heme_module_v1`. The runtime adapter
submits its local descriptors to a host-owned registration sink. An optional
editor table registers controls using the same Catalog API. Both tables contain ordinary Blood callbacks and require the
same compiler and compatible capabilities as the host. Libraries stay loaded until exit so
existing nodes and bindings retain valid callbacks. Modules belong to projects;
missing libraries retain read-only node data through saves. Hot replacement and
unloading are not implemented.
