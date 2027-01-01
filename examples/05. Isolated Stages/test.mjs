let ticks = 0, mixed = false;
const frames = [];
const allocations = new Map();
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const bytes = await readFile(new URL('./build/project.heme/build/web/app.wasm', import.meta.url));
const html = await readFile(new URL('./build/project.heme/build/web/index.html', import.meta.url), 'utf8');
const embedded = html.match(/<script id="heme-wasm" type="application\/wasm">([A-Za-z0-9+/=]+)<\/script>/);
assert.ok(embedded, 'standalone HTML embeds the compiled Blood module');
assert.deepEqual(Buffer.from(embedded[1], 'base64'), bytes);
const module = await WebAssembly.compile(bytes);
assert.deepEqual(WebAssembly.Module.imports(module).map(i => i.name).sort(), ["heme_control", "heme_host_alloc", "heme_host_free", "heme_host_run", "heme_next_frame", "heme_present", "heme_sound", "heme_surface"]);
const { exports: e } = await WebAssembly.instantiate(module, { env: {
    heme_host_alloc: size => {
      const ptr = BigInt(e.blood_alloc(Number(size), 16) >>> 0);
      allocations.set(ptr, Number(size));
      return ptr;
    },
    heme_host_free: ptr => { e.blood_free(Number(ptr), allocations.get(ptr)); allocations.delete(ptr); },
    heme_control: () => -1, heme_sound: () => {}, heme_surface: i => Number(!mixed || i === 0),
    heme_next_frame: new WebAssembly.Suspending(async () => ticks++ < 120 ? 1/60 : -1),
    heme_present: (index, ptr, len) => {
      const words = new Uint32Array(e.memory.buffer, ptr, len);
      if (mixed && index === 1) {
        assert.equal(len,320*240);
        assert.equal(words[0],words[len-1]);
        assert.notEqual(words[0],0);
        return;
      }
      frames.push([ticks, index, words[0], words[1], words[3]]);
    },
    heme_host_run: () => {} } });
e.__wasm_call_ctors?.();
const state = e.blood_alloc(e.heme_state_size(), e.heme_state_align()) >>> 0;
const handle = BigInt(state);
e.heme_init(handle);
assert.equal(e.heme_window_count(handle), 2);
const capacity = e.heme_draw_capacity();
const ptr = e.blood_alloc(capacity * 4, 16);
for (const stage of [0, 1, 0]) {
  const [width, height, draws] = stage ? [320, 240, 0] : [640, 400, 1];
  assert.equal(e.heme_select_window(handle, stage), 1);
  assert.equal(e.heme_window_width(handle), width);
  assert.equal(e.heme_window_height(handle), height);
  for (let tick = 0; tick < 3; tick++) {
    assert.equal(e.heme_record(handle, 1 / 60, ptr, capacity), 1);
    const words = new Uint32Array(e.memory.buffer, ptr, capacity);
    assert.deepEqual([words[0], words[1], words[3]], [width, height, draws]);
    // One mesh, no synthetic camera record.
    if (draws) assert.equal(words[14], 4);
  }
}
e.blood_free(ptr, capacity * 4);
e.heme_dispose(handle);
assert.equal(allocations.size, 0);
console.log('Isolated stage dimensions and draw lists passed');

e.heme_prepare(handle);
assert.equal(await WebAssembly.promising(e.heme_live)(handle, 0, 0), 1);
assert.equal(frames.length, 240);
for (let i=0; i<120; i++) {
  assert.deepEqual(frames[i*2], [i+1,0,640,400,1]);
  assert.deepEqual(frames[i*2+1], [i+1,1,320,240,0]);
}
e.heme_dispose(handle);
assert.equal(allocations.size, 0);
console.log("120 shared simulation ticks produced 240 independent window outputs");

mixed = true;
ticks = 0;
frames.length = 0;
e.heme_prepare(handle);
assert.equal(await WebAssembly.promising(e.heme_live)(handle,0,0),1);
assert.equal(frames.length,120);
e.heme_dispose(handle);
assert.equal(allocations.size,0);
console.log('A software window and a GPU window shared the same clock.');
