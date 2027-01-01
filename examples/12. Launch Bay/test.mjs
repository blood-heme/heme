import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const bytes = await readFile(new URL('./build/project.heme/build/web/app.wasm',import.meta.url));
const {library, alternate} = JSON.parse(await readFile(new URL('./project.heme',import.meta.url)));
const root = library.entries.find(scene => scene.id === library.startup);
const saved = JSON.parse(await readFile(new URL(`./Scenes/${root.id}-${root.alternate ? 'b' : 'a'}.hescene`,import.meta.url)));
// A Game-first save must support returning to Menu before the regular demo loop.
const menu = saved.nodes.find(node => node.kind === 'heme.scene.instance' && saved.cells[node.cell].integers[0] === 2);
let tick = saved.cells[menu.cell].integers[1] ? -10 : 0;
const rows = [];
const open = new Set();
const sizes = new Map();
const {instance} = await WebAssembly.instantiate(bytes, {env: {
  heme_host_alloc: size => {
    const ptr = BigInt(e.blood_alloc(Number(size),16) >>> 0);
    sizes.set(ptr,Number(size));
    return ptr;
  },
  heme_host_free: ptr => { e.blood_free(Number(ptr),sizes.get(ptr)); sizes.delete(ptr); },
  heme_host_run() {}, heme_sound() {}, heme_surface: (i,w) => { if (w) open.add(i); else open.delete(i); return 1; },
  heme_next_frame: () => ++tick <= 48 ? 0.05 : -1,
  heme_control: (i,field) => {
    const [x,y] = tick <= 0 ? [550,38] : tick < 10 || tick >= 30 ? [320,270] : tick < 20 ? [320,224] : [550,38];
    return [x,y,Number([-6,4,14,24,34].includes(tick)),-1,-1][field];
  },
  heme_present: (i,ptr,len) => {
    if (tick <= 0) {
      assert.equal(i,tick <= -5 ? 1 : 0);
      return;
    }
    const words = new Uint32Array(e.memory.buffer,ptr,len);
    const draw = new Float32Array(e.memory.buffer,ptr,len);
    const items = [];
    let digit;
    for (let j=4; j<4+12*words[3]; j+=12) {
      if (words[j+4] !== 0xffffffff) items.push([draw[j],draw[j+1]]);
      else if (draw[j+1] === 30) digit = words[j+5];
    }
    // The beacon is the last nine-sliced rectangle in the game.
    rows.push({tick,stage:i,beacon:items.at(-9),digit});
  }
}});
const e = instance.exports;
e.__wasm_call_ctors?.();
const state = BigInt(e.blood_alloc(e.heme_state_size(),e.heme_state_align()) >>> 0);
e.heme_prepare(state);
const {texels} = JSON.parse(await readFile(new URL(`./Resources/library-${alternate ? 'b' : 'a'}.json`,import.meta.url)));
const atlas = e.blood_alloc(texels.length*4,16) >>> 0;
new Uint32Array(e.memory.buffer,atlas,texels.length).set(texels);
assert.equal(e.heme_live(state,atlas,texels.length),1);
e.blood_free(atlas,texels.length*4);
e.heme_dispose(state);
assert.equal(sizes.size,0);
assert.equal(rows.length,48);
for (const [index,row] of rows.entries()) {
  assert.equal(row.tick,index+1);
  assert.equal(row.stage, row.tick <= 5 || (row.tick > 25 && row.tick <= 35) ? 0 : 1);
}
assert.deepEqual([...open],[1]);
assert.deepEqual(rows[7].beacon,[288,192]);
assert.deepEqual(rows[15].beacon,[221,195]);
assert.ok(rows[7].digit !== undefined);
assert.notEqual(rows[15].digit,rows[7].digit);
assert.deepEqual(rows[35].beacon,rows[7].beacon);
assert.equal(rows[35].digit,rows[7].digit);
console.log("Start, score, return to menu and clean restart passed.");
