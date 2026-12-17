import {asset} from './assets.js'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {trail} from './echoes.js'
import {makeArchitecture} from './architecture.js'
import {makeNature} from './nature.js'
import {makeMashiro} from './mashiro.js'
import {makeGhost,preloadGhosts} from './ghosts.js'
import {makeRelic} from './relics.js'
import {makeLake} from './lake.js'
import {effects,grading} from './atmosphere.js'

const {min,max,cos,sin,abs}=Math
const clamp=(x,a=0,b=1)=>min(b,max(a,x))
const V=(x,y,z)=>new T.Vector3(x,y,z)
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const phase=a=>Math.atan2(sin(a),cos(a))
function falloff(){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=128
 const c=canvas.getContext('2d'),g=c.createRadialGradient(64,64,0,64,64,64)
 for(const [k,a] of [[0,1],[.09,.67],[.31,.23],[.59,.061],[1,0]])g.addColorStop(k,'rgba(255,255,255,'+a+')')
 c.fillStyle=g;c.fillRect(0,0,128,128)
 return new T.CanvasTexture(canvas)
}
function disposeTree(root){
 const resources=new Set()
 root.traverse(o=>{
  if(o.geometry&&!o.isSprite)resources.add(o.geometry)
  if(o.skeleton)resources.add(o.skeleton)
  if(o.shadow)o.shadow.dispose()
  if(o.isInstancedMesh)o.dispose()
  if(!o.material)return
  for(const m of [o.material].flat()){
   resources.add(m)
   for(const k in m)if(m[k]?.isTexture)resources.add(m[k])
  }
 })
 for(const v of resources)v.dispose()
}
function terrain(ch){
 if(ch===1)return (x,z)=>.15*Math.floor(clamp((-8-z)*2,0,16)+.00001)
 if(ch===3)return (x,z)=>.2-.6*clamp((7-z)/12)+.6*clamp((-z-26)/10)
 return ()=>ch===4?-.17:0
}
export class World{
 constructor(cfg){
  this.cfg=cfg
  const renderer=this.renderer=new T.WebGLRenderer({powerPreference:'high-performance',antialias:false,alpha:false,preserveDrawingBuffer:true})
  renderer.shadowMap.type=T.PCFSoftShadowMap
  const gl=renderer.getContext(),debug=gl.getExtension('WEBGL_debug_renderer_info')
  this.software=!!debug&&/swiftshader|llvmpipe|software rasterizer/i.test(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL))
  this.camera=new T.PerspectiveCamera(57,1,.05,100)
  this.stage=document.getElementById('stage')
  const canvas=renderer.domElement;canvas.style.cssText='display:block;width:100%;height:100%'
  this.stage.replaceChildren(canvas)
  this.glass=document.getElementById('rain')
  this.print=document.createElement('canvas')
  window.addEventListener('resize',()=>this.resize())
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();this.lost=true})
  canvas.addEventListener('webglcontextrestored',()=>{this.lost=false;this.resize()})
 }
 async prepare(){
  await preloadGhosts()
  this.lilies=(await new GLTFLoader().loadAsync(asset('higanbana.glb'))).scene
 }
 flowers(){
  const poses=this.chapter===1?
    [[-1.87,8.8,.88],[1.65,8,.89],[1.91,8.1,1.17],[1.91,7.89,.82],[-1.94,5.94,1.07],[-1.77,5.74,.83],[1.99,3.33,.86],[-1.91,-1.54,1.13],[1.75,-3.8,.8],[2.54,-5.7,1.12],[-1.81,-17,1.2],[1.9,-19,.74],[-1.66,-25,.98],[1.63,-32,.86]]:
   [[-2.19,4.2,1.44],[-2.41,4.02,.96],[2.48,4,1.13],[3.44,-1.34,1.18],[-3.39,-1.34,1.07],[1.71,-25,.96],[1.94,-25.29,1.17],[-1.78,-25,1.27],[-1.91,-25.1,1.04]]
  const o=new T.Object3D()
  this.lilies.traverse(m=>{
   if(!m.isMesh)return
   const patch=new T.InstancedMesh(m.geometry,m.material,poses.length)
   patch.name='彼岸花'
   patch.receiveShadow=true
   this.scene.add(patch)
   poses.forEach(([x,z,scale],i)=>{
    o.position.set(x,this.ground(x,z)+.011,z)
    o.rotation.set(.08*cos(i*5),i*1.932,.13*sin(i*3.78))
    o.scale.setScalar(scale)
    o.updateMatrix();patch.setMatrixAt(i,o.matrix)
   })
   if(this.software&&this.low)this.frames.push((time,dt,p)=>{
    let j=0
    for(let i=0;i<poses.length;i++){
     const [x,z,s]=poses[i]
     if(Math.hypot(p.x-x,p.z-z)>9)continue
     o.position.set(x,this.ground(x,z)+.011,z)
     o.rotation.set(.08*cos(i*5),i*1.932,.13*sin(i*3.78));o.scale.setScalar(s)
     o.updateMatrix();patch.setMatrixAt(j++,o.matrix)
    }
    patch.instanceMatrix.needsUpdate=true;patch.count=j;patch.frustumCulled=false
   })
  })
 }
 resize(){
  if(!this.post)return
  const ratio=innerWidth/innerHeight
  const h=Math.min(innerHeight*Math.min(devicePixelRatio,1.5),Math.sqrt(this.pixels/ratio))
  const w=Math.round(h*ratio)
  this.renderer.setSize(w,Math.round(h),false);this.post.resize(w,Math.round(h))
  this.camera.aspect=ratio;this.camera.updateProjectionMatrix()
 }
 stop(){
  this.stage.hidden=true
  document.getElementById('home').append(this.glass)
  if(!this.scene)return
  this.hero?.root.removeFromParent()
  for(const s of this.spirits.values())s.dispose()
  this.traces?.dispose();this.clearLake?.();this.post.dispose();this.post=null
  disposeTree(this.scene);this.scene=null
  this.renderer.renderLists.dispose()
 }
 async build(chapter,art){
  this.stop()
  this.stage.hidden=false
  this.stage.append(this.glass);this.glass.dew=0
  this.chapter=chapter
  const {cfg,renderer,camera}=this
  const low=this.low=cfg.quality==='low'||(cfg.quality==='auto'&&(this.software||matchMedia('(pointer: coarse)').matches))
  const soft=low&&this.software
  this.pixels=soft?520*292:low?990*557:cfg.quality==='high'?2304*1296:1720*968
  this.post=grading(renderer,low);this.resize()
  this.boxes=[];this.lamps=[];this.frames=[];this.spirits=new Map();this.props=new Map()
  this.smoothY=null;this.oldYaw=0;this.bob=0
  const scene=this.scene=new T.Scene(),ground=this.ground=terrain(chapter),water=this.water=chapter>2?0:-10
  const exterior=chapter%2===1
  scene.fog=new T.FogExp2([0,0x294553,0x172834,0x355463,0x1f3842][chapter],[0,.045,.053,.035,.053][chapter])
  scene.background=scene.fog.color
  const halo=falloff()
  const ctx={scene,renderer,camera,chapter,ground,water,low,software:soft,
   block:(x,z,width,depth,height=4,yBase=ground(x,z))=>this.boxes.push({x,z,width,depth,height,yBase}),
   glow:(x,y,z,color,intensity=1,size=1)=>{
    const s=new T.Sprite(new T.SpriteMaterial({map:halo,color,transparent:true,opacity:.48,depthWrite:false,blending:T.AdditiveBlending}))
    s.scale.setScalar(size*1.78);s.position.set(x,y,z);s.renderOrder=5
    scene.add(s);this.lamps.push({s,intensity,d:0})
   },animate:f=>this.frames.push(f)
  }
  if(!this.hero||this.heroLow!==low){
   if(this.hero)disposeTree(this.hero.root)
   this.hero=await makeMashiro({low,role:'mashiro'});this.heroLow=low
  }
  this.mio=null
  if(chapter===4){
   const mio=this.mio=await makeMashiro({low,role:'mio'})
   mio.root.visible=false
   scene.add(mio.root)
  }
  renderer.shadowMap.enabled=!low
  const moon=new T.DirectionalLight(0xc4e4fa,[0,1.75,.47,1.4,.94][chapter])
  moon.target.position.set(0,0,-11);moon.position.copy(moon.target.position).add(V(9,15,-27))
  moon.castShadow=!low
  moon.shadow.mapSize.set(2048,2048)
  Object.assign(moon.shadow.camera,{left:-20,right:20,top:20,bottom:-20,near:.1,far:70})
  moon.shadow.normalBias=.025;moon.shadow.bias=-.0005
  moon.shadow.autoUpdate=false;moon.shadow.needsUpdate=true
  scene.add(moon,moon.target,new T.HemisphereLight(0xc8e7ff,0x646b88,exterior?1.06:.78))
  const lamp=this.flashlight=new T.SpotLight(0xe1f5ff,30,22,.49,.78,1.68)
  lamp.castShadow=!low;lamp.shadow.mapSize.set(1024,1024);lamp.shadow.bias=-.0006;lamp.shadow.normalBias=.024
  scene.add(lamp,lamp.target)
  this.sources=Array.from({length:soft?2:4},()=>{const bulb=new T.PointLight(0xff8b3c,0,8,1.72);scene.add(bulb);return bulb})
  // Wait until both architecture and foliage images are decoded for the first frame.
  let finish
  const ready=new Promise(resolve=>{finish=resolve})
  const previous=T.DefaultLoadingManager.onLoad
  T.DefaultLoadingManager.onLoad=finish
  try{
   makeNature(ctx);makeArchitecture(ctx);effects(ctx)
   if(chapter===1||chapter===4)this.flowers()
   this.traces=trail(chapter,this)
   this.clearLake=makeLake(ctx)
   for(const o of art){
    if(!['film','note','heal','bell','memory'].includes(o.kind))continue
    const prop=makeRelic(o.kind,o.index)
    prop.root.position.set(o.x,max(o.kind==='bell'?-10:water,ground(o.x,o.z))+(chapter===1?.072:.025),o.z)
    scene.add(prop.root);this.props.set(o,prop)
   }
   await Promise.race([ready,new Promise(r=>setTimeout(r,4000))])
  }finally{T.DefaultLoadingManager.onLoad=previous}
  scene.add(this.hero.root)
  const shade=this.shade=new T.Mesh(new T.PlaneGeometry(1.42,1.05),new T.MeshBasicMaterial({map:halo,color:0x000507,opacity:.94,transparent:true,depthWrite:false}))
  shade.rotation.x=-Math.PI/2;scene.add(shade)
  this.boundX=[0,6,7.7,10.4,7.5][chapter];this.minZ=[0,-33.1,-30,-40,-28][chapter]
  this.shadowTick=0;this.moon=moon
 }
 sync(g){
  for(const [o,prop] of this.props){
   prop.present=g.map.extra.includes(o)?!g.found.has(g.art.indexOf(o)):o===g.task
   prop.root.visible=prop.present&&o.kind!=='memory'
  }
 }
 blocked(x,z,bottom,top,r=.24){
  for(const b of this.boxes){
   if(b.yBase+b.height<=bottom||b.yBase>=top)continue
   const xGap=abs(b.x-x)-b.width*.5,zGap=abs(b.z-z)-b.depth*.5
   if(xGap<r&&zGap<r&&max(0,xGap)**2+max(0,zGap)**2<r*r)return true
  }
  return false
 }
 walkable(x,z){
  if(abs(x)>this.boundX||z>12.6||z<this.minZ)return false
  let y=this.ground(x,z)
  return !this.blocked(x,z,y+.25,y+1.68)
 }
 portrait(g,dt){
  const {camera,hero}=this,{time:t,p,combat:c,aim:a,chapter:ch}=g
  const {x,z,y,yaw,pitch}=p
  let h=ch===1&&Math.abs(x)<1.85?.054:.008
  this.smoothY=this.smoothY==null?y+h:this.smoothY+(y+h-this.smoothY)*(1-Math.exp(-dt*19))
  const floor=this.smoothY
  const turn=phase(yaw-this.oldYaw)
  this.bob+=p.speed*dt*4.2
  const threat=c.ghosts.find(s=>s.hp>0)
  const final=g.phase==='ending'||g.phase==='done'
  const stride=final?clamp((g.cut-1.22)/.9):0
  const pathZ=final?-25.7+Math.max(0,g.cut-1.65)*.95:z
  if(this.mio){
   const mio=this.mio
   mio.root.visible=final||g.step===3
   mio.root.position.set(final?.325:.41,-.145,final?pathZ:-26.77)
   mio.root.rotation.y=final?Math.PI:Math.PI+clamp(Math.atan2(x-.41,max(.65,z+26.77)),-.55,.55)
   if(mio.root.visible){
    mio.update(dt,{time:t,speed:stride*.95,speaking:final&&g.line===1,wet:.89,health:final?.74:.34,link:final?1:0,linkWeight:clamp(g.cut*1.55),look:final?.7:clamp((.41-x)*.18,-.4,.4)})
   }
  }
  hero.root.position.set(x,floor,z);hero.root.rotation.y=yaw
  if(final){hero.root.position.set(-.325,-.145,pathZ);hero.root.rotation.y=Math.PI}
  const speaking=g.phase==='intro'&&((ch===2&&g.line===1)||(ch===4&&g.line===2))
  hero.update(dt,{
   ...p,time:t,health:c.hp/100,wet:c.wet,aim:a,hurt:g.hurt,fear:c.fear,
   crouch:g.crouch,interact:sin(g.interact*Math.PI),turn:clamp(turn*7,-1,1),ground:this.ground,
   look:threat?clamp(-phase(Math.atan2(x-threat.x,z-threat.z)-yaw),-1,1):0,
   speaking,dialogue:speaking?(ch===2?'002':'005'):null,
   ...(final?{link:-1,linkWeight:clamp(g.cut*1.55),speed:stride*.95,forward:1,strafe:0,
     speaking:g.line===2,look:-.68,interact:0,crouch:0,turn:0,pitch:0,ground:null}:{})
  })
  this.shade.position.set(x,y+h+.014,z);this.shade.visible=p.water<.04
  let eye=floor+1.54-.44*g.crouch+sin(t*1.48)*.006+sin(this.bob)*min(.024,p.speed*.007)
  const right=cos(yaw),back=sin(yaw)
  let shoulder=Math.min(.78,.61*camera.aspect),offset=2.02
  const away=V(shoulder*right+offset*back,.26-pitch*1.2,-shoulder*back+offset*right)
  let travel=1
  for(let i=1;i<=20;i++){
   const s=i/20,cx=x+away.x*s,cz=z+away.z*s,cy=eye+away.y*s
   if(cy<this.ground(cx,cz)+.21||this.blocked(cx,cz,cy-.14,cy+.14,.15)){
    travel=(i-1)/20;break
   }
  }
  hero.root.visible=a<.71&&travel*(1-a)>.245
  camera.position.set(x,eye,z).addScaledVector(away,travel*(1-a))
  camera.rotation.set(pitch-(ch===1&&z>5?.039+.066*(1-clamp((z-5)/4)):.096)*(1-a)+g.hurt*.05*sin(35*t),yaw+g.hurt*.024*sin(29*t),g.hurt*.05*sin(18*t),'YXZ')
  camera.fov=(this.camera.aspect<1?68:57)-a*13
  if(g.phase==='intro'||final){
   const u=(g.cut%4.1)/4.1
   const line=g.line
   camera.fov=52
   hero.root.visible=true
   if(final){
    // Preserve the two-shot on portrait displays, including the linked hands.
    const retreat=max(0,1.42/camera.aspect-1.65)
    const bias=1-clamp(retreat)
    if(line===0){
     camera.position.set(1.84-.82*u,1.4+u*.26,pathZ-1.43-retreat*.7)
     camera.lookAt(0,.97,pathZ)
    }else if(line===1){
     camera.position.set(-.85+u*.36,1.36,pathZ+1.58+retreat)
     camera.lookAt(.14*bias,.9+.12*bias,pathZ)
    }else if(line===2){
     camera.position.set(.76-.24*u,1.3,pathZ+1.78+retreat)
     camera.lookAt(-.1*bias,.9+.12*bias,pathZ)
    }else{
     camera.position.set(.26,1.53+u*1.6,pathZ-3-u*3)
     camera.lookAt(0,1.1,pathZ+.33)
    }
   }else if(line===0){
    camera.position.set(-.72+u*.7,1.07+u*.52,6.9-2.85*u)
    camera.lookAt(0,ch===1?2.6:1.24,-5)
   }else if(line===1){
    camera.position.set(x-1.14+.37*u,1.55+floor,z+1.32)
    camera.lookAt(x+.38,1.32+floor,z-.18)
   }else{
    camera.position.set(x+.62+.66*(1-u),eye+.26+.49*(1-u),z+1.98+.42*(1-u))
    camera.rotation.set(-.15,yaw,0,'YXZ')
   }
  }
  camera.updateProjectionMatrix()
  const beam=this.flashlight
  beam.intensity=g.lamp?(26+g.flash*102):g.flash*80
  if(this.mio?.root.visible&&!final){
   // Keep the white lace and face readable when approaching the altar.
   beam.intensity*=.32+.68*clamp((dist(p,this.mio.root.position)-1.8)/2.6)
  }
  beam.position.set(x+.29*right,eye-.18,z-.29*back)
  beam.target.position.set(x-back*6,eye+Math.tan(pitch-.117*(1-a))*6,z-right*6)
  if(g.phase==='intro'&&g.line===0){beam.position.copy(camera.position);beam.target.position.set(0,1,-4)}
  if(final){beam.intensity=6;beam.position.set(1.4,3,pathZ+1.6);beam.target.position.set(0,1,pathZ)}
  if(!this.low&&t>=this.shadowTick){this.shadowTick=t+.16;this.moon.shadow.needsUpdate=true}
  return turn
 }
 render(g,dt){
  if(this.lost||!this.scene)return
  const {time:t,p,combat:c}=g
  this.glass.dew=g.aim*(.08+c.wet*.92)
  this.traces.update(g,dt)
  const turn=this.portrait(g,dt);this.oldYaw=p.yaw
  for(const [id,s] of this.spirits)if(!c.ghosts.some(o=>o.id===id)){s.dispose();this.spirits.delete(id)}
  for(const o of c.ghosts){
   let s=this.spirits.get(o.id)
   if(!s){s=makeGhost(o.type);this.scene.add(s.root);this.spirits.set(o.id,s)}
   s.root.position.set(o.x,o.y,o.z);s.root.rotation.y=Math.atan2(p.x-o.x,p.z-o.z)
   s.update(dt,{...o,time:t,aim:g.aim,distance:dist(o,p)})
  }
  for(const [o,prop] of this.props)if(prop.present)prop.update(t,dt,g.aim,dist(p,o))
  for(const l of this.lamps){
   const d=l.s.position.distanceTo(this.camera.position)
   l.d=d/(l.intensity**.24);l.s.material.opacity=clamp(1-d/34)*(.54+.042*sin(d*14+t*8))
  }
  this.lamps.sort((a,b)=>a.d-b.d)
  this.sources.forEach((light,i)=>{
   const glow=this.lamps[i]
   if(!glow){light.intensity=0;return}
   light.position.copy(glow.s.position);light.color.copy(glow.s.material.color)
   light.intensity=glow.intensity*(1+.052*sin(t*9+i*6.9))
  })
  for(const f of this.frames)f(t,dt,p,g)
  this.post.draw(this,g,turn)
 }
 snapshot(){
  const canvas=this.print
  canvas.width=512;canvas.height=min(710,Math.round(512/this.camera.aspect))
  const ctx=canvas.getContext('2d');ctx.filter='saturate(0.32) sepia(0.24) contrast(1.1)'
  ctx.drawImage(this.renderer.domElement,0,0,canvas.width,canvas.height)
  return canvas.toDataURL('image/jpeg',.79)
 }
}
