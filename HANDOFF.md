# HEME: Codex handoff

Snapshot: December 30, 2026. Working folder: `/Users/jlandrum/Projects/heme`.

## Start here

This is James Landrum's local multimedia engine project, written in Anomaly Co's
Blood language. Continue the existing implementation on his Mac. The engine,
working desktop/web example, and native editor already exist. Do not restart the
project, substitute another language, or create a cloud version.

Read these in order:

1. [AGENTS.md](AGENTS.md), then [AGENTIC.md](AGENTIC.md) if present. AGENTIC.md is
   intentionally gitignored; the handoff files also preserve its main requirements.
2. [Architecture and design rules](docs/handoff/ARCHITECTURE.md).
3. [Status, validation and pending work](docs/handoff/STATUS_AND_NEXT_STEPS.md).
4. [README.md](README.md) for the user-facing workflow.
5. The installed Blood instructions before editing Blood source:
   `/Users/jlandrum/.blood/toolchains/v0.0.30/share/skill/SKILL.md`.

The workspace pins **Blood 0.0.30**. Use its actual documentation and source;
do not guess APIs based on other languages or newer Blood versions.

## Module packaging update

Modules now ship as single `.hemod` ZIP archives. Rebuild old modules and
use Locate in Settings to point projects to the new file. See
[the module guide](modules/native-modules/README.md) for native and WASM loading.

## Commands

Run from the HEME root unless an example explicitly says otherwise. Quote folders
with spaces. Run compiler/build commands sequentially; concurrent invocations
have shared cache/staging concerns.

```sh
./heme check
./heme lint
./heme test

./heme build "examples/01. Display Sprite"
./heme build "examples/01. Display Sprite" web
./heme run "examples/01. Display Sprite"
./heme smoke "examples/01. Display Sprite"
./heme smoke-window "examples/01. Display Sprite"

./heme editor --build
./heme editor
./heme editor /absolute/path/to/project.heme

./heme module "examples/02. Extensible Editor"
node "examples/02. Extensible Editor/tests/module-smoke.mjs"
```

`./heme test 'test name'` forwards a focused test filter to Blood.
Node.js is used for WASM smoke checks and the portable module host; it is not a
build generator. The build tooling itself is Blood.

Application and module build commands require an **explicit project folder**,
relative to the caller or absolute. External projects use ordinary local package
dependencies and do not register in HEME's workspace.

The editor app is `build/editor/HEMEEditor.app`. Example 01 outputs live in its
own `build/desktop/` and `build/web/`. Example 02 currently produces
`examples/02. Extensible Editor/build/module/dial_module.hemod`.

## Working with James

- Carry requested changes through implementation and appropriate verification.
  Do not repeatedly ask permission for work already authorized.
- Read the code to diagnose failures. Avoid building layers of helper tools to
  work around an underlying bug. Keep changes small and cohesive.
- Keep the core minimal and extension APIs open. Built-ins and plugins use the
  same registration APIs. Concrete node behavior belongs to its module.
- Prefer concise progress and results. Do not add tutorial text or explanatory
  labels throughout the editor UI.
- A build passing does not establish that a window appears or sprites render.
  Verify the actual interaction or rendering affected by the change.
- Preserve open editor sessions and unsaved projects. Do not kill or restart the
  user's editor to test a build. Previous GUI checks used a separate temporary
  app with a distinct bundle ID.

## Local environment and Git

The launcher `heme` selects the compiler/SDK and runs `heme.build.main`. Build
configuration is in `tools/build/src/toolchain.blood`; the macOS compiler adapter
is `tools/build/compiler.sh`. Defaults use Homebrew LLVM and LLD plus Apple Command
Line Tools. Overrides include `BLOOD_CC`, `HEME_HOST_CC`, `SDKROOT` and
`BLOOD_WASM_LD`.

Earlier sandboxed runs used `/tmp/blood-cache-501` because the normal cache was
not writable. An RVM `operation not permitted: ps` startup line was incidental.
Do not assume those sandbox constraints will apply in Codex.

The user previously requested a private personal GitHub repository and pushes.
**At handoff, this workspace has no `.git` directory.** No remote, branch or commit
can be verified here. Establish the actual repository state before Git work; do
not claim the latest changes were pushed. Keep the existing sources intact.

`.gitignore` excludes build outputs, caches and AGENTIC.md, and makes an exception
for the real `tools/build/` sources. Generated files belong under ignored build
folders, never `src/`.
