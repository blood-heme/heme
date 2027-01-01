import assert from 'node:assert/strict';
const base = new URL(process.argv[2] || 'http://127.0.0.1:18736/');
const seen = new Set(['/','/healthz','/sitemap.xml']);
for (const path of seen) {
  const res = await fetch(new URL(path,base));
  assert.equal(res.status,200,path);
  if (!res.headers.get('content-type').includes('text/html')) { await res.body.cancel(); continue; }
  const html = await res.text();
  assert.match(html,/<h1>/,path);
  if (path==='/demo/') {
    const module = html.match(/<script id="heme-wasm" type="application\/wasm">([^<]+)<\/script>/);
    assert.ok(module);
    assert.ok(WebAssembly.validate(Buffer.from(module[1],'base64')));
    continue;
  }
  for(const [,ref] of html.matchAll(/(?:href|src|poster)="(\/[^"]*)"/g)) {
    const url = new URL(ref,base);
    assert.equal(url.origin,base.origin);
    seen.add(url.pathname);
  }
}
assert.equal([...seen].filter(p=>p.startsWith('/docs/')).length,7);
assert.equal((await fetch(new URL('/missing-page',base))).status,404);
assert.equal((await fetch(new URL('/ion.mp4',base),{headers:{Range:'bytes=0-31'}})).status,206);
console.log('Passed',seen.size,'routes and assets, WebAssembly validation, video seeking and 404 handling.');
