import {curtain} from './rain.js'
import {Sound} from './sound.js'
const $=s=>document.querySelector(s),home=$('#home'),panel=$('#panel'),load=$('#load'),sound=new Sound()
const read=k=>{try{return JSON.parse(localStorage.getItem(k))}catch{return null}}
const write=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}}
const cfg={volume:.7,music:.8,look:1,quality:'auto',light:1,muted:false,...read('rain.settings')}
const stroke=`<svg class="stroke" viewBox="0 0 340 62" preserveAspectRatio="none">
<defs><linearGradient id="ink"><stop stop-color="#721411" stop-opacity="0"/><stop offset=".22" stop-color="#8a1e1a" stop-opacity=".85"/><stop offset=".51" stop-color="#ad2a22" stop-opacity=".91"/><stop offset=".76" stop-color="#8a211c" stop-opacity=".8"/><stop offset="1" stop-color="#771410" stop-opacity="0"/></linearGradient></defs>
<g filter="url(#fray)" fill="url(#ink)"><path d="M9 17L60 10 266 8 330 16 291 19 340 23 298 30 325 36 245 44 310 47 93 52 18 46 68 39 0 32 37 28 5 24Z"/><path d="M2 53L254 51 300 56 119 56ZM5 9L245 4 320 7 190 7Z"/></g>
<g stroke="#ecdfbb" stroke-width=".8"><path d="M22 31h54m194 0h50"/><path d="M49 31l10-7 10 7-10 7Zm226 0 10-7 10 7-10 7Z"/><path d="M54 31l5-5 5 5-5 5Zm226 0 5-5 5 5-5 5Z" fill="#efdcbc"/></g></svg>`
const icon=path=>'<svg viewBox="0 0 24 24"><path d="'+path+'"/></svg>'
let choice=0,game=null,back=null,loading=false,started=false
const buttons=[...$('#choices').children]
const ink=document.createElement('div');ink.innerHTML=stroke
function select(i,sfx=true){
 if(buttons[i].disabled)return
 if(choice!==i&&sfx)sound.play('nav')
 buttons[choice].classList.remove('selected')
 choice=i;buttons[i].classList.add('selected');buttons[i].append(ink.firstElementChild||$('.stroke'))
}
buttons.forEach((b,i)=>{b.onmouseenter=()=>select(i);b.onfocus=()=>select(i)})
function volume(){
 sound.setVolume(cfg.muted?0:cfg.volume,cfg.music)
 $('[data-a=audio]').setAttribute('aria-label',cfg.muted||!cfg.volume?'开启声音':'静音')
 $('[data-a=audio]').innerHTML=icon('M3 9h4l5-5v16l-5-5H3Z '+(cfg.muted||!cfg.volume?'M16 9l6 6m0-6-6 6':'M16 8q3.5 4 0 8M19 5q6 7 0 14'))
 $('[data-a=full]').innerHTML=icon('M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6')
 write('rain.settings',cfg)
}
function unlock(){
 if(!started||sound.ctx?.state==='suspended'){started=true;sound.start()}
}
for(const event of ['pointerdown','keydown','click'])document.addEventListener(event,unlock)
curtain($('#rain'));volume()
const saveKey='rain.campaign.4'
const saved=()=>read(saveKey)
function title(){
 home.hidden=false;$('#play').hidden=$('#filmstrip').hidden=panel.hidden=$('#ending').hidden=true
 buttons[1].disabled=!saved();select(buttons[1].disabled?0:1,false)
 game?.stop()
 if(started)sound.update(0,{chapter:0})
}
title()
const btn=(a,text,disabled=false)=>`<button data-a="${a}" ${disabled?'disabled':''}>${text}</button>`
function popup(title,text,onBack,cls=''){
 if(!home.hidden)home.inert=true
 panel.innerHTML=`<article class="sheet ${cls}"><h1>${title}</h1>${text}${onBack?'<button class="back" data-a="back">〈　返回　〉</button>':''}</article>`
 panel.hidden=false;document.exitPointerLock?.();back=onBack;panel.querySelector('.sheet').scrollTop=0
}
function close(){panel.hidden=true;home.inert=false;back=null}
const tools={sound,btn,popup,close,cfg,title,store:data=>write(saveKey,data),saved,settings,help}
function help(returnTo=close){
 const keys=[['移动','W A S D'],['转动视角','鼠标 / 方向键'],['奔跑','长按 Shift'],['蹲行','长按 C'],['调查 / 拾取','E'],['取景 / 放下','右键 / Q'],['按下快门','左键 / 空格'],['切换胶卷','R'],['服用常备药','H'],['行囊 / 强化','Tab'],['开关手电','F'],['暂停 / 存档','Esc / P']]
 popup('操作说明','<div class="help">'+keys.map(([a,b])=>`<div class="row"><span>${a}</span><b>${b}</b></div>`).join('')+'</div><p>举起相机，让灵体停留在圆环中央。灵力越满，摄影威力越强。<br>红圈亮起时按下快门，可触发致命摄影与连写。<br>雨水会增强灵力，也会招致更凶险的攻击。<br>触屏可用左摇杆移动，拖动右侧转向，轻触按钮操作。</p>',returnTo)
}
function settings(returnTo=close){
 popup('游戏设置', [['总音量','volume',0,1],['音乐音量','music',0,1],['视角灵敏度','look',.3,2],['画面亮度','light',.6,1.7]].map(([n,k,a,b])=>`<label>${n}<input type="range" min="${a}" max="${b}" step=".05" value="${cfg[k]}" data-key="${k}"><b>${Math.round(cfg[k]*100)}%</b></label>`).join('')+`<label>渲染质量<select data-key="quality">${['auto','low','high'].map((v,i)=>`<option value="${v}" ${cfg.quality===v?'selected':''}>${['自动','流畅','精细'][i]}</option>`).join('')}</select></label><p><small>渲染质量将在下次载入场景时应用</small></p>${btn('full',document.fullscreenElement?'退出全屏':'进入全屏')}`,returnTo)
}
panel.oninput=e=>{
 const k=e.target.dataset.key
 if(k){cfg[k]=k==='quality'?e.target.value:+e.target.value
 if(k==='volume')cfg.muted=false
 if(k!=='quality')e.target.nextElementSibling.textContent=Math.round(cfg[k]*100)+'%'
 volume()}
}
async function start(data){
 if(loading)return
 loading=true;close();sound.play('start');load.hidden=false;load.querySelector('p').textContent='正在显影'
 try{
  if(!game){const {Game}=await import('./game.js');game=new Game(tools)}
  await game.begin(data);home.hidden=true
 }catch(e){console.error(e);title();popup('未能进入山中','<p>请检查浏览器是否支持 WebGL 2，并刷新重试。</p>',close)}
 finally{loading=false;load.hidden=true}
}
async function action(a){
 if(!a||loading)return
 sound.play('ok')
 switch(a){
  case 'new':return saved()?popup('开始游戏','<p>重新开始后，现有存档将被覆盖。</p>'+btn('confirm','重新开始'),close):start()
  case 'confirm':return start()
  case 'load':return start(saved())
  case 'audio':cfg.muted=!cfg.muted;if(!cfg.volume){cfg.volume=.6;cfg.muted=false}return volume()
  case 'full':try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{popup('全屏显示','<p>当前窗口限制了全屏功能，可在独立浏览器窗口中打开。</p>',home.hidden?()=>game.pause():close)}return
  case 'back':return back?.()
  case 'portrait':
   loading=true
   try{
    const {openPortrait}=await import('./portrait.js')
    await openPortrait(()=>{loading=false})
   }catch(e){
    console.error(e);loading=false;home.hidden=false
    popup('未能载入写真','<p>请刷新后重试。</p>',close)
   }
   return
  case 'how':return help()
  case 'settings':return settings()
  default:return game?.action(a)
 }
}
document.addEventListener('click',e=>action(e.target.closest('button')?.dataset.a))
document.addEventListener('keydown',e=>{
 if(loading||e.repeat||!$('#ending').hidden)return
 let k=e.key
 if(!panel.hidden){
  if(k==='Escape'||k==='Backspace'){e.preventDefault();back?.()}
  else if(k==='Enter'&&document.activeElement===document.body){e.preventDefault();panel.querySelector('button:not(:disabled)')?.click()}
  else if(e.target.tagName!=='SELECT'&&['ArrowUp','ArrowDown'].includes(k)){e.preventDefault();const all=[...panel.querySelectorAll('button:not(:disabled),input,select')],i=all.indexOf(document.activeElement);all[(i+(k==='ArrowDown'?1:-1)+all.length)%all.length]?.focus()}
  return
 }
 if(home.hidden)return
 if(['ArrowDown','ArrowUp','w','s'].includes(k)){
  e.preventDefault();let d=k==='ArrowUp'||k==='w'?-1:1,i=choice;do{i=(i+d+buttons.length)%buttons.length}while(buttons[i].disabled)
  select(i);buttons[i].blur();document.activeElement?.blur()
 }else if(k==='Enter'&&document.activeElement===document.body){e.preventDefault();buttons[choice].click()}
})
let last=0
function menu(t){if(!home.hidden&&started)sound.update(Math.min(.1,(t-last)/1000),{time:t*.001,chapter:0,x:0,y:0,z:0,yaw:0,indoor:false,water:0,speed:0,hp:100,fear:0,aim:0,paused:false,ghosts:[]});last=t;requestAnimationFrame(menu)}
requestAnimationFrame(menu)
