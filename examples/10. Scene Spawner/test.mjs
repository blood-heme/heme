import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const bytes = await readFile(new URL('./build/project.heme/build/web/app.wasm',import.meta.url));
let tick = 0;
const positions = [];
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
    if (field === 2) return Number(tick === 3 || tick === 8 || tick === 13 || tick === 23);
    if (field === 3) return tick === 18 || tick === 28 ? 114 : -1;
    return field === 4 ? -1 : field === 0 ? tick*10 : 100;
  },
  heme_present: (i,ptr,len) => {
    const words = new Uint32Array(e.memory.buffer,ptr,len);
    const draw = new Float32Array(e.memory.buffer,ptr,len);
    const xs = Array.from({length:words[3]},(_,i)=>draw[4+i*12]+24).sort((a,b)=>a-b);
    positions.push(xs);
  }
}});
const e = instance.exports;
e.__wasm_call_ctors?.();
const state = BigInt(e.blood_alloc(e.heme_state_size(),e.heme_state_align()) >>> 0);
e.heme_prepare(state);
assert.equal(e.heme_live(state,0,0),1);
e.heme_dispose(state);
assert.equal(sizes.size,0);
assert.equal(positions.length,48);
assert.deepEqual(positions[0],[320]);
assert.deepEqual(positions[4],[30,320]);
assert.deepEqual(positions[9],[30,80,320]);
assert.deepEqual(positions[14],[30,80,130,320]);
assert.deepEqual(positions[19],[30,80,320]);
assert.deepEqual(positions[24],[30,80,230,320]);
assert.deepEqual(positions[29],[30,80,320]);
console.log('Spawn, independent positions, shared renderer, destruction and reuse passed.');
