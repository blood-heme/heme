import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { loadArchive, loadModule } from '../modules/native-modules/web/module.mjs';

const wasm = { name: 'wasm32', api: 1 };
const manifest = { version: 2, id: 'test', module_version: '1.0.0', engine_version: '0.1.0', targets: [wasm] };
const unexpected = () => assert.fail('Read incompatible module bytes');
await assert.rejects(loadModule({...manifest, engine_version: '0.10.0'}, unexpected), /Requires HEME engine/);
await assert.rejects(loadModule({...manifest, targets: [wasm, wasm]}, unexpected), /Duplicate/);
await assert.rejects(loadModule({...manifest, module_version: '1.0.0-alpha.01'}, unexpected), /Invalid/);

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
    const audio = await loadArchive(await readFile(new URL('heme.audio.hemod', directory)));
    for (const [kind, key, count] of [['heme.synth_voice', 'waveform', 4], ['heme.sound_effect', 'preset', 4], ['heme.ui_sound', 'preset', 6]]) {
        const initial = audio.call({op: 'construct', kind});
        const choice = initial.node.properties.find(p => p.field.key === key).field;
        assert.equal(choice.choices.length, count);
        for (let i = 0; i < count; ++i) {
            const value = {...choice.value, data: String(i)};
            const {frame} = audio.call({op: 'write', kind, cell: 0, frame: initial.frame, key, value});
            const played = audio.call({op: 'port', kind, cell: 0, source: 0, frame, key: 'play'});
            assert.equal(played.sounds.length, 1);
            const [pcm] = played.sounds;
            assert.ok(pcm[0] === 0 && pcm.at(-1) === 0);
            assert.ok(pcm.every(n => Number.isFinite(n) && Math.abs(n) <= 1));
            assert.ok(pcm.some(n => Math.abs(n) > 0.001), kind + ' preset ' + i);
            assert.equal(audio.call({op: 'describe', kind, cell: 0, frame: played.frame}).sounds.length, 0);
        }
    }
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
