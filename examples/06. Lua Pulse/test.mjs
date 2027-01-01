let remaining = 15;
const colors = [];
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
    heme_control: () => -1, heme_sound: () => {}, heme_surface: () => 1,
    heme_next_frame: () => remaining-- > 0 ? 1/60 : -1,
    heme_present: (index,ptr,len) => {
      assert.equal(index,0);
      colors.push(new Uint32Array(e.memory.buffer,ptr,len)[2]);
    },
    heme_host_run: () => {} } });
e.__wasm_call_ctors?.();
const state = e.blood_alloc(e.heme_state_size(), e.heme_state_align()) >>> 0;
const handle = BigInt(state);
e.heme_init(handle);
const capacity=e.heme_draw_capacity();
const ptr=e.blood_alloc(capacity*4,16);
function draw() {
  assert.equal(e.heme_record(handle, 1 / 60, ptr, capacity), 1);
  return new Uint32Array(e.memory.buffer, ptr, capacity)[2];
}
draw();
const first = draw();
for (let i = 0; i < 12; i++) draw();
const next = draw();
console.log(first.toString(16), next.toString(16));
assert.notEqual(first, next);
e.heme_dispose(handle);
assert.equal(allocations.size, 0);
console.log('Lua Pulse changed the rendered background.');

e.heme_prepare(handle);
assert.equal(e.heme_live(handle,0,0),1);
assert.equal(colors.length,15);
assert.deepEqual([colors[1],colors[14]],[first,next]);
e.heme_dispose(handle);
assert.equal(allocations.size,0);
console.log('Live Lua Pulse matched single-step playback.');
