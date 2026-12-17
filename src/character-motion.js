import {AnimationMixer, BufferAttribute, Euler, MathUtils, Matrix4, Quaternion, Vector3} from 'three'

const {clamp,damp,smoothstep}=MathUtils
const {sin,cos,PI,abs,min,max,atan2,sqrt}=Math
const V=(x,y,z)=>new Vector3(x,y,z)
const Q=(x,y,z)=>new Quaternion().setFromEuler(new Euler(x,y,z,'YXZ'))
const up=V(0,1,0)
const idle='F_Standing_Idle_001',variation='F_Standing_Idle_Variations_'
const walk='F_Walk_002',brisk='F_Walk_003',back='F_Walk_Backwards_001'
const jog='F_Jog_001',run='F_Run_001',low='F_Crouch_Walk_001',hold='CrouchHold'
// Approximate planted foot velocity (m/s) and number of gait cycles per clip.
const gait={
  [walk]:[1.2,3],[brisk]:[1.45,3],[back]:[1.18,3],
  [jog]:[2.86,1],[run]:[4.44,1],[low]:[1.78,2]
}

function player(model) {
  const mixer=new AnimationMixer(model.scene)
  const clips=new Map(model.animations.map(c=>[c.name,c]))
  clips.set(hold,clips.get(low).clone())
  const active=new Map()
  let current,fade=0,duration=0
  return function play(name,dt,speed,reverse,reset){
    if(reset){
      mixer.stopAllAction()
      active.clear()
      current=null
    }
    if(current!==name){
      // A reversal can interrupt an existing dissolve. Keep the live weights,
      // including the third action, so the bind pose never leaks through.
      for(const entry of active.values())entry.start=entry.action.weight
      if(!active.has(name)){
        const action=mixer.clipAction(clips.get(name)).reset().play()
        if(gait[current]&&gait[name]){
          const prev=active.get(current).action
          const phase=prev.time/prev.getClip().duration*gait[current][1]%1
          action.time=phase*action.getClip().duration/gait[name][1]
        }
        if(name===hold){action.time=1/24;action.paused=true}
        active.set(name,{action,start:0})
      }
      duration=!current?0:gait[name]&&gait[current] ? .15 :
        gait[name]||gait[current]||name===hold||current===hold ? .24 : .48
      current=name
      fade=0
    }
    fade+=dt
    const t=duration?smoothstep(fade,0,duration):1
    for(const [key,{action,start}] of active){
      const target=key===name
      if(!target&&t===1){action.stop();active.delete(key);continue}
      action.setEffectiveWeight(start*(1-t)+(target?t:0))
      if(target&&gait[key]){
        const rate=clamp(speed/gait[key][0],.38,key===back?2:1.65)
        action.timeScale=reverse?-rate:rate
      }
    }
    mixer.update(dt)
    return (active.get(low)?.action.weight??0)+(active.get(hold)?.action.weight??0)
  }
}

// A bag without replacement gives each character a different rhythm without
// replaying a gesture at the boundary between two bags.
function idleSequence(isMio,animations){
  let bag=[],last,gesture,remaining,wait,suspended=false
  function reset(){
    gesture=null
    wait=(isMio?2.7:3.8)+Math.random()*1.5
  }
  reset()
  return (dt,blocked,preview,resetTime)=>{
    if(resetTime||blocked||preview){
      if(!suspended||resetTime)reset()
      suspended=true
      return preview?variation+preview:idle
    }
    suspended=false
    if(gesture){
      remaining-=dt
      if(remaining>0)return gesture
      gesture=null
      wait=4.5+Math.random()*3
    }
    wait-=dt
    if(wait>0)return idle
    if(!bag.length)bag=['001','003','007']
    let i=Math.floor(Math.random()*bag.length)
    if(bag[i]===last)i=(i+1)%bag.length
    last=bag.splice(i,1)[0]
    gesture=variation+last
    remaining=animations.find(c=>c.name===gesture).duration-.25
    return gesture
  }
}


// Actor-space transforms. The imported +Z facing rig lives below a -Z gameplay root.
function point(bone,root){
  const offset=V()
  for(let b=bone;b!==root;b=b.parent)offset.applyQuaternion(b.quaternion).add(b.position)
  return offset
}
function rotation(bone,root){
  const q=new Quaternion()
  for(let b=bone;b!==root;b=b.parent)q.premultiply(b.quaternion)
  return q
}

// Both rigs use local +Y along the limbs. Rotate the sampled pose towards
// the target instead of discarding the original bone roll.
function solve(root,end,target,pole,orient,weight){
  if(weight<=0)return
  const lower=end.parent,upper=lower.parent
  const axis=target.clone().sub(point(upper,root))
  const a=lower.position.length(),b=end.position.length()
  const d=clamp(axis.length(),abs(a-b)+.001,a+b-.0002)
  axis.normalize()
  const h=(a*a-b*b+d*d)/(2*d)
  const bend=pole.addScaledVector(axis,-pole.dot(axis)).normalize()
    .multiplyScalar(sqrt(max(0,a*a-h*h))).addScaledVector(axis,h)
  const fore=axis.multiplyScalar(d).sub(bend).normalize()
  const parent=rotation(upper.parent,root)
  function align(q,direction){
    const from=up.clone().applyQuaternion(q)
    return q.premultiply(new Quaternion().setFromUnitVectors(from,direction))
  }
  const shoulder=align(parent.clone().multiply(upper.quaternion),bend.normalize())
  const elbow=align(shoulder.clone().multiply(lower.quaternion),fore)
  upper.quaternion.slerp(parent.invert().multiply(shoulder),weight)
  lower.quaternion.slerp(shoulder.invert().multiply(elbow),weight)
  end.quaternion.slerp(elbow.invert().multiply(orient),weight)
}

// No finger bones were exported. Build a curl for each palm in bind space,
// only on the distal fingers. Keep the thumb free behind the camera body.
function makeGrips(body,limbs,isMio){
  const geo=body.geometry,{position,skinIndex,skinWeight}=geo.attributes
  const p=V(),v=V()
  geo.morphTargetsRelative=true
  geo.morphAttributes.position=limbs.map(({hand})=>{
    const joint=body.skeleton.bones.indexOf(hand)
    const toPalm=body.skeleton.boneInverses[joint].clone().multiply(body.bindMatrix)
    const fromPalm=toPalm.clone().invert()
    const delta=new BufferAttribute(new Float32Array(position.count*3),3)
    const knuckle=isMio ? .118 : .094,radius=isMio ? .031 : .017
    for(let i=0;i<position.count;i++){
      if(skinIndex.getX(i)!==joint||skinWeight.getX(i)<.5)continue
      p.fromBufferAttribute(position,i)
      v.copy(p).applyMatrix4(toPalm)
      if(v.y<=knuckle||v.z>.022)continue
      const arc=(v.y-knuckle)/radius,d=radius-v.z
      v.y=knuckle+d*sin(arc)
      v.z=radius-d*cos(arc)
      v.applyMatrix4(fromPalm).sub(p)
      delta.setXYZ(i,v.x,v.y,v.z)
    }
    return delta
  })
  body.updateMorphTargets()
  return body.morphTargetInfluences
}

export function createMotion(root,model,camera){
  const play=player(model),nextIdle=idleSequence(!camera,model.animations)
  const bones={},sampled=[]
  let body
  model.scene.traverse(b=>{
    if(b.isSkinnedMesh&&b.material.name.endsWith('_Body'))body=b
    if(!b.isBone)return
    bones[b.name]=b
    sampled.push([b,b.quaternion.clone()])
  })
  const {Head,Neck,Spine,Spine2}=bones
  const limbs=['Left','Right'].map((side,i)=>{
    const s=i?1:-1
    const grip=new Quaternion().setFromRotationMatrix(
      new Matrix4().makeBasis(V(0,s,0),V(0,0,-1),V(-s,0,0)))
    return {s,grip,hand:bones[side+'Hand'],foot:bones[side+'Foot'],terrain:0}
  })
  const curls=makeGrips(body,limbs,!camera)
  let last=-1,yaw=0,gaze=0,brace=0,walking=false,crouched=false,inspection=0
  return function animate(dt,state={}){
    const {time=max(0,last)+dt,speed=0,forward=1,strafe=0,pitch=0,turn=0,look=0,
      hurt=0,wet=0,health=1,fear=0,aim=0,crouch=0,interact=0,link=0,
      linkWeight=1,dialogue,speaking,ground,idleVariant}=state
    const reset=time<last-.01||last<0
    last=time
    if(reset){yaw=gaze=brace=inspection=0;walking=crouched=false}
    walking=speed>(walking ? .055 : .13)
    crouched=crouch>(crouched ? .24 : .46)
    const backwards=forward<-.1
    const targetYaw=walking?atan2(strafe*(backwards?1:-1),abs(forward)):0
    yaw=damp(yaw,targetYaw,13,dt)
    model.scene.rotation.y=PI+yaw
    const alert=max(hurt,fear,clamp((.38-health)*3,0,1))
    const busy=walking||crouched||aim>.035||interact>.02||abs(turn)>.18||
      alert>.25||link||dialogue||speaking
    let clip=nextIdle(dt,busy,idleVariant,reset)
    if(crouched)clip=walking?low:hold
    else if(walking){
      if(backwards)clip=back
      else if(speed>3.48)clip=run
      else if(speed>2.52)clip=jog
      else clip=speed>1.98?brisk:walk
    }else if(dialogue)clip='F_Talking_Variations_'+dialogue

    // AnimationMixer may skip unchanged tracks (paused crouch, zero dt).
    // Remove the previous procedural layer before sampling the next pose.
    for(const [b,q] of sampled)b.quaternion.copy(q)
    const duck=play(clip,dt,speed,crouched&&backwards,reset)
    for(const [b,q] of sampled)q.copy(b.quaternion)
    root.userData.motion=clip

    const reach=interact*(1-aim)
    const breath=sin(time*(1.75+.65*alert)+(!camera?1.9:0))
    const attention=clamp(-.58*look+.21*turn,-.62,.62)*(1-aim)
    gaze=damp(gaze,attention,9,dt)
    const bow=.36*reach+.17*hurt+.07*alert+.025*wet
    // The capture folds much lower than the game's 1.10 m crouch eye line.
    Spine.rotateX(bow+.012*breath-.39*duck)
    Neck.rotateX(.18*duck)
    Spine2.rotateY(-yaw*.36+.12*gaze)
    Spine2.rotateZ(.045*turn+.08*hurt)
    Neck.rotateY(.44*gaze-.22*yaw)
    Head.rotateY(.44*gaze-.17*yaw)
    Head.rotateX(-.65*pitch+.17*duck+.14*reach-.13*hurt+.013*breath+
      (speaking ? .043*sin(time*6.4) : 0))

    // Match uneven steps relative to the terrain under the actor, keeping
    // the chapter's floor, boardwalk and water offsets intact.
    if(ground){
      const base=ground(root.position.x,root.position.z),angle=root.rotation.y
      for(const limb of limbs){
        const {foot,s}=limb
        const p=point(foot,root)
        const dy=ground(root.position.x+p.x*cos(angle)+p.z*sin(angle),
          root.position.z+p.z*cos(angle)-p.x*sin(angle))-base
        limb.terrain=damp(reset?0:limb.terrain,clamp(dy,-.16,.2),24,dt)
        if(abs(limb.terrain)<.001)continue
        p.y+=limb.terrain
        solve(root,foot,p,V(.12*s,0,-1).applyAxisAngle(up,yaw),rotation(foot,root),1)
      }
    }

    // The camera is constrained by two wrist sockets. The left hand is free
    // to gesture, reach for a clue or take Mio's hand when not aiming.
    const effort=smoothstep(speed,2.35,3.7)
    brace=damp(brace,max(effort,alert*.65),10,dt)
    inspection=damp(inspection,(!busy&&!idleVariant&&clip===idle)?
      smoothstep(sin(time*.57-.8),.58,1):0,5,dt)
    const support=max(aim,brace,inspection)*(1-reach)*(1-(link===-1?linkWeight:0))
    if(camera){
      // The bind-space chest also faces +Z. Remove that half turn before
      // using camera-local offsets, and damp lean during the deep crouch.
      const chest=rotation(Spine2,root).multiply(Q(0,PI,0))
      const lean=new Quaternion().slerp(chest,.77-.55*crouch)
      const carry=point(Spine2,root).add(V(.137-.096*support+.06*reach,
        -.193+.11*brace+.128*inspection+.012*breath,-.286-.035*support).applyQuaternion(lean))
      const tilt=Q(.72*pitch,0,0)
      const finder=point(Head,root).add(V(.026,.023,-.19).applyQuaternion(tilt))
      camera.position.copy(carry).lerp(finder,aim)
      camera.position.z-=.105*sin(PI*aim)
      camera.quaternion.copy(lean).multiply(
        Q(-.26+.18*brace+.42*inspection,-.09*(1-support),-.06*(1-support))).slerp(tilt,aim)
      Head.rotateX(inspection*.25*(1-aim))
    }
    for(const {s,hand,grip} of limbs){
      const finger=s>0?1:0
      curls[finger]=0
      if(camera){
        const weight=s>0?1:support
        if(weight>0){
          curls[finger]=weight
          const socket=V(s*.083,-.011,.078).applyQuaternion(camera.quaternion).add(camera.position)
          solve(root,hand,socket,V(s*.52,-1,.44),camera.quaternion.clone().multiply(grip),weight)
        }
        if(s<0&&reach>0){
          const target=point(hand.parent.parent,root).add(V(-.025,-.28,-.383))
          solve(root,hand,target,V(-.4,-1,.4),Q(-.64,.12,.45).multiply(grip),reach)
        }
      }
      if(link===s){
        const wrist=V(s*.294,.948+.012*s+.01*sin(time*3.4),-.052-s*.019)
        const clasp=Q(-PI/2-s*.35,PI/2,0).multiply(grip)
        solve(root,hand,wrist,V(s*.28,0,1),clasp,linkWeight)
        curls[finger]=linkWeight*.72
      }
    }
  }
}
