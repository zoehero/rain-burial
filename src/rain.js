// The curtain on the title screen is a separate alpha surface. Hardware WebGPU runs
// two interleaved sets of rain streaks; CPU fallback uses sparse line segments.
export const shader = /* wgsl */`
struct Time { size:vec2f,t:f32,opacity:f32 }
@group(0) @binding(0) var<uniform> u:Time;
@vertex fn vs(@builtin(vertex_index) idx:u32)->@builtin(position) vec4f {
 let coords = array<vec2f,3>(vec2f(-1,-1),vec2f(-1,3),vec2f(3,-1));
 return vec4f(coords[idx],0,1);
}
fn rand(v:vec2f)->f32 {
 let s=fract(vec3f(v.xyx)*vec3f(.1031,.1045,.1241));
 let q=s+dot(s,s.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
fn rain(p:vec2f, size:vec2f, t:f32)->f32{
 let id=floor(p.x/size.x);
 let st=vec2f(p.x,p.y-t*(.72+.41*rand(vec2f(id,1.))))/size;
 let k=floor(st);
 let uv=fract(st);
 let d=abs(uv.x-rand(k)*.86-.07);
 let mask=1.-smoothstep(0.,1.3/size.x,d);
 return mask*smoothstep(.05,.15,uv.y)*(1.-smoothstep(.15,.18,uv.y))*rand(k.yx+5.);
}
// Water beads on the outer lens. The wetness of the camera controls the
// number of nucleation sites. A droplet hangs before rolling down the glass.
fn bead(p:vec2f, density:f32, t:f32)->vec4f{
 let cell=floor(p);
 let seed=rand(cell);
 let life=fract(seed*5.71+t*(.07+.12*seed));
 let slide=pow(life,6.);
 let r=.017+.062*rand(cell+13.);
 let centre=vec2f(.15+.7*rand(cell.yx+3.),.11+.47*rand(cell+6.)+.26*slide);
 let loc=(fract(p)-centre)/vec2f(r,r*(1.08+slide*1.7));
 let d=length(loc);
 let lobe=1.-smoothstep(.04,.40,length(loc+vec2f(.21,.57)));
 let arc=smoothstep(.68,.90,d)*(1.-smoothstep(.9,1.08,d));
 let mask=(1.-smoothstep(density-.04,density+.06,seed))*smoothstep(0.,.28,life)*(1.-smoothstep(.85,1.,life));
 let alpha=(.15*(1.-smoothstep(.7,1.,d))+.55*lobe+.21*arc)*mask;
 let tint=vec3f(.59,.87,1.)*(lobe+.73*arc*max(0.,loc.y)+.03);
 return vec4f(tint*alpha,alpha);
}
@fragment fn fs(@builtin(position) pos:vec4f)->@location(0) vec4f{
 if(u.opacity<0.){
  let edge=smoothstep(.19,.49,length(pos.xy/u.size-.5));
  let p=pos.xy/u.size.y;
  let a=bead(p*6.4,-u.opacity*.82,u.t);
  let b=bead(p*13.7,-u.opacity*.49,u.t*1.18);
  return (a+b*(1.-a.a))*edge;
 }
 let p=vec2f(pos.x-.10*pos.y,pos.y)/u.size.y*900.;
 let c=rain(p,vec2f(14.,176.),u.t*720.)*.2+rain(p,vec2f(31.,380.),u.t*1280.)*.24;
 let a=c*u.opacity*(.36+smoothstep(0.,.65,pos.x/u.size.x)*.64);
 return vec4f(vec3f(.72,.89,1.)*a,a);
}`
export async function curtain(canvas){
 let gpu
 try{
  const adapter=await navigator.gpu?.requestAdapter()
  if(adapter&&!adapter.info?.isFallbackAdapter){
   const device=await adapter.requestDevice()
   const format=navigator.gpu.getPreferredCanvasFormat(),module=device.createShaderModule({code:shader})
   const pipeline=await device.createRenderPipelineAsync({layout:'auto',vertex:{module,entryPoint:'vs'},fragment:{module,entryPoint:'fs',targets:[{format}]}})
   const buffer=device.createBuffer({size:16,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
   const binding=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer}}]})
   const ctx=canvas.getContext('webgpu')
   ctx.configure({device,format,alphaMode:'premultiplied'})
   gpu=(w,h,t,amount)=>{
    device.queue.writeBuffer(buffer,0,new Float32Array([w,h,t,amount]))
    let e=device.createCommandEncoder(),pass=e.beginRenderPass({colorAttachments:[{view:ctx.getCurrentTexture().createView(),loadOp:'clear',clearValue:[0,0,0,0],storeOp:'store'}]})
    pass.setPipeline(pipeline);pass.setBindGroup(0,binding);pass.draw(3);pass.end();device.queue.submit([e.finish()])
   }
  }
 }catch(e){console.warn('GPU rain unavailable',e)}
 const ctx=gpu?null:canvas.getContext('2d')
 const drops=Array.from({length:490},()=>[Math.random(),Math.random(),Math.random()])
 let prev=0
 function render(t){
  requestAnimationFrame(render)
  if(canvas.parentElement.hidden||t-prev<30||document.hidden)return
  prev=t
  const lens=canvas.parentElement.id==='stage',wet=canvas.dew||0
  if(lens&&wet<.035){canvas.hidden=true;return}
  canvas.hidden=false
  const w=innerWidth,h=innerHeight
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  if(gpu)return gpu(w,h,t*.001,lens?-wet:.73)
  ctx.clearRect(0,0,w,h)
  if(lens){
   for(let [x,y,r] of drops.slice(0,Math.round(105*wet))){
    if(Math.hypot(x-.5,y-.5)<.32)continue
    const f=(t*.0001+r*4.4)%1,s=(.0015+.0064*r)*h
    const X=x*w,Y=y*h+Math.pow(f,6)*.055*h
    ctx.globalAlpha=Math.sin(f*Math.PI)*.56
    ctx.fillStyle='#00050642';ctx.strokeStyle='#acdce468'
    ctx.beginPath();ctx.ellipse(X,Y,s,s*1.34,0,0,Math.PI*2);ctx.fill();ctx.stroke()
    ctx.fillStyle='#d3f0f9bd';ctx.beginPath();ctx.arc(X-s*.28,Y-s*.75,s*.25,0,Math.PI*2);ctx.fill()
   }
   ctx.globalAlpha=1;return
  }
  for(let [x,y,r] of drops){
    let Y=((y+t*(.00066+.00072*r))%1)*1.18-.1,X=(x+Y*.08)%1
    ctx.strokeStyle='rgba(190,220,232,'+(.018+r*.115*Math.min(1,X*2))+')'
    ctx.beginPath();ctx.moveTo(X*w,Y*h);ctx.lineTo(X*w+1+r*2,Y*h+14+r*22);ctx.stroke()
  }
 }
 requestAnimationFrame(render)
}
