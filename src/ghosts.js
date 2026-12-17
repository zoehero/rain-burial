// Rain Burial • the inhabitants of the negative.
// Rest meshes are sculpted in metres around their bind poses. A palette of rigid
// transforms blends the joints; strips of cloth and hair have independent drag.
import * as T from 'three'
const {sin, cos, abs, pow, exp, PI, sqrt, max, min} = Math
const TAU = PI*2
const sat = x => max(0,min(1,x))
const mix = (a,b,t) => a+(b-a)*t
const smooth = (x,a,b) => { let t = sat((x-a)/(b-a)); return t*t*(3-2*t) }
const V = (x,y,z) => new T.Vector3(x,y,z)
const col = c => new T.Color(c).toArray()
const shade = (a,t) => [a[0]*t,a[1]*t,a[2]*t]
const blend = (a,b,t) => [mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)]
const random = seed => () => ((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const metal = col(0xc69959), ink=col(0x0e0b10), paper=col(0xe7dcb9), red=col(0x9f1325)
const SKIN=0, CLOTH=1, HAIR=2, GOLD=3, FIRE=4, SILK=5, VOID=6, LENS=7
let noise
function fibreMap(){
  if (noise) return noise
  const rng=random(413), w=256, data = new Uint8Array(w*w*4)
  let maps = [4,8,16,32,64,128,256].map(n=>{
    let d=Float32Array.from({length:n*n},rng)
    const a=(x,y)=>d[(x%n)+(y%n)*n]
    return (u,v)=>{
      let x=Math.floor(u*n), y=Math.floor(v*n)
      let fx=smooth(u*n-x,0,1), fy=smooth(v*n-y,0,1)
      return mix(mix(a(x,y),a(x+1,y),fx),mix(a(x,y+1),a(x+1,y+1),fx),fy)
    }
  })
  for(let y=0;y<w;y++)for(let x=0;x<w;x++){
    let k=4*(x+y*w), u=x/w,v=y/w
    let fbm=maps.reduce((a,m,i)=>a+m(u,v)*[.33,.23,.16,.12,.08,.05,.03][i],0)
    let petal=0
    for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
      const dx=4*u-2-i*2,dy=4*v-2-j*2
      const r=Math.hypot(dx,dy), a=Math.atan2(dx,dy)+.22*(i+j)
      let d=r-(.42+.12*cos(a*5))
      petal=max(petal, .5*smooth(d,.02,-.02)+.5*smooth(abs(d),.055,.004),smooth(r,.14,.09))
      if (r<1 && dy<0) petal=max(petal,.56*smooth(abs(sin(r*PI*5)),.28,.04))
    }
    data[k]=255*sat(.5+(fbm-.5)*1.9)
    data[k+1]=255*petal
    data[k+2]=255*(.65*maps[6](u,v*.04)+.35*maps[4](u,v*.09))
    data[k+3]=255*rng()
  }
  noise=new T.DataTexture(data,w,w)
  noise.wrapS=noise.wrapT=T.RepeatWrapping
  noise.minFilter=T.LinearMipmapLinearFilter
  noise.magFilter=T.LinearFilter
  noise.generateMipmaps=true
  noise.needsUpdate=true
  return noise
}

const restCache=new Map()
function sculpt(type){
  if(restCache.has(type)) return restCache.get(type)
  const miko=type===0, lake=type===1, inn=type===2, veil=type===3, soot=type===4, deity=type===5
  const rng=random(817+type)
  const skin=col([0xdde1d9,0xaebec7,0xc6bdac,0xd2d9d9,0x363036,0xe6ddd3][type])
  const hair=col(inn?0x48474b:lake?0x10181c:0x0d0b10)
  const robe=col([0xd6cdbe,0x788e91,0x35434d,0xcfcfc9,0x201d21,0x691121][type])
  const skirt=miko?col(0x841627):deity?col(0x430c19):shade(robe,.8)
  const trim=miko?red:deity?metal:inn?col(0xb99e83):veil?col(0xa49d93):col(0x414957)
  const sash=col([0x712123,0x34363e,0x925647,0x938484,0x141416,0x1b1116][type])
  let pos=[],rgb=[],idx=[],middle=[],far=[],uv=[],attrib=[],weights=[]
  let pivots=[[0,.90,0],[0,1.075,0],[0,1.445,0]]
  const handCount=deity?6:2
  const torso=y=>[0,1,smooth(y,.90,1.26)]
  const scalp=[2,2,0]
  function grid(cols,rows,mat,bones,fn){
    const start=pos.length/3,w=cols+1
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      let u=i/cols,v=j/rows
      let [x,y,z,c,drag=0,torn=0,s=u,t=v]=fn(u,v,i,j)
      let b=typeof bones==='function'?bones(y,u,v):bones
      pos.push(x,y,z); rgb.push(...c)
      attrib.push(mat,drag,torn)
      weights.push(...b); uv.push(s,t)
      if(i<cols&&j<rows){
        let a=start+i+w*j;idx.push(a,a+1,a+w,a+w,a+1,a+w+1)
      }
    }
    // Mip levels share the near mesh's vertex data and authored normals.
    // Decimate each patch in parameter space, preserving cuffs and boundaries.
    for(let detail=1;detail<=2;detail++){
      const dst=detail===2?far:middle
      let nx=min(cols,max(cols<=4?1:3,Math.round(cols/(detail===2?4:2))))
      let ny=min(rows,max(2,Math.round(rows/(detail===2?4:2))))
      if(rows===1) ny=1
      for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
        let x0=Math.round(i*cols/nx),x1=Math.round((i+1)*cols/nx)
        let y0=start+Math.round(j*rows/ny)*w,y1=start+Math.round((j+1)*rows/ny)*w
        dst.push(x0+y0,x1+y0,x0+y1,x0+y1,x1+y0,x1+y1)
      }
    }
  }
  function oval(b,mat,c,x,y,z,rx,ry,rz,n=10,m=6){
    grid(n,m,mat,b,(u,v)=>{
      let a=(u-.5)*TAU,h=(v-.5)*PI
      return [x+sin(a)*rx*cos(h),y+sin(h)*ry,z+cos(a)*rz*cos(h),c]
    })
  }
  function tube(b,mat,c,points,radii,n=8,steps=points.length*2,drag=0,flat=1){
    let path = new T.CatmullRomCurve3(points.map(a=>V(...a)))
    let N, B, origin, r
    grid(n,steps,mat,b,(u,v,i,j)=>{
      if (!i){
        origin=path.getPoint(v)
        let t=path.getTangent(v)
        if(!j) N=abs(t.z)<.88 ? V(0,0,1) : V(1,0,0)
        B=V(0,0,0).crossVectors(N,t).normalize()
        N=V(0,0,0).crossVectors(t,B).normalize()
        let k=v*(radii.length-1), k0=Math.floor(k)
        r=mix(radii[k0],radii[min(radii.length-1,k0+1)],k-k0)
      }
      let a=TAU*u,p=origin.clone().addScaledVector(N,r*sin(a)*flat).addScaledVector(B,r*cos(a))
      return [p.x,p.y,p.z,typeof c==='function'?c(u,v):c,drag*v*v]
    })
  }
  function ring(b,mat,c,profile,n=32,m=profile.length-1,detail){
    grid(n,m,mat,b,(u,v,i,j)=>{
      let k=v*(profile.length-1),i0=Math.floor(k)
      let [y,rx,rz,oz=0,ox=0]=profile[i0].map((p,l)=>mix(p,profile[min(i0+1,profile.length-1)][l],k-i0))
      let a=(u-.5)*TAU
      let x=ox+rx*sin(a),z=oz+rz*cos(a)
      return detail?detail(x,y,z,a,u,v,i,j):[x,y,z,c]
    })
  }
  // A lightly caved-in skull, mouth pulled down, cloudy corneas and tear ducts.
  const eyes=1.586,chin=1.472
  const mouth=[.006,.028,.017,.011,.052,.003][type]
  let head=[[chin-.45*mouth,.0002,.0002,.052],[1.477-.4*mouth,.034,.044,.035],
    [1.488-.35*mouth,.049,.062,.023],[1.505-.15*mouth,.061,.070,.022],
    [1.53,.071,.079,.017],[1.55,.08,.086,.011],[1.567,.085,.091,.008],[1.584,.085,.094,.005],
    [1.603,.085,.097,.004],[1.625,.087,.099,.001],[1.65,.085,.096,0],[1.679,.075,.086,-.004],
    [1.702,.055,.072,-.003],[1.718,.028,.04,-.004],[1.724,.002,.002,0]]
  const gauss=(x,s)=>exp(-pow(x/s,2))
  ring(scalp,SKIN,skin,head,100,68,(x,y,z,a)=>{
    let jaw=smooth(y,1.563,1.45)
    x*=1-jaw*[.14,-.025,.10,.145,.18,.12][type]
    let p=abs(x),f=smooth(cos(a),.2,.62)
    let lid=y-eyes-.10*(p-.034)
    let socket=gauss(p-.034,.026)*gauss(lid,.017)
    let nose=gauss(x,.012)*gauss(y-1.567,.034)
    let snout=gauss(x,.032)*gauss(y-1.527,.023)
    let cheek=gauss(p-.054,.025)*gauss(y-1.557,.020)
    let brow=gauss(p-.032,.030)*gauss(y-1.603,.010)
    let gaunt=gauss(p-.063,.018)*gauss(y-1.531,.023)
    let philtrum=gauss(x,.004)*gauss(y-1.536,.008)
    let lip=gauss(x,.024)*gauss(y-1.516,.012+mouth*.3)
    z+=(nose*.013 - socket*.015+snout*.007+cheek*.006+brow*.005-gaunt*.006-philtrum*.003+lip*.002)*f
    let c=blend(skin,col(0x5e5360),sat(f*(socket*1.45+gaunt*.5+.25*gauss(p-.038,.03)*gauss(lid+.019,.017))))
    c=shade(c,1-.4*lip*f-.3*cheek*f-.25*f*(1-smooth(y,1.45,1.5)))
    let tear=gauss(p-.032-.002*cos(147*y+2*a),.006)*gauss(y-1.558,.034)
    let vein=smooth(y,1.475,1.57)*gauss(p-.043,.029)*(.5+.5*sin(295*y+107*p+2*sin(p*171)))
    c=blend(c,col(0x302535),sat(f*(.52*tear+.23*vein+.44*gauss(p-.035,.033)*gauss(lid+.007,.023))))
    c=shade(c,1-.23*jaw-.21*gaunt*f)
    if(inn){
      let w=sin(450*y+15*a)+.51*sin(610*y+28*cos(3*a))
      let fold=gauss(p-.024+.43*(y-1.534),.004)*gauss(y-1.527,.027)
      z+=f*(.0014*w-.004*fold)
      c=shade(c,1-f*(.15*w+.42*fold+.22*gaunt))
    }
    if(soot) c=shade(c,.3+.6*rng())
    return [x,y,z,c]
  })
  ring(y=>[1,2,smooth(y,1.414,1.50)],SKIN,skin,[[1.32,.09,.07,-.01],[1.39,.059,.052,-.003],[1.45,.041,.045,-.011],[1.50,.044,.049,-.014],[1.56,.051,.047,-.009]])
  if(lake||inn||veil) {
    // A frayed length of the well rope, caught against the throat.
    for(let j=0;j<3;j++){
      let points=Array.from({length:13},(_,i)=>{
        let a=TAU*i/12
        return [.048*sin(a),1.439+.006*j+.008*sin(a+.2*j),.05*cos(a)-.01]
      })
      tube(y=>[1,2,smooth(y,1.414,1.50)],CLOTH,shade(sash,1.12+j*.13),points,[.003,.004,.003],6,15)
    }
  }
  for(let s of [-1,1]){
    oval(scalp,SKIN,skin,s*.083,1.555,-.005,.014,.029,.019)
    let height=[.014,.019,.010,.014,.017,.011][type]
    let eyeLine=(u,dy=0)=>[s*mix(.014,.054,u),eyes-.002+.003*u+dy,.092-.011*u+.002*sin(u*PI)]
    let lostEye=(inn&&s===-1)||(lake&&s===1)
    let pupil=lostEye?0:deity?.003:.0037
    grid(28,12,SKIN,scalp,(u,v)=>{
      let [x,y,z]=eyeLine(u,(v-.45)*height*pow(sin(PI*u),.72))
      let radius=Math.hypot(x-.034*s,y-eyes-.0017)
      let c=blend(col(0x39333a),col(0xbac0bd),smooth(radius,.017,.006))
      c=blend(c,col(0x342e33),smooth(radius,.007,.005))
      c=blend(c,col(lostEye?0x788589:deity?0xd99d59:0x92a3a5),smooth(radius,.006,.004))
      if(lostEye||soot)c=shade(c,soot?.062:.31)
      else c=blend(c,ink,smooth(radius,pupil,pupil-.0009))
      return [x,y,z+.003*sin(PI*v)*sin(PI*u),c]
    })
    if(!lostEye||soot) {
      const eyeColor=deity?col(0xffbe57):col(0xe1feff)
      oval(scalp,FIRE,eyeColor,.034*s-.001,eyes+.003,.093,soot?.0023:.0012,soot?.0025:.0013,.0009,7,4)
    }
    for(let d of [-1,1]){
      let points=Array.from({length:7},(_,i)=>eyeLine(i/6,d*height*.53*pow(sin(PI*i/6),.77)))
      tube(scalp,SKIN,d===1?ink:col(0x482a34),points,[.0004,.0014,.0021,.0017,.0014,.001,.0004],6)
    }
    const brow=Array.from({length:6},(_,i)=>{
      let [x,y,z]=eyeLine(i/5)
      return [x,y+.016+.002*cos(PI*i/5)+.003*sin(PI*i/5)+(inn?.005:0),z+.008-.004*pow(i/5,2)]
    })
    tube(scalp,HAIR,hair,brow,[.001,.0025,.002,.0012,.0001],6)
    if(miko||deity||s<0){
      let blood=col(deity?0x752332:0x1f1720)
      tube(scalp,VOID,blood,[[s*.028,eyes-.006,.094],[s*.031,1.567,.0965],[s*.035,1.553,.094],[s*.031,1.53,.091],[s*.04,1.504,.078]],[.0018,.001,.002,.0009,0],6)
      for(let j=0;j<2;j++){
        let x=.031+.006*j
        tube(scalp,SKIN,col(0x514047),[[s*x,1.574,.094],[s*(x+.003),1.558,.094-j*.002],[s*(x-.002),1.547,.091-j*.002],[s*(x+.004),1.526,.088-j*.004]],[.0007,.0012,.0007,.0001],4)
      }
    }
    oval(scalp,SKIN,shade(skin,.7),s*.009,1.546,.104,.008,.005,.007)
    oval(scalp,VOID,ink,s*.008,1.543,.109,.004,.0018,.003)
  }
  ring(scalp,SKIN,skin,[[1.54,.002,.002,.105],[1.546,.008,.009,.11],[1.552,.010,.011,.11],[1.562,.008,.009,.104],[1.581,.008,.006,.10],[1.599,.012,.005,.097]],14,14)
  let mw=soot?.031:lake?.021:inn?.023:.020
  let mouthLine=(u,v)=>{
    let p=(u-.5)*2
    return [mw*p,1.518-(inn?.004:lake?.003:deity?-.003:.002)*p*p+(v-.58)*mouth*sqrt(max(0,1-p*p)),.105-.008*p*p-.008*(1-v)*mouth/.044]
  }
  grid(24,12,VOID,scalp,(u,v)=>[...mouthLine(u,v),ink])
  for(let d=0;d<=1;d++){
    let edge=Array.from({length:11},(_,i)=>{
      let p=mouthLine(i/10,d)
      if(d)p[1]+=.0015*sin(abs(i-5)*1.4)
      return p
    })
    tube(scalp,SKIN,col(deity?0x901c27:0x582f39),edge,[.0003,.0018,.0024,.003,.0024,.0018,.0003],8)
    if(mouth>.015)for(let i=0;i<7;i++){
      let [x,y,z]=mouthLine(.17+i*.11,d)
      oval(scalp,SKIN,shade(paper,.36+rng()*.24),x,y+.002*(1-d*2),z+.0001,.003,.004,.0017,6,4)
    }
  }
  if(miko||deity)for(let j=0;j<3;j++)oval(scalp,SKIN,red,0,1.606+j*.007,.102,.003+j*.0008,.005,.0017)

  // Hair grows from the crown, with overlapping damp locks, fine clumps and flyaways.
  grid(46,12,HAIR,scalp,(u,v)=>{
    let a=(u-.5)*TAU, h=v*(1.28+1.06*(1-cos(a))*.5+.07*cos(8*a))
    return [.097*sin(a)*sin(h),1.597+.138*cos(h),.112*cos(a)*sin(h),hair]
  })
  const locks=veil?82:inn?29:soot?30:54
  for(let j=0;j<locks;j++){
    let f=j/locks,a=(f-.5)*TAU+.04*rng(),s=Math.sign(a)||1
    let w=.007+.014*rng(), bend=(a+s*.75*smooth(abs(a),1.6,.01))
    if(veil) bend=a+.1*cos(2*a)+.12+.21*smooth(abs(a+.54),.32,.0)*Math.sign(a+.54)
    if(soot) bend=a+s*.64*smooth(abs(a),1.6,.01)
    let long=inn?.15+rng()*.14:veil?1.11+.4*rng():soot?.38+.36*rng():miko?.65+.28*rng():.46+.57*rng()
    let off=.008*rng(), height=1.736+off, phi=rng()*TAU
    let side=sin(bend), front=cos(bend)
    let baseX=.104*side, baseZ=.12*front
    let randDir=rng()-.5
    let c=shade(hair,.5+2.25*rng())
    let wave=lake?.035:soot?.09:.012
    let series=[
      [.012*sin(a),height,.012*cos(a)],
      [.074*sin(a),height-.031,.081*cos(a)],
      [baseX,1.633,baseZ],
      [baseX*1.08,1.505,baseZ*1.09],
    ]
    let segs=inn?3:8
    for(let k=1;k<=segs;k++){
      let g=k/segs,h=long*g
      let widen=smooth(h,.0,.17), fly=smooth(h,.42,1)
      let x=baseX*(1+widen*.43)+h*randDir*.14+(wave*sin(phi+h*9)+.009*cos(19*h))*widen
      let z=baseZ*(1+widen*.56)+wave*widen*sin(8*h+phi)+fly*.14*front
      if(lake) {x+=fly*side*.40; z-=h*h*.36}
      if(miko) x*=1-.33*widen*smooth(front,.02,-.6)
      if(veil&&front>=.0)z=max(z,.155*widen+.13*fly)
      series.push([x,1.505-h+(lake?.62*h*h:0),z])
    }
    let path=new T.CatmullRomCurve3(series.map(p=>V(...p)))
    let p
    grid(3,inn?12:23,HAIR,scalp,(u,v,i)=>{
      if(!i) p=path.getPoint(v)
      let angle=mix(a,bend,smooth(v,.06,.46))
      let width=w*(.26+.85*smooth(v,0,.18))*(1-pow(v,3.6))
      let offset=width*(2*u-1),bump=.004*sin(u*PI)
      return [p.x+cos(angle)*offset+sin(angle)*bump,p.y,p.z+cos(angle)*bump-sin(angle)*offset,c,
        -pow(smooth(v,.18,1),1.5),0,u*.38,v*1.2]
    })
  }
  // Fine irregular strands across the hairline and temple.
  for(let s of [-1,1])for(let k=0;k<(inn?7:13);k++){
    let r=rng(),w=.00028+.00044*rng(),y=1.618+.038*r
    let x=s*(.040+.038*r)
    let end=inn?1.446:1.212-.157*r
    let p=[[s*.011,1.72,.045],[s*(.012+r*.028),1.685+.018*r,.085],[x,y-.015,.108-.022*r],
      [s*(.069+.015*r),1.565,.083-.024*r],[s*(.076+.042*r),1.44,.093-.051*r],
      [s*(.078+.051*r),end,.143-.027*r]]
    tube(scalp,HAIR,hair,p,[w,w,w*.84,w*.73,w*.61,.00003],4,21,-1)
  }
  if(inn||deity||miko){
    let y=inn?1.685:miko?1.62:1.742
    oval(scalp,HAIR,hair,0,y,-.098,.081,.067,.079,20,14)
    for(let j=0;j<4;j++) tube(scalp,HAIR,shade(hair,1.4),Array.from({length:9},(_,i)=>{
      let a=TAU*i/8
      return [.079*sin(a),y+.016*j-.025,-.098+.072*cos(a)]
    }),[.008,.01,.006],6)
    tube(scalp,GOLD,metal,[[-.137,y+.029,-.083],[0,y,-.10],[.125,y-.012,-.089]],[.005,.0035,.0016])
    oval(scalp,GOLD,red,-.136,y+.029,-.083,.012,.012,.012)
  }
  // Sway of the hem is encoded per vertex; a separate threshold eats into the cloth.
  let hem=deity?.014:.09
  ring([0,0,0],SILK,skirt,[[hem,.37,.32,-.11],[.31,.28,.229,-.047],[.63,.208,.159,-.022],
    [.83,.184,.141,-.018],[1.0,.168,.129,-.016],[1.106,.133,.101,-.01]],96,28,(x,y,z,a,u,v)=>{
    let width=(soot?.76:deity?1.25:1)
    let d=1-v,p=.044*sin(15*a+2*d)+.036*cos(19*a-2.2*d)+.012*sin(31*a)
    let tear=d**8*(.069+.037*sin(7*a)+.05*cos(13*a)+.037*sin(33*a))
    let r=width*(1+p*(.46+d*1.1))
    let c=shade(skirt,(.84+p*4)*(.44+.52*v))
    if(v<.07&&deity)c=metal
    return [x*r,y+tear,z*r,c,d*d,d**6*.9,u*7,v*5]
  })
  ring(torso,SILK,robe,[[.984,.154,.119,-.009],[1.02,.151,.112,-.012],
    [1.118,.136,.10,-.006],[1.195,.145,.108,-.002],[1.221,.157,.121,.008],
    [1.276,.169,.127,.01],[1.31,.185,.114,.012],[1.355,.203,.099,.002],
    [1.378,.17,.091,-.002],[1.393,.103,.077,-.002],[1.40,.048,.055,-.005]],56,32,(x,y,z,a,u,v)=>{
    let p=.024*sin(19*a+10*v)+.014*sin(11*a-28*v)
    return [x*(1+p),y,z*(1+p),shade(robe,.84+4*p),0,0,4*u,3*v]
  })
  // Crossed silk lapels, tucked obi and knotted cords.
  for(let s of [-1,1]){
    let path=new T.CatmullRomCurve3([[s*.123,1.108,.072],[s*.079,1.18,.103],[s*.019,1.256,.146],
      [-s*.037,1.33,.134],[-s*.075,1.393,.086],[-s*.064,1.422,-.026],[-s*.002,1.42,-.07]].map(p=>V(...p)))
    grid(10,32,SILK,torso,(u,v)=>{
      let p=path.getPoint(v),q=(u-.5)
      let dx=q*.053*(1-smooth(v,.56,.95))
      let c=u<.1||u>.94?trim:u<.24?shade(paper,.79):blend(robe,paper,.37)
      return [p.x+dx,p.y+q*.034*s,p.z+sin(u*PI)*.008+s*.004-abs(p.x+dx)*.06+q*smooth(v,.48,.64)*.014,c,0,0,u*.32,v*3]
    })
  }
  ring(torso,SILK,sash,[[.97,.167,.136,-.012],[.98,.17,.14,-.01],[1.016,.162,.125,-.005],
    [1.086,.155,.117,-.006],[1.126,.152,.12,-.002],[1.132,.149,.114,-.003]],40,12,
    (x,y,z,a,u,v)=>[x,y+.008*sin(a*3),z,v<.1||v>.9?trim:sash,0,0,u*5,v])
  for(let j=0;j<3;j++){
    tube(torso,j?CLOTH:GOLD,j?trim:metal,Array.from({length:17},(_,i)=>{
      let a=TAU*i/16
      return [.165*sin(a),1.047+(j-1)*.009+.004*sin(a*4+j),.133*cos(a)]
    }),[.005,.004,.005],6)
  }
  oval(torso,GOLD,metal,.005,1.052,.132,.024,.021,.012)
  for(let s of [-1,1]){
    tube(torso,CLOTH,trim,[[0,1.06,.14],[.052*s,1.071,.136],[.045*s,1.041,.14],[0,1.048,.147],
      [.029*s,.98,.152],[.02*s,.897,.164],[.039*s,.795,.173]],[.004,.005,.006,.005,.004,.003,.002],6,16,.14)
    tube([0,0,0],CLOTH,trim,[[.039*s,.795,.173],[.04*s,.774,.175],[.039*s,.713,.18]],[.005,.012,.015],10,5,.14)
  }

  for(let j=0;j<handCount;j++){
    const s=j%2?1:-1, pair=Math.floor(j/2)
    let b=3+j*3, px=.183*s, y=1.349-pair*.049, z=-.075*pair
    let elbow=y-(soot?.395:.278), wrist=elbow-(soot?.371:.249)
    pivots.push([px,y,z],[px,elbow,z],[px,wrist,z])
    const shoulder=h=>[b,1,smooth(h,y-.04,y+.05)*.62]
    const arm=h=>h>elbow+.07?shoulder(h):h>wrist+.06?[b+1,b,smooth(h,elbow-.047,elbow+.057)]:[b+2,b+1,smooth(h,wrist-.031,wrist+.038)]
    function limb(mat,c,profile,n,seg,fn){
      ring(arm,mat,c,profile.map(([h,rx,rz])=>[h,rx,rz,z,px]),n,seg,fn)
    }
    limb(SKIN,skin,[[wrist-.035,.026,.022],[wrist,.023,.019],[wrist+.043,.027,.022],[elbow-.093,.039,.036],
      [elbow-.058,.041,.037],[elbow,.034,.032],[elbow+.042,.04,.038],[y-.061,.044,.047],[y,.046,.048],[y+.02,.017,.024]],20,18)
    // Kosode sleeves broaden and fray towards the cuff.
    let end=pair>0?elbow+.105:inn?wrist+.038:soot?elbow-.041:wrist+.086
    let volume=deity&&pair?.63:soot?.68:1
    limb(SILK,robe,[[end,.105,.15],[mix(end,y,.24),.105,.137],[mix(end,y,.56),.09,.114],
      [y-.059,.082,.094],[y-.01,.071,.073],[y+.033,.045,.053],[y+.045,.012,.016]],32,16,(x,h,w,a,u,v)=>{
      let d=1-v,p=.052*sin(7*a+2*v)+.022*cos(13*a-4*v)
      let tail=(.5-.5*cos(a))**2*d*d
      let c=v<.09?trim:v<.16&&deity?metal:shade(robe,.83+2.8*p)
      return [px+(x-px)*volume*(1+p),h-.117*tail+.018*sin(11*a)*d**8,z+(w-z)*volume*(1+p)-tail*.24*volume,c,
        .33*tail,d**10*.65,u*3,v*2]
    })
    // Wrist, knuckle ridge, individual phalanges, dark rigid fingernails.
    limb(SKIN,skin,[[wrist-.092,.027,.011],[wrist-.077,.036,.016],[wrist-.047,.034,.017],[wrist-.013,.025,.021],[wrist+.011,.022,.019]],14,10)
    for(let k=0;k<5;k++){
      let finger=px+s*(k-1.5)*.018, spread=s*(k-1.5)*.011
      let length=[.083,.094,.089,.066,.069][k]*(soot?1.56:1)
      let start=wrist-(k===4?.026:.078)
      let offset=.014*(k-2), knuckle=start-length*.47
      let points=k===4?[[px-.018*s,start,z],[px-.044*s,start-.025,z+.01],[px-.059*s,start-.059,z+.02],[px-.051*s,start-.08,z+.037]]:
        [[finger,start+.013,z],[finger+spread*.42,knuckle,z+.004+offset*.27],
          [finger+spread*.86,start-.83*length,z+.019+offset],[finger+spread,start-length,z+.037+offset*1.4]]
      let tip=points.at(-1), joint=points.at(-2)
      tube([b+2,b+2,0],SKIN,(u,v)=>blend(skin,ink,.62*v*v),points,k===4?[.016,.013,.011,.007]:[.010,.009,.007,.005],7,8)
      tube([b+2,b+2,0],VOID,ink,[joint,tip,[tip[0]+spread*.25,tip[1]-.009,tip[2]+(soot?.039:.016)]],[.002,.0045,.0004],5,4,0,.39)
    }
    if(inn&&s===-1){
      // The innkeeper carries a collapsed paper chōchin.
      let hand=[b+2,b+2,0], h=wrist-.31
      tube(hand,GOLD,ink,[[px-.075,h+.12,.027],[px-.042,h+.198,.027],[px,h+.214,.027],[px+.069,h+.139,.027]],[.004,.004,.003],6)
      ring(hand,FIRE,col(0xe89a55),[[h-.131,.052,.052,.027,px],[h-.102,.084,.084,.027,px],[h,.097,.097,.027,px],
        [h+.103,.084,.084,.027,px],[h+.129,.053,.053,.027,px]],24,22,(x,a,w,r,u,v)=>{
        let line=abs(sin(PI*v*11))<.28
        return [x,a,w,line?col(0x381910):shade(col(0xeb6827),sin(PI*v))]
      })
      for(let d of [-1,1])oval(hand,GOLD,ink,px,h+d*.132,.027,.069,.017,.069)
      // Brush strokes of 泉, the old inn's bath-house mark.
      let mark=[
        [[-.006,.073],[-.012,.056]],[[-.026,.057],[-.026,.006]],
        [[-.026,.052],[.025,.052],[.025,.003]],[[-.024,.032],[.025,.032]],
        [[-.026,.009],[.024,.009]],[[0,.003],[0,-.061],[-.009,-.059]],
        [[-.036,-.012],[-.014,-.012],[-.025,-.035],[-.041,-.042]],
        [[.031,-.006],[.012,-.025]],[[.005,-.01],[.016,-.031],[.041,-.05]]
      ]
      for(let stroke of mark){
        tube(hand,VOID,ink,stroke.map(([x,y])=>[px+x,h+y,.131-.16*abs(y)-3*x*x]),[.003,.004,.001],6,6)
      }
      tube(hand,CLOTH,red,[[px,h-.13,.027],[px,h-.17,.03],[px,h-.211,.026]],[.004,.01,.018],12,6)
      for(let k=0;k<10;k++){
        let f=(k-5)*.004
        tube(hand,CLOTH,red,[[px,h-.15,.027],[px+f,h-.206,.027],[px+f*1.1,h-.233-(k%2)*.013,.036]],[.003,.003,.0003],4,4,.08)
      }
    }
  }
  // Sacred branch headdress and garlands. Repeated details are baked into the same mesh.
  if(miko||deity){
    for(let s of [-1,1]){
      for(let j=0;j<3;j++){
        let x=s*(.09+j*.017)
        let y=1.643-.012*j
        tube(scalp,GOLD,metal,[[.075*s,1.632,-.033],[x,y+.037,-.021],[s*(.14+.021*j),y+.066,.017]],[.007,.004,.002])
        for(let k=0;k<6;k++){
          let a=TAU*k/6
          oval(scalp,CLOTH,j===1?paper:red,s*(.14+.021*j)+.011*cos(a),y+.066+.013*sin(a),.02,.009,.008,.007,7,4)
        }
        tube(scalp,GOLD,metal,[[x,y,.04],[s*(.14+j*.012),y-.085,.073],[s*(.13+j*.018),y-.18-.022*j,.074]],[.002,.001,.001],5,7,.06)
        for(let k=0;k<5;k++){
          let p=k/4
          oval(scalp,GOLD,k===4?red:metal,mix(x,s*(.13+j*.018),sqrt(p)),y-(.18+.022*j)*p,.074,.004,.007,.004,6,4)
        }
      }
      grid(6,22,CLOTH,scalp,(u,v)=>{
        let x=s*(.12+.061*v+.041*sin(v*8)),y=1.64-.74*v,z=-.045-.217*v
        return [x+.054*(u-.5),y,z+.015*sin(PI*u+7*v),u<.14||u>.85?metal:red,-v*v,0,u,v*6]
      })
    }
  }
  if(deity){
    for(let j=0;j<3;j++){
      let r=.29+.034*j
      tube([1,1,0],GOLD,metal,Array.from({length:33},(_,i)=>{
        let a=TAU*i/32
        return [r*sin(a),1.567+r*cos(a),-.263]
      }),[j===1?.015:.005,j===1?.015:.005],7,54)
    }
    for(let i=-10;i<=10;i++){
      let a=i*.198, d=i%2===0?.136:.067
      tube([1,1,0],GOLD,metal,[.266,.317,.347,.353+d].map(r=>[r*sin(a),1.567+r*cos(a),-.262]),[0,.018,.012,.001],7,8,0,.43)
      oval([1,1,0],FIRE,col(0xe58c49),.32*sin(a),1.567+.32*cos(a),-.245,.008,.008,.008)
      if(abs(i)>6){
        let x=.41*sin(a),y=1.567+.41*cos(a)
        grid(4,14,CLOTH,[1,1,0],(u,v)=>[x+.042*(u-.5)+.06*v,y-.35*v,-.255+.05*sin(v*5),u===.5&&sin(v*22)>.1?red:paper,v*v*.4,0,u,v])
      }
    }
    ring(scalp,GOLD,metal,[[1.634,.098,.114,0],[1.659,.099,.114,0],[1.689,.11,.103,0]],42,6,(x,y,z,a,u,v)=>[x,y+.038*cos(9*a)*v*v,z,metal])
  }
  let geo=new T.BufferGeometry()
  const attr=(name,data,n)=>geo.setAttribute(name,new T.Float32BufferAttribute(data,n))
  attr('position',pos,3);attr('pigment',rgb,3);attr('uv',uv,2)
  attr('finish',attrib,3);attr('joint',weights,3)
  geo.setIndex(idx);geo.computeVertexNormals();geo.computeBoundingSphere()
  geo.boundingSphere.radius+=.72
  const subset=indices=>{
    let level=new T.BufferGeometry()
    for(let name in geo.attributes)level.setAttribute(name,geo.attributes[name])
    level.setIndex(indices)
    level.boundingSphere=geo.boundingSphere
    return level
  }
  let model={geo,pivots,medium:subset(middle),low:subset(far)}
  restCache.set(type,model)
  return model
}

const vertex=`
  uniform mat4 palette[21];
  uniform float clock, force, strike, scatter, wake;
  uniform vec3 motion;
  attribute vec3 pigment, finish, joint;
  varying vec2 tc;
  varying vec3 mask, paint, nrm, localPt, sight;
  void main(){
    mat4 rig=palette[int(joint.x)]*(1.-joint.z)+palette[int(joint.y)]*joint.z;
    vec3 rest=position;
    if(joint.x==2. && finish.x!=2. && rest.z>.042 && rest.y<1.626){
      // A violent inhalation prises the lower jaw open just before the strike.
      float jaw=(1.-smoothstep(1.497,1.521,rest.y))*(1.-smoothstep(.044,.084,abs(rest.x)));
      rest.y-=.024*jaw*(force+strike+.76*scatter);
      float eyes=exp(-abs(rest.y-1.586)*63.)*(1.-smoothstep(.013,.026,abs(abs(rest.x)-.034)));
      rest.y+=eyes*(rest.y-1.586)*(.84*force+.36*strike);
    }
    vec3 p=(rig*vec4(rest,1.)).xyz;
    float drag=abs(finish.y);
    float pulse=sin(clock*1.92+position.y*3.+position.x*2.);
    if(finish.y<0.){
      // Long hair does not rotate rigidly with the head.
      vec3 drop=(palette[2]*vec4(0.,1.60,0.,1.)).xyz+position-vec3(0.,1.60,0.);
      p=mix(p,drop,smoothstep(0.,.53,1.45-position.y)*.92);
    }
    p.z+=drag*(.042*cos(clock*2.1+position.x*6.)-.107*strike-.097*force);
    p.x+=drag*(.045*pulse+.023*sin(clock*3.+position.y*5.-position.z*4.));
    float flutter=sin(clock*5.3+p.y*24.)*sin(clock*1.3-p.y*3.+p.z*7.);
    p.x+=.004*flutter+.012*force*flutter;
    float shatter=pow(scatter,1.75);
    p.xz+=shatter*vec2(sin(p.y*6.+p.z*5.+clock*1.4),cos(p.x*6.-p.y*3.+clock*3.))*.4;
    p.y+=shatter*(1.+.3*flutter);
    p+=wake*(motion+vec3(.047*pulse,.028*flutter,-.084));
    vec4 view=modelViewMatrix*vec4(p,1.);
    sight=-view.xyz;
    tc=uv; mask=finish; paint=pigment; localPt=position;
    nrm=normalMatrix*mat3(rig)*normal;
    gl_Position=projectionMatrix*view;
  }
`

const fragment=`
  uniform float clock, opacity, force, strike, scatter, wake, flash, shadowForm;
  uniform vec3 tint;
  uniform sampler2D fibre;
  varying vec2 tc;
  varying vec3 mask, paint, nrm, localPt, sight;
  void main(){
    vec2 flowed=localPt.xy+localPt.z*vec2(.62,-.27);
    vec4 smoke=texture2D(fibre,flowed*1.57-vec2(0.,clock*.064));
    vec4 cloth=texture2D(fibre,tc);
    float kind=mask.x;
    bool hair=abs(kind-2.)<.4;
    float tear=texture2D(fibre,flowed*4.2).r;
    float shred=mask.z-.37*tear-.51*smoke.r;
    float dissolve=scatter*1.5-.88*smoke.r-.42*tear-.2;
    if(shred>.15||dissolve>0.) discard;
    if(hair&&abs(mask.y)>.018&&cloth.b<.23+abs(mask.y)*.19)discard;
    #ifdef Z_ONLY
      gl_FragColor=vec4(0.);
    #else
      vec3 n=normalize(nrm);
      vec3 v=normalize(sight);
      if(dot(v,n)<0.) n=-n;
      vec3 light=normalize(vec3(-.4,.87,.41));
      float lambert=max(0.,.18+.82*dot(n,light));
      float spec=pow(max(0.,dot(n,normalize(light+v))),14.);
      float rim=pow(1.-clamp(dot(n,v),0.,1.),2.5);
      float dust=texture2D(fibre,flowed*19.).a;
      vec3 color=paint;
      float energy=.021;
      if(kind<.5) {
        float bony=.75+.20*tear+.13*dust;
        float recess=smoothstep(.081,.105,localPt.z);
        float shadow=.27*exp(-abs(localPt.y-1.46)*26.);
        color*=bony*(.82+.18*recess-shadow);
        color+=vec3(.024,.017,.018)*spec;
        color*=mix(vec3(.60,.77,.83),vec3(1.),smoothstep(.08,.64,lambert));
        energy=.023;
      }else if(hair){
        float streak=cloth.b*.56+texture2D(fibre,tc*vec2(2.,.6)).b*.44;
        float band=pow(max(.0,1.-abs(n.y-.33+sin(localPt.y*13.)*.22)),7.);
        color*=.63+1.15*streak;
        color+=tint*(.168*band+.104*spec)*streak*streak;
        energy=.017;
      }else if(abs(kind-3.)<.4){
        color*=.84+.22*tear;
        color+=vec3(.64,.54,.37)*(spec+rim*.38);
        energy=.05;
      }else if(kind>6.5||abs(kind-4.)<.4){
        vec3 flame=vec3(1.,.089,.018);
        color=mix(color,flame,force*.8);
        color*=kind>6.5?2.84:1.7;
        lambert=1.;
      }else if(kind>5.5){
        energy=.0;
      }else {
        if(kind>4.5) {
          float brocade=texture2D(fibre,tc*.5).g;
          color*=1.-brocade*.42;
          color+=vec3(.121,.098,.065)*brocade;
          color+=vec3(.062)*spec*cloth.r;
        }
        float stain=texture2D(fibre,flowed*vec2(2.9,1.3)).r;
        color*=.62+cloth.r*.34+tear*.20;
        color*=mix(vec3(.35,.215,.22),vec3(1.),smoothstep(.08,.52,stain));
        color*=.64+.36*smoothstep(.32,.82,localPt.y);
      }
      color *= vec3(.76,.86,.92)*(.265+.948*lambert);
      color += tint*(.007+energy*(.32+.68*smoke.r));
      float blueFlame=.084+.136*smoke.r+shadowForm*.34;
      color += tint*rim*blueFlame;
      color += tint*(.058*pow(smoke.r,4.)+.099*(1.-smoothstep(.27,.87,localPt.y)));
      color += vec3(1.,.128,.073)*(.21*force*force+.20*strike)*(.16+rim+.57*smoke.r);
      color += (.47+smoke.r)*tint*flash;
      color += (1.-smoothstep(.0,.13,-dissolve))*tint*1.6;
      float phase=opacity*(.938+.06*smoke.r+.018*sin(clock*5.));
      phase*=smoothstep(.061,.52,localPt.y+.15*smoke.r);
      if(wake>.5){
        color = mix(color,tint,.39);
        phase*=.16+.12*force+.18*strike;
      }
      gl_FragColor=vec4(color,phase);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    #endif
  }
`

const shroudVertex=`
  uniform float clock, scatter, force, size;
  attribute float seed;
  varying float heat;
  void main(){
    float life=fract(seed+clock*(.18+.14*seed));
    vec3 p=position;
    p.x+=sin(clock*.86+seed*6.)*(.12+.12*force);
    p.z+=.07*cos(clock*.9+seed*8.);
    p.y+=life*.64;
    p.xz*=(1.+scatter*2.);
    p.y+=scatter*.58;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    heat=sin(life*3.1415926);
    gl_PointSize=clamp((2.4+seed*seed*14.)*(.5+heat)*size/max(.5,gl_Position.w),1.2,23.);
  }
`
const shroudFrag=`
  uniform vec3 tint;
  uniform float opacity,force,scatter;
  varying float heat;
  void main(){
    vec2 p=gl_PointCoord-.5;
    float a=exp(-38.*dot(p,p))+.16*exp(-8.*dot(p,p));
    gl_FragColor=vec4(mix(tint,vec3(1.,.12,.07),force),heat*a*opacity*(.58+.42*scatter));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`
let dustGeo,haloMap
function mistGeometry(){
  if(dustGeo) return dustGeo
  const rng=random(189), pos=[],s=[]
  for(let i=0;i<104;i++){
    let a=rng()*TAU,r=.13+rng()*.41
    pos.push(sin(a)*r,rng()*1.69-.24,r*cos(a))
    s.push(rng())
  }
  dustGeo=new T.BufferGeometry()
  dustGeo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  dustGeo.setAttribute('seed',new T.Float32BufferAttribute(s,1))
  return dustGeo
}
function spiritLight(){
  if(haloMap) return haloMap
  let w=64,d=new Uint8Array(w*w*4)
  for(let i=0;i<w*w;i++){
    let x=(i%w)/w-.5,y=Math.floor(i/w)/w-.5,r=x*x+y*y
    d.set([255,255,255,255*exp(-16*r)*(1-smooth(r,.15,.25))],4*i)
  }
  haloMap=new T.DataTexture(d,w,w)
  haloMap.magFilter=haloMap.minFilter=T.LinearFilter
  haloMap.needsUpdate=true
  return haloMap
}

export async function preloadGhosts(){
  fibreMap(); mistGeometry(); spiritLight()
}

export function makeGhost(type=0){
  const {geo,pivots,medium,low}=sculpt(type)
  const root=new T.Group()
  root.userData.spirit=type
  root.name=['雨守','溺者','宿守','垂髪','折身','六臂御前'][type]
  const deity=type===5, soot=type===4
  let palette=Array.from({length:21},()=>new T.Matrix4())
  let tint=new T.Color([0x95dbe8,0x5edee7,0xb2c5de,0xb9cbe1,0x8db5e1,0xe8c8ad][type])
  let uniforms={
    clock:{value:0},force:{value:0},strike:{value:0},scatter:{value:0},opacity:{value:0},
    wake:{value:0},flash:{value:0},motion:{value:V(0,0,0)},size:{value:1},
    shadowForm:{value:soot?1:0},fibre:{value:fibreMap()},palette:{value:palette},tint:{value:tint}
  }
  let mats=[]
  function layer(order,other){
    let material=new T.ShaderMaterial({
      vertexShader:vertex,fragmentShader:fragment,uniforms,depthWrite:false,
      transparent:true,side:T.DoubleSide,forceSinglePass:true,...other
    })
    mats.push(material)
    let mesh=new T.Mesh(geo,material)
    mesh.renderOrder=order
    root.add(mesh)
    return mesh
  }
  // The selected ghost's own surface occludes hair and eyes even at low opacity.
  let depth=layer(21,{defines:{Z_ONLY:1},depthWrite:true,colorWrite:false})
  let surface=layer(22,{})
  let wake=layer(20,{uniforms:{...uniforms,wake:{value:1}},blending:T.AdditiveBlending})
  let particles=new T.Points(mistGeometry(),new T.ShaderMaterial({
    vertexShader:shroudVertex,fragmentShader:shroudFrag,uniforms,transparent:true,
    depthWrite:false,blending:T.AdditiveBlending
  }))
  particles.renderOrder=24
  mats.push(particles.material);root.add(particles)
  let aura=new T.Sprite(new T.SpriteMaterial({map:spiritLight(),color:tint,transparent:true,opacity:0,blending:T.AdditiveBlending,depthWrite:false}))
  aura.scale.set(deity?2.17:1.55,2.81,1)
  aura.renderOrder=19;root.add(aura);mats.push(aura.material)
  let last=V(0,0,0), delta=V(0,0,0), q=new T.Quaternion()
  let fromPivot=pivots.map(([x,y,z])=>new T.Matrix4().makeTranslation(-x,-y,-z))
  let rot=new T.Euler()
  function joint(i,parent,rx,ry,rz,x=0,y=0,z=0){
    let [a,b,c]=pivots[i]
    let M=palette[i]
    M.makeRotationFromEuler(rot.set(rx,ry,rz,'YXZ'))
    M.setPosition(a+x,b+y,c+z).multiply(fromPivot[i])
    if(parent>=0)M.premultiply(palette[parent])
  }
  const tints=new T.Color(0xfd3f20)
  let lastTime=0, backlash=0
  function update(dt,state={}){
    let {time=lastTime+dt,visibility=1,windup=0,attack=0,hit=0,dead=0,aim=0,distance=4}=state
    lastTime=time
    let t=time+type*1.417
    let u=uniforms
    u.clock.value=t; u.force.value=windup;u.strike.value=attack
    u.scatter.value=dead;u.flash.value=hit*hit*.76
    u.opacity.value=sat(visibility)*(1-smooth(dead,.56,1))*(1-smooth(distance,18,36))
    let visible=u.opacity.value>.003
    depth.visible=surface.visible=particles.visible=aura.visible=visible
    if(!visible){ wake.visible=false;last.copy(root.position);return }
    delta.copy(last).sub(root.position)
    last.copy(root.position)
    const lod=distance>(aim?10.5:8)?low:distance>(aim?4.4:3.5)?medium:geo
    surface.geometry=depth.geometry=lod
    wake.geometry=distance>4?low:medium
    let moved=delta.length()
    delta.applyQuaternion(q.copy(root.quaternion).invert())
    if(moved>.77||dt<=.001)delta.set(0,0,0)
    else delta.multiplyScalar(.106/dt).clampLength(.0,.26)
    u.motion.value.lerp(delta,1-exp(-dt*8))
    wake.visible=distance<11&&(attack+windup+hit+dead>.11||u.motion.value.length()>.115)
    let movement=sin(1.41*t),breath=sin(2.13*t+.3*cos(1.6*t)),wave=sin(.81*t)
    let tic=pow(max(0,sin(t*3.3+sin(4*t))),14)*sin(39*t)
    let stagger=sin(27*t)*hit,blink=soot?Math.round(sin(5*t)*2)*.11:tic*.03
    let h=deity?.099:type===3?-.084:soot?.019:.02
    let rise=h+.035*movement+.015*breath+dead*.27-.06*attack+.051*windup
    let lean=[.052,-.134,.236,.28,.10,.012][type]
    let tilt=[-.058,.255,.016,-.167,.55,0][type]
    backlash=mix(backlash,windup,min(1,dt*9))
    let lunge=max(attack,backlash*.56)
    joint(0,-1,.015*breath+.064*attack,.09*wave,.043*wave,.026*wave,rise,.015*movement+.127*attack-.132*hit)
    joint(1,0,lean+.042*breath-.27*windup+.31*attack-.32*hit-.23*dead,
      .136*movement+.20*stagger+.14*windup,tilt+.055*wave+.23*blink+.176*hit)
    joint(2,1,[.032,-.21,.022,.062,.39,.061][type]-.147*attack-.31*dead+.185*windup-.054*wave+.15*stagger,
      -.084*movement+.116*wave+.29*tic+.22*hit,
      -tilt*.3+[.08,.18,-.075,.29,.72,-.052][type]+.068*breath+blink+.071*tic+.30*stagger+.19*windup)
    for(let i=3;i<pivots.length;i+=3){
      let j=(i-3)/3,s=j%2?1:-1,pair=Math.floor(j/2)
      let sway=sin(t*2.15+j*1.77),a,b,c,d,e,f,g
      if(deity){
        a=[-.44,-.26,-.03][pair]
        b=[.14,.24,.08][pair]
        c=[1.91,1.17,.55][pair]
        d=[-.61,-.94,-.21][pair]
        e=[.19,-.33,.10][pair]
        f=[.26,-.48,-.16][pair]
        g=[.71,-.32,-.11][pair]
      }else{
        ;[a,b,c,d,e,f,g]=[
          s===1?[-.42,0,.21,-1.83,-.94,-.08,.23]:[-.16,.04,.29,-.16,.06,-.12,.24],
          s===1?[.21,.13,1.25,-.42,-.12,.27,.38]:[-.18,.21,.71,-.87,-.03,-.11,.49],
          s===1?[-.48,.12,.28,-1.19,-.24,-.29,.16]:[-.56,0,.29,-.36,.14,-.15,.43],
          s===1?[-1.13,.20,.42,-.69,-.49,.01,.58]:[-.37,.04,.17,-.32,-.15,-.14,.21],
          s===1?[.46,.11,2.48,-1.30,-.20,.45,.68]:[-1.24,.23,.69,-.25,-.13,-.69,-.21]
        ][type]
      }
      let prepare=windup*(deity?.64:1), reach=attack*(pair?.57:1)
      a=mix(mix(a,-1.62,prepare),-1.77,reach)+.112*sway+.22*hit+.18*dead
      c=mix(mix(c,1.16+.31*s,prepare),.105,reach)+.08*breath+.39*hit+.34*dead
      d=mix(mix(d,-.95,prepare),-.18,reach)+.14*sway
      joint(i,1,a,s*(b*(1-lunge)+.069*wave),s*c)
      joint(i+1,i,d,s*e*(1-lunge),s*(f+.071*breath)*(1-lunge))
      joint(i+2,i+1,g+.13*movement+.23*prepare-.28*attack,s*(.27+.2*sway),s*(.13*wave+.27*stagger))
    }
    aura.position.set(.026*wave,1.05+rise,-.11)
    aura.material.opacity=u.opacity.value*(.154+.023*movement+.22*windup+.12*hit)
    aura.material.color.copy(tint).lerp(tints,windup*.95)
    particles.position.y=rise;u.size.value=1+.35*Number(aim)
  }
  update(0,{time:0})
  return {root,update,dispose(){for(let m of mats) m.dispose();root.removeFromParent()}}
}
