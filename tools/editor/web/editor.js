const canvas = document.querySelector('canvas'), ctx = canvas.getContext('2d');
const status = document.querySelector('p');
const images = new Map(), events = [], decoder = new TextDecoder();
let engine, last = 0, text, quit = false;
let width, height, renderer, atlasUploaded;
const fileButton=document.querySelector('#file');
fileButton.onclick=()=>events.push([11]);
const gpuCanvas=new OffscreenCanvas(1,1);
function fallback(reason) {
  if (!renderer) return;
  const failed=renderer;
  renderer=null;
  failed.dispose();
  console.warn('Using CPU preview',reason);
}
function render(slot,ptr,count,atlasPtr,length) {
  if (!renderer || count<4) { images.delete(slot); return; }
  try {
    const words=new Uint32Array(engine.memory.buffer,ptr,count);
    const w=words[0], h=words[1];
    if (!w || !h) return;
    if (gpuCanvas.width!==w) gpuCanvas.width=w;
    if (gpuCanvas.height!==h) gpuCanvas.height=h;
    renderer(words,atlasUploaded ? undefined : new Uint32Array(engine.memory.buffer,atlasPtr,length));
    atlasUploaded=true;
    let image=images.get(slot);
    if (!image || image.width!==w || image.height!==h) {
      image=new OffscreenCanvas(w,h);
      images.set(slot,image);
    }
    const target=image.getContext('2d');
    target.globalCompositeOperation='copy';
    target.drawImage(gpuCanvas,0,0);
  } catch (error) { fallback(error); }
}
function resize() {
  dismissMenu?.();
  const scale = Math.max(1, 840/innerWidth, 520/innerHeight);
  document.querySelector('#bar').style.transform='scale('+(1/scale)+')';
  width = Math.round(innerWidth*scale);
  height = Math.round(innerHeight*scale);
  const density = Math.min(2, devicePixelRatio/scale);
  canvas.width = Math.round(width*density);
  canvas.height = Math.round(height*density);
  ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);
  ctx.imageSmoothingEnabled = false;
  events.push([10,width,height]);
}
resize();
addEventListener('resize',resize);
function point(e) {
  const r = canvas.getBoundingClientRect();
  return [(e.clientX-r.left)*width/r.width,(e.clientY-r.top)*height/r.height];
}
canvas.onpointerdown = e => {
  if (e.button===2 || (e.ctrlKey && e.button===0 && navigator.platform.includes("Mac"))) return;
  canvas.focus();
  canvas.setPointerCapture(e.pointerId);
  events.push([2,...point(e)]);
};
canvas.onpointermove = e => events.push([1,...point(e),Number(e.ctrlKey)]);
canvas.onpointerup = e => { if (!e.button) events.push([3,...point(e)]); };
canvas.oncontextmenu = e => {
  e.preventDefault();
  events.push([9,...point(e)]);
};
canvas.onwheel = e => { e.preventDefault(); events.push([4,...point(e),e.deltaY,e.deltaX]); };
canvas.onkeydown = e => {
  if (e.metaKey || e.ctrlKey) {
    const action={s:13,o:15}[e.key.toLowerCase()];
    if(action) { e.preventDefault(); if (action===15) chooseFolder(); else events.push([action]); }
    return;
  }
  if (e.altKey) return;
  const kind = {Backspace:5,Enter:6,Escape:7}[e.key];
  if (kind || e.key.length===1) { e.preventDefault(); events.push([kind||8,e.key.codePointAt(0)]); }
};
addEventListener('pagehide',()=>{quit=true});
function color(a,i) {
  const alpha = a[i+3];
  const channel = x => Math.round(255*(x<=0.0031308?12.92*x:1.055*Math.pow(x,1/2.4)-0.055));
  return 'rgba('+channel(a[i])+','+channel(a[i+1])+','+channel(a[i+2])+','+alpha+')';
}
function paint(kind,ptr,len) {
  const a = new Float32Array(engine.memory.buffer,ptr,len);
  const [x,y,w,h] = a;
  if (kind===3 || kind===4) {
    ctx.beginPath(); ctx.moveTo(x,y);
    if (kind===3) {
      ctx.lineTo(w,h); ctx.lineTo(a[4],a[5]); ctx.fillStyle=color(a,6); ctx.fill();
    } else {
      ctx.quadraticCurveTo(w,h,a[4],a[5]);
      ctx.lineWidth=Math.max(.5,a[6]*2); ctx.strokeStyle=color(a,8); ctx.stroke();
    }
    return;
  }
  ctx.save();
  if (a[6]>0 && a[7]>0) {
    ctx.beginPath(); ctx.rect(a[4],a[5],a[6],a[7]); ctx.clip();
  }
  if (kind===1) {
    ctx.beginPath(); ctx.roundRect(x,y,w,h,Math.max(0,a[16]));
    if (a[11]) { ctx.fillStyle=color(a,8); ctx.fill(); }
    if (a[17] && a[15]) { ctx.strokeStyle=color(a,12); ctx.lineWidth=a[17]; ctx.stroke(); }
  } else if (kind===2) {
    const image=images.get(a[8]);
    if (image) ctx.drawImage(image,x,y,w,h);
  } else if (kind===5) {
    const value=decoder.decode(text.subarray(a[12],a[12]+a[13]));
    ctx.fillStyle='rgba('+a[8]+','+a[9]+','+a[10]+','+(a[11]/255)+')';
    ctx.font=(a[16]===2?'600 ':'400 ')+(a[14]/16)+'px system-ui';
    ctx.textBaseline='middle';
    const align=a[15]&3;
    ctx.textAlign=['left','center','right'][align]||'left';
    ctx.fillText(value,x+align*w/2,y+h/2,Math.max(1,w+1));
  }
  ctx.restore();
}
function upload(id,w,h,ptr,n) {
  if (!w || !h || n!==w*h*4) return;
  let image=images.get(id);
  if (!image || image.width!==w || image.height!==h) {
    image=new OffscreenCanvas(w,h); images.set(id,image);
  }
  image.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(engine.memory.buffer,ptr,n),w,h),0,0);
}
async function start() {
  const png = new Uint8Array(await (await fetch('sprite.png')).arrayBuffer());
  const noop=()=>0;
  if (new URLSearchParams(location.search).get("renderer")!=="cpu" && navigator.gpu) {
    try { renderer=await webGPU(gpuCanvas,1024,new Uint32Array(1),fallback,'premultiplied'); }
    catch (error) { console.warn('WebGPU unavailable',error); }
  }
  const env={
    web_build_file:buildFile,web_build:sendBuild,web_busy:()=>Number(buildBusy),
    web_gpu:()=>{ atlasUploaded=false; return Number(!!renderer); }, web_render:render,
    web_folder_file:new WebAssembly.Suspending(folderFile),
    web_popup:new WebAssembly.Suspending(popup),
    web_save:saveFile, web_request:requestFile,
    web_read(ptr,n) {
      const size=opened?.length??0;
      if (size && n>=size) {
        new Uint8Array(engine.memory.buffer,ptr,size).set(opened);
        opened=null;
      }
      return size;
    },
    blood_ui_measure_text:noop,blood_ui_font_metrics:noop,blood_ui_toggle_fullscreen:noop,
    blood_ui_set_ime_cursor:noop,blood_ui_a11y_update:noop,blood_ui_gpu_fence:noop,
    blood_ui_set_overlay_hits:noop,blood_ui_present_frame:noop,
    web_event(ptr,n) {
      if (!events.length) return 0;
      const [kind,...values]=events.shift();
      const buf=new Float32Array(engine.memory.buffer,ptr,n);
      buf.fill(0); buf.set(values); return kind;
    },
    web_block:paint, web_image:upload,
    web_bytes(kind,ptr,len) {
      text=new Uint8Array(engine.memory.buffer,ptr,len).slice();
    },
    web_next:new WebAssembly.Suspending(async()=>{
      const now=await new Promise(requestAnimationFrame);
      const dt=last?Math.min(.25,(now-last)/1000):1/60;
      last=now; return quit?-1:dt;
    })
  };
  const {instance}=await WebAssembly.instantiateStreaming(fetch('editor.wasm'),{env});
  engine=instance.exports;
  engine.__wasm_call_ctors?.();
  const ptr=engine.blood_alloc(png.length,16);
  new Uint8Array(engine.memory.buffer,ptr,png.length).set(png);
  status.hidden=true;
  canvas.focus();
  await WebAssembly.promising(engine.web_editor_start)(ptr,png.length);
}
start().catch(error=>{status.hidden=false;status.textContent=error.message;console.error(error)});
