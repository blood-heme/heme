# Prism Relay

Render textures and post-processing. Open the project in **Interact** mode. Hold the pointer down to enlarge both gems. Release to shrink them.

Follow the **Tile pass** renderer. It draws one Ruby sprite into the 48 × 48 **Live tile** render texture. Its **Prism stack** render settings apply Negative, then Sea glass. The window renderer samples that same texture twice, at 3× and 5×. The captions stay outside the effect stack.

In Resources, select **Prism stack** and reverse the materials. Tinting before inversion produces a different palette. Remove both effects to see the original red sprite. Change one monitor’s scale to see which changes belong to the consumer.

The check follows the shared texture offset, the effect order and the source sprite’s zoom through the exported draw commands.

Run from the repository root.

```sh
./heme editor "examples/15. Prism Relay"
./heme build "examples/15. Prism Relay"
node "examples/15. Prism Relay/test.mjs"
```
