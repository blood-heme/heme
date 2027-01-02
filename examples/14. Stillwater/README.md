# Stillwater

Open the project in **Interact** mode with Metal or run the WebGPU export. The lake starts at 07:00. A full day takes **10 minutes** of running time.

- Drag to orbit the gap between the distant shores. Release to keep the new framing.
- Move the pointer to reveal the clock. The controls fade after three seconds of inactivity.
- Drag the colored timeline to set the time. The midpoint is noon. Dragging keeps the clock at the selected time until release.
- Use the pause button to hold the light while the waves and boat keep moving. Press play to resume from the selected time.

The Daylight Lua node tracks the 600-second cycle and captures each gesture on press. A drag that starts on the lake continues to orbit even when it crosses the slider. [Daylight.lua](Daylight.lua) mirrors the script in Resources. Keep the bundled Lua module enabled.

```sh
./heme editor "examples/14. Stillwater"
./heme build "examples/14. Stillwater"
node "examples/14. Stillwater/test.mjs"
```

## Try the material

Open **Resources → Morning light**. The Clock node’s elapsed time drives **seconds**. Pause and step to inspect individual frames.

- Set **breeze** to 0 to remove the short wind ripples. Increase it to 1.5 to break up the sun path.
- Set **swell** to 0 to stop pitch and heave. The boat still drifts slightly. At 1 the water height at the two ends of the keel determines the boat’s vertical position and angle.
- Open **Resources → Lake** to edit the WGSL. [Lake.wgsl](Lake.wgsl) is a readable copy of the embedded source. Update both when changing the example.

## Measure performance

In the Metal and WebGPU players, the Lake shader draws FPS and render size in the top-left corner. The Window node has **Track performance** enabled. Its **FPS**, **Render width**, **Render height** and **GPU ms** properties feed the material’s **stats** vector. The counter measures completed frames, which can differ from the frames shown by the display.

The Window uses **Resolution → Display**. Resize it or enter fullscreen to see the render dimensions change. The logical stage stays at 1280 × 720, so the controls keep the same input coordinates. To compare FXAA presets, hold the camera and window size steady and allow two seconds for a full sample at the new setting.

## Compare anti-aliasing

Move the pointer or tap the water to reveal the FXAA selector beside the clock. Look at the oars against the water. Low, Medium and High search up to two, five and ten pixels along each side of an edge. Medium is the default. Off returns the source color. Remove FXAA from **Lake finish** for a baseline with no post pass.

The Daylight output **aa** drives both the selected label and the FXAA material’s **quality** parameter. Other projects can create this editable material with **Render Settings → Post Processing → + FXAA…** or `Material.fxaa(mut frame, 2)` followed by `settings.set_effects(mut frame, [material])`. The software fallback skips custom post shaders.

## How the reflection works

The material traces a 3D world on the GPU. The eye orbits a point 22 metres ahead. Drag horizontally through ±12° or vertically from −2° to +5° relative to the initial view. This range keeps the boat and the modeled shoreline in frame.

Each camera ray tests the moving boat and landscape up to its intersection with the lake. At the water surface, three moving bands of waves perturb the normal. A second ray leaves that point in the reflected direction and runs the same intersection tests. The sky, sun and moon appear only on rays that miss the geometry. The two passes share the boat’s position and orientation, derived from water heights sampled at the bow and stern.

| Slot | Resource | Contents |
| --- | --- | --- |
| 0 | Stillwater preview | Static 640 × 360 image for software rendering |
| 1 | Basin and pines | Height, light and surface class on a logarithmic depth grid, sparse pine and boulder voxels, and detail noise |
| 2 | Cedar boat | Sparse 8 × 8 × 8 voxel blocks for the planks, ribs, seats, blanket, lantern and oars |
| 3 | Wave slopes | Two slope components and crest height for the water normals |

The geometry generator stores maximum heights for groups of eight depth layers in rows 172–190 of the basin texture. Each channel covers a different horizontal radius. Camera and reflected rays select a radius that covers their path and skip the group when it is empty or below the entire ray. Regenerate these bounds together with the terrain and trees.

The scene uses a custom material. Its geometry is embedded in the project and the boat is animated by the shader. Other mesh nodes added in the editor are outside this material’s ray tracer.

## Regenerate the models

The optional [geometry generator](geometry/world.cpp) uses C++17 to build the terrain, branch whorls and [boat](geometry/boat.hpp). Neither the editor nor the exported player needs the generator. With the project closed, run the following from the repository root to replace the two geometry textures in the active resource library.

```sh
python3 "examples/14. Stillwater/geometry/rebuild.py"
```

The software preview is a separate still frame. Refresh it when changing the composition. Rebuild the project before running the playback check, which validates the packed geometry offsets, full day cycle, camera limits, scrubbing, pause and control fading.
