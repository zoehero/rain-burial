import {asset} from './assets.js'
// Small objects are built at real-world scale. Turned bronze profiles, silk,
// paper, lacquer and porcelain use a single vertex-shaded batch per prop.
import * as T from 'three'

const PI=Math.PI, tau=2*PI, {sin,cos}=Math
const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
const gold=0xf6c679, bronze=0x935e30, dark=0x342825, red=0xb22c22, silk=0xdc4227, cream=0xf2e4bc
const sheets = new Map()
const kanji='"Noto Serif CJK JP","Songti SC","Yu Mincho",serif'
const memories=['鳥居','鍵','舟','雨']
const names=['月','舟','雨']
let prints
function photo() {
  if(!prints) {
    prints=new T.TextureLoader().load(asset('prints.png'))
    prints.colorSpace=T.SRGBColorSpace
    prints.anisotropy=4
  }
  return prints
}

function surface(key,w,h,art) {
  if(sheets.has(key)) return sheets.get(key)
  const canvas=document.createElement('canvas')
  canvas.width=w
  canvas.height=h
  const c=canvas.getContext('2d')
  c.textAlign='center'
  c.textBaseline='middle'
  let seed=2387
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
  art(c,random)
  const tex=new T.CanvasTexture(canvas)
  tex.colorSpace=T.SRGBColorSpace
  tex.anisotropy=4
  sheets.set(key,tex)
  return tex
}

// Tileable low-frequency oxidation and scratches. Formed in object space so a
// scratch continues across the shoulder of a vessel and into the raised band.
function patina() {
  const map=surface('patina',256,256,(c,r)=>{
    const img=c.createImageData(256,256)
    const value=new Float32Array(65536)
    for(let grid=8;grid<=256;grid*=2) {
      const noise=Float32Array.from({length:grid*grid},()=>r()-.5)
      for(let i=0;i<65536;i++) {
        const px=(i%256)*grid/256,py=Math.floor(i/256)*grid/256
        const x=Math.floor(px), y=Math.floor(py), fx=px-x,fy=py-y
        const right=(x+1)%grid, under=(y+1)%grid
        value[i]+=((noise[x+grid*y]*(1-fx)+noise[right+grid*y]*fx)*(1-fy)+(noise[x+grid*under]*(1-fx)+noise[right+grid*under]*fx)*fy)*(.55+.3*grid/256)
      }
    }
    for(let i=0;i<65536;i++) {
      const l=236+53*value[i], oxide=Math.max(0,-value[i]-.36)*128
      img.data.set([l-oxide,l-oxide*.29,l-oxide*.17,255],4*i)
    }
    c.putImageData(img,0,0)
    c.strokeStyle='rgba(44,23,11,.31)'
    c.lineWidth=.5
    for(let i=0;i<230;i++) {
      const x=r()*256, y=r()*256
      c.beginPath()
      c.moveTo(x,y)
      c.lineTo(x+7*r()-3,y+13*r())
      c.stroke()
    }
  })
  map.wrapS=map.wrapT=T.RepeatWrapping
  return map
}

function dustMap() {
  return surface('pearl',96,96,c=>{
    const g=c.createRadialGradient(48,48,0,48,48,48)
    for(const [n,a] of [[0,1],[.077,.98],[.23,.49],[.46,.15],[.8,.034],[1,0]])g.addColorStop(n,'rgba(255,255,255,'+a+')')
    c.fillStyle=g
    c.fillRect(0,0,96,96)
  })
}
function grains(c,r,w,h,n) {
  for(let i=0;i<n;i++){
    c.fillStyle=r()<.6?'rgba(40,15,0,.09)':'rgba(255,248,213,.15)'
    c.fillRect(r()*w,r()*h,1+r()*2,1+r()*4)
  }
}
function vertical(c,text,x,y,size,color,step=1.07) {
  c.fillStyle=color
  c.font='bold '+size+'px '+kanji
  Array.from(text).forEach((s,j)=>c.fillText(s,x,y+j*size*step))
}
function label(text,inverse=false) {
  return surface(text,256,384,(c,r)=>{
    const ink=inverse?'#ebc17a':'#381e11'
    c.fillStyle=inverse?'#45221b':'#e0c598'
    c.fillRect(0,0,256,384)
    c.strokeStyle=inverse?'#c68c47':'#973e24'
    for(const b of [9,16,26]){
      c.lineWidth=b===16?6:2
      c.strokeRect(b,b,256-2*b,384-2*b)
    }
    for(let i=0;i<5;i++){
      c.beginPath()
      c.ellipse(128,51,18,9,i*tau/5,0,tau)
      c.stroke()
    }
    const size=text.length===1?167:text.length===2?115:80
    vertical(c,text,128,192-(text.length-1)*size*.53,size,ink)
    c.fillStyle=inverse?'#bb8340':'#a23a28'
    c.fillRect(111,320,34,32)
    vertical(c,'祓',128,337,27,'#f8d991')
    grains(c,r,256,384,24000)
  })
}
function letter(index) {
  return surface('letter'+index,512,462,(c,r)=>{
    const g=c.createRadialGradient(249,204,72,266,234,330)
    g.addColorStop(0,'#e9dbb3')
    g.addColorStop(.76,'#cab68c')
    g.addColorStop(1,'#826649')
    c.fillStyle=g
    c.fillRect(0,0,512,462)
    c.lineWidth=1.7
    c.strokeStyle='#82583190'
    c.strokeRect(25,26,462,406)
    const lines=[
      ['昭和三十三年','七月十六日','明日水門閉鎖','水鏡神社','灯送りの乙女','六名参拝','鳥居の下','最後の記念撮影'],
      ['七月十七日','白鷺館宿帳','灯送りの乙女','六名御宿泊','千鶴一名','西の間の鍵','衣は乾かず','帳に水の跡'],
      ['水無月の祭','三つの鈴','雨が降り','舟を出し','月の昇る夜','六つの名前を','私のもとに','返しておくれ'],
      ['水の底に','六つの灯','絹の名を','文の名を','春の名を','雪の名を','葵の名を','鈴の名を']
    ][index]
    lines.forEach((line,i)=>{
      const x=458-i*55
      c.beginPath()
      c.moveTo(x-26,26)
      c.lineTo(x-26,432)
      c.stroke()
      c.save()
      c.translate(x,52+r()*18)
      c.rotate((r()-.5)*.058)
      vertical(c,line,0,0,34,'#3b2718',1.16)
      c.restore()
    })
    c.fillStyle='#97311fd2'
    c.fillRect(48,338,71,72)
    vertical(c,'封',83,373,52,'#c89e78')
    grains(c,r,512,462,39000)
  })
}

function sigil(index) {
  return surface('memory'+index,768,768,(c,r)=>{
    c.translate(384,384)
    c.strokeStyle='#b4f3f8'
    c.shadowColor='#63d2ec'
    c.shadowBlur=9
    const line=(x,y,X,Y)=>{c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke()}
    const ring=(radius,weight)=>{
      c.lineWidth=weight
      c.beginPath()
      c.arc(0,0,radius,0,tau)
      c.stroke()
    }
    for(const [rad,weight] of [[161,4],[174,1],[230,2],[247,5],[264,1],[326,2]])ring(rad,weight)
    c.save()
    c.lineWidth=2.5
    for(let i=0;i<48;i++){
      c.rotate(tau/48)
      line(0,226,0,237)
      if(i%3===0){
        c.beginPath()
        c.moveTo(0,168)
        c.bezierCurveTo(28,202,28,221,0,248)
        c.bezierCurveTo(-28,221,-28,202,0,168)
        c.stroke()
        line(0,252,0,265)
        if(i%6===0){
          c.beginPath()
          c.moveTo(0,249); c.lineTo(-23,286); c.lineTo(0,352); c.lineTo(23,286);c.closePath()
          c.stroke()
          line(0,282,0,370)
        } else vertical(c,'鎮魂結界'[i/3%4],0,-293,34,'#c2faff')
      }
    }
    c.restore()
    const text=memories[index]
    vertical(c,text,0,text.length===1?0:-63,text.length===1?188:117,'#ecffff')
    c.shadowBlur=0
    c.globalCompositeOperation='destination-out'
    for(let i=0;i<22000;i++){
      c.fillStyle='rgba(0,0,0,'+r()*.87+')'
      c.fillRect(r()*768-384,r()*768-384,r()*4,1+r()*6)
    }
  })
}

// Shade ridges and verdigris into the mesh, preserving a single draw call.
class Workshop {
  constructor(root) {
    this.root=root
    this.positions=[];this.normals=[];this.colors=[];this.indices=[];this.uv=[]
    this.seed=322
  }
  add(g,color,x=0,y=0,z=0,rx=0,ry=0,rz=0) {
    const base=this.positions.length/3
    const col=new T.Color(color)
    if(rx||ry||rz) g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz,'YXZ')))
    const {position:p,normal:n}=g.attributes
    for(let i=0;i<p.count;i++){
      const nx=n.getX(i), ny=n.getY(i), nz=n.getZ(i)
      this.positions.push(p.getX(i)+x,p.getY(i)+y,p.getZ(i)+z)
      this.normals.push(nx,ny,nz)
      this.uv.push((p.getX(i)+x+.73*(p.getZ(i)+z))*1.94,(p.getY(i)+y-.62*(p.getZ(i)+z))*1.94)
      const jitter=((this.seed=Math.imul(this.seed,1664525)+1013904223|0)>>>0)/4294967296
      const shade=.79+.18*ny+.16*jitter
      this.colors.push(col.r*shade,col.g*shade,col.b*shade)
    }
    for(const i of g.index.array)this.indices.push(base+i)
    g.dispose()
  }
  // A turned vessel or a stepped rectangular moulding with radius in metres.
  turn(x,y,z,profile,color,segments=32,stretch=1,square=false) {
    const g=new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r,h)),segments)
    if(square) {
      const p=g.attributes.position
      for(let i=0;i<p.count;i++){
        const x=p.getX(i), z=p.getZ(i)
        const m=Math.hypot(x,z)/Math.max(.00000001,(x**12+z**12)**(1/12))
        p.setXYZ(i,x*m,p.getY(i),z*m)
      }
      g.computeVertexNormals()
    }
    g.scale(1,1,stretch)
    this.add(g,color,x,y,z)
  }
  box(x,y,z,w,h,d,color,bevel=.0035) {
    const b=Math.min(bevel,Math.min(w,h,d)*.28)
    this.turn(x,y,z,[[0,0],[w/2-b,0],[w/2,b],[w/2,h-b],[w/2-b,h],[0,h]],color,16,d/w,true)
  }
  cord(points,r,color,segments=12) {
    const curve=new T.CatmullRomCurve3(points.map(p=>v(...p)))
    this.add(new T.TubeGeometry(curve,segments,r,5,false),color)
  }
  bead(x,y,z,r,color,h=1) {
    this.add(new T.SphereGeometry(r,8,5).scale(1,h,1),color,x,y,z)
  }
  ring(x,y,z,r,gauge,color,rx=PI/2,sy=1) {
    this.add(new T.TorusGeometry(r,gauge,5,24).scale(1,sy,1),color,x,y,z,rx)
  }
  tassel(x,y,z,length) {
    this.bead(x,y,z,.014,gold)
    this.turn(x,y,z,[[.023,-length],[.014,-length*.66],[.011,-.02],[.014,-.01],[.001,0]],red,12)
    this.ring(x,y-.027,z,.012,.003,gold)
    for(let i=0;i<9;i++){
      const dx=sin(i*tau/9),dz=cos(i*tau/9)
      this.cord([[x+dx*.009,y-.02,z+dz*.009],[x+dx*.016,y-length*.63,z+dz*.016],[x+dx*.024,y-length*(1+.074*sin(i)),z+dz*.024]],.0028,i%2?silk:0x982419,4)
    }
  }
  panel(x,y,z,w,h,map,rotX=0,rotY=0,slice=-1,warp=.001) {
    const g=new T.PlaneGeometry(w,h,16,12)
    const {uv,position}=g.attributes
    for(let i=0;i<uv.count;i++) {
      const u=uv.getX(i),v=uv.getY(i)
      position.setZ(i,warp*(sin(u*7+v*3)+.25*cos(v*9)+Math.abs(u-.5)**3*5))
      if(slice>=0) uv.setXY(i,(slice%2)*.5+.014+u*.472,Math.floor(slice/2)===1?.014+.472*v:.514+.472*v)
    }
    g.computeVertexNormals()
    const mat=new T.MeshStandardMaterial({map,side:T.DoubleSide,roughness:.72,emissiveMap:map,emissive:0xfcddb8,emissiveIntensity:.26})
    const mesh=new T.Mesh(g,mat)
    mesh.position.set(x,y,z)
    mesh.rotation.set(rotX,rotY,0,'YXZ')
    this.root.add(mesh)
    return mesh
  }
  finish(){
    const g=new T.BufferGeometry()
    g.setIndex(this.indices)
    g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
    for(const [attr,array] of [['position',this.positions],['normal',this.normals],['color',this.colors]])g.setAttribute(attr,new T.Float32BufferAttribute(array,3))
    const mat=new T.MeshStandardMaterial({vertexColors:true,map:patina(),bumpMap:patina(),bumpScale:.0012,metalness:.33,roughness:.47,emissive:0x210f04,emissiveIntensity:.23})
    const mesh=new T.Mesh(g,mat)
    mesh.castShadow=true
    mesh.receiveShadow=true
    this.root.add(mesh)
  }
}

function buildBell(w,i) {
  // Capped cypress uprights, copper shoes, cambered lintel and braided rope.
  for(const x of [-.307,.307]){
    w.box(x,0,0,.167,.062,.39,dark)
    w.box(x,.062,0,.126,.032,.23,bronze)
    w.box(x,.094,0,.086,1.15,.084,red)
    for(const y of [.099,.228,1.026,1.126,1.193]){
      w.box(x,y,0,.097,.039,.097,bronze)
      w.box(x,y+.021,0,.102,.007,.102,gold)
      w.bead(x,y+.011,.051,.008,gold)
    }
    w.box(x,1.238,0,.101,.042,.102,dark)
    w.box(x,1.28,0,.082,.011,.09,gold)
  }
  w.box(0,1.062,0,.815,.069,.09,dark)
  w.box(0,1.137,0,.86,.033,.125,bronze)
  for(const y of [1.172,1.193,1.215])w.cord([[-.468,y+.065,0],[-.397,y+.031,0],[0,y,0],[.397,y+.031,0],[.468,y+.065,0]],.027,y===1.172?gold:dark,24)
  for(let i=0;i<2;i++){
    const pts=[]
    for(let k=0;k<=44;k++){
      const f=k/44
      pts.push([-.37+.74*f,1.157-.071*sin(PI*f)+.006*cos(1.57*k+PI*i),.069+.006*sin(1.57*k+PI*i)])
    }
    w.cord(pts,.009,cream,44)
  }
  for(const sign of [-1,1]){
    // Angular folded washi strips (shide).
    for(let k=0;k<4;k++){
      const x=sign*(.25-.013*(k%2))
      w.add(new T.BoxGeometry(.044,.047,.002),cream,x,1.091-.04*k,.092,0,0,k%2?-.32:.38)
    }
    w.tassel(.363*sign,1.083,.074,.17)
  }
  w.ring(0,1.006,0,.068,.016,bronze,0,1.18)
  w.ring(0,1.01,0,.069,.005,gold,0,1.18)
  const profile=[[.132,.389],[.2,.338],[.213,.337],[.219,.346],[.217,.369],[.193,.395],[.176,.467],[.168,.717],[.151,.822],[.119,.879],[.068,.916],[.028,.917],[.018,.947],[0,.95]]
  w.turn(0,0,0,profile,0x995f2e,48)
  for(const [h,r] of [[.365,.21],[.395,.194],[.437,.181],[.514,.175],[.71,.168],[.736,.166],[.819,.152],[.847,.14],[.899,.09]])w.ring(0,h,0,r,.0056,gold)
  for(let j=0;j<20;j++) {
    const a=tau*j/20
    for(let k=0;k<2;k++){
      const r=.167-.007*k
      w.bead(sin(a)*r,.754+.035*k,cos(a)*r,.011,bronze)
    }
    if(j%5===0) w.cord([[sin(a)*.178,.436,cos(a)*.178],[sin(a)*.173,.59,cos(a)*.173],[sin(a)*.167,.723,cos(a)*.167]],.007,gold,5)
  }
  w.box(0,.45,.173,.168,.249,.02,gold)
  w.panel(0,.575,.186,.156,.238,label(names[i%3],true))
  w.ring(0,.327,0,.038,.012,bronze,0)
  w.bead(0,.316,0,.042,gold,1.18)
  w.cord([[0,.312,0],[.016,.215,.034],[.029,.162,.064]],.009,silk)
  w.tassel(.029,.161,.064,.123)
}

function buildNote(w,i) {
  // A photograph tucked against the lid of an old letter box.
  w.box(0,.005,0,.438,.042,.302,dark)
  w.box(0,.04,0,.439,.006,.309,bronze)
  w.box(0,.046,0,.424,.009,.284,red)
  const lid=new T.BoxGeometry(.414,.244,.018)
  w.add(lid,0x44241a,0,.162,-.157,-.34)
  const card=new T.BoxGeometry(.32,.216,.005)
  w.add(card,cream,-.022,.166,-.144,-.34)
  w.panel(-.022,.168,-.138,.296,.19,photo(),-.34,0,i,.00055)
  w.panel(.019,.066,.042,.31,.232,letter(i),-PI/2,-.135,-1,.004)
  w.turn(-.091,.062,.118,[[.03,0],[.034,.009],[.028,.02],[0,.02]],red,17)
  w.ring(-.091,.083,.118,.016,.003,gold)
  for(let k=0;k<2;k++)w.cord([[.18,.024,-.136],[.19,.084,.048-k*.033],[-.09,.08,.118],[-.21,.026,.171-k*.027]],.0026,k?red:silk)
}

function buildFilm(w,i) {
  const x=-.085
  w.box(x,.003,-.01,.304,.182,.204,0x352832)
  w.box(x,.195,-.01,.307,.071,.209,0x653c28)
  for(const y of [.019,.166,.19,.245])w.box(x,y,-.01,.31,.009,.215,bronze)
  for(const a of [-1,1]) {
    const X=x+a*.104
    w.box(X,.009,-.01,.024,.26,.218,red)
    for(const y of [.04,.134,.235])w.bead(X,y,.102,.007,gold)
    w.box(X,.145,.105,.037,.05,.013,bronze)
    w.bead(X,.17,.117,.01,gold)
    w.ring(X,.15,.119,.017,.003,gold,0,1.4)
  }
  w.panel(x,.141,.104,.145,.213,label(['白梅','朱砂','月蝕'][i%3]))
  w.cord([[x-.091,.262,-.01],[x-.063,.301,-.01],[x+.057,.301,-.01],[x+.091,.262,-.01]],.011,bronze)
  // Turned spool, ribbed winding key and a loose end of perforated film.
  w.turn(.16,0,.015,[[.071,.004],[.084,.008],[.084,.026],[.073,.034],[.071,.197],[.083,.206],[.081,.227],[.04,.231],[.036,.251],[.008,.251],[.008,.224],[0,.224]],dark)
  for(const y of [.017,.211])w.ring(.16,y,.015,.081,.005,gold)
  for(const y of [.048,.065,.17,.187])w.ring(.16,y,.015,.071,.004,bronze)
  for(let k=0;k<18;k++){
    const a=tau*k/18
    w.cord([[.16+.035*cos(a),.229,.015+.035*sin(a)],[.16+.035*cos(a),.253,.015+.035*sin(a)]],.003,bronze,2)
  }
  w.box(.162,.07,.122,.149,.086,.003,0x53341c)
  for(let k=0;k<9;k++)for(const y of [.077,.146]) w.box(.098+.016*k,y,.124,.008,.005,.003,cream)
  w.panel(.15,.112,.125,.089,.056,photo(),0,0,i%4,.0003)
}

function buildFlask(w) {
  const outline=[[.07,.005],[.102,.005],[.112,.019],[.115,.032],[.136,.066],[.144,.13],[.131,.175],[.091,.211],[.075,.236],[.077,.25],[.087,.266],[.09,.286],[.084,.311],[.059,.333],[.036,.346],[.034,.369],[.045,.376],[.045,.389],[.034,.392],[0,.39]]
  w.turn(0,0,0,outline,0x386c62,48)
  w.turn(0,.385,0,[[.027,0],[.032,.027],[.041,.03],[.044,.047],[.033,.056],[0,.056]],dark,18)
  for(const [y,r] of [[.012,.105],[.036,.115],[.076,.139],[.183,.122],[.22,.086],[.248,.075],[.305,.086],[.38,.043],[.434,.035]])w.ring(0,y,0,r,.004,gold)
  for(let i=0;i<3;i++)w.ring(0,.349+.01*i,0,.039,.006,silk)
  w.panel(0,.142,.148,.092,.147,label('常備藥'),-.095,0,-1,.002)
  for(const sign of [-1,1]){
    w.cord([[.008*sign,.352,.047],[.074*sign,.38,.059],[.113*sign,.353,.071],[.077*sign,.328,.076],[0,.349,.046]],.006,silk)
    w.cord([[.008*sign,.347,.052],[.056*sign,.311,.098],[.109*sign,.215,.106],[.134*sign,.166,.119]],.004,red)
    w.tassel(.134*sign,.164,.119,.095)
  }
  w.bead(0,.35,.057,.018,gold)
  for(let j=0;j<16;j++){
    const a=j*tau/16
    if(cos(a)>.89)continue
    w.cord([[sin(a)*.129,.065,cos(a)*.129],[sin(a)*.144,.125,cos(a)*.144],[sin(a)*.128,.18,cos(a)*.128]],.0027,0x81ad8a,5)
  }
}

export function makeRelic(kind,index=0) {
  const root=new T.Group()
  root.name='遺物・'+kind+'・'+index
  const memory=kind==='memory', bell=kind==='bell'
  let mark
  if(memory) {
    mark=new T.Sprite(new T.SpriteMaterial({map:sigil(index%4),transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}))
    mark.position.y=1.4
    mark.scale.setScalar(1.46)
    root.add(mark)
    root.visible=false
  } else {
    const w=new Workshop(root)
    if(bell)buildBell(w,index)
    else if(kind==='film')buildFilm(w,index)
    else if(kind==='note')buildNote(w,index%4)
    else if(kind==='heal')buildFlask(w)
    w.finish()
  }
  const count=memory?22:bell?11:8
  const particles=new T.BufferGeometry()
  const p=new T.BufferAttribute(new Float32Array(count*3),3)
  particles.setAttribute('position',p)
  const specks=new T.Points(particles,new T.PointsMaterial({color:memory?0xaffbff:bell?0xffbe63:0xffe3a6,size:.113,map:dustMap(),transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}))
  specks.frustumCulled=false
  root.add(specks)
  const base=memory?1.4:bell?.76:kind==='heal'?.34:.215
  function update(time,dt,aim=0,distance=0) {
    if(memory){
      root.visible=aim>.015
      if(!root.visible)return
      mark.material.opacity=aim*(.76+.12*sin(time*1.86))
      mark.position.y=base+.041*sin(time*1.13)
      mark.material.rotation=.025*sin(time*.51)
    }
    const t=time+index*3.21
    specks.material.opacity=(memory?aim:1)*(.72+.19*sin(t*2.93))
    specks.material.size=Math.min(.27,.099+distance*.009)
    for(let j=0;j<count;j++){
      const f=(t*(.14+.017*j)+j*.614)%1
      const a=t*(j%2?.54:-.36)+j*5.2
      const r=(memory?.31:bell?.19:.067)+.113*sin(f*PI)
      const y=base+(f-.27)*(memory?1.24:bell?.89:.48)
      p.setXYZ(j,r*cos(a),y,r*sin(a))
    }
    p.needsUpdate=true
  }
  update(0,0,0)
  return {root,update}
}
