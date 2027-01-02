import assert from 'node:assert/strict';
import {playback} from '../shared/playback.mjs';

const {sounds} = await playback(import.meta.url, 60, t => ({
  key: ({3:97, 21:115, 39:100})[t]
}));
assert.equal(sounds.length, 3);
for (const pcm of sounds) {
  assert.ok(pcm.every(Number.isFinite));
  assert.ok(pcm.some(v => Math.abs(v) > .01));
  assert.equal(pcm.length, sounds[0].length);
  assert.ok(Math.abs(pcm.at(-1)) < .005);
}
for (let i=0; i<3; i++) assert.notDeepEqual(sounds[i], sounds[(i+1)%3]);
console.log('A, S and D generated three distinct synthesized voices.');
