import {echoes} from './echoes.js'
import {EndingSequence} from './ending-sequence.js'
import {Combat,FILMS,SPIRITS,UPGRADES} from './combat.js'
const el=s=>document.querySelector(s), panel=el('#panel'),playing=el('#play'),filmstrip=el('#filmstrip')
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)), angle=a=>Math.atan2(Math.sin(a),Math.cos(a))
const coords=(p,o)=>Math.hypot(p.x-o.x,p.z-o.z)
const direction=(p,o)=>angle(Math.atan2(p.x-o.x,p.z-o.z)-p.yaw)
const print=i=>`<div class="print" style="background-position:${i%2*100}% ${Math.floor(i/2)*100}%"></div>`
const keys=new Set()
function item(kind,x,z,name,index=0,more={}){return {kind,x,z,name,index,...more}}
const note=(x,z,index,name,body)=>item('note',x,z,name,index,{body})
const photo=(x,z,index,name,body)=>item('memory',x,z,name,index,{body})
const fight=(z,index,name,second)=>item('fight',0,z,name,index,{second})
const exit=(z,name)=>item('exit',0,z,name)
const film=(x,z,index,count)=>item('film',x,z,FILMS[index].name+'胶卷 × '+count,index,{count})
const herb=(x,z)=>item('heal',x,z,'常备药')
const chapters=[null,{
 name:'壹　雨返之山',where:'水镜神社',
 lines:['七日前，姐姐澪寄来一台相机。底片上只有一行字。','澪　「真白，如果照片里的我回了头，别答应她。」','深夜十一时，水镜山。山脚下的公用电话一直在响。'],
 path:[note(-1.12,4,0,'沾着雨水的社务簿','昭和三十三年　七月十六日\n明日闭闸。山下六户人家拒绝迁离。水神宫请来六位送灯女，为他们在石阶上拍最后一张合影。\n底下有姐姐熟悉的字迹。\n「相机能留下肉眼看不见的东西。对准鸟居下方，拍下发亮的印记。」'),
 photo(0,.4,0,'石阶上的第七人','印相纸上慢慢浮现出一片白袖。有人站在摄影师身后，握着她的手按下了快门。\n「不要数……被数到的人要留下守铃。」'),
 fight(-8,0,'登上石阶'),note(2.95,-21,0,'断线的绘马','铃绪被剪断了。一块绘马上刻着「千鹤」。\n另一面是澪的留言。\n「我在白鹭馆的西厢等你。进门先去左手第一间，女将把钥匙缝进了账本。」'),
 exit(-32,'穿过神社，前往白鹭馆')],
 extra:[film(-3.15,-4,0,6),herb(-1.7,-26)]
},{
 name:'贰　无人之宿',where:'白鹭温泉旅馆',
 lines:['旧馆借宿的规矩，是进门后脱下湿衣，挂在窗前。','真白　「可这件衣裳……姐姐昨天还穿着。」','里间，传来把水拧进木盆的声音。'],
 path:[note(-5,3,1,'西厢的宿账','七月十七日　送灯女六名，摄影师一名。\n她们的衣服晾了一整天，水仍然一滴一滴地往下淌。\n女将把一串房号划去，改写成「东厢第二间」。账页掉出一把小钥匙。'),
 fight(-3,2,'穿过旅馆长廊'),photo(5,-9,1,'空衣之影','镜中，女将跪在湿透的和服前，一针针地缝上领口。\n「我只告诉她们时候到了。没人告诉我，闸门要提前开。」\n她把账本递给了长发女子，指向西厢最里面的房间。'),
 note(-5,-21,1,'摄影师的手记','我的名字叫千鹤。天快亮的时候，长发的绢来敲门。她的脚下没有影子。\n她说，六个人的名字都被从迁村簿里抹去了。于是我在照片背面写下她们的姓名。\n墨还没干，水便从相纸中涌了出来。'),
 fight(-23,3,'返回尽头的走廊'),exit(-29,'推开通往湖面的木门')],
 extra:[film(5,3,1,2),herb(-5,-9),film(5,-21,0,4)]
},{
 name:'叁　无名之湖',where:'水底村旧址',
 lines:['当年，六名送灯女坐上木舟，去接最后几户村民。','水闸却在午前打开了。第二天，报上写着「全村平安迁离」。','澪　「真白，替她们把名字带回来。」'],
 path:[photo(-3,0,2,'沉舟残影','水底亮起六盏引路灯。船头的少女一遍遍地喊着自己的名字，直到嗓音变成一阵水声。\n从她的掌心，浮出一卷未曾冲洗的底片。'),
 fight(-6,1,'沿水面向旧村深入'),note(3,-18,2,'拴在木舟上的歌谣','水无月，祭铃三响。\n「雨先落在水面，舟才离开岸边。等到月亮升起，再唤我回家。」\n背面印着六个人的名字。绢、文、春、雪、葵、铃。她们的照片是打开水门的钥匙。'),
 fight(-24,4,'寻找失踪的巡闸人'),photo(0,-37,2,'闸门中的暗道','底片显出水闸背后的石阶。折断了影子的巡闸人跪在洞口，身边搁着一把生锈的钥匙。\n「我没有回头。听见她们叫我，也没有回头。」'),
 exit(-39,'下到水库祭场')],
 extra:[film(2.5,5,0,4),film(-3,-16,1,2),herb(3,-30)]
},{
 name:'终　雨葬',where:'地下水祭场',
 lines:['在这里，每年都会有一个人替沉入水底的名字守夜。','澪已经坐了七个夜晚。雨水顺着她的袖口，汇成一个人的形状。','真白　「姐姐，听到铃声就沿原路回来。别回头。」'],
 path:[item('ritual',0,-1,'依照歌谣敲响三铃'),fight(-9,5,'走近祭坛，面对雨葬之主'),photo(0,-25,3,'归还姓名','六个名字从底片上剥落。山中第一次响起清澈的铃声。\n「绢、文、春、雪、葵、铃……」\n姐姐的手从取景器外伸来，轻轻盖住了镜头。'),exit(-27,'牵住澪的手')],
 extra:[item('bell',-3,-1,'月之铃',0),item('bell',0,-1,'舟之铃',1),item('bell',3,-1,'雨之铃',2),film(-2.3,6,2,2),herb(2.3,6)]
}]
const ending=['天亮前，姐妹二人沿着干涸的石阶下山。','澪　「真白，我在下面听见你叫了我好多次。」','真白　「我没有喊你。是她们把你送回来的。」','来年七月，村口的石碑上多了六个名字。\n那一天，山中没有下雨。']
export class Game{
 constructor(tools){
  Object.assign(this,tools)
  this.running=false;this.joy=[0,0];this.touch=new Map();this.endingSeq=new EndingSequence(el('#ending'));this.bind()
  let last=performance.now()
  const frame=t=>{requestAnimationFrame(frame)
   const dt=clamp((t-last)/1000,0,.11);last=t
   if(this.running)this.frame(dt)
  }
  requestAnimationFrame(frame)
  if(import.meta.env.DEV&&location.search.includes('test'))window.rainGame=this
 }
 async begin(data){
  this.running=false
  if(!this.world){const {World}=await import('./world.js');this.world=new World(this.cfg);await this.world.prepare()}
  this.combat=new Combat((name,d)=>this.event(name,d),data?.combat)
  this.echoes=data?.echoes||[];this.notes=data?.notes||[];this.snaps=data?.snaps||[];this.shots=data?.shots||0;this.kills=data?.kills||0
  await this.enter(data?.chapter||1,data)
 }
 async enter(chapter,data){
  this.running=false;this.close();this.unlock();this.chapter=chapter;this.map=chapters[chapter]
  this.step=data?.step??0;this.bells=data?.bells||[];this.found=new Set(data?.found||[])
  this.time=0;this.hurt=this.flash=this.aim=this.crouch=this.interact=this.announcement=0
  this.lamp=true;this.intent=false;this.battle=!!data?.battle;this.frozen=false
  if(!data)this.combat.clear()
  this.p={x:0,z:10,yaw:0,pitch:-.045,speed:0,forward:0,strafe:0,...data?.pose}
  this.art=[...this.map.path,...this.map.extra]
  this.phase='loading'
  const loading=el('#load');loading.hidden=false;loading.querySelector('p').textContent=this.map.where
  await this.world.build(chapter,this.art)
  if(chapter===4)this.sound.preloadEnding?.()
  this.sound.setObstacles(this.world.boxes)
  this.p.y=this.world.ground(this.p.x,this.p.z);this.p.water=Math.max(0,this.world.water-this.p.y)
  this.world.sync(this);this.combat.update(0,this.context())
  this.world.render(this,0);loading.hidden=true;this.running=true
  if(!data){this.save();this.cinematic(false)}
  else {this.resume();this.notice('已返回　'+this.map.where)}
 }
 get task(){return this.map.path[this.step]}
 get active(){return this.running&&this.phase==='play'}
 get fighting(){return this.combat.ghosts.some(g=>g.hp>0)}
 context(){
  return {...this.p,chapter:this.chapter,ground:this.world.ground,aim:this.intent,eyeHeight:1.54-this.crouch*.44,indoor:this.chapter%2===0}
 }
 save(){
  const {x,z,yaw,pitch}=this.p
  const d={chapter:this.chapter,step:this.step,bells:this.bells,found:[...this.found],echoes:this.echoes,notes:this.notes,snaps:this.snaps,shots:this.shots,kills:this.kills,battle:this.battle,pose:{x,z,yaw,pitch},combat:this.combat.save()}
  this.checkpoint=structuredClone(d)
  return this.store(d)
 }
 stop(){this.running=false;this.endingMusicActive=false;this.endingSeq?.stop();this.unlock();this.close();this.world?.stop()}
 unlock(){this.shutterPress=null;keys.clear();this.joy=[0,0];this.touch.clear();document.exitPointerLock?.()}
 cinematic(end){
  this.phase=end?'ending':'intro';this.cut=0;this.unlock();this.intent=false
  this.lines=end?(this.echoes.length===4?[...ending,'真白冲洗了最后一卷底片。姐妹俩中间，年轻的奶奶笑着解开了发上的红线。']:ending):this.map.lines;this.line=-1
  if(end){this.sound.play('end');this.aim=0;this.p.speed=0;this.updateSound(0)}
  playing.hidden=true;filmstrip.hidden=false;filmstrip.innerHTML='<div class="cinema"><h1></h1><p></p></div><button data-a="skip">跳过　›</button>'
  this.cue(0)
 }
 cue(i){
  this.line=i;const line=filmstrip.querySelector('p'),title=filmstrip.querySelector('h1')
  title.textContent=this.phase==='ending'?'雨 止':this.map.name
  line.textContent=this.lines[i];line.animate([{opacity:0},{opacity:1}],{duration:480})
 }
 finishCut(){
  filmstrip.hidden=true
  if(this.phase==='ending'){
   this.playEnding()
  }else{this.resume();this.notice(this.map.where,3.2)}
 }
 playEnding(){
  this.close();this.unlock();this.intent=false;this.aim=0;this.p.speed=0
  this.frozen=true;this.phase='ending-cg';this.endingMusicActive=false
  playing.hidden=true;filmstrip.hidden=true
  this.sound.play('end')
  this.sound.preloadEnding?.()
  this.updateSound(0,true)
  this.endingSeq.start({
   stats:{kills:this.kills,shots:this.shots,notes:this.notes.length,echoes:this.echoes.length},
   onMusicStart:()=>{
    this.endingMusicActive=true
    this.sound.startEndingMusic?.()
    this.updateSound(0,true)
   },
   onFadeOutMusic:dur=>{
    this.endingMusicActive=false
    this.sound.fadeOutEnding?.(dur)
   },
   getSongTime:()=>this.sound.score?.endingTime||0,
   onComplete:()=>this.title()
  })
 }
 playBadEnding(){
  this.close();this.unlock();this.intent=false;this.aim=0;this.p.speed=0
  this.frozen=true;this.phase='ending-cg';this.endingMusicActive=false
  playing.hidden=true;filmstrip.hidden=true
  this.updateSound(0,true)
  this.endingSeq.startBad({
   volume:this.cfg.muted?0:this.cfg.volume,
   onComplete:()=>this.title()
  })
 }
 resume(){this.close();this.phase='play';this.frozen=false;playing.hidden=false;this.hud()}
 pause(){
  this.freeze()
  this.popup('暂停',`<small>${this.map.name}　·　${this.map.where}</small><div class="column">`+this.btn('resume','继续探索')+this.btn('bag','行囊与手记')+this.btn('save','保存进度',this.fighting)+this.btn('options','游戏设置')+this.btn('help','操作说明')+this.btn('home','返回标题')+'</div><small>调查和战斗结束时自动存档</small>',()=>this.resume())
 }
 freeze(){this.frozen=true;this.phase='panel';this.unlock();this.p.speed=0;playing.hidden=true}
 bag(tab=0){
  this.freeze();const c=this.combat
  const tabs=['行囊','相机','手记','留影']
  let html='<div class="tabs">'+tabs.map((s,i)=>`<button class="${tab===i?'active':''}" data-a="bag${i}">${s}</button>`).join('')+'</div>'
  if(!tab)html+=`<p>体力　${c.hp} / 100　　 濡湿　${Math.round(c.wet*100)}%</p><div class="row"><span>常备药 × ${c.meds}<small>恢复 55 体力，降低濡湿程度</small></span>${this.btn('heal','服用',!c.meds||c.hp===100)}</div>`+FILMS.map((f,i)=>`<div class="row"><span>${f.name}胶卷 × ${c.ammo[i]}<small>${f.desc}</small></span>${this.btn('film'+i,c.film===i?'已装填':'装填',c.film===i||!c.ammo[i])}</div>`).join('')
  if(tab===1)html+='<p>灵力　'+c.points+'</p>'+UPGRADES.map((u,i)=>`<div class="row"><span>${u.name}　${'◆'.repeat(c.upgrades[i])+'◇'.repeat(3-c.upgrades[i])}<small>${u.desc}</small></span>${this.btn('up'+i,c.cost(i)===Infinity?'已满':c.cost(i)+' 灵力',c.points<c.cost(i))}</div>`).join('')
  if(tab===2)html+=this.notes.length?'<div class="column">'+this.notes.map((n,i)=>this.btn('read'+i,n.name)).join('')+'</div>':'<p>尚未找到手记</p>'
  if(tab===2)html+='<p>千鹤的底片　'+this.echoes.length+' / 4</p><small>每一章都有一串只能在取景器里看见的足迹。<br>在交战前找到她的背影并拍照，每帧可得 70 灵力。</small><div class="column">'+this.echoes.map(k=>this.btn('echo'+k,echoes[k].name)).join('')+'</div>'
  if(tab===3)html+=this.snaps.length?'<div class="gallery">'+this.snaps.map((s,i)=>this.btn('snap'+i,'<img src="'+s+'">')).join('')+'</div>':'<p>最近六张照片将在这里显影</p>'
  this.popup(this.map.where,html,()=>this.resume())
 }
 read(n,fromBag=false){
  this.freeze()
  const next=()=>fromBag?this.bag(2):this.resume()
  this.popup(n.name,print(n.index)+`<p>${n.body.replaceAll('\n','<br>')}</p>`,next,'paper')
  this.sound.play('page')
 }
 notice(msg,t=2.3){this.announcement=t;el('#toast').textContent=msg}
 event(name,d){
  this.sound.play(name,d.x==null?undefined:d)
  if(name==='hit')this.hurt=1
  if(name==='banish'){this.kills++;this.notice(SPIRITS[d.type].name+'　已镇送　＋'+d.points+' 灵力')}
  if(name==='death'){
   const isFinalBoss=this.chapter===4&&((this.task?.kind==='fight'&&this.task.index===5)||this.combat.ghosts.some(g=>g.type===5))
   if(isFinalBoss)return this.playBadEnding()
   this.freeze();this.phase='dead'
   this.popup('溺于雨中','<p>水声渐渐淹没了快门声。</p><div class="column">'+this.btn('retry','从存档重试')+this.btn('home','返回标题')+'</div>',null,'death')
  }
  if(name==='empty')this.notice('胶卷耗尽　红圈亮时可用底片反击')
  if(name==='heal')this.notice('服用常备药　体力恢复')
  if(name==='fatal'||name==='shutter'){
   this.flash=1;this.shots++
   if(d.hits)this.notice((d.fatal?'致命摄影':d.hits>1?'多重曝光':d.burst?'连写':'灵击')+'　'+d.damage,1)
  }
  if(name==='reload')this.notice(FILMS[this.combat.film].name+'胶卷')
 }
 advance(){
  this.step++;this.world.sync(this);this.save()
 }
 get nearby(){
  const opts=this.map.extra.filter(o=>!this.found.has(this.art.indexOf(o))&&(o.kind!=='bell'||this.task.kind==='ritual'))
  if(['exit','note'].includes(this.task.kind))opts.push(this.task)
  return opts.filter(o=>coords(this.p,o)<2.12).sort((a,b)=>coords(this.p,a)-coords(this.p,b))[0]
 }
 use(){
  if(!this.active)return
  const o=this.nearby
  if(!o){this.notice(this.task.kind==='memory'?'举起相机，拍下浮现的印记':'靠近后调查',1.3);return}
  if(this.fighting&&o===this.task)return
  this.interact=1;this.intent=false
  if(o.kind==='exit'){
   this.sound.play('door')
   if(this.chapter===4)return this.playEnding()
   return this.enter(this.chapter+1)
  }
  if(o.kind==='note'){
   this.notes.push(o);this.advance();return this.read(o)
  }
  if(o.kind==='bell'){
   this.sound.play('bell',{x:o.x,y:1,z:o.z});this.bells.push(o.index)
   if(this.bells.length===3){
    if(this.bells.join('')==='210'){this.sound.play('puzzle');this.notice('三铃已应　封印消散');this.advance()}
    else {this.bells=[];this.notice('铃音归于寂静　再读一遍船上的歌谣')}
   }else this.notice(this.bells.map(i=>'月舟雨'[i]).join('　·　'))
   return
  }
  this.found.add(this.art.indexOf(o));this.sound.play('pickup')
  if(o.kind==='heal')this.combat.meds++
  if(o.kind==='film')this.combat.ammo[o.index]+=o.count
  this.world.sync(this);this.notice('拾得　'+o.name);if(!this.fighting)this.save()
 }
 visibleFromHere(o){
  const w=this.world,p=this.p
  const eye=p.y+1.54-(this.crouch||0)*.44,end=w.ground(o.x,o.z)+1.4
  for(let i=1;i<36;i++){
   const f=i/36,h=eye+(end-eye)*f
   if(w.blocked(p.x+(o.x-p.x)*f,p.z+(o.z-p.z)*f,h-.01,h+.01,.015))return false
  }
  return true
 }
 echoInFrame(){
  if(this.fighting||this.echoes.includes(this.chapter)||!this.intent)return false
  const o=this.world.traces.subject,p=this.p,d=coords(p,o)
  return d>.35&&d<9&&Math.abs(direction(p,o))<.20&&Math.abs(p.pitch-Math.atan2(o.y-p.y-.22+this.crouch*.44,d))<.24&&this.visibleFromHere(o)
 }
 framed(){
  const o=this.task,p=this.p,d=coords(p,o)
  if(o.kind!=='memory'||d>12||d<.28)return false
  if(!this.visibleFromHere(o))return false
  const dy=Math.max(this.world.water??-10,this.world.ground(o.x,o.z))+1.4-(p.y+1.54-(this.crouch||0)*.44)
  return Math.abs(direction(p,o))<.24&&Math.abs(p.pitch-Math.atan2(dy,d))<.27
 }
 shoot(){
  if(!this.active)return
  if(!this.intent)return this.toggle()
  const c=this.combat;c.update(0,this.context())
  const shot=c.shoot();if(!shot)return
  const picture=this.world.snapshot()
  if(picture){this.snaps.unshift(picture);this.snaps.length=Math.min(6,this.snaps.length)}
  if(this.framed()){
   const n=this.task;this.notes.push(n);this.advance();this.sound.play('puzzle')
   this.intent=false;this.read(n)
  }else if(!shot.hits&&this.echoInFrame()){
   this.echoes.push(this.chapter);c.points+=70;this.sound.play('puzzle');this.save()
   const clue=echoes[this.chapter];this.intent=false
   this.read({...clue,index:this.chapter-1,body:clue.text+'\n\n千鹤的底片　'+this.echoes.length+' / 4　　＋70 灵力'})
  }else if(!this.fighting&&!shot.hits)this.notice('已留影',1.1)
 }
 toggle(){this.intent=!this.intent;this.sound.play('camera')}
 action(a){
  if(a==='home')return this.title()
  if(a==='replay'&&this.phase==='done')return this.sound.replayEnding()
  if(a==='retry')return this.begin(this.checkpoint||this.saved())
  if(a==='skip')return this.finishCut()
  if(a==='pause'&&this.active)return this.pause()
  if(a==='resume')return this.resume()
  if(a==='save'){const ok=this.save();this.sound.play('save');this.resume();return this.notice(ok?'进度已保存':'浏览器存储空间不足')}
  if(a==='options')return this.settings(()=>this.pause())
  if(a==='help')return this.help(()=>this.pause())
  if(a==='bag'||/^bag\d/.test(a))return this.bag(+a[3]||0)
  if(a.startsWith('read'))return this.read(this.notes[+a.slice(4)],true)
  if(a.startsWith('echo')){const k=+a.slice(4);return this.read({...echoes[k],body:echoes[k].text,index:k-1},true)}
  if(a.startsWith('snap'))return this.popup('留影','<img style="width:100%" src="'+this.snaps[+a.slice(4)]+'">',()=>this.bag(3))
  if(a.startsWith('up')){this.combat.upgrade(+a[2]);return this.bag(1)}
  if(a==='heal'){this.combat.heal();return this.bag()}
  if(/^film\d/.test(a)){this.combat.changeFilm(+a[4]);return this.bag()}
  if(!this.active)return
  if(a==='film')this.combat.changeFilm()
  if(a==='use')this.use()
  if(a==='shoot')this.shoot()
  if(a==='aim')this.toggle()
 }
 bind(){
  const stage=el('#stage')
  const look=(x,y,rate=.0028)=>{
   if(!this.active)return
   const n=this.cfg.look*rate*(this.intent?.68:1)
   this.p.yaw=angle(this.p.yaw-x*n);this.p.pitch=clamp(this.p.pitch-y*n,-.88,.76)
  }
  window.addEventListener('keydown',e=>{
   if(!this.running||e.repeat||e.defaultPrevented)return
   if(this.phase==='ending-cg'||this.phase==='credits')return
   if(!panel.hidden){
    if(e.code==='Tab'&&panel.querySelector('.tabs')){e.preventDefault();this.resume()}
    return
   }
   if(!this.active){
    if(e.code==='Space'||e.code==='Enter'||e.code==='Escape'){e.preventDefault();this.finishCut()}
    return
   }
   keys.add(e.code)
   if(['Tab','Space','ArrowDown','ArrowUp'].includes(e.code))e.preventDefault()
   switch(e.code){
    case 'KeyP':case 'Escape':this.pause();break
    case 'Tab':case 'KeyI':this.bag();break
    case 'KeyE':this.use();break
    case 'KeyQ':this.toggle();break
    case 'Space':this.shoot();break
    case 'KeyR':this.combat.changeFilm();break
    case 'KeyH':if(!this.combat.heal())this.notice(this.combat.hp>=100?'体力充足':'没有常备药');break
    case 'KeyF':this.lamp=!this.lamp;break
   }
  })
  window.addEventListener('keyup',e=>keys.delete(e.code))
  window.addEventListener('blur',()=>{keys.clear();if(this.active)this.pause()})
  document.addEventListener('contextmenu',e=>e.preventDefault())
  stage.addEventListener('pointerdown',e=>{
   if(!this.active||e.pointerType==='touch')return
   if(e.button===2)this.toggle()
   if(e.button===0){
    if(this.intent){
     if(document.pointerLockElement===stage)this.shoot()
     else this.shutterPress={x:e.clientX,y:e.clientY}
    }else if(!document.pointerLockElement)stage.requestPointerLock?.()?.catch(()=>{})
   }
  })
  document.addEventListener('pointerup',e=>{
   const press=this.shutterPress
   this.shutterPress=null
   if(this.active&&press&&this.intent&&e.button===0&&Math.hypot(press.x-e.clientX,press.y-e.clientY)<5)this.shoot()
  })
  document.addEventListener('mousemove',e=>{
   if(document.pointerLockElement===stage||e.buttons&1)look(e.movementX,e.movementY)
  })
  document.addEventListener('pointerlockchange',()=>{
   if(this.locked&&!document.pointerLockElement&&this.active)this.pause()
   this.locked=!!document.pointerLockElement
  })
  window.addEventListener('touchstart',e=>{
   if(!this.active)return
   for(let t of e.changedTouches)if(!t.target.closest('button'))this.touch.set(t.identifier,{x:t.clientX,y:t.clientY,move:!!t.target.closest('#stick')})
  })
  window.addEventListener('touchmove',e=>{
   for(let t of e.changedTouches){
    const s=this.touch.get(t.identifier);if(!s)continue
    const dx=t.clientX-s.x,dy=t.clientY-s.y
    if(s.move){
     this.joy=[clamp(dx/39,-1,1),clamp(-dy/39,-1,1)];el('#stick b').style.transform='translate('+this.joy[0]*29+'px,'+-this.joy[1]*29+'px)'
    }else{look(dx,dy,.006);s.x=t.clientX;s.y=t.clientY}
   }
  })
  for(const ev of ['touchend','touchcancel'])window.addEventListener(ev,e=>{
   for(let t of e.changedTouches){
    if(this.touch.get(t.identifier)?.move){this.joy=[0,0];el('#stick b').style.transform=''}
    this.touch.delete(t.identifier)
   }
  })
  el('#ticks').innerHTML=Array.from({length:120},(_,i)=>`<path transform="rotate(${i*3} 150 150)" stroke="currentColor" opacity="${i%5?.32:.8}" d="M150 21v-${i%5?3:i%30?7:16}"/>`).join('')
 }
 move(dt){
  const p=this.p,c=this.combat,held=k=>+keys.has(k)
  const side=held('KeyD')-held('KeyA')+this.joy[0],fwd=held('KeyW')-held('KeyS')+this.joy[1],len=Math.max(1,Math.hypot(side,fwd))
  const turn=(held('ArrowLeft')-held('ArrowRight'))*(this.intent?1.33:2.14)
  p.yaw=angle(p.yaw+turn*dt);p.pitch=clamp(p.pitch+(held('ArrowUp')-held('ArrowDown'))*dt*.93,-.88,.76)
  this.crouch+=(held('KeyC')-this.crouch)*(1-Math.exp(-11*dt))
  this.aim+=(Number(this.intent)-this.aim)*(1-Math.exp(-15*dt))
  this.interact=Math.max(0,this.interact-dt*1.45)
  const run=held('ShiftLeft')||held('ShiftRight')||Math.max(...this.joy.map(Math.abs))>.96
  const speed=(this.intent?1.38:this.crouch>.2?.95:run?4.08:2.28)*(p.water>.04?.73:1)*(this.hurt>.6?.4:1)
  const blend=1-Math.exp(-14*dt)
  p.forward+=(fwd/len-p.forward)*blend;p.strafe+=(side/len-p.strafe)*blend
  const dx=Math.cos(p.yaw)*p.strafe-Math.sin(p.yaw)*p.forward,dz=-Math.cos(p.yaw)*p.forward-Math.sin(p.yaw)*p.strafe
  const oldX=p.x,oldZ=p.z
  for(let k=0;k<4;k++){
   const x=p.x+dx*dt*speed*.25
   if(this.world.walkable(x,p.z))p.x=x
   const z=p.z+dz*dt*speed*.25
   if(this.world.walkable(p.x,z))p.z=z
  }
  p.speed=Math.hypot(oldX-p.x,oldZ-p.z)/Math.max(.001,dt)
  p.y=this.world.ground(p.x,p.z);p.water=Math.max(0,this.world.water-p.y)
  if(this.intent&&c.ghosts.length&&!turn&&!held('ArrowDown')&&!held('ArrowUp')){
   const nearest=c.ghosts.filter(g=>g.hp>0&&Math.abs(direction(p,g))<.26).sort((a,b)=>coords(a,p)-coords(b,p))[0]
   if(nearest){
    const pitch=Math.atan2(nearest.y+(nearest.type===5?1.65:1.32)-p.y-1.54,coords(p,nearest))
    if(Math.abs(p.pitch-pitch)<.33)p.pitch+=(pitch-p.pitch)*Math.min(1,dt*2)
   }
  }
 }
 logic(dt){
  const o=this.task,c=this.combat,p=this.p
  this.hurt=clamp(this.hurt-dt*1.45);this.flash=clamp(this.flash-dt*4);this.announcement-=dt
  if(o.kind==='fight'){
   if(!this.battle&&p.z<=o.z+1.4&&Math.abs(p.x)<4.65){
    this.save();this.battle=true
    const z=Math.max(this.chapter===2?-28:-29,Math.min(o.z-5,p.z-6.5))
    c.spawn(o.index,0,z)
    if(o.index===1&&c.wet>.66)c.spawn(4,2.3,z-2)
    this.notice(SPIRITS[o.index].name+'　·　举起相机',2.8)
   }else if(this.battle&&!this.fighting){
    this.battle=false;this.advance()
   }
  }
  c.update(dt,this.context())
 }
 hud(){
  const o=this.task,c=this.combat,p=this.p,near=this.nearby,g=c.target||c.ghosts.find(g=>g.hp>0),t=g||o
  const info=el('#task'),d=coords(p,t),a=direction(p,t)
  const title=g?'镇送'+SPIRITS[g.type].name:o.kind==='memory'?'拍摄「'+o.name+'」':o.kind==='note'?'调查「'+o.name+'」':o.name
  if(info.dataset.t!==title){
   info.dataset.t=title;info.innerHTML='<small>'+this.map.name+'</small><div>'+title+'</div><em></em>'
  }
  info.querySelector('em').textContent=o.kind==='ritual'?(this.bells.length?'已响　'+this.bells.map(i=>'月舟雨'[i]).join('  '):'◇　◇　◇'):Math.round(d)+' m'
  el('#compass').style.transform='rotate('+-a+'rad)';el('#compass').classList.toggle('enemy',!!g)
  const hp=el('#hp');hp.style.width=c.hp+'%';el('#wet').style.width=c.wet*100+'%'
  el('#toast').style.opacity=clamp(this.announcement*4)
  let action='',tip=''
  if(near)action='E　'+(near.kind==='bell'?'敲响':'')+near.name
  if(o.kind==='ritual'&&!near)tip='雨先落在水面，舟才离开岸边。等到月亮升起，再唤我回家。'
  if(o.kind==='memory'&&d<12&&!near)action=this.intent?(this.framed()?'印记已对焦　·　按下快门':d<.5?'后退几步':'让印记进入圆环'):'Q　举起相机　·　寻找印记'
  if(!this.framed()&&this.echoInFrame())action='千鹤的背影　·　按下快门'
  else if(this.intent&&!g&&!action&&!this.echoes.includes(this.chapter))tip='沿水蓝色足迹寻找失落的底片'
  if(g&&!this.intent)tip='右键 / Q　取景　　　左键 / 空格　拍摄　　　H　用药'
  else if(g&&this.intent&&this.chapter===1)tip='保持对焦蓄力　·　红圈亮起的瞬间拍摄'
  else if(!this.intent&&!near&&this.chapter===1&&this.step===0)tip='WASD　移动　　　Shift　奔跑　　　单击画面控制视角　　　Esc　暂停'
  else if(this.chapter===1&&this.step===3&&!near)tip='Tab　打开行囊，使用灵力强化相机'
  if(matchMedia('(pointer: coarse)').matches){tip='';action=action.replace(/^[EQ]　/,'')}
  el('#action').textContent=action;el('#tips').textContent=tip
  el('#view').hidden=this.aim<.55
  const target=el('#target');target.hidden=!g
  if(g){target.textContent=SPIRITS[g.type].name;target.style.setProperty('--life',100*g.hp/g.maxHp+'%')}
  if(this.aim>=.55){
   el('#view').className=c.fatal?'critical':c.focus>.5||this.framed()?'focus':''
   el('#charge').setAttribute('stroke-dasharray',100*c.charge+' 100')
   el('#fatal').textContent=c.fatal?'致 命 摄 影':c.burst>0?'连 写':c.cooldown>0?'回 卷 中':''
   el('#film').textContent=FILMS[c.film].name+'　'+String(c.ammo[c.film]).padStart(2,'0')+'　'+(matchMedia('(pointer: coarse)').matches?'':'[ R ]')
  }
 }
 updateSound(dt,paused=false){
  const c=this.combat
  const ending=this.phase==='ending-cg'||this.phase==='credits'?(this.endingMusicActive?true:'hold'):(this.phase==='ending'||this.phase==='done')
  this.sound.update(dt,{...this.context(),time:this.time,hp:c.hp,aim:paused?0:this.aim,
   fear:c.fear,ghosts:c.ghosts,paused,ending})
 }
 frame(dt){
  if(this.frozen){if(!this.stilled)this.updateSound(dt,true);this.stilled=true;return}
  this.stilled=false;this.time+=dt
  if(this.active){this.move(dt);this.logic(dt);if(!this.active)return;this.hud()}
  else {
   this.cut+=dt;let index=Math.floor(this.cut/4.1)
   if(index>=this.lines.length)this.finishCut()
   else if(index!==this.line)this.cue(index)
  }
  this.world.render(this,dt)
  this.updateSound(dt)
 }
}
