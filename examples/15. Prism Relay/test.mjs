import assert from 'node:assert/strict';
import {playback} from '../shared/playback.mjs';

const {frames} = await playback(import.meta.url, 40, t => ({down:t>=4 && t<20}));
function zoom({words, floats}) {
  assert.equal(words.at(-1), 0x48455254);
  const pass = words.at(-2);
  // The two monitor sprites sample the same atlas offset at different scales.
  assert.equal(words[7], words[pass]);
  assert.equal(words[19], words[pass]);
  assert.deepEqual([floats[6], floats[18]], [3,5]);
  assert.deepEqual([...words.slice(pass+2,pass+4)], [48,48]);
  assert.equal(words[pass+5], 3);
  const source = pass+6;
  assert.equal(words[source+12+10], 2); // Invert
  assert.equal(words[source+24+9], 0xffeaff7d); // Sea glass
  return floats[source+2];
}
assert.deepEqual([frames[0], frames[16], frames[39]].map(zoom), [1,3,1]);
console.log('One animated render texture feeds both monitors through two effects.');
