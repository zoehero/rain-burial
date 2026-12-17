// All times in seconds, distances in metres. This module has no scene, DOM or audio dependencies.
export const FILMS = [
  { name:'白梅', damage:20, reload:1.18, desc:'寻常银盐胶卷。保持对焦，待灵力蓄满再拍摄。' },
  { name:'朱砂', damage:34, reload:1.43, desc:'朱砂掺入乳剂，驱灵力强，回卷较慢。' },
  { name:'月蚀', damage:49, reload:0.78, desc:'月蚀之夜封存的底片。感光极快，驱灵力最强。' },
]
export const UPGRADES = [
  { name:'镜筒', max:3, costs:[100,180,290], desc:'每级提高 15% 摄影威力，延伸一米有效距离。' },
  { name:'聚灵', max:3, costs:[100,160,250], desc:'每级提高 25% 聚灵速度与 10% 满蓄力加成。' },
  { name:'连写', max:3, costs:[90,150,240], desc:'缩短回卷时间，延长致命摄影后的连写时限。' },
  { name:'缚咒', max:3, costs:[110,180,280], desc:'蓄力八成以上时，暂时束缚镜头内的怨灵。' },
]
export const SPIRITS = [
  {name:'守铃巫女', hp:100, speed:0.95, damage:21, reach:2.7, warn:1.65, points:110},
  {name:'沉水女', hp:136, speed:1.05, damage:22, reach:2.9, warn:1.4, points:140},
  {name:'旧馆女将', hp:120, speed:1.43, damage:23, reach:2.6, warn:1.35, points:125},
  {name:'垂发女', hp:152, speed:1.18, damage:25, reach:3.4, warn:1.5, points:155},
  {name:'折影', hp:102, speed:1.35, damage:19, reach:3, warn:1.21, points:130},
  {name:'雨葬之主', hp:570, speed:1.31, damage:27, reach:4.9, warn:1.68, points:500},
]

const clamp = x => Math.max(0,Math.min(1,x))
const decay = (x,dt) => Math.max(0, x-dt)
const ease = (x,y,k) => y+(x-y)*Math.exp(-k)
const flat = () => 0
const copy = x => JSON.parse(JSON.stringify(x))

function phase(g,state,duration=0) {
  g.state = state
  g.timer = 0
  g.duration = duration
  g.windup = 0
  g.attack = 0
}

// Distance to the closest point between chest and brow, measured in camera space.
// Accounts for hills, walls the spirits pass through, and very close enemies filling the lens.
function framing(g,p,limit) {
  const dx=g.x-p.x, dz=g.z-p.z
  const forward= -dx*Math.sin(p.yaw)-dz*Math.cos(p.yaw)
  const right=dx*Math.cos(p.yaw)-dz*Math.sin(p.yaw)
  if (forward<=0) return 0
  const vertical=g.y-p.y-p.eyeHeight
  const height=g.type===5 ? 1.2 : 1
  const top = Math.atan2(vertical+1.66*height, forward)
  const bottom = Math.atan2(vertical+0.81*height, forward)
  const tilt = Math.max(0, p.pitch-top, bottom-p.pitch)
  const angle = Math.atan2(Math.max(0,Math.abs(right)-0.135*height),forward)
  const distance = Math.hypot(dx,dz,vertical+1.34*height)
  const error = Math.hypot(angle/.315, tilt/.31)
  return clamp(1-error*error) * clamp((limit-distance)/1.35)
}

function beginVeil(g,offset,range,duration) {
  g.warpAngle=offset
  g.warpDist=range
  phase(g,'veil',duration)
}

function strike(g,p) {
  // Lock the lunge once committed. A sidestep or a quick retreat can evade it.
  const dx=p.x-g.x, dz=p.z-g.z
  const d=Math.hypot(dx,dz) || .001
  g.startX=g.x
  g.startZ=g.z
  g.destX=p.x-.55*dx/d
  g.destZ=p.z-.55*dz/d
  g.impact=false
  phase(g,'lunge',.55)
}

function normal(g,p) {
  const dx=g.x-p.x,dz=g.z-p.z, d=Math.hypot(dx,dz)
  if (d<.001) return [-Math.sin(p.yaw),-Math.cos(p.yaw),d]
  return [dx/d,dz/d,d]
}

function fatalFrame(g) {
  return g.state==='warn' && g.duration-g.timer<=.58
}

export class Combat {
  constructor(send=()=>{},saved=null) {
    this.hp=100
    this.wet=0
    this.meds=2
    this.ammo=[18,4,1]
    this.points=0
    this.upgrades=[0,0,0,0]
    this.film=0
    this.nextId=1
    this.seed=0x1a2f
    this.clear()
    if(saved) Object.assign(this,copy(saved))
    this.send=send
    this.ground=flat
    this.player=null
    this.target=null
    this.fatal=false
    this.events=[]
  }

  clear() {
    this.ghosts=[]
    this.fear=this.cooldown=this.invincible=this.burst=0
    this.charge=this.focus=this.tracking=0
    this.target=null
    this.fatal=false
    this.player=null
  }

  save() {
    const {send,ground,events,player,target,fatal,...state}=this
    return copy(state)
  }

  random() {
    // Deterministic after loading a save, independent of renderer frame rate.
    this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0
    return this.seed/4294967296
  }

  spawn(type,x,z) {
    const def=SPIRITS[type]
    const g={
      type, x, z, y:this.ground(x,z), id:this.nextId++,
      hp:def.hp, maxHp:def.hp, visibility:0, windup:0, attack:0, hit:0, dead:0,
      age:0, side:this.random()<.5 ? 1 : -1, rage:0, turns:0, bind:0,
    }
    phase(g,'emerge',.78)
    this.ghosts.push(g)
    this.send('ghost',this.at(g))
    return g
  }

  at(g) {
    return {x:g.x,y:g.y+1.2,z:g.z,id:g.id,type:g.type,ghost:g}
  }

  flush() {
    const events=this.events
    this.events=[]
    for (const [name,data] of events) this.send(name,data)
  }

  cost(i) { return UPGRADES[i]?.costs[this.upgrades[i]] ?? Infinity }

  upgrade(i) {
    const price=this.cost(i)
    if (this.hp<=0 || this.points<price) return false
    this.points-=price
    this.upgrades[i]++
    this.send('ok',{})
    return true
  }

  heal() {
    if (this.hp<=0 || this.hp>=100 || this.meds<1) return false
    this.meds--
    this.hp=Math.min(this.hp+55,100)
    this.wet=Math.max(0,this.wet-.18)
    this.send('heal',{})
    return true
  }

  nextFilm() {
    for (let i=1;i<=FILMS.length;i++) {
      const k=(this.film+i)%FILMS.length
      if(this.ammo[k]>0) return k
    }
    return -1
  }

  changeFilm(index=this.nextFilm()) {
    if (this.hp<=0 || this.film===index || !(this.ammo[index]>0)) return false
    this.film=index
    this.cooldown=Math.max(this.cooldown,.32)
    this.send('reload',{})
    return true
  }

  update(dt,{x,y,z,yaw,pitch=0,aim=false,water=0,indoor=false,speed=0,ground=flat,chapter=1,eyeHeight=1.55}) {
    if(this.hp<=0) return
    this.player={x,y,z,yaw,pitch,aim,water,indoor,speed,chapter,eyeHeight}
    this.ground=ground
    // Substeps keep warnings, wetness and collisions stable at low rendering rates.
    const n=Math.max(1,Math.ceil(dt*60))
    for(let i=0;i<n && this.hp>0;i++) this.step(dt/n,this.player)
    this.flush()
  }

  step(dt,p) {
    const soak=p.water>.025 ? .047+p.water*.12 : p.indoor ? -.017 : .006+p.speed*.001
    this.wet=clamp(this.wet+dt*soak)
    this.invincible=decay(this.invincible,dt)
    this.cooldown=decay(this.cooldown,dt)
    this.burst=decay(this.burst,dt)
    let panic=0, expired=false
    for (const g of this.ghosts) {
      g.hit=decay(g.hit,dt*2.7)
      if(g.hp<=0) {
        g.dead=clamp(g.dead+dt/1.2)
        if(g.dead>=1) expired=true
        continue
      }
      this.haunt(g,p,dt)
      g.y=this.ground(g.x,g.z)
      const d=Math.hypot(g.x-p.x,g.z-p.z)
      panic=Math.max(panic,clamp((13-d)/13+g.windup*.42+g.attack))
    }
    if(expired) this.ghosts=this.ghosts.filter(g=>g.dead<1)
    this.fear=ease(this.fear,panic,dt*(panic>this.fear ? 3.7 : .9))
    this.track(dt)
  }

  track(dt) {
    let target=null, score=0, focus=0
    this.fatal=false
    for (const g of this.ghosts) {
      g.accuracy=0
      // Use physical manifestation, not opacity. Shadow spirits are only readable through the lens.
      if (!this.player.aim || g.hp<=0 || g.state==='veil' || g.visibility<.09) continue
      const accuracy=framing(g,this.player,16+this.upgrades[0])
      if(accuracy<=.025) continue
      g.accuracy=accuracy
      const critical=fatalFrame(g)
      if (critical) this.fatal=true
      const weight=accuracy+(critical?1:0)+(this.tracking===g.id ? .1 : 0)
      if(weight>score) {
        score=weight
        focus=accuracy
        target=g
      }
    }
    if (target) {
      if(this.tracking && this.tracking!==target.id) this.charge*=.55
      this.tracking=target.id
      const rate=(.38+.45*focus)*(1+.25*this.upgrades[1])
      this.charge=clamp(this.charge+dt*rate)
    } else {
      this.charge=decay(this.charge,dt*(this.player.aim ? .52 : 1.18))
      if(this.charge<=0) this.tracking=0
    }
    this.focus=focus
    this.target=target
  }

  haunt(g,p,dt) {
    const def=SPIRITS[g.type]
    g.age+=dt
    g.bind=decay(g.bind,dt)
    if(g.bind>0) return
    const [nx,nz,d]=normal(g,p)
    const seen=framing(g,p,30)>.01
    const previous=g.timer
    g.timer+=dt
    const f=clamp(g.timer/(g.duration||1))
    const threat=1+.28*this.wet
    let alpha=p.aim ? .93 : (.42+.23*this.wet)
    if(g.type===3 && !p.aim) alpha*=.42
    if(g.type===4 && !p.aim) alpha=0
    if(g.type===5) alpha=.91
    switch(g.state) {
      case 'emerge':
        alpha*=f
        if(f>=1) phase(g,'pursue')
        break
      case 'pursue': {
        let speed=def.speed*threat, reach=def.reach, strafe=0
        const t=g.timer
        // Distinct stalking rules. Phasing is intentionally independent of solid collisions.
        switch(g.type) {
          case 0: // Attendant waits under the bell, then glides in a shallow arc.
            if (g.turns===0 && t<1.35 && d>4) speed=.04
            strafe=.35*Math.sin(1.5*t)
            break
          case 1: // Drowned spirit dives under the water, surfacing near the player.
            if(t>1.6 && d>4.4) {
              beginVeil(g,.32*g.side,3.85,.96)
              return
            }
            if(p.water>0) speed*=1.48
            break
          case 2: // The innkeeper follows sound, crossing the wall after a noisy escape.
            speed*=p.speed>2.1 ? 1.82 : p.speed<.7 ? .72 : 1
            if(t>2.2 && d>5.2 && p.speed>1.6) {
              beginVeil(g,1.8*g.side,3.9,.81)
              return
            }
            strafe=.52*g.side
            break
          case 3: // Hair shrouds her face. She advances rapidly when unobserved.
            speed*=seen && p.aim ? .79 : 2.15
            if(seen && !p.aim) alpha=.03
            if(!seen && d>6.5 && t>1.7) {
              beginVeil(g,2.94*g.side,3.65,.84)
              return
            }
            break
          case 4: // The folded shadow moves only in short, violent bursts.
            speed*=(t%1.29)<.36 ? 3.62 : .025
            strafe=Math.sin(4.4*t)*.82
            if(p.aim) alpha=.68+.23*Math.sin(t*7)
            break
          case 5: // Three tides. The last closes the gap at twice the speed of the first.
            speed*=1+.42*g.rage
            strafe=Math.sin(g.age*1.3)*(.48+.4*g.rage)
            reach+=g.rage*.35
            if(t>2.6 && d>7) {
              beginVeil(g,g.side*(.25+.6*this.random()),5.8,1)
              return
            }
            break
        }
        if (d<reach || (t>7 && d<reach+1)) {
          phase(g,'warn',def.warn-.19*g.rage)
          this.events.push(['bell',this.at(g)])
          return
        }
        // The wetter the lens, the more likely a second approach from the flank.
        if(t>2.5 && this.wet>.64 && d>4.8 && g.type!==0 && this.random()<dt*.21*this.wet) {
          beginVeil(g,.68*g.side,4.4,.85)
          return
        }
        g.x-=dt*(nx*speed-nz*strafe)
        g.z-=dt*(nz*speed+nx*strafe)
        break
      }
      case 'veil':
        alpha*=Math.abs(f*2-1)**2
        if(previous<.5*g.duration && f>=.5) {
          const a=p.yaw+g.warpAngle
          g.x=p.x-g.warpDist*Math.sin(a)
          g.z=p.z-g.warpDist*Math.cos(a)
          g.side*=-1
          this.events.push(['ghost',this.at(g)])
        }
        if(f>=1) phase(g,'pursue')
        break
      case 'warn':
        g.windup=f
        alpha=.68+f*.32
        if(f>=1) {
          if(d<def.reach+1.65) strike(g,p)
          else phase(g,'retreat',.8)
        }
        break
      case 'lunge': {
        alpha=1
        g.attack=Math.sin(f*Math.PI)
        const advance=1-(1-clamp(f/.6))**2
        g.x=g.startX+advance*(g.destX-g.startX)
        g.z=g.startZ+advance*(g.destZ-g.startZ)
        if(!g.impact && f>=.54) {
          g.impact=true
          if(d<(g.type===5 ? 1.93 : 1.38)) this.hurt(g)
        }
        if(f>=1) {
          g.turns++
          phase(g,'retreat',g.type===5 ? 1.55 : 2.15)
        }
        break
      }
      case 'retreat':
        if(d<3.95) {
          const speed=3.88*(1-f)
          g.x+=dt*nx*speed
          g.z+=dt*nz*speed
        }
        if(f>=1) {
          if(g.type===3 || g.type===4 || g.type===5)
            beginVeil(g,g.side*(.24+this.random()*.65),g.type===5 ? 6 : 4.5,.93)
          else phase(g,'pursue')
        }
        break
    }
    g.visibility=clamp(ease(g.visibility,alpha,dt*12))
  }

  hurt(g) {
    if(this.invincible>0 || this.hp<=0) return
    const damage=Math.min(this.hp,Math.round(SPIRITS[g.type].damage*(1+.26*this.wet+.12*g.rage)))
    this.hp-=damage
    this.wet=clamp(this.wet+(g.type===1 ? .52 : .21))
    this.invincible=1.45
    this.charge=0
    this.events.push(['hit',{...this.at(g),damage}])
    if(!this.hp) this.events.push(['death',{}])
  }

  shoot() {
    if(!this.player?.aim || this.hp<=0 || this.cooldown>0) return null
    const danger=this.ghosts.some(g=>g.hp>0)
    if(danger && this.ammo[this.film]<=0) {
      const index=this.nextFilm()
      if(index>=0) {
        this.film=index
        this.send('reload',{})
      } else if(!this.fatal) {
        this.send('empty',{})
        return null
      }
    }
    const emergency=danger && this.ammo[this.film]<=0
    const film=emergency ? 0 : this.film
    if(danger && !emergency) this.ammo[film]--
    const photo={film,hits:0,kills:0,damage:0,fatal:this.fatal,burst:this.burst>0,
      charge:this.charge,focus:this.focus,emergency}
    const targets=this.ghosts.filter(g=>g.hp>0 && g.accuracy>0)
    for(const g of targets) this.expose(g,photo,targets.length)
    if(photo.fatal) this.burst=1.82+this.upgrades[2]*.34
    this.cooldown=!danger ? .57 : (this.burst>0 ? .39 : FILMS[film].reload)*(1-.094*this.upgrades[2])
    this.charge=this.burst>0 ? .57 : 0
    this.track(0)
    this.events.unshift([photo.fatal?'fatal':'shutter',photo])
    this.flush()
    return photo
  }

  expose(g,photo,count) {
    const critical=fatalFrame(g)
    const distance=Math.hypot(g.x-this.player.x,g.y-this.player.y,g.z-this.player.z)
    const proximity=.75+.6*clamp((12-distance)/10)
    const charge=Math.max(critical ? .86 : 0, photo.charge)
    const power=.65+charge*(.99+.1*this.upgrades[1])
    const glass=(1+.15*this.upgrades[0])*(1+.45*this.wet)
    const timing=critical ? 2.28 : photo.burst ? 1.28 : 1
    const group=1+Math.min(3,count-1)*.17
    const raw=FILMS[photo.film].damage*power*(.46+.59*g.accuracy)*proximity*glass*timing*group
    const threshold=g.type===5 ? (2-g.rage)*g.maxHp/3 : 0
    const damage=Math.min(Math.round(raw),g.hp-threshold)
    g.hp-=damage
    g.hit=1
    photo.hits++
    photo.damage+=damage
    if(g.hp<=0) {
      photo.kills++
      phase(g,'dissolve')
      g.visibility=1
      const points=SPIRITS[g.type].points+(critical ? 45 : 0)+(count-1)*15
      this.points+=points
      this.events.push(['banish',{...this.at(g),damage,points}])
    } else if(g.type===5 && g.hp===threshold) {
      g.rage++
      g.bind=0
      beginVeil(g,g.side*(.37+.2*g.rage),6.4,1.04)
    } else if(critical) {
      phase(g,'retreat',2.25)
    } else if(charge>=.8 && g.state!=='lunge') {
      g.bind=.19*this.upgrades[3]
    }
  }
}
