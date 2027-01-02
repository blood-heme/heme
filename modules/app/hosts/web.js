const owners = new WeakSet();

async function mountGame(surface, module, assets, options = {}) {
  if (!(surface instanceof HTMLCanvasElement)) throw new TypeError('Expected a canvas');
  if (owners.has(surface)) throw new Error('Canvas already mounted');
  const allocations = new Map();
  const bytes = Uint8Array.from(atob(module), c => c.charCodeAt(0));
  if (!WebAssembly.Suspending || !WebAssembly.promising)
    throw new Error('This player requires WebAssembly JS Promise Integration (JSPI).');
  const original = ['width','height','tabindex','data-renderer'].map(key => [key,surface.getAttribute(key)]);
  const {objectFit,touchAction} = surface.style;
  const events = new AbortController();
  const {signal} = events;
  const fontPrefix = 'HemeEmbedded' + Math.random().toString(36).slice(2) + '_';

  owners.add(surface);
  try {
    return await startPlayer(surface, bytes, assets, options, allocations, signal, fontPrefix, release);
  } catch (error) {
    release();
    throw error;
  }

  function release() {
    events.abort();
    owners.delete(surface);
    for (const [key,value] of original) {
      if (value === null) surface.removeAttribute(key);
      else surface.setAttribute(key,value);
    }
    Object.assign(surface.style,{objectFit,touchAction});
  }
}

async function startPlayer(surface, bytes, assets, options, allocations, signal, fontPrefix, release) {
  const stages = new Map();
  let paused = false, stop = 0, last = 0, active = 0, wake;
  const { instance } = await WebAssembly.instantiate(bytes, { env: {
    heme_metal_shape: new WebAssembly.Suspending(shapeFont),
    heme_next_frame: new WebAssembly.Suspending(nextFrame),
    heme_surface: new WebAssembly.Suspending(configure),
    heme_control: control, heme_present: present, heme_sound: sound,
    heme_host_alloc: size => {
      const ptr = BigInt(engine.blood_alloc(Number(size), 16) >>> 0);
      allocations.set(ptr, Number(size));
      return ptr;
    },
    heme_host_free: ptr => { engine.blood_free(Number(ptr), allocations.get(ptr)); allocations.delete(ptr); },
    heme_host_run() {} } });
  const engine = instance.exports;
  // Only embedded binary data reaches FontFace. Never interpret project text as CSS or a URL.
  const faces = new Map();
  let nextFace = 0;
  async function shapeFont(ptr,words,textPtr,len,px,out,count) {
    try {
      if (words<5 || words>4194306 || !len || len>4096 || !px || px>256) return 0n;
      const header=new Uint32Array(engine.memory.buffer,ptr,2);
      const n=header[1];
      if (header[0]!==0x48454632 || n<12 || n>(words-2)*4) return 0n;
      const bytes=new Uint8Array(engine.memory.buffer,ptr+8,n);
      const text=new TextDecoder('utf-8',{fatal:true}).decode(new Uint8Array(engine.memory.buffer,textPtr,len));
      let entry=faces.get(ptr);
      if (!entry || entry.bytes.length!==n || !bytes.every((v,i)=>entry.bytes[i]===v)) {
        const data=bytes.slice();
        const family=fontPrefix+(++nextFace);
        const face=await new FontFace(family,data).load();
        if (entry) document.fonts.delete(entry.face);
        else if (faces.size>=4) {
          const key=faces.keys().next().value;
          document.fonts.delete(faces.get(key).face);
          faces.delete(key);
        }
        document.fonts.add(face);
        entry={face,bytes:data,family};
        faces.set(ptr,entry);
      }
      const canvas=document.createElement('canvas');
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      const font=px+'px '+entry.family+', sans-serif';
      ctx.font=font;
      const pad=Math.ceil(px/4), w=Math.ceil(ctx.measureText(text).width)+pad*2, h=px+pad*2;
      if (!Number.isSafeInteger(w) || w<1 || w>32768 || w*h>4194304) return 0n;
      if (count) {
        if (count*4<w*h) return 0n;
        canvas.width=w; canvas.height=h;
        ctx.font=font;
        ctx.textAlign='left';
        ctx.fillText(text,pad,px);
        const pixels=ctx.getImageData(0,0,w,h).data;
        const mask=new Uint8Array(engine.memory.buffer,out,w*h);
        for(let i=0;i<mask.length;i++) mask[i]=pixels[i*4+3];
      }
      return (BigInt(h)<<32n)|BigInt(w);
    } catch { return 0n; }
  }
  engine.__wasm_call_ctors?.();
  const state = engine.blood_alloc(engine.heme_state_size(), engine.heme_state_align()) >>> 0;
  if (!state) throw new Error('Could not allocate runtime');
  const handle = BigInt(state);
  const voices = new Map();
  const effects = new Set();
  function stopEffects() {
    for (const source of effects) source.stop();
    effects.clear();
  }
  let audio;
  function unlock() {
    if (!window.AudioContext) return;
    audio ??= new AudioContext();
    audio.resume();
  }
  const play = WebAssembly.promising(engine.heme_live);
  let atlas;
  let primary;
  const specialKeys = { Tab:9, Enter:13, Escape:27, Backspace:127, ArrowUp:63232, ArrowDown:63233, ArrowLeft:63234, ArrowRight:63235 };
  function keydown(event) {
    if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
    unlock();
    const code = event.key.length === 1 ? event.key.codePointAt(0) : specialKeys[event.key];
    if (!paused && code !== undefined && stages.has(active)) {
      stages.get(active).keys.push(code);
      stages.get(active).held.set(event.code,code>=65 && code<=90 ? code+32 : code);
      if (event.key !== 'Tab') event.preventDefault();
    }
  }
  function clearInput(s) {
    s.held.clear();
    s.keys.length = s.buttons.length = 0;
    s.input[2] = 0;
  }
  window.addEventListener('blur', () => stages.forEach(clearInput), {signal});
  document.addEventListener('fullscreenchange', () => {
    for (const s of stages.values()) s.input[4] = Number(document.fullscreenElement === s.canvas);
  }, {signal});
  window.addEventListener('pagehide', event => { if (!event.persisted) destroy(); }, {signal});
  const done = run().finally(() => {
    for (const i of stages.keys()) close(i);
    for (const {face} of faces.values()) document.fonts.delete(face);
    audio?.close();
    release();
  });
  function destroy() {
    stop = -1;
    wake?.();
    return done;
  }
  return Object.freeze({
    destroy, done,
    pause() { if (!paused) toggle(); },
    resume() { if (paused) toggle(); },
    restart,
    fullscreen() { toggleFull(stages.get(active) ?? stages.values().next().value); }
  });
  async function run() {
    do {
      stop = last = 0;
      paused = false;
      engine.heme_prepare(handle);
      const texels = await loadAtlas();
      const result = await play(handle,texels,atlas.length);
      for (const i of stages.keys()) close(i);
      sound(0,-1,0);
      stopEffects();
      engine.blood_free(texels,atlas.byteLength);
      engine.heme_dispose(handle);
      if (!result && !stop) throw new Error('Scene initialization failed');
    } while (stop === -2);
    engine.blood_free(state,engine.heme_state_size());
  }

  async function loadAtlas() {
    const pathAddress = engine.blood_alloc(256, 16) >>> 0;
    if (!pathAddress) throw new Error('Could not allocate asset path');
    const pathLength = engine.heme_asset_path(handle, pathAddress, 256);
    const assetPath = new TextDecoder().decode(new Uint8Array(engine.memory.buffer, pathAddress, pathLength));
    engine.blood_free(pathAddress, 256);
    const bundled = assets[assetPath];
    if (!bundled) throw new Error('Missing embedded asset ' + assetPath);
    const png = Uint8Array.from(atob(bundled), c => c.charCodeAt(0));
    const pngAddress = engine.blood_alloc(png.length, 16) >>> 0;
    if (!pngAddress) throw new Error('Could not allocate PNG buffer');
    new Uint8Array(engine.memory.buffer, pngAddress, png.length).set(png);
    const texelCount = Number(engine.heme_image_size(pngAddress, png.length));
    if (!texelCount) throw new Error('Invalid PNG asset');
    const texels = engine.blood_alloc(texelCount*4,16) >>> 0;
    if (!state || !texels) throw new Error('Could not allocate demo buffers');
    const loadSprite = () => {
      if (!engine.heme_load_sprite(handle, pngAddress, png.length, texels, texelCount)) {
        throw new Error('Could not decode ' + assetPath);
      }
    };
    loadSprite();
    atlas = new Uint32Array(engine.memory.buffer,texels,texelCount).slice();
    engine.blood_free(pngAddress,png.length);
    return texels;
  }
  function toggle() {
    paused = !paused;
    if (paused) { sound(0,-1,0); stopEffects(); }
  }
  function restart() { if (stop === -1) return; stop = -2; wake?.(); }
  async function nextFrame() {
    do {
      if (stop) return stop;
      const now = await new Promise(resolve => { wake = resolve; requestAnimationFrame(resolve); });
      wake = null;
      if (stop) return stop;
      const delta = last ? Math.min((now-last)/1000,0.25) : 1/60;
      last = now;
      if (!paused) {
        const stage=stages.get(active);
        if (stage?.draw?.pickScale) {
          // Keep the edge and its pixel together if more input arrives during mapAsync.
          const edge=stage.buttons[0];
          const [x,y]=edge ?? stage.input;
          stage.sample={edge,x,y,hit:await stage.draw.pick(x,y)};
        } else if (stage) stage.sample=null;
        return delta;
      }
    } while (true);
  }
  function toggleFull(s) {
    if (!s) return;
    (document.fullscreenElement ? document.exitFullscreen() : s.canvas.requestFullscreen()).catch(console.warn);
  }
  function close(i) {
    const s = stages.get(i);
    if (!s) return;
    stages.delete(i);
    if (active === i) active = stages.keys().next().value ?? 0;
    s.draw?.dispose?.();
    s.events?.abort();
    if (s.canvas !== surface) s.canvas.remove();
    else surface.width = surface.width;
  }
  function configure(i,w,h,full,scale,tracking) {
    const s = stages.get(i);
    if (!w || !h) { close(i); return 0; }
    if (!s || s.width !== w || s.height !== h || s.failed) {
      close(i);
      return open(i,w,h,full,s?.failed,scale,tracking);
    }
    if (s.scale!==scale || s.tracking!==tracking) configureDisplay(s,scale,tracking);
    if (s.full !== full && s.input[4] < 0 && !!full !== (document.fullscreenElement === s.canvas)) toggleFull(s);
    s.full = full;
    return Number(!!s.draw);
  }
  function configureDisplay(s,scale,tracking) {
    s.scale=scale; s.tracking=tracking;
    s.metrics=tracking ? [0,0,0,s.width,s.height] : null;
    s.draw?.configure?.(scale,s.metrics);
    s.started=0; s.frames=0;
  }
  async function open(i,w,h,full,cpu,scale,tracking) {
    primary ??= i;
    const canvas = i === primary ? surface : document.createElement('canvas');
    if (canvas !== surface) {
      canvas.className = surface.className;
      canvas.setAttribute('aria-label','Game window ' + i);
      const previous = [...stages.keys()].filter(k => k !== primary && k < i).sort((a,b) => b-a)[0];
      (stages.get(previous)?.canvas ?? surface).after(canvas);
    }
    canvas.style.objectFit = 'contain';
    canvas.style.touchAction = 'none';
    canvas.width = w;
    canvas.height = h;

    const s = {canvas, width:w, height:h, held:new Map(), keys:[], buttons:[], input:[0,0,0,-1,-1], full:0};
    if (!stages.size) active = i;
    stages.set(i,s);
    if (!cpu && options.renderer !== 'cpu') {
      try {
        s.draw = await webGPU(canvas,engine.heme_draw_capacity(),atlas,() => { s.failed = true; },
          'opaque',canvas === surface ? options : {});
      } catch (error) { console.warn(error); s.failed = true; }
      if (s.failed) { close(i); return open(i,w,h,full,true,scale,tracking); }
    }
    canvas.dataset.renderer = s.draw ? 'WebGPU' : 'CPU';
    if (!s.draw) {
      // A software draw-list backend consumes exactly the same frame as WebGPU.
      // Without one, the runtime rasterizes into the WASM pixel buffer.
      s.ctx = canvas.getContext('2d');
      if (!s.ctx) throw new Error('Canvas context unavailable. Use a fresh canvas.');
      const softwareRenderer = options.softwareRenderer ?? mountGame.softwareRenderer;
      if (softwareRenderer) s.draw = softwareRenderer(s.ctx,atlas);
    }
    configureDisplay(s,scale,tracking);
    s.events = new AbortController();
    const listen = (type,fn) => canvas.addEventListener(type,fn,{signal:s.events.signal});
    listen('dblclick', () => toggleFull(s));
    listen('focus', () => { active = i; });
    listen('blur', () => clearInput(s));
    listen('keydown', keydown);
    listen('keyup', e => s.held.delete(e.code));
    canvas.tabIndex = 0;
    if (options.autofocus && canvas === surface) canvas.focus({preventScroll:true});
    for (const type of ['pointerdown','pointermove','pointerup','pointercancel']) listen(type, e => {
      if (!e.isPrimary) return;
      const r = canvas.getBoundingClientRect();
      const scale = Math.min(canvas.clientWidth/w,canvas.clientHeight/h);
      if (!scale) return;
      const x = (e.clientX-r.left-r.width/2)/scale+w/2;
      const y = (e.clientY-r.top-r.height/2)/scale+h/2;
      if (e.type === 'pointerdown') {
        if (x<0 || x>w || y<0 || y>h) return;
        if (e.button !== 0 || paused) return;
        active = i;
        unlock();
        canvas.focus({preventScroll:true});
        canvas.setPointerCapture(e.pointerId);
      }
      s.input[0] = Math.max(0,Math.min(x,w));
      s.input[1] = Math.max(0,Math.min(y,h));
      if (e.type !== 'pointermove') s.buttons.push([s.input[0],s.input[1],e.type === 'pointerdown' ? 1 : 0]);
    });
    return Number(!!s.draw);
  }
  function control(i,field) {
    const s = stages.get(i);
    if (!s) return -1;
    if (field === 4) { const value = s.input[4]; s.input[4] = -1; return value; }
    if (field>=0x50000000 && field<0x50000005) return s.metrics?.[field-0x50000000] ?? 0;
    if (active !== i) return -1;
    if (field === 0x40000000) return Number(!!s.sample?.hit);
    if (field > 0x40000000) return s.sample?.hit?.[field-0x40000001] ?? 0;
    if (field >= 5) return Number(field === 5 ? s.held.size > 0 : [...s.held.values()].includes(field-5));
    if (field === 3) return s.keys.shift() ?? -1;
    if (s.sample) {
      if (field===0) return s.sample.x;
      if (field===1) return s.sample.y;
      if (s.sample.edge && s.buttons[0]===s.sample.edge) s.input[2]=s.buttons.shift()[2];
      return s.input[2];
    }
    if (s.buttons.length) {
      const edge = s.buttons[0];
      if (field === 2) s.input[2] = s.buttons.shift()[2];
      return edge[field];
    }
    return s.input[field];
  }
  function present(i,ptr,count) {
    const s = stages.get(i);
    if (!s) return;
    if (s.draw) {
      try { s.draw(new Uint32Array(engine.memory.buffer,ptr,count)); }
      catch (error) { if (s.ctx) throw error; console.warn(error); s.failed = true; }
    } else if (count === s.canvas.width*s.canvas.height) {
      const pixels = new Uint8ClampedArray(engine.memory.buffer,ptr,count*4);
      s.ctx.putImageData(new ImageData(pixels,s.canvas.width),0,0);
    }
    if (s.ctx && s.metrics) {
      const now=performance.now();
      if (!s.started) s.started=now;
      else if (++s.frames && now-s.started>=1000) {
        s.metrics[1]=(now-s.started)/s.frames;
        s.metrics[0]=1000/s.metrics[1];
        s.started=now; s.frames=0;
      }
    }
  }
  function sound(i,hz,gain,ptr,length) {
    if (!audio) return;
    if (length) {
      const buffer = audio.createBuffer(1,length,24000);
      buffer.copyToChannel(new Float32Array(engine.memory.buffer,ptr,length),0);
      const source = audio.createBufferSource();
      source.buffer = buffer;
      source.connect(audio.destination);
      effects.add(source);
      source.onended = () => { effects.delete(source); source.disconnect(); };
      source.start();
      return;
    }
    if (hz < 0) {
      for (const [id,v] of voices) if (id >= i) { v.osc.stop(); voices.delete(id); }
      return;
    }
    let voice = voices.get(i);
    if (!voice) {
      voice = { osc: audio.createOscillator(), volume: audio.createGain() };
      voice.osc.connect(voice.volume).connect(audio.destination);
      voice.volume.gain.value = 0;
      voice.osc.start();
      voices.set(i,voice);
    }
    voice.osc.frequency.value = hz;
    voice.volume.gain.setTargetAtTime(hz ? gain*0.15 : 0,audio.currentTime,0.005);
  }
}
