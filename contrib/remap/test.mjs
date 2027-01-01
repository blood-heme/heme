import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { loadArchive } from '../../modules/native-modules/web/module.mjs';

const bytes = await readFile(new URL('./build/module/remap_module.hemod', import.meta.url));
const plugin = await loadArchive(bytes);
const kind = 'contrib.remap';
assert.equal(plugin.call({op: 'catalog'}).nodes[0].id, kind);
let state = plugin.call({op: 'construct', kind});
function set(key, number) {
  const value = {type_id: 'heme.number', data: String(number)};
  state = plugin.call({op: 'write', kind, cell: 0, frame: state.frame, key, value});
  return Number(state.node.properties.at(-1).field.value.data);
}
set('To min', -10);
set('To max', 10);
assert.equal(set('Value', 0.75), 5);
assert.equal(set('From max', 0), -10);
console.log('Remap passed range conversion and zero-width input tests.');
