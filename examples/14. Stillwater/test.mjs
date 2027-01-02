import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {playback} from '../shared/playback.mjs';

const load = path => readFile(new URL(path, import.meta.url), 'utf8');
const project = JSON.parse(await load('./project.heme'));
const assets = JSON.parse(await load('./Resources/library-' + (project.alternate ? 'b' : 'a') + '.json'));
const shaders = JSON.parse(assets.resources.find(r => r.kind === 'heme.shader').data.data);
assert.equal(shaders.assets[0].code.source, await load('./Lake.wgsl'));

const preset = await load('../../src/runtime/fxaa.blood');
assert.equal(shaders.assets[1].code.source, preset.split('"""')[1].trim());

const scripts = JSON.parse(assets.resources.find(r => r.kind === 'heme.scripts').data.data);
assert.equal(scripts[0].source, await load('./Daylight.lua'));

// Keep the draw header and uniforms only. Avoid copying 18,000 shader sources.
const {frames} = await playback(import.meta.url, 18001, () => ({}), undefined, {maxWords:72});
const values = ({words, floats}) => {
  const table = words[5+12*words[3]];
  const params = table+1+3*words[table];
  assert.equal(words[params+1],13);
  const [seconds,breeze,swell,day,yaw,pitch,opacity,paused,aa] = floats.slice(params+2,params+11);
  const stats = floats.subarray(params+11,params+15);
  return {seconds,breeze,swell,day,yaw,pitch,opacity,paused,aa,stats};
};

// Window metrics arrive in host order. The material binds four of them to stats.
const measured = await playback(import.meta.url, 8, () => ({metrics:[57.35,17.4,3.1,2032,1143]}));
assert.equal(measured.windows.get(0).scale,1);
assert.equal(measured.windows.get(0).tracking,1);
assert.deepEqual(values(measured.frames[6]).stats,new Float32Array([57.35,2032,1143,3.1]));

// A pointer addresses packed groups of four voxels in its own texture.
// Reject damaged resources before testing the runtime controls.
function checkBricks(slot, first, count, dataStart, wordsPerBrick) {
  const {words} = frames[0];
  const table = words[5+12*words[3]];
  const index = table+1+3*slot;
  const [w,h,offset] = words.slice(index,index+3);
  const blocks = new Set();
  for (let i=first;i<first+count;i++) {
    const address = assets.texels[offset+i];
    if (!address) continue;
    assert.ok(address>=dataStart && address+wordsPerBrick<=w*h);
    assert.equal((address-dataStart)%wordsPerBrick,0);
    blocks.add(address);
  }
  assert.ok(blocks.size>0);
}
checkBricks(1,192*2048,64*4096,448*2048,64);
checkBricks(2,0,44*9*36,32*1024,128);
// Every nonempty column must fit under the skip bounds, including the
// outermost columns of each radius. A low bound would erase reflections.
const table = frames[0].words[5+12*frames[0].words[3]];
const basin = assets.texels.slice(frames[0].words[table+6]);
for (let group=0;group<19;group++) {
  const tops = new Uint16Array(2048);
  for (let z=group*8;z<Math.min(148,group*8+8);z++) {
    for (let x=0;x<2048;x++) {
      const ground = basin[z*2048+x] & 65535;
      tops[x] = Math.max(tops[x],Math.ceil(ground*1024/65535));
    }
    if (z>=64) continue;
    for (let brick=0;brick<4096;brick++) {
      const start = basin[192*2048+4096*z+brick];
      if (!start) continue;
      for (let i=0;i<256;i++) {
        if ((basin[start+(i>>2)] >>> (8*(i%4))) & 255) {
          const x = brick%128*16+i%16;
          tops[x] = Math.max(tops[x],(brick>>7)*16+(i>>4)+1);
        }
      }
    }
  }
  for (let x=0;x<2048;x++) {
    const word = basin[(172+group)*2048+x];
    for (const [channel,radius] of [4,16,64,256].entries()) {
      const bound = (word >>> (channel*8)) & 255;
      if (bound===255) continue;
      for (let j=Math.max(0,x-radius);j<=Math.min(2047,x+radius);j++)
        if (tops[j]>2*bound) assert.fail(`Unsafe bound at group ${group}, column ${x}`);
    }
  }
}
let previous = -1;
for (const {words, floats} of frames.slice(0,90)) {
  assert.deepEqual([...words.slice(0,2)], [1280,720]);
  const table = words[5+12*words[3]];
  assert.equal(words[table], 4);
  const image = slot => words.slice(table+1+3*slot, table+4+3*slot);
  for (const [slot, dimensions] of [[0,[640,360]], [1,[2048,1024]], [2,[1024,512]], [3,[256,256]]]) {
    const [w,h,offset] = image(slot);
    assert.deepEqual([w,h],dimensions);
    assert.ok(offset+w*h <= assets.texels.length);
  }
  const {seconds,breeze,swell} = values({words,floats});
  assert.ok(seconds > previous);
  assert.deepEqual([breeze,swell],[1,1]);
  previous = seconds;
}
for (const step of [0,1,2,3,4]) {
  const expected = (7/24+step/4)%1;
  assert.ok(Math.abs(values(frames[4500*step]).day-expected)<0.00001);
}
assert.equal(values(frames[0]).opacity,1);
assert.ok(values(frames[96]).opacity > 0 && values(frames[96]).opacity < 1);
assert.equal(values(frames[110]).opacity,0);

const session = await playback(import.meta.url, 175, tick => {
  if (tick<112) return {};
  if (tick<119) return {x:350,y:660,down:tick<116};
  if (tick<123) return {x:720,y:660,down:true};
  if (tick<128) return {x:830,y:660,down:true};
  if (tick<131) return {x:830,y:660};
  if (tick<137) return {x:200,y:340,down:true};
  if (tick<145) return {x:700,y:660,down:true};
  if (tick<150) return {x:700,y:660};
  return {x:350,y:660,down:tick<154};
});
const at = tick => values(session.frames[tick-1]);
assert.equal(at(115).opacity,1);
assert.equal(at(115).paused,1);
assert.equal(at(115).day,at(118).day);
assert.equal(at(121).day,0.5);
assert.equal(at(126).day,0.75);
assert.deepEqual([at(126).yaw,at(126).pitch],[0,0]);
assert.ok(Math.abs(at(149).yaw-12)<1e-5 && Math.abs(at(149).pitch-5)<1e-5);
assert.equal(at(149).day,0.75);
assert.ok(at(149).seconds>at(126).seconds);
assert.equal(at(155).paused,0);
assert.ok(at(175).day>0.75);
console.log('Stillwater passed the 600-second cycle, scrubbing, pause, bounded orbit and fade checks.');

// The picker and post effect are driven by the same Lua output.
const picks = await playback(import.meta.url, 24, tick => {
  if (tick<4) return {};
  const option = Math.min(3,Math.floor((tick-4)/5));
  return {x:53+71*option,y:660,down:(tick-4)%5<3};
});
for (const [index,expected] of [[2,2],[6,0],[11,1],[16,2],[21,3]]) {
  const frame = picks.frames[index];
  const {words, floats} = frame;
  assert.equal(words[3],2);
  assert.equal(words[20],0); // fullscreen pass
  const table = words[6+12*words[3]];
  const params = table+1+3*words[table];
  assert.equal(words[params],5);
  assert.equal(floats[params+2],expected);
  assert.equal(values(frame).aa,expected);
  assert.equal(values(frame).yaw,0);
}
console.log('FXAA picker controls the fullscreen material at all four settings.');
