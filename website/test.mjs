import assert from 'node:assert/strict';
const base = new URL(process.argv[2] || 'http://127.0.0.1:18736/');
const seen = new Set(['/','/healthz','/sitemap.xml']);
for (const path of seen) {
  const res = await fetch(new URL(path,base));
  assert.equal(res.status,200,path);
  if (!res.headers.get('content-type').includes('text/html')) { await res.body.cancel(); continue; }
  const html = await res.text();
  if (path==='/') {
    assert.match(html,/href="https:\/\/github\.com\/blood-heme\/[^"]+">GitHub</);
    assert.match(html,/class="button" href="[^"]+macOS-arm64\.zip"/);
    assert.match(html,/multimedia engine/i);
    assert.doesNotMatch(html,/<video|<iframe|game engine/i);
    assert.match(html,/<canvas[^>]*aria-label="Ion Wake"/);
    assert.match(html,/src="\/play.js"/);
  }
  if (path==='/demo/') {
    assert.doesNotMatch(html,/<iframe|id="status"|ticks ·/);
    for (const tag of ['header','canvas','footer']) assert.ok(html.includes('<'+tag));
    assert.ok(html.includes('/demo/?renderer=cpu'));
    for (const file of ['/ion-wake.js','/ion-cpu.js']) {
      const script = await fetch(new URL(file,base));
      assert.equal(script.headers.get('access-control-allow-origin'),'*');
      const source = await script.text();
      assert.ok(source.includes('export function mount('));
      const wasm = source.match(/const wasm = "([^"]+)"/);
      assert.ok(wasm && WebAssembly.validate(Buffer.from(wasm[1],'base64')));
      if (file === '/ion-cpu.js') await checkSoftwarePlayer(source,Buffer.from(wasm[1],'base64'));
    }
  }
  assert.match(html,/<h1>/,path);
  assert.match(res.headers.get('content-security-policy')||'',/frame-ancestors 'none'/);
  for(const [,ref] of html.matchAll(/<[^>]+?\s(?:href|src|poster)="(\/[^"]*)"/g)) {
    const url = new URL(ref,base);
    assert.equal(url.origin,base.origin);
    seen.add(url.pathname);
  }
}
assert.equal([...seen].filter(p=>p.startsWith('/docs/')).length,7);
assert.equal((await fetch(new URL('/missing-page',base))).status,404);
assert.equal((await fetch(new URL('/ion.mp4',base),{headers:{Range:'bytes=0-31'}})).status,206);
console.log('Passed',seen.size,'routes and assets, WebAssembly validation, video seeking and 404 handling.');

// Drive the shipped software export without a browser or graphics device.
async function checkSoftwarePlayer(source, bytes) {
  const assets = JSON.parse(source.match(/^const assets = (.*)$/m)[1]);
  const texels = JSON.parse(Buffer.from(assets['assets/scene.json'],'base64'));
  const sizes = new Map();
  let tick = 0;
  const frames = [];
  const {instance} = await WebAssembly.instantiate(bytes,{env:{
    heme_host_run(){}, heme_sound(){}, heme_surface:()=>0,
    heme_host_alloc(size) {
      const ptr = engine.blood_alloc(Number(size),16) >>> 0;
      sizes.set(ptr,Number(size));
      return BigInt(ptr);
    },
    heme_host_free(ptr) { engine.blood_free(Number(ptr),sizes.get(Number(ptr))); },
    heme_next_frame:()=>++tick<=32 ? 1/30 : -1,
    heme_control:(_,field)=>field>=5 ? Number(field===105 && tick>=23)
      : [700,250,Number(tick>=21),-1,-1][field],
    heme_present(_,ptr,length) {
      assert.equal(Number(length),800*500);
      if (![9,22,32].includes(tick)) return;
      const pixels = new Uint32Array(engine.memory.buffer,Number(ptr),800*500);
      const arena = pixels.subarray(40*800,460*800);
      if (tick===9) assert.ok(arena.includes(0xffff64bc),'purple drones visible');
      else {
        const pilot = arena.indexOf(0xfffffa32);
        assert.ok(pilot>=0,'cyan pilot visible');
        frames.push(pilot%800);
      }
    }
  }});
  const engine = instance.exports;
  engine.__wasm_call_ctors?.();
  const state = BigInt(engine.blood_alloc(engine.heme_state_size(),engine.heme_state_align())>>>0);
  engine.heme_prepare(state);
  const atlas = engine.blood_alloc(texels.length*4,16)>>>0;
  new Uint32Array(engine.memory.buffer,atlas,texels.length).set(texels);
  assert.equal(engine.heme_live(state,atlas,texels.length),1);
  engine.heme_dispose(state);
  assert.ok(frames[1]>frames[0],'pilot moved right after launch');
}
