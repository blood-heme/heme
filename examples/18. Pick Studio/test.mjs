import assert from 'node:assert/strict';
import {playback} from '../shared/playback.mjs';

// Feed back the IDs encoded by the renderer, as the GPU pick buffer would.
const {frames:[first]} = await playback(import.meta.url, 1, () => ({hit:0}));
const objects = new Map();
for (let i=4; i<4+12*first.words[3]; i+=12) {
  objects.set(first.words[i+10], first.words[i+8] >>> 8);
}
const sphere = objects.get(4), cube = objects.get(5);
assert.ok(sphere && cube && sphere !== cube);
const {frames} = await playback(import.meta.url, 44, t => ({
  x:t<24 ? 203 : 437, y:201, hit:t<5 ? 0 : t<24 ? sphere : cube,
  down:t>=10 && t<22
}));
assert.deepEqual([0,7,31].map(i => frames[i].floats[43]), [0,1,3]);
assert.ok(frames[18].floats[7] > frames[0].floats[7]);
assert.equal(frames[43].floats[7], frames[0].floats[7]);
console.log('Hover selects the rim intensity, press and release animate the lens.');
