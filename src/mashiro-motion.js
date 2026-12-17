import { Vector3, Quaternion, Euler } from 'three'

const { sin, cos, PI, abs, min, max, sqrt, exp, atan2, hypot } = Math
const tau = PI * 2, down = new Vector3(0,-1,0), up = new Vector3(0,1,0)
const V = (x=0,y=0,z=0) => new Vector3(x,y,z)
const Q = (x=0,y=0,z=0) => new Quaternion().setFromEuler(new Euler(x,y,z,'YXZ'))
const clamp = (v,l=0,h=1) => max(l,min(h,v))
const mix = (a,b,x) => a+(b-a)*x
function smooth(a,b,x) {
  const u=clamp((x-a)/(b-a))
  return u*u*(3-2*u)
}
const follow = (a,b,rate,dt) => mix(a,b,1-exp(-rate*dt))
const angle = a => atan2(sin(a),cos(a))

// Analytic damped spring. A separate state per link keeps a long, wet lock
// from moving as one rigid pendulum, even at widely varying frame rates.
function spring(value=0) {
  let velocity=0
  return (goal,frequency,damping,dt) => {
    const a=frequency*damping, w=frequency*sqrt(1-damping*damping)
    const f=exp(-a*dt), c=cos(w*dt), s=sin(w*dt)/w, gap=value-goal
    value=goal+f*((c+a*s)*gap+s*velocity)
    velocity=f*((c-a*s)*velocity-s*frequency*frequency*gap)
    return value
  }
}

// Metres, Y up, actor forward -Z. Work in actor space: the entire scene
// needn't update its world matrices several times to solve the two grips.
export function createMotion(root,bones,camera) {
  const {Pelvis:hips,Spine:spine,Chest:chest,Neck:neck,Head:head,Jaw:jaw}=bones
  function point(node,offset=V()) {
    for(let b=node;b!==root;b=b.parent) offset.applyQuaternion(b.quaternion).add(b.position)
    return offset
  }
  function rotation(node) {
    const q=new Quaternion()
    for(let b=node;b!==root;b=b.parent) q.premultiply(b.quaternion)
    return q
  }
  // A pole projected onto the bend plane determines the knee/elbow.
  // Preserve the limb's twist through the bend instead of independently
  // rotating each segment from straight down (unstable near a folded arm).
  function solve(a,b,c,target,pole,endRotation,twist=0) {
    const l=b.position.length(), r=c.position.length()
    const axis=target.clone().sub(point(a))
    const d=clamp(axis.length(),abs(l-r)+.001,l+r-.0004)
    axis.normalize()
    const h=(l*l-r*r+d*d)/(2*d)
    const side=pole.addScaledVector(axis,-pole.dot(axis)).normalize()
    const bend=side.multiplyScalar(sqrt(max(0,l*l-h*h))).addScaledVector(axis,h)
    const fore=axis.multiplyScalar(d).sub(bend).normalize()
    const upper=new Quaternion().setFromUnitVectors(down,bend.normalize())
    if(twist) upper.multiply(Q(0,twist,0))
    const lower=new Quaternion().setFromUnitVectors(bend,fore).multiply(upper)
    a.quaternion.copy(rotation(a.parent).invert()).multiply(upper)
    b.quaternion.copy(upper.invert()).multiply(lower)
    c.quaternion.copy(lower.invert()).multiply(endRotation)
  }
  const legs=[-1,1].map(s=>{
    const ankle=bones['Ankle'+s], p=point(ankle)
    return {s,ankle,shin:bones['Shin'+s],thigh:bones['Thigh'+s],toe:bones['Toe'+s],
      hem:bones['Hem'+s],hemPitch:spring(),hemSwing:spring(),offset:s>0?0:.5,
      width:abs(p.x),height:p.y,plant:V(p.x,0,0),step:false,footYaw:0,terrain:0}
  })
  const arms=legs.map(({s})=>({s,collar:bones['Clavicle'+s],upper:bones['Shoulder'+s],
    lower:bones['Elbow'+s],hand:bones['Wrist'+s],
    fingers:Array.from({length:4},(_,i)=>[bones['Finger'+s+'-'+i],bones['Knuckle'+s+'-'+i]])}))
  const hair=[-2,-1,0,1,2].map(k=>({k,chain:['Nape','Lock','Tip'].map(name=>
    ({bone:bones[name+k],sway:spring(),sweep:spring()}))}))
  const ties=legs.map(({s})=>({s,base:bones['Ribbon'+s],end:bones['Tail'+s],
    twist:spring(),sway:spring(),flutter:spring(),lift:spring()}))
  const height=hips.position.y, last=root.position.clone()
  let oldYaw=root.rotation.y, phase=.068, breath=0, clock=0, prevTime=-1
  let pace=0, effort=0, effortRun=0, crouched=0, reaching=0, gaze=0, alert=0
  let pivot=0, swingYaw=0, leftSupport=0, nextBlink=1.9, blink=0, eyes=0
  const inertia=spring(),bank=spring(),heft=spring(),balance=spring(),flinch=spring()
  const heading=V(0,0,-1)
  return function update(dt,state={}) {
    const {time=clock,speed=0,forward=1,strafe=0,pitch=0,look=0,hurt=0,wet=0,
      aim=0,fear=0,water=0,interact=0,crouch=0,health=1,ground,linkWeight=1}=state
    dt=clamp(dt,0,.1)
    const yaw=root.rotation.y, deltaYaw=angle(yaw-oldYaw)
    const travel=root.position.clone().sub(last).setY(0).applyAxisAngle(up,-yaw)
    const reset=time<prevTime-.1 || travel.length()>.62 || abs(deltaYaw)>1.45
    const virtual=travel.lengthSq()<1e-10 || reset
    if(virtual) travel.set(strafe,0,-forward).normalize().multiplyScalar(speed*dt)
    last.copy(root.position);oldYaw=yaw;prevTime=time
    if(reset) {
      phase=.068; pace=effort=effortRun=pivot=0
      for(const foot of legs){foot.step=false;foot.plant.set(foot.s*foot.width,0,0);foot.footYaw=0}
    }
    clock+=dt
    const t=clock, wade=clamp(water/.31), injured=smooth(.39,.035,health)
    const rawTurn=!reset && dt>0 && abs(deltaYaw)>.00001 ? deltaYaw/(4.6*dt) : (state.turn||0)
    const turn=bank(clamp(rawTurn,-1,1),15,.78,dt)
    const motion=clamp(speed/.73), running=smooth(2.3,3.72,speed)
    const braking=inertia(clamp((speed-pace)*.64,-1,1),14,.72,dt)
    pace=follow(pace,speed,15,dt)
    effort=follow(effort,motion,13,dt)
    effortRun=follow(effortRun,running,10,dt)
    crouched=follow(crouched,crouch,21,dt)
    reaching=follow(reaching,interact,21,dt)
    const low=crouched, reach=reaching*(1-aim), run=effortRun
    const pain=flinch(hurt,32,.66,dt), guarding=injured*(.55+.45*sin(t*2.6))
    alert=follow(alert,clamp(fear+pain*.63),8,dt)
    if(speed>.02 && travel.lengthSq()>1e-9) {
      // Do not renormalize after filtering. An instant reversal passes
      // through zero stride rather than flipping the swing contact.
      heading.lerp(travel.clone().normalize(),1-exp(-dt*18))
    }
    const side=heading.x, ahead=-heading.z, lateral=abs(side)
    // Rotate the pelvis into side steps, leaving the gaze on the target.
    // A soft fold near pure strafing avoids a flip on diagonal reversals.
    const flank=-side*(1.08-.26*abs(ahead))*mix(-.78,1,smooth(-.53,-.03,ahead))
    pivot=follow(pivot,flank*motion,14,dt)
    const turning=smooth(.09,.48,abs(turn))*(1-motion)
    const moving=max(motion,turning)
    const duty=.548-.242*run+.047*low+.032*wade-.043*lateral*effort
    const frequency=v=>(.71+.46*min(v,2.28)+.123*max(0,v-2.28))*(1+.16*low+.065*wade+.09*lateral)
    const cadence=frequency(speed)
    const cycle=max(cadence*min(1,speed/.41),turning*1.28)
    phase=(phase+dt*cycle)%1
    const stride=clamp(pace/max(.83,frequency(pace)),0,2.08)
    const action=max(effort,turning*.6)
    const sway=cos(tau*(phase-.23))*action
    const split=cos(tau*(phase+.02))*action
    const front=split*ahead
    breath+=dt*(1.61+.68*effort+1.92*run+1.45*alert+.47*injured)
    const inhale=sin(breath)+.15*sin(2*breath-.55), air=sin(breath-.53)
    const free=(1-action)*(1-aim)*(1-low)*(1-reach)
    const idle=(.76*sin(.84*t-.7)+.24*sin(1.59*t+.3))*free
    const shift=balance(idle*.024+sway*(.029-.014*run)-.021*turn,22,.72,dt)
    const beat=cos(tau*2*(phase-.01-.062*run))
    const rise=effort*mix(-.025-.021*beat,-.028-.043*beat,run)
    const scan=free*(.072*sin(t*.88)+.056*sin(t*1.64+.32))
    const attention=clamp(-.53*look+.42*turn+scan,-.78,.78)*(1-aim)
    gaze=follow(gaze,attention,10,dt)
    eyes=follow(eyes,attention,31,dt)
    const bow=-.085*braking-.17*run*ahead-.29*low-.46*reach-.19*pain-.125*injured
    hips.position.set(shift,height-.012+rise-.24*low-.084*reach-.052*pain-.034*guarding+.002*air,
      .105*low+.051*reach-.019*braking+.006*idle)
    hips.rotation.set(-.045-.08*low+.24*bow,pivot+.147*front-.04*idle,-.043*sway-.046*idle,'YXZ')
    spine.rotation.set(-.033+.53*bow-.015*air,-.25*pivot-.188*front+.12*idle+.108*turn,
      .044*sway+.055*idle+.09*guarding+.063*turn,'YXZ')
    chest.rotation.set(.018+.23*bow-.025*inhale+.094*pain+.057*alert,
      -.34*pivot-.103*front+.045*idle+.125*aim+.12*gaze-.059*reach,
      .054*turn+.047*reach-.038*run*side+.021*sin(breath-.74),'YXZ')
    // Align head in actor space to stabilize it against the torso's counter-rotation.
    neck.rotation.set(-.33*bow+.015*air,.41*gaze+.108*pivot,.023*sin(t*1.35)-.023*idle,'YXZ')
    const sight=Q(-.049-.49*reach+.105*pain-.11*guarding+.67*pitch+.014*air+.013*sin(1.87*t),
      gaze+.069*pivot-.028*front,.026*sin(.96*t+.72)+.045*turn+.121*pain)
    head.quaternion.copy(rotation(neck).invert()).multiply(sight)
    jaw.rotation.x=-.009-.01*inhale-.041*alert-.064*pain-.029*run
    if(t>=nextBlink){
      blink=.178
      nextBlink=t+2.8+1.18*sin(t*2.41)+.7*cos(t*.69)-.44*alert
    }
    blink=max(0,blink-dt)
    root.userData.blink=clamp(smooth(0,.106,blink)*smooth(.178,.106,blink)+.71*pain)
    for(const {s} of legs) {
      const eye=bones['Eye'+s], brow=bones['Brow'+s]
      eye.rotation.set(.031*sin(t*1.45)+.19*pitch-.044*reach,
        clamp(eyes-gaze+.082*eyes+.021*sin(t*3.23),-.28,.28),0)
      brow.rotation.z=-s*(.113*alert+.071*injured-.018*air)
    }

    // The support contact travels in world space, even when the actor turns.
    // The other boot follows a Hermite swing to the predicted next footprint.
    // A stationary review turntable uses a virtual displacement at the same speed.
    let ceiling=height+.09
    for(const foot of legs) {
      const {s,plant,thigh,shin,ankle}=foot
      const q=(phase+foot.offset)%1, step=q>=duty
      const u=clamp((q-duty)/(1-duty)), flight=sin(PI*u)
      const footAngle=pivot-s*(.082+.108*low)
      const neutral=V(s*(foot.width+.029*low+.016*reach+.021*lateral*effort),0,.013*s+.047*low)
        .applyAxisAngle(up,pivot)
      const landing=neutral.clone().addScaledVector(heading,stride*(duty*.5-(step?q-1:q)))
      if(!reset) {
        plant.applyAxisAngle(up,-deltaYaw).sub(travel)
        foot.footYaw=angle(foot.footYaw-deltaYaw)
      }
      if(foot.step && !step) { plant.copy(landing);foot.footYaw=footAngle }
      foot.step=step
      const stopped=1-smooth(.025,.32,moving)
      const close=1-exp(-dt*stopped*(step?16:9))
      plant.lerp(neutral,close)
      foot.footYaw+=angle(footAngle-foot.footYaw)*close
      if(!step && plant.distanceTo(neutral)>.95) plant.copy(neutral)
      const blend=smooth(0,1,u)
      const target=plant.clone().lerp(landing,blend)
      const footYaw=foot.footYaw+angle(footAngle-foot.footYaw)*blend
      // Prevent leg crossover under abrupt reversal. Regular forward steps
      // never enter this guard, keeping the support foot perfectly stationary.
      target.applyAxisAngle(up,-pivot)
      target.x=s*max(.038,target.x*s)
      target.applyAxisAngle(up,pivot)
      const terrain=ground?.(root.position.x+cos(yaw)*target.x+sin(yaw)*target.z,
        root.position.z+cos(yaw)*target.z-sin(yaw)*target.x)
      const dy=Number.isFinite(terrain)?clamp(terrain-root.position.y,-.22,.23):0
      foot.terrain=follow(foot.terrain,dy,step?22:47,dt)
      const toeOff=.39+.35*run, strike=.182-.086*run
      const roll=step ? mix(-toeOff,strike,smooth(.19,.9,u))-.124*flight :
        strike*(1-smooth(0,duty*.255,q))-toeOff*smooth(duty*.605,duty,q)
      const pitchFoot=roll*action*mix(-.59,1,smooth(-.78,-.05,ahead))*(.57+.43*abs(ahead))*(1-.51*low)
      // Roll the sole about the heel or front of the boot, not the ankle.
      const pivotZ=pitchFoot>0?.046:-.151
      const lift=(.055+.126*run+.047*wade+.019*low+.49*max(0,foot.terrain))*flight**1.45*action
      const r=Q(pitchFoot,footYaw,0)
      target.add(V(0,foot.height,-pivotZ).applyQuaternion(r))
      target.add(V(0,foot.terrain+lift,pivotZ).applyAxisAngle(up,footYaw))
      foot.target=target;foot.rotation=r
      const hip=point(thigh), reachLength=shin.position.length()+ankle.position.length()-.002
      const span=hypot(target.x-hip.x,target.z-hip.z)
      const limit=target.y+sqrt(max(.1,reachLength**2-span**2))-hip.y+hips.position.y
      ceiling=min(ceiling,limit+.26*flight*action)
    }
    // A smooth minimum eases the body down before full leg extension.
    const floorLimit=max(height-.17-.239*low-.072*reach,ceiling)
    const easeDown=max(0,.038-abs(hips.position.y-floorLimit))
    hips.position.y=min(hips.position.y,floorLimit)-easeDown**2/.152
    for(const {s,thigh,shin,ankle,toe,target,rotation:r,hem,hemPitch,hemSwing} of legs) {
      solve(thigh,shin,ankle,target,V(.135*s,0,-1).applyAxisAngle(up,pivot),r,pivot)
      toe.rotation.x=clamp(-r.x*.26,0,.117)
      const knee=thigh.rotation.x, drape=hemPitch(knee,21,.64+wet*.24,dt)
      const billow=hemSwing(.54*thigh.rotation.z-.096*turn+.043*side*effort,17,.65+wet*.21,dt)
      hem.rotation.set(.81*knee+.12*drape-.051*run+.008*sin(breath+s),
        -.046*front,billow+s*(.021+.026*effort+.048*low),'YXZ')
    }

    // The right hand always bears the camera. During a sprint the left
    // hand cups it; a raised finder is centred under the right eye.
    leftSupport=follow(leftSupport,max(run,alert*.58)*(1-reach),10,dt)
    const clasp=clamp(max(leftSupport,smooth(0,.7,aim)))*(1-(state.link===-1?linkWeight:0))
    const lift=heft(.165*run+.059*alert+.109*pain+.026*braking,15,.73,dt)
    const swing=cos(tau*(phase-.044))*effort
    const carry=point(chest,V(.158-.11*clasp+.067*reach+.013*sway,-.257+lift+.02*swing+.204*low+.063*reach,-.266-.026*clasp+.03*swing-.088*low-.041*reach))
    const finder=point(head,V(.028,.001,-.181))
    camera.position.copy(carry).lerp(finder,aim)
    camera.position.z-=.094*sin(aim*PI)
    camera.quaternion.copy(rotation(chest)).multiply(Q(-.35+.26*clasp+.05*sway+.013*air,
      -.11+.057*swing,-.087+.081*clasp-.044*turn)).slerp(Q(.72*pitch,0,0),aim)
    for(const {s,collar,upper,lower,hand,fingers} of arms) {
      const right=s>0, linked=state.link===s?linkWeight:0
      const grip=(right?1:clasp)*(1-linked)
      collar.rotation.set(0,s*(.095*grip+.142*aim-.115*s*swing+.21*reach*(right?0:1)),
        s*(.033*inhale+.083*alert+.091*aim-.046+.047*pain),'YXZ')
      const span=point(upper)
      const arc=-.464*swing*ahead-.173-.086*alert-.149*low
      const wrist=span.clone().add(V(s*(.077+.021*effort+.015*inhale+.046*low),-.485*cos(arc)+.051*alert+.059*low,.485*sin(arc)))
      const freeHand=Q(.165-.94*arc,-.095,.09)
      const protect=max(.79*pain,injured)*(1-reach)
      wrist.lerp(point(chest,V(-.091,-.129,-.197)),protect)
      freeHand.slerp(Q(.73,.52,1.09),protect)
      wrist.lerp(span.clone().add(V(.047,-.253,-.418)),reach)
      freeHand.slerp(Q(1.04,.23,.09),reach)
      const grasp=1.73+.91*aim
      // Place the heel of the palm at the side of the 146 mm body.
      const socket=V(s*.096,.001+.059*cos(grasp),.059*sin(grasp)-.004).applyQuaternion(camera.quaternion).add(camera.position)
      wrist.lerp(socket,grip)
      freeHand.slerp(camera.quaternion.clone().multiply(Q(grasp,s*.017,-s*.036)),grip)
      if(linked) {
        wrist.lerp(V(s*.327,.834+.009*sin(time*3.4),-.069),linked)
        freeHand.slerp(Q(.236,.09,s*.15),linked)
      }
      solve(upper,lower,hand,wrist,V(s*(.37+.27*aim),-1,.84-1.24*aim),freeHand)
      const thumb=bones['Thumb'+s]
      if(thumb) thumb.rotation.set(mix(-.16,.008-.061*aim,grip),-.25*s*grip,s*(.08*grip-.072*alert*(1-grip)))
      for(let f=0;f<fingers.length;f++){
        const [finger,knuckle]=fingers[f]
        const curl=.26*linked+.153*alert+.041*air-.088*reach
        finger.rotation.set((1.5-f)*mix(.039,.007,grip),0,s*mix(-.066-.021*f-curl,.014+.03*f,grip))
        knuckle.rotation.z=-s*mix(.128+.029*f+curl,.49+.011*f,grip)
      }
    }

    // Keep the wet lengths behind the blouse. The bow follows the head
    // but the streaming ends resolve relative to the shoulders and gravity.
    const flutter=(1-.44*wet), drag=.61+.27*wet
    for(const {k,chain} of hair) {
      let lateral=-.29*turn-.098*sway-.039*idle+.13*side*effort
      let lift=.058+.165*run+.042*effort+.072*braking+.024*beat*effort
      for(let i=0;i<chain.length;i++) {
        const link=chain[i]
        lateral=link.sway(lateral+.026*flutter*sin(t*2.1+k*.73-i),17-i*2,drag,dt)
        lift=link.sweep(lift+.018*sin(t*3.1+k*.65-i),19-i*2,drag,dt)
        link.bone.rotation.set(-max(.001,lift)*(.39+i*.16),.056*gaze-.013*front,
          lateral*(.35+.14*i),'YXZ')
      }
    }
    const relative=sight.clone().invert().multiply(rotation(chest))
    for(const {s,base,end,sway,twist,lift,flutter:tail} of ties) {
      const swing=sway(-.194*turn-.078*swayForStep(phase,effort)+.036*s+.034*sin(2.6*t+s),14,drag,dt)
      const trailing=lift(.104+.234*run+.078*effort+.03*sin(2*breath+s)+.057*braking,13,drag,dt)
      base.quaternion.copy(relative).multiply(Q(-trailing,twist(.12*gaze-.14*turn,16,drag,dt),swing))
      end.rotation.set(-.43*trailing,.12*sin(2.86*t+s)*flutter,
        tail(swing+.085*flutter*sin(4.1*t+1.46*s),11,drag,dt),'YXZ')
    }
  }
}

function swayForStep(phase,effort) {
  return sin(tau*(phase-.065))*effort
}
