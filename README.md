# HEME

Visit [HEME](https://heme.jameslandrum.com/), explore [Stillwater](https://heme.jameslandrum.com/demo/stillwater/), read the [engine guides](https://heme.jameslandrum.com/docs/) or [play Ion Wake](https://heme.jameslandrum.com/demo/). The [website folder](website/README.md) contains the site and deployment instructions.

A library-first multimedia engine in Blood. Applications create nodes, connect
outputs to inputs, and call `heme.run()`. HEME owns timer scheduling, event
delivery, rendering, and the platform loop. An optional Blood UI editor lives
under `tools/editor`.

Browse the [example guide](examples/README.md). See the [architecture notes](docs/ARCHITECTURE.md), [changelog](CHANGELOG) and [release process](RELEASING).

## Install with Homebrew

For Apple Silicon on macOS 15 or later, use a current Homebrew and compatible
Apple Command Line Tools. Review the [source formula](https://github.com/blood-heme/homebrew-tap/blob/main/Formula/heme.rb)
before granting it trust.

```sh
brew tap blood-heme/tap
brew trust --formula blood-heme/tap/heme
brew install blood-heme/tap/heme
heme editor
```

Homebrew builds the editor and CLI locally. The formula downloads a pinned
Blood compiler and builds the standard modules. Run `heme build PROJECT` to
export a writable project folder for desktop and web. Quit the editor and run
`brew update && brew upgrade blood-heme/tap/heme` to upgrade.

## Editor from a checkout

```sh
./heme editor
```

This builds and opens `build/editor/HEMEEditor.app`. Use `./heme editor --build`
to build the app without launching it. The app can also be opened from Finder.

### Choosing an extension

**Build a standalone `.hemod` for native development.** Start with
[Remap](contrib/remap) for a small runtime module or [Dial](examples/02.%20Extensible%20Editor)
for custom inspector controls. Run `./heme module contrib/remap` and add the
archive from its `build/module` folder in **File → Settings** under Modules on
the Project or Global tab. Version and distribute that archive independently.
Native API 7 uses [borrowed handles](modules/native-modules/README.md#borrowed-handles)
for host state. Rebuild older native archives using the new entry adapter.

Use [Lua](#lua-scripts) for everyday gameplay scripting. For occasional
project-local native experiments, [Blood Script](#optional-inline-blood)
is a separate contrib module. It is disabled by default.

### Building from the editor

Use **Build → Build Desktop**, **Build Web**, or **Build All**. Build Settings
selects the default target for the current session. Both editors invoke
`./heme build` on the development Mac so the compiler can include the runtime
code of required `.hemod` modules. Desktop builds currently target macOS.

The native editor saves the project before compiling and asks for a folder
on the first build. Build & Run launches the compiled app. Reveal Output
Folder opens `build/project.heme/build` inside the project, including
`build.log`. Keep the editor's source checkout and Blood installation available.

### Browser preview

```sh
./heme editor --serve
```

Open [the local editor](http://127.0.0.1:8147/) in a browser with WebAssembly
JSPI support. The editor and player share one WebGPU renderer. Both fall
back to CPU rendering when WebGPU is unavailable. Append `?renderer=cpu`
to force software rendering. Blood UI lays out the controls and Canvas 2D
composites them with the previews.

Right-click a graph node, wire or the background for context actions.
Use File → Open Project to select the desktop project folder containing
`project.heme`. The editor reads the startup scene, other scenes and shared
assets. The folder is read-only. Save and Save As download a browser project
snapshot (`.heme.json`). Use File → Import Snapshot to reopen a download.
Reloading loses unsaved edits. Installed plugins and external script and
shader editors are unavailable. Run `node tools/editor/web/test.mjs` after building
to check the browser host interface.

The local service uses Python 3 and binds to 127.0.0.1. Build sends a snapshot
of the open project, including unsaved changes, to this machine. The source
folder stays untouched. Build & Run launches the web player in the output
panel. Show Build Output retrieves links for the latest build. The service
keeps each job and its ZIP downloads under `build/webedit/jobs/` until you
remove them. Use `--port 8148` to select another port.

Global modules come from the host. For each project-local module, explicitly
supply its trusted archive, for example
`./heme editor --serve --module /path/to/example.hemod`. The service ignores
paths from browser projects and never accepts module source uploads. Compiling
a module does not install it in the browser editor.

For static hosting without compilation, run `./heme editor --web` and serve
`build/webedit/site` with a static HTTP server.

### Desktop controls

The editor uses compact monospace controls and a dark pixel-style palette.
File/Edit/View use the native macOS menu bar; Node → Add groups registered types
by their node-declared category.
### Arrange the workspace

Drag a tab to the left, right, center or bottom area. Drop it on a tab
strip to reorder, or in the middle of a panel to group tabs. To split a
pane, drag near an edge inside it until half the pane lights up. Drag
Resources to the lower edge of Scene and Graph to the right edge of
Viewport to see all four at once. You can split again where space allows.
Drag a divider to resize. Moving the last tab out removes the split.
Vacant areas show a **+** target during a drag.
Double-click a tab to maximize it and double-click again to restore the
workspace. **View** shows or hides panels and includes **Reset Layout**.

The editor remembers splits, tab order, active tabs and divider positions across
projects in `~/Library/Application Support/HEME/layout.json`. Maximization
lasts only for the session. Removing a module leaves its tab position
available for when the module returns. The [Dial Monitor example](examples/shared/editor-extension/src/dial_panel.blood)
uses the same [panel registration API](modules/native-modules/README.md#editor-panels)
as Scene, Inspector, Viewport, Graph, Resources and Activity.

Graph and Resources can be visible at the same time. Pinch over the graph to
zoom its camera or over the resource grid to resize tiles. Zoom and Fit
controls travel with their panel. Click the percentage to reset to 100%.
Click an ancestor in the breadcrumb path to return to a containing graph or resource.
Wider resource panels also show a zoom slider and type filters. Choose
**List** for compact rows or **Tiles** for previews. Use **New** to choose
a resource type. Select a resource to preview and edit it in Inspector.

- **+ Scene** creates a scene resource. Select it to rename, load, unload or choose the startup scene.
- **+ Texture** creates a white 1 × 1 texture. Choose Replace to load a PNG.
- **+ Shader** creates a project WGSL shader alongside the four read-only built-ins. Select one to preview it, see which
  materials use it, or create a material with that shader.
- **+ Material** creates a shared material. Drag a shader onto its Shader field
  or use the dropdown to choose a project shader or Unlit, Grayscale, Invert or
  Posterize. Click **+ Sampler** and choose a texture. Select a numbered row
  to replace its texture, use the arrows to reorder, and × to remove. Removing
  a row shifts later entries down. The inspector pages long lists.

Custom WGSL tiles and the shader inspector share a standalone Metal sphere
preview with default inputs and empty sampler slots. Select a material to see
its assigned textures, parameter values and live bindings.

Choose **Resources → + Shader → Edit WGSL…** to edit the source. Apply
validates the shader with Naga. Fix any reported errors in the editor or cancel
to keep the last working version. Create a material from the shader inspector
or select it on an existing material.

```wgsl
fn shade(color: vec4f, uv: vec2f, gain: vec3f, strength: f32) -> vec4f {
    let adjusted = color.rgb * gain;
    return vec4f(mix(color.rgb, adjusted, strength), color.a);
}
```

Supply a fragment function named `shade`. HEME passes the sampled color
(including lighting for meshes) and normalized UV. Additional float arguments
(`f32`, `vec2f`, `vec3f`, `vec4f`) become material fields. Components default
to 1 and retain their values by shader, argument name and component index.
Use the link button next to any scalar or vector component to follow a numeric
node field. For animation, select **Timer.Elapsed** to read playback seconds.
Pause holds the value and Step advances playback. Double-click a linked
field to unlink it at the current value. See the [animated sprite example](<examples/03. Tidal Opal/README.md>).

On Metal and WebGPU a sprite or nine-slice material can also move its
corners before rasterization. Add the following function alongside the
example above to snap each corner to a two-pixel grid.

```wgsl
fn deform(position: vec2f, uv: vec2f, gain: vec3f, strength: f32) -> vec2f {
    return mix(position, round(position * 0.5) * 2.0, strength);
}
```

The position and return value are in scene pixels. UV runs from zero to
one on each quad. Match the types and order of the extra arguments to
`shade`. Only `shade` can use `sampleSlot` and `objectUV`. Use position
for shared edges of a nine-slice so neighboring corners move together.
Meshes and post-processing passes skip this stage.

On Metal and WebGPU, mesh materials can define either or both of these
functions alongside `shade`. Append the same material parameters in the
same order as in `shade`. Texture sampling stays in the fragment stage.

```wgsl
fn meshVertex(position: vec3f, normal: vec3f, uv: vec2f) -> vec3f {
    return position + normal * 0.02;
}
fn projectVertex(clip: vec4f, uv: vec2f) -> vec4f {
    let grid = vec2f(160.0, 120.0);
    let snapped = round(clip.xy / clip.w * grid) / grid;
    return vec4f(snapped * clip.w, clip.zw);
}
```

`meshVertex` changes local geometry before the instance transform.
`projectVertex` changes homogeneous clip coordinates after projection.
The CPU renderer uses the original primitives and skips custom WGSL.

Material tint and opacity apply to the result. The editor saves WGSL and
parameter values with the project. Global bindings and user-defined helper
functions are unsupported.

Use `sampleSlot(index, uv)` to read any resolved material texture, including
per-object overrides. The index is a zero-based `u32` and can be computed at
runtime. UVs address the whole texture with nearest-neighbor filtering and
clamp to the edges. Use `fract` for repetition. Missing or empty slots return
transparent black. Samples are raw RGBA, before lighting and tint.

```wgsl
fn shade(color: vec4f, uv: vec2f, layer: f32, amount: f32) -> vec4f {
    let tile = sampleSlot(u32(layer), fract(uv * vec2f(2.0, 3.0)));
    return mix(color, tile, amount);
}
```

Desktop and editor builds require Rust and Cargo to build the bundled Naga
library from `tools/naga/Cargo.lock`. Metal compiles translated MSL, WebGPU
uses WGSL, and CPU rendering treats custom shaders as Unlit.

Sampler indices start at zero. Lists grow dynamically, regardless of how many
inputs the shader reads. Slots can share a texture. Built-in shaders use index 0. Custom shader previews
use the same sampling rules as the scene. All entries reach the GPU as an
indexed table of atlas ranges, including unused entries. Slots do not allocate
additional texture resources. Memory and device buffer sizes apply.

Select a sprite or mesh instance and open **Material** to choose a resource,
create one with **New**, or assign an independent **Copy**. A copy has its own
ordered list and shader settings. The texture resources remain shared.
**Copy** in the resource inspector selects the duplicate without changing
existing assignments.

A `MaterialUse` inherits the shared list by index. Select an inherited row
to override it, or **Reset** to restore inheritance. Append extra samplers
on just that object with **+ Sampler**. Without a texture at index 0, sprites
use their original image and UV crop, and meshes sample white. Projects with
a previous Base Color texture or override load that assignment at index 0.
Mesh UVs use spherical and toroidal wrapping, per-face cube projection,
and wrapped pyramid sides with a planar base. Sampling uses nearest neighbors.

`Node → Add` creates windows, renderers, sprites, primitives, mesh instances, cameras, lights, timers, and groups.

Use **Node → Add → 3D → Primitive** and select Sphere, Cube, Octagonal Pyramid,
Quad Pyramid, or Donut. Connect its **Mesh** output to a **Mesh Instance**.
The instance owns the transform, material, and Renderable output. X and Y are the center in window pixels, with Y increasing
downward. Larger Z is closer. Size is a scale in pixels (the radius for a sphere).
Pitch and yaw are in degrees. Assign a shared Material to tint or filter the result.
**3D → Light** adds a point light with XYZ position, color, and intensity.
Without connected lights the renderer uses a default directional light.

**3D → Camera** connects to the renderer’s single camera input. Choose
Orthographic to pan with X/Y and change Ortho Zoom, or Perspective to change
the vertical field of view in degrees. The camera looks along negative Z.
Moving it toward a shape makes that shape larger in perspective. Disconnecting
the camera restores the pixel-aligned orthographic view. This fallback is
just a projection for 3D drawing. It creates no Camera node or saved state.

**3D → Mesh Instance** takes a Primitive’s Mesh output. Connect one source to
several instances to share procedural geometry while editing transforms and
materials independently. An instance with no mesh draws nothing. Legacy
renderable primitives split into geometry and an instance on load, requiring
one free runtime cell per legacy primitive.

The Renderer node keeps its existing `heme.renderer2d` project ID and Blood
`Renderer2D` handle. Each tick clears the window once, draws the 3D scene,
then draws sprites over it in their array order. Metal and WebGPU rasterize depth-tested
triangles. The CPU renderer ray marches the base primitive surfaces.
There is no transparent object sorting, mesh import, or shadow pass yet.

### 3D picking and pointer events

Add **Pointer Events 3D** and connect its **pointer** output to the
Renderer’s **pointers** array. Set **Pick ID** on each interactive Mesh
Instance. The ID is an application value, so several meshes can share
one action. **Object** identifies the individual mesh as its one-based
runtime cell. Zero means no hit. A visible mesh with Pick ID zero still
occludes meshes behind it.

The **GPU** mode reads a pixel from the previous mesh pass on Metal or
WebGPU. It follows vertex deformation, projection, depth and fragment
discard. It samples before sprites and post-processing. Without the GPU
buffer, picking uses undeformed geometry. For explicit CPU queries use
**Mesh** for triangles, **Bounds** for oriented boxes, or **Collider**
for linked **Collider 3D** boxes. Collider center and half extents are
in local space before the instance scale and rotation. A zero half extent
disables that collider.

Connect the entered, exited, pressed, released, clicked or dragged Tick
ports to actions. Bind **Hover**, **Enter**, **Exit**, **Press**, **Release**, **Click** or
**Drag** as numeric signals. **Click** requires a press and release on
the same mesh. Moving five stage pixels captures a drag and suppresses
the click even if the pointer moves back. **Drag X/Y** are deltas.
**Clicked ID** pulses for one step, while **Clicks** counts clicks.
World coordinates, normal, UV and distance describe the current hit.

Use **Pointer Ray** with stage X/Y and the renderer’s active camera to
drive the origin and direction of **Raycast 3D**. Connect both nodes to
the same renderer and send a Tick to **cast**. The nearest CPU hit is
available until the next cast. An arbitrary world-space ray can also
drive the cast directly.

```blood
let ray = heme.renderer_view(renderer.cell,w,h,frame).pointer_ray(w,h,x,y)
let nearest = renderer.raycast(frame,ray,.Mesh)
let pixel = pointer.hit(frame)
let events = pointer.events(frame)
```

In a session, create the input with `heme.PointerEvents3D.new(renderer)`
and assign actions with `mesh.set_pick_id(mut frame,id)`. A custom host can
decode a pixel with `heme.gpu_hit`, call `pointer.feed` for each input
transition and `pointer.publish` once per step. The session driver handles
publication for registered pointers. The Metal host exposes `pickX:y:result:`
and WebGPU exposes `await draw.pick(x,y)`. Both return world XYZ, the signed
one-based cell (sign encodes normal Z), normal XY mapped to [0,1], then UV.

A hemod can call the same functions via `frame.sdk.pick()`. For example,
`let read = frame.sdk.pick().events` followed by `let event = read(pointer,frame)`
returns a typed event with zero-based cell references and `heme.schema.ROOT`
for a missing object. The [SDK table](src/picking_sdk.blood) includes
ray construction, queries, collider setup, GPU decoding and pointer input.

### Render Settings

Choose **Resources → New → Render Settings** or **Renderer → Render Settings → New**.
Share a resource across renderers and scenes, or choose **Copy** for a separate
pass order and quality setting. Copies still reference the same Materials.
**Default** leaves anti-aliasing off and runs no post passes.

Metal and WebGPU offer **4× SSAA**. They render at twice the width and height
and average each 2×2 block before post processing. This costs roughly four
times the scene pixels. The software renderer runs at native resolution.
Blood code can query `Renderer2D.capabilities(frame)` for the current target.

Under **Post Processing**, add Materials in execution order. Use ↑ and ↓ to
move a pass or × to remove it. A Material can appear more than once.
Each pass receives the previous image as `color` and as `sampleSlot(0u, uv)`.
The first pass receives the combined scene and sprites. Slots 1 and above
retain the Material's texture bindings. The software fallback runs built-in
effects in order and skips custom WGSL passes.

New sprites render alongside existing sprites. Texture is a typed Texture2D
reference: click it to choose an existing instance. New creates a texture, Copy
makes an independent copy, and Open uses the native macOS file picker to import
a PNG. Replace changes the selected texture's source for every user. The user
count shows sharing; naming or replacing a resource updates all its users.
The popup previews the texture and its UV selection. Drag a region or edit the
paired U/V bounds to crop the sprite live. UVs belong to each sprite, so sprites
can crop a shared texture independently.

Window nodes expose a bindable Boolean Fullscreen property. Native application
windows enter or leave macOS fullscreen as it changes; green-button/Escape exits
update the engine state. In the editor, embedded fullscreen fits the preview
area without changing the editor window. Display and Scaled resolution also
fit the available viewport, preserving aspect ratio. Fixed stays at authored
size unless it needs to shrink or Fullscreen is enabled. Double-click a game canvas to request fullscreen in the browser.

Inspector inputs use typed descriptors for numbers, vectors, positions, and colors.
Size groups Width/Height on one row. Position groups X/Y with a Target selector.
World means no target; choosing a coordinate anchor makes the position relative
to it. Renderer and window relationships are associations, not spatial parents. Arrow Up/Down
nudges the focused numeric component. Scrolling changes only the focused numeric field, by
0.1 for floating-point values or 1 for integers. Precise
trackpad scrolling accumulates into steps. Click a color swatch to open its picker;
edits apply live, and Escape or an outside click closes the pop-up.

Drag a node from Scene, or Cmd/Ctrl-drag its graph card, into a Target field to
assign its coordinate anchor. During a drag, hover over a Scene row or graph
card for one second to inspect it. Leaving the node resets the timer. Change
**Settings → Global → Drag focus delay (ms)** to adjust the delay. Set it to
0 for immediate focus, or use Reset to restore 1000 ms.

Hover over a property row, port or wire for a live preview. Right-click and
choose **Pin watch** to keep the value in the Scene sidebar. Use × to remove
a watch. Watches follow stable node IDs and field or port names across saves.
The watch list is local to each scene. Samples are never written to disk.

For a probe on the graph, add **Diagnostics → Debug** from the bundled
`heme.debug.hemod`. Connect a property to **Value** or an event or object
port to **Event**. The observer reads the source without scheduling a
reaction or allocating a runtime cell. Builds discard observers and their
connections before resolving module dependencies.

`heme.schema.ANY_VALUE` accepts a concrete value with its original type and
payload intact. Editor value registrations can supply `describe`, `preview`
and `port_summary` callbacks. Values without a custom description show a
short excerpt of the payload. Other ports show connection counts or the
source cell revision where available.

Hold Control over a graph card to reveal every property and component.
Writable fields have sockets on both sides. Read-only fields such as Timer
Elapsed have only an output. Start dragging at either end of a connection.
Releasing Control hides unused fields and keeps pinned or linked rows visible. Use the card header
for a Ctrl-drag of the node itself. Compatible fields highlight;
dropping elsewhere leaves the graph unchanged. Dropping a node onto another
value field offers its compatible values.
Every input has a chain-link button beside it. Whole vector/position bindings
sit in the property heading, separate from component bindings. Drag the button
or field label onto another
field, or click it to choose a source. Cmd-drag also works from editable inputs.
Bindings follow values live, including whole vectors, individual components,
positions, target references, RGBA colors/channels, names, and textures.
Linked textboxes show their source reference and are read only. Double-click a
textbox to release its binding and resume editing. Types must match and binding
cycles are rejected. The bottom status bar keeps the latest error or notice.

The Graph tab shows draggable node cards and the actual runtime connections.
Every slot displays its type, including collection inputs such as Sprite2D[].
Drag between compatible ports to connect them; click-to-connect also works.
Right-click Graph or Scene for a nested Add Node menu. New graph nodes appear at
the clicked position. Wires, ports and cards also offer Disconnect when applicable.
Use the mouse wheel to zoom,
pinch to zoom on a Mac trackpad, trackpad scrolling to pan (Cmd/Ctrl-scroll
also zooms), and drag the background to pan. Outside clicks or Escape dismiss
the Disconnect menu without changing connections.
The camera toolbar provides zoom and Fit controls. Delete a selected node with
Delete/Backspace, either Delete button, or the × on its card. Text fields keep
their normal editing keys. Renderer BG Color has an HSV picker, RGBA channels,
hex input, and alpha; a checkerboard shows preview transparency.
Tick and frame inputs take one source.
The Renderables array accepts sprites, primitives and mesh instances.
Each array shows a numbered row per wire and a trailing empty slot. Drag a row
onto another row to reorder, or onto the empty slot to move it to the end.
Right-click a connected row to disconnect only that item. Order survives
project reload. 3D visibility uses depth, with array order breaking ties. Selecting a window or one of
its renderers or sprites switches the embedded preview to that window.

Shift/Cmd/Ctrl-click toggles nodes in the selection in the graph or Scene.
Shift-drag the graph background to box-select; Cmd/Ctrl-Shift-drag adds to the
selection. Selected cards move together. Group Selection (Cmd/Ctrl-G) creates
a single composite node, exposing connected boundary ports and unused slots.
Double-click it (or choose Open Graph) to edit its contents. The internal view
shows Inputs/Outputs boundaries with dashed implicit links. These links cannot
be disconnected inside the composite; edit the actual connection in its enclosing
graph. Breadcrumbs return to enclosing graphs.
Scene and Graph show the same active graph. Groups are their only containment;
grouping does not change coordinates or renderer associations. Ungroup releases
members, while deleting a composite deletes its contents.

## Project folders and scenes

Choose **File → Save** and give the new project folder a name. Saving
a legacy folder upgrades it to format 2. Use **Save As** to keep the original
for older editors. Both the editor and exporter reject projects written by
a newer editor release.

Open the
folder or its `project.heme` manifest. Opening a legacy single-file project
still works. Its first save prompts for a new folder and keeps the old file.

| Path | Contents |
| --- | --- |
| `project.heme` | Project name, module requirements, scene names and startup ID |
| `Scenes/` | One serialized graph per scene in each save generation |
| `Resources/` | Shared texture pixels, materials, sampler defaults and shader library |
| `Modules/` | Copies of available project-local archives |
| `Cache/` | Reserved for disposable data. Safe to omit when sharing |
| `build/` | Generated desktop and web outputs |

Saves alternate between two generations and atomically replace the manifest
last. Keep the manifest, scenes, resources and local modules together. Global
modules still come from the local installation. Imported pixels are embedded
in the resource library. Keep the original PNGs separately for source editing.

New projects and scenes start empty. Even the startup scene can run without
a Window. For a windowless graph, the editor previews compatible outputs
on a temporary 640 × 400 surface. This surface stays out of the project and
the exported game. Add a Window before adding a Renderer for a real stage.

One scene is active for editing. Use **File → Load Scene** or select a Scene
resource and click **Load Scene**. Switching retains edits in memory, stops
the previous graph and clears scene undo history. Save to persist the whole
project. **Unload Scene** leaves the project and its resources open.
**Set as Startup** chooses which scene opens and which scene runs on export.

Add a **Scene** node to run a separate instance of another scene. Choose the
resource in its inspector. Each instance has its own graph, timers, bindings
and state. Toggle or bind **Loaded** to stop and restart it. **Elapsed** is
a numeric output in seconds. Active instances have live Metal previews in the
inspector and Resources. Free child ports appear on the
Scene node. Pin a child property to expose it to the parent. Each instance
can override writable values independently. For example, connect a child’s
Mesh Instance output to a parent Renderer and drive it with the child’s Tick.
The child needs no Window or Camera.
Circular references are rejected. The example uses the instance's clock to
animate a material in its parent.

```sh
./heme editor "examples/04. Scene Instances"
./heme build "examples/04. Scene Instances"
node "examples/04. Scene Instances/test.mjs"
```

### Dynamic scene instances

Add **Scene → Scene Spawner** and choose a Scene resource. Pin writable
properties in that scene and connect its free ports on the spawner. The
connections are compiled once. At runtime, **Target ID** chooses which copy
receives events and publishes ordinary outputs. A connected Renderable output
draws all live copies through the same Renderer.

- **Spawn** creates one instance on a transition from zero to positive.
  **Spawn on Tick** queues one per delivered Tick for the next simulation step.
  Use one trigger per action. The new copy takes the current property overrides.
- **Last ID** reports the most recently issued ID. IDs start at 1 and are local
  to the spawner's lifetime. **Count** reports the current population.
- **Target ID** defaults to 0, which follows the newest surviving copy.
  A missing positive ID selects nothing. **Selected ID** reports 0 in that case.
- **Apply** copies the current overrides to the selected instance. **Destroy**
  unloads it and its descendants. **Destroy All** clears this spawner.
  Each command fires once when its Number rises from zero to positive.

The editor and live players reuse retired slots with fresh state and IDs.
Saving stores the spawner and its wiring. Live copies are transient.
The legacy transactional single-frame recording API only runs static instances.

In **[Scene Spawner](examples/10.%20Scene%20Spawner)**, one spawner places a
center gem on startup. Click to place more gems with a second spawner.
Press **R** to remove the newest gem you placed.

```sh
./heme editor "examples/10. Scene Spawner"
./heme build "examples/10. Scene Spawner"
node "examples/10. Scene Spawner/test.mjs"
```

### Scene Wire

A **Scene → Scene Wire** connects two live instances. Connect the spawners'
**instances** outputs to **from** and **to**. Both ends can use the same spawner.
Choose **Output** and **Input** from their menus. The menus store stable socket
keys, so changing a node's display name preserves the link.

Set **From ID** and **To ID** to positive instance IDs to keep the wire on those
copies independently of selection. Zero follows that spawner's current selection.
Drive **Enabled** with a Number to disconnect at zero and reconnect above zero.
**Connected** reports 1 when the endpoints are live and compatible. Each wire has
its own state. Destroying a copy breaks its fixed-ID links even if its slot is reused.

Use matching property types with a writable destination, matching event ports
such as Tick, or a Renderable and a Renderer's renderables input. The endpoints
must be siblings under the same parent scene. Window frame forwarding still goes
through the parent graph. Wires deliver once after sibling updates, so the next
simulation step sees the result. Disconnecting stops future deliveries. A written
property keeps its last value. A new connection receives no historical events.

### Text

**2D → Text** draws a built-in 5×7 pixel font in Renderables order. The origin
is the upper left. Set **X**, **Y**, integer **Scale** and **Color**. Bind a
string to **Text** or put `{value}` in the string and bind a Number to **Value**.
For example, `GEMS {value}` with the spawner's **Count** shows the current
population. A newline or literal `\n` starts another line. This first font
covers printable ASCII. Other characters use a fallback glyph. Each label
stores up to 256 UTF-8 bytes in its node cell.

Use **Resources → New → Font** to import a TTF or OTF on macOS. Select the
resource in **Text → Font**. New imports embed the original binary font in
the shared project library and exported players. Check your font's embedding
rights before distribution. Older baked atlases still work. Import the original
file again and select the new resource to enable Unicode for those labels.

Try [Type Specimen](<examples/13. Type Specimen>) for an embedded TrueType font,
multiline Unicode text and interactive resizing.

Core Text on macOS and FontFace with Canvas on the web shape Unicode strings.
The engine caches alpha masks for complete lines by font, pixel size and text.
This keeps ligatures, combining marks and contextual letter forms together.
Changing position or tint reuses the same mask. Glyph coverage and fallback
depend on the font and platform. Color glyphs use the label tint.

The importer accepts individual TTF/OTF files up to 16 MiB. HEME checks
table ranges before passing embedded bytes to platform parsers. The cache
holds up to 512 shaped lines or 16 MiB of masks and clears when full.
A single mask can cover up to 4,194,304 pixels. Large sizes scale a 256 px
raster. These bounds control allocation. Native font parsing runs in process,
so only open projects and fonts you trust.

### Render textures

Create a **Render Texture**, set its dimensions, and select it under
**Renderer → Output Texture**. This redirects that renderer away from its
window. Connect its render input to a clock. Choose the texture on a sprite
or in a material sampler on a second renderer. The producer can live in a
different scene from its consumers. One simulation tick collects draw requests
across active instances, renders shared targets, then draws the windows.
Each GPU window replays the offscreen commands against its own device atlas.
Software windows share the project's CPU atlas. Unloading a producer removes
its passes from future frames. Use one producer per texture and avoid feedback
loops. Producer chains follow scene traversal order. The initial size is
256 × 256 with a limit of 16,777,216 pixels and 16,384 per side.

### Direct node API

The editor uses the same `schema.NodeType.instantiate` as an owned runtime
graph. Register types with `heme.register_builtins`, then resolve a descriptor
with `registry.ops(id)`. Provide `heme.BuiltinNodes`, runtime storage and
`std.Unsafe` for construction. The returned blueprint contains a bound
`node` description and suggested links. Direct callers choose their wiring.
Use `node.get` and `node.set` with field keys, `node.port(name,input)` to
resolve a port and `output.connect(input,mut graph)` to install its callback
or association. Resolve these during setup. A scene host still supplies scene
instances, platform events, script services and presentation.

For typed drawing, construct `heme.Renderer2D.offscreen()` in a live session.
With the captured graph and a macOS `heme.metal.Host`, the following setup
returns an optional texture from a function returning `Option<heme.Texture2D>`.

```blood
let source = heme.metal.load_font(path)?
let font = heme.Font.from_source(mut graph.frame,source)?
let target = heme.Texture2D.render_target(mut graph.frame,512,128)?
let label = heme.Text2D.create(mut graph.frame,renderer,"Score {value}")?
label.layout(mut graph.frame,16.0,16.0,4.0,0xffffffff)
label.set_value(mut graph.frame,42.0)
if !label.set_font(mut graph.frame,.Some(font)) { return .None }
if !renderer.set_target(mut graph.frame,.Some(target)) { return .None }
provide { heme.metal.Fonts } { renderer.draw_with_fonts(mut graph.frame) }
.Some(target)
```

Custom hosts implement `heme.FontHost` and call `heme.prepare_fonts` after
updating labels, before drawing. For live scenes use `heme.scene.tick_fonts`
and include render texture and font cells in the shared slots. Hosts without
a shaper can still use the built-in pixel font or `Font.from_atlas` with a
legacy atlas.
See `tools/editor/src/direct_text_tests.blood` for windowless setup and
the registry construction test.


In [Live Wires](examples/11.%20Live%20Wires), click to increment **SOURCE**.
One wire continuously updates **LIVE**. Press **R** to enable the second wire
for a single step and copy the current count into **SAVED**.

```sh
./heme editor "examples/11. Live Wires"
./heme build "examples/11. Live Wires"
node "examples/11. Live Wires/test.mjs"
```

Each loaded instance owns its Windows. The desktop player opens native
windows, the browser mounts canvases, and the editor tiles embedded surfaces.
Unloading a parent closes its descendants too. Reloading starts with fresh
scene state. A windowless graph can continue running with every surface closed.

The editor, desktop player and web player use `heme.scene.tick` once per
simulation step. Blood owns the root graph, child instances and resolved
callbacks for the lifetime of the scene. Each Window has its own output.
Opening another surface or repainting a paused preview never runs drivers.
The native host pumps AppKit events and the web host waits for animation
frames through WebAssembly JavaScript Promise Integration (JSPI). The web
player requires a browser with WebAssembly.Suspending and WebAssembly.promising.

The low-level `heme_init`, `heme_select_window`, `heme_record` and `heme_frame`
exports remain available for single-target tests and integrations. Each step
on that interface advances time. Production hosts enter `heme_live` once and
receive every output through `heme_present` before requesting another tick.

### Node cleanup

A node type can register `on_unload: .Some(cleanup)` with a callback taking
`mut cell: heme.runtime.Cell`. Use it to release resources owned by that node.
Cleanup runs once per loaded node in each simulation session, descendants
first, including on player disposal. A draw buffer retry delays cleanup until
the frame commits. Keep cleanup short and avoid storing live handles in
serialized project data. Native modules need rebuilding for the new ABI.

The isolated stages example renders a windowless Orb scene into the first
window. The smaller second window clears independently.

```sh
./heme build "examples/05. Isolated Stages"
node "examples/05. Isolated Stages/test.mjs"
```

**File → Settings** has two tabs. Use **Modules → Add** on either tab to select
a trusted `.hemod` archive.

- **Project** shows every global module alongside local requirements. Disable
  a module here to exclude it from this project only. The project stores disabled
  IDs and local requirements. Save As copies available local modules and rebases missing paths. New projects start
  with every global module enabled.
- **Global** makes modules available in every project, including new projects.
  The editor tracks external paths and removed bundled filenames in
  `~/Library/Application Support/HEME/modules.json`. Removing a module leaves
  the archive on disk. Use Add to restore it. Changing this list leaves the document's unsaved
  state alone. Other users need to install those modules separately.

Both tabs group modules by category. Click a category to collapse or expand it.
Locate and Remove are available in the tab that owns the archive. The editor
registers global modules first. The same archive path in both lists registers
once. A different archive with conflicting node types is marked unavailable.

Missing libraries leave read-only placeholders in Scene and Graph. The editor
preserves node state, opaque values, connections and bindings. It can display
legacy property and port snapshots when present. Locate the library to restore
its controls and compatible connections. Deleting a placeholder deletes the node.

The player registers built-ins and required modules during setup. Scene files
reference node kinds and cells. The editor reconstructs known property and port
definitions from the registered descriptors and preserves unknown property records.
Binding accessors, conversions, shader inputs, child routes and lifecycle hooks
are resolved while wiring the scene. Normal execution runs these operations
without a registry. The editor rebuilds them when connections or interfaces change.
Session-owned callbacks are released after the last scene unload.

Project files embed texture pixels and retain shared resource identities, group
membership and graph positions. Node state uses stable slot IDs; the runtime
format version guards its layout. Callbacks and native addresses are never saved:
each available node declares its own activation hook to rebuild runtime jobs.
Resource kinds register snapshot and restore callbacks through ResourceType. The optional shared_cells and referenced hooks declare project-wide storage and inactive-scene references.

Nodes own their runtime schemas under `src/runtime/*_schema.blood`. Their properties,
types, constraints, ports, actions and constructor layers use `heme.schema`, which
has no editor or Blood UI dependency. The editor imports the public registry and
renders declarations; built-ins use the same API as plugins. The runtime-only
Dial example lives in `examples/shared/dial`; its optional value controls live
in `examples/shared/editor-extension`.

Binding graphs and runtime jobs do not dispatch on node types. Shared editor
interactions use typed property descriptors, declared capabilities, actions,
and connection policies. Built-in adapters provide the concrete image, coordinate,
preview-window, and association callbacks. Node and value catalogs are open
registries. Ordinary Blood packages can register node constructors, custom
serialized values, inline controls, popups, wheel behavior, and component fields
without modifying the engine or editor. See [editor extensions](examples/shared/editor-extension/README.md).
Precompiled `.hemod` ZIP archives load into the standard editor through **File → Settings → Project → Modules → Add**
and the native file picker. Example 02 builds native and WebAssembly modules:

```sh
./heme module "examples/02. Extensible Editor"
./heme editor
```

In Settings, add `examples/02. Extensible Editor/build/module/dial_module.hemod`. Dial appears
under `Node → Add → Examples`, with its Angle control and popup. The bundle's
`module.json` declares its release and available targets. Settings shows
module versions on both tabs. Give each module a semantic `version` in
`package.blood` before building it. Older archives need rebuilding with
`./heme module <package-folder>`. See [module compatibility](modules/native-modules/README.md#versions-and-compatibility).

Runtime-only modules can omit
the optional UI registration and use the generic inspector. Modules must use Blood
0.0.30 and compatible [native capabilities](modules/native-modules/README.md). Loaded libraries remain resident
until the editor exits; unloading and hot replacement are not implemented.

The portable WebAssembly entry exposes runtime schemas and behavior through a
JSON interface, without native callback addresses. Its supplied JavaScript loader
works in browsers and Node. Native custom Blood UI controls are separate from
that interface. Ordinary Blood application builds still compile their module
dependencies into the web application; dynamic loading does not limit web
compilation. See [module bundles](modules/native-modules/README.md).

Use the shared [property and value contracts](#property-changes-and-inspector-presentation)
for engine and module fields. Describe static fields with `@heme.schema.Inspect`.
Build runtime-defined fields such as scene sockets and script outputs with
`heme.schema.Hint.bind`. Both paths produce the same executable field contract.
The older `Numeric` API delegates to the same hint parser for compatibility.
Sprite scale uses signed
floating-point values, including fractional values, negative flips and zero; it
has no arbitrary min/max. Rendering is clipped to the visible framebuffer.

`Window.embedded(width, height)` has the same render/present connections as
`Window.new`, but does not register a top-level OS window with the application
host. The editor captures an owned `runtime.Graph` after ordinary node setup,
then advances that graph from its UI host. HEME continues to schedule timers and
deliver connections. The editor binds a Metal texture to Blood UI or uploads the
software framebuffer when using the CPU. Resizing the preview leaves the
editor window unchanged.

## Rendering backends

HEME selects a backend at startup. macOS applications and the editor preview
prefer Metal. Browsers prefer WebGPU when available. Both have a CPU fallback.
The preview header and the game canvas’s `data-renderer` attribute identify the backend. Use
`HEME_RENDERER=cpu ./heme run "examples/01. Display Sprite"` for software
rendering or append `?renderer=cpu` to the browser URL. For the editor, run
`HEME_RENDERER=cpu build/editor/HEMEEditor.app/Contents/MacOS/HEMEEditor`.

The Blood renderer evaluates positions, UV crops, draw order and material settings
once per pass. GPU hosts consume [draw commands](src/runtime/draw_list.blood)
and draw a fullscreen quad for 3D followed by instanced sprite quads. The four-word header contains width, height, packed
RGBA8 background and record count. An optional camera record gives XYZ, focal length and zoom. A variable-length directory after the draw records maps each draw to its ordered texture dimensions and atlas offsets. Primitive and light records follow,
with XYZ, size or intensity, rotation, shader, color, kind and parameters. Each 12-word sprite describes position,
signed scale, texel offset, stride, UV pixel bounds, tint, shader and parameters.
The [Metal backend](modules/metal/native/metal.m) and
[WebGPU backend](modules/app/hosts/webgpu.js) implement 3D lighting and built-in material effects.
The CPU path remains available for headless hosts and direct pixel access.
Floating-point sampling and blend rounding can differ between backends.

The editor waits for Metal to finish its offscreen pass before binding the
resulting texture. The desktop app presents drawables asynchronously. The
runtime Frame layout changed, so rebuild native modules against this revision.
The project file format is unchanged.

The compiler adapter under `tools/build` disables LLVM 23's Objective-C class
selector stubs, which this Mac's installed Apple linker does not support. It
does not change the installed toolchain.

## Build

From the repository root:

```sh
./heme build "examples/01. Display Sprite"
```

The folder argument is required and is resolved relative to your current directory;
absolute paths also work. The build reads that folder's package.blood and produces
macOS and browser outputs. To select a target:

```sh
./heme build "examples/01. Display Sprite"
./heme build "examples/01. Display Sprite" web
./heme run "examples/01. Display Sprite"
```

`heme` is a small launcher that selects this Mac's installed compiler and SDK,
then executes the engine's Blood build program. All dependency discovery,
bootstrap generation, compiler invocation, asset bundling, and packaging are
written in Blood under `tools/build`. The build requires no Python, Make, or
Node.js. With the compiler and SDK already configured, its direct invocation is:

```sh
blood run heme.build.main -- build "examples/01. Display Sprite"
```

Each example's outputs are under its own `build/` directory:

| Path | Contents |
| --- | --- |
| `desktop/<package>` | Native executable |
| `desktop/<package>.app` | Finder-launchable macOS app |
| `web/game.js` | Self-contained ES module for a host canvas |
| `web/index.html` | Standalone page with embedded WASM and assets |
| `web/app.wasm` | Compiled application module |
| `workspace/` | Generated, isolated Blood compilation workspace |

Open the app bundle or `web/index.html` directly. On macOS, ⌘P pauses or resumes
and ⌘R restarts. The standalone web player fills the viewport with the game.
To [embed a game](website/docs/export.html), copy only `web/game.js` and import
`mount` in a module script. Use `const game = await mount(canvas)` and
`await game.destroy()` when removing the player.

## Application code

`01. Display Sprite` is a single application entry point:

```blood
priv fn main() needs { heme.runtime.Session } {
    let window = heme.Window.new(640, 400)
    let renderer = heme.Renderer2D.new(window)
    let image = heme.Texture2D.png("assets/sprite.png")
    let timer = heme.Timer.new(1.0 / 60.0)
    let _sprite = demo_motion.BobbingSprite.new(renderer, image, timer.tick)
    timer.tick.connect(renderer.render)
    renderer.rendered.connect(window.present)
    heme.run()
}
```

BobbingSprite is defined under `examples/shared/motion`, outside the engine. It
extends a sprite through composition; Blood structs do not have class inheritance.
The example declares its nodes as locals and has no frame loop, scheduling code,
raw runtime storage, or host adapter.

## Standalone applications

Applications can live outside the HEME checkout. They do not need their own
workspace, and they must not be added to the engine's workspace:

```sh
/path/to/heme/heme build "/path/to/My App"
# Or, from inside My App:
/path/to/heme/heme build .
```

The application's `package.blood` declares HEME as a normal local dependency:

```blood
Package {
    name: "my_app"
    src: "src"
    deps: [Dep {
        name: "heme"
        source: .Path { path: "/path/to/heme" }
        caps: []
        allow_ffi: true
    }]
}
```

Relative dependency paths are resolved against the manifest that declares them,
so sibling libraries can live outside both the app and engine directories.
`src` is optional; without it, Blood sources are read from the app folder.
All generated files and outputs stay in the application's own `build/` folder.
The app's lockfile (or nearest project workspace lockfile) is copied when present;
Blood resolves missing adapter dependencies only in the generated workspace.
Original manifests, locks, sources, and engine workspace membership are unchanged.

## Engine-owned build tooling

The builder reads the selected application's manifest and recursively follows its
local `.Path` dependencies. It snapshots those sources into `build/workspace` and
rebases their dependency paths there. No app lookup uses the engine workspace.
It generates the entry shim under the staged application's `generated/` folder.
Original manifests and source directories are never modified by the build.

The engine's templates and platform hosts live under `modules/app`. The builder
adds their bootstrap dependency and FFI declarations only to the staged manifest.
Blood compiles the library; Apple Clang links the Cocoa adapter. The web target
uses Blood's `Link` configuration for the browser import and the standard library
for base64 asset packaging. No generated file belongs in an application's `src/`.

The private main is invoked inside an engine-provided session by this bootstrap.
`heme.run()` enters Cocoa's loop on desktop and starts asynchronous frames in the
browser. Platform pulses supply elapsed time; the runtime advances every driver
and delivers changed signals until connections settle. Plugins and built-ins use
the same scheduling and connection APIs; there are no node-type switches.

## Checks

```sh
./heme check
./heme lint
./heme test
./heme smoke "examples/01. Display Sprite"
./heme smoke-window "examples/01. Display Sprite"
```

Blood tests cover core behavior, timers, rendering, coordinates, composite ports,
editor interactions, and manifest staging. Smoke checks exercise PNG decoding and rendering natively
and in WASM. On Metal, the native smoke also compares the example's final
frame with the software result. The window check samples the Metal render
target or the CPU view. After building the editor, run
`HEME_SMOKE_PREVIEW=1 build/editor/HEMEEditor.app/Contents/MacOS/HEMEEditor`
to check Metal preview binding. The Node smoke checks WASM draw records.
Open the generated page in a WebGPU browser to exercise its GPU pipeline.
Node.js is needed only for WASM smoke tests, not for building.

The workspace pins Blood 0.0.30 and its image dependency. macOS builds require
upstream Clang 18+, Apple Command Line Tools with the macOS 15+ SDK, and LLD for WASM.
Run `blood toolchain install 0.0.30` to install it alongside your existing default.
The launcher prefers Homebrew LLVM 19 when installed. Rebuild native .hemod
files with `./heme module <folder>` before loading modules built with Blood 0.0.24.
Override `BLOOD_CC`, `HEME_HOST_CC`, `SDKROOT`, and `BLOOD_WASM_LD` as needed.

Runtime cells, drivers, reactions and published resources grow independently.
Hosts release session storage with `heme_dispose` before restart or teardown.

## Editing and playback

The desktop editor reopens the most recent available project at launch. An
explicit project path takes precedence. **File → Open Recent** keeps the last
five distinct project paths, most recent first. Successful opens and saves
update `~/Library/Application Support/HEME/recent.json`. Missing projects and
invalid documents are skipped at startup.

Scene fields show the selected live instance's first embedded window. The
inspector reuses its surface between draw calls, including while paused.

Use **Edit → Undo** (⌘Z) and **Redo** (⇧⌘Z) for project edits. History is
in memory and resets on New, Open or module reload. **Edit → Delete Resource** removes an
unused asset. Built-in shaders, the default preview image and referenced assets
are protected. Stable IDs are retained, so deletion does not compact the atlas.

Under **Node → Math**, link numeric fields to Math or Logic and drag from the
computed outputs. Sine and cosine use radians. Division by zero returns zero.
Logic uses zero for false and one for true. Vector 3 and Vector 4 are core nodes. Both
expose a whole Vector field, individual components and a read-only Length.
Existing Vector 3 graphs keep their node ID and field names.

Color uses the same [type compatibility API](modules/native-modules/README.md#value-compatibility) as modules. The inspector marks explicit conversions with **Convert**.

Bind a Vector 4 to a Color field such as Renderer → BG Color or Light → Color.
X, Y, Z and W map to red, green, blue and alpha. Use 1 for opaque alpha.
Color fields can also drive Vector 4 inputs. RGBA8 outputs clamp each component
to 0–1 and round to the nearest byte. The source vector keeps its precision.
The color picker and individual byte controls remain available on Color fields.

Input reports pointer coordinates in preview pixels, a primary button value
and the last character code. Tone plays a sine wave with frequency in Hz and
gain from zero to one. Gain starts at zero. Browser audio starts after a user
gesture. Pause silences the oscillator and stops active effects.

Pitch Sweep and Noise Burst play overlapping one-shots. Connect a Tick to
**play** or bind an increasing event counter to **Trigger count**. Each
increase plays once. Pitch Sweep moves the oscillator frequency from Start to
End, while Noise Burst sweeps a low-pass filter. Gain, attack and duration
shape the envelope. The public `SoundEffect.samples(noise,seed)` API generates
24 kHz mono PCM. `SoundEffect.play` queues it in `frame.sounds` for this step.
Consume that queue before advancing a custom host again.

### Blood Audio

The [Blood Audio module](stdlib/audio/) ships as `heme.audio.hemod` and
uses Blood's `audio` and `audio.sfx` packages. Its nodes appear under **Audio**.
Disable the module in project settings to exclude it from that project.
Existing Tone, Noise Burst and Pitch Sweep nodes continue to work independently.

| Node | Controls |
| --- | --- |
| Synth Voice | Sine, saw, pulse or triangle, frequency, pulse width, gate length, ADSR envelope and resonant low-pass filter |
| Sound Effect | Glide, noise sweep, sub drop or chime, duration and frequency. Chime uses only the start frequency. |
| UI Sound | Click, key tick, tab switch, pop, stamp or page flip |

Connect a single event to **play**, or bind a counter such as Click Count to
**Trigger count**. A rising count starts one sound. A held value stays quiet.
Each trigger renders a one-shot using the current settings, so changing a
setting affects subsequent sounds. Gate length and release are in milliseconds.

Direct Blood callers can depend on `heme.audio` and generate the same 24 kHz
mono samples without an editor or audio device.

```blood
let voice = heme.audio.Voice { frequency: 330.0, gate: 120.0 }
let click = heme.audio.Cue {}
frame.sounds.push(voice.samples(0.15))
frame.sounds.push(click.samples(0.1))
```

The portable module API returns generated clips in `response.sounds` for
the current call. Play each buffer once. Desktop and web players handle
the queue automatically.

## Inline viewport tools

The **Edit / Interact** switch above the workspace controls input independently
of playback. Interact is the default and forwards input to the running scene.

In **Edit**, click an object to select it and reveal its inspector. Each
window has a searchable camera picker. **Scene Camera** follows the renderer.
Pick an authored camera to look through it, or choose **Free Camera** to
navigate independently. The free view starts from the current projection
and remembers its position when you switch cameras. Interact always returns
to the running scene. These choices stay out of the project and undo history.

- In Free Camera, click and drag to look around. A click without movement
  selects an object. Right-drag also looks around. Middle-drag pans.
- Use **W/S** to move forward/back, **A/D** to strafe and **Q/E** to descend
  or ascend. You can move while dragging or after releasing the mouse.
  Looking or flying from an orthographic view switches the free camera
  to perspective. Scroll or pinch to zoom around the pointer.
- Choose **View → Viewport → Reset Edit View** to restore all stage views.

Select an authored node to see its handles together. Drag the white
center to move freely or an arrow to constrain movement. Red is X, green is Y,
and blue is depth. The mint square scales uniformly. On sprites, corner grips
also scale around the origin. The gold pivot handle changes the origin while
keeping the sprite in place. On meshes, drag the gold ring horizontally for
yaw and vertically for pitch. Escape cancels a drag. Each completed drag is
one undo step.

Standard handles are part of the desktop editor. Modules register additional
tools through the same API and appear under **View → Viewport**. Try
`./heme module contrib/plan-view`, then load
`contrib/plan-view/build/module/heme.plan_view.hemod`. Select a Mesh Instance
and choose **View → Viewport → Plan**. Click or drag to edit X/Z while keeping
Y fixed. Choose **Transform** to restore the standard handles.

See [the viewport extension API](docs/viewport-tools.md) for module registration,
property roles, handling gestures and providing custom surfaces.

## Building a saved scene

```sh
./heme build "examples/03. Tidal Opal/Animated Sprite Opal.heme"
node "examples/03. Tidal Opal/tests/player.mjs"
```

The build stages a player under the project's `build/<filename>.heme/` folder.
Open `build/desktop/scene_player.app` or `build/web/index.html` there. The player
uses the selected preview window, saved textures, samplers, material shaders,
field bindings and parameter links. It supports registered built-in nodes.
Projects requiring extension node implementations need a runtime adapter.
Custom shaders require Metal or WebGPU. The CPU path remains a fallback for
built-in shading.

## Pointer and keyboard animation

Open **examples/07. Press and Scale**. Hold the primary mouse button in the
preview to grow the ruby, release to shrink it, or press R to reset it. Clicking
inside the preview gives it keyboard focus. Clicking elsewhere returns the
keyboard to the editor.

- **Input → Click** emits `clicked` on primary button down and `released` on up.
  The click position uses stage pixels. Held stays at 1 while pressed.
- **Input → Key Press** emits `pressed` once per key down. Leave Key blank for
  any supported key, enter a letter or digit, or use Space, Enter, Escape, Tab,
  Backspace, Up, Down, Left or Right. ASCII letters match regardless of case.
- Both nodes expose a one-step Pulse and a Count. Their event outputs connect
  directly to Tick inputs, including named Lua handlers. Input continues to
  expose continuous pointer coordinates and button state.
- **Animation → Tween** uses simulation time. Connect Click.clicked to start,
  Click.released to reverse and Key Press.pressed to reset. Seconds controls
  full travel in either direction. Reversing preserves the current phase.
  Zero seconds jumps to the endpoint. The finished event fires on arrival at
  either end. Reset returns to From without emitting finished.
- **Animation → Lerp** maps T to a number between From and To. Values outside
  0–1 extrapolate so curves like Back Out can overshoot. Bind Tween.Progress
  to several Lerp nodes for synchronized motion, or use Tween.Value directly.
  Both nodes ship in the optional global `heme.animation.hemod` module.
- **Sprite2D → Origin** places the pivot relative to the visible UV crop.
  The default (0, 0) anchors the top left. Set (0.5, 0.5) and use Center
  to scale around the middle. (1, 1) anchors the bottom right. The pivot
  also applies to negative scales.

## Optional inline Blood

For reusable native code, build a standalone `.hemod`. Inline Blood is an
opt-in workflow for project-specific experiments.

1. Run `./heme module contrib/blood-script`.
2. Open **File → Settings → Global** or **Project**, then add
   `contrib/blood-script/build/module/heme.inline_blood.hemod` under Modules.
3. Under **Settings → Global → Blood Script**, click **Fetch SDK**.
   The module installs its matching HEME SDK packages offline in
   `~/Library/Application Support/HEME/SDK/`. All projects for this user
   share the installation. Adding the module to one project leaves it
   unavailable in other projects.

Create an inline module in **Resources → + Blood**,
edit the source and choose **Compile & Enable Blood…**. HEME saves the
project and compiles all its Blood resources to one cached native `.hemod`.
Only enable trusted projects. Their code runs with the editor’s permissions.

Add a registered node from the resource inspector or **Node → Add**.
The node's registration defines its category. Save the project to keep
the exported node IDs with the source. Instances share code and own their
cells independently. Editing the source retires the previous registration.
Compile again after an edit or when reopening a project. A cache hit reuses
the binary. Enabling the module restarts the scene. Build diagnostics go to
`build/project.heme/build/build.log`.

**[Example 09](examples/09.%20Inline%20Modules)** registers Wave and Offset.
Wave declares two event inputs, a numeric output, a custom Direction value
compatible with Vector3, a cleanup callback and an editor control.
**Example 08** still uses the older struct and tick syntax.

Inline source follows the same registration contract as a packaged runtime.
HEME supplies an isolated namespace and the native module entry. The editor
starts each new script with a working numeric example.

```blood
pub fn register(api: heme.sdk.Api) -> heme.schema.Registry {
    let registry = heme.schema.Registry {}
    let add = api.add_node
    let _ = add(mut registry,heme.schema.NodeType {
        id: "project.offset",label: "Offset",category: "Project",
        plain: true,cells: 1,describe
    })
    registry
}

priv fn describe(cell: u64,frame: heme.runtime.Frame) -> heme.schema.Description {
    let signal = frame.sdk.signal
    signal(cell,"project.offset","Offset",["Input","Offset"],["Result"],read).clone()
}

priv fn read(cell: u64,_index: u64,frame: heme.runtime.Frame) -> heme.schema.Value {
    let n = frame.cells[cell].numbers
    frame.sdk.num(n[0] + n[1])
}
```

Use `api.add_type` for value types and ordinary `NodeType` descriptors
for constructors, fields, ports, activation, reactions and cleanup.
Declare a standard Blood package with a line such as `// @dependency lua`.
An optional `// @editor` line starts the editor-only section. Define
`pub fn register_controls(mut catalog: heme.editor.Catalog) -> bool`
there. Desktop and web exports link the runtime portion into the player.
See the [SDK and ABI guide](modules/native-modules/README.md#shared-sdk).

The Apple Silicon editor bundles Blood 0.0.30 and its standard library for builds.
The optional archive supplies the HEME SDK for inline compilation. Set `HEME_BLOOD_ROOT` when building the editor if the distribution lives
outside `~/.blood/toolchains/v0.0.30`. Native compilation still uses the host Clang and
macOS SDK. The cache lives in `~/Library/Caches/HEME/Blood`. Players ship
without the compiler or the native editor cache.

Examples 08 and 09 reference the optional module in this checkout. Build it
with `./heme module contrib/blood-script` before testing. The CLI uses local
sources for compilation.

```sh
./heme scripts 'examples/09. Inline Modules'
build/editor/HEMEEditor.app/Contents/MacOS/HEMEEditor --smoke-blood-scripts "$PWD/examples/09. Inline Modules"
./heme build 'examples/09. Inline Modules'
node 'examples/09. Inline Modules/test.mjs'
```

## Lua scripts

Open **examples/06. Lua Pulse** to see a Timer drive a Lua Script that changes
the renderer background. To start from scratch, create a **Lua** script in Resources,
select it and choose **Edit source…**. Add **Scripting → Lua Script** to the
graph. It starts with the first available Lua script. Use the node inspector to
choose another resource. Each node gets independent properties and private state.

```lua
properties = { speed = Number(2) }
inputs = { tick = Tick, position = Vector3 }
outputs = { result = Vector3 }
state = { distance = Number(0) }

function tick(delta)
    distance = distance + speed * delta
    emit("result", Vector3(position.x + distance, position.y, position.z))
end
```

Connect **Timer.tick** to **Lua Script.tick**. The argument is the timer's delta
in seconds. Link **result** to a Vector3 property. Value ports use normal HEME
binding and conversion rules, including Color and Vector4 compatibility.
The declaration tables accept Number, Bool, Text, Vector2, Vector3, Vector4
and Color. Tick is an event input. Use x, y, z and w for vector components,
including the red, green, blue and alpha channels of a Color.

- A named value input can have a matching function such as `function amount(v)`.
  It runs when the input changes. Optional `onChange(name, value)` follows
  input or property changes. A Tick only calls its named function.
- `onLoad()` runs on first activation. `onUnload()` runs when a loaded
  instance is retired. There is no implicit script update.
- Each loaded Lua Script node owns a VM. Top-level code runs once per live
  instance. Globals, tables and locals captured by callbacks survive between
  calls. Use ordinary Lua locals for private data or the typed `state` table
  for values mirrored into runtime cells. Property and input globals are
  refreshed from the graph before callbacks. Output values hold until the
  next successful emission. Use unique names across declaration tables.
- Editing the source also evaluates it in an isolated VM for validation.
  Closing a scene releases its VMs. Project files contain no live handles.
  Each scene reload starts fresh, including after an edit that reloads it.
  Standalone draw retries roll back changes to live scripts.
- Applying an edit validates declarations and reloads the active scene.
  Stable property names and types preserve overrides. Runtime errors appear
  in the node inspector. Each serialized slot fits one 256-byte runtime cell,
  including JSON string quotes and escapes. The Lua VM uses a 100,000-step
  budget and an 8 MiB memory budget.

Lua ships in the global `heme_lua.hemod` module. Disable it per project like
any other module. Scripts are shared across scenes and travel with the project.

## Property ports and plugin tiers

Click the link icon beside a property in the inspector and choose **Expose on
graph**. Drag a purple output on the right to a compatible input on the left.
Right-click a property wire or a connected socket and choose **Unlink**.
When an output feeds multiple inputs, choose the destination to unlink.
A linked field stays visible until
its last link is removed. Pinned fields stay visible across save and reopen.
Read-only properties have an output only. Property wires share the inspector's
bindings, independently of event ports and array slots.

- **Core** provides the runtime API, rendering, timing, input and sound.
- **Stdlib** plugins ship with the editor. They appear in the same category
  groups as other global modules. Each project can disable them independently.
  Disabled nodes keep their saved state as unavailable nodes. Enable the plugin
  again to reconnect them. Export requires all plugins used by the scene.
- **Contrib** contains optional community plugins. See [the contribution
  guide](contrib/README.md) for the Remap example.

The editor build packages each module under `stdlib/` as a ZIP-format
`.hemod` in `HEMEEditor.app/Contents/Resources/Modules/`. These archives are
global defaults. Moving the app preserves removals. Existing global path lists
are supported. Run `node stdlib/test.mjs` after `./heme editor --build`.

Standalone scene exports compile only the required module runtimes. A trusted
module can supply `src/runtime.blood` with a public `register(api: heme.sdk.Api)` returning
`heme.schema.Registry` in its package namespace. HEME is included automatically. List extra Blood
packages in the optional `dependencies` array in `runtime.json`, as in
`stdlib/lua/runtime.json`.
When node IDs differ from the package name, list them in a package-level
`runtime.json` as `{"types":["contrib.remap"]}`. Rebuild the archive after edits.

Simple nodes use a plain
descriptor with zero-initialized storage. Adding one avoids the constructor
arena and skips copying texture pixels into undo history. Each still has a
runtime cell and editor metadata.

### Property changes and inspector presentation

The editor, player and direct API use the same field contract. Each binding samples
its source on first use and converts it again only when its typed value changes.
If the destination changes independently, the binding reapplies the cached result.
Event ports still deliver repeated events. Observation only reports attempted
deliveries. Runtime samples belong to the instance and are never project data.

A field can supply `version: .Some(callback)` with signature
`fn(u64,u64,heme.runtime.Frame) -> u64`. The arguments are the cell, field
context and frame. Change the token whenever the getter could return a new
value, including changes through direct methods and dependent objects. Leave
it unset for computed fields without a reliable token. HEME then samples the
getter and compares typed values. Only use a revision that covers every
dependency. A token change alone does not trigger a write.

```blood
@derive(schema.Inspect)
pub struct Style {
    @schema.Inspect(group: "Layout", label: "Panel width", min: 0, max: 4096, step: "0.5")
    pub width: f64
    pub visible: bool
    @schema.Inspect(readonly: true, custom: true)
    pub area: f64
}

pub fn style_properties() -> Vec<schema.Property> {
    schema.properties<Style>([schema.Accessor { key: "area", get: .Some(read_area) }])
}
```

Use `schema.properties<Style>()` without arguments when every field uses the
default storage. Return that list in the node's `Description.properties`.
The same API is available as `heme.schema` inside a module. See the Tween
definition in `stdlib/animation/src/runtime.blood` and the NineSlice2D
adapter in `src/runtime/nine_schema.blood`.

- Public fields appear in declaration order. Private fields and fields with
  `skip: true` are excluded. The key defaults to the field name and the label
  defaults to the key. Keep keys stable across saved projects.
- Use `@schema.Inspect(hidden: "inspector")` to hide the field in the inspector
  while keeping its graph port available through Control-hover. Use `"editor"`
  for the graph only or `"both"` for both surfaces. Hidden fields keep their
  slots, bindings, and direct API access. Omit the hint for normal visibility.
- The object constructor initializes runtime cells. Numeric fields use
  `numbers[slot]`, booleans use `integers[slot]`, and one string uses the cell's
  256-byte text storage and length at integer slot 14. Slots default to the
  exposed field index. Pin `slot` for existing layouts. Integer fields use the
  engine's numeric representation with integer coercion.
- Integer bounds use `min` and `max`. Fractional bounds use `minimum: "0.01"`
  or `maximum: "0.95"`. Step controls the editor increment. A choice list
  such as `choices: "Stretch|Tile"` defines zero-based integer limits.
- Each keyed `Accessor` can override `get`, `set` or `version` using the
  corresponding Field callback signature. A custom getter clears the default
  version check unless supplied explicitly. Mark fully custom storage with
  `custom: true` and supply `type_id` for other registered types. The slot
  becomes callback context. Fully custom properties require a getter and,
  unless readonly, a setter. Incomplete custom properties are omitted.
- `schema.Inspect.hints<Style>()` returns metadata alone. A dynamic node can
  still assemble fields directly. Inspector groups preserve binding indices.

### Derived value types

Core and module code can derive the same runtime type and presentation contract.
A type annotation describes the value as a whole. Member annotations use the
same hints as inspector fields.

```blood
@derive(std.Json, heme.schema.ValueType)
@heme.schema.ValueType(id: "example.point", label: "Point", columns: 2,
    description: "Offset from the anchor", port_color: 0x70c4af)
pub struct Point {
    @heme.schema.ValueType(label: "X", units: "px", precision: 2)
    pub x: f64
    @heme.schema.ValueType(label: "Y", units: "px", precision: 2)
    pub y: f64
}

@derive(heme.schema.Inspect)
pub struct Marker {
    @heme.schema.Inspect(label: "Anchor", columns: 1, editor: "members")
    pub point: Point
}
```

Create the contract with `let point = heme.schema.ValueType.contract<Point>()`.
Use the usual registry or SDK `add_type` callback. The default ID is the
qualified Blood name. Use a stable explicit ID for saved projects. Optional
`base` and `accept_base` use the existing representation compatibility rules.
Attach custom conversions and normalization callbacks before registration.

For a node that already has a whole-value field, use `point.compound(field)`
as its input. For a derived node, pass the whole-value accessors and the
registered types when building its properties.

```blood
let hooks = [heme.schema.Accessor {
    key: "point", get: .Some(read_point), set: .Some(write_point)
}]
let properties = heme.schema.properties<Marker>(hooks, registry.values)
```

The generated member fields use the owning cell's scalar layout. In this
example the whole-value callbacks must read and write numbers 0 and 1.
For other layouts, pin member slots or pass member accessors as the second
argument to `point.compound`. Nested structs expand into dotted member keys
in declaration order. Read-only parents also lock their members. The type
descriptor carries member hints once. Compiled links still use field callbacks.

Presentation defaults include `description`, `icon`, `units`, `precision`
(0–15 decimal places), `columns`, `port_color` and `editor`. Local field
hints take precedence. Editor IDs select registered controls compatible with
the value. Use `members` to show only a compound's members. Without a custom
control the inspector builds a member grid automatically. Display rounding
does not change stored data. See the Vector3 and Vector4 nodes and the Dial
module's Angle contract for complete examples.

## GUI and NineSlice2D

**NineSlice2D** is a core Renderable. Connect its Renderable output to a renderer.
Width and Height set the destination size. Left, Top, Right and Bottom select
source pixels within the UV crop. Border Scale sizes the borders independently.
Opposing borders shrink together when they exceed the destination size.
Edges can stretch or tile. The center can stretch, tile or stay empty.
Turn off **Nine Slice** for a single stretched rectangle. In WGSL, `uv` follows
the source texture and `objectUV()` spans the entire rectangle from zero to one.

**GUI** ships as `heme.gui.hemod`. Disabling the module leaves NineSlice2D available.
Connect each control to the renderer in draw order. Connect a parent's Layout
output to a child's Parent input to inherit position, visibility and enabled
state. An anchor of (0.5, 0.5) places the child's origin at the parent's center
before adding the position offset.

- Canvas follows the render surface. Control provides a layout rectangle.
  Both start with Draw Background off.
- Panel and Button start with a plain background. Each control exposes Texture,
  Material and Samplers. Enable Nine Slice per control to preserve the borders.
  Draw Background can be off while a button still receives input.
- Button adds hover, pressed, disabled and focus skins. Unassigned state fields
  inherit the normal skin. A press captures the pointer. Releasing inside clicks,
  releasing outside cancels, and Enter or Space activates a focused button.
  Use a separate Text2D or sprite for content.

For direct Blood use, depend on `heme.gui` and see
[the standalone GUI client](tools/gui-smoke/src/main.blood). Create controls on
a living graph with `Canvas.create`, `Control.create`, `Panel.create` and
`Button.create`. Use `control.surface().set_style` with a `heme.SliceStyle`
and `button.set_skin` with a texture and a MaterialUse. Feed window input through
`heme.surface_input` before advancing the graph. The typed event outputs are
`click()`, `pressed()`, `released()`, `entered()` and `focus_event()`.
For a standalone rectangle use `heme.NineSlice2D.create` with the renderer,
optional texture and style.

## Launch Bay

Open `examples/12. Launch Bay` and run the startup scene. Its two Scene nodes
own the Menu and Game instances. Start's clicked output connects to Menu's
Unload input and Game's Load input. The Menu button in the game reverses the
connections. Both inputs accept Tick events and change the same Loaded
property available in the inspector. Loading an already loaded scene preserves
its state.

Each hit moves the beacon and adds a point. The Beacon Run Lua script owns
the score for one game instance. Returning to the menu unloads that instance,
so the next game starts at zero.

```sh
./heme build 'examples/12. Launch Bay'
node 'examples/12. Launch Bay/test.mjs'
```

## ParticleEmitter2D

Create a ParticleEmitter2D under 2D and connect its Renderable to a Renderer.
Set particles per second to zero for bursts only. Send a Tick to **burst** or
bind a number to **Burst trigger**. A transition from zero or below to positive
fires once. A held positive value does not repeat. The graph advances particles
once per simulation step, independently of how many windows draw them.

Each particle starts at the emitter's world position and moves independently.
Speed is in pixels per second, gravity is vertical acceleration and drag slows
the motion. Size interpolates in pixels over the lifetime in seconds. The
emitter uses the sprite texture, UV, material and indexed sampler controls.
Without an image, particles are solid squares. A resolved sampler at index
zero takes precedence over the texture field.

For direct use with an existing frame, renderer, texture and material, create
the emitter once in an initialization function that returns an Option.

```blood
let emitter = heme.ParticleEmitter2D.create(mut frame,renderer,
    heme.ParticleSettings { rate: 0.0,count: 28.0,lifetime: 0.64 }) ?? return .None
let _ = emitter.set_texture(mut frame,.Some(texture))
let _ = emitter.set_material(mut frame,material)
let _ = emitter.sprite().set_position(mut frame,heme.types.Position { x: 400.0,y: 250.0 })
emitter.burst(mut frame)
```

Call `emitter.advance(mut frame,dt)` once per simulation step for a standalone
emitter. Use `emit` for a specific count, `live_count` for inspection and
`clear` to reset. Live particles stay outside saved scene data. An emitter
discards excess spawns at 65,536 live particles to bound allocations.

## Ion Wake

Open [Ion Wake](<examples/G01. Ion Wake/README.md>) in Interact mode and click
to launch. Move with WASD, aim with the mouse and hold left click to fire.
Five gun kills charge a screen-clearing pulse on Space.
This example combines Lua gameplay, a WGSL ripple shader, and Text nodes for
the HUD. It requires Metal or WebGPU.

## Last Fare

[Last Fare](<examples/G02. Last Fare/README.md>) is a three-crossing slot game
with a project-local Blood gameplay module. Build the module first with
`./heme module "examples/G02. Last Fare/game"`. The game uses the Audio module,
a texture atlas and a WGSL vertex stage on Metal and WebGPU. Press Space to
spin and 1–3 to hold up to two reels.

## Runtime inspection and observation

The Scene panel combines authored nodes and live instances. Gold squares
mark **Stage Fixtures** in the active scene. Mint circles mark **Instances**
under their owner. Expand an instance to see its read-only nodes. Select a
fixture to edit it or use **Live I/O** in its inspector to inspect it. An
`@index` identifies a slot, with `@0` reserved for the root. Spawned instances
also show their spawner's ticket. A slot can be reused. Select a node to read
its properties and port revisions without changing the authored scene. The
tree can be used with recording off.

**Activity** is next to Graph and Resources. Choose a capture mode to start
a new session. Use the editor's Pause and Step controls to examine a frame.

- **Off** is the default. It clears the capture. The ordinary scene step has
  no recording calls, timestamps, event allocations or value sampling.
- **Counters** shows calls per simulated second since recording started,
  delivered inputs, callbacks reporting a change, binding attempts, writes
  reporting no change, and average elapsed microseconds per callback. Counts
  are per destination cell and per load generation. A setter returning false
  can mean an unchanged value or a rejected write. Timings include time in
  callees and measure elapsed time, not GPU execution.
- **Trace** retains the newest 2,048 events. Use Lifecycle to isolate graph
  changes or Selected to follow the current runtime selection. Selecting a
  destination row opens its read-only inspector. The step number groups events
  from a single simulation tick. An output revision can have multiple deliveries.
  Property values and output revisions for the selected node are sampled at
  step boundaries. Intermediate changes within a step can coalesce.

### Blood API

Keep one `heme.runtime.Observer` per simulation, outside the graph and project.
Call `heme.scene.observe` in place of `heme.scene.tick_fonts` while recording.
Both use the same Execution, Stages and FontHost services and advance the graph
exactly once. A listener runs synchronously. Copy any event data you need to
keep and avoid re-entering the simulation from the listener.

```blood
let observer = heme.runtime.Observer { capacity: 2048, trace: true }
// In the simulation loop, with the same graph and plan as an ordinary tick
let changed = heme.scene.observe(mut observer,scene_id,mut graph,mut children,
    shared,delta,plan,code)
let latest = observer.recent(0)
```

- Provide `listener: .Some(callback)` for a `fn(heme.runtime.Event)` sink.
  Capacity zero delivers to the listener without retaining events. Choose a
  capacity at construction and keep it fixed for the session. A monotonic
  nanosecond `clock` function enables elapsed-time measurements.
- Use the event's `instance.generation` to distinguish reloads. The identity also
  includes scene, index, parent index, owner cell and ticket. Dynamic wire
  deliveries include a sender identity. First observation of an already live
  instance counts as a load. Closing the observation session retires its live
  identities.
- Child node inventories come from the instantiated program. Supply the root's
  node table via `observer.inventory(0,nodes)` when its topology changes. Keep
  a `heme.runtime.Probe {}` per watched node and call
  `observer.sample(index,mut probe,description,frame)` against the matching
  frame. The first sample establishes a baseline. Call `observer.close()` on
  teardown. Recording doesn't serialize subscriptions or retain module callbacks
  in scene data.
