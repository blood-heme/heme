import assert from 'node:assert/strict';
import {playback} from '../shared/playback.mjs';

const {frames} = await playback(import.meta.url, 24, t => ({
  x:t<4 ? 5 : 130, y:160, down:t>=10 && t<18
}));
function patches({words,floats}, x, y) {
  const result = [];
  for (let i=4; i<4+12*words[3]; i+=12) {
    if (floats[i] === x && floats[i+1] === y) result.push(words[i+3]);
  }
  return result;
}
assert.deepEqual([0,7,12,22].map(i => patches(frames[i],84,132)[0]), [400,800,1200,800]);
for (const frame of frames) {
  // Both widths keep a 16-pixel right border. Only the small button reacts.
  assert.deepEqual(patches(frame,224+332-16,132), [400]);
  assert.deepEqual(patches(frame,84+116-16,132), patches(frame,84,132));
  assert.deepEqual(patches(frame,224,227), [1600]);
}
console.log('Both skins retain fixed corners across widths and pointer states.');
