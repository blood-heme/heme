import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

async function load(folder) {
  const root = new URL(`../examples/${folder}/`, import.meta.url);
  const bytes = await readFile(new URL('build/web/demo.wasm', root));
  const png = await readFile(new URL('assets/sprite.png', root));
  const { instance } = await WebAssembly.instantiate(bytes, { env: { heme_host_run: () => {} } });
  const e = instance.exports;
  e.__wasm_call_ctors?.();
  const state = e.blood_alloc(e.heme_state_size(), e.heme_state_align()) >>> 0;
  const pngAddress = e.blood_alloc(png.length, 16) >>> 0;
  new Uint8Array(e.memory.buffer, pngAddress, png.length).set(png);
  const count = Number(e.heme_image_size(pngAddress, png.length));
  const texels = e.blood_alloc(count * 4, 16) >>> 0;
  const pixels = e.blood_alloc(640 * 400 * 4, 16) >>> 0;
  const handle = BigInt(state);
  function reset() {
    e.heme_init(handle);
    assert.equal(e.heme_load_sprite(handle, pngAddress, png.length, texels, count), 1);
  }
  reset();
  return {
    step: delta => e.heme_frame(handle, delta, texels, count, pixels, 640 * 400),
    pixels: () => new Uint32Array(e.memory.buffer, pixels, 640 * 400),
    pause: paused => e.heme_pause(handle, Number(paused)),
    count: () => e.heme_frame_count(handle),
    reset,
  };
}

const object = await load('01. Display Sprite');
const procedural = await load('02. Display Sprite Procedural');
for (const delta of [1 / 120, 1 / 120, ...Array(118).fill(1 / 60), 0.1, 0.003]) {
  assert.equal(procedural.step(delta), object.step(delta));
  assert.equal(procedural.count(), object.count());
  assert.deepEqual(procedural.pixels(), object.pixels());
}
for (const paused of [true, false]) {
  object.pause(paused);
  procedural.pause(paused);
  assert.equal(procedural.step(1 / 60), object.step(1 / 60));
  assert.deepEqual(procedural.pixels(), object.pixels());
}
object.reset();
procedural.reset();
assert.equal(procedural.step(1 / 60), object.step(1 / 60));
assert.deepEqual(procedural.pixels(), object.pixels());
console.log('Object and procedural demos match pixel-for-pixel, including pause and restart.');
