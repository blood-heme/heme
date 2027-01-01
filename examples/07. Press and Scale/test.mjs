import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const bytes = await readFile(new URL('./build/project.heme/build/web/app.wasm',import.meta.url));
let tick = 0;
const scales = [];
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
  heme_control: (i,field) => {
    if (field === 2) return Number((tick >= 3 && tick < 16) || (tick >= 28 && tick < 42));
    if (field === 3) return tick === 37 ? 114 : tick === 13 ? 65 : -1;
    return field === 4 ? -1 : 100;
  },
  heme_present: (i,ptr,len) => {
    const draw = new Float32Array(e.memory.buffer,ptr,len);
    const [x,y,scale] = draw.slice(4,7);
    assert.ok(Math.abs(x+8*scale-320) < 1 && Math.abs(y+8*scale-200) < 1);
    scales.push(scale);
  }
}});
const e = instance.exports;
e.__wasm_call_ctors?.();
const state = BigInt(e.blood_alloc(e.heme_state_size(),e.heme_state_align()) >>> 0);
e.heme_prepare(state);
assert.equal(e.heme_live(state,0,0),1);
e.heme_dispose(state);
assert.equal(sizes.size,0);
assert.equal(scales.length,48);
assert.equal(scales[0],6);
assert.ok(scales[5] > 6 && scales[5] < 13);
assert.equal(scales[14],13);
assert.ok(scales[19] < 13 && scales[19] > 6);
assert.equal(scales[26],6);
assert.equal(scales[35],13);
assert.equal(scales[39],6);
console.log('Click, hold, reverse, R reset and centered scaling passed.');
