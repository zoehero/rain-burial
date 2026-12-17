import {asset} from './assets.js'
// Hand-built parametric figure. All coordinates below are in metres, in bind space.
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const {sin,cos,pow,abs,exp,sqrt,max,min,atan2,acos,PI}=Math, tau=2*PI
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
const sat=x=>max(0,min(x,1)), lerp=(a,b,t)=>a+(b-a)*t
const ease=(a,b,x)=>{let t=sat((x-a)/(b-a));return t*t*(3-2*t)}
const bell=(x,c,s)=>exp(-((x-c)**2)/(s*s))
const rot=(x,y,z)=>new T.Quaternion().setFromEuler(new T.Euler(x,y,z,'YXZ'))
const vertical=V(0,-1,0)
function profile(rows,y){
  let i=1
  while(i<rows.length-1&&y>rows[i][0])i++
  let a=rows[max(0,i-2)],b=rows[i-1],c=rows[i],d=rows[min(i+1,rows.length-1)]
  let h=c[0]-b[0],t=sat((y-b[0])/h),s=1-t
  return [0,1,2,3,4].map(k=>lerp(b[k]||0,c[k]||0,t*t*(3-2*t))+t*s*h*(s*((c[k]||0)-(a[k]||0))/(c[0]-a[0])-t*((d[k]||0)-(b[k]||0))/(d[0]-b[0])))
}
function painted(w,h,fn){
  let el=document.createElement('canvas');el.width=w;el.height=h
  let c=el.getContext('2d',{willReadFrequently:true});fn(c,w,h)
  let tex=new T.CanvasTexture(el)
  tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4
  return tex
}
function textile(rnd,type) {
  let dark=type==='skirt',belt=type==='belt',ribbon=type==='lace'
  return painted(1024,512,(c,w,h)=>{
    c.fillStyle=dark?'#363643':belt?'#221c24':ribbon?'#e3d6bd':'#e5dfd2';c.fillRect(0,0,w,h)
    c.strokeStyle=dark?'#a5a2b12d':belt?'#d5aa736b':'#a59b8352'
    c.lineWidth=1
    for(let j=0;j<20;j++)for(let i=0;i<=16;i++){
      let x=i*64+(j%2)*32,y=512-j*25
      c.beginPath()
      for(let k=0;k<5;k++) { c.moveTo(x+32-6*k,y);c.arc(x,y,32-6*k,PI,2*PI) }
      if(belt||y<57||y>420)c.stroke()
    }
    if(!dark){
      for(let n=0;n<(belt?32:90);n++){
        let x=rnd()*w,y=belt?256+130*sin(tau*x/512):h*rnd(),r=6+rnd()*(belt?38:24)
        c.save();c.translate(x,y);c.rotate(rnd()*PI)
        c.fillStyle=belt?'#92684a60':'#fffdf3bf'
        c.strokeStyle=belt?'#d7ae74ad':'#b0a07c44'
        for(let k=0;k<5;k++){
          c.rotate(tau/5);c.beginPath();c.moveTo(0,0)
          c.bezierCurveTo(-r*.61,-r*.49,-r*.32,-r*1.15,0,-r*.83)
          c.bezierCurveTo(r*.36,-r*1.15,r*.61,-r*.49,0,0)
          c.fill();c.stroke()
        }
        c.restore()
      }
    }
    for(let y of [5,9,14,19,23,65,72,74,82,431,440,482,489,499,501,507]){
      c.fillStyle=belt?'#917158ad':dark?'#a6978095':'#b198797c'
      c.fillRect(0,y,w,y%3?1:3)
    }
    if(ribbon){
      c.strokeStyle='#fffbef';c.lineWidth=3
      for(let i=0;i<32;i++){
        let x=i*w/32
        c.beginPath();c.ellipse(x,398,22,66,0,0,tau);c.stroke()
        for(let k=0;k<8;k++){
          c.beginPath();c.ellipse(x+9*cos(tau*k/8),398+26*sin(tau*k/8),5,18,0,0,tau);c.stroke()
        }
      }
      c.fillStyle='#fff6dd'
      c.globalCompositeOperation='destination-out'
      for(let i=0;i<48;i++)for(let j=0;j<9;j++){
        c.beginPath();c.ellipse((i+.5*(j%2))*w/48,j*55+35,6,17,0,0,tau);c.fill()
      }
      c.globalCompositeOperation='source-over'
    }
    let img=c.getImageData(0,0,w,h),pixels=img.data
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      let p=4*(i+j*w),m=(rnd()-.5)*23+((i%3===0||j%3===0)?-7:2)
      for(let k=p;k<p+3;k++)pixels[k]+=m
    }
    c.putImageData(img,0,0)
  })
}

export async function makeHero({low=false}={}){
  let seed=31611
  const rnd=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296)
  const model=new GLTFLoader().loadAsync(asset('heroCamera.glb'))
  const root=new T.Group()
  root.name='Mashiro / Playable character'
  const bones=[],batches=new Map()
  function joint(parent,name,x,y,z){
    const b=new T.Bone();b.name=name;b.rest=V(x,y,z);b.index=bones.length;bones.push(b)
    b.position.copy(b.rest)
    if(parent)b.position.sub(parent.rest)
    ;(parent||root).add(b);return b
  }
  const mat=(color,roughness=.6,metalness=0,map=null,opt={})=>new T.MeshStandardMaterial({color,roughness,metalness,map,...opt})
  const colors={
    skin:mat(0xf3c5ac,.54), lip:mat(0xc37972,.45),line:mat(0x3a2325,.64),lash:mat(0x1a1518),
    sclera:mat(0xeadad3,.25),iris:mat(0x402720,.22),pupil:mat(0x130f13,.17),shine:mat(0xffffff,.08,0,null,{emissive:0xb1daec}),
    cloth:mat(0xffffff,.72,0,textile(rnd,'silk')),lace:mat(0xfff8e8,.56,0,textile(rnd,'lace'),{alphaTest:.45,side:T.DoubleSide}),
    skirt:mat(0xffffff,.81,0,textile(rnd,'skirt'),{side:T.DoubleSide}),belt:mat(0xffffff,.52,0,textile(rnd,'belt')),
    cord:mat(0xc3222d,.44,0,null,{emissive:0x310906,emissiveIntensity:.69}),black:mat(0x1d161a,.42),gold:mat(0xeeb274,.32,.57,null,{emissive:0x261509,emissiveIntensity:.62}),seam:mat(0xc9b899,.58),
    shoe:mat(0x2b2224,.36),sole:mat(0x100f13,.57),pearl:mat(0xffe0c0,.23,.16)
  }
  const {skin,lip,line,lash,sclera,iris,pupil,shine,cloth,lace,skirt,belt,cord,black,gold,seam,shoe,sole,pearl}=colors
  const strands=painted(512,256,(c,w,h)=>{
    c.fillStyle='#1b1618';c.fillRect(0,0,w,h)
    for(let i=0;i<w;i++){
      let v=13+rnd()*25+sin(i*.27)*6
      c.strokeStyle='rgb('+v+','+(v*.89)+','+(v*.98)+')'
      c.beginPath();c.moveTo(i,.1);c.bezierCurveTo(i+4,80,i-5,180,i,256);c.stroke()
    }
  })
  const hair=mat(0xffffff,.47,.03,strands,{side:T.DoubleSide})
  const lock=mat(0x231c20,.34,.07)
  // The tangent runs along each tress. Broaden the hair glint into a lobe across its fibres.
  hair.onBeforeCompile=s=>{
    s.vertexShader='attribute vec3 along; varying vec3 vStrand;\n'+s.vertexShader.replace('#include <skinnormal_vertex>', `#include <skinnormal_vertex>
      vStrand = normalize(normalMatrix * mat3(skinMatrix) * along);`)
    s.fragmentShader='varying vec3 vStrand;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
    vec3 strandT = normalize( vStrand );
    vec3 vdir = normalize(vViewPosition);
    vec3 hvec = normalize(vdir + vec3(-0.38,0.64,0.65));
    float strip=dot(hvec,strandT);
    float sheen=pow(max(0.,1.-strip*strip),26.)*max(0.,dot(normal,hvec));
    // Dampen razor-sharp highlights on wet fibres. A secondary cool lobe
    // picks out their contours even when a lock lies in the moon's shadow.
    float rim=pow(1.-clamp(dot(normal,vdir),0.,1.),3.);
    outgoingLight=outgoingLight/(1.+2.2*outgoingLight);
    outgoingLight += vec3(.062,.079,.108) * (sheen*(.39+8.*diffuseColor.r)+rim*.21);
    #include <opaque_fragment>`)
  }
  // Skin uses a broad red-channel diffuse lobe through the terminator. Droplets are
  // sampled in undeformed bind space so the highlights follow the moving fabric.
  const dampness={value:0}
  function beads(material){
    let original=material.onBeforeCompile
    material.customProgramCacheKey=()=>'damp:'+material.uuid
    material.onBeforeCompile=(shader,renderer)=>{
      original.call(material,shader,renderer)
      shader.uniforms.heroWet=dampness
      shader.vertexShader='varying vec3 vBind;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      vBind=position;`)
      shader.fragmentShader='uniform float heroWet; varying vec3 vBind;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 cell=vBind*122.;
        vec3 r=fract(floor(cell)*vec3(.1031,.1030,.0973));
        r+=dot(r,r.yxz+33.33);
        r=fract((r.xxy+r.yxx)*r.zyx);
        vec3 distCell=fract(cell)-.2-.6*r;
        float d=dot(distCell,distCell);
        float glint=(1.-smoothstep(.006,.024,d))*step(r.z,.37*heroWet);
        outgoingLight+=glint*heroWet*(.12*vec3(.56,.75,.91)+.75*outgoingLight);
        #include <opaque_fragment>`)
      if(material===skin){
        let chunk=T.ShaderChunk.lights_physical_pars_fragment.replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',`
          float ndl=dot(geometryNormal,directLight.direction);
          vec3 diffusion=vec3(.28,.14,.09);
          vec3 flux=clamp((ndl+diffusion)/(vec3(1.)+diffusion),0.,1.);
          reflectedLight.directDiffuse += flux*directLight.color*BRDF_Lambert(material.diffuseColor);`)
        shader.fragmentShader=shader.fragmentShader.replace('#include <lights_physical_pars_fragment>',chunk)
      }
    }
  }
  if(!low)for(let material of [skin,hair,cloth,lace])beads(material)
  const hips=joint(null,'Pelvis',0,.91,0), spine=joint(hips,'Spine',0,1.015,0),chest=joint(spine,'Chest',0,1.218,0)
  const neck=joint(chest,'Neck',0,1.416,0),head=joint(neck,'Head',0,1.497,-.012)
  const jaw=joint(head,'Jaw',0,1.528,-.017)
  const blend=(a,b,t)=>[a,b,sat(t)]
  function batch(material){
    if(!batches.has(material))batches.set(material,{pos:[],uv:[],id:[],weights:[],tri:[],wrap:[],along:[]})
    return batches.get(material)
  }
  function surface(material,skinAt,n,m,point,flip=false,loop=true){
    if(low){
      const scale=material===skirt||material===lace?.72:.57
      n=max(3,Math.round(n*scale));m=max(2,Math.round(m*scale))
    }
    let {pos,uv,id,weights,tri,wrap,along}=batch(material),base=pos.length/3
    for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
      let u=i/n,v=j/m,p=point(u,v)
      pos.push(p.x,p.y,p.z);uv.push(u,v)
      let b=typeof skinAt==='function'?skinAt(p,u,v):skinAt
      if(Array.isArray(b)){id.push(b[0].index,b[1].index,0,0);weights.push(1-b[2],b[2],0,0)}
      else {id.push(b.index,0,0,0);weights.push(1,0,0,0)}
      let a=base+i+(n+1)*j,k=a+n+1
      if(loop&&i===0)wrap.push([a,a+n])
      if(i===n||j===m)continue
      if(flip)tri.push(a,a+1,k,k,a+1,k+1)
      else tri.push(a,k,a+1,k,k+1,a+1)
    }
    if(material===hair){
      for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
        let a=3*(base+i+(n+1)*max(0,j-1)),b=3*(base+i+(n+1)*min(m,j+1))
        let tangent=V(pos[b]-pos[a],pos[b+1]-pos[a+1],pos[b+2]-pos[a+2]).normalize()
        along.push(tangent.x,tangent.y,tangent.z)
      }
    }
  }
  function shell(material,binding,rows,n=24,m=rows.length*2,deform=null){
    let vals
    return surface(material,binding,n,m,(u,v)=>{
      let y=lerp(rows[0][0],rows[rows.length-1][0],v)
      if(u===0)vals=profile(rows,y)
      let [,rx,rz,x=0,z=0]=vals,a=(u-.5)*tau,p=V(x+rx*sin(a),y,z-rz*cos(a))
      if(deform)deform(p,a,v,vals)
      return p
    })
  }
  function oval(material,b,x,y,z,w,h,d,n=12,m=8,tilt=0){
    surface(material,b,n,m,(u,v)=>{
      let a=u*tau,l=(v-.5)*3.14,dx=w*cos(l)*sin(a),dy=h*sin(l)
      return V(x+dx*cos(tilt)-dy*sin(tilt),y+dy*cos(tilt)+dx*sin(tilt),z-d*cos(l)*cos(a))
    })
  }
  function wire(material,b,points,r=.001,n=5,steps=0){
    let path=new T.CatmullRomCurve3(points.map(p=>p.isVector3?p:V(...p)))
    let p,x,z,normal
    surface(material,b,n,steps||max(4,points.length*2),(u,v)=>{
      if(!u){
        p=path.getPoint(v);let t=path.getTangent(v)
        if(!normal)normal=abs(t.z)<.9?V(0,0,-1):V(1,0,0)
        let s=typeof r==='function'?r(v):r
        x=normal.clone().cross(t).normalize().multiplyScalar(s)
        normal=t.clone().cross(x).normalize()
        z=normal.clone().multiplyScalar(s)
      }
      return p.clone().addScaledVector(x,sin(u*tau)).addScaledVector(z,cos(u*tau))
    })
  }
  // Face in horizontal contours, with a sculpted nasal bridge, sockets and malar pads.
  const skull=[
    [1.461,.007,.012,0,-.064],[1.471,.030,.034,0,-.052],[1.489,.052,.052,0,-.036],
    [1.506,.063,.069,0,-.022],[1.536,.071,.081,0,-.010],[1.562,.072,.087,0,-.003],
    [1.591,.073,.088,0,.001],[1.625,.063,.077,0,.004],[1.654,.042,.053,0,.006],[1.667,.001,.001,0,.007]]
  function sculpt(x,y){
    let a=abs(x)
    return -.0082*bell(x,0,.009)*bell(y,1.528,.032)-.0135*bell(x,0,.010)*bell(y,1.512,.008)
      -.006*bell(a,.010,.006)*bell(y,1.509,.005)
      +.0058*bell(a,.031,.017)*bell(y,1.541,.011)-.004*bell(a,.032,.029)*bell(y,1.559,.009)
      -.0037*bell(a,.041,.018)*bell(y,1.519,.016)-.004*bell(a,0,.024)*bell(y,1.491,.007)
      -.0023*bell(a,0,.015)*bell(y,1.473,.008)
  }
  function face(x,y){
    let [,rx,rz,,z]=profile(skull,y)
    return z-rz*sqrt(max(0,1-(x/rx)**2))+sculpt(x,y)
  }
  const jawline=p=>blend(head,jaw,ease(1.508,1.489,p.y)*ease(-.002,-.05,p.z))
  shell(skin,jawline,skull,88,72,(p,a)=>{if(cos(a)>0)p.z+=sculpt(p.x,p.y)})
  shell(skin,p=>blend(chest,head,ease(1.418,1.49,p.y)),[[1.35,.087,.071,0,-.006],[1.399,.056,.05,0,0],[1.44,.044,.043,0,-.002],[1.49,.044,.045,0,-.006],[1.523,.049,.05,0,-.008]])
  // Cupid's bow and mouth seam.
  for(let s of [-1,1])surface(lip,s>0?head:jaw,26,4,(u,v)=>{
    let x=(u-.5)*.040,y=1.491-.0008*(abs(x)/.02)**2
    y+=s*(v*(s>0?.003+.0018*bell(abs(x),.006,.004):.0053)+.0004)*(sin(PI*u)**.75)
    return V(x,y,face(x,y)-.0008-.0023*sin(PI*u)*sin(v*PI))
  },s<0,false)
  let facePath=(sx,ex,fn,count=11,push=.0008)=>Array.from({length:count},(_,i)=>{
    let u=i/(count-1),x=lerp(sx,ex,u),y=fn(u)
    return [x,y,face(x,y)-push]
  })
  wire(line,jaw,facePath(-.019,.019,u=>1.491-.0008*pow(2*u-1,2),13,.001),.00065)
  let eyelids=[],eyes=[],eyebrows=[],fingers=[],arms=[],legs=[],tresses=[]
  for(let s of [-1,1]){
    oval(skin,head,.069*s,1.526,-.004,.012,.022,.014)
    oval(lip,head,.078*s,1.526,-.007,.004,.014,.009)
    oval(gold,head,.076*s,1.508,-.008,.003,.004,.003)
    oval(line,head,s*.008,1.506,face(.008,1.506)-.0003,.0029,.001,.001)
    const y0=1.539
    let lid=joint(head,'Lid'+s,s*.031,y0,-.081),eye=joint(lid,'Eye'+s,s*.031,y0,-.081)
    eyelids.push(lid);eyes.push(eye)
    const lineY=u=>y0+.003*(u-.5),top=u=>lineY(u)+.006*pow(max(0,sin(PI*u)),.87),bottom=u=>lineY(u)-.004*sin(PI*u)
    const toX=u=>s*(.0155+.0305*u)
    surface(sclera,lid,24,8,(u,v)=>{
      let x=toX(u),y=lerp(bottom(u),top(u),v)
      return V(x,y,face(x,y)-.0008-.0025*sin(u*PI)*sin(v*PI))
    },s<0,false)
    for(let [m,r,d] of [[lash,.0053,.00362],[iris,.0046,.00381],[pupil,.0028,.00398]]){
      surface(m,eye,20,3,(u,v)=>{
        let x=s*.0305+r*sin(tau*u)*v,y=max(y0-.0038,y0+.0006+r*cos(tau*u)*v)
        return V(x,y,face(x,y)-d)
      })
    }
    oval(shine,eye,.0305*s-.002,y0+.002,face(.0305*s-.002,y0+.002)-.0042,.00094,.00094,.00067,6,4)
    wire(lash,lid,facePath(toX(0),toX(1.1),u=>top(min(1,u*1.03))+.001*pow(u,12),19,.0019),v=>.00017+.00105*sin(PI*v**1.4),6)
    wire(line,lid,facePath(toX(0),toX(1),bottom,15,.0014),v=>.00011+.00021*v)
    wire(lip,head,facePath(toX(.14),toX(.97),u=>top(.14+.83*u)+.0028),.00034,4)
    if(!low)for(let i=0;i<15;i++){
      let u=.19+i*.056,x=toX(u),y=top(u),z=face(x,y)-.002
      wire(lash,lid,[[x,y,z],[x+s*.001*u,y+.0003,z-.0012],[x+s*.0024*u,y+.001+.0016*u,z-.0024]],v=>.00026*(1.01-v),3,2)
    }
    let brow=joint(head,'Brow'+s,s*.032,1.554,-.081)
    eyebrows.push({s,brow})
    wire(line,brow,facePath(s*.014,s*.053,u=>1.554+.004*sin(PI*u)-.001*u),v=>.0002+.0021*pow(sin(PI*v**.7),.65),6)
  }
  // A wrapped kosode in patterned crepe over a dark jacquard half-obi.
  const body=p=>p.y<1.15?blend(hips,spine,ease(.96,1.078,p.y)):blend(spine,chest,ease(1.15,1.27,p.y))
  const blouse=[
    [.979,.117,.082],[.99,.119,.083],[1.038,.121,.085],[1.092,.123,.091],
    [1.119,.136,.107,0,-.009],[1.154,.13,.102,0,-.007],[1.21,.137,.106,0,-.007],
    [1.258,.147,.124,0,-.018],[1.297,.15,.123,0,-.020],[1.334,.159,.112,0,-.008],
    [1.362,.182,.096,0,-.002],[1.387,.179,.077],[1.404,.108,.062],[1.420,.061,.053],[1.439,.05,.047]
  ]
  function gather(p,a,v){
    let bust=bell(p.y,1.272,.058)*max(0,cos(a))
    p.z+=bust*(.018*bell(p.x,0,.032)-.007*bell(abs(p.x),.067,.035))
    let wave=sin(14*a+4*v)+.58*sin(21*a+7*v)
    let fold=(.0026*wave+.0028*sin(21*v+7*a)+.0013*sin(64*v-11*a))*(.31+bell(p.y,1.118,.09)+.4*bell(p.y,1.31,.09))
    p.x+=sin(a)*fold;p.z-=cos(a)*fold
  }
  shell(cloth,body,blouse,68,56,gather)
  function edgeRing(m,b,y,w,d,z=0,r=.001,dy=0,count=46){
    let pts=[]
    for(let i=0;i<=count;i++){
      let a=tau*i/count
      pts.push([w*sin(a),y+dy*cos(a),z-d*cos(a)])
    }
    wire(m,b,pts,r,6,count)
  }
  edgeRing(seam,chest,1.438,.05,.048,0,.0025,-.002)
  edgeRing(lace,chest,1.43,.055,.051,0,.005,-.001)
  for(let s of [-1,1]){
    const cross=(t,v)=>{
      let y=lerp(1.431,1.116,t),[,w,d,,z=0]=profile(blouse,y)
      let a=s*(1.1*Math.exp(-8*t)-.29*t+v*.26)
      let p=V(sin(a)*w,y,z-d*cos(a))
      gather(p,a,(y-.979)/.460)
      p.z-=s>0?.006:.003;return p
    }
    surface(lace,body,5,32,(u,v)=>cross(v,u),s>0,false)
    for(let k of [0,1])wire(seam,body,Array.from({length:25},(_,j)=>cross(j/24,k)),.0016)
  }
  shell(belt,body,[[.954,.153,.107],[.967,.151,.104],[1.006,.137,.097],[1.052,.129,.094],[1.083,.130,.096],[1.098,.133,.099]],52,14,(p,a,v)=>{
    let f=.002*sin(17*v+sin(a*3))
    p.x+=f*sin(a);p.z-=f*cos(a)
  })
  for(let [y,w,d] of [[.956,.153,.108],[.961,.152,.107],[1.091,.135,.102],[1.096,.134,.101]])edgeRing(seam,body,y,w,d,0,.0021,-.002)
  for(let i=-1;i<=1;i++)edgeRing(i===0?gold:cord,body,1.022+i*.005,.139,.1005,0,i===0?.002:.0038,.009)
  function knot(binding,x,y,z,size,s=1){
    for(let k of [-1,1]){
      let pts=[]
      for(let j=0;j<=20;j++){
        let a=tau*j/20
        pts.push([x+size*k*(1-cos(a)),y+size*(.73*sin(a)+.28*(1-cos(a))),z+size*s*.28*sin(a*2)])
      }
      wire(cord,binding,pts,size*.155,7,22)
      for(let i of [0,1]) {
        let f=i?.87:1
        wire(i?gold:cord,binding,[[x,y,z],[x+k*size*.65,y-size*.76,z+s*size*.56],[x+k*size*f,y-size*1.82,z+s*size*.7],[x+k*size*.66*f,y-size*2.9*f,z+s*size*.38]],size*(i?.052:.126))
      }
      oval(gold,binding,x+k*size*.66,y-size*2.9,z+s*size*.38,size*.14,size*.25,size*.14)
    }
    oval(gold,binding,x,y,z,size*.46,size*.46,size*.34)
    oval(cord,binding,x,y,z+s*size*.25,size*.3,size*.3,size*.19)
  }
  knot(spine,-.028,1.017,.101,.028)
  knot(spine,0,1.032,-.104,.021,-1)
  // Thigh and shin bind axes point down. Wrists are separate for the double grip.
  for(let s of [-1,1]){
    let X=.086*s
    const thigh=joint(hips,'Thigh'+s,X,.892,0),shin=joint(thigh,'Shin'+s,X,.475,0),foot=joint(shin,'Ankle'+s,X,.095,0)
    const skirtSide=joint(hips,'Hem'+s,X,.933,0)
    legs.push({s,thigh,shin,foot,skirtSide,y:0})
    const legBind=p=>blend(shin,thigh,ease(.413,.55,p.y))
    shell(skin,legBind,[
      [.205,.032,.039,X,.015],
      [.277,.049,.057,X,.021],[.343,.053,.059,X,.015],[.399,.047,.054,X,.005],[.432,.044,.052,X,-.001],
      [.467,.045,.054,X,-.004],[.486,.046,.054,X,-.004],[.534,.051,.061,X,.002],[.579,.061,.071,X,.003],
      [.657,.069,.081,X,.001],[.704,.066,.071,X,.003]
    ],24,32,(p,a)=>{p.z-=bell(p.y,.469,.022)*max(0,cos(a))*.004})
    const bootBind=p=>blend(foot,shin,ease(.079,.145,p.y))
    // Leather ankle boots with short block heels, welt, gusset and cross-lacing.
    shell(shoe,bootBind,[
      [.024,.043,.114,X,-.056],[.035,.046,.119,X,-.058],[.052,.046,.116,X,-.058],[.063,.044,.106,X,-.05],
      [.081,.041,.081,X,-.029],[.103,.037,.059,X,-.01],[.123,.036,.047,X,-.004],
      [.15,.037,.046,X,0],[.184,.041,.048,X,.009],[.226,.046,.056,X,.017],[.239,.049,.059,X,.017]
    ],26,28,(p,a)=>{
      let f=bell(p.y,.14,.054)*.002*sin(167*p.y+a*2)
      p.x+=sin(a)*f;p.z-=cos(a)*f;p.y+=ease(.092,.039,p.y)*ease(-.07,.026,p.z)*.028
    })
    shell(sole,foot,[[.004,.045,.117,X,-.059],[.009,.049,.119,X,-.059],[.022,.049,.119,X,-.059],[.031,.047,.117,X,-.059]],24,6,
      p=>{p.y+=ease(-.087,.012,p.z)*.028})
    shell(sole,foot,[[0,.028,.035,X,.024],[.006,.029,.036,X,.024],[.048,.036,.04,X,.024]],16,4)
    for(let j=0;j<7;j++){
      let y=.11+j*.016,za=-.056+j*.002
      for(let k of [-1,1]){
        oval(gold,bootBind,X+.017*k,y,za+.006,.0038,.0038,.0038,7,4)
        wire(black,bootBind,[[X+.017*k,y,za+.004],[X,y+.007,za-.001],[X-.017*k,y+.016,za+.006]],.0019,5,4)
      }
    }
    shell(black,shin,[[.215,.047,.057,X,.015],[.23,.049,.06,X,.016],[.245,.05,.061,X,.016],[.248,.047,.056,X,.016]],24,6)
    oval(gold,shin,X+s*.048,.229,.017,.003,.010,.012)
    const A=.174*s
    const upper=joint(chest,'Shoulder'+s,A,1.351,0),lower=joint(upper,'Elbow'+s,A,1.065,0),hand=joint(lower,'Wrist'+s,A,.825,0)
    arms.push({s,upper,lower,hand})
    const sleeveBind=p=>p.y<1.22?blend(lower,upper,ease(.998,1.151,p.y)):blend(upper,chest,ease(1.32,1.416,p.y)*ease(.218,.131,abs(p.x)))
    shell(skin,p=>blend(hand,lower,ease(.804,.86,p.y)),[
      [.802,.019,.027,A],[.837,.019,.026,A],[.875,.022,.028,A],[.95,.031,.036,A],[.981,.029,.034,A],[1.003,.024,.028,A]
    ])
    let sleeve=[
      [.94,.074,.075,A],[.96,.071,.072,A],[1.01,.061,.059,A],[1.08,.052,.053,A],[1.131,.058,.055,A],
      [1.228,.051,.059,A],[1.311,.057,.066,A],[1.35,.059,.069,A-.008*s],[1.385,.042,.055,A-.013*s],[1.398,.003,.003,A-.02*s]
    ]
    const fold=(p,a,v)=>{
      let d=(.0028*sin(a*9+v*4)+.002*sin(a*6-v*3))*(1.42-v)
      d+=.004*bell(p.y,1.08,.058)*sin(p.y*129+sin(a*2)*3)
      d+=.003*bell(p.y,1.362,.035)*sin(11*a+v)
      p.x+=d*sin(a);p.z-=d*cos(a)
      p.y+=.016*cos(a)*pow(1-v,4)
    }
    shell(cloth,sleeveBind,sleeve,40,33,fold)
    shell(lace,lower,[[.922,.076,.077,A],[.946,.075,.076,A],[.96,.073,.074,A]],48,6,(p,a,v)=>{
      fold(p,a,v*.06);p.y-=.004*sin(17*a)*(1-v)
    })
    // Three individually gathered flounces. Lace is cut away in the alpha channel.
    for(let tier of [1.305,1.193,1.072]){
      let upperY=tier+.075
      let [,w,d,x]=profile(sleeve,upperY)
      let [,w2,d2,x2]=profile(sleeve,tier)
      function flounce(p,a,v){
        let flare=pow(1-v,.81)*(.009+.004*sin(15*a+tier*75)+.003*sin(24*a+v*2))
        p.x+=flare*sin(a);p.z-=flare*cos(a)
        p.y+=.007*sin(14*a+2*tier)*(1-v)-.009*sin(a*s)
      }
      shell(lace,sleeveBind,[[tier,w2+.01,d2+.01,x2],[tier+.045,w+.007,d+.007,x],[upperY,w+.003,d+.003,x]],52,7,flounce)
      let pts=[]
      for(let i=0;i<=72;i++){
        let a=i*tau/72,p=V(x2+(w2+.01)*sin(a),tier,-(d2+.01)*cos(a))
        flounce(p,a,0);pts.push(p)
      }
      if(!low)wire(seam,sleeveBind,pts,.0012,4,72)
    }
    for(let y of [.947,.955,.97]){
      let pts=[]
      for(let i=0;i<=32;i++){
        let a=(i/32-.5)*tau,[,rx,rz]=profile(sleeve,y)
        let p=V(A+(rx+.002)*sin(a),y,-(rz+.002)*cos(a));fold(p,a,(y-.94)/.468);pts.push(p)
      }
      wire(y>.96?seam:gold,lower,pts,.0016,5,40)
    }
    oval(skin,hand,A,.827,0,.019,.019,.025)
    shell(skin,hand,[[.743,.01,.024,A],[.755,.015,.033,A],[.783,.018,.036,A],[.811,.019,.031,A],[.84,.019,.026,A]],16,9)
    for(let f=0;f<4;f++){
      let z=(f-1.5)*.016,L=[.067,.074,.069,.054][f]
      let finger=joint(hand,'Finger'+s+'-'+f,A,.763,z)
      let knuckle=joint(finger,'Knuckle'+s+'-'+f,A-s*.006,.755-L*.43,z)
      fingers.push({s,f,finger,knuckle})
      let fingerBind=p=>blend(finger,knuckle,ease(.755-L*.24,.755-L*.57,p.y))
      shell(skin,fingerBind,[[.755-L,.001,.002,A-s*.021,z],[.76-L,.006,.006,A-s*.021,z],[.779-L,.007,.007,A-s*.011,z],[.754-L*.34,.008,.0078,A-s*.003,z],[.765,.009,.008,A,z]],8,8,(p,a,v)=>{
        p.z+=(f-1.5)*.004*(1-v)
      })
    }
    wire(skin,hand,[[A,.797,-.021],[A-.01*s,.777,-.036],[A-.023*s,.752,-.041],[A-.031*s,.739,-.038]],v=>.012*(1-v*.33),9)
    oval(skin,hand,A-.031*s,.739,-.038,.008,.008,.008)
    if(s<0){
      for(let i=0;i<20;i++){
        let a=tau*i/20
        oval(i%5?cord:gold,lower,A+.023*sin(a),.855,-.029*cos(a),.0044,.0044,.0044,7,4)
      }
    }
  }
  const hem=p=>{
    let f=ease(.97,.628,p.y),k=ease(-.045,.045,p.x)
    if(p.y<.86&&abs(p.x)<.058)return blend(legs[0].skirtSide,legs[1].skirtSide,k)
    return blend(hips,legs[p.x>0?1:0].skirtSide,max(f,ease(.07,.04,abs(p.x))*ease(.94,.86,p.y)))
  }
  const pleat=(p,a,v)=>{
    let t=ease(.982,.602,p.y),w=a*24+.18*sin(a*3)+.18*t
    let dr=(.0075*sin(w)+.003*sin(2*w)+.0024*sin(3*w))*(.45+.7*t)
    dr+=t*(.007*sin(6*a)+.0045*sin(3*a+1.3))
    p.x+=dr*sin(a);p.z-=dr*cos(a)
    p.y+=t*(.006*sin(6*a)+.009*cos(a)+.003*sin(24*a))
  }
  shell(skirt,hem,[[.601,.245,.193,0,.003],[.688,.222,.17,0,.004],[.759,.203,.152,0,.006],[.85,.184,.132,0,.007],[.904,.168,.118,0,.004],[.977,.143,.098]],144,24,pleat)
  shell(lace,hem,[[.585,.242,.189,0,.003],[.61,.236,.183,0,.003],[.634,.23,.179,0,.004]],144,5,(p,a,v)=>{
    pleat(p,a,v);p.y-=.004*sin(a*48)*(1-v)
  })
  // Black hair: fitted scalp, crown, swept side sections, long weighted locks and flyaways.
  const scalp=[
    [1.394,.047,.024,0,.072],[1.442,.067,.037,0,.056],[1.486,.077,.055,0,.045],
    [1.544,.083,.093,0,.007],[1.59,.083,.103,0,.004],[1.628,.075,.093,0,.005],
    [1.656,.058,.073,0,.005],[1.673,.036,.048,0,.004],[1.681,.002,.003,0,.002]
  ]
  surface(hair,head,72,21,(u,v)=>{
    let a=(u-.5)*tau,y=lerp(1.448+.127*ease(-.01,.62,cos(a))+.012*sin(a*3),1.681,v)
    let [,rx,rz,,z]=profile(scalp,y)
    return V(sin(a)*rx,y,z-cos(a)*rz)
  })
  function tress(b,pts,w,d,n=8,m=20,mtrl=hair,angle=0){
    let path=new T.CatmullRomCurve3(pts.map(p=>V(...p)))
    let p,dx,dz
    // Each section is an asymmetric oval. Flattening near the tip keeps the contour fine.
    surface(mtrl,b,n,m,(u,v)=>{
      if(!u){
        let f=(.46+.54*ease(0,.22,v))*pow(max(.0002,1-v**3),.74)
        p=path.getPoint(v)
        let tangent=path.getTangent(v)
        dx=V(cos(angle),0,sin(angle))
        dz=tangent.clone().cross(dx).normalize()
        dx=dz.clone().cross(tangent).normalize().multiplyScalar(w*f)
        dz.multiplyScalar(d*f)
      }
      return p.clone().addScaledVector(dx,-sin(tau*u)).addScaledVector(dz,cos(tau*u))
    },true)
  }
  // Locks run independently across the shoulders. Centre and tips lag behind the head.
  for(let k=-2;k<=2;k++){
    let nape=joint(chest,'Nape'+k,k*.037,1.462,.087)
    let mid=joint(nape,'Lock'+k,k*.04,1.312,.12)
    let tip=joint(mid,'Tip'+k,k*.04,1.194,.112)
    tresses.push({nape,mid,tip,k,x:0,z:0,vx:0,vz:0})
  }
  function hairBinding(k){
    let {nape,mid,tip}=tresses[k+2]
    return p=>p.y>1.407?blend(nape,head,ease(1.412,1.526,p.y)):
      p.y>1.246?blend(mid,nape,ease(1.26,1.39,p.y)):blend(tip,mid,ease(1.146,1.25,p.y))
  }
  // A continuous underlayer carries the weight of the hair across adjacent
  // locks, so the light silk blouse cannot shine through gaps in the braid.
  const underBind=p=>{
    const k=2*clampHair(p.x/.102)
    const left=Math.floor(k),right=Math.min(2,left+1)
    const strand=j=>p.y>1.387?tresses[j+2].nape:p.y>1.238?tresses[j+2].mid:tresses[j+2].tip
    if(p.y>1.39)return hairBinding(Math.round(k))(p)
    return blend(strand(left),strand(right),k-left)
  }
  function clampHair(x){return max(-1,min(1,x))}
  surface(hair,underBind,52,26,(u,v)=>{
    let side=u*2-1, a=abs(side), end=.993+a*a*.113+.018*sin(17*u)+.011*cos(57*u)
    let y=lerp(1.536,end,v),drift=.008*sin(7*v+2*side)*v+.004*sin(12*v+2*side)*v
    let x=side*(.076+.028*sin(PI*v*.88)-.006*v)+drift
    let z=.099+.023*ease(1.489,1.34,y)-(.042-.032*v)*a*a+.004*sin(u*46+v*6)
    return V(x,y,z)
  },false,false)
  for(let i=0;i<(low?25:48);i++){
    let u=i<17?i/8-1:rnd()*2-1,x=u*.085,edge=abs(u),a=u*1.37
    let d=(i<17?-.004:.006)+rnd()*.007
    let dx=(rnd()-.5)*.023,f=(rnd()-.5)*.022
    let z1=.107*cos(a*.8)+.002+d
    let y1=.929+.13*edge**1.6+rnd()*.091
    let pts=[
      [x*.16,1.67,.004],
      [x*.65,1.647,.072*cos(a*.68)+d],
      [x*.94,1.583,z1],
      [x,1.524,z1+.001],
      [x*1.03,1.454,.109-.047*u*u+d],
      [x*1.11+dx*.42,1.375,.128-.037*u*u+d],
      [x*1.22+dx*.73+f,1.296,.138-.022*u*u+d],
      [x*1.28+dx+f,1.208+.035*edge,.137-.013*u*u+d],
      [x*1.23+dx*1.25-f*.28,lerp(1.208+.035*edge,y1,.52),.135+d+.48*f],
      [x*1.06+dx*2.2+f*.4,y1,.15+d+f]
    ]
    let k=Math.round(u*2),b=hairBinding(k)
    tress(b,pts,i<17?.018:.004+rnd()*.010,i<17?.009:.002+rnd()*.003,7,27,hair,-u*.44)
    if(!low&&i%2===0)wire(lock,b,pts.map(([x,y,z],j)=>[x+rnd()*.009,y-.01*(j/9),z+.008+rnd()*.006]),v=>.00063*pow(1-v,.4),3,19)
  }
  for(let s of [-1,1]){
    // Combed sections sweep into the pin, above a few loose locks that fall forward.
    for(let i=0;i<(low?6:10);i++){
      let t=i/(low?5:9),d=.008*t
      let pts=[
        [.016*s,1.667,-.018],
        [.056*s,1.628,-.061+d],
        [.077*s,1.589-t*.054,-.045+d],
        [.083*s,1.565-.074*t,.006+d],
        [.075*s,1.533-t*.052,.064+d],
        [.041*s,1.514-.026*t,.102+d],
        [.010*s,1.504-.027*t,.113+d]
      ]
      tress(head,pts,.012,.007,7,16,hair,s*(-.94))
    }
    for(let i=0;i<(low?4:9);i++){
      let t=rnd(),x=.078+.013*t
      let pts=[
        [.036*s,1.643,-.053],[.066*s,1.581,-.065],[x*s,1.524,-.048-t*.012],
        [(x+.004)*s,1.454,-.064+t*.012],[(x+.019)*s,1.392,-.083+t*.01],
        [(x+.022)*s,1.344,-.112+t*.016],[(x+.018)*s,1.294,-.149+t*.01],
        [(x-.002+t*.01)*s,1.174+t*.086,-.154+t*.012]
      ]
      tress(p=>blend(chest,head,ease(1.393,1.53,p.y)),pts,i<3?.012:.0018+i*.00025,i<3?.007:.002,6,18,hair,s*.25)
    }
    for(let i=0;i<(low?12:20);i++){
      let t=(i+.4)/(low?12:20)
      let y=1.563-.019*t-.014*rnd(),dx=(rnd()-.5)*.009
      let x=s*(.002+t*.07)+dx,z=-.105+.051*t*t
      let pts=[
        [s*.006,1.665,-.047],[x*.53,1.637,-.087+.021*t],
        [x*.86,1.602,z-.002],[x+.003*s,1.577,z+.002],
        [x+s*.007,y-.07*pow(t,7),z+.009]
      ]
      tress(head,pts,i%4===0?.002:.007,.003+rnd()*.003,6,13,hair,t*.6*s)
    }
  }
  // Hand-knotted mizuhiki rosette, silver-bronze stick and trailing silk ties.
  wire(gold,head,[[-.109,1.463,.104],[.005,1.49,.12],[.124,1.528,.092]],.00265,7)
  oval(pearl,head,.124,1.528,.092,.008,.008,.008)
  wire(gold,head,[[.116,1.527,.092],[.121,1.506,.092],[.12,1.479,.096]],.00115,5)
  for(let j=0;j<3;j++)oval(j===1?gold:pearl,head,.12,1.482-.012*j,.096,.004,.006,.004,8,5)
  knot(head,.042,1.48,.127,.029)
  for(let i=0;i<6;i++){
    let a=tau*i/6
    oval(cord,head,.054+.011*sin(a),1.507+.011*cos(a),.125,.006,.011,.005,10,5,-a)
  }
  oval(gold,head,.054,1.507,.13,.005,.005,.004)
  for(let s of [-1,1]){
    let start=.042+s*.009
    const tail=[[start,1.482,.132],[start+.012*s,1.407,.148],[start+.016*s,1.318,.167],[start+.031*s,1.235,.167],[start+.043*s,1.143,.174],[start+.032*s,1.018+s*.038,.174]]
    wire(cord,hairBinding(1),tail,v=>.0053-.0019*v,6,22)
    oval(gold,hairBinding(1),start+.032*s,1.018+s*.038,.174,.0047,.011,.0047,8,6)
    let x=.042+s*.009
    wire(cord,hairBinding(1),[[x,1.479,.126],[x+s*.008,1.43,.139],[x+s*.018,1.366,.143],[x+s*.012,1.313+s*.024,.157]],.0024)
    oval(gold,hairBinding(1),x+s*.012,1.313+s*.024,.156,.004,.007,.004)
  }
  // A handful of single fibres arc away from the heavy wet sections near the temples.
  if(!low)for(let s of [-1,1])for(let j=0;j<25;j++){
    let x=.076+rnd()*.019,z=rnd()*.052,dy=rnd()*.047
    let points=[[s*.01,1.678,-.021],[s*x*.78,1.632,-.071+z],[s*x,1.559,-.057+z],
      [s*(x+.007),1.464+dy,-.041+z],[s*(x+.012),1.421,-.073+z],[s*(x+.01),1.33+dy,-.096+z]]
    wire(lock,p=>blend(chest,head,ease(1.399,1.5,p.y)),points,v=>.00035*(1-v*.67),3,15)
  }
  const skeleton=new T.Skeleton(bones)
  root.updateMatrixWorld(true);skeleton.calculateInverses()
  for(let [material,{pos,uv,id,weights,tri,wrap,along}] of batches){
    let g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    if(material===skin){
      let pigment=[]
      for(let i=0;i<pos.length;i+=3){
        let x=abs(pos[i]),y=pos[i+1],z=pos[i+2]
        let front=ease(-.021,-.076,z)
        let blush=(bell(x,.043,.024)*bell(y,1.519,.014)+.53*bell(x,0,.010)*bell(y,1.514,.007))*front
        let shadow=(bell(x,.032,.021)*bell(y,1.542,.009)*.5+bell(x,.009,.012)*bell(y,1.506,.004)*.19)*front
        let ao=(.21*bell(y,1.45,.021)+.21*bell(y,1.575,.02))*(y>1.4?1:0)
        let warmth=.12*bell(y,.469,.029)+.08*bell(y,.744,.032)
        pigment.push(1-shadow-ao,1-.26*blush-shadow*1.29-ao-warmth,1-.21*blush-shadow*1.06-ao-warmth)
      }
      g.setAttribute('color',new T.Float32BufferAttribute(pigment,3))
      skin.vertexColors=true
    }
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setAttribute('skinIndex',new T.Uint16BufferAttribute(id,4))
    g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
    if(along.length)g.setAttribute('along',new T.Float32BufferAttribute(along,3))
    g.setIndex(tri);g.computeVertexNormals()
    let a=g.attributes.normal
    for(let [i,j] of wrap){
      let n=V().fromBufferAttribute(a,i).add(V().fromBufferAttribute(a,j)).normalize()
      a.setXYZ(i,n.x,n.y,n.z);a.setXYZ(j,n.x,n.y,n.z)
    }
    let mesh=new T.SkinnedMesh(g,material)
    mesh.name=Object.keys(colors).find(k=>colors[k]===material)||'Hair'
    mesh.bind(skeleton)
    mesh.frustumCulled=false;mesh.castShadow=[cloth,hair,skirt,belt,skin,shoe].includes(material)
    mesh.receiveShadow=!low;root.add(mesh)
  }
  batches.clear()
  const camera=(await model).scene
  camera.name='Antique camera'
  root.add(camera)
  camera.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=!low}})
  // Two-bone analytic IK. Targets and poles are in the local, unscaled actor frame.
  function absolute(node){
    let p=V()
    for(let b=node;b!==root;b=b.parent)p.applyQuaternion(b.quaternion).add(b.position)
    return p
  }
  function orientation(node){
    let q=new T.Quaternion()
    for(let b=node;b!==root;b=b.parent)q.premultiply(b.quaternion)
    return q
  }
  function ik(a,b,c,target,pole){
    let l=b.position.length(),r=c.position.length()
    let origin=absolute(a),axis=target.clone().sub(origin),d=max(abs(l-r)+.005,min(l+r-.0003,axis.length()))
    axis.normalize()
    let h=(l*l-r*r+d*d)/(2*d)
    let tangent=pole.clone().addScaledVector(axis,-pole.dot(axis)).normalize()
    let bend=tangent.multiplyScalar(sqrt(max(0,l*l-h*h))).addScaledVector(axis,h)
    let w=new T.Quaternion().setFromUnitVectors(vertical,bend.clone().normalize())
    a.quaternion.copy(orientation(a.parent).invert()).multiply(w)
    b.quaternion.copy(w.invert()).multiply(new T.Quaternion().setFromUnitVectors(vertical,axis.multiplyScalar(d).sub(bend).normalize()))
  }
  const wetMaterials=[
    [cloth,0xc2c1be,.38],[skirt,0x888a96,.36],[skin,0xeebaa9,.35],[hair,0xaca6aa,.33],[lace,0xb3ac9f,.39],[belt,0x9c93a0,.35],[shoe,0x1a1316,.25]
  ].map(([m,c,r])=>[m,m.color.clone(),new T.Color(c),m.roughness,r])
  let phase=0,effort=0,breath=0,stance=0,attend=0,blinkAt=1.7,blinkTime=0
  function update(dt,state={}){
    const {time:t=0,speed=0,wet=0,aim=0,hurt=0,crouch=0,interact=0,fear=0,water=0,turn=0,health=1,look=0,ground,forward=1,strafe=0}=state
    dt=max(0,min(.1,dt))
    let weight=sat(speed/1.22)
    const injured=ease(.38,.02,health),stagger=injured*(.5+.5*sin(t*2.4))
    const startle=sat(fear*.75+hurt),glance=look*(1-aim)
    const tremor=.006*sin(29*t)*startle
    effort=lerp(effort,weight,1-exp(-dt*12))
    stance=lerp(stance,crouch,1-exp(-dt*12))
    attend=lerp(attend,interact,1-exp(-dt*13))
    const run=ease(1.72,3.58,speed),wade=sat(water/.3),low=stance,reach=attend
    const dir=V(strafe,0,-forward).normalize()
    const stride=lerp(.274,.431,run)*(1-.32*low-.13*wade)
    phase=(phase+dt*max(speed,.28)*PI/(2*stride))%tau
    breath+=dt*(2.23+effort*1.1+run*1.24+fear*2)
    const air=sin(breath),swing=sin(phase)*effort,rock=cos(phase)*effort
    const stepPhase=lerp(sin(phase),Math.asin(sin(phase))*2/PI,.79)*effort
    const bob=-cos(phase*2)*effort
    const rest=(1-effort)*(1-aim)*(1-reach)*(1-low), weightShift=rest*(.65+.35*sin(.76*t))
    hips.position.set(.017*rock*(1-.45*aim)+.004*sin(t*1.17)-.016*weightShift,.907-.24*low-.087*reach-.043*hurt-.036*stagger+.002*air+(.016+.025*run)*bob-.024*run,-.003+.083*low+.032*reach)
    hips.rotation.set(-.045-.057*run,.147*swing*(1-.45*aim)-.067*rest,-.042*rock-.033*weightShift,'YXZ')
    spine.rotation.set(-.043-.1*run-.28*low-.40*reach-.22*hurt-.157*injured,-.219*swing+.094*aim-.123*turn+.11*rest,.049*rock+.046*hurt+.074*stagger+.019*weightShift,'YXZ')
    chest.rotation.set(-.024*air-.11*reach+.135*hurt-.081*injured+.047*startle+tremor,-.068*swing+.07*aim-.045*reach+.018*sin(t*1.52)+.096*rest,-.08*turn+.06*reach+.034*weightShift,'YXZ')
    chest.scale.set(1+.009*air,1+.006*air,1+.014*air)
    neck.rotation.set(.03+.065*run+.12*low+.01*air,-.052*turn+.02*sin(t*1.61)-.13*glance,.012*sin(t*2.3))
    head.rotation.set(.037+.053*run+.05*low-.148*reach+.09*hurt+.015*sin(t*1.6)+tremor-.09*stagger,
      .112*swing-.105*aim+.053*sin(t*.87)+.032*sin(t*1.61)-.19*turn-.25*glance,-.011*rock+.033*sin(t*1.17)+.135*hurt,'YXZ')
    jaw.rotation.x=-.012-.012*air-.046*fear-.061*hurt-.057*injured
    for(let {s,brow} of eyebrows){
      brow.rotation.z=-s*(.09*startle+.14*injured-.032*sin(t))
      brow.position.y=(1.554-1.497)+.0019*startle
    }
    for(let {s,f,finger,knuckle} of fingers){
      let grip=s===1?1:aim
      finger.rotation.z=-s*(.063+.034*f+.25*grip+.085*fear+.022*air)
      finger.rotation.x=(f-1.5)*(.04-.032*grip)
      knuckle.rotation.z=-s*(.14+.54*grip+.05*f+.09*fear)
    }
    blinkAt-=dt;blinkTime=max(0,blinkTime-dt)
    if(blinkAt<=0){blinkAt=1.76+rnd()*4.15;blinkTime=.166}
    for(let lid of eyelids)lid.scale.y=max(.05,(1-.96*sin(PI*blinkTime/.166))*(1-.72*hurt+.084*fear))
    for(let eye of eyes)eye.position.set(.00076*sin(t*2.2)-turn*.0016+glance*.003,.00045*sin(t*2.1),0)
    dampness.value=wet
    for(let [m,c,d,r,g] of wetMaterials){
      m.color.copy(c).lerp(d,wet);m.roughness=lerp(r,g,wet)
    }
    let yaw=root.rotation.y
    for(let leg of legs){
      let {s,thigh,shin,foot,skirtSide}=leg
      let lift=pow(max(0,-s*cos(phase)),1.6)*effort
      let distance=-stride*s*stepPhase
      let x=s*(.084+.028*low+.022*reach)+dir.x*distance
      let z=dir.z*distance+(.018+.068*abs(strafe))*s+.042*low
      let terrain=0
      if(ground){
        let dx=x*cos(yaw)+z*sin(yaw),dz=z*cos(yaw)-x*sin(yaw)
        let value=ground(root.position.x+dx,root.position.z+dz)
        if(Number.isFinite(value))terrain=max(-.16,min(.22,value-root.position.y))
      }
      leg.y=lerp(leg.y,terrain,1-exp(-dt*23))
      let y=.097+leg.y+lift*(.113+.154*run+.038*wade)
      let toe=lift*(.37+.52*run)*(.65+.7*swing*s)
      ik(thigh,shin,foot,V(x,y,z),V(s*.105,0,-1))
      foot.quaternion.copy(orientation(shin).invert()).multiply(rot(-toe,.056*-s,0))
      let rotThigh=thigh.rotation.x
      skirtSide.rotation.set(rotThigh*.81+.043*lift+.021*sin(phase*2+s)*effort*(1-.7*wet),-.05*swing,thigh.rotation.z*.57+s*(.017+.021*effort))
    }
    const eyeTarget=absolute(head).add(V(.026,.042,-.17))
    for(let {s,upper,lower,hand} of arms){
      let moving=-s*swing
      let shoulder=absolute(upper)
      // Preserve the weight of the old box camera: right elbow under its
      // centre of mass, left arm loose, then bring both hands into the grip.
      let carry=s===1&&!state.sister, sleeveSwing=sin(phase-.32)*effort
      let neutral=carry
        ?shoulder.clone().add(V(.009+.016*run+.018*sleeveSwing,-.357+.092*run+.018*moving+.005*air,-.236+.047*moving-.006*air))
        :shoulder.clone().add(V(s*(.064+.016*run+.006*air),-.495+.043*moving*moving+.145*run,-.076+.194*moving-.116*run))
      neutral.y+=.042*low+.066*hurt+.028*startle
      neutral.z-=.11*low
      if(s<0){
        neutral.lerp(V(-.139,.633-.21*low,-.446),reach)
        neutral.lerp(V(-.097,1.102-.18*low,-.185),max(.67*hurt,injured)*(1-reach))
      }
      else {neutral.z+=.086*reach;neutral.x+=.092*reach}
      if(state.link===s)neutral.lerp(V(s*.327,.834+.009*sin(t*3.4),-.069),state.linkWeight??1)
      let target=neutral.lerp(eyeTarget.clone().add(V(s*.091,-.047,.057)),aim)
      ik(upper,lower,hand,target,V(s*(.18+.14*aim+.053*run),-1,.9-aim*.87))
      let q=carry?rot(.91+.12*run+.046*air,-.026,-.072):rot(.24+run*.54+.033*air-.18*sleeveSwing,-.13,.045)
      if(s<0)q.slerp(rot(.44,.58,-1.09),max(.67*hurt,injured)*(1-reach))
      q.slerp(rot(1.86,-s*.19,-s*.12),aim)
      hand.quaternion.copy(orientation(lower).invert()).multiply(q)
    }
    const wrist=absolute(arms[1].hand)
    camera.position.copy(wrist).add(V(-.067,-.045,-.058)).lerp(eyeTarget,aim)
    camera.rotation.set((-.42+.052*swing+.025*air)*(1-aim),(-.13-.063*swing)*(1-aim),(-.041+.046*rock)*(1-aim),'YXZ')
    for(let h of tresses){
      let {k,nape,mid,tip}=h
      const lagX=-.042-.114*run-.03*effort+.022*air+.041*sin(phase*2+k*.31)*effort-.14*reach-.16*hurt
      const lagZ=(-.11*swing-.24*turn+.062*sin(t*1.43+k*.27)+.021*sin(t*3.5+k))*(1-.29*wet)
      const hdt=min(.01667,dt),damping=exp(-hdt*(7+wet*6))
      for(let tick=0;tick<dt;tick+=hdt){
        h.vx=(h.vx+(lagX-h.x)*hdt*98)*damping
        h.vz=(h.vz+(lagZ-h.z)*hdt*76)*damping
        h.x+=h.vx*hdt;h.z+=h.vz*hdt
      }
      nape.rotation.set(min(.02,h.x*.48),h.z*.15,h.z*.3)
      mid.rotation.set(h.x*.73,h.z*.36,h.z*.66)
      tip.rotation.set(h.x*.67+.042*sin(t*2+k),h.z*.44,h.z*.63)
    }
  }
  update(0)
  return {root,update}
}
