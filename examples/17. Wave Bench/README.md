# Wave Bench

Synthesized audio. Open the project in **Interact** mode. Focus the preview and tap **A**, **S** and **D** to compare the voices.

Each Key Press sends its pressed event to a Synth Voice play input. All three use 330 Hz and the same envelope, filter and gain. A selects sine, S saw and D pulse. The colored diagrams are reference textures for the initial oscillator shapes. The bundled Audio module generates the sound.

Try setting the Pulse voice’s pulse width to 0.5. Compare it with the original 0.28. Increase Release to hear how the sound continues after the gate closes. The diagram stays fixed when you edit the voice.

The check simulates all three keys and compares the generated PCM samples for distinct, finite signals with matching lengths and quiet tails.

Run from the repository root.

```sh
./heme editor "examples/17. Wave Bench"
./heme build "examples/17. Wave Bench"
node "examples/17. Wave Bench/test.mjs"
```
