import { existsSync, readFileSync, writeFileSync, cpSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('.',import.meta.url)));
if (!existsSync('public/stillwater.js') || !existsSync('public/ion-wake.js') || !existsSync('public/night-ferry.js')) throw new Error('Run bash website/prepare.sh from the repository root before building the site.');
const guides = [
  ['','Getting started','Open the editor and build your first scene.'],
  ['graph','Nodes and events','Connect properties, route events and watch live values.'],
  ['scenes','Scenes and windows','Spawn independent instances and manage their lifetimes.'],
  ['graphics','Graphics and shaders','Map textures, materials and shader inputs.'],
  ['effects','Particles and audio','Build a synchronized explosion with a single event.'],
  ['scripting','Lua and modules','Write a script or package a native extension.'],
  ['export','Export a game','Build for Apple Silicon and WebGPU.']
];
const github = 'https://github.com/blood-heme/heme';
const version = '0.1.0-alpha.4';
const download = github + '/releases/download/v' + version + '/HEME-' + version + '-macOS-arm64.zip';
const read = path => readFileSync(path,'utf8').replaceAll('__DOWNLOAD__',download).replaceAll('__VERSION__',version);
const link = slug => '/docs/'+(slug ? slug+'/' : '');
const head = (path,title,description) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} · HEME</title><meta name="description" content="${description}">
<link rel="canonical" href="https://heme.jameslandrum.com${path}"><link rel="icon" href="/mark.svg">
<meta property="og:image" content="https://heme.jameslandrum.com/${path === "/" || path === "/demo/stillwater/" ? "stillwater.jpg" : "ion.png"}"><link rel="stylesheet" href="/style.css"></head>
<body><a href="#main" class="skip">Skip to content</a><header><nav class="wrap">
<a class="brand" href="/"><img width="32" height="32" src="/mark.svg" alt="">HEME</a>
<a href="/docs/">Docs</a><a href="/#engine">Engine</a><a href="${github}">GitHub</a><a class="play" href="/demo/stillwater/">Stillwater ↗</a>
</nav></header>`;
const foot = `<div class="wrap"><p><strong>Alpha compatibility</strong> · HEME is constantly evolving. Games may stop working with newer versions as we work toward a stable ABI.</p><p><a class="textlink" href="/demo/stillwater/">Stillwater</a> · <a class="textlink" href="/demo/">Ion Wake</a> · <a class="textlink" href="/demo/night-ferry/">Night Ferry</a></p></div><footer class="wrap"><span>HEME &nbsp; / &nbsp; Alpha</span><a href="${github}/releases">Releases</a><a href="/docs/export/">Build targets</a><a href="https://github.com/anomalyco/blood">Blood ↗</a></footer></body></html>`;
const lake = (home) => `<figure>
<div class="monitor lake"><canvas data-game="stillwater" width="1280" height="720" aria-label="Stillwater" aria-describedby="controls"></canvas>
<button class="lake-fullscreen" type="button" aria-label="Enter fullscreen" title="Enter fullscreen" hidden>
<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
<path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/>
<path d="M9 3v6H3m18 0h-6V3m0 18v-6h6M3 15h6v6"/>
</svg></button></div>
<figcaption id="controls"><span role="status">Stillwater · Loading the lake…</span>
${home ? '<a href="/demo/stillwater/">Full scene ↗</a><a href="/demo/">Ion Wake ↗</a><a href="/demo/night-ferry/">Night Ferry ↗</a>' : '<a href="/docs/export/">Embed ↗</a>'}</figcaption>
</figure>`;
cpSync('public','dist',{recursive:true});
writeFileSync('dist/index.html',head('/','A multimedia engine built in Blood','Build interactive scenes with graphics, sound and input. Explore Stillwater, an alpine lake with a ten-minute day.')+read('home.html').replace('__LAKE__',lake(true))+foot);
mkdirSync('dist/demo/stillwater',{recursive:true});
writeFileSync('dist/demo/stillwater/index.html',head('/demo/stillwater/','Stillwater','Orbit a mountain lake and set the time of day in a HEME scene.')+read('stillwater.html').replace('__LAKE__',lake(false))+foot);
mkdirSync('dist/demo/night-ferry',{recursive:true});
writeFileSync('dist/demo/night-ferry/index.html',head('/demo/night-ferry/','Night Ferry','Play Last Fare, a 3D slot machine built with HEME.')+read('night-ferry.html')+foot);
writeFileSync('dist/demo/index.html',head('/demo/','Ion Wake','Play Ion Wake, a WebGPU arcade shooter built with HEME.')+read('demo.html')+foot);
for(const [index,[slug,title,description]] of guides.entries()){
  const path = link(slug);
  const next = guides[index+1];
  const menu = guides.map(([id,name],i)=>`<a href="${link(id)}" ${id===slug?'aria-current="page"':''}><small>0${i+1}</small>${name}</a>`).join('');
  const page = `<main class="wrap manual" id="main"><aside><nav aria-label="Documentation"><div class="eyebrow">Engine guides</div>${menu}</nav></aside>
    <article><div class="eyebrow">Guide 0${index+1} / 07</div><h1>${title}</h1>
    ${read('docs/'+(slug||'start')+'.html')}
    <a class="next" href="${next?link(next[0]):'/demo/'}">${next?'Next · '+next[1]:'Play Ion Wake'} <span>→</span></a></article></main>`;
  mkdirSync('dist'+path,{recursive:true});
  writeFileSync('dist'+path+'index.html',head(path,title,description)+page+foot);
}
writeFileSync('dist/sitemap.xml','<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+['/','/demo/','/demo/stillwater/','/demo/night-ferry/',...guides.map(g=>link(g[0]))].map(path=>'<url><loc>https://heme.jameslandrum.com'+path+'</loc></url>').join('')+'</urlset>');
