import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const site = new URL('../../../build/webedit/site/',import.meta.url);
const module=await WebAssembly.compile(await readFile(new URL('editor.wasm',site)));
const png=await readFile(new URL('sprite.png',site));
let saves=0, frame=0, saved, menu, cpu=0, gpu=0;
let folderData;
const folder=new URL('../../../examples/05. Isolated Stages/',import.meta.url);
const actions=[[10,1200,800],[9,400,635],[13],[14],[12],[13],[],[],[16],[13],[16],[13],[17]];
const staged=new Map();
let target;
const env={
  web_busy:()=>0,
  web_build_file(p,n,q,m) {
    const read=(ptr,len)=>new TextDecoder().decode(new Uint8Array(e.memory.buffer,ptr,len));
    staged.set(read(p,n),JSON.parse(read(q,m)));
  },
  web_build(p,n) { target=new TextDecoder().decode(new Uint8Array(e.memory.buffer,p,n)); },
  web_next:()=>frame++<actions.length?1/60:-1,
  web_event(ptr,len) {
    const [kind,...data]=actions[frame-1];
    if(!kind)return 0;
    actions[frame-1]=[];
    new Float32Array(e.memory.buffer,ptr,len).set(data);
    return kind;
  },
  web_popup(ptr,n) {
    if(frame===13) {
      const wire=new DataView(e.memory.buffer,ptr,n);
      assert.equal(wire.getUint8(1),1);
      return wire.getUint32(3,true);
    }
    menu=new TextDecoder().decode(new Uint8Array(e.memory.buffer,ptr,n));
    return 0;
  },
  web_folder_file:new WebAssembly.Suspending(async (ptr,len)=>{
    const path=new TextDecoder().decode(new Uint8Array(e.memory.buffer,ptr,len));
    if (frame===11 && path.startsWith('Scenes/'))return 0;
    folderData=await readFile(new URL(path,folder));
    return folderData.length;
  }),
  web_save(ptr,n) {
    const bytes=new Uint8Array(e.memory.buffer,ptr,n).slice();
    const project=JSON.parse(new TextDecoder().decode(bytes));
    if(frame>=10) {
      assert.equal(project.folder.name,'Isolated Stages');
      assert.equal(project.stored.length,1);
      assert.equal(project.active,1);
      saves++;
      return;
    }
    assert.equal(project.current.nodes.length,5);
    assert.ok(project.current.texels.length);
    if(saved) assert.deepEqual(project.current.nodes,JSON.parse(new TextDecoder().decode(saved)).current.nodes);
    saved=bytes; saves++;
  },
  web_read(ptr,n) {
    if(folderData){assert.equal(n,folderData.length); new Uint8Array(e.memory.buffer,ptr,n).set(folderData);folderData=null;return n;}
    if(n)new Uint8Array(e.memory.buffer,ptr,n).set(saved);
    return saved.length;
  },
  web_gpu:()=>Number(frame<7),
  web_render(id,ptr,len) {
    if(id!==1 || !len)return;
    assert.deepEqual([...new Uint32Array(e.memory.buffer,ptr,2)],[640,400]);
    gpu++;
  },
  web_image(id,w,h,ptr,n) {
    if(id!==1)return;
    assert.equal(n,w*h*4);
    cpu++;
  },
  web_request(){},web_block(){},web_bytes(){}
};
for (const {name} of WebAssembly.Module.imports(module)) if(name.startsWith('blood_ui_'))env[name]=()=>0;
const e=new WebAssembly.Instance(module,{env}).exports;
e.__wasm_call_ctors();
const p=e.blood_alloc(png.length,16);
new Uint8Array(e.memory.buffer,p,png.length).set(png);
assert.equal(await WebAssembly.promising(e.web_editor_start)(p,png.length),1);
assert.equal(saves,4);
assert.equal(target,'all');
assert.equal(staged.get('project.heme').name,'Isolated Stages');
assert.ok(staged.has('Scenes/1-a.hescene') && staged.has('Scenes/2-a.hescene'));
assert.ok(staged.has('Resources/library-a.json'));
assert.match(menu,/Add Node/);
assert.ok(cpu&&gpu&&saved);
console.log('Browser editor menu, snapshot round trip, folder load, failed load recovery and renderer switch passed.');
