import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const bytes = await readFile(new URL('./build/project.heme/build/web/app.wasm',import.meta.url));
const {alternate} = JSON.parse(await readFile(new URL('./project.heme',import.meta.url)));
const scene=JSON.parse(await readFile(new URL(`./Scenes/1-${alternate?'b':'a'}.hescene`,import.meta.url)));
const meshID=name=>scene.nodes.find(n=>n.name===name).cell+1;
let tick=0;
const mix=new Float32Array(24000*12);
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
    for(let j=0;j<length && (tick-1)*800+j<mix.length;j++) mix[(tick-1)*800+j]+=pcm[j];
  }, heme_surface: (i,w) => { if (w) open.add(i); else open.delete(i); return 1; },
  heme_next_frame: () => ++tick <= 335 ? 1/30 : -1,
  heme_control: (i,field) => {
    const key=({35:32,177:49})[tick] ?? -1;
    // Emulate the host's last visible pixel. The renderer supplies a signed
    // one-based object cell, never an application action or screen rectangle.
    if (field===0x40000000) return 1;
    if (field>0x40000000) {
      const object=tick<8 ? 0 : tick<35 ? meshID('Spin button') : meshID('Red knob');
      return [0,0,0,object,0.5,0.5,0.5,0.5][field-0x40000001];
    }
    if (field>=5) return Number(field-5===key);
    // Miss the cabinet, then drag starting on Spin. Only the later lever tap
    // at the new viewing angle should consume another pull.
    if (tick < 8) return [40,35,Number(tick===4),key,-1][field];
    if (tick < 35) {
      const t=Math.min(1,(tick-8)/18);
      return [542-180*t,387-38*t,Number(tick<27),key,-1][field];
    }
    return [660,189,Number(tick===190),key,-1][field];
  },
  heme_present: (i,ptr,len) => {
    const words = new Uint32Array(e.memory.buffer,ptr,len);
    const pieces = new Map();
    let sources=0;
    const types=[];
    for(let j=0;j<words[3];j++) {
      const b=4+j*12;
      types.push(words[b+10]);
      if (!(words[b+11]&0x40000000)) continue;
      const table=words[5+12*words[3]+j], base=table+1+3*words[table];
      if (words[base+2+words[base+1]]) sources++;
      const v = new Float32Array(e.memory.buffer,ptr+4*(base+2),words[base+1]);
      pieces.set(v[0],[...v]);
    }
    assert.equal(types[0],10);
    assert.equal(types.filter(type=>type===11).length,4);
    assert.equal(sources,1,'one shared shader source per frame');
    if (process.env.CAPTURE) writeFileSync('build/slot/move-'+tick+'.bin',new Uint8Array(words.buffer,words.byteOffset,words.byteLength));
    const camera = new Float32Array(e.memory.buffer,ptr+4*7,1)[0];
    const r = pieces.get(3), meter=pieces.get(0);
    rows.push([camera,r?.[12],r?.[21],pieces.get(4)?.[21],pieces.get(5)?.[21],meter?.[15],meter?.[17],r?.[18],r?.[19],sources,r?.[22],r?.[23]]);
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

if(process.env.CAPTURE) writeFileSync('build/slot/mix.f32',new Uint8Array(mix.buffer));
assert.equal(rows.length,335);
const [idle,zoom,braking,paid,held,second] = [0,59,99,135,180,200].map(i=>rows[i]);
assert.deepEqual(idle.slice(1,9),[0,0,1,2,0,8,0,0]);
assert.ok(zoom[0]>idle[0]*1.3 && zoom[1]<1);
assert.equal(new Set(zoom.slice(2,5)).size,3);
assert.equal(braking[1],1);
assert.equal(braking[2],paid[2]);
assert.ok(braking[3]>paid[3] && braking[4]>paid[4]);
assert.ok(rows[32][10]<-0.4 && rows[32][11]<0.1);
assert.equal(rows[32][6],8);
assert.equal(held[10],rows[32][10]);
assert.equal(held[11],rows[32][11]);
assert.equal(paid[1],1);
assert.ok(paid.slice(2,5).every(Number.isInteger));
assert.equal(paid[6],7);
assert.equal(paid[8],paid[5]>0 ? (paid[5]>=18 ? 7 : 3) : 2);
assert.equal(held[0],idle[0]);
assert.equal(held[7],1);
assert.equal(second[2],held[2]);
assert.ok(second[3]>held[3] && second[4]>held[4]);
assert.equal(second[6],6);
assert.ok(audioEvents.length>=8);
console.log('Last Fare passed both spins, holds, zoom, payout and sound checks.');
