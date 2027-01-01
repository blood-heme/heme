// Decode the same Blood UI Menu wire used by the AppKit host.
function readMenu(ptr,length) {
  const bytes = new Uint8Array(engine.memory.buffer,ptr,length);
  const view = new DataView(bytes.buffer,bytes.byteOffset,length);
  let at = 1;
  function label() {
    const size=view.getUint16(at,true);
    at+=2;
    const name=decoder.decode(bytes.subarray(at,at+size));
    at+=size;
    return name;
  }
  function items() {
    const list=[];
    while (at<length) {
      const tag=bytes[at++];
      if (tag===4) break;
      if (tag===3) list.push({name:label(),children:items()});
      else if (tag===2) list.push(null);
      else if (tag===1) {
        const flags=bytes[at++], id=view.getUint32(at,true);
        at+=4;
        list.push({name:label(),id,enabled:flags&1,checked:flags&2});
        if (flags&4) at+=6;
      } else throw Error('Unknown menu format');
    }
    return list;
  }
  return items();
}

let dismissMenu;
function popup(ptr,len,x,y,file) {
  const tree=readMenu(ptr,len);
  const rect=canvas.getBoundingClientRect();
  const layer=document.createElement('div');
  layer.className='backdrop';
  document.body.append(layer);
  return new Promise(resolve=>{
    function finish(id=0) {
      dismissMenu=null;
      layer.remove();
      canvas.focus();
      last=0;
      resolve(id);
    }
    dismissMenu=finish;
    layer.onpointerdown=e=>{if(e.target===layer) finish()};
    layer.oncontextmenu=e=>e.preventDefault();
    layer.onkeydown=e=>{if(e.key==='Escape') finish()};
    function show(items,left,top,depth,owner) {
      const menu=document.createElement('div');
      menu.className='menu';
      menu.setAttribute('role','menu');
      layer.append(menu);
      for (const item of items) {
        if (!item) { menu.append(document.createElement('hr')); continue; }
        const button=document.createElement('button');
        button.setAttribute('role','menuitem');
        button.textContent=(item.checked?'✓  ':'')+item.name;
        button.disabled=!item.children && !item.enabled;
        if (item.children) button.className='more';
        const expand=()=>{
          while (layer.children.length>depth+1) layer.lastChild.remove();
          for (const other of menu.children) other.classList.remove('chosen');
          if (!item.children) return;
          button.classList.add('chosen');
          const r=button.getBoundingClientRect();
          show(item.children,r.right,r.top-4,depth+1,r);
        };
        button.onpointerenter=expand;
        button.onclick=()=>item.children?expand():finish(item.id);
        menu.append(button);
      }
      if(owner && left+menu.offsetWidth>innerWidth) left=owner.left-menu.offsetWidth;
      menu.style.left=Math.max(2,Math.min(left,innerWidth-menu.offsetWidth-2))+'px';
      menu.style.top=Math.max(2,Math.min(top,innerHeight-menu.offsetHeight-2))+'px';
      if (!depth) menu.querySelector('button:enabled')?.focus({preventScroll:true});
    }
    if(file===1) tree[0].children.push(null,{name:'Import Snapshot…',id:0xffffffff,enabled:true});
    show(file===1?tree[0].children:tree,rect.left+x*rect.width/width,rect.top+y*rect.height/height,0);
  });
}

let opened;
const folderPicker=document.querySelector('#folder');
let projectFiles;
function openFolder(name,read) {
  if(!confirm('Open '+name+'? Unsaved edits in the current project will be lost.')) return;
  projectFiles=read;
  events.push([16]);
}
folderPicker.onchange=()=>{
  const files=new Map();
  let name;
  for (const file of folderPicker.files) {
    const [root,...parts]=file.webkitRelativePath.split('/');
    name=root;
    const path=parts.join('/');
    if (path==='project.heme' || parts[0]==='Scenes' || parts[0]==='Resources') files.set(path,file);
  }
  folderPicker.value='';
  if(!files.has('project.heme')) { alert('Select the folder containing project.heme.'); return; }
  openFolder(name,path=>files.get(path));
};
async function chooseFolder() {
  if(!window.showDirectoryPicker) { folderPicker.click(); return; }
  try {
    const root=await window.showDirectoryPicker({mode:'read'});
    const read=async path=>{
      const parts=path.split('/');
      const name=parts.pop();
      let dir=root;
      for(const part of parts) dir=await dir.getDirectoryHandle(part);
      return (await dir.getFileHandle(name)).getFile();
    };
    await read('project.heme');
    openFolder(root.name,read);
  } catch(error) {
    if(error.name==='AbortError') return;
    if(error.name==='SecurityError') { folderPicker.click(); return; }
    alert(error.name==='NotFoundError'?'Select the folder containing project.heme.':error.message);
  }
}
async function folderFile(ptr,len) {
  const path=decoder.decode(new Uint8Array(engine.memory.buffer,ptr,len));
  try {
    const file=await projectFiles(path);
    opened=new Uint8Array(await file.arrayBuffer());
    return opened.length;
  } catch(error) {
    opened=null;
    console.warn('Cannot read '+path,error);
    return 0;
  }
}
const picker=document.querySelector('#snapshot');
picker.onchange=async()=>{
  const file=picker.files[0];
  if(!file) return;
  picker.value='';
  if(!confirm('Replace the current project with '+file.name+'? Unsaved edits will be lost.')) return;
  opened=new Uint8Array(await file.arrayBuffer());
  events.push([12]);
};
function requestFile(action) {
  if(action===1) chooseFolder();
  if(action===3) picker.click();
  if(action===2 && confirm('Start a new project? Unsaved edits will be lost.')) events.push([14]);
}
function saveFile(ptr,len) {
  const blob=new Blob([new Uint8Array(engine.memory.buffer,ptr,len)],{type:'application/json'});
  const link=document.createElement('a');
  link.href=URL.createObjectURL(blob);
  link.download='Project.heme.json';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
