# Ember Garden

Particle emission and materials. Open the project in **Interact** mode. Watch the teal particles rise. Click anywhere for a burst of orange sparks.

**Fireflies** emits 34 particles per second with upward acceleration. **Cinders** has a continuous rate of zero. Each Click sends a single burst of 64 through its burst input. Both emitters sample the same soft **Pin light** texture with different tint materials.

Set Fireflies’ emission rate to zero and wait for the last particles to fade. Click again. Change Cinders’ Gravity Y from 210 to −210 and compare the direction of the sparks. Edit one material to recolor only its emitter.

The check counts particles of each tint before, during and after a burst, including a held click.

Run from the repository root.

```sh
./heme editor "examples/16. Ember Garden"
./heme build "examples/16. Ember Garden"
node "examples/16. Ember Garden/test.mjs"
```
