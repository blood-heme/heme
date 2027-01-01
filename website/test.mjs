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
    const script = await fetch(new URL('/ion-wake.js',base));
    assert.equal(script.headers.get('access-control-allow-origin'),'*');
    const source = await script.text();
    assert.ok(source.includes('export function mount('));
    const wasm = source.match(/const wasm = "([^"]+)"/);
    assert.ok(wasm && WebAssembly.validate(Buffer.from(wasm[1],'base64')));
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
