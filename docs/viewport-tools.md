# Extending the desktop viewport

Every editor includes the standard Transform tool. It registers through
`Catalog.register_tool` in the base catalog. Additional tools use exactly
that method in a module's `ModuleUI.register` callback. Disabling a provider
removes its registrations when the editor rebuilds the catalog.

## Register a tool

Start with [Plan View](../contrib/plan-view/src/main.blood) and its
[package](../contrib/plan-view/package.blood). A tool-only module publishes
a registry with a label and category and no runtime node types. Keep UI
callbacks in the editor entry point. Standalone builds link runtime sources
for the node types used by the project. They have no need for the editor.

```blood
priv fn controls(mut catalog: heme.editor.Catalog) -> bool {
    catalog.register_tool(heme.editor.ViewportTool {
        id: "example.plan", label: "Plan", layer: .Provider,
        supports, draw, input
    })
}
```

Use a unique stable ID. Registration rejects duplicate IDs and empty IDs
or labels. The editor calls `supports(state,node)` for the selected authored
node. Keep the predicate cheap and free of side effects.

- `.Overlay` draws on the running preview. `.Provider` supplies a replacement
  view. Both use the primary viewport and can render arbitrary Blood UI.
- **View → Viewport** lists matching tools. Edit selects the preferred tool
  when compatible, otherwise the first compatible overlay. Only one tool is
  active. A module can combine handles in its draw and input callbacks.
- Interact closes the tool and routes game input to the scene. Edit keeps
  playback running and prevents input from reaching the game, including in
  secondary windows. Tools edit authored nodes, not debugger copies.
- Optional `open(state)` returns a session string. Update it with
  `ToolReply.data` and read it through `state.tooling.data`. Optional
  `close(data)` releases provider resources. Tool state stays out of saves.

## Make an object work with standard handles

Declare a role on a field independently of its serialized key and label.
Roles are open strings. A module can also define its own conventions.

```blood
@heme.schema.Inspect(role: "transform.position3d", type_id: "heme.vector3")
pub location: heme.types.Vector3
```

| Roles under `transform.` | Contract |
| --- | --- |
| `position2d` | Position with optional parent target, or Vector2 |
| `x`, `y` | Alternative pair of numeric coordinates |
| `scale2d` | Uniform numeric scale |
| `origin2d` | Normalized Vector2 pivot with writable position2d and a Description.extent callback returning scaled dimensions |
| `rotation2d` | Numeric angle in degrees for objects that implement rotation |
| `position3d` | Vector3 in world space |
| `scale3d` | Uniform numeric size |
| `pitch`, `yaw` | Pair of numeric angles in degrees |

Use `tool_field(state,node,role)` to resolve a writable field. Pass false
as the last argument for a read-only anchor. Bound, read-only and graph-hidden
fields cannot be edited by tool replies. Transform uses the object's renderer
to project 3D coordinates. Sprites support translation, scale and origin.
Mesh instances support translation, size, pitch and yaw.

## Draw and edit

`Viewport.size` is the displayed size in UI points. `Viewport.pixels` is the
scene resolution. Use `Viewport.x` and `y` for local pointer coordinates.
The original `ui.Input` preserves window coordinates, key and scroll details.

- `Viewport.project2d` and `project3d` return an anchor and world units per UI
  point. `Gizmo.line`, `arrow` and `ring` build segments. Use the same geometry
  for `paint` and `hit`. An empty handle name makes a segment decorative.
- Use `heme.editor.transform.project`, `handles`, `draw` or `interact` to
  reuse standard transforms in a custom tool.
- Return `ToolReply { capture: true }` on a handle press. Further moves and
  release reach the tool outside the viewport. Return `handled: true` for
  consumed input without a drag. Escape cancels an active drag.
- Return typed `ToolEdit` records or call `ToolReply.set_role`. Use
  `tool_initial` to calculate changes relative to the original value.
  The editor applies writes through property setters and groups a drag into
  one undo step. Keep callbacks read-only with respect to the scene.
- An optional `texture(state,viewport)` callback can return `ToolSurface.Pixels`
  with tightly packed RGBA8 or BGRA8 bytes, or `.External` with a valid native
  Metal texture, pixel buffer or surface handle. The latter defaults to
  premultiplied alpha. Use `.Reuse` to retain a frame or `.Clear` to release
  the slot. The host draws the surface behind the tool's UI. Native handles
  must be valid in the editor process. A bridge to an external renderer
  must arrange its own synchronization and resource sharing.
