// Run with node tools/character-test.mjs. Exercise the actual skin and tracks,
// skipping only image decoding (there is no DOM in Node).
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {Group,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {createMotion} from '../src/character-motion.js'

async function actor(file,hasCamera){
  const loader=new GLTFLoader().register(()=>({name:'NoImages',loadTexture:async()=>null}))
  const buf=await readFile(new URL('../public/'+file,import.meta.url))
  const model=await loader.parseAsync(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength),'')
  const root=new Group(),camera=hasCamera?new Group():null
  root.add(model.scene)
  if(camera)root.add(camera)
  assert.equal(model.animations.length,24)
  const bones=[]
  root.traverse(b=>{if(b.isBone)bones.push(b)})
  assert.equal(bones.length,22)
  const animate=createMotion(root,model,camera)
  let time=0
  function step(state={},dt=1/30){
    time+=dt
    animate(dt,{...state,time})
    root.updateMatrixWorld(true)
    for(const bone of bones)assert.ok(bone.matrixWorld.elements.every(Number.isFinite),bone.name)
    return root.userData.motion
  }
  const point=name=>root.getObjectByName(name).getWorldPosition(new Vector3())
  return {step,point,root,camera}
}

const player=await actor('daiyan.glb',true),mio=await actor('mio.glb',false)
for(const {step,point,root} of [player,mio]){
  let last,seen=[]
  for(let i=0;i<65*30;i++){
    const clip=step()
    if(last!==clip&&clip.includes('Variations'))seen.push(clip)
    last=clip
  }
  assert.equal(new Set(seen.slice(0,3)).size,3)
  assert.ok(seen.every((clip,i)=>i===0||clip!==seen[i-1]))
  assert.equal(root.position.length(),0)
  assert.ok(point('Head').y>1.4)
  console.log('Idle sequence',seen.map(v=>v.slice(-3)))
  for(const [state,clip] of [
    [{speed:1.5},'F_Walk_002'],[{speed:2.28},'F_Walk_003'],
    [{speed:2.98},'F_Jog_001'],[{speed:4.08},'F_Run_001'],
    [{speed:2.28,forward:-1},'F_Walk_Backwards_001'],
    [{speed:.95,crouch:1},'F_Crouch_Walk_001'],[{crouch:1},'CrouchHold']
  ])for(let i=0;i<18;i++)assert.equal(step(state),clip)
  const toe=point('LeftToeBase')
  for(let i=0;i<60;i++)step({crouch:1})
  assert.ok(toe.distanceTo(point('LeftToeBase'))<.0001)
  assert.ok(Math.abs(point('Head').y-1.1)<.12)
  for(let i=0;i<90;i++)step({speed:i%3?4:0,strafe:Math.sin(i),hurt:i%2,crouch:i%3===0?1:0})
  for(let i=0;i<30;i++)step({idleVariant:'007'})
  assert.equal(step({aim:1}),'F_Standing_Idle_001')
}
for(let i=0;i<30;i++)player.step({aim:1})
assert.ok(player.camera.position.z<player.point('Head').z-.15)
for(const [side,s] of [['Left',-1],['Right',1]]){
  const socket=new Vector3(s*.083,-.011,.078).applyQuaternion(player.camera.quaternion).add(player.camera.position)
  assert.ok(socket.distanceTo(player.point(side+'Hand'))<.01)
}
player.root.position.x=.325
mio.root.position.x=-.325
for(let i=0;i<300;i++){
  const speed=i<30?0:.95
  player.step({speed,link:-1,look:-.68})
  mio.step({speed,link:1,look:.7})
  const gap=player.point('LeftHand').distanceTo(mio.point('RightHand'))
  assert.ok(gap<.10&&gap>.04,'Linked wrist distance '+gap)
}
console.log('Locomotion, crouch, interrupted transitions, viewfinder and linked walk passed.')
