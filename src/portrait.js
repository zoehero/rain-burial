import * as T from 'three'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
import {asset} from './assets.js'
import {makeMashiro} from './mashiro.js'

const {clamp,damp,smoothstep}=T.MathUtils
const motions={
 walk:{name:'步行',speed:2.28},back:{name:'后退',speed:2.28},
 run:{name:'奔跑',speed:4.08},crouch:{name:'蹲行',speed:.95},
 aim:{name:'取景',hero:true},inspect:{name:'调查',hero:true}
}
const icon=path=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`
const play=icon('M6 4 19 12 6 20Z')
const pause=icon('M8 5V19 M16 5V19')
const template=`
<style>
dialog {
 --pad:clamp(16px,4vw,84px);
 --gutter:max(12px,3.3vh);
 --foot:max(66px,10vh);
 position:fixed;inset:0;max-width:none;max-height:none;width:100%;height:100%;box-sizing:border-box;
 background:radial-gradient(ellipse 63% 25% at 50% 89%,#a3b5bd35,transparent 83%),
   radial-gradient(ellipse 53% 83% at 50% 38%,#81949a,#4f6269 42%,#24363e 69%,#0a161c 100%);
 border:none;padding:0;overflow:hidden;touch-action:none;
 font:clamp(16px,1.15vw,20px) var(--serif);letter-spacing:.13em;color:#ede9df
}
dialog::backdrop{background:#071117}
dialog:after{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(0deg,#010b12b8,transparent 16%)}
*{box-sizing:border-box}
[hidden]{display:none!important}
.view{position:absolute;inset:0 0 var(--foot);cursor:grab;touch-action:none;outline:none}
.view:active{cursor:grabbing}
canvas{mask-image:linear-gradient(black 93%,transparent);width:100%;height:100%;display:block;pointer-events:none}
button{position:relative;padding:0 .55em;border:none;background:none;color:inherit;font:inherit;letter-spacing:inherit;
 min-height:44px;cursor:pointer;text-shadow:0 2px 6px #0009;white-space:nowrap;transition:color .2s}
button:hover,button[aria-pressed=true],.idle:hover,.idle[data-active]{color:#ffe7b8}
button:focus-visible,.idle:focus-within{outline:1px dotted #ecd9ab;outline-offset:1px}
svg{width:1.18em;stroke:currentColor;stroke-width:1.6;stroke-linejoin:round;stroke-linecap:round;fill:none;vertical-align:-.2em;margin-right:.32em}
header,.name,.bottom,.poses,.help,.status{position:absolute;z-index:2}
header{inset:max(var(--gutter),env(safe-area-inset-top)) max(var(--pad),env(safe-area-inset-right)) auto max(var(--pad),env(safe-area-inset-left));display:flex;align-items:center;justify-content:space-between;pointer-events:none}
header button{padding:0;pointer-events:auto}
.name{left:var(--pad);top:47%;transform:translateY(-50%);display:flex;flex-direction:column;align-items:center;gap:1.3em}
.name strong{position:relative;font-weight:400;text-align:center;padding:0;min-width:44px;font-size:clamp(32px,3.5vw,68px);letter-spacing:.23em;text-indent:.23em}
.name strong:after{content:"";position:absolute;top:.36em;right:-.18em;width:.32em;height:.48em;background:url("${asset('seal.svg')}") center/contain no-repeat}
.name span{display:block;margin-top:.95em;font:normal clamp(12px,1vw,20px) Georgia,serif;letter-spacing:.36em;text-indent:.36em;color:#d7cebb}
.poses{top:47%;right:var(--pad);transform:translateY(-50%);display:grid;border-right:1px solid #dad0b746}
.poses button,.idle{padding:0 1.5em;height:clamp(44px,6.4vh,72px);letter-spacing:.25em}
.idle{position:relative;display:grid;place-items:center;text-shadow:0 2px 6px #0009}
.idle:after{content:"";position:absolute;pointer-events:none;right:.8em;top:42%;width:.3em;height:.3em;border:solid currentColor;border-width:0 1px 1px 0;transform:rotate(45deg)}
.idle select{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer;font:inherit}
.poses button[aria-pressed=true]:before,.idle[data-active]:before{content:"";position:absolute;right:-4px;top:calc(50% - 3px);
 width:7px;height:7px;background:#b33c29;outline:1px solid #ead7ac;outline-offset:2px;transform:rotate(45deg)}
.bottom{inset:auto 0 0;height:var(--foot);display:flex;align-items:center;justify-content:center;gap:clamp(.45em,1.6vw,2em);padding-bottom:env(safe-area-inset-bottom)}
.bottom i{width:1px;height:1em;background:#d4c7a96b}
.bottom button[aria-pressed=true]:after{position:absolute;content:"";height:1px;left:.55em;right:.65em;bottom:.3em;background:#e3c28f}
.help{font-size:.875em;left:var(--pad);bottom:calc(var(--foot)/2 - .5em);color:#cbd1d1;text-shadow:0 2px 6px #010610}
.status{top:48%;width:100%;text-align:center;text-shadow:0 2px 7px #000b;letter-spacing:.28em}
dialog:not([data-ready]) :is(.name,.poses,.bottom,.help){display:none}
@media(max-width:1050px){.help{display:none}}
@media(max-width:760px),(max-aspect-ratio:1/1){
 dialog{--foot:calc(112px + env(safe-area-inset-bottom));--top:calc(58px + env(safe-area-inset-top));--gutter:8px;font-size:16px;background:radial-gradient(ellipse 71% 62% at 50% 41%,#83959a,#485c65 53%,#142830 85%,#081419)}
 .name{top:max(var(--gutter),env(safe-area-inset-top));left:50%;transform:translateX(-50%);flex-direction:row;gap:.65em}
 .name span{display:none}.name strong{font-size:21px;letter-spacing:.12em;text-indent:.12em}
 .name strong:after{top:.76em;right:-.26em}
 .view{top:var(--top)}
 .poses{top:auto;transform:none;bottom:calc(var(--foot) - 52px);inset-inline:3%;display:flex;align-items:center;justify-content:space-between;
  border:0;border-bottom:1px solid #e4d7ba38}
 .poses button,.idle{padding:0 .1em;height:46px;letter-spacing:.04em;flex:auto}
 .idle{padding-right:.8em}.idle:after{right:.25em}
 .poses button[aria-pressed=true]:before,.idle[data-active]:before{top:auto;bottom:-3px;right:calc(50% - 3.5px);width:6px;height:6px}
 .bottom{height:calc(var(--foot) - 52px);gap:1vw}
 button{letter-spacing:.07em}
}
@media(max-height:520px) and (orientation:landscape){
 dialog{--gutter:4px;--foot:48px;--pad:max(16px,env(safe-area-inset-left));font-size:15px}
 .name{top:47%;left:var(--pad);transform:translateY(-50%);flex-direction:column;gap:.35em}
 .name strong{font-size:26px}.name strong:after{top:.55em;right:-.26em}
 .name span,.help{display:none}
 .view{top:0}
 .bottom{height:var(--foot);gap:2vw;padding:0}
 .poses{top:50%;bottom:auto;left:auto;right:var(--pad);display:grid;grid-template-columns:auto auto;transform:translateY(-50%);border:0}
 .poses button,.idle{padding:0 .6em;height:44px;letter-spacing:.06em}
 .idle{grid-column:1/-1}.idle:after{right:calc(50% - 1.8em)}
 .poses button[aria-pressed=true]:before,.idle[data-active]:before{top:auto;right:calc(50% - 2px);bottom:4px;width:4px;height:4px;outline-offset:1px}
}
@media(max-width:365px){button,.idle{font-size:14px}.bottom{gap:0}}
</style>
<dialog aria-label="人物写真">
 <div class="view" tabindex="-1" autofocus aria-label="拖动旋转与调整高度，滚轮或双指缩放"></div>
 <div class="status" role="status">正在显影</div>
 <div class="name">
  <strong>真白<span aria-hidden="true">MASHIRO</span></strong>
 </div>
 <div class="poses" role="group" aria-label="动作">
  <label class="idle" data-active>
   <span aria-hidden="true">待机</span>
   <select aria-label="待机动作">
    <option value="" disabled hidden>待机</option>
    <option value="auto" selected>自动轮换</option>
    <option value="001">环顾四周</option>
    <option value="003">轻移重心</option>
    <option value="007">微微舒展</option>
   </select>
  </label>
  ${Object.entries(motions).map(([id,m])=>`<button data-motion="${id}" aria-pressed="false">${m.name}</button>`).join('')}
 </div>
 <div class="bottom">
  <button id="wide" aria-pressed="false">全身</button>
  <button id="mid" aria-pressed="true">中景</button>
  <button id="close" aria-pressed="false">近景</button>
  <i></i>
  <button id="wet" aria-pressed="false">${icon('M12 2C9 7 5 10 5 14a7 7 0 0 0 14 0C19 10 15 7 12 2ZM8 14q0 3 3 4')}雨湿</button>
  <button id="pause">${pause}暂停</button>
 </div>
 <div class="help">拖动旋转　滚轮缩放</div>
 <header>
  <button id="exit">${icon('M15 5 8 12 15 19')}返回</button>
 </header>
</dialog>`

function createStudio(scene,renderer) {
 const room=new RoomEnvironment(),pmrem=new T.PMREMGenerator(renderer)
 try {
  const env=pmrem.fromScene(room,.04,.1,100,{size:128})
  scene.environment=env.texture
  scene.environmentIntensity=.35
  scene.userData.env=env
 }finally{room.dispose();pmrem.dispose()}
 const rig=new T.Group()
 scene.add(rig,new T.HemisphereLight(0xdbeeff,0xae927e,.68))
 function light(color,strength,x,y,z){
  const source=new T.DirectionalLight(color,strength)
  source.position.set(x,y,z)
  source.target.position.y=1.05
  rig.add(source,source.target)
  return source
 }
 const key=light(0xffebdc,1.93,2,3.8,-3.2)
 light(0xc1e1fa,.88,-3,1.7,-2)
 light(0xb8e4ff,3.1,-1.1,2.95,2.8)
 renderer.shadowMap.enabled=true
 renderer.shadowMap.type=T.PCFSoftShadowMap
 key.castShadow=true
 const size=Math.min(renderer.capabilities.maxTextureSize,matchMedia('(pointer:coarse)').matches?1024:2048)
 key.shadow.mapSize.set(size,size)
 key.shadow.normalBias=.003
 key.shadow.bias=-.00018
 key.shadow.intensity=.65
 Object.assign(key.shadow.camera,{left:-1.25,right:1.25,top:1.25,bottom:-1.25,near:.5,far:9})
 key.shadow.camera.updateProjectionMatrix()
 const floor=new T.Mesh(new T.PlaneGeometry(8,8),new T.ShadowMaterial({opacity:.56,color:0x000711,depthWrite:false}))
 floor.rotation.x=-Math.PI/2
 floor.receiveShadow=true
 scene.add(floor)
 return rig
}

function dispose(root){
 const resources=new Set()
 root.traverse(o=>{
  for(const m of [o.material].flat())if(m&&!resources.has(m)){
   resources.add(m)
   for(const item of Object.values(m))if(item?.isTexture)resources.add(item)
  }
  for(const item of [o.geometry,o.skeleton,o.shadow])if(item)resources.add(item)
 })
 for(const item of resources)item.dispose()
 root.userData.env?.dispose()
}

// Use the gameplay controller, with a stationary root so the viewer can turn freely.
function pose(state,motion,t,dt){
 state.time+=dt
 const speed=motions[motion]?.speed??0
 state.speed=damp(state.speed,speed,14,dt)
 state.forward=damp(state.forward,speed?(motion==='back'?-1:1):0,14,dt)
 state.crouch=damp(state.crouch,+(motion==='crouch'),10,dt)
 state.aim=damp(state.aim,+(motion==='aim'&&t%4.5<3),12,dt)
 state.interact=motion==='inspect'?Math.sin(Math.PI*Math.min(1,(t%2.9)*1.33)):0
 state.look=motion==='auto'?.2*Math.sin(t*.7):0
}

export async function openPortrait(onClose){
 const host=document.createElement('div')
 const shadow=host.attachShadow({mode:'open'})
 shadow.innerHTML=template
 const $=s=>shadow.querySelector(s),dialog=$('dialog'),view=$('.view')
 const actions=shadow.querySelectorAll('[data-motion]')
 const idle=$('.idle select'),status=$('.status')
 const home=document.getElementById('home')
 const hidden=home.hidden,inert=home.inert,focus=document.activeElement
 const scene=new T.Scene(),lens=new T.PerspectiveCamera(25,1,.035,18)
 const state={time:0,speed:0,forward:0,strafe:0,crouch:0,interact:0,aim:0,wet:0,ground:()=>0}
 const center=new T.Vector3(),headPos=new T.Vector3(),points=new Map()
 const controller=new AbortController(),options={signal:controller.signal}
 let actor,renderer,rig,head,headY,request,done=false,paused=false,dirty=true
 let yaw=-.26,offset=0,zoom=1.16,target=zoom,motion='auto',elapsed=0,last=0
 const pressed=(btn,b)=>btn.setAttribute('aria-pressed',String(b))
 document.body.append(host)
 home.inert=true
 home.hidden=true
 dialog.showModal()
 function exit(){
  if(done)return
  done=true
  controller.abort()
  cancelAnimationFrame(request)
  dialog.close()
  host.remove()
  home.hidden=hidden
  home.inert=inert
  focus?.focus({preventScroll:true})
  dispose(scene)
  renderer?.dispose()
  renderer?.forceContextLoss()
  onClose?.()
 }
 $('#exit').onclick=exit
 function setMotion(id){
  motion=id;elapsed=0
  idle.value=motions[id]?'':id
  $('.idle').toggleAttribute('data-active',!!idle.value)
  state.idleVariant=idle.value&&id!=='auto'?id:null
  $('.idle span').textContent=({'001':'环顾','003':'换姿','007':'舒展'})[id]??'待机'
  for(const btn of actions)pressed(btn,btn.dataset.motion===id)
  if(paused)togglePause()
 }
 idle.onchange=()=>setMotion(idle.value)
 for(const btn of actions)btn.onclick=()=>setMotion(btn.dataset.motion)
 function togglePause(){
  paused=!paused
  $('#pause').innerHTML=paused?play+'继续':pause+'暂停'
 }
 $('#pause').onclick=togglePause
 $('#wet').onclick=()=>{
  state.wet=1-state.wet
  pressed($('#wet'),!!state.wet)
  actor.update(0,state)
  dirty=true
 }
 function framing(value){
  target=clamp(value,.265,2.3)
  offset=0
  pressed($('#wide'),target>=1.6)
  pressed($('#mid'),target<1.6&&target>.74)
  pressed($('#close'),target<=.74)
  dirty=true
 }
 $('#wide').onclick=()=>framing(1.89)
 $('#mid').onclick=()=>framing(1.16)
 $('#close').onclick=()=>framing(.48)
 view.onwheel=e=>{
  e.preventDefault()
  framing(target*Math.exp(clamp(e.deltaY*(e.deltaMode ? .035 : .0013),-.45,.45)))
 }
 function distance(){
  const [a,b]=points.values()
  return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))
 }
 view.onpointerdown=e=>{
  if(e.button!==0||points.size>=2)return
  view.setPointerCapture(e.pointerId)
  points.set(e.pointerId,e)
 }
 view.onpointermove=e=>{
  const prev=points.get(e.pointerId)
  if(!prev)return
  const oldDistance=points.size>1&&distance()
  points.set(e.pointerId,e)
  if(points.size===2)framing(target*oldDistance/distance())
  else{
   yaw+=(e.x-prev.x)*5/Math.min(view.clientWidth,view.clientHeight)
   offset=clamp(offset+(e.y-prev.y)*zoom/view.clientHeight,-1.52,.35)
   dirty=true
  }
 }
 view.onlostpointercapture=e=>points.delete(e.pointerId)
 view.ondblclick=()=>{yaw=0;framing(target<1?1.89:.48)}
 dialog.addEventListener('keydown',e=>{
  e.stopPropagation()
  if(e.target===idle&&e.key!=='Escape'&&e.key!=='Backspace')return
  if(e.key==='Escape'||e.key==='Backspace'){
   e.preventDefault()
   if(!e.repeat)exit()
  }else if(actor){
   if(e.code==='Space'&&e.target.tagName!=='BUTTON'){
    e.preventDefault()
    if(!e.repeat)togglePause()
   }
   if(e.key==='ArrowLeft'||e.key==='ArrowRight'){yaw+=e.key==='ArrowLeft'?-.12:.12;dirty=true}
   if(e.key==='ArrowUp'||e.key==='ArrowDown')framing(target*(e.key==='ArrowUp' ? .9 : 1.1))
  }
 })
 dialog.oncancel=e=>{e.preventDefault();exit()}
 function resize(){
  if(!renderer||!view.clientWidth||!view.clientHeight)return
  const w=view.clientWidth,h=view.clientHeight
  renderer.setPixelRatio(Math.min(devicePixelRatio,2,Math.sqrt(4100000/(w*h))))
  renderer.setSize(w,h,false)
  lens.aspect=w/h
  lens.updateProjectionMatrix()
  dirty=true
 }
 window.addEventListener('resize',resize,options)
 function frame(now){
  if(done)return
  const dt=last?clamp((now-last)/1000,0,.067):0
  last=now
  if((!paused||dirty)){
   if(!paused){
    elapsed+=dt
    pose(state,motion,elapsed,dt)
    actor.update(dt,state)
   }
   zoom=damp(zoom,target,13,dt)
   dirty=Math.abs(zoom-target)>.0002
   if(!dirty)zoom=target
   // Track head movement only when zoomed in. Wide shots keep the feet grounded.
   const width=.17+.51*smoothstep(zoom,.28,1.14)
   const height=Math.max(zoom,width/lens.aspect)
   const detail=1-smoothstep(height,.5,1.84)
   if(head)head.getWorldPosition(headPos)
   const y=clamp(1.77-height*.49,.84,1.525)+(headPos.y-headY)*detail
   center.set(headPos.x*detail,clamp(y+offset,Math.min(height*.44,.84),1.61),headPos.z*detail)
   const radius=height/(2*Math.tan(lens.fov*Math.PI/360))
   lens.position.set(-Math.sin(yaw)*radius,.052*radius,-Math.cos(yaw)*radius).add(center)
   lens.lookAt(center)
   rig.rotation.y=yaw
   renderer.render(scene,lens)
  }
  request=requestAnimationFrame(frame)
 }
 try{
  const model=await makeMashiro({low:false,role:'mashiro'})
  if(done){dispose(model.root);return}
  actor=model
  scene.add(actor.root)
  head=actor.root.getObjectByName('Head')
  headY=head?.getWorldPosition(headPos).y??0
  setMotion(motion)
  state.aim=state.interact=state.time=0
  pose(state,motion,elapsed,0)
  actor.update(0,state)
  dirty=true
  status.hidden=true
  renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'})
  view.append(renderer.domElement)
  rig=createStudio(scene,renderer)
  resize()
  frame(performance.now())
  dialog.setAttribute('data-ready','')
 }catch(error){
  if(done)return
  console.error(error)
  status.hidden=false
  status.textContent='未能载入人物，请返回后重试'
 }
}
