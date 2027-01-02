import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const bytes = await readFile(new URL('./build/project.heme/build/web/app.wasm',import.meta.url));
const {alternate} = JSON.parse(await readFile(new URL('./project.heme',import.meta.url)));
let tick=0, aim=[600,250], pulseAt=-1;
const rows=[], audioEvents=[], mix=new Float32Array(24000*8);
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
    assert.ok(pcm.some(x=>Math.abs(x)>0.01));
    assert.ok(Math.abs(pcm[0])+Math.abs(pcm[length-1])<0.00001);
    audioEvents.push([tick,length]);
    const start=(tick-1)*800;
    for (let i=0;i<length && start+i<mix.length;i++) mix[start+i]+=pcm[i];
  }, heme_surface: (i,w) => { if (w) open.add(i); else open.delete(i); return 1; },
  heme_next_frame: () => ++tick <= 750 ? 0.033333 : -1,
  heme_control: (i,field) => {
    if (field>=5) {
      const key=String.fromCharCode(field-5);
      return Number((key==='d' && tick>=23 && tick<34) ||
        (key==='w' && tick>=28 && tick<37) ||
        (key==='a' && tick>=77 && tick<94) ||
        (key==='s' && tick>=103 && tick<120));
    }
    return [...aim,Number((tick>=21 && tick<205) || tick===710),tick===pulseAt ? 32 : -1,-1][field];
  },
  heme_present: (i,ptr,len) => {
    const words=new Uint32Array(e.memory.buffer,ptr,len);
    assert.equal(i,0);
    assert.deepEqual([...words.slice(0,2)],[800,500]);
    // Read the first draw's material parameters after the sampler table.
    const table=words[5+12*words[3]];
    const base=table+1+3*words[table];
    assert.equal(words[base+1],119);
    const v=new Float32Array(e.memory.buffer,ptr+4*(base+2),119);
    const live=Array.from({length:12},(_,j)=>13+j*3).filter(j=>v[j+2]===0);
    const distance=j=>Math.hypot(v[j]-v[1],v[j+1]-v[2]);
    const nearest=live.sort((a,b)=>distance(a)-distance(b))[0];
    if (nearest!==undefined) aim=[v[nearest],v[nearest+1]];
    if (v[9]===1 && pulseAt<0 && v[12]===1) pulseAt=tick+9;
    const debris=[];
    for (let draw=4;draw<4+12*words[3];draw+=12) {
      if (words[draw+3]===40 && words[draw+4]===32) debris.push(words[draw+9]&0xffffff);
    }
    rows.push({debris,x:v[1],y:v[2],age:v[7],charge:v[9],hull:v[10],mode:v[12],live:live.length,
      wake:v[90],bolt:Array.from({length:10},(_,j)=>v[91+j*3]).some(x=>x>0)});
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
assert.equal(rows.length,750);
assert.ok(audioEvents.length>20 && audioEvents.every(([time])=>time>20));
assert.ok(audioEvents.some(([time,n])=>time>=pulseAt && time<=pulseAt+4 && n>24000));
assert.ok(mix.every(x=>Math.abs(x)<1));
assert.equal(rows[15].mode,0);
assert.equal(rows[15].debris.length,0);
assert.ok(rows.slice(22,pulseAt).some(r=>r.debris.length>0));
assert.ok(rows.slice(pulseAt,pulseAt+10).some(r=>r.debris.length>140 && new Set(r.debris).size===3));
assert.equal(rows[pulseAt+28].debris.length,0);
assert.equal(rows[31].mode,1);
assert.ok(rows[31].x>450 && rows[31].y<250);
assert.equal(rows[45].x,rows[65].x);
assert.ok(rows.some(r=>r.bolt));
assert.ok(rows.slice(21,38).some(r=>r.wake>0 && r.wake<0.34));
assert.ok(pulseAt>0);
assert.ok(rows.slice(23,pulseAt).some(r=>r.charge>0 && r.charge<1));
assert.ok(rows.slice(pulseAt-1,pulseAt+4).some(r=>r.age<0.1 && !r.live && !r.charge));
assert.ok(rows.slice(pulseAt+60,205).some(r=>r.live));
assert.equal(rows[700].hull,0);
assert.equal(rows[700].mode,2);
assert.equal(rows[720].hull,3);
assert.equal(rows[720].mode,1);
console.log("Ion Wake passed launch, steering, pulse, textured debris, audio, hull loss and restart.");
