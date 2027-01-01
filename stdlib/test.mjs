import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { loadArchive } from '../modules/native-modules/web/module.mjs';

const directory = new URL('../build/editor/HEMEEditor.app/Contents/Resources/Modules/', import.meta.url);

async function check(kind, inputs, output, expected) {
  const plugin = await loadArchive(await readFile(new URL(kind + '.hemod', directory)));
  assert.equal(plugin.call({op: 'catalog'}).nodes[0].id, kind);
  let state = plugin.call({op: 'construct', kind});
  for (const [key, input] of Object.entries(inputs)) {
    const field = state.node.properties.find(p => p.field.key === key).field;
    const value = {...field.value, data: JSON.stringify(input)};
    state = plugin.call({op: 'write', kind, cell: 0, frame: state.frame, key, value});
  }
  const result = state.node.properties.find(p => p.field.key === output);
  assert.equal(Number(result.field.value.data), expected, kind);
}

{
    const animation = await loadArchive(await readFile(new URL('heme.animation.hemod', directory)));
    const kind = 'heme.tween';
    let tween = animation.call({op: 'construct', kind});
    const property = key => tween.node.properties.find(p => p.field.key === key).field;
    const write = (key, n) => {
        const value = {...property(key).value, data: JSON.stringify(n)};
        tween = animation.call({op: 'write', kind, cell: 0, frame: tween.frame, key, value});
    };
    assert.equal(property('Seconds').step, 0.05);
    assert.equal(property('Curve').choices.length, 6);
    write('Seconds', -2);
    assert.equal(Number(property('Seconds').value.data), 0);
    write('From', 8);
    assert.equal(Number(property('Value').value.data), 8);
    assert.equal(property('Value').read_only, true);
    write('Value', 42);
    assert.equal(Number(property('Value').value.data), 8);
}

await check('heme.math', {A: 2, B: 3}, 'Sum', 5);
await check('heme.logic', {A: 2, B: 3}, 'Less', 1);
const debug = await loadArchive(await readFile(new URL('heme.debug.hemod', directory)));
const observation = debug.call({op: 'construct', kind: 'heme.debug'});
assert.equal(observation.node.properties[0].field.value.type_id, 'heme.any');
assert.equal(observation.frame.cells.length, 0);
const gui = await loadArchive(await readFile(new URL('heme.gui.hemod', directory)));
for (const name of ['canvas', 'control', 'panel', 'button']) {
    const { node, frame } = gui.call({op: 'construct', kind: 'heme.gui.' + name});
    const fields = node.properties.map(p => p.field.label);
    assert.ok(fields.includes('Nine Slice'));
    assert.equal(Number(frame.cells[0].integers[6]), 0);
    const skins = name === 'button' ? ['', 'Hover ', 'Pressed ', 'Disabled ', 'Focus '] : [''];
    for (const skin of skins) {
        for (const field of ['Texture', 'Material', 'Samplers']) {
            assert.ok(fields.includes(skin + field), name + ' missing ' + skin + field);
        }
    }
}
console.log('Bundled module archives passed.');

const kind = 'heme_lua';
const lua = await loadArchive(await readFile(new URL(kind + '.hemod', directory)));
const script = lua.call({op: 'script', kind, key: `
  properties = { speed = Number(2) }
  inputs = { tick = Tick }
  outputs = { result = Vector3 }
  local distance = 0
  function onLoad() distance = 1 end
  function tick(dt)
    distance = distance + speed * dt
    emit("result", Vector3(distance, 0, 0))
  end
  function onUnload() emit("result", Vector3(-1, 0, 0)) end
`});
let {frame} = lua.call({op: 'construct', kind, frame: script.frame});
const source = frame.cells.length;
frame.cells.push({integers: Array(16).fill('0'), numbers: [0, 0.25, ...Array(14).fill(0)], bytes: Array(256).fill(0)});
function invoke(op) {
  const result = lua.call({op, kind, frame, cell: 0, source, key: 'tick'});
  frame = result.frame;
  const output = result.node.properties.find(p => p.field.key === 'result');
  return JSON.parse(output.field.value.data).x;
}
assert.equal(invoke('port'), 1.5);
const live = frame.cells[0].live;
assert.notEqual(live, '0');
assert.equal(invoke('port'), 2);
assert.equal(frame.cells[0].live, live);
assert.equal(invoke('unload'), -1);
assert.equal(frame.cells[0].live, '0');
assert.throws(() => lua.call({op: 'script', kind, key: 'function incomplete('}));
console.log('Lua typed outputs, Tick and lifecycle passed.');
