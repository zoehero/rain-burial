// Paths of the forgotten photographer. A footprint is a heel, a vaulted midsole,
// two broad pads and five toe marks feathered by flowing water.
import * as T from 'three'
import {makeGhost} from './ghosts.js'
export const echoes=[null,
 {path:[[.84,1.8],[.36,-2.5],[-2.86,-4.6]],name:'第一帧　红线',text:'千鹤把一截红线缠在手指上。\n「给我也拍一张吧。底片上总是没有我。」'},
 {path:[[.25,6],[.32,3],[2.1,3.2],[5,3]],name:'第二帧　借宿',text:'一面小镜子掉出抽屉。镜背刻着千鹤的姓。\n真白　「跟奶奶一样……她也在那条船上吗？」'},
 {path:[[1,-9],[-1,-11],[-2.9,-15.8]],name:'第三帧　负片',text:'千鹤站在船尾，用镜子把自己也收进了画面。\n「等名字都还清，我就可以回去了。」'},
 {path:[[-.9,-3],[-2.7,-6.3],[-3.36,-9.8]],name:'第四帧　归途',text:'她把头发上的红线解下来，系在真白手腕上。\n「你还记得我。现在，照片里一个人都不少了。」'}
]
export function trail(ch,world){
 const clue=echoes[ch],v=clue.path.at(-1)
 const subject={x:v[0],z:v[1],y:world.ground(...v)}
 const c=document.createElement('canvas');c.width=80;c.height=160
 const ctx=c.getContext('2d')
 ctx.shadowBlur=9;ctx.shadowColor='#8cfaff';ctx.fillStyle='#d5feff'
 function mark(x,y,w,h,r=0){
  ctx.beginPath();ctx.ellipse(x,y,w,h,r,0,Math.PI*2);ctx.fill()
 }
 mark(40,118,13,20,.11);mark(52,87,6,21,.09);mark(39,65,20,19,-.32)
 for(let i=0;i<5;i++)mark(20+10*i,34+.84*i*i,6-i*.67,8-i*.84)
 const mat=new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide})
 const curve=new T.CatmullRomCurve3(clue.path.map(([x,z])=>new T.Vector3(x,0,z)))
 const count=Math.floor(curve.getLength()/.53)
 const track=new T.InstancedMesh(new T.PlaneGeometry(.19,.38).rotateX(-Math.PI/2),mat,count)
 const o=new T.Object3D(),colors=[]
 for(let i=0;i<count;i++){
  const f=i/count,p=curve.getPointAt(f),dir=curve.getTangentAt(f),sign=i%2?1:-1
  const x=p.x+.094*sign*dir.z,z=p.z-.094*sign*dir.x
  o.position.set(x,Math.max(world.water,world.ground(x,z))+(ch===1?.082:.038),z)
  o.rotation.y=Math.atan2(-dir.x,-dir.z)+.075*sign
  o.scale.x=sign;o.updateMatrix()
  track.setMatrixAt(i,o.matrix);colors.push(new T.Color())
 }
 world.scene.add(track)
 let ghost
 function update(g,dt){
  const active=!g.echoes.includes(ch)&&!g.fighting&&g.phase==='play'&&g.aim>.12
  track.visible=active
  if(!active){if(ghost)ghost.root.visible=false;return}
  for(let i=0;i<count;i++){
   const a=.33+.59*Math.pow(Math.cos((i*.48-g.time*2.1)*.6),4)
   track.setColorAt(i,colors[i].setRGB(a*.38,a*.84,a))
  }
  track.instanceColor.needsUpdate=true
  mat.opacity=g.aim
  const dist=Math.hypot(subject.x-g.p.x,subject.z-g.p.z)
  if(!ghost&&dist<10){ghost=makeGhost(3);world.scene.add(ghost.root)}
  if(!ghost)return
  ghost.root.visible=dist<10
  ghost.root.position.set(subject.x,subject.y,subject.z)
  ghost.root.rotation.y=Math.atan2(g.p.x-subject.x,g.p.z-subject.z)+2.6
  ghost.update(dt,{time:g.time,visibility:g.aim*Math.min(.55,Math.max(0,(10-dist)/4)),distance:dist,aim:1})
 }
 return {subject,update,dispose(){ghost?.dispose()}}
}
