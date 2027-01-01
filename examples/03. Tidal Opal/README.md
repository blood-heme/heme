# Tidal Opal

Open the saved scene from the HEME repository root with

```sh
./heme editor "examples/03. Tidal Opal/Tidal Opal.heme"
```

Use Metal for the custom shader. Select **Resources → Tidal Opal** and try
changing **bands** from 4 to 2 for wider stripes, **warp** from 2.25 to 0
for smooth rings, or **phase** to shift the pattern.

Slot 0 is empty so the incoming color retains the mesh lighting. The shader
uses the distorted UVs to read the Lagoon and Gold leaf ramps in slots 1 and 2.
Both textures are embedded. Select **Opal veins → Edit WGSL** to change the
shader. The separate WGSL file contains a copy of the original source.

## Animated sprite

Open `Animated Sprite Opal.heme` and select **Resources → Tidal Opal**.
The shader takes a `motion: vec2f` input. X follows Timer.Elapsed in seconds.
Y is a speed multiplier. At 1 the cycle lasts four seconds. Try −1 to reverse
it or 2 to double the speed. Pause and Step control the timer. Double-click
the linked X field to freeze the current value, or use the link button to
choose another source. `Sprite Opal.wgsl` is the animated shader source.
