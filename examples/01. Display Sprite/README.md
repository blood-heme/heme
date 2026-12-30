# 01. Display Sprite

`src/main.blood` creates a window, renderer, PNG image, timer, and BobbingSprite
as local variables, connects timer → render → present, and calls `heme.run()`.
HEME owns the application loop; there is no Demo object or per-frame function.

From the repository root:

```sh
./heme build "examples/01. Display Sprite"
./heme run "examples/01. Display Sprite"
./heme smoke "examples/01. Display Sprite"
```

Outputs are `build/desktop/display_sprite.app` and `build/web/index.html` in this
folder. The browser page opens directly without a server. Replace
`assets/sprite.png` and rebuild to change the image.

BobbingSprite lives under `examples/shared/motion`. Its demo-specific behavior
uses public sprite and timer APIs. The engine supplies and generates all host
glue under `build/workspace`; this example has no platform bootstrap sources.
