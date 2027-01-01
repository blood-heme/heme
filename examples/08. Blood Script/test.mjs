import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const bytes = await readFile(new URL('./build/project.heme/build/web/app.wasm',import.meta.url));
let tick = 0;
const colors = [];
const sizes = new Map();
const {instance} = await WebAssembly.instantiate(bytes, {env: {
  heme_host_alloc: size => {
    const ptr = BigInt(e.blood_alloc(Number(size),16) >>> 0);
    sizes.set(ptr,Number(size));
    return ptr;
  },
  heme_host_free: ptr => { e.blood_free(Number(ptr),sizes.get(ptr)); sizes.delete(ptr); },
  heme_host_run() {}, heme_sound() {}, heme_surface: () => 1,
  heme_next_frame: () => ++tick <= 48 ? 0.05 : -1,
  heme_control: () => -1,
  heme_present: (i,ptr,len) => {
    const draw = new Uint32Array(e.memory.buffer,ptr,len);
    colors.push(draw[2]);
  }
}});
const e = instance.exports;
e.__wasm_call_ctors?.();
const state = BigInt(e.blood_alloc(e.heme_state_size(),e.heme_state_align()) >>> 0);
e.heme_prepare(state);
assert.equal(e.heme_live(state,0,0),1);
e.heme_dispose(state);
assert.equal(sizes.size,0);
assert.equal(colors.length,48);
for (let i=1; i<colors.length; i++) {
  const wave = speed => 127.5 + 127.5 * Math.sin(i * 0.05 * speed);
  assert.ok(Math.abs((colors[i] & 255) - wave(2)) <= 1);
  assert.ok(Math.abs(((colors[i] >>> 16) & 255) - wave(3)) <= 1);
}
console.log('Shared Blood asset, independent red and blue phases passed.');
