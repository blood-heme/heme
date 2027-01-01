// GPU scene and sprite draws. The storage buffers match src/runtime/draw_list.blood.
async function webGPU(canvas, capacity, pixels, fallback, alphaMode = 'opaque') {
  const adapter = await navigator.gpu?.requestAdapter();
  if (!adapter) return null;
  const device = await adapter.requestDevice();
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
    fn field(b: u32, v: vec3f) -> f32 {
      let kind = words[b+10u];
      if (kind == 4u) { return length(v) - 1.0; }
      let y = v.y*param(b+5u)-v.z*param(b+4u);
      let z = v.y*param(b+4u)+v.z*param(b+5u);
      let p = abs(vec2f(v.x*param(b+7u)-z*param(b+6u),v.x*param(b+6u)+z*param(b+7u)));
      let side = max(p.x,p.y);
      if (kind == 5u) { return max(side,abs(y)) - 0.70; }
      if (kind == 8u) { return length(vec2f(length(p) - 0.71,y)) - 0.29; }
      var base = side;
      if (kind == 6u) { base = max(side,(p.x+p.y)*0.70710678); }
      return max(y - 0.8,(base - 0.45*(y+1.0))*0.91);
    }
    fn meshUV(b: u32, v: vec3f) -> vec2f {
      let kind = words[b+10u];
      let y = v.y*param(b+5u)-v.z*param(b+4u);
      let w = v.y*param(b+4u)+v.z*param(b+5u);
      let x = v.x*param(b+7u)-w*param(b+6u);
      let z = v.x*param(b+6u)+w*param(b+7u);
      let r = length(vec2f(x,z));
      let turn = 0.15915494309;
      var u = 0.5;
      if (r > 0.000001) { u += atan2(x,z)*turn; }
      if (kind == 4u) { return vec2f(u,0.5+atan2(y,r)*turn*2.0); }
      if (kind == 8u) { return vec2f(u,0.5+atan2(y,r - 0.71)*turn); }
      if (kind == 5u) {
        if (abs(y) >= max(abs(x),abs(z))) { return vec2f(0.5)+vec2f(x,z)/1.4; }
        var side = x*sign(z);
        if (abs(x) > abs(z)) { side = -z*sign(x); }
        return vec2f(0.5)+vec2f(side,y)/1.4;
      }
      if (y >= 0.799) { return vec2f(0.5)+vec2f(x,z)/1.62; }
      return vec2f(u,(y+1.0)/1.8);
    }
    // Private state belongs to a single fragment invocation.
    var<private> hemeDraw: u32;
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
    fn solids(pixel: vec2f) -> vec4f {
      var nearest = -1e30;
      var hit = 0u;
      var point = vec3f(0.0);
      let end = 4u+12u*words[3];
      let halfSize = vec2f(f32(words[0]),f32(words[1]))*0.5;
      let offset = pixel-halfSize;
      var eye = vec3f(halfSize,1e30);
      var slope = vec2f(0.0);
      var plane = pixel;
      if (words[14] == 10u) {
        eye = center3(4u);
        let focal = param(7u);
        if (focal > 0.0) {
          slope = offset/focal;
          plane = eye.xy;
        } else { plane = eye.xy+offset/param(8u); }
      }
      let dz = 1.0/sqrt(1.0+dot(slope,slope));
      for (var b = 4u; b < end; b += 12u) {
        let kind = words[b+10u];
        if (kind < 4u) { break; }
        if (kind >= 9u) { continue; }
        let size = param(b+3u);
        let center = center3(b);
        let xy = (plane-center.xy+slope*(eye.z-center.z))/size;
        if (any(abs(xy)>vec2f(1.4)+abs(slope)*1.4)) { continue; }
        var z = min(1.4,(eye.z-center.z)/size);
        for (var j = 0; j < 72 && z >= -1.4; j++) {
          let q = vec3f(xy-slope*z,z);
          let d = field(b,q);
          if (d < 0.001) {
            let depth = param(b+2u)+z*size;
            if (depth > nearest) { nearest = depth; hit = b; point = q; }
            break;
          }
          z -= d*dz;
        }
      }
      if (hit == 0u) { return vec4f(0.0); }
      let e = vec3f(0.002,0.0,0.0);
      let n = normalize(vec3f(field(hit,point+e)-field(hit,point-e),
        field(hit,point+e.yxz)-field(hit,point-e.yxz),
        field(hit,point+e.yzx)-field(hit,point-e.yzx)));
      var rgb = vec3f(0.15);
      var lit = false;
      for (var b = 4u; b < end; b += 12u) {
        if (words[b+10u] != 9u) { continue; }
        lit = true;
        let delta = center3(b)-vec3f(plane+slope*(eye.z-nearest),nearest);
        let dist = max(dot(delta,delta),0.001);
        let power = max(dot(n,delta)/sqrt(dist),0.0)*param(b+3u)/(1.0+dist/250000.0);
        rgb += power*unpack4x8unorm(words[b+9u]).rgb;
      }
      if (!lit) { rgb += vec3f(0.85*max(dot(n,normalize(vec3f(-0.5,-0.7,1.0))),0.0)); }
      let image = samplerImage(hit,0u);
      var color = vec4f(min(rgb,vec3f(1.0)),1.0);
      if (image != 0u) {
        let uv = clamp(meshUV(hit,point),vec2f(0.0),vec2f(1.0));
        let size = vec2u(words[image],words[image+1u]);
        let xy = min(vec2u(uv*vec2f(size)),size-vec2u(1u));
        color *= unpack4x8unorm(texels[words[image+2u]+xy.y*size.x+xy.x]);
      }
      return paint(color,hit,words[hit+8u]&255u,meshUV(hit,point));
    }
    @vertex fn vertex(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Vertex {
      let b = 4u + i*12u;
      let corner = vec2f(f32(v & 1u), f32(v >> 1u));
      if (words[b+10u] >= 4u) { return Vertex(vec4f(corner*2.0-vec2f(1.0),0.0,1.0),b,corner); }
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
        if (textureDimensions(previous).x > words[0]) {
          let a = xy*2u;
          c = (textureLoad(previous,a,0)+textureLoad(previous,a+vec2u(1u,0u),0)
             + textureLoad(previous,a+vec2u(0u,1u),0)+textureLoad(previous,a+vec2u(1u,1u),0))*0.25;
        }
        return paint(straight(c),b,words[b+10u],in.position.xy/extent(b));
      }
      let last = 4u + (words[3] - 1u)*12u;
      let scale = select(1.0,f32(words[last+3u]),words[last+10u]<4u && words[last+4u]==0u && words[last+7u]>0u);
      let pixel = in.position.xy / scale;
      if (words[b+10u] >= 4u) { return solids(pixel); }
      let uv = floor(select((pixel-origin(b))/bitcast<f32>(words[b+2u]),in.local*extent(b),(words[b+11u]&0x40000000u)!=0u));
      if (any(uv < vec2f(0.0)) || any(uv >= extent(b))) { discard; }
      if ((words[b+11u]&0x20000000u)!=0u) {
        let table = words[5u+12u*words[3]+(b - 4u)/12u];
        let m = table - 8u;
        let span = vec2f(f32(words[m]),f32(words[m+1u]));
        let tile = vec2f(param(m+2u),param(m+3u));
        let local = uv+0.5;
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
      return paint(color,b,words[b+10u],(uv+0.5)/extent(b));
    }
  `;
  const descriptor = module => ({
    layout: 'auto', vertex: { module, entryPoint: 'vertex' },
    fragment: { module, entryPoint: 'fragment', targets: [{ format, blend: {
      color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' },
      alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }
    } }] }, primitive: { topology: 'triangle-strip' }
  });
  const builtin = await device.createRenderPipelineAsync(descriptor(device.createShaderModule({code: baseSource})));
  let pipeline = builtin, lastKey = '';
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
  const bind = (input = dummy) => device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [
    { binding: 0, resource: { buffer: commands } }, { binding: 1, resource: { buffer: atlas } }, { binding: 2, resource: input }
  ] });
  let group = bind();
  const context = canvas.getContext('webgpu');
  context.configure({ device, format, alphaMode });
  device.lost.then(info => fallback(info.message));
  device.addEventListener('uncapturederror', event => fallback(event.error.message));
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
      pipeline = key ? device.createRenderPipeline(descriptor(device.createShaderModule({
        code: hemeShaderSource(baseSource, shaders)
      }))) : builtin;
      group = bind();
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
    const factor = scene < count ? words[7+scene*12] : 1;
    let input = dummy;
    for (let step = 0; step <= count-scene; ++step) {
      const scale = step ? 1 : factor;
      const view = step === count-scene ? (output ?? context.getCurrentTexture()).createView()
        : surface(scale > 1 ? 3 : 1+step%2, words[0]*scale, words[1]*scale).createView();
      const pass = encoder.beginRenderPass({ colorAttachments: [{
        view, loadOp: 'clear', storeOp: 'store',
        clearValue: step ? [0,0,0,0] : [(clear&255)*alpha/255, ((clear>>>8)&255)*alpha/255, ((clear>>>16)&255)*alpha/255, alpha]
      }] });
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, step ? bind(input) : group);
      if (step) pass.draw(4,1,0,scene+step-1);
      else {
        if (objects) pass.draw(4, 1);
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
    device.queue.submit([encoder.finish()]);
  };
  draw.dispose = () => { context.unconfigure(); device.destroy(); };
  return draw;
}

// Naga emits a canonical WGSL signature. Each function gets a resource-local name.
function hemeShaderSource(base, shaders) {
  let functions = '', calls = '', vertices = '';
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
    functions += source.replace('fn shade(', 'fn hemeShade'+id+'(').replace(/\bdeform\(/g,'hemeDeform'+id+'(')+'\n';
    calls += 'if (words[p]=='+id+'u && words[p+1u]=='+offset+'u) { return hemeShade'+id+'('+args.join(',')+')*unpack4x8unorm(words[b+9u]); }\n';
  }
  const vertex = vertices && `
    if (words[b+4u] != 0u && (words[b+11u]&0x40000000u) != 0u) {
      let table = words[5u+12u*words[3]+(b-4u)/12u];
      let p = table+1u+3u*words[table];
      ${vertices}
    }`;
  return functions + base.replace('// VERTEX_CALLS',vertex).replace('// CUSTOM_CALLS', `
    if ((words[b+11u] & 0x40000000u) != 0u) {
      let table = words[5u+12u*words[3]+(b - 4u)/12u];
      let p = table+1u+3u*words[table];
      hemeDraw = b;
      ${calls}
    }`);
}
