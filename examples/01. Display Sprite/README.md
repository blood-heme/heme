# 01. Display Sprite

`src/main.blood` creates `Demo` and calls `heme.run()`. `Demo.new()` groups the
node handles and establishes their connections. It has no advance method or
application loop: all timers and connections are run by HEME.

The moving sprite is `demo_motion.BobbingSprite`, defined in
`examples/shared/motion/src/bobbing_sprite.blood`. It composes an ordinary
Sprite2D with example-specific behavior. Its callback uses public sprite and
timer APIs; bobbing is not a sprite feature in the engine.

```sh
make run
make web
make smoke
make smoke-window
```

Open `build/web/index.html` directly, or `build/desktop/HEME-Display-Sprite.app`
from Finder. Replace `assets/sprite.png` and rebuild to change the image.
Space pauses/resumes and R restarts. The host adapters live in `modules/app`;
the build generates the ignored `src/host.blood` automatically.
