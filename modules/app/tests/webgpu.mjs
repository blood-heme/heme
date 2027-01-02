import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const js = readFileSync("modules/app/hosts/webgpu.js", "utf8");
const pipeline={getBindGroupLayout(){}};
const passes=[];
const device={
  queue:{writeBuffer(){},submit(){}},lost:new Promise(()=>{}),addEventListener(){},
  createBindGroupLayout:x=>x,createPipelineLayout:x=>x,
  createComputePipeline:()=>pipeline,
  createRenderPipelineAsync:()=>pipeline,createRenderPipeline:()=>pipeline,createShaderModule:x=>x,
  createBuffer:spec=>({...spec,destroy(){}}),
  createTexture:({size:[width,height]})=>({width,height,createView(){return this},destroy(){}}),
  createBindGroup:({entries})=>entries[2].resource,
  createCommandEncoder:()=>({finish(){},beginComputePass(){
    return {setPipeline(){},setBindGroup(){},dispatchWorkgroups(x,y){passes.push({x,y})},end(){}};
  },beginRenderPass({colorAttachments:[{view}]}) {
    return {setPipeline(){},setBindGroup(i,input){assert.notEqual(input,view);this.input=input},
      draw(n,count,first=0,start=0){passes.push({view,input:this.input,start,count})},end(){}};
  }})
};
const navigator={gpu:{requestAdapter:()=>({requestDevice:()=>device}),getPreferredCanvasFormat:()=>"bgra8unorm"}};
const webGPU=Function("navigator","GPUTextureUsage","GPUBufferUsage","GPUShaderStage",js+";return webGPU")(navigator,{},{},{VERTEX:1,FRAGMENT:2});
const target=device.createTexture({size:[20,10]});
const draw=await webGPU({getContext:()=>({configure(){},getCurrentTexture:()=>target})},1024,new Uint32Array(1),assert.fail);
for (const count of [1,2,3,8,1]) {
  passes.length=0;
  const words=new Uint32Array(4+12*count);
  words.set([20,10,0xff000000,count]);
  for(let i=0;i<count;i++) words.set([0,0,0x3f800000,i?2:0,i?0:1,0,0,20,10,0xffffffff,0,255],4+i*12);
  draw(words);
  assert.equal(passes.length,count);
  assert.equal(passes[0].view.width,count>1?40:20);
  assert.equal(passes.at(-1).view,target);
  for(let j=1;j<count;j++){
    assert.equal(passes[j].input,passes[j-1].view);
    assert.equal(passes[j].start,j);
  }
}
console.log("WebGPU pass order and attachments passed");

passes.length=0;
const stream=new Uint32Array([20,10,0,1,0,0,0x3f800000,0,1,0,0,1,1,0xffffffff,0,1279,
  0,16,1,1,0xff0000ff,1,0,0,0x3f800000,0,1,0,0,1,1,0xffffffff,0,1279,16,0x48455254]);
draw(stream);
assert.equal(passes[0].view.width,1);
assert.deepEqual(passes[1],{x:1,y:1});
assert.equal(passes[2].view,target);
stream[16]=1;
assert.throws(()=>draw(stream),RangeError);
console.log("WebGPU render texture order and atlas bounds passed");

// Display pixels change independently of the stage and atlas pass sizes.
let resize, disconnected=false;
class Observer {
  constructor(fn){resize=fn}
  observe(){}
  disconnect(){disconnected=true}
}
const screen={width:20,height:10,getBoundingClientRect:()=>({width:32,height:16}),
  getContext:()=>({configure(){},unconfigure(){},getCurrentTexture:()=>screen}),createView(){return this}};
device.limits={maxTextureDimension2D:8192};
device.destroy=()=>{};
device.queue.onSubmittedWorkDone=()=>Promise.resolve();
const factory=Function("navigator","GPUTextureUsage","GPUBufferUsage","GPUShaderStage",
  "ResizeObserver","devicePixelRatio",js+";return webGPU")(navigator,{},{},{},Observer,3);
const frames=[];
const responsive=await factory(screen,1024,new Uint32Array(1),assert.fail,'opaque',
  {displayResolution:true,onFrame:(_,w,h)=>frames.push([w,h])});
const chain=new Uint32Array([20,10,0,2,
  0,0,0x3f800000,0,1,0,0,20,10,0xffffffff,0,255,
  0,0,0x3f800000,1,0,0,0,20,10,0xffffffff,0,255]);
passes.length=0;
responsive(chain);
assert.equal(passes[0].view.width,96);
assert.equal(passes[0].view.height,48);
assert.equal(passes[1].view,screen);
resize([{contentRect:{width:4,height:2}}]);
chain[19]=2;
responsive(chain);
assert.equal(passes[2].view.width,24);
assert.equal(screen.width,12);
stream[16]=0;
responsive(stream);
assert.equal(passes[4].view.width,1);
await Promise.resolve();
assert.deepEqual(frames,[[96,48],[12,6],[12,6]]);
responsive.dispose();
assert.ok(disconnected);
console.log('Display resolution, post effects, render targets and frame callbacks passed');
