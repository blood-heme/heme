# Ion Wake

Open this project folder in HEME and choose **Interact**. Click to launch.
Move with **WASD** and aim with the mouse. Hold the left button to fire.
Each gun kill lights one of the five charge segments. When full, press
**Space** to destroy every live drone immediately. The grid ripples outward
as the drones explode. Pulse kills score points without refilling charge.

Pink darts chase, purple kites weave and amber sparks surge forward.
Each kill earns 100 points. Every 1,800 points increases pursuit speed.
Three collisions end a run.
Click to retry. The best score lasts until you unload the scene.

Double-click **Arena & simulation** to inspect the wave engine, display,
HUD and three banks of debris emitters. **Pilot controls** and **Sound
effects** open independently from the top-level graph.

## How it works

- Timer drives a Lua Script node and Renderer. The Input node supplies pointer
  coordinates. Click supplies Count and Held. Key Press supplies Held for
  each direction and Count for Space.
- Arena tracks the pilot, swarm, bolts and charge. Select Wave engine to tune
  speed, kills required and the firing interval in seconds.
- The Ion lattice material uses a WGSL shader on a stretched 800 × 500
  surface with slicing disabled. Its shader parameters come from Timer and
  Wave engine. The shader draws the moving lattice, ship, enemies and expanding
  rings and bolt wakes. The HUD and launch prompt use Text nodes.
- Each Debris node is a ParticleEmitter2D. A drone's X and Y outputs drive
  its position. Its fade output triggers a burst on death. All twelve emitters
  share the Ion spark texture. Change Rose flare, Plasma flare or Solar flare
  in Resources to recolor a family, or replace a single emitter's material.
- Wave engine sends event counts to Pitch Sweep and Noise Burst nodes.
  The bolt, drone hit, ready cue, pulse and shield damage each have separate
  gain and envelope controls. The player generates the sound at runtime.
- Edit the script and shader in Resources. The project embeds both resources.
  Arena.lua and Wake.wgsl are readable copies of the original sources.

Metal and WebGPU run Wake.wgsl. The web build below includes Wake.cpu.js,
a software renderer for the same draw commands, shader uniforms, particles and text.
Use `?renderer=cpu` in the standalone page or `mount(canvas, {renderer: "cpu"})`
in the JS module. The CPU path simplifies the lighting and wave equations.
Enable the bundled Lua module when editing.

From the repository root, run the following commands to build and test.

```sh
HEME_WEB_SOFTWARE_RENDERER="$PWD/examples/G01. Ion Wake/Wake.cpu.js" ./heme build "examples/G01. Ion Wake"
node "examples/G01. Ion Wake/test.mjs"
```

The test drives the WebAssembly player with simulated keys and mouse aim and checks
the live material parameters across launch, movement, gun kills, pulse, collisions and restart.
