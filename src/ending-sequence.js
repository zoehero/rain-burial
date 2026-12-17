import {asset,mediaUrl} from './assets.js'
import {endingLine} from './ending-lyrics.js'

const CG_VIDEO='video/ending.mp4'
const BAD_CG_VIDEO='video/bad-ending.mp4'
const CREDITS_DURATION=68
const FINALE_HOLD=4.8
const STAGE_GUARD_MS=850
const MODIFIER_KEYS=new Set(['Shift','Control','Alt','Meta','CapsLock','NumLock','ScrollLock'])

function creditsMarkup(stats){
 const trueEnd=stats.echoes>=4
 const endingTitle=trueEnd?'终　·　合 影':'终　·　雨 霁'
 const epilogue=[
  '天亮前，姐妹二人沿着干涸的石阶下山。',
  '来年七月，村口的石碑上多了六个名字。',
  '那一天，山中没有下雨。',
  ...(trueEnd?['真白冲洗了最后一卷底片。姐妹俩中间，年轻的奶奶笑着解开了发上的红线。']:[])
 ]
 return `
  <div class="credits-roll">
   <div class="cr-head">
    <div class="cr-logo">
     <div class="cr-kanji" role="img" aria-label="雨葬"></div>
     <img class="cr-seal" src="${asset('seal.svg')}" alt="">
    </div>
    <div class="cr-roman"><i></i>RAIN BURIAL<i></i></div>
    <div class="cr-badge">${endingTitle}</div>
   </div>

   <div class="cr-epilogue">
    ${epilogue.map(line=>`<p>${line}</p>`).join('')}
   </div>

   <div class="cr-divider" aria-hidden="true"><span></span><b></b><span></span></div>

   <div class="cr-block cr-lead">
    <div class="cr-role">制 作 人<small>PRODUCER</small></div>
    <div class="cr-names"><strong>工厂养鱼</strong></div>
   </div>

   <div class="cr-block">
    <div class="cr-role">程 序 与 剧 本 分 镜<small>PROGRAMMING · SCENARIO · STORYBOARD</small></div>
    <div class="cr-names">
     <span>GPT 6.3 Astra</span>
     <span>Gemini 4 Neon</span>
    </div>
   </div>

   <div class="cr-block">
    <div class="cr-role">美 术 与 图 像<small>ART &amp; IMAGERY</small></div>
    <div class="cr-names"><span>GPT Image 2.6</span></div>
   </div>

   <div class="cr-block">
    <div class="cr-role">结 局 影 片<small>ENDING CINEMATIC</small></div>
    <div class="cr-names">
     <span>Seedance 2.5 Flash</span>
     <span>Google Flow · Veo Omni 1.2 Flash</span>
    </div>
   </div>

   <div class="cr-block">
    <div class="cr-role">音 乐 与 音 效<small>MUSIC &amp; SOUND DESIGN</small></div>
    <div class="cr-pairs">
     <div><em>片尾曲《无雨之山》</em><span>Suno 5.5</span></div>
     <div><em>场景配乐</em><span>ACE-Step 1.5 · Stable Audio 3</span></div>
     <div><em>环境与拟音音效</em><span>Stable Audio 3</span></div>
    </div>
   </div>

   <div class="cr-block">
    <div class="cr-role">3 D 建 模<small>3D MODELING</small></div>
    <div class="cr-names"><span>Tripo</span></div>
   </div>

   <div class="cr-divider" aria-hidden="true"><span></span><b></b><span></span></div>

   <div class="cr-block">
    <div class="cr-role">登 场 人 物<small>CAST</small></div>
    <div class="cr-pairs cr-cast">
     <div><em>真白</em><span>MASHIRO</span></div>
     <div><em>澪</em><span>MIO</span></div>
     <div><em>千鹤</em><span>CHIZURU</span></div>
     <div><em>六位送灯女</em><span>绢 · 文 · 春 · 雪 · 葵 · 铃</span></div>
    </div>
   </div>

   <div class="cr-divider" aria-hidden="true"><span></span><b></b><span></span></div>

   <div class="cr-block cr-stats">
    <div class="cr-role">本 次 山 行 记 录<small>PLAYTHROUGH RECORD</small></div>
    <p>怨灵镇送 ${stats.kills}　·　留影 ${stats.shots}　·　手记 ${stats.notes}　·　千鹤的底片 ${stats.echoes} / 4</p>
   </div>

   <div class="cr-finale">
    <img class="cr-finale-seal" src="${asset('seal.svg')}" alt="">
    <h2>雨 葬</h2>
    <p>感谢游玩</p>
    <small>THANK YOU FOR PLAYING</small>
   </div>
  </div>`
}

export class EndingSequence{
 constructor(root){
  this.root=root
  this.stage='idle'
  this.timers=new Set()
  this.raf=0
  this.onKey=e=>this.handleKey(e)
  this.onPointer=()=>this.wakeSkip()
 }

 later(fn,ms){
  const id=setTimeout(()=>{this.timers.delete(id);fn()},ms)
  this.timers.add(id)
  return id
 }

 clearTimers(){
  for(const id of this.timers)clearTimeout(id)
  this.timers.clear()
  if(this.raf){cancelAnimationFrame(this.raf);this.raf=0}
 }

 start({stats,onMusicStart,onFadeOutMusic,getSongTime,onComplete}){
  this.stop()
  this.stats=stats||{kills:0,shots:0,notes:0,echoes:0}
  this.onMusicStart=onMusicStart
  this.onFadeOutMusic=onFadeOutMusic
  this.getSongTime=getSongTime
  this.onComplete=onComplete
  this.musicStarted=false
  this.exiting=false
  this.stage='cg'
  this.stageAt=performance.now()

  const root=this.root
  root.hidden=false
  root.dataset.stage='cg'
  root.classList.remove('is-leaving')
  root.innerHTML=`
   <div class="end-cg-wrap">
    <video class="end-video" playsinline muted preload="auto" disablepictureinpicture></video>
   </div>
   <div class="end-credits-wrap" hidden></div>
   <div class="end-lyric" hidden></div>
   <button type="button" class="end-skip" data-end="skip">跳过　›</button>
   <div class="end-curtain"></div>`

  this.video=root.querySelector('.end-video')
  this.cgWrap=root.querySelector('.end-cg-wrap')
  this.creditsWrap=root.querySelector('.end-credits-wrap')
  this.lyricEl=root.querySelector('.end-lyric')
  this.skipBtn=root.querySelector('.end-skip')
  this.skipBtn.onclick=e=>{e.stopPropagation();this.skip()}

  window.addEventListener('keydown',this.onKey,true)
  root.addEventListener('pointermove',this.onPointer)
  root.addEventListener('pointerdown',this.onPointer)
  this.wakeSkip()

  const triggerMusic=()=>{
   if(this.musicStarted||this.stage==='idle')return
   this.musicStarted=true
   this.onMusicStart?.()
  }

  const video=this.video
  video.src=mediaUrl(CG_VIDEO)
  video.muted=true
  video.playsInline=true

  let enteredCredits=false
  const finishCG=()=>{
   if(enteredCredits||this.stage!=='cg')return
   enteredCredits=true
   this.enterCredits()
  }

  video.addEventListener('playing',()=>{
   video.classList.add('ready')
   triggerMusic()
  },{once:true})
  video.addEventListener('ended',finishCG,{once:true})
  video.addEventListener('error',()=>{
   triggerMusic()
   this.later(finishCG,500)
  },{once:true})

  // Hold briefly on black curtain for smooth transition from Chapter 4 altar, then start CG + song fade-in.
  this.later(()=>{
   if(this.stage!=='cg')return
   root.classList.add('is-active')
   const playPromise=video.play()
   if(playPromise?.then){
    playPromise.then(()=>{
     video.classList.add('ready')
     triggerMusic()
    }).catch(()=>{
     triggerMusic()
     this.later(finishCG,400)
    })
   }else{
    triggerMusic()
   }
   // Safety fallback in case decoding stalls.
   this.later(()=>{if(!this.musicStarted&&this.stage==='cg')triggerMusic()},900)
  },550)
 }

 startBad({volume=1,onComplete}){
  this.stop()
  this.onMusicStart=null
  this.onFadeOutMusic=null
  this.getSongTime=null
  this.onComplete=onComplete
  this.musicStarted=false
  this.exiting=false
  this.stage='bad-cg'
  this.stageAt=performance.now()

  const root=this.root
  root.hidden=false
  root.dataset.stage='bad-cg'
  root.classList.remove('is-leaving')
  root.innerHTML=`
   <div class="end-cg-wrap">
    <video class="end-video" playsinline preload="auto" disablepictureinpicture></video>
   </div>
   <button type="button" class="end-skip" data-end="skip">按任意键跳过　›</button>
   <div class="end-curtain"></div>`

  this.video=root.querySelector('.end-video')
  this.cgWrap=root.querySelector('.end-cg-wrap')
  this.creditsWrap=null
  this.lyricEl=null
  this.skipBtn=root.querySelector('.end-skip')
  this.skipBtn.onclick=e=>{e.stopPropagation();this.skip()}

  window.addEventListener('keydown',this.onKey,true)
  root.addEventListener('pointermove',this.onPointer)
  root.addEventListener('pointerdown',this.onPointer)
  this.wakeSkip()

  const video=this.video
  const vol=Math.min(1,Math.max(0,Number(volume)||0))
  video.src=mediaUrl(BAD_CG_VIDEO)
  video.playsInline=true
  video.muted=vol<=0
  video.volume=vol

  const done=()=>this.finish(false,.5)
  video.addEventListener('playing',()=>video.classList.add('ready'),{once:true})
  video.addEventListener('ended',done,{once:true})
  video.addEventListener('error',()=>this.later(done,400),{once:true})

  this.later(()=>{
   if(this.stage!=='bad-cg')return
   root.classList.add('is-active')
   const playPromise=video.play()
   if(playPromise?.then){
    playPromise.then(()=>video.classList.add('ready')).catch(()=>{
     if(this.stage!=='bad-cg')return
     video.muted=true
     video.play()?.then(()=>video.classList.add('ready')).catch(()=>this.later(done,400))
    })
   }
  },480)
 }

 wakeSkip(){
  if(!this.skipBtn)return
  this.skipBtn.classList.add('visible')
  if(this.skipHideTimer){clearTimeout(this.skipHideTimer);this.timers.delete(this.skipHideTimer)}
  this.skipHideTimer=this.later(()=>this.skipBtn?.classList.remove('visible'),3600)
 }

 handleKey(e){
  if(this.stage==='idle')return
  if(this.stage==='bad-cg'){
   if(MODIFIER_KEYS.has(e.key))return
   e.preventDefault()
   e.stopPropagation()
   if(e.repeat)return
   if(performance.now()-this.stageAt<STAGE_GUARD_MS)return
   this.skip()
   return
  }
  if(['Escape','Space','Enter'].includes(e.code)){
   e.preventDefault()
   e.stopPropagation()
   if(e.repeat)return
   if(performance.now()-this.stageAt<STAGE_GUARD_MS)return
   this.skip()
  }else if(e.code==='Tab'){
   e.preventDefault()
   e.stopPropagation()
  }
 }

 skip(){
  if(this.stage==='bad-cg'){
   this.finish(true,.6)
  }else if(this.stage==='cg'){
   this.enterCredits(true)
  }else if(this.stage==='credits'){
   this.finish(true)
  }
 }

 enterCredits(skipped=false){
  if(this.stage==='credits'||this.stage==='idle')return
  if(!this.musicStarted){this.musicStarted=true;this.onMusicStart?.()}
  this.stage='credits'
  this.stageAt=performance.now()
  this.root.dataset.stage='credits'
  this.cgWrap.classList.add('fade-out')
  const v=this.video
  this.later(()=>{try{v?.pause()}catch{};if(this.cgWrap)this.cgWrap.hidden=true},skipped?420:650)

  this.creditsWrap.innerHTML=creditsMarkup(this.stats)
  this.creditsWrap.hidden=false
  this.lyricEl.hidden=false
  this.wakeSkip()

  const roll=this.creditsWrap.querySelector('.credits-roll')
  const finale=this.creditsWrap.querySelector('.cr-finale')
  let elapsed=0,last=performance.now(),holdElapsed=0,lastLyric=''

  const measure=()=>{
   const wrapH=this.creditsWrap.clientHeight||window.innerHeight||720
   const vh=window.innerHeight||720
   const startY=wrapH+28
   const finaleCenter=finale.offsetTop+finale.offsetHeight*.5
   const stopY=Math.round(vh*.5-finaleCenter)
   return {startY,stopY}
  }

  let {startY,stopY}=measure()
  roll.style.transform=`translate3d(0,${startY}px,0)`

  const step=now=>{
   if(this.stage!=='credits')return
   const dt=Math.min(.1,Math.max(0,(now-last)/1000))
   last=now

   // Live synced lyrics subtly at the bottom during CAST.
   const songSec=this.getSongTime?this.getSongTime():0
   const line=endingLine(songSec)
   if(line!==lastLyric){
    lastLyric=line
    this.lyricEl.textContent=line
    this.lyricEl.classList.toggle('has-line',!!line)
   }

   ({startY,stopY}=measure())
   elapsed+=dt
   const t=Math.min(1,elapsed/CREDITS_DURATION)
   // Linear cinematic roll with a gentle deceleration on the final 5% into center.
   const ease=t<.95?t/.95*.975:.975+.025*(1-Math.pow(1-(t-.95)/.05,2))
   const y=startY+(stopY-startY)*ease
   roll.style.transform=`translate3d(0,${y.toFixed(2)}px,0)`

   if(t>=1){
    holdElapsed+=dt
    if(holdElapsed>=FINALE_HOLD){
     this.finish(false)
     return
    }
   }
   this.raf=requestAnimationFrame(step)
  }

  this.later(()=>{
   if(this.stage!=='credits')return
   this.creditsWrap.classList.add('ready')
   last=performance.now()
   this.raf=requestAnimationFrame(step)
  },skipped?320:550)
 }

 finish(skipped=false,customFadeSec=null){
  if(this.exiting||this.stage==='idle')return
  this.exiting=true
  this.stage='leaving'
  const fadeSec=customFadeSec??(skipped?.85:2.2)
  this.root.style.setProperty('--leave-dur',fadeSec+'s')
  this.root.classList.add('is-leaving')
  this.onFadeOutMusic?.(fadeSec)
  if(this.video&&!this.video.muted&&this.video.volume>0){
   const v=this.video,startVol=v.volume,startAt=performance.now(),durMs=Math.max(120,fadeSec*1000)
   const duck=now=>{
    const u=Math.min(1,(now-startAt)/durMs)
    try{v.volume=Math.max(0,startVol*(1-u))}catch{}
    if(u<1&&this.stage==='leaving')this.raf=requestAnimationFrame(duck)
   }
   this.raf=requestAnimationFrame(duck)
  }
  const done=this.onComplete
  this.later(()=>{
   this.stop()
   done?.()
  },Math.round(fadeSec*1000))
 }

 stop(){
  this.clearTimers()
  this.stage='idle'
  this.exiting=false
  window.removeEventListener('keydown',this.onKey,true)
  this.root.removeEventListener('pointermove',this.onPointer)
  this.root.removeEventListener('pointerdown',this.onPointer)
  if(this.video){
   try{this.video.pause();this.video.removeAttribute('src');this.video.load()}catch{}
   this.video=null
  }
  this.root.hidden=true
  this.root.classList.remove('is-active','is-leaving')
  this.root.removeAttribute('data-stage')
  this.root.innerHTML=''
 }
}
