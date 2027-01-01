import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const bytes = await readFile(new URL('./build/project.heme/build/web/app.wasm',import.meta.url));
const {alternate} = JSON.parse(await readFile(new URL('./project.heme',import.meta.url)));
let tick=0;
const rows=[],audioEvents=[];
const open = new Set();
const sizes = new Map();
const {instance} = await WebAssembly.instantiate(bytes, {env: {
  heme_host_alloc: size => {
    const ptr = BigInt(e.blood_alloc(Number(size),16) >>> 0);
    sizes.set(ptr,Number(size));
    return ptr;
  },
  heme_host_free: ptr => { e.blood_free(Number(ptr),sizes.get(ptr)); sizes.delete(ptr); },
  heme_host_run() {}, heme_sound(index,hz,gain,ptr,length) {
    if (!length) return;
    const pcm=new Float32Array(e.memory.buffer,ptr,length);
    assert.ok(pcm.every(Number.isFinite));
    audioEvents.push(length);
  }, heme_surface: (i,w) => { if (w) open.add(i); else open.delete(i); return 1; },
  heme_next_frame: () => ++tick <= 155 ? 1/30 : -1,
  heme_control: (i,field) => {
    const key=({5:32,55:49,105:32})[tick] ?? -1;
    if (field>=5) return Number(field-5===key);
    return [548,408,Number(tick===60),key,-1][field];
  },
  heme_present: (i,ptr,len) => {
    const words = new Uint32Array(e.memory.buffer,ptr,len);
    const table=words[5+12*words[3]], base=table+1+3*words[table];
    assert.equal(words[3],9);
    assert.equal(words[base+1],11);
    const v = new Float32Array(e.memory.buffer,ptr+4*(base+2),11);
    if (process.env.CAPTURE && [3,15,52,62,101].includes(tick)) writeFileSync('build/slot/'+tick+'.bin',new Uint8Array(words.buffer,words.byteOffset,words.byteLength));
    rows.push([...v]);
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
if (process.env.CAPTURE) writeFileSync('build/slot/atlas.bin',new Uint8Array(new Uint32Array(texels).buffer));
// clock, three barrel positions, bank, goal, pulls, locks, status, award, spin time
assert.equal(rows.length,155);
assert.deepEqual(rows[0].slice(4,9),[0,22,8,0,0]);
assert.ok(rows[7][10]>0 && rows[7][8]===1);
assert.equal(rows[50][6],7);
assert.equal(rows[55][7],1);
assert.equal(rows[65][6],6);
assert.equal(rows[65][1],rows[50][1]);
assert.equal(rows[100][1],rows[50][1]);
assert.equal(rows[150][6],5);
assert.equal(rows[150][4],rows[50][9]+rows[100][9]+rows[150][9]);
assert.ok(audioEvents.length>=10);
console.log('Last Fare passed keyboard, lever click, hold, scoring, material uniforms and audio.');
