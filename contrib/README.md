# Community plugins

Each contribution lives in its own folder and ships as an optional `.hemod`.
Build the example from the repository root with `./heme module contrib/remap`.
Load `contrib/remap/build/module/remap_module.hemod` under Project or Global
settings. Remap converts a number from one range to another. A zero-width
source range returns the destination minimum. Values can extrapolate.

For a pull request, include source, a stable namespaced node ID, a usage
example and tests. Document dependencies and target support. Leave generated
builds out of the PR. Use the public schema and runtime APIs. The Remap
example exports both native and WebAssembly entry points.

Set `label` and `category` on the module's returned `heme.schema.Registry`
to choose its Settings name and collapsible group. Node categories still drive
the Add menu. With no module category, Settings uses the common node category
or General for mixed or empty registries. Keep the package ID stable because
project overrides use the manifest ID.

## Optional Blood Script

[Blood Script](blood-script) adds inline native compilation and a Global
Settings extension. Use it for project-specific prototypes. For production
native extensions prefer a standalone package like Remap or Dial.
