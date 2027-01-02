# HEME examples

For a first editor session, open [Press and Scale](<07. Press and Scale>) and switch to **Interact**. Hold the mouse button, release it halfway through a zoom, then follow the wires from Click to the sprite. For a first Blood application, start with [Display Sprite](<01. Display Sprite>).

Run commands from the repository root. Use **Save As** to experiment without upgrading a checked-in project.

```sh
./heme editor "examples/07. Press and Scale"
./heme build "examples/07. Press and Scale"
node "examples/07. Press and Scale/test.mjs"
```

## Rendering and interaction

| Example | What to try | What to inspect |
| --- | --- | --- |
| [01 · Display Sprite](<01. Display Sprite>) | Run the Blood package and watch the sprite bob. | Follow the direct API from Timer to Renderer to Window. The custom sprite lives in [shared/motion](shared/motion). |
| [03 · Tidal Opal](<03. Tidal Opal>) | Compare the mesh, static sprite and animated sprite. Reverse the animation speed. | Follow indexed samplers, UVs and the Timer binding into WGSL. Open a specific `.heme` file. |
| [06 · Lua Pulse](<06. Lua Pulse>) | Change the script’s speed and single-step the background fade. | Look at how a private phase drives a Color output. [GatedPulse.lua](<06. Lua Pulse/GatedPulse.lua>) is a separate Boolean-gated Number example. |
| [07 · Press and Scale](<07. Press and Scale>) | Hold to grow, release to shrink and press **R** to reset. | Follow Click, Tween and Lerp. Watch how the sprite origin keeps its center fixed. |

## Scenes and lifetime

Work through these in order. Each step changes who owns an object, a connection or a window.

| Example | What to try | What to inspect |
| --- | --- | --- |
| [04 · Scene Instances](<04. Scene Instances>) | Open Companion and trace its clock back into the parent’s material. | A child scene can expose a value across a scene boundary. |
| [05 · Isolated Stages](<05. Isolated Stages>) | Compare the windows. Only the first should draw the orb. | A windowless child supplies geometry. Two renderers share a simulation and keep independent draw lists. |
| [10 · Scene Spawner](<10. Scene Spawner>) | Click to place gems and press **R** to remove the newest. | Compare the startup gem with the instances created at the pointer. |
| [11 · Live Wires](<11. Live Wires>) | Click to advance SOURCE. Press **R**, then click again. | LIVE follows every change. SAVED receives one update through a temporary connection. |
| [12 · Launch Bay](<12. Launch Bay>) | Start, score, return to the menu and start again. | Follow the GUI button through scene replacement. Check that a new game starts with fresh state. |

## Extending HEME

For reusable nodes, start with **02**. For **09** and **08**, run `./heme module contrib/blood-script` once from the repository root. Both projects reference that archive in the checkout. In the editor, follow the [SDK setup](../README.md#optional-inline-blood) for native compilation. Only run trusted projects that compile native code.

| Example | Purpose |
| --- | --- |
| [02 · Extensible Editor](<02. Extensible Editor>) | Build a standalone Dial module. Compare its custom Angle control with a standard Number field and test the portable module interface. |
| [09 · Inline Modules](<09. Inline Modules>) | Inspect the Oscillator asset’s SDK registration. Two instances run at different speeds and drive red and blue independently. |
| [08 · Blood Script](<08. Blood Script>) | **Legacy compatibility.** Compare the older Script struct and tick function with 09. Both produce the same color sequence, so a change to the adapter can be checked against the current API. |

## Focused demos

These projects isolate individual techniques used in the larger games. Open any folder in the desktop editor and select **Interact**. Each guide includes a small experiment.

| Demo | Topic | Try it |
| --- | --- | --- |
| [13 · Type Specimen](<13. Type Specimen>) | Embedded TrueType, Unicode and multiline Text | Hold to shrink the title, release to restore it, then swap the font on one label. |
| [14 · Stillwater](<14. Stillwater>) | 3D ray tracing, lake reflections and daylight | Orbit the far channel and scrub the 10-minute day on Metal or WebGPU. |
| [15 · Prism Relay](<15. Prism Relay>) | Render textures and post-processing | Hold the pointer down to enlarge both gems. Release to shrink them. |
| [16 · Ember Garden](<16. Ember Garden>) | Particle emission and materials | Watch the teal particles rise. Click anywhere for a burst of orange sparks. |
| [17 · Wave Bench](<17. Wave Bench>) | Synthesized audio | Focus the preview and tap **A**, **S** and **D** to compare the voices. |
| [18 · Pick Studio](<18. Pick Studio>) | 3D lighting, camera and picking | Hover over the sphere and cube. Hold either shape to zoom in, then release. |
| [19 · Button Atelier](<19. Button Atelier>) | GUI themes and nine-slice | Hover over each button and hold it down. Compare the corners on both widths. |

## Complete projects

- [G01 · Ion Wake](<G01. Ion Wake>) combines mouse aim, keyboard movement, Lua, particles, procedural audio and a ripple shader. Follow a kill from the simulation to the debris and pulse meter. The project README includes the CPU renderer build option.
- [G02 · Last Fare](<G02. Last Fare>) is the **Night Ferry** cabinet. Build its local gameplay module first. Drag to orbit, then click a reel to trace 3D picking through the gameplay module to a hold indicator.

The [shared](shared) folder contains supporting packages and a playback test host. Numbered folders focus on individual techniques. The G-series folders contain complete games.

## Check the collection

Run `bash examples/check.sh` with the [build toolchain](../README.md) and Node.js installed. It builds the optional module, the Dial archive, the Last Fare gameplay module and the desktop and web players, including all three Opal scenes. Each numbered example has a Node check. For Opal the check exercises the animated variant. These tests inspect module behavior or player output. Use the editor for visual checks.
