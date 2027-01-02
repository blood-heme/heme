// GPU scene and sprite draws. The storage buffers match src/runtime/draw_list.blood.
async function webGPU(canvas, capacity, pixels, fallback, alphaMode = 'opaque', {displayResolution = false, onFrame} = {}) {
  const adapter = await navigator.gpu?.requestAdapter();
  if (!adapter) return null;
  const timing = adapter.features?.has('timestamp-query');
  const device = await adapter.requestDevice(timing ? {requiredFeatures:['timestamp-query']} : {});
  const format = navigator.gpu.getPreferredCanvasFormat();
  const baseSource = `
    @group(0) @binding(0) var<storage, read> words: array<u32>;
    @group(0) @binding(1) var<storage, read> texels: array<u32>;
    @group(0) @binding(2) var previous: texture_2d<f32>;
    fn straight(c: vec4f) -> vec4f {
      if (c.a > 0.0) { return vec4f(c.rgb / c.a, c.a); }
      return c;
    }
    struct Vertex {
      @builtin(position) position: vec4f,
      @location(0) @interpolate(flat) base: u32,
      @location(1) local: vec2f,
    }
    fn origin(b: u32) -> vec2f {
      return vec2f(bitcast<f32>(words[b]), bitcast<f32>(words[b+1u]));
    }
    fn extent(b: u32) -> vec2f {
      return vec2f(f32(words[b+7u]), f32(words[b+8u]));
    }
    var<private> hemeObjectCoord: vec2f;
    fn objectUV() -> vec2f { return hemeObjectCoord; }
    fn paint(color: vec4f, b: u32, mode: u32, uv: vec2f) -> vec4f {
      hemeObjectCoord = uv;
      return paintUV(color,b,mode,uv);
    }
    fn paintUV(color: vec4f, b: u32, mode: u32, uv: vec2f) -> vec4f {
      // CUSTOM_CALLS
      var effect = color.rgb;
      switch mode {
        case 1u: { effect = vec3f(floor(dot(color.rgb*255.0,vec3f(54.0,183.0,19.0))/256.0+0.5)/255.0); }
        case 2u: { effect = vec3f(1.0)-color.rgb; }
        case 3u: {
          let steps = f32(max(2u,(words[b+11u]&0x1fffffffu)>>8u) - 1u);
          effect = round(color.rgb*steps)/steps;
        }
        default: {}
      }
      let strength = f32(words[b+11u]&255u)/255.0;
      return vec4f(mix(color.rgb,effect,strength),color.a)*unpack4x8unorm(words[b+9u]);
    }
    fn param(b: u32) -> f32 { return bitcast<f32>(words[b]); }
    fn center3(b: u32) -> vec3f { return vec3f(origin(b),param(b+2u)); }
    // Private state belongs to a single fragment invocation.
    var<private> hemeDraw: u32;
    fn sampleSize(slot: u32) -> vec2f {
      if (slot == 0u && words[hemeDraw+10u] < 4u && words[hemeDraw+4u] == 0u) {
        return vec2f(textureDimensions(previous));
      }
      let image = samplerImage(hemeDraw, slot);
      if (image == 0u) { return vec2f(0.0); }
      return vec2f(f32(words[image]),f32(words[image+1u]));
    }
    fn sampleSlot(slot: u32, coord: vec2f) -> vec4f {
      if (slot == 0u && words[hemeDraw+10u] < 4u && words[hemeDraw+4u] == 0u) {
        let size = textureDimensions(previous);
        let xy = min(vec2u(clamp(coord,vec2f(0.0),vec2f(1.0))*vec2f(size)),size - 1u);
        return straight(textureLoad(previous,xy,0));
      }
      let image = samplerImage(hemeDraw, slot);
      if (image == 0u) { return vec4f(0.0); }
      let size = vec2u(words[image], words[image+1u]);
      let xy = min(vec2u(clamp(coord,vec2f(0.0),vec2f(1.0))*vec2f(size)),size-vec2u(1u));
      return unpack4x8unorm(texels[words[image+2u]+xy.y*size.x+xy.x]);
    }
    fn samplerImage(b: u32, slot: u32) -> u32 {
      if ((words[b+11u]&0x80000000u) == 0u) { return 0u; }
      let table = words[5u+12u*words[3]+(b - 4u)/12u];
      if (slot >= words[table]) { return 0u; }
      let image = table+1u+3u*slot;
      return select(0u,image,words[image] != 0u && words[image+1u] != 0u);
    }
    // Triangle-list corners on one face of the procedural mesh.
    struct Geometry { p: vec3f, n: vec3f, uv: vec2f }
    fn geometry(kind: u32, v: u32) -> Geometry {
      let face = v / 6u;
      let k = v % 6u;
      let u = select(0.0,1.0,k == 1u || k == 4u || k == 5u);
      let h = select(0.0,1.0,k == 2u || k == 3u || k == 5u);
      let st = vec2f(u,h);
      let turn = 6.28318530718;
      if (kind == 5u) {
        let a = (u-0.5)*1.4;
        let c = (h-0.5)*1.4;
        let s = select(1.0,-1.0,(face & 1u) == 1u);
        if (face < 2u) { return Geometry(vec3f(s*a,c,s*0.7),vec3f(0.0,0.0,s),st); }
        if (face < 4u) { return Geometry(vec3f(s*0.7,c,-s*a),vec3f(s,0.0,0.0),st); }
        return Geometry(vec3f(a,s*0.7,c),vec3f(0.0,s,0.0),st);
      }
      if (kind == 6u || kind == 7u) {
        let sides = select(4u,8u,kind == 6u);
        let bottom = face >= sides;
        let arc = turn/f32(sides);
        let mid = arc*f32(face % sides);
        let a = mid+(u-0.5)*arc;
        let xz = vec2f(sin(a),cos(a))*(0.81*h/cos(arc*0.5));
        if (bottom) { return Geometry(vec3f(xz.x,0.8,xz.y),vec3f(0.0,1.0,0.0),0.5+xz/1.62); }
        let n = normalize(vec3f(sin(mid),-0.45,cos(mid)));
        return Geometry(vec3f(xz.x,h*1.8-1.0,xz.y),n,vec2f(0.5+a/turn,h));
      }
      let cols = select(32u,40u,kind == 11u);
      let longitude = (f32(face % cols)+u)/f32(cols);
      let a = (longitude-0.5)*turn;
      let ring = vec3f(sin(a),0.0,cos(a));
      let row = face / cols;
      if (kind == 11u) {
        if (row == 0u) { return Geometry(ring+vec3f(0.0,2.0*h-1.0,0.0),ring,vec2f(longitude,h)); }
        let axis = vec3f(0.0,select(-1.0,1.0,row == 2u),0.0);
        return Geometry(axis+ring*h,axis,0.5+ring.xz*h*0.5);
      }
      let latitude = (f32(row)+h)/16.0;
      let angle = (latitude-0.5)*turn*select(1.0,0.5,kind == 4u);
      let n = ring*cos(angle)+vec3f(0.0,sin(angle),0.0);
      let pos = select(ring*0.71+n*0.29,n,kind == 4u);
      return Geometry(pos,n,vec2f(longitude,latitude));
    }
    struct MeshOut {
      @builtin(position) clip: vec4f,
      @location(0) @interpolate(flat) base: u32,
      @location(1) uv: vec2f,
      @location(2) world: vec3f,
      @location(3) normal: vec3f,
    }
    fn rotateMesh(v: vec3f, b: u32) -> vec3f {
      let x = v.x*param(b+7u)+v.z*param(b+6u);
      let z = v.z*param(b+7u)-v.x*param(b+6u);
      return vec3f(x,v.y*param(b+5u)+z*param(b+4u),z*param(b+5u)-v.y*param(b+4u));
    }
    @vertex fn meshVS(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> MeshOut {
      let b = 4u + i*12u;
      let geo = geometry(words[b+10u],v);
      var local = geo.p;
      // MESH_CALLS
      let world = center3(b)+rotateMesh(local,b)*param(b+3u);
      let halfSize = vec2f(f32(words[0]),f32(words[1]))*0.5;
      var eye = vec3f(halfSize,1e30);
      var focal = 0.0;
      var zoom = 1.0;
      if (words[14] == 10u) {
        eye = center3(4u);
        focal = param(7u);
        zoom = param(8u);
      }
      let delta = eye.z-world.z;
      let screen = (world.xy-eye.xy)*vec2f(1.0,-1.0)/halfSize;
      // Orthographic depth is monotonic even without a finite camera.
      var clip = vec4f(screen*zoom,0.5-atan(world.z/4096.0)/3.14159265,1.0);
      if (focal > 0.0) { clip = vec4f(screen*focal,delta-0.1,delta); }
      else if (delta<0.0) { clip.z = -1.0; }
      // PROJECT_CALLS
      return MeshOut(clip,b,geo.uv,world,rotateMesh(geo.n,b));
    }
    struct PickOut {
      @location(0) color: vec4f,
      @location(1) point: vec4f,
      @location(2) detail: vec4u,
    }
    fn shadeMesh(in: MeshOut) -> PickOut {
      let b = in.base;
      let plane = cross(dpdx(in.world),dpdy(in.world));
      var n = normalize(in.normal);
      if ((words[b+11u]&0x40000000u)!=0u && dot(plane,plane)>0.00000001) { n = normalize(plane); }
      var rgb = vec3f(0.15);
      var lit = false;
      for (var j=4u; j<4u+words[3]*12u; j+=12u) {
        if (words[j+10u]<4u) { break; }
        if (words[j+10u]!=9u) { continue; }
        lit = true;
        let delta = center3(j)-in.world;
        let dist = max(dot(delta,delta),0.001);
        let power = max(dot(n,delta)/sqrt(dist),0.0)*param(j+3u)/(1.0+dist/250000.0);
        rgb += power*unpack4x8unorm(words[j+9u]).rgb;
      }
      if (!lit) { rgb += vec3f(0.85*max(dot(n,normalize(vec3f(-0.5,-0.7,1.0))),0.0)); }
      var color = vec4f(min(rgb,vec3f(1.0)),1.0);
      hemeDraw = b;
      if (samplerImage(b,0u)!=0u) { color *= sampleSlot(0u,in.uv); }
      let shaded = paint(color,b,words[b+8u]&255u,in.uv);
      if (shaded.a<=0.0) { discard; }
      let id = f32(words[b+8u] >> 8u);
      let detail = vec4u(round(saturate(vec4f(n.xy*0.5+0.5,in.uv))*65535.0));
      return PickOut(shaded,vec4f(in.world,select(id,-id,n.z<0.0)),detail);
    }
    @fragment fn meshFS(in: MeshOut) -> @location(0) vec4f { return shadeMesh(in).color; }
    @fragment fn pickFS(in: MeshOut) -> PickOut { return shadeMesh(in); }
    @vertex fn vertex(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Vertex {
      let b = 4u + i*12u;
      let corner = vec2f(f32(v & 1u), f32(v >> 1u));
      let size = vec2f(f32(words[0]), f32(words[1]));
      var position = origin(b) + corner*extent(b)*bitcast<f32>(words[b+2u]);
      // VERTEX_CALLS
      let p = position / size;
      return Vertex(vec4f(p.x*2.0 - 1.0, 1.0-p.y*2.0, 0.0, 1.0), b,corner);
    }
    @fragment fn fragment(in: Vertex) -> @location(0) vec4f {
      let b = in.base;
      if (words[b+10u] < 4u && words[b+4u] == 0u) {
        let xy = vec2u(in.position.xy);
        var c = textureLoad(previous,xy,0);
        // Only the first post pass resolves a supersampled scene.
        if (words[b+3u] == 2u && (b == 4u || words[b - 8u] != 0u || words[b - 2u] >= 4u)) {
          let a = xy*2u;
          c = (textureLoad(previous,a,0)+textureLoad(previous,a+vec2u(1u,0u),0)
             + textureLoad(previous,a+vec2u(0u,1u),0)+textureLoad(previous,a+vec2u(1u,1u),0))*0.25;
        }
        return paint(straight(c),b,words[b+10u],in.local);
      }
      let last = 4u + (words[3] - 1u)*12u;
      let scale = select(1.0,f32(words[last+3u]),words[last+10u]<4u && words[last+4u]==0u && words[last+7u]>0u);
      let pixel = origin(b)+in.local*extent(b)*bitcast<f32>(words[b+2u]);
      let uv = floor(select((pixel-origin(b))/bitcast<f32>(words[b+2u]),in.local*extent(b),(words[b+11u]&0x40000000u)!=0u));
      if (any(uv < vec2f(0.0)) || any(uv >= extent(b))) { discard; }
      if ((words[b+11u]&0x20000000u)!=0u) {
        let table = words[5u+12u*words[3]+(b - 4u)/12u];
        let m = table - 8u;
        let span = vec2f(f32(words[m]),f32(words[m+1u]));
        let tile = vec2f(param(m+2u),param(m+3u));
        // Preserve subpixel UVs for procedural materials on high-DPI displays.
        let local = select(uv+0.5,in.local*extent(b),(words[b+11u]&0x40000000u)!=0u);
        let st = select(local/extent(b),fract(local/max(tile,vec2f(1.0))),tile>vec2f(0.0));
        hemeObjectCoord = (local+vec2f(f32(words[m+4u]),f32(words[m+5u])))/vec2f(f32(words[m+6u]),f32(words[m+7u]));
        var ink = vec4f(1.0);
        var coord = st;
        if (words[b+4u]!=0xfffffffdu) {
          let base = vec2u(words[b+5u],words[b+6u]);
          let xy = base+min(vec2u(st*span),vec2u(span) - vec2u(1u));
          ink = unpack4x8unorm(texels[words[b+3u]+xy.y*words[b+4u]+xy.x]);
          coord = (vec2f(base)+st*span)/vec2f(f32(words[b+4u]),f32(words[table+2u]));
        }
        return paintUV(ink,b,words[b+10u],coord);
      }
      if (words[b+4u] == 0xfffffffeu) {
        let pos = u32(uv.y)*words[b+7u]+u32(uv.x);
        let ink = unpack4x8unorm(words[b+9u]);
        let alpha = (words[words[b+3u]+pos/4u] >> (8u*(pos%4u))) & 255u;
        return vec4f(ink.rgb,ink.a*f32(alpha)/255.);
      }
      if (words[b+4u] == 0xffffffffu) {
        let row = u32(uv.y);
        let bit = (row%4u)*5u+4u - u32(uv.x);
        if (((words[b+5u+row/4u] >> bit)&1u)==0u) { discard; }
        return unpack4x8unorm(words[b+9u]);
      }
      let image = samplerImage(b,0u);
      let stride = select(words[b+4u],words[image],image != 0u);
      let offset = select(words[b+3u],words[image+2u],image != 0u);
      let at = offset + (words[b+6u]+u32(uv.y))*stride + words[b+5u]+u32(uv.x);
      let color = unpack4x8unorm(texels[at]);
      return paint(color,b,words[b+10u],select((uv+0.5)/extent(b),in.local,(words[b+11u]&0x40000000u)!=0u));
    }
  `;
  const bindings = device.createBindGroupLayout({entries: [
    {binding:0,visibility:GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,buffer:{type:'read-only-storage'}},
    {binding:1,visibility:GPUShaderStage.FRAGMENT,buffer:{type:'read-only-storage'}},
    {binding:2,visibility:GPUShaderStage.FRAGMENT,texture:{}}
  ]});
  const layout = device.createPipelineLayout({bindGroupLayouts:[bindings]});
  const descriptor = (module, mesh = false, picking = false) => ({
    layout, vertex: { module, entryPoint: mesh ? 'meshVS' : 'vertex' },
    fragment: { module, entryPoint: picking ? 'pickFS' : mesh ? 'meshFS' : 'fragment', targets: [{ format, blend: {
      color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' },
      alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }
    } }, ...(picking ? [{format:'rgba32float'},{format:'rgba16uint'}] : [])] }, primitive: { topology: mesh ? 'triangle-list' : 'triangle-strip' },
    depthStencil: mesh ? {format:'depth32float', depthWriteEnabled:true, depthCompare:'less'} : undefined
  });
  const builtinModule = device.createShaderModule({code:baseSource});
  const builtin = await device.createRenderPipelineAsync(descriptor(builtinModule));
  let activeModule = builtinModule, pipeline = builtin, meshPipeline, pickPipeline, points, details, readback, depth, lastKey = '';
  // Six vertices per quad. Pyramids and end caps collapse the fourth corner.
  const vertexCounts = {4:32*16*6,5:36,6:8*12,7:4*12,8:32*16*6,11:40*18};
  const storage = size => device.createBuffer({ size, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  let commands = storage(capacity * 4);
  let atlas = storage(Math.max(4,pixels.byteLength));
  device.queue.writeBuffer(atlas, 0, pixels);
  const scratch = [];
  const surface = (slot, width, height) => {
    const old = scratch[slot];
    if (old?.width === width && old.height === height) return old;
    old?.destroy();
    return scratch[slot] = device.createTexture({size:[width,height], format,
      usage:GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT});
  };
  const dummy = surface(0,1,1).createView();
  const bind = (input = dummy) => device.createBindGroup({ layout: bindings, entries: [
    { binding: 0, resource: { buffer: commands } }, { binding: 1, resource: { buffer: atlas } }, { binding: 2, resource: input }
  ] });
  let group = bind();
  const context = canvas.getContext('webgpu');
  context.configure({ device, format, alphaMode });
  device.lost.then(info => fallback(info.message));
  device.addEventListener('uncapturederror', event => fallback(event.error.message));
  let observer, box, disposed = false, ratio = displayResolution ? 1 : 0;
  let stats, clock, queries, resolve, times, reading = false;
  function observeSize() {
    box = canvas.getBoundingClientRect();
    observer = new ResizeObserver(([entry]) => { box = entry.contentRect; });
    observer.observe(canvas);
  }
  if (displayResolution) observeSize();
  // Players upload once. Editors can replace the atlas after resource edits.
  let store, destination;
  const draw = (words, pixels, output = null, offset = 0) => {
    if (pixels?.byteLength) {
      if (pixels.byteLength > atlas.size) {
        atlas.destroy();
        atlas = storage(pixels.byteLength);
        group = bind();
      }
      device.queue.writeBuffer(atlas, 0, pixels);
    }
    const end = words.length-2, start = words[end];
    if (!output && words[end+1] === 0x48455254 && start >= 4+12*words[3] && start <= end-6) {
      for (let i=start; i<end;) {
        const base=words[i++], size=words[i++], w=words[i], h=words[i+1];
        if (!w || !h || w>16384 || h>16384 || w*h>16777216 || size<4 || size>end-i || base+w*h>atlas.size/4)
          throw new RangeError('Invalid render texture pass');
        draw(words.subarray(i,i+size),null,surface(4,w,h),base);
        i+=size;
      }
      words=words.subarray(0,start);
    }
    const count = words[3], clear = words[2], alpha = (clear >>> 24) / 255;
    const records = 4+count*12;
    let length = records;
    for (let b = 4; b < records; b += 12) {
      if (words[b+11] & 0x80000000) { length = words[records]; break; }
    }
    if (length > words.length || length < records) throw Error('Incomplete HEME sampler table');
    const shaders = new Map();
    for (let b = 4; b < records; b += 12) {
      if (words[b+10]<4 && (words[b+11]&0x20000000)) {
        const t=words[records+1+(b-4)/12];
        if (!(words[b+11]&0x80000000) || !(t>=records+count+9 && t<length) ||
            !words[t-8] || !words[t-7] || !words[t-2] || !words[t-1] ||
            (words[b+4]!==0xfffffffd && (!words[t] || words[b+4]!==words[t+1] || words[b+3]!==words[t+3] ||
            words[b+5]+words[t-8]>words[t+1] || words[b+6]+words[t-7]>words[t+2] ||
            words[t+3]+words[t+1]*words[t+2]>atlas.size/4))) throw RangeError('Invalid patch');
      }
      if (words[b+4]===0xfffffffe && words[b+10]===0) {
        const pixels=words[b+7]*words[b+8], end=words[b+3]+Math.ceil(pixels/4);
        if (!pixels || pixels>4194304 || words[b+3]<records || end>words.length || words[b+11])
          throw RangeError('Invalid glyph data');
        length=Math.max(length,end);
        continue;
      }
      if (!(words[b+11] & 0x40000000)) continue;
      const table = words[records+1+(b - 4)/12];
      const p = table+1+3*words[table], id = words[p];
      if (shaders.has(id)) continue;
      const start = p+3+words[p+1], end = start+words[start - 1];
      if (!(end <= length)) throw Error('Incomplete WGSL');
      shaders.set(id, new TextDecoder().decode(Uint8Array.from(words.subarray(start,end))));
    }
    const key = shaders.size ? JSON.stringify([...shaders]) : '';
    if (key !== lastKey) {
      activeModule = key ? device.createShaderModule({code: hemeShaderSource(baseSource,shaders)}) : builtinModule;
      pipeline = key ? device.createRenderPipeline(descriptor(activeModule)) : builtin;
      meshPipeline = pickPipeline = null;
      lastKey = key;
    }
    if (length*4 > commands.size) {
      commands.destroy();
      commands = storage(length*4);
      group = bind();
    }
    device.queue.writeBuffer(commands, 0, words.subarray(0, length));
    const encoder = device.createCommandEncoder();
    let objects = 0, scene = count;
    while (objects < count && words[14+objects*12] >= 4) objects++;
    while (scene > objects && !words[8+(scene-1)*12] && words[11+(scene-1)*12]) scene--;
    let picking = false;
    if (!output) {
      for (let j=0; j<objects; ++j) {
        if (vertexCounts[words[14+j*12]] && (words[12+j*12]>>>8)) picking=true;
      }
      draw.pickScale=0;
    }
    const factor = scene < count ? words[7+scene*12] : 1;
    // Scene coordinates and offscreen render textures stay in project units.
    // Resize the display pass and its attachments together, without remounting.
    let rasterWidth = words[0], rasterHeight = words[1];
    if (!output && ratio && box?.width && box.height) {
      const density = ratio * Math.min(box.width / words[0],box.height / words[1]) * devicePixelRatio;
      const limit = Math.floor(device.limits.maxTextureDimension2D / factor);
      const scale = Math.min(density,limit / Math.max(words[0],words[1]));
      rasterWidth = Math.max(1,Math.round(words[0]*scale));
      rasterHeight = Math.max(1,Math.round(words[1]*scale));
      if (canvas.width !== rasterWidth) canvas.width = rasterWidth;
      if (canvas.height !== rasterHeight) canvas.height = rasterHeight;
    }
    const measure = !output && stats && timing && !reading;
    if (measure && !queries) {
      queries = device.createQuerySet({type:'timestamp',count:2});
      resolve = device.createBuffer({size:16,usage:GPUBufferUsage.QUERY_RESOLVE|GPUBufferUsage.COPY_SRC});
      times = device.createBuffer({size:16,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
    }
    let input = dummy;
    for (let step = 0; step <= count-scene; ++step) {
      const scale = step ? 1 : factor;
      const view = step === count-scene ? (output ?? context.getCurrentTexture()).createView()
        : surface(scale > 1 ? 3 : 1+step%2, rasterWidth*scale, rasterHeight*scale).createView();
      const attachment = {
        view, loadOp: 'clear', storeOp: 'store',
        clearValue: step ? [0,0,0,0] : [(clear&255)*alpha/255, ((clear>>>8)&255)*alpha/255, ((clear>>>16)&255)*alpha/255, alpha]
      };
      if (!step && objects) {
        meshPipeline ??= device.createRenderPipeline(descriptor(activeModule,true));
        const width = rasterWidth*scale, height = rasterHeight*scale;
        if (depth?.width!==width || depth?.height!==height) {
          depth?.destroy();
          depth = device.createTexture({size:[width,height],format:'depth32float',usage:GPUTextureUsage.RENDER_ATTACHMENT});
        }
        const targets = [attachment];
        if (picking) {
          pickPipeline ??= device.createRenderPipeline(descriptor(activeModule,true,true));
          if (points?.width!==width || points?.height!==height) {
            points?.destroy(); details?.destroy();
            const make = format => device.createTexture({size:[width,height],format,
              usage:GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC});
            points=make('rgba32float'); details=make('rgba16uint');
          }
          for (const texture of [points,details]) targets.push({view:texture.createView(),
            loadOp:'clear',clearValue:[0,0,0,0],storeOp:'store'});
          draw.pickScale=width/words[0];
          draw.pickScaleY=height/words[1];
        }
        const solids = encoder.beginRenderPass({colorAttachments:targets,
          timestampWrites:measure ? {querySet:queries,beginningOfPassWriteIndex:0,
            endOfPassWriteIndex:objects===count ? 1 : undefined} : undefined, depthStencilAttachment:{
          view:depth.createView(),depthLoadOp:'clear',depthClearValue:1,depthStoreOp:'discard'
        }});
        solids.setPipeline(picking ? pickPipeline : meshPipeline);
        solids.setBindGroup(0,group);
        for (let j=0; j<objects; ++j) {
          const vertices = vertexCounts[words[14+j*12]];
          if (vertices) solids.draw(vertices,1,0,j);
        }
        solids.end();
        attachment.loadOp = 'load';
        if (scene===objects) { input=view; continue; }
      }
      const first = !step && !objects, last = step===count-scene;
      const pass = encoder.beginRenderPass({colorAttachments:[attachment],
        timestampWrites:measure && (first || last) ? {querySet:queries,
          beginningOfPassWriteIndex:first ? 0 : undefined,endOfPassWriteIndex:last ? 1 : undefined} : undefined});
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, step ? bind(input) : group);
      if (step) pass.draw(4,1,0,scene+step-1);
      else {
        if (scene > objects) pass.draw(4, scene-objects, 0, objects);
      }
      pass.end();
      input = view;
    }
    if (output) {
      if (!store) {
        destination = storage(4);
        store = device.createComputePipeline({layout:'auto', compute:{entryPoint:'save',
          module:device.createShaderModule({code:`
            @group(0) @binding(0) var src: texture_2d<f32>;
            @group(0) @binding(1) var<storage,read_write> atlas: array<u32>;
            @group(0) @binding(2) var<storage,read> base: u32;
            @compute @workgroup_size(8,8)
            fn save(@builtin(global_invocation_id) id: vec3u) {
              let size = textureDimensions(src,0);
              if (any(id.xy >= size)) { return; }
              var c = textureLoad(src,vec2i(id.xy),0);
              if (c.a > 0.0) { c = vec4f(c.rgb/c.a,c.a); }
              atlas[base + id.y*size.x + id.x] = pack4x8unorm(c);
            }`})}});
      }
      device.queue.writeBuffer(destination,0,new Uint32Array([offset]));
      const pass=encoder.beginComputePass();
      pass.setPipeline(store);
      pass.setBindGroup(0,device.createBindGroup({layout:store.getBindGroupLayout(0),entries:[
        {binding:0,resource:input},{binding:1,resource:{buffer:atlas}},{binding:2,resource:{buffer:destination}}]}));
      pass.dispatchWorkgroups(Math.ceil(words[0]/8),Math.ceil(words[1]/8));
      pass.end();
    }
    if (measure) {
      encoder.resolveQuerySet(queries,0,2,resolve,0);
      encoder.copyBufferToBuffer(resolve,0,times,0,16);
    }
    device.queue.submit([encoder.finish()]);
    if ((stats || onFrame) && !output) {
      if (stats && (rasterWidth!==stats[3] || rasterHeight!==stats[4])) {
        stats.fill(0);
        stats[3]=rasterWidth; stats[4]=rasterHeight;
        clock = {frames:0,total:0,samples:0};
      }
      const sample = clock;
      if (measure) {
        reading = true;
        times.mapAsync(GPUMapMode.READ).then(() => {
          const [a,b] = new BigUint64Array(times.getMappedRange());
          times.unmap();
          if (b>a) { sample.total+=Number(b-a)/1e6; sample.samples++; }
        },()=>{}).finally(()=>{reading=false});
      }
      device.queue.onSubmittedWorkDone().then(() => {
        if (disposed) return;
        const now = performance.now();
        onFrame?.(now,rasterWidth,rasterHeight);
        if (!stats || clock!==sample) return;
        if (sample.start===undefined || now-sample.last>1500) {
          sample.start=now; sample.frames=sample.total=sample.samples=0;
        } else sample.frames++;
        sample.last=now;
        const elapsed=now-sample.start;
        if (elapsed>=1000) {
          stats[0]=sample.frames*1000/elapsed;
          stats[1]=elapsed/sample.frames;
          stats[2]=sample.samples ? sample.total/sample.samples : 0;
          sample.start=now; sample.frames=sample.total=sample.samples=0;
        }
      }, () => {}); // Device loss is handled by the fallback above.
    }
  };
  draw.configure = (scale,metrics) => {
    ratio = scale || (displayResolution ? 1 : 0);
    if (ratio && !observer) observeSize();
    if (!ratio && observer) {
      observer.disconnect(); observer=box=null;
      canvas.width=draw.logicalWidth; canvas.height=draw.logicalHeight;
    }
    if (stats!==metrics) {
      stats=metrics;
      clock={frames:0,total:0,samples:0};
      stats?.fill(0);
    }
  };
  draw.logicalWidth=canvas.width; draw.logicalHeight=canvas.height;
  draw.pick = async (x,y) => {
    const scale=draw.pickScale, scaleY=draw.pickScaleY;
    if (!scale || !(x>=0 && y>=0 && x*scale<points.width && y*scaleY<points.height)) return null;
    readback ??= device.createBuffer({size:24,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
    const encoder=device.createCommandEncoder();
    const origin=[Math.floor(x*scale),Math.floor(y*scaleY)];
    encoder.copyTextureToBuffer({texture:points,origin},{buffer:readback},[1,1]);
    encoder.copyTextureToBuffer({texture:details,origin},{buffer:readback,offset:16},[1,1]);
    device.queue.submit([encoder.finish()]);
    await readback.mapAsync(GPUMapMode.READ);
    const data=readback.getMappedRange();
    const result=[...new Float32Array(data,0,4),...Array.from(new Uint16Array(data,16,4),v=>v/65535)];
    readback.unmap();
    return result;
  };
  draw.dispose = () => { disposed=true; observer?.disconnect(); context.unconfigure(); device.destroy(); };
  return draw;
}

// Naga emits a canonical WGSL signature. Each function gets a resource-local name.
function hemeShaderSource(base, shaders) {
  let functions = '', calls = '', vertices = '', meshes = '', projections = '';
  for (const [id, source] of shaders) {
    const signature = /^\s*fn shade\(([^)]*)\)/.exec(source);
    if (!signature) throw Error('Invalid HEME shader signature');
    let offset = 0;
    const args = ['color', 'uv'];
    for (const arg of signature[1].split(',').slice(2)) {
      const type = arg.split(':')[1].trim();
      const width = type === 'f32' ? 1 : Number(/^vec([234])<f32>$/.exec(type)[1]);
      const values = Array.from({length:width}, () => 'bitcast<f32>(words[p+'+(2+offset++)+'u])');
      args.push(type+'('+values.join(',')+')');
    }
    if (source.includes('fn deform(')) {
      const params = ['position','corner',...args.slice(2)];
      vertices += 'if (words[p]=='+id+'u && words[p+1u]=='+offset+'u) { position = hemeDeform'+id+'('+params.join(',')+'); }\n';
    }
    const stage = (name, dest, fixed) => {
      if (!source.includes('fn '+name+'(')) return '';
      const params = [...fixed,...args.slice(2)].join(',');
      return 'if (words[p]=='+id+'u && words[p+1u]=='+offset+'u) { '+dest+' = '+name+id+'('+params+'); }\n';
    };
    meshes += stage('meshVertex','local',['geo.p','geo.n','geo.uv']);
    projections += stage('projectVertex','clip',['clip','geo.uv']);
    functions += source.replace('fn shade(', 'fn hemeShade'+id+'(')
      .replace('fn deform(', 'fn hemeDeform'+id+'(')
      .replace('fn meshVertex(', 'fn meshVertex'+id+'(')
      .replace('fn projectVertex(', 'fn projectVertex'+id+'(')+'\n';
    calls += 'if (words[p]=='+id+'u && words[p+1u]=='+offset+'u) { return hemeShade'+id+'('+args.join(',')+')*unpack4x8unorm(words[b+9u]); }\n';
  }
  const hook = (body,condition='') => body && `
    if (${condition}(words[b+11u]&0x40000000u) != 0u) {
      let table = words[5u+12u*words[3]+(b-4u)/12u];
      let p = table+1u+3u*words[table];
      ${body}
    }`;
  return functions + base.replace('// VERTEX_CALLS',hook(vertices,'words[b+4u] != 0u && '))
    .replace('// MESH_CALLS',hook(meshes)).replace('// PROJECT_CALLS',hook(projections))
    .replace('// CUSTOM_CALLS', `
    if ((words[b+11u] & 0x40000000u) != 0u) {
      let table = words[5u+12u*words[3]+(b - 4u)/12u];
      let p = table+1u+3u*words[table];
      hemeDraw = b;
      ${calls}
    }`);
}
