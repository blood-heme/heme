# Last Fare

Earn passage across three stretches of the Styx. Each crossing gives you eight
pulls to pay 22, 30, then 38 coins. A pair pays 5 and a triple pays 18. Every
star adds 2, including stars in a match. Your purse resets at each pier.

Drag to look around the cabinet. Release to keep the new angle.
Press **Space**, click the lever or press **Spin**. After a pull, press
**1**, **2**, or **3** or click the corresponding reel to hold it. The cyan
buttons show your holds. You can lock up to two reels until you release them.
Keep a pair for guaranteed income, or keep individual stars for a chance at
a bigger payout. Spin again to board after paying or retry after losing.

## Build from the repository root

Use the current checkout with Blood 0.0.30. Build the project-local gameplay
module before opening the scene for the first time or after changing its source.

```sh
game='examples/G02. Last Fare'
./heme module "$game/game"
./heme editor "$game"
```

Switch the viewport to **Interact**. To export for macOS and WebGPU and run
the gameplay test, use the following commands.

```sh
./heme build "$game"
node "$game/test.mjs"
```

The module archive lives in `game/build/module/lastfare.hemod`. The player's
build includes the module runtime. The web export needs a browser with WebGPU
and WebAssembly JSPI. This game uses GPU shader features on both platforms.

## Inside the scene

Double-click **Controls** to find Pointer Events 3D. **Machine & stage**
contains the camera, renderer, lighting and separate groups for the
harbour, cabinet, reel assembly and controls. Open **Controls & lever**
to inspect the raised Spin button and handle.

- Spin and the lever use Pick ID 1. The three reels and their matching
  hold buttons use 2, 3 and 4. The cabinet and scenery use zero. The
  gameplay module receives only Clicked ID and drag deltas from HEME.
- [Fare Machine](game/src/runtime.blood) owns the reels, holds, payout rules,
  and crossing progression. Its Tick, Pointer Events 3D and Key Press connections use
  ordinary HEME ports and properties. It has no rendering dependencies.
- The standard Blood Audio module plays the ratchet, brakes, latch and bell
  when the corresponding event counters increase.
- Three Cylinder meshes spin independently. The **Styx 3D** shader turns
  the cabinet toward the player, pivots the lever and snaps projected
  vertices to a coarse grid. Each part has its own material parameters.
- The machine’s focus signal drives both the cabinet angle and the
  perspective camera’s field of view. The brakes engage at 1.65, 2.26
  and 2.87 seconds. Each drum bounces briefly as it settles.
- [Cabinet.wgsl](Cabinet.wgsl) is the readable copy of the shader stored in
  the resource library. Apply edits through Resources → Styx 3D → Edit
  WGSL. The editor saves changes in the project library.
