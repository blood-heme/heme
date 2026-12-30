const canvas = document.querySelector('#surface');
const context = canvas.getContext('2d', { alpha: false });
const status = document.querySelector('#status');
const pauseButton = document.querySelector('#pause');
const restartButton = document.querySelector('#restart');

let runRequested = false;

try {
  const embedded = document.querySelector('#heme-wasm');
  const bytes = embedded
    ? Uint8Array.from(atob(embedded.textContent.trim()), character => character.charCodeAt(0))
    : await loadModule();
  const { instance } = await WebAssembly.instantiate(bytes, { env: { heme_host_run: () => { runRequested = true; } } });
  const engine = instance.exports;
  engine.__wasm_call_ctors?.();
  const state = engine.blood_alloc(engine.heme_state_size(), engine.heme_state_align()) >>> 0;
  if (!state) throw new Error('Could not allocate runtime');
  const handle = BigInt(state);
  engine.heme_init(handle);
  canvas.width = engine.heme_window_width(handle);
  canvas.height = engine.heme_window_height(handle);
  const pathAddress = engine.blood_alloc(256, 16) >>> 0;
  if (!pathAddress) throw new Error('Could not allocate asset path');
  const pathLength = engine.heme_asset_path(handle, pathAddress, 256);
  const assetPath = new TextDecoder().decode(new Uint8Array(engine.memory.buffer, pathAddress, pathLength));
  engine.blood_free(pathAddress, 256);
  const assetTag = document.querySelector('#heme-assets');
  const bundled = assetTag ? JSON.parse(assetTag.textContent)[assetPath] : null;
  const png = bundled
    ? Uint8Array.from(atob(bundled), character => character.charCodeAt(0))
    : new Uint8Array(await loadBytes('./' + assetPath));
  const pngAddress = engine.blood_alloc(png.length, 16) >>> 0;
  if (!pngAddress) throw new Error('Could not allocate PNG buffer');
  new Uint8Array(engine.memory.buffer, pngAddress, png.length).set(png);
  const texelCount = Number(engine.heme_image_size(pngAddress, png.length));
  if (!texelCount) throw new Error('Invalid PNG asset');
  const texels = engine.blood_alloc(texelCount * 4, 16) >>> 0;
  const pixelCount = canvas.width * canvas.height;
  const pixels = engine.blood_alloc(pixelCount * 4, 16) >>> 0;
  if (!state || !texels || !pixels) throw new Error('Could not allocate demo buffers');
  const loadSprite = () => {
    if (!engine.heme_load_sprite(handle, pngAddress, png.length, texels, texelCount)) {
      throw new Error('Could not decode ' + assetPath);
    }
  };
  loadSprite();
  let paused = false;
  let previous = performance.now();
  let lastStatus = 0;
  const toggle = () => {
    paused = !paused;
    engine.heme_pause(handle, Number(paused));
    pauseButton.textContent = paused ? 'Resume' : 'Pause';
  };
  const restart = () => {
    engine.heme_init(handle);
    loadSprite();
    paused = false;
    pauseButton.textContent = 'Pause';
    previous = performance.now();
  };
  pauseButton.disabled = restartButton.disabled = false;
  pauseButton.addEventListener('click', toggle);
  restartButton.addEventListener('click', restart);
  document.addEventListener('keydown', event => {
    if (event.repeat) return;
    if (event.code === 'Space' && !(event.target instanceof HTMLButtonElement)) { event.preventDefault(); toggle(); }
    if (event.code === 'KeyR') restart();
  });
  // Host timing and presentation only: the timer, animation and pixels are Blood.
  function frame(now) {
    const delta = Math.min((now - previous) / 1000, 0.25);
    previous = now;
    if (engine.heme_frame(handle, delta, texels, texelCount, pixels, pixelCount)) {
      // Refresh after every call: the module may grow its memory.
      const rgba = new Uint8ClampedArray(engine.memory.buffer, pixels, pixelCount * 4);
      context.putImageData(new ImageData(rgba, canvas.width, canvas.height), 0, 0);
    }
    if (now - lastStatus > 250) {
      status.textContent = `${paused ? 'Paused' : 'Running'} · ${engine.heme_frame_count(handle)} frames presented`;
      lastStatus = now;
    }
    requestAnimationFrame(frame);
  }
  if (runRequested) requestAnimationFrame(frame);
} catch (error) {
  status.textContent = `Could not start: ${error.message}`;
  console.error(error);
}

async function loadModule() {
  return loadBytes('./app.wasm');
}

async function loadBytes(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`Module request failed: ${response.status}`);
  return response.arrayBuffer();
}
