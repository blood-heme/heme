# Blood Script

An optional editor extension for project-local native prototypes. For
reusable nodes, [build a standalone module](../README.md).

1. Run `./heme module contrib/blood-script` from the checkout.
2. Add `build/module/heme.inline_blood.hemod` from this directory under
   **File → Settings → Global** or **Project**.
3. In **Global → Blood Script**, choose **Fetch SDK**. This installs the
   matching SDK from the archive under `~/Library/Application Support/HEME/SDK/`.
   It works offline and shares the SDK across projects. Clang and the macOS
   SDK are host prerequisites.
4. Use **Resources → + Blood** and **Compile & Enable Blood**. Only run
   source you trust. Recompile after edits or reopening the project.

The module registers the script language, node and Global Settings panel.
The editor bundles the Blood compiler and standard library for ordinary builds.
Removing this module hides its controls and retires its inline registrations.
Saved script source remains in the project. See [example 09](../../examples/09.%20Inline%20Modules).
