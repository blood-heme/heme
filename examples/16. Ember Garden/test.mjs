import assert from 'node:assert/strict';
import {playback} from '../shared/playback.mjs';

const {frames} = await playback(import.meta.url, 76, t => ({down:t>=8 && t<18}));
function particles({words}, rgb) {
  let count = 0;
  for (let i=0; i<words[3]; i++) {
    if ((words[4+i*12+9] & 0xffffff) === rgb) count++;
  }
  return count;
}
const sparks = frames.map(f => particles(f, 0x6198ff));
const fireflies = frames.map(f => particles(f, 0xdfff66));
assert.equal(sparks[5], 0);
assert.equal(Math.max(...sparks), 64);
assert.equal(sparks.at(-1), 0);
assert.ok(fireflies[5] > 0 && fireflies.at(-1) > fireflies[5]);
console.log('Continuous particles survive a single 64-spark burst and fade.');
