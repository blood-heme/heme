import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {playback} from '../shared/playback.mjs';

const font = await readFile(new URL('./HemeRelay.ttf', import.meta.url));
const shaped = new Set();

// A deterministic stand-in for the browser's two-step measure/rasterize API.
// Each run's height identifies the pixel size in the resulting draw commands.
function shape(memory, ptr, words, text, length, px, output, count) {
  const source = Buffer.from(memory, ptr, words * 4);
  assert.equal(source.readUInt32LE(), 0x48454632);
  assert.equal(source.readUInt32LE(4), font.length);
  assert.ok(source.subarray(8, 8 + font.length).equals(font));
  const line = new TextDecoder('utf-8', {fatal:true}).decode(new Uint8Array(memory, text, length));
  const width = Math.ceil([...line].length * px * 0.62);
  if (count) {
    const key = px + '/' + line;
    assert.ok(!shaped.has(key), 'Repeated shaping of ' + key);
    shaped.add(key);
    assert.equal(count, Math.ceil(width * px / 4));
    new Uint8Array(memory, output, width * px).fill(255);
  }
  return BigInt(px) << 32n | BigInt(width);
}

const {frames} = await playback(import.meta.url, 40, t => ({down:t>=4 && t<19}), shape);
function heights({words}) {
  const result = [];
  for (let i=4; i<4+12*words[3]; i+=12) {
    if (words[i+4] === 0xfffffffe) result.push(words[i+8]);
  }
  return result;
}
assert.deepEqual(heights(frames[0]), [104,40,32,32]);
assert.deepEqual(heights(frames[16]), [56,40,32,32]);
assert.deepEqual(heights(frames.at(-1)), heights(frames[0]));
assert.ok(shaped.has('40/CAFÉ   Ü   Ñ   →   ΔΩΣ'));
assert.ok(shaped.has('32/0123456789   + - / .   ★'));
console.log('Embedded TrueType, UTF-8, multiline layout and cached resize passed.');
