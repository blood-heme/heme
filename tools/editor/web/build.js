
// Browser transport only. Blood supplies project files and selects the target.
const outputPanel=document.querySelector('#output');
const outputLog=outputPanel.querySelector('pre');
const buildLinks=outputPanel.querySelector('footer');
document.querySelector('#build').onclick=()=>events.push([17]);
document.querySelector('#close-output').onclick=()=>{ outputPanel.hidden=true; canvas.focus(); };
let buildBusy=false, buildFiles=Object.create(null);
outputLog.textContent='No builds yet.';
function buildFile(path,n,ptr,size) {
  const read=(p,length)=>decoder.decode(new Uint8Array(engine.memory.buffer,p,length));
  buildFiles[read(path,n)]=read(ptr,size);
}
async function sendBuild(ptr,len) {
  const target=decoder.decode(new Uint8Array(engine.memory.buffer,ptr,len));
  outputPanel.hidden=false;
  if(target==='output' || buildBusy) return;
  const files=buildFiles;
  buildFiles=Object.create(null);
  buildBusy=true;
  buildLinks.replaceChildren();
  outputLog.textContent='Building '+(target==='run'?'web player':target)+'…';
  try {
    const response=await fetch('/build',{
      method:'POST',headers:{'Content-Type':'application/json','X-HEME-Editor':'1'},
      body:JSON.stringify({target,files})
    });
    if (!response.headers.get('content-type')?.includes('application/json'))
      throw Error('Build service unavailable. Start ./heme editor --serve and open its local editor URL.');
    const result=await response.json();
    if(!response.ok) throw Error(result.error);
    outputLog.textContent='Build complete\n'+result.directory;
    for (const [label,url] of Object.entries(result.artifacts)) {
      const link=document.createElement('a');
      link.href=url; link.textContent=label;
      link.target='_blank'; link.rel='noopener';
      buildLinks.append(link);
    }
    if(target==='run') {
      const player=document.createElement('iframe');
      player.title='Web player';
      player.sandbox='allow-scripts';
      player.src=result.artifacts['Run Web'];
      buildLinks.append(player);
      document.querySelector('#close-output').onclick=()=>{
        player.remove(); outputPanel.hidden=true; canvas.focus();
      };
    }
  } catch(error) { outputLog.textContent=error.message; }
  finally { buildBusy=false; }
}
