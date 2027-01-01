import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const bytes = await readFile(new URL('./build/project.heme/build/web/app.wasm',import.meta.url));
let tick = 0;
const rows = [];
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
    const digits = [105,171,237].map(y => {
      const matches = [];
      for(let j=4;j<words.length;j+=12) {
        assert.equal(words[j+4],0xffffffff);
        if (draw[j+1]===y) matches.push(words[j+5]);
      }
      assert.ok(matches.length);
      return matches.at(-1);
    });
    rows.push(digits);
  }
}});
const e = instance.exports;
e.__wasm_call_ctors?.();
const state = BigInt(e.blood_alloc(e.heme_state_size(),e.heme_state_align()) >>> 0);
e.heme_prepare(state);
assert.equal(e.heme_live(state,0,0),1);
e.heme_dispose(state);
assert.equal(sizes.size,0);
assert.equal(rows.length,48);
const [zero] = rows[0];
const [three, live, saved] = rows[15];
assert.notEqual(three,zero);
assert.equal(live,three);
assert.equal(saved,zero);
assert.deepEqual(rows[20],[three,three,three]);
const four = rows[25][0];
assert.notEqual(three,four);
assert.deepEqual(rows[25],[four,four,three]);
assert.deepEqual(rows[30],[four,four,four]);
console.log('Two independent wires and bitmap text passed over 48 frames.');
