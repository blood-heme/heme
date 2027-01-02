// Browser and Node host for a module bundle's portable WebAssembly interface.
export const ENGINE_VERSION = '0.1.0';
export async function loadModule(manifest, loadBytes) {
  if (manifest.version !== 2) throw new Error('Expected HEME archive format 2. Rebuild the .hemod.');
  const release = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-([\w-]+(?:\.[\w-]+)*))?(?:\+[\w-]+(?:\.[\w-]+)*)?$/;
  for (const version of [manifest.module_version, manifest.engine_version]) {
    const match = typeof version === 'string' && release.exec(version);
    if (!match || version.includes('_') || match[1]?.split('.').some(id => /^0\d+$/.test(id))) {
      throw new Error('Invalid HEME module or engine version');
    }
  }
  if (!manifest.id?.trim() || !Array.isArray(manifest.targets)) throw new Error('Invalid HEME manifest');
  // The host engine release is stable, so equal-core prereleases qualify.
  const host = ENGINE_VERSION.split('.').map(BigInt);
  const required = manifest.engine_version.split(/[-+]/, 1)[0].split('.').map(BigInt);
  for (let i = 0; i < host.length; i++) {
    if (required[i] > host[i]) throw new Error('Requires HEME engine ' + manifest.engine_version);
    if (required[i] < host[i]) break;
  }
  const targets = manifest.targets.filter(target => target.name === 'wasm32');
  if (targets.length > 1) throw new Error('Duplicate WebAssembly target');
  const [target] = targets;
  if (!target) throw new Error('This module has no WebAssembly target');
  if (target.api !== 1) throw new Error('Unsupported WebAssembly module API. Expected 1.');
  const { instance } = await WebAssembly.instantiate(await loadBytes(target.file), {});
  const e = instance.exports;
  e.__wasm_call_ctors?.();
  return {
    manifest,
    call(request) {
      const input = new TextEncoder().encode(JSON.stringify({ api: 1, ...request }));
      const address = e.blood_alloc(input.length, 16) >>> 0;
      let output = 0, length = 0;
      try {
        new Uint8Array(e.memory.buffer, address, input.length).set(input);
        // Dispatch once in the common case. An undersized response rolls back
        // the module transaction before the host retries with a larger buffer.
        length = input.length + 16384;
        for (;;) {
          output = e.blood_alloc(length, 16) >>> 0;
          const written = Number(e.heme_module_web(address, input.length, output, length));
          if (!written) throw new Error('The module returned no response');
          if (written > length) {
            e.blood_free(output, length);
            output = 0;
            length = written;
            continue;
          }
          const result = JSON.parse(new TextDecoder().decode(new Uint8Array(e.memory.buffer, output, written)));
          if (!result.ok) throw new Error(result.error);
          return result;
        }
      } finally {
        if (output) e.blood_free(output, length);
        e.blood_free(address, input.length);
      }
    }
  };
}

// HEME emits classic ZIP with UTF-8 names, no comment or data descriptors.
export async function openArchive(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const u16 = i => view.getUint16(i, true);
  const u32 = i => view.getUint32(i, true);
  const text = new TextDecoder('utf-8', { fatal: true });
  function check(ok) {
    if (!ok) throw new Error('Invalid HEME ZIP archive');
  }
  const end = bytes.length - 22;
  check(end >= 0 && end < 256 * 1024 ** 2 && u32(end) === 0x06054b50 && !u16(end + 20));
  const count = u16(end + 10), directory = u32(end + 16);
  check(!u32(end + 4) && count === u16(end + 8) && directory + u32(end + 12) === end);
  const entries = new Map();
  let pos = directory, total = 0;
  for (let i = 0; i < count; i++) {
    check(pos + 46 <= end && u32(pos) === 0x02014b50);
    const local = u32(pos + 42), method = u16(pos + 10), crc = u32(pos + 16);
    const size = u32(pos + 24), packed = u32(pos + 20), length = u16(pos + 28);
    total += size;
    check(size <= 64 * 1024 ** 2 && total <= 128 * 1024 ** 2);
    check(local + 30 <= directory && u32(local) === 0x04034b50);
    check(!(u16(pos + 8) & ~0x806) && u16(local + 6) === u16(pos + 8));
    check((method === 0 || method === 8) && method === u16(local + 8));
    check(crc === u32(local + 14) && packed === u32(local + 18) && size === u32(local + 22));
    const start = local + 30 + length + u16(local + 28);
    check(start + packed <= directory && length === u16(local + 26));
    const name = text.decode(bytes.subarray(pos + 46, pos + 46 + length));
    check(name === text.decode(bytes.subarray(local + 30, local + 30 + length)));
    check(!entries.has(name) && !/[\\\0]/.test(name) && name.split('/').every(p => p && p !== '..' && p !== '.'));
    entries.set(name, { start, packed, size, crc, method });
    pos += 46 + length + u16(pos + 30) + u16(pos + 32);
  }
  check(pos === end);

  async function read(name) {
    const entry = entries.get(name);
    if (!entry) throw new Error('Missing module entry ' + name);
    const { start, packed, size, method, crc } = entry;
    let data = bytes.subarray(start, start + packed);
    if (method === 8) {
      const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      data = new Uint8Array(size);
      let offset = 0;
      for await (const chunk of stream) {
        check(offset + chunk.length <= size);
        data.set(chunk, offset);
        offset += chunk.length;
      }
      check(offset === size);
    }
    check(data.length === size);
    let sum = -1;
    for (const byte of data) {
      sum ^= byte;
      for (let bit = 0; bit < 8; bit++) sum = (sum >>> 1) ^ ((sum & 1) ? 0xedb88320 : 0);
    }
    check((~sum >>> 0) === crc);
    return data;
  }
  const manifest = JSON.parse(text.decode(await read('module.json')));
  return { manifest, read };
}

export async function loadArchive(bytes) {
  const { manifest, read } = await openArchive(bytes);
  return loadModule(manifest, read);
}
