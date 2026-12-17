import {asset} from './assets.js'
import {Score} from './score.js'
// The audio sprite is built by 音频制作/脚本/foley.py. The runtime adds directional
// sources, acoustic obstructions, room responses and a reactive soundscape.
const TAU = Math.PI * 2
const rnd = (a, b) => a + Math.random() * (b - a)
const int = n => Math.floor(Math.random() * n)
const clamp = v => Math.min(1, Math.max(0, v || 0))
const uiSounds = new Set(['nav','ok','start','pause','page','pickup','save','puzzle','heal','end','death'])
const target = (param,v,t,lag=.045) => param.setTargetAtTime(v,t,lag)
const gain = (c, amount, bus) => {
  const g = c.createGain()
  g.gain.value = amount
  if (bus) g.connect(bus)
  return g
}

function response(c, seconds, reflections) {
  // Early reflections at image-source delays followed by diffuse decaying
  // noise. Energy-normalized per ear, with increasing high-frequency loss.
  const rate = c.sampleRate
  const ir = c.createBuffer(2,Math.ceil(seconds*rate),rate)
  let seed = 37
  for(let ear=0;ear<2;ear++){
    const a = ir.getChannelData(ear)
    let mem = 0, energy = 0
    for(let i=Math.round(reflections[0]*.0018*rate);i<a.length;i++){
      seed = Math.imul(seed,1664525) + 1013904223 | 0
      const t = i/a.length
      mem += (.61 - .48*t) * (seed/2147483648 - mem)
      a[i] = mem * Math.exp(-6.9*t)
      energy += a[i]**2
    }
    for(let i=0; i<a.length; i++) a[i] *= .85/Math.sqrt(energy)
    reflections.forEach((ms,j) => {
      const sample = Math.round((ms+ear*(j%2 ? 1.5 : -.9))*.001*rate)
      a[sample] += (j%2 ? -.33 : .33)/(1+j*.2)
    })
  }
  const reverb = c.createConvolver()
  reverb.normalize = false
  reverb.buffer = ir
  return reverb
}

function shielded(p, q, boxes) {
  // Slab test on the direct sound path, including the source and ear heights
  // when the host provides them. Partial blockage filters away consonants.
  const dx = q.x - p.x || 1e-8, dz = q.z - p.z || 1e-8
  let walls = 0
  for (const b of boxes) {
    if(!(b.width>0 && b.depth>0)) continue
    const fx = (b.x - p.x)/dx, rx = .5*b.width/Math.abs(dx)
    const fz = (b.z - p.z)/dz, rz = .5*b.depth/Math.abs(dz)
    const start=Math.max(.02, fx-rx, fz-rz), end=Math.min(.98, fx+rx, fz+rz)
    if(start >= end) continue
    if(Number.isFinite(b.height) && (b.yBase??0)+b.height < p.y+(q.y-p.y)*(start+end)*.5) continue
    if (++walls===2) break
  }
  return walls
}

const defaultState = {chapter:0,x:0,y:0,z:10,yaw:0,indoor:false,water:0,speed:0,hp:100,fear:0,aim:0,paused:false,ghosts:[]}

export class Sound {
  constructor() {
    this.volume = .78
    this.music = .8
    this.state = defaultState
    this.spatial = new Set()
    this.walls = []
    this.loops = {}
    this.voices = new WeakMap()
    this.stride = 0
    this.side = 1
    this.quietUntil = 0
    this.ear = {x:0,y:1.56,z:10}
    this.lastRoom = -1
    this.pending = []
    this.preload = this.fetchBank()
  }

  async fetchBank() {
    try {
      return await Promise.all(['json','mp3'].map(async ext=>{
        const r = await fetch(asset('sound.'+ext))
        if(!r.ok) throw new Error('sound.'+ext+' HTTP '+r.status)
        return ext==='json' ? r.json() : r.arrayBuffer()
      }))
    } catch (error) { console.warn('Sound bank unavailable',error); return null }
  }

  start(context) {
    if(this.ctx){
      if(this.ctx.state==='suspended' && !this.ctx.startRendering) this.ctx.resume?.()
      return this.ready
    }
    if(!context?.createGain && !window.AudioContext && !window.webkitAudioContext) return
    const c = this.ctx = context?.createGain ? context : new (window.AudioContext || window.webkitAudioContext)({latencyHint:'interactive'})
    if(c.state==='suspended' && !c.startRendering) c.resume?.()
    this.master = gain(c, this.volume, c.destination)
    const comp = c.createDynamicsCompressor()
    comp.threshold.value = -13
    comp.knee.value = 9
    comp.ratio.value = 5
    comp.attack.value = .002
    comp.release.value = .22
    comp.connect(this.master)
    this.score = new Score(c,comp,this.music)
    this.score.update(this.state)
    this.direct = gain(c,1,comp)
    this.world = gain(c,1,comp)
    this.weather = gain(c,1,this.world)
    this.air = c.createBiquadFilter()
    this.air.type = 'lowpass'
    this.air.frequency.value = 14500
    this.air.Q.value = -.7
    this.air.connect(this.weather)
    this.send = gain(c,1)
    const early = response(c,.78,[9,14,22,25,36,47])
    const late = response(c,2.68,[41,52,83,117,148,169])
    this.short = gain(c,.12,this.world)
    this.long = gain(c,.33,this.world)
    this.send.connect(early).connect(this.short)
    this.send.connect(late).connect(this.long)
    this.ready = this.loadBank()
    return this.ready
  }

  async loadBank() {
    const files = await this.preload
    if(!files) return false
    try {
      this.spans = files[0]
      this.buffer = await this.ctx.decodeAudioData(files[1])
      // Asynchronous phase and rate decorrelate the two ears without synthetic
      // widening. Rain patter, low wind and roof impacts remain independent.
      for(const key of ['rain','wind','eaves']) {
        const layer = this.loops[key] = gain(this.ctx,0,this.air)
        for (const pan of [-.89,.89]) {
          this.sample(key,1,pan<0 ? .967 : 1.039,{pan,loop:true,bus:layer,phase:pan<0 ? .11 : .67})
        }
      }
      const river = this.loops.falls = gain(this.ctx,0,this.weather)
      this.sample('falls',1,1,{pos:{x:-13,y:1.7,z:-24},loop:true,bus:river,ref:7})
      this.update(0,this.state)
      for(const e of this.pending) if(this.ctx.currentTime-e.t<1.6) this.play(e.name,e.pos)
      this.pending.length = 0
      return true
    } catch (error) {console.warn('Audio decode failed',error);return false}
  }

  setVolume(level,music=this.music) {
    this.volume = clamp(level)
    this.music = clamp(music)
    this.score?.setVolume(this.music)
    if(this.ctx) target(this.master.gain,this.volume,this.ctx.currentTime,.017)
  }

  replayEnding() {
    if(this.state.ending)this.score?.change('ending',true)
  }

  preloadEnding() {
    this.score?.preload('ending')
  }

  startEndingMusic() {
    if(!this.ctx) this.start()
    this.state={...this.state,ending:true}
    this.score?.change('ending',false)
  }

  fadeOutEnding(duration=1.6) {
    if(!this.score) return
    this.score.revision++
    this.score.name=null
    this.score.fadeOut(duration)
  }

  setObstacles(boxes=[]) {
    this.walls=boxes
    this.nextAcoustic = 0
  }

  position(source, now, first=false) {
    const {pan,pos,filter,line} = source
    const x=pos.x??0, y=pos.y??1.47, z=pos.z??0
    const walls = shielded(this.ear,{x,y,z},this.walls)
    const d = Math.hypot(x-this.ear.x,y-this.ear.y,z-this.ear.z)
    const cutoff = (walls>1 ? 610 : walls ? 1480 : 16700)/(1+.025*d)
    for (const [param,val] of [[pan.positionX,x],[pan.positionY,y],[pan.positionZ,z],[filter.frequency,cutoff],[line.gain.gain,line.gainLevel*(walls>1?.34:walls?.59:1)]]) {
      if(first) param.value=val
      else target(param,val,now,.055)
    }
  }

  // Shared routing for synthesized partials and the recorded result of our
  // offline models. Tail graph is detached when the source expires.
  connect(src,level,o) {
    const c = this.ctx
    const line = {gain:gain(c,level,o.bus || this.world),gainLevel:level}
    let branch
    if(o.pos) {
      const pan = c.createPanner()
      pan.panningModel = 'HRTF'
      pan.distanceModel = 'inverse'
      pan.refDistance = o.ref || 2.15
      pan.rolloffFactor = .8
      const filter=c.createBiquadFilter()
      filter.type='lowpass'
      filter.Q.value=-1.3
      src.connect(filter).connect(pan).connect(line.gain)
      branch={pan,filter,pos:o.pos,line}
      this.position(branch,c.currentTime,true)
      this.spatial.add(branch)
    } else if(o.pan) {
      const pan = c.createStereoPanner()
      pan.pan.value = o.pan
      src.connect(pan).connect(line.gain)
    } else src.connect(line.gain)
    if(o.wet) line.gain.connect(gain(c,o.wet,this.send))
    src.onended=()=>{
      if(branch) this.spatial.delete(branch)
      src.disconnect()
      line.gain.disconnect()
    }
    return line
  }

  sample(name,level,rate=1,o={}) {
    if(!this.buffer) return
    const [offset,len]=this.spans[name]
    const c = this.ctx
    const src = c.createBufferSource()
    src.buffer = this.buffer
    src.playbackRate.value = rate
    this.connect(src,level,o)
    const now=c.currentTime+(o.delay||0)
    if(o.loop) {
      src.loop = true
      src.loopStart = offset
      src.loopEnd = offset+len
      src.start(now,offset+len*(o.phase||0))
    } else src.start(now,offset,len)
    return src
  }

  // Small hanging chime. Slightly inharmonic partials decay independently.
  chime(freq,vol,duration,delay=0,pan=0,bus=this.direct) {
    const c=this.ctx, t=c.currentTime+delay
    for(const [r,g,d] of [[1,1,1],[2.034,.32,.68],[3.89,.125,.42],[5.27,.073,.3]]) {
      const osc=c.createOscillator()
      osc.frequency.value=freq*r
      const voice = gain(c,0)
      const p = c.createStereoPanner()
      p.pan.value=pan
      osc.connect(voice).connect(p).connect(bus)
      voice.gain.setValueAtTime(0,t)
      voice.gain.linearRampToValueAtTime(vol*g,t+.004)
      voice.gain.exponentialRampToValueAtTime(.00001,t+duration*d)
      osc.start(t)
      osc.stop(t+duration*d+.015)
    }
  }

  play(name,pos) {
    const c=this.ctx
    if(!c || !this.volume) return
    if(pos && !Number.isFinite(pos.x)) pos=undefined
    const now=c.currentTime, bus=uiSounds.has(name)?this.direct:this.world
    if(!this.buffer && name!=='nav' && name!=='ok' && name!=='pause') {
      if(this.pending.length<6) this.pending.push({name,pos,t:now})
      return
    }
    const fx=(key,level,rate=1,wet=.36,delay=0,pan=0)=>this.sample(key,level,rate,{bus,wet,delay,pan,pos})
    const bell=(f,g,d=2,delay=0,pan=0)=>this.chime(f,g,d,delay,pan,bus)
    switch(name) {
      case 'nav':
        if(now-(this.lastNav??-1)<.052) break
        this.lastNav=now
        bell(739.99,.018,.48)
        if(this.buffer)fx('drop1',.082,1.37,.12)
        break
      case 'ok':
        bell(493.88,.031,1.48)
        bell(987.77,.012,1.1,.051)
        if(this.buffer)fx('drop0',.15,1.1,.23)
        break
      case 'pause':
        bell(369.99,.045,.89)
        break
      case 'start':
        fx('temple',.53,.89,.95)
        fx('veil',.19,.82,.96)
        break
      case 'page': fx('paper',.39,rnd(.9,1.1),.09); break
      case 'pickup':
        fx('cloth0',.36,.83)
        bell(587.33,.045,1.57)
        bell(880,.045,1.73,.13,.17)
        break
      case 'door': fx('door',.84,rnd(.81,1.04),.77); break
      case 'camera': fx('camera',.65,rnd(.89,1.12),.24); break
      case 'shutter':
      case 'fatal': {
        const fatal = name==='fatal'
        if(now-(this.lastShot??-1)>.04) {
          fx('shutter',1.02,rnd(.94,1.03),.71)
          this.lastShot=now
        }
        if(fatal) {
          this.quietUntil=Math.max(this.quietUntil,now+1.17)
          fx('thud',.59,.76,.43,.025)
          fx('veil',.47,1.74,.87,.04)
          bell(1174.66,.058,2.64,.08,-.29)
          bell(1181.2,.051,2.53,.09,.29)
        }
        break
      }
      case 'empty': fx('empty',.56,1,.18); break
      case 'reload': fx('reload',.52,rnd(.92,1.03),.31); break
      case 'hit':
        fx('thud',.78,rnd(.9,1.02),.45)
        fx('gasp',.73,rnd(.89,1.04),.42,.039)
        this.quietUntil=now+.84
        break
      case 'death':
        fx('pulse',.79,.81,.42)
        fx('pulse',.64,.69,.54,.93)
        fx('exhale',.57,.77,.91,.26)
        fx('temple',.48,.62,1.2,.42)
        this.quietUntil=now+3.7
        break
      case 'heal':
        fx('cloth1',.47,.9)
        fx('drop2',.76,.83,.91,.08)
        fx('exhale',.29,.91,.26,.23)
        break
      case 'save': case 'puzzle':
        fx('drop0',.5,.91,.76)
        bell(440,.06,2.1,.08,-.27)
        bell(659.25,.058,2.43,.27,.32)
        if(name==='puzzle') {
          bell(880,.043,2.77,.54)
          fx('creak',.4,.59,.66,.43)
        }
        break
      case 'ghost':
        fx('hush',.52,rnd(.64,1.02),1.15)
        fx('veil',.35,.56,1.24)
        this.quietUntil=Math.max(this.quietUntil,now+1.83)
        break
      case 'banish':
        fx('veil',.63,.77,1.42)
        fx('exhale',.57,.64,1,.26)
        fx('drop1',.62,.6,1.3,1.01)
        break
      case 'bell': {
        const pitch=this.state.chapter===4 && pos ? (pos.x < -1 ? 1.34 : pos.x > 1 ? .89 : 1.12) : 1
        fx('temple',.83,pitch,1.05)
        break
      }
      case 'end':
        fx('temple',.26,.92,.6)
        break
    }
  }

  listener(s,now) {
    const c=this.ctx, l=c.listener
    const e=this.ear={x:s.x,y:s.y+1.56,z:s.z}
    const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw)
    if(l.positionX){
      for(const [p,v] of [[l.positionX,e.x],[l.positionY,e.y],[l.positionZ,e.z],[l.forwardX,fx],[l.forwardZ,fz]]) target(p,v,now,.019)
    } else {
      l.setPosition(e.x,e.y,e.z)
      l.setOrientation(fx,0,fz,0,1,0)
    }
    if(now>=this.nextAcoustic) {
      for(const source of this.spatial) this.position(source,now)
      this.nextAcoustic=now+.084
    }
  }

  room(s,now) {
    if(this.lastRoom!==s.chapter){
      this.lastRoom=s.chapter
      this.nextDrop=now+rnd(.4,1.5)
      this.nextWhisper=now+rnd(11,19)
      this.nextBreath=now+.53
      this.breathLoad=0
      this.panting=false
      this.nextPulse=now
      this.nextQuiet=now+rnd(19,31)
      this.nextBell=now+rnd(21,39)
      this.nextAcoustic=0
      this.quietUntil=0
      this.stride=0
      this.inhaling=true
      this.closeVoice=false
      this.lastStep=-1
      this.lastMove=-1
    }
    const cave=s.chapter===4
    const house=s.indoor||s.chapter===2
    const menu=s.chapter===0
    const soft=menu?.74:1
    const phase=.83+.17*Math.sin(.49*now+Math.sin(now*.37))
    const aim=clamp(s.aim)
    const quiet=now<this.quietUntil
    const mix=(g,v,fade=.55)=>target(g.gain,v,now,fade)
    mix(this.short,cave?.27:house?.64:.14)
    mix(this.long,cave?.89:house?.26:.44)
    mix(this.world,s.ending?0:s.paused&&!menu?.11:1,s.ending?.45:.094)
    mix(this.weather,(quiet?.036:1)*(1-aim*.42),quiet?.116:.62)
    mix(this.loops.falls,s.chapter===3?.56:cave?.11:0)
    mix(this.loops.rain,(cave?.011:house?.046:.143)*phase*soft)
    mix(this.loops.eaves,house&&!cave?.146:0)
    mix(this.loops.wind,(cave?.058:house?.054:.133)*(.74+.26*Math.sin(.17*now))*soft)
    target(this.air.frequency, (house?4320:cave?1250:14700) * (1-.39*aim),now,.42)
  }

  body(s,dt,now,risk) {
    const effort=clamp((s.speed-1)/3)
    const panic=clamp(risk*.73+(1-clamp(s.hp/100))*.71+effort*.31)
    // Exertion builds over a sprint and recedes slowly after stopping.
    const load=Math.max(panic,clamp((s.speed-2.32)/1.5))
    this.breathLoad+=(load-this.breathLoad)*(1-Math.exp(-dt/(load>this.breathLoad?1.3:4.2)))
    this.panting=this.breathLoad>(this.panting?.34:.59)
    if(s.speed>.12) {
      if(now-this.lastMove>.37) this.stride=.78
      this.lastMove=now
      this.stride+=dt*s.speed/(.58+effort*.31)
      if(this.stride>=1 && now-this.lastStep>.17) {
        this.stride%=1
        this.lastStep=now
        this.side=-this.side
        this.foot=((this.foot||0)+1+int(3))%4
        const wet=s.water>.012
        const wood=s.indoor||s.chapter===2
        const mat=wet?'splash':wood?'wood':'stone'
        const power=(.25+effort*.28)*(.63+.37*clamp(s.speed))
        this.sample(mat+this.foot,power*(wet?.73:1),rnd(.92,1.08),{wet:.42,pan:.145*this.side})
        this.sample('cloth'+int(2),power*.26,rnd(.89,1.23),{pan:-this.side*.21,delay:.074})
        if(mat==='wood' && Math.random()<.21) this.sample('creak',.119,rnd(.66,1.13),{wet:.6,delay:.086,pan:.21*this.side})
      }
    }
    if(now>=this.nextBreath) {
      const exertion=Math.max(this.breathLoad,panic)
      const rate=rnd(.96,1.04)*(1+exertion*(this.panting?.08:.18))
      const pair=this.panting?['pantIn','pantOut']:['inhale','exhale']
      const spacing=this.panting?(this.inhaling?.58:.86):(this.inhaling?1.79:2.7)
      this.sample(pair[this.inhaling?0:1],(.048+exertion*.17)*(1-.66*clamp(s.aim)),rate,{wet:.12,pan:this.inhaling?-.091:.071})
      this.nextBreath=now+spacing/rate*rnd(.96,1.07)
      this.inhaling=!this.inhaling
    }
    if(now>=this.nextPulse && panic>.12) {
      this.sample('pulse',Math.min(.58,panic*.55),.88+panic*.23)
      this.nextPulse=now+60/(64+83*panic)
    }
  }

  around(s,d,angle,height) {
    return {x:s.x-d*Math.sin(s.yaw+angle), y:s.y+height,z:s.z-d*Math.cos(s.yaw+angle)}
  }

  atmosphere(s,now,risk) {
    const cave=s.chapter===4
    const house=s.indoor||s.chapter===2
    if(now>=this.nextQuiet) {
      this.quietUntil=now+rnd(1.2,3.8)
      this.nextQuiet=now+rnd(26,48)
      if(Math.random()<.49) this.nextWhisper=now+1.1
    }
    if(now>=this.nextDrop && now>this.quietUntil) {
      const wood=!cave&&house&&Math.random()<.33
      this.sample(wood?'creak':'drop'+int(3),wood?.24:.19,rnd(.69,1.18),{
        pos:this.around(s,rnd(.9,5.5),rnd(0,TAU),wood?.12:rnd(.1,2.5)),wet:.91
      })
      this.nextDrop=now+(cave?rnd(.52,2.6):house?rnd(2.1,5.3):rnd(.75,3.1))
    }
    if(now>=this.nextWhisper) {
      const close = this.closeVoice = !this.closeVoice
      const sound = close ? (Math.random()<.45?'inhale':'whisper') : (Math.random()<.67?'cry':'whisper2')
      // Use an over-shoulder reflection with no visible emitter. The source is
      // left behind when the player turns to look, preserving its world angle.
      const location=this.around(s,close?1.46:rnd(7,13),Math.PI+(int(2)?1:-1)*rnd(.38,1.24),1.57)
      this.sample(sound,close?.21:.57,rnd(.78,1.01),{pos:location,wet:close?.28:1.35})
      this.nextWhisper=now+rnd(18,37)-risk*8
    }
    if(now>=this.nextBell) {
      if(s.chapter===1 || s.chapter===4) {
        this.sample('temple',.32,cave?.73:.98,{pos:{x:1,y:4,z:-29},ref:6,wet:1.3})
      } else if(house) {
        this.sample('door',.34,.66,{pos:{x:-4,y:1,z:-9},wet:1.2})
      } else this.sample('veil',.33,.45,{pos:{x:-9,y:0,z:-18},wet:1.1})
      this.nextBell=now+rnd(42,71)
    }
  }

  spirits(s,now) {
    let risk=clamp(s.fear)
    for(const g of s.ghosts||[]) {
      if(!g || g.dead || !Number.isFinite(g.x) || !Number.isFinite(g.z)) continue
      const d=Math.hypot(g.x-s.x,g.z-s.z)
      if(d>19) continue
      risk=Math.max(risk,clamp(1-d/9))
      const voice=this.voices.get(g)||{next:now+rnd(.61,2.06),winding:false}
      const type=Number(g.type)||0
      const pitch=[.96,.87,.75,.89,.63,.56][type]||.8
      // Also works if the game sends new snapshots instead of stable objects.
      voice.pos ??= { get x(){return g.x}, get y(){return (g.y||0)+1.5}, get z(){return g.z} }
      const wind=Number(g.windup)>.025
      if(wind && !voice.winding && now-(this.lastWarning??-2)>1.02) {
        this.lastWarning=now
        this.sample('inhale',.57,1.35+pitch*.41,{pos:voice.pos,wet:.96})
        this.sample('veil',.33,1.68,{pos:voice.pos,wet:.68})
      }
      voice.winding=wind
      if(now>=voice.next && now-(this.lastSpirit??-5)>2.51) {
        const key=['whisper2','cry','whisper','hush','exhale','cry'][type]||'hush'
        this.sample(key,.42,pitch*rnd(.96,1.05),{pos:voice.pos,wet:1.02})
        this.lastSpirit=now
        voice.next=now+rnd(4.8,9.1)
      }
      this.voices.set(g,voice)
    }
    return risk
  }

  update(dt,state) {
    this.state={...defaultState,...state}
    this.score?.update(this.state)
    if(!this.ctx || !this.buffer) return
    const now=this.ctx.currentTime,s=this.state
    this.room(s,now)
    this.listener(s,now)
    if(!s.chapter || s.ending || s.paused || s.hp<=0 || !this.volume) return
    const risk=this.spirits(s,now)
    this.body(s,Math.min(.25,Math.max(0,dt||0)),now,risk)
    this.atmosphere(s,now,risk)
  }
}
