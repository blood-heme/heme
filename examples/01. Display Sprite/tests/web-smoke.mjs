const allocations = new Map();
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const bytes = await readFile(new URL('../build/web/app.wasm', import.meta.url));
const html = await readFile(new URL('../build/web/index.html', import.meta.url), 'utf8');
const source = await readFile(new URL('../build/web/game.js', import.meta.url), 'utf8');
const player = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
assert.equal(typeof player.mount, 'function');
assert.equal(player.default, player.mount);
assert.ok(source.includes(bytes.toString('base64')));
const embedded = html.match(/<script id="heme-wasm" type="application\/wasm">([A-Za-z0-9+/=]+)<\/script>/);
assert.doesNotMatch(html, /<(?:button|header|footer|h1)\b|id="status"|ticks ·|<script[^>]+src=/);
assert.ok(embedded, 'standalone HTML embeds the compiled Blood module');
assert.deepEqual(Buffer.from(embedded[1], 'base64'), bytes);
const module = await WebAssembly.compile(bytes);
assert.deepEqual(WebAssembly.Module.imports(module).map(i => i.name).sort(), ["heme_control", "heme_host_alloc", "heme_host_free", "heme_host_run", "heme_next_frame", "heme_present", "heme_sound", "heme_surface"]);
const { exports: e } = await WebAssembly.instantiate(module, { env: {
    heme_host_alloc: size => {
      const ptr = BigInt(e.blood_alloc(Number(size), 16) >>> 0);
      allocations.set(ptr, Number(size));
      return ptr;
    },
    heme_host_free: ptr => { e.blood_free(Number(ptr), allocations.get(ptr)); allocations.delete(ptr); },
    heme_control: () => -1, heme_sound: () => {}, heme_surface: () => 1,
    heme_next_frame: () => -1, heme_present: () => {},
    heme_host_run: () => {} } });
e.__wasm_call_ctors?.();
const size = e.heme_state_size();
const state = e.blood_alloc(size, e.heme_state_align()) >>> 0;
const png = await readFile(new URL('../assets/sprite.png', import.meta.url));
const embeddedAssets = html.match(/<script id="heme-assets" type="application\/json">([\s\S]*?)<\/script>/);
assert.ok(embeddedAssets);
const assets = JSON.parse(embeddedAssets[1]);
assert.deepEqual(Buffer.from(assets['assets/sprite.png'], 'base64'), png);
const pngAddress = e.blood_alloc(png.length, 16) >>> 0;
new Uint8Array(e.memory.buffer, pngAddress, png.length).set(png);
const count = Number(e.heme_image_size(pngAddress, png.length));
assert.equal(count, 256);
const texels = e.blood_alloc(count * 4, 16) >>> 0;
const pixels = e.blood_alloc(640 * 400 * 4, 16) >>> 0;
assert.ok(state && texels && pixels);
const handle = BigInt(state);
e.heme_init(handle);
assert.equal(e.heme_load_sprite(handle, pngAddress, png.length, texels, count), 1);
assert.equal(e.heme_load_sprite(handle, pngAddress, 8, texels, count), 0);
for (let i = 0; i < 120; i++) {
  assert.equal(e.heme_frame(handle, 1 / 60, texels, count, pixels, 640 * 400), 1);
}
assert.equal(e.heme_frame_count(handle), 120n);
const image = () => new Uint32Array(e.memory.buffer, pixels, 640 * 400);
const colored = image().filter(pixel => pixel !== 0xff1e1412).length;
assert.ok(colored > 1000);
let hash = 2166136261;
for (const pixel of image()) hash = Math.imul(hash ^ pixel, 16777619) >>> 0;
const beforePause = image().slice();
e.heme_pause(handle, 1);
assert.equal(e.heme_frame(handle, 1, texels, count, pixels, 640 * 400), 0);
assert.deepEqual(image(), beforePause);
e.heme_dispose(handle);
assert.equal(allocations.size, 0);
e.heme_init(handle);
assert.equal(e.heme_frame_count(handle), 0n);
assert.equal(e.heme_frame(handle, 1 / 60, texels, count, pixels, 640 * 400), 1);
const capacity = e.heme_draw_capacity();
const commands = e.blood_alloc(capacity * 4, 16) >>> 0;
e.heme_dispose(handle);
assert.equal(allocations.size, 0);
e.heme_init(handle);
assert.equal(e.heme_load_sprite(handle, pngAddress, png.length, texels, count), 1);
assert.equal(e.heme_record(handle, 1/60, commands, capacity - 1), 0);
assert.equal(e.heme_frame_count(handle), 0n);
assert.equal(e.heme_record(handle, 1/60, commands, capacity), 1);
const draw = new Uint32Array(e.memory.buffer, commands, capacity);
assert.deepEqual([...draw.slice(0, 4)], [640, 400, 0xff1e1412, 1]);
assert.deepEqual([...draw.slice(7, 15)], [0, 16, 0, 0, 16, 16, 0xffffffff, 0]);
e.heme_pause(handle, 1);
assert.equal(e.heme_record(handle, 1, commands, capacity), 0);
e.blood_free(commands, capacity * 4);
console.log('WASM GPU draw commands passed');
e.heme_dispose(handle);
assert.equal(allocations.size, 0);
e.blood_free(state, size);
e.blood_free(texels, count * 4);
e.blood_free(pngAddress, png.length);
e.blood_free(pixels, 640 * 400 * 4);
console.log(`WebAssembly PNG smoke passed: 120 frames, ${colored} sprite pixels, hash ${hash.toString(16)}`);
