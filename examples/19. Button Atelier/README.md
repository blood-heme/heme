# Button Atelier

GUI themes and nine-slice. Open the project in **Interact** mode. Hover over each button and hold it down. Compare the corners on both widths.

The GUI module provides the Canvas, Panel and four Buttons. Each row shares three 20 × 20 textures for idle, hover and pressed states. The two rows use separate Lagoon and Apricot skins. The labels are independent Text nodes.

Both widths use eight source pixels per border at a border scale of two. The middle stretches while each corner stays 16 pixels wide. Turn off nine-slice on **Lagoon wide** to compare ordinary stretching. Swap just its hover texture with **Apricot Hover** to try a mixed theme.

The check verifies that only the hovered button changes texture and both widths keep the same border width.

Run from the repository root.

```sh
./heme editor "examples/19. Button Atelier"
./heme build "examples/19. Button Atelier"
node "examples/19. Button Atelier/test.mjs"
```
