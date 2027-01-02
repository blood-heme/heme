import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

// Drive a built player's real simulation with a deterministic 30 Hz host.
export async function playback(url, count, input, shape, {maxWords} = {}) {
  const bytes = await readFile(new URL('./build/project.heme/build/web/app.wasm', url));
  const windows = new Map();
  const frames = [], sounds = [], sizes = new Map();
  let tick = 0;
  const {instance} = await WebAssembly.instantiate(bytes, {env: {
    heme_metal_shape: (...args) => shape(e.memory.buffer, ...args),
    heme_host_alloc(size) {
      const ptr = BigInt(e.blood_alloc(Number(size), 16) >>> 0);
      sizes.set(ptr, Number(size));
      return ptr;
    },
    heme_host_free(ptr) {
      e.blood_free(Number(ptr), sizes.get(ptr));
      sizes.delete(ptr);
    },
    heme_host_run() {},
    heme_surface(i,w,h,full,scale,tracking) {
      windows.set(i,{w,h,full,scale,tracking});
      return 1;
    },
    heme_next_frame: () => ++tick <= count ? 1/30 : -1,
    heme_control(i, field) {
      if (field>=0x50000000 && field<0x50000005)
        return input(tick).metrics?.[field-0x50000000] ?? 0;
      const {x=320, y=200, down=false, key=-1, hit} = input(tick);
      if (field === 0x40000000) return Number(hit !== undefined);
      if (field > 0x40000000) return [0,0,0,hit,.5,.5,.5,.5][field-0x40000001] ?? 0;
      if (field >= 5) return Number(field-5 === key);
      return [x,y,Number(down),key,-1][field];
    },
    heme_sound(i, hz, gain, ptr, length) {
      if (length) sounds.push(new Float32Array(e.memory.buffer, ptr, length).slice());
    },
    heme_present(i, ptr, length) {
      const words = new Uint32Array(e.memory.buffer, ptr, length).slice(0, maxWords);
      frames.push({words, floats: new Float32Array(words.buffer)});
    }
  }});
  const e = instance.exports;
  e.__wasm_call_ctors?.();
  const state = BigInt(e.blood_alloc(e.heme_state_size(),e.heme_state_align()) >>> 0);
  e.heme_prepare(state);
  const pixels = JSON.parse(await readFile(new URL('./build/project.heme/assets/scene.json', url)));
  const atlas = pixels.length ? e.blood_alloc(pixels.length*4, 16) >>> 0 : 0;
  if (atlas) new Uint32Array(e.memory.buffer, atlas, pixels.length).set(pixels);
  assert.equal(e.heme_live(state,atlas,pixels.length),1);
  if (atlas) e.blood_free(atlas, pixels.length*4);
  e.heme_dispose(state);
  assert.equal(sizes.size,0);
  assert.equal(frames.length,count);
  return {windows,frames,sounds};
}
