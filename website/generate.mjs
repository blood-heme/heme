import { existsSync, readFileSync, writeFileSync, cpSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('.',import.meta.url)));
if (!existsSync('public/ion-wake.js')) throw new Error('Run bash website/prepare.sh from the repository root before building the site.');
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
const version = '0.1.0-alpha.3';
const download = github + '/releases/download/v' + version + '/HEME-' + version + '-macOS-arm64.zip';
const read = path => readFileSync(path,'utf8').replaceAll('__DOWNLOAD__',download).replaceAll('__VERSION__',version);
const link = slug => '/docs/'+(slug ? slug+'/' : '');
const head = (path,title,description) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} · HEME</title><meta name="description" content="${description}">
<link rel="canonical" href="https://heme.jameslandrum.com${path}"><link rel="icon" href="/mark.svg">
<meta property="og:image" content="https://heme.jameslandrum.com/ion.png"><link rel="stylesheet" href="/style.css"></head>
<body><a href="#main" class="skip">Skip to content</a><header><nav class="wrap">
<a class="brand" href="/"><img width="32" height="32" src="/mark.svg" alt="">HEME</a>
<a href="/docs/">Docs</a><a href="/#engine">Engine</a><a href="${github}">GitHub</a><a class="play" href="/demo/">Play Ion Wake ↗</a>
</nav></header>`;
const foot = `<footer class="wrap"><span>HEME &nbsp; / &nbsp; Alpha</span><a href="${github}/releases">Releases</a><a href="/docs/export/">Build targets</a><a href="https://github.com/anomalyco/blood">Blood ↗</a></footer></body></html>`;
cpSync('public','dist',{recursive:true});
writeFileSync('dist/index.html',head('/','A multimedia engine built in Blood','Build interactive scenes with graphics, sound and input. Play Ion Wake and explore the HEME engine guides.')+read('home.html')+foot);
mkdirSync('dist/demo',{recursive:true});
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
writeFileSync('dist/sitemap.xml','<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+['/','/demo/',...guides.map(g=>link(g[0]))].map(path=>'<url><loc>https://heme.jameslandrum.com'+path+'</loc></url>').join('')+'</urlset>');
