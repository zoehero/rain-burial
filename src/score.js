import {asset} from './assets.js'

// Periodic handles are encoded on both ends by 音频制作/脚本/score.py.
const guard=.12
// Run music through the game's compressor and master mute, outside the
// spatial effects and room reverb. Only decode the cues the player reaches.
export class Score {
  constructor(ctx,output,volume){
    this.ctx=ctx
    this.level=ctx.createGain()
    this.level.gain.value=volume
    this.focus=ctx.createGain()
    this.filter=ctx.createBiquadFilter()
    this.filter.type='lowpass'
    this.filter.Q.value=-1
    this.filter.frequency.value=19000
    this.filter.connect(this.focus).connect(this.level).connect(output)
    this.cache=new Map()
    this.revision=0
  }

  setVolume(value){
    this.level.gain.setTargetAtTime(value,this.ctx.currentTime,.025)
  }

  get endingTime(){
    return this.current?.name==='ending'?this.ctx.currentTime-this.current.since:0
  }

  async load(name,retry){
    const response=await fetch(asset('audio/'+name+'.mp3'),{
      cache:retry?'reload':'default',signal:AbortSignal.timeout?.(25000)
    })
    if(!response.ok)throw new Error(name+' HTTP '+response.status)
    return this.ctx.decodeAudioData(await response.arrayBuffer())
  }

  preload(name){
    if(this.cache.has(name))return this.cache.get(name)
    const pending=this.load(name,false).catch(error=>{
      if(this.cache.get(name)===pending)this.cache.delete(name)
      console.warn('Music preload failed',name,error)
      return null
    })
    this.cache.set(name,pending)
    return pending
  }

  fadeOut(duration){
    if(!this.current)return
    const {source,fade}=this.current,now=this.ctx.currentTime
    fade.gain.cancelScheduledValues(now)
    fade.gain.setValueAtTime(fade.gain.value,now)
    fade.gain.setTargetAtTime(0,now,Math.max(.03,duration/5))
    try{source.stop(now+duration*1.5)}catch{}
    this.current=null
  }

  async change(name,replay=false,retry=false){
    const revision=++this.revision
    this.name=name
    if(this.current?.name===name&&!replay)return
    // The last shrine bell should decay into silence even if the vocal
    // takes time to load. A skip changes the picture, never the song.
    if(name==='ending'||this.current?.name==='ending')this.fadeOut(replay ? .12 : 1.7)
    const pending=this.cache.get(name)||this.load(name,retry)
    this.cache.set(name,pending)
    let buffer
    try{
      buffer=await pending
    }catch(error){
      if(this.cache.get(name)===pending)this.cache.delete(name)
      if(revision!==this.revision)return
      if(!retry){
        setTimeout(()=>{if(revision===this.revision)this.change(name,replay,true)},1400)
        return
      }
      // Preserve the chapter track on a failed battle cue. Replay and
      // subsequent scene changes can request the failed track again.
      if(this.current?.name!==this.chapter)this.fadeOut(1)
      console.warn('Music unavailable',name,error)
      return
    }
    // A delayed decode from a previous chapter must not replace the new cue.
    if(revision!==this.revision)return
    const c=this.ctx,now=c.currentTime,previous=this.current
    if(name==='battle'&&previous?.name===this.chapter){
      this.resumeAt=(previous.offset+now-previous.since)%(previous.source.loopEnd-previous.source.loopStart)
    }
    const offset=name===this.chapter?this.resumeAt||0:0
    if(name!=='battle')this.resumeAt=0
    this.fadeOut(name==='battle' ? .95 : 2.2)
    const source=c.createBufferSource(),fade=c.createGain()
    source.buffer=buffer
    source.loop=name!=='ending'
    if(source.loop){
      source.loopStart=guard
      source.loopEnd=buffer.duration-guard
    }
    fade.gain.value=0
    source.connect(fade).connect(this.filter)
    const voice=this.current={name,source,fade,since:now,offset}
    source.onended=()=>{
      source.disconnect()
      fade.disconnect()
      if(this.current===voice)this.current=null
    }
    const level=name==='ending' ? .93 : name==='menu' ? .64 : name==='battle' ? .58 : .36
    if(name==='ending'&&!replay){
      const fadeSec=3.8,steps=48,curve=new Float32Array(steps)
      for(let i=0;i<steps;i++){const u=i/(steps-1);curve[i]=level*Math.sin(u*Math.PI*.5)**2}
      fade.gain.setValueAtTime(0,now)
      fade.gain.setValueCurveAtTime(curve,now,fadeSec)
    }else{
      fade.gain.setTargetAtTime(level,now,replay ? .06 : name==='battle' ? .27 : .64)
    }
    source.start(now,offset+source.loopStart)
  }

  update(s){
    const chapter=s.chapter?'ch'+s.chapter:null
    const fight=chapter&&s.ghosts.some(g=>g?.hp>0)
    const hold=s.ending==='hold'
    const name=hold?null:s.ending?'ending':fight?'battle':chapter||'menu'
    if(chapter!==this.chapter||name!==this.name){
      if(chapter!==this.chapter)this.resumeAt=0
      this.chapter=chapter
      // Retain the exploration bed during a fight so it can resume in place.
      for(const key of this.cache.keys()){
        if(key!==name&&key!=='ending'&&(!chapter||s.ending||(key!==chapter&&key!=='battle')))this.cache.delete(key)
      }
      if(hold){
        this.revision++
        this.name=null
        this.fadeOut(1.1)
      }else if(name&&name!==this.name){
        this.change(name)
      }
    }
    // Duck for attack tells and camera focus. Paused panels retain a
    // distant bed, but the ending CG and credits let the theme play in full.
    const now=this.ctx.currentTime
    const warning=fight&&s.ghosts.some(g=>g?.hp>0&&g.windup>.02)
    const tension=fight ? .76+.24*s.fear : 1
    const level=s.ending ? 1 : s.hp<=0 ? 0 : s.paused ? .22 : warning ? .55 : tension*(1-.21*s.aim)
    const hz=s.ending?19000:s.paused?1850:s.aim>.5?6500:19000
    if(this.mix!==level){
      this.focus.gain.setTargetAtTime(level,now,level<this.mix ? .095 : .35)
      this.mix=level
    }
    if(this.hz!==hz){
      this.filter.frequency.setTargetAtTime(hz,now,.18)
      this.hz=hz
    }
  }
}
