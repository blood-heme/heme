const allocations = new Map();
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const bytes = await readFile(new URL('../build/Animated Sprite Opal.heme/build/web/app.wasm', import.meta.url));
const html = await readFile(new URL('../build/Animated Sprite Opal.heme/build/web/index.html', import.meta.url), 'utf8');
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
    heme_next_frame: () => -1, heme_present: () => {},
    heme_host_run: () => {} } });
e.__wasm_call_ctors?.();
const state = e.blood_alloc(e.heme_state_size(), e.heme_state_align()) >>> 0;
const handle = BigInt(state);
e.heme_init(handle);
const width = e.heme_window_width(handle), height = e.heme_window_height(handle);
assert.ok(width && height);
let capacity = e.heme_draw_capacity();
let ptr = e.blood_alloc(capacity*4,16);
function draw() {
  let result = e.heme_record(handle,1/60,ptr,capacity);
  if (result > capacity) {
    e.blood_free(ptr,capacity*4);
    capacity = result;
    ptr = e.blood_alloc(capacity*4,16);
    result = e.heme_record(handle,1/60,ptr,capacity);
  }
  assert.equal(result,1);
  const words = new Uint32Array(e.memory.buffer,ptr,capacity).slice();
  assert.deepEqual([...words.slice(0,2)],[width,height]);
  assert.equal(words[3],1);
  return words;
}
const first = draw();
const next = draw();
assert.notDeepEqual(first,next);
e.heme_dispose(handle);
assert.equal(allocations.size,0);
console.log('Animated scene changed GPU commands across two frames',width,height,capacity);
