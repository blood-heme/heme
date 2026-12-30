# HEME

A library-first multimedia engine in Blood. Applications create nodes, connect
outputs to inputs, and call `heme.run()`. HEME owns timer scheduling, event
delivery, rendering, and the platform loop. There is no editor.

## Build

From the repository root:

```sh
./heme build "examples/01. Display Sprite"
```

The folder argument is required and is resolved relative to your current directory;
absolute paths also work. The build reads that folder's package.blood and produces
macOS and browser outputs. To select a target:

```sh
./heme build "examples/01. Display Sprite"
./heme build "examples/01. Display Sprite" web
./heme run "examples/01. Display Sprite"
```

`heme` is a small launcher that selects this Mac's installed compiler and SDK,
then executes the engine's Blood build program. All dependency discovery,
bootstrap generation, compiler invocation, asset bundling, and packaging are
written in Blood under `tools/build`. The build requires no Python, Make, or
Node.js. With the compiler and SDK already configured, its direct invocation is:

```sh
blood run heme.build.main -- build "examples/01. Display Sprite"
```

Each example's outputs are under its own `build/` directory:

| Path | Contents |
| --- | --- |
| `desktop/<package>` | Native executable |
| `desktop/<package>.app` | Finder-launchable macOS app |
| `web/index.html` | Standalone page with embedded WASM and assets |
| `web/app.wasm` | Compiled application module |
| `workspace/` | Generated, isolated Blood compilation workspace |

Open the app bundle or `web/index.html` directly. Space pauses/resumes and R
restarts. Replace an example's `assets/sprite.png` and rebuild to change its image.

## Application code

`01. Display Sprite` is a single application entry point:

```blood
priv fn main() needs { heme.runtime.Session } {
    let window = heme.Window.new(640, 400)
    let renderer = heme.Renderer2D.new(window)
    let image = heme.Image.png("assets/sprite.png")
    let timer = heme.Timer.new(1.0 / 60.0)
    let _sprite = demo_motion.BobbingSprite.new(renderer, image, timer.tick)
    timer.tick.connect(renderer.render)
    renderer.rendered.connect(window.present)
    heme.run()
}
```

BobbingSprite is defined under `examples/shared/motion`, outside the engine. It
extends a sprite through composition; Blood structs do not have class inheritance.
The example declares its nodes as locals and has no frame loop, scheduling code,
raw runtime storage, or host adapter.

## Standalone applications

Applications can live outside the HEME checkout. They do not need their own
workspace, and they must not be added to the engine's workspace:

```sh
/path/to/heme/heme build "/path/to/My App"
# Or, from inside My App:
/path/to/heme/heme build .
```

The application's `package.blood` declares HEME as a normal local dependency:

```blood
Package {
    name: "my_app"
    src: "src"
    deps: [Dep {
        name: "heme"
        source: .Path { path: "/path/to/heme" }
        caps: []
        allow_ffi: true
    }]
}
```

Relative dependency paths are resolved against the manifest that declares them,
so sibling libraries can live outside both the app and engine directories.
`src` is optional; without it, Blood sources are read from the app folder.
All generated files and outputs stay in the application's own `build/` folder.
The app's lockfile (or nearest project workspace lockfile) is copied when present;
Blood resolves missing adapter dependencies only in the generated workspace.
Original manifests, locks, sources, and engine workspace membership are unchanged.

## Engine-owned build tooling

The builder reads the selected application's manifest and recursively follows its
local `.Path` dependencies. It snapshots those sources into `build/workspace` and
rebases their dependency paths there. No app lookup uses the engine workspace.
It generates the entry shim under the staged application's `generated/` folder.
Original manifests and source directories are never modified by the build.

The engine's templates and platform hosts live under `modules/app`. The builder
adds their bootstrap dependency and FFI declarations only to the staged manifest.
Blood compiles the library; Apple Clang links the Cocoa adapter. The web target
uses Blood's `Link` configuration for the browser import and the standard library
for base64 asset packaging. No generated file belongs in an application's `src/`.

The private main is invoked inside an engine-provided session by this bootstrap.
`heme.run()` enters Cocoa's loop on desktop and starts asynchronous frames in the
browser. Platform pulses supply elapsed time; the runtime advances every driver
and delivers changed signals until connections settle. Plugins and built-ins use
the same scheduling and connection APIs; there are no node-type switches.

## Checks

```sh
./heme check
./heme lint
./heme test
./heme smoke "examples/01. Display Sprite"
./heme smoke-window "examples/01. Display Sprite"
```

The twelve Blood tests cover core behavior, multiple timers, connection ordering,
and manifest staging. Smoke checks exercise PNG decoding and rendering natively
and in WASM; the window check inspects sprite pixels in the drawn native view.
Node.js is needed only for WASM smoke tests, not for building.

The workspace pins Blood 0.0.24 and its image dependency. macOS builds require
upstream LLVM, Apple Command Line Tools with the macOS 15+ SDK, and LLD for WASM.
Override `BLOOD_CC`, `HEME_HOST_CC`, `SDKROOT`, and `BLOOD_WASM_LD` as needed.

The initial runtime uses a bounded callback arena (64 cells, drivers, reactions,
and resources each), snapshots frame data for safe plugin callbacks, and renders
on the CPU. The current platform adapter presents one window and PNG sprite per
application. Reference bindings and graph serialization remain future work.
