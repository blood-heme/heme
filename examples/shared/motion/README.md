# BobbingSprite

An example extension, not an engine built-in. Blood structs do not inherit from
other structs, so BobbingSprite owns a normal Sprite2D handle and adds behavior
by connecting a timer output to its own callback. HEME schedules that callback.

The extension uses only public Session, Input, Timer, and Sprite2D APIs. Sprite2D
provides position access and positioning relative to its render target; the sine
motion and its parameters belong entirely to this example module.
