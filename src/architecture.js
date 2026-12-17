import {asset} from './assets.js'
// Hand-built shrines, the inn and the spillway. All dimensions in metres.
// The carpenter batches each district by finish. It keeps wood grain in the
// longitudinal direction of beams and returns contacts in world coordinates.
import * as T from 'three'

const π = Math.PI
const tau = π*2
const mix = (a,b,t) => a+(b-a)*t
const {sin,cos,abs,sqrt,max,min,pow} = Math
const v3 = (x=0,y=0,z=0) => new T.Vector3(x,y,z)
const signs = [-1,1]

function carpenter(ctx) {
  let seed=15076
  function r(a=0,b=1) {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return mix(a,b,seed/4294967296)
  }
  const maps={}, loader=new T.TextureLoader()
  function texture(name) {
    if(!maps[name]){
      const t=maps[name]=loader.load(asset('arch_'+name+'.jpg'))
      if(!name.endsWith('_n')) t.colorSpace=T.SRGBColorSpace
      t.wrapS=t.wrapT=T.RepeatWrapping
      t.anisotropy=ctx.software?1:4
    }
    return maps[name]
  }
  const finish={}
  function surface(name, map, color=0xffffff, roughness=.62, metalness=.04, normal=.65, extra={}) {
    // CPU rasterizers retain the lantern emission and the normal-mapped
    // path; the rest uses a single albedo sample and diffuse light.
    const opt={vertexColors:true,color,...extra}
    if(!ctx.software)Object.assign(opt,{roughness,metalness})
    if(map){
      opt.map=texture(map)
      if(!ctx.software||name==='pave'&&ctx.chapter===1){
        opt.normalMap=texture(map+'_n')
        opt.normalScale=new T.Vector2(normal,normal)
      }
    }
    finish[name]=ctx.software?new T.MeshLambertMaterial(opt):new T.MeshStandardMaterial(opt)
    finish[name].name='Shigure • '+name
  }
  surface('oak','wood',0xe3d9ca,.57,.02,.7)
  surface('char','wood',0x716565,.43,.08,.53)
  surface('red','lacquer',0xfff6e7,.4,.03,.5)
  surface('stone','stone',0xe2e5e1,.68,.02,.92)
  surface('pave','stone',0xc1c6c2,.31,.08,.69)
  surface('tile','stone',0x656778,.39,.25,.32)
  surface('bronze','stone',0xf1ac61,.46,.5,.28)
  surface('rope','straw',0xe8ceb0,.9,.01,1)
  surface('mat','straw',0xe9dfd4,.72,0,.79)
  surface('paper','washi',0xfff6df,.9,.01,.14,{side:T.DoubleSide})
  surface('cloth','stone',0xfff5f2,.94,.01,.27,{side:T.DoubleSide})
  surface('gold',null,0xb88043,.26,.56)
  surface('pool',null,0x132531,.17,.25)
  surface('ember',null,0xffc277,.68,0,0,{emissive:0xff7524,emissiveIntensity:3.5})
  surface('shade','straw',0xff9261,.8,0,.4,{emissive:0xff6019,emissiveIntensity:1.48,emissiveMap:texture('straw')})

  const mats=new Map(), lamps=[]
  const matrix=new T.Matrix4()
  const pt=v3(), c=new T.Color()
  function local(x,y,z,yaw=0,roll=0,pitch=0,scale=1,work){
    const save=matrix.clone()
    matrix.multiply(new T.Matrix4().makeRotationFromEuler(new T.Euler(pitch,yaw,roll,'YXZ')).scale(v3(scale,scale,scale)).setPosition(x,y,z))
    work()
    matrix.copy(save)
  }
  const place=(x,y,z,a,work)=>local(x,y,z,a,0,0,1,work)
  function block(x,y,z,w,d,h=3) {
    pt.set(x,y,z).applyMatrix4(matrix)
    const m=matrix.elements
    ctx.block(pt.x,pt.z,abs(m[0])*w+abs(m[8])*d,abs(m[2])*w+abs(m[10])*d,abs(m[5])*h,pt.y)
  }
  function glow(x,y,z,intensity=5,size=.8,color=0xff8e39) {
    pt.set(x,y,z).applyMatrix4(matrix)
    ctx.glow(pt.x,pt.y,pt.z,color,intensity,size)
    if (ctx.chapter===1 && intensity>2) lamps.push(pt.clone())
  }
  function batch(m) {
    if(!mats.has(m)) mats.set(m,{p:[],uv:[],i:[],col:[]})
    return mats.get(m)
  }
  function vert(data,x,y,z,u,v,bri=1) {
    pt.set(x,y,z).applyMatrix4(matrix)
    data.p.push(pt.x,pt.y,pt.z)
    data.uv.push(u,v)
    if(typeof bri==='number'&&bri<32) data.col.push(bri,bri,bri)
    else {
      c.set(bri)
      data.col.push(c.r,c.g,c.b)
    }
  }
  function quad(m,a,b,d,e,bri=1,w=1,h=1,u=0,v=0,horizontal=false,shade=1){
    let data=batch(m),n=data.p.length/3
    const lower=bri<32?bri*shade:bri
    vert(data,...a,u,v,lower)
    vert(data,...b,u+(horizontal?0:w),v+(horizontal?w:0),lower)
    vert(data,...d,u+(horizontal?h:w),v+(horizontal?w:h),bri)
    vert(data,...e,u+(horizontal?h:0),v+(horizontal?0:h),bri)
    data.i.push(n,n+1,n+2,n,n+2,n+3)
  }
  function box(m,x,y,z,w,h,d,s=1) {
    let a=x-w/2,b=x+w/2,i=y-h/2,j=y+h/2,k=z-d/2,l=z+d/2
    const A=[a,i,k], B=[b,i,k], C=[b,i,l], D=[a,i,l], E=[a,j,k], F=[b,j,k], G=[b,j,l], H=[a,j,l]
    const t=m==='stone'||m==='pave'||m==='paper'?1.49:(m==='mat'||m==='rope'?1:2.04)
    const u=r(),v=r(), dark=s>32?s:s*.73
    w/=t;d/=t;h/=t
    quad(m,D,C,G,H,s,w,h,u,v,w>h,.84)
    quad(m,B,A,E,F,s,w,h,u,v,w>h,.84)
    quad(m,A,D,H,E,s,d,h,u,v,d>h,.81)
    quad(m,C,B,F,G,s,d,h,u,v,d>h,.81)
    quad(m,H,G,F,E,s,w,d,u,v,w>d)
    quad(m,A,B,C,D,dark,w,d,u,v,w>d)
  }
  // A turned profile, rows are [height, radius, brightness]. Smooth edges
  // within each band, hard normals at the molding shoulders.
  function turn(m,x,y,z,profile,n=12,s=1,ratio=1,angle=0) {
    if(ctx.software&&n>5)n=max(5,Math.ceil(n*.6))
    const data=batch(m),u=r(),v=r(),unit=m==='rope'?.28:m==='stone'?.94:1.3
    for(let i=1;i<profile.length;i++){
      const [a,ra,ca=1]=profile[i-1], [b,rb,cb=1]=profile[i]
      const k=data.p.length/3
      for(let j=0;j<=n;j++) {
        const t=tau*j/n+angle, vx=sin(t),vz=cos(t)*ratio
        const U=u+(j/n)*tau*max(ra,rb)/unit
        vert(data,x+ra*vx,y+a,z+ra*vz,U,v+a/unit,s<32?s*ca:s)
        vert(data,x+rb*vx,y+b,z+rb*vz,U,v+b/unit,s<32?s*cb:s)
        const p=k+j*2
        if(j<n){
          if(ra)data.i.push(p,p+2,p+3)
          if(rb)data.i.push(p,p+3,p+1)
        }
      }
    }
  }
  function rod(m,x,y,z,h,a,b=a,n=10,s=1) {
    turn(m,x,y,z,[[0,0],[0,a,.81],[h,b],[h,0]],n,s)
  }
  function beam(m,a,b,w,h=w,s=1,n=0) {
    const dir=v3(...b).sub(v3(...a)),l=dir.length(),save=matrix.clone()
    const orient=new T.Quaternion().setFromUnitVectors(v3(0,1,0),dir.normalize())
    matrix.multiply(new T.Matrix4().makeRotationFromQuaternion(orient).setPosition(...a))
    if(n) rod(m,0,0,0,l,w,h,n,s)
    else box(m,0,l/2,0,w,l,h,s)
    matrix.copy(save)
  }
  // Tapered chamfered flags. The damaged corners differ per piece.
  function flag(m,x,y,z,w,d,h,s=1,bevel=.022,chip=.076) {
    const u=r(),v=r(),a=w/2,b=d/2
    let perimeter=[[-a,-b+r(0,chip)],[-a,b-r(0,chip)],[-a+r(0,chip),b],
      [a-r(0,chip),b],[a,b-r(0,chip)],[a,-b+r(0,chip)],
      [a-r(0,chip),-b],[-a+r(0,chip),-b]]
    const data=batch(m),start=data.p.length/3,L=[],H=[],M=[]
    for(const [i,j] of perimeter){
      const f=i*(1-bevel/a),g=j*(1-bevel/b)
      vert(data,x+f,y,z+g,u+f/1.31,v+g/1.31,s)
      H.push([x+f,y,z+g])
      M.push([x+i,y-bevel*r(.7,1.5),z+j])
      L.push([x+i,y-h,z+j])
    }
    for(let i=1;i<7;i++)data.i.push(start,start+i,start+i+1)
    for(let i=0;i<8;i++){
      const j=(i+1)%8
      const len=Math.hypot(L[i][0]-L[j][0],L[i][2]-L[j][2])
      quad(m,L[i],L[j],M[j],M[i],s,len,h,u,v,false,.34)
      quad(m,M[i],M[j],H[j],H[i],s,len,bevel,u,v)
    }
  }
  // Calligraphy, gold seals and threadbare silk, painted into small local atlases.
  function sign(text,x,y,z,w,h,bg='#23201c',fg='#e1c289',seal=true,bend=0) {
    const key='ink'+text+bg+fg
    if(!finish[key]){
      const el=document.createElement('canvas'),g=el.getContext('2d')
      el.width=190;el.height=640
      const W=el.width,H=el.height
      g.fillStyle=bg;g.fillRect(0,0,W,H)
      g.lineWidth=3;g.strokeStyle=fg
      g.strokeRect(8,9,W-16,H-18)
      g.strokeRect(14,15,W-28,H-30)
      g.textAlign='center';g.textBaseline='middle'
      g.font='bold '+Math.floor(min(W*.7,H*.74/text.length))+'px "Noto Serif CJK JP", "Yu Mincho", serif'
      g.fillStyle=fg
      Array.from(text).forEach((t,i)=>g.fillText(t,W/2,(i+.55)*.73*H/text.length+.087*H))
      if(seal) {
        g.lineWidth=4;g.strokeStyle=g.fillStyle='#b52c19'
        g.strokeRect(W-79,H-95,48,53)
        g.font='bold 40px serif'
        g.fillText('印',W-55,H-66)
      }
      for(let i=0;i<4800;i++){
        g.fillStyle=r()<.5?'#150b0338':'#ccbf982a'
        g.fillRect(r(0,W),r(0,H),r(1,2),r(.7,6))
      }
      let map=new T.CanvasTexture(el)
      map.colorSpace=T.SRGBColorSpace
      map.anisotropy=4
      surface(key,null,0xffffff,.74,.02,0,{map,side:T.DoubleSide})
    }
    const N=bend?9:1
    function at(k,j) {
      const f=j/N
      return [x+k*w/2+bend*sin(f*7)*(1-f),y+h*(f-.5),z+bend*cos(f*12+k)*(1-f)]
    }
    for(let j=0;j<N;j++) quad(key,at(-1,j),at(1,j),at(1,j+1),at(-1,j+1),1,1,1/N,0,j/N)
  }
  const circle=document.createElement('canvas')
  circle.width=circle.height=96
  const g=circle.getContext('2d'),gradient=g.createRadialGradient(48,48,0,48,48,48)
  gradient.addColorStop(0,'#000000ef');gradient.addColorStop(.45,'#0000009e');gradient.addColorStop(1,'#00000000')
  g.fillStyle=gradient;g.fillRect(0,0,96,96)
  finish.contact=new T.MeshBasicMaterial({map:new T.CanvasTexture(circle),transparent:true,opacity:.84,depthWrite:false,color:0x000008,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
  function contact(x,y,z,w,d=w) {
    const a=w/2,b=d/2
    quad('contact',[x-a,y,z+b],[x+a,y,z+b],[x+a,y,z-b],[x-a,y,z-b])
  }
  function flush(label) {
    const group=new T.Group()
    group.name=label
    for(let [name,data] of mats){
      if(!data.p.length) continue
      const geo=new T.BufferGeometry()
      geo.setAttribute('position',new T.Float32BufferAttribute(data.p,3))
      geo.setAttribute('color',new T.Float32BufferAttribute(data.col,3))
      geo.setAttribute('uv',new T.Float32BufferAttribute(data.uv,2))
      geo.setIndex(data.i)
      geo.computeVertexNormals()
      geo.computeBoundingSphere()
      const mesh=new T.Mesh(geo,finish[name])
      mesh.name=label+' / '+name
      mesh.castShadow=!['shade','ember','contact','pool','pave'].includes(name)
      mesh.receiveShadow=name!=='contact'
      mesh.matrixAutoUpdate=false
      group.add(mesh)
    }
    mats.clear()
    ctx.scene.add(group)
    return group
  }
  // Rain sits in the hollows of the flags. Reflected lamp positions are
  // fixed in world space so the streaks track both camera height and orbit.
  if(ctx.chapter===1) finish.pave.onBeforeCompile = shader=>{
    const count=min(lamps.length,16)
    shader.uniforms.archLamp={value:lamps.slice(0,count)}
    shader.vertexShader='varying vec3 vArchW;\n'+shader.vertexShader
      .replace('#include <project_vertex>','#include <project_vertex>\n vArchW=(modelMatrix*vec4(transformed,1.)).xyz;')
    shader.fragmentShader='varying vec3 vArchW;\n uniform vec3 archLamp['+count+'];\n'+shader.fragmentShader
      .replace('#include <opaque_fragment>',`
        vec3 nStone=inverseTransformDirection(normal,viewMatrix);
        float puddle=smoothstep(.73,.99,nStone.y);
        vec3 nv=normalize(mix(vec3(0.,1.,0.),nStone,.24));
        vec3 incident=normalize(vArchW-cameraPosition);
        vec3 ray=reflect(incident,nv);
        float fresnel=pow(1.-clamp(dot(nv,-incident),0.,1.),3.);
        vec3 wet=vec3(.063,.112,.163)*fresnel*smoothstep(-.22,.43,ray.y);
        for(int i=0;i<${count};i++){
          vec3 L=archLamp[i]-vArchW;
          float d2=dot(L,L);
          float fade=1./(1.0+d2*.079);
          float c=max(0.,dot(normalize(L),ray));
          wet+=vec3(1.,.295,.067)*fade*(1.69*pow(c,184.)+.26*pow(c,41.));
        }
        outgoingLight+=puddle*wet;
        #include <opaque_fragment>`)
  }
  return {local,place,glow,quad,turn,rod,beam,box,flag,sign,contact,flush,r,block,software:ctx.software}
}

function traditions(job) {
  const {box,quad,turn,rod,flag,beam,sign,glow,local,place,contact,block,r}=job
  function streamers(x,y,z,scale=1) {
    local(x,y,z,r(-.23,.23),r(-.3,.3),r(-.18,.18),scale,()=>{
      let x0=0,y0=0,z0=0
      for(let j=0;j<5;j++){
        const x1=x0+[-.04,.082,-.072,.082,-.064][j],y1=y0-r(.072,.108),z1=r(-.024,.025)
        quad('paper',[x1-.051,y1,z1],[x1+.051,y1,z1],[x0+.051,y0,z0],[x0-.051,y0,z0],r(2.5,3.65),.08,.12,j/6,.31)
        x0=x1;y0=y1;z0=z1
      }
    })
  }
  function shimenawa(width,y,z,drop=.6,size=.08,qty=7) {
    const h=t=>y+drop*((2*t-1)**2-1)
    const frequency=width/(size*5.4),steps=Math.ceil(frequency)*(job.software?3:10)
    for(let l=0;l<(job.software?1:3);l++) {
      const arc=(i,k)=>{
        const t=i/steps, a=t*tau*frequency+l*tau/3,q=tau*k/5
        const radius=size*(.54+.46*sin(π*t))
        if(job.software)return [(t-.5)*width,h(t)+radius*sin(q),z+radius*cos(q)]
        return [(t-.5)*width,h(t)+radius*(.47*cos(a)+.56*sin(q)),z+radius*(.47*sin(a)+.56*cos(q))]
      }
      for(let i=0;i<steps;i++) {
        for(let k=0;k<5;k++) {
          quad('rope',arc(i,k),arc(i+1,k),arc(i+1,k+1),arc(i,k+1),1-l*.13,1/steps*width/.45,.174,i/steps*width/.45,k/5)
        }
      }
    }
    for(let j=1;j<=qty;j++){
      const t=j/(qty+1),x=(t-.5)*width,H=h(t),s=min(1.35,size*14)*r(.84,1.23)
      if(j%2===1) streamers(x,H,z+size*.46,s)
      else local(x,H,z,0,r(-.12,.12),0,s,()=>{
        turn('rope',0,0,0,[[-.51,0],[-.51,.102],[-.15,.04],[-.12,.067],[-.09,.052],[0,.035]],9,.84)
        rod('char',0,-.15,0,.035,.062,.061,8,.64)
        for(let k=0;k<6;k++) beam('rope',[0,-.16,0],[.096*cos(k),r(-.45,-.55),.096*sin(k)],.012,.024,r(.66,1.19))
      })
    }
  }
  function torii(x,y,z,scale=1,angle=0,broken=false) {
    local(x,y,z,angle,0,0,scale,()=>{
      for(const d of signs) {
        const px=2.46*d
        block(px,-.16,0,.88,.86,5.6)
        contact(px,.042,0,2.28,1.92)
        flag('stone',px,.16,0,1.05,1.05,.38,.7,.065)
        turn('stone',px,.14,0,[[0,.48],[.14,.45],[.18,.411],[.2,.31]],12,.65)
        local(px,.33,0,0,d*.035,0,1,()=>{
          rod('red',0,0,0,4.94,.349,.273,24,broken?.59:1.06)
          turn('tile',0,0,0,[[0,.392],[.1,.388],[.12,.36],[.89,.356],[.9,.374],[.935,.372],[.97,.338]],24,1.1)
          for(let j=0;j<2;j++) {
            rod('bronze',0,.14+j*.615,0,.044,.363,.363,24,.88)
          }
          for(let j=0;j<5;j++) rod('rope',0,3+j*.044,0,.05,.322,.324,21,r(.6,1.15))
          for(let k=0;k<7;k++) local(0,r(1.33,2.86),0,r(-π,π),r(-.115,.115),0,1,()=>{
            sign('奉納',0,0,.334,.083,.24,'#bca780','#3c3028',false)
          })
          turn('char',0,4.57,0,[[0,.299],[.05,.354],[.127,.36],[.17,.43],[.228,.465]],20,.86)
          rod('bronze',0,4.602,0,.029,.368,.37,20,.8)
        })
        box('char',2.71*d,4.035,0,.186,.167,.22,.68)
        box('char',1.85*d,4.035,0,.23,.167,.22,.68)
        for(let j=0;j<2;j++) local(d*3.548,3.78,0,0,0,0,1,()=>{
          box('char',0,0,0,.06,.455,.324)
          box('bronze',d*.034,0,0,.014,.334,.217)
        })
      }
      box('red',0,3.783,0,7.064,.425,.3,.94)
      box('red',0,4.44,0,.42,.96,.235,.87)
      const eaves=(w,y,d,h,m,offset,s)=>{
        const n=30
        const P=(i,j,k)=>[(i/n-.5)*w-k*offset*(i/n-.5),y+.395*(2*i/n-1)**4+k*h,j*d*(1+.083*k)]
        for(let i=0;i<n;i++){
          let a=P(i,1,0),b=P(i+1,1,0),c=P(i+1,1,1),d=P(i,1,1),e=P(i,-1,0),f=P(i+1,-1,0),g=P(i+1,-1,1),l=P(i,-1,1)
          quad(m,a,b,c,d,s,w/n/2,h/2,.2,i*w/n/2,true,.68)
          quad(m,f,e,l,g,s,w/n/2,h/2,.2,i*w/n/2,true,.68)
          quad(m,d,c,g,l,s,w/n/2,.38,.17,i*w/n/2,true)
          quad(m,e,f,b,a,s*.77,w/n/2,.38,.04,i*w/n/2,true)
          if(!i) quad(m,e,a,d,l,s)
          if(i===n-1) quad(m,b,f,g,c,s)
        }
      }
      eaves(8.28,4.99,.315,.285,'red',.14,.97)
      eaves(8.77,5.265,.427,.207,'tile',.176,.83)
      eaves(8.72,5.455,.459,.052,'char',-.01,.93)
      box('bronze',0,4.457,.205,.643,1.224,.102,.75)
      box('tile',0,4.457,.256,.569,1.156,.029)
      sign('水神宮',0,4.457,.273,.546,1.12,'#181817','#b48445',false)
      shimenawa(4.8,3.43,.323,.676,.111,7)
      if(broken) {
        for(let j=0;j<15;j++) streamers(r(-1.79,1.79),3.65,.162,r(1.3,2.3))
      }
    })
  }
  function toro(x,y,z,scale=1,lit=true) {
    local(x,y,z,r(-.73,.73),r(-.039,.039),0,scale,()=>{
      block(0,-.12,0,.51,.51,1.81)
      contact(0,.04,0,1.68,1.62)
      const b=r(.7,1.1)
      flag('stone',0,.138,0,.73,.716,.28,b,.033)
      turn('stone',0,.125,0,[[0,.324],[.076,.312],[.136,.229],[.172,.2],[.205,.198],[.244,.124],[.616,.104],[.667,.146],[.721,.141],[.783,.242],[.813,.322],[.896,.322],[.927,.247]],8,b)
      box('stone',0,1.05,0,.47,.054,.48,b*.83)
      const light=lit?'ember':'char'
      box(light,0,1.26,0,.295,.371,.295,lit?.84:.43)
      for(let d of signs) {
        for(let f of signs) box('stone',d*.184,1.26,f*.184,.075,.416,.075,b)
        for(let j=-1;j<=1;j++){
          box('char',d*.163,1.26,j*.077,.024,.408,.019)
          box('char',j*.077,1.26,d*.163,.019,.408,.024)
        }
      }
      turn('stone',0,1.452,0,[[0,.265],[.024,.39],[.006,.528],[.067,.5],[.082,.414],[.214,.186],[.288,.115],[.309,.076]],4,b,.994,π/4)
      turn('stone',0,1.745,0,[[0,.103],[.029,.127],[.064,.076],[.119,.12],[.17,.095],[.222,.035],[.273,0]],8,b)
      if(lit) glow(0,1.265,0,7.25,1.26)
    })
  }
  function chochin(x,y,z,scale=1,lit=true,hang=.33) {
    local(x,y,z,0,r(-.053,.053),0,scale,()=>{
      rod('char',0,.32,0,hang,.009,.012,6)
      turn(lit?'shade':'rope',0,0,0,[[-.281,.097],[-.25,.16],[-.172,.209],[0,.218],[.15,.208],[.251,.164],[.285,.1]],12,lit?1:.52)
      for(let j=0;j<=10;j++){
        const t=(j/10-.5)*.515,w=.22-.062*pow(abs(j/5-1),4)
        turn('char',0,t,0,[[0,w],[.006,w]],12,.89)
      }
      for(const k of signs) rod('char',0,k*.299-.03,0,.06,.119,.119,10,.92)
      if(lit) glow(0,0,0,3.65,.91*scale)
    })
  }
  function jizo(x,y,z,scale=1,a=0) {
    local(x,y,z,a,r(-.13,.13),0,scale,()=>{
      contact(0,.04,0,.98,.84)
      flag('stone',0,.12,0,.48,.49,.31,.75)
      turn('stone',0,.12,0,[[0,.19],[.095,.184],[.283,.16],[.39,.15],[.439,.129],[.483,.078],[.512,.043]],9,.92,.87)
      turn('stone',0,.526,0,[[0,.078],[.077,.125],[.17,.137],[.228,.112],[.256,.073],[.278,0]],12,.99,.92)
      for(const k of signs){
        beam('char',[k*.024,.675,.125],[k*.076,.687,.103],.007,.009,.92)
        beam('stone',[k*.132,.439,.053],[k*.029,.396,.166],.071,.048,.94,6)
        beam('stone',[k*.019,.386,.16],[k*.021,.478,.167],.034,.023,.88,6)
      }
      beam('stone',[0,.684,.113],[0,.636,.131],.018,.014,.99,7)
      turn('red',0,.41,0,[[0,.173],[.123,.142],[.155,.112]],10,.81)
      quad('cloth',[-.072,.293,.153],[.073,.293,.153],[.109,.477,.153],[-.108,.477,.153],0xbf3521)
    })
  }
  function roof(x,y,z,w,d,h,ornate=true) {
    place(x,y,z,0,()=>{
      const X=w*.5,Z=d*.5
      const curve=t=>h*(t*.648+t*t*.352)
      for(const side of signs) place(0,0,0,side===1?0:π,()=>{
        const steps=ornate?5:2,N=Math.ceil(w/(ornate?.224:.37))
        const at=(i,j,offset=0)=>{
          const t=j/steps,u=i/N*2-1
          return [u*X*(1-.033*t),curve(t)+h*.204*u**6*(1-.7*t)+offset,Z*(1-t)]
        }
        for(let i=0;i<N;i++) {
          for(let j=0;j<steps;j++){
            const a=at(i,j),b=at(i+1,j),c=at(i+1,j+1),d=at(i,j+1)
            quad('tile',a,b,c,d,r(.65,1),.12,.39,i*.12,j*.39)
            const A=at(i,j,-.144),B=at(i+1,j,-.144),C=at(i+1,j+1,-.144),D=at(i,j+1,-.144)
            quad('char',B,A,D,C,.76,.124,.37)
            if(i===0) quad('char',D,A,a,d,.89)
            if(i===N-1) quad('char',B,C,c,b,.89)
            if(j===0) quad('char',A,B,b,a,1,.164,.09,.12,i*.164,true)
            if(ornate) {
              const along=(k,o,t)=>{const p=at(i,k,o);p[0]+=t;return p}
              const L=along(j,0,-.049),M=along(j,.053,0),R=along(j,0,.049),L1=along(j+1,0,-.049),M1=along(j+1,.053,0),R1=along(j+1,0,.049)
              quad('tile',L,M,M1,L1,1,.1,.25)
              quad('tile',M,R,R1,M1,1,.1,.25)
            }
          }
          if(ornate) {
            const edge=at(i,0,-.019)
            beam('tile',edge,[edge[0],edge[1],edge[2]+.078],.066,.066,r(.9,1.53),7)
            if(i%2===0) beam('oak',at(i,0,-.194),at(i,2,-.204),.094,.116,1)
          }
        }
        for(let j=0;j<steps;j++) beam('char',at(N,j,-.06),at(N,j+1,-.06),.187,.266)
      })
      box('tile',0,h+.068,0,w*.966,.154,.292,1.04)
      beam('tile',[-X,h+.151,0],[X,h+.151,0],.094,.094,1.2,10)
      if(ornate) for(let side of signs){
        turn('bronze',X*side,h+.095,0,[[0,.166],[.15,.103],[.197,.149],[.33,.046],[.4,0]],7,.76)
      }
    })
  }
  return {streamers,shimenawa,torii,toro,chochin,jizo,roof}
}

function mountain(ctx,job,sacred) {
  const {box,quad,turn,rod,flag,beam,sign,glow,local,place,contact,block,flush,r}=job
  const {torii,toro,chochin,roof,jizo,shimenawa}=sacred
  const ground=z=>ctx.ground(0,z)
  function stones(z0,z1,walk,stair=false) {
    const n=stair?16:Math.round((z0-z1)/.713)
    const step=(z0-z1)/n
    for(let i=0;i<n;i++){
      const z=z0-(i+.5)*step,y=ground(z)+.039
      const len=stair?3:Math.floor(r(3,6)),w=walk+r(-.08,.11)
      let left=-w*.5
      for(let j=0;j<len;j++){
        const right=j===len-1?w*.5:((j+1)/len-.5)*w+r(-.194,.194)
        local((left+right)/2,y,z,r(-.017,.017),r(-.021,.021),r(-.033,.033),1,()=>{
          flag('pave',0,r(-.013,.018),0,right-left-.018,step-.008,stair?.24:.185,r(.68,1.45),r(.013,.029),r(.04,.17))
        })
        left=right
      }
      if(stair) for(let d of signs) flag('stone',d*(walk*.5+.133),y+.119,z,.295,.503,.318,r(.63,.94),.027)
    }
  }
  stones(15,-8.5,3.23)
  stones(-8.5,-16.5,3.66,true)
  stones(-16.5,-34,3.34)
  // Windblown maple leaves caught in the seams.
  for(let j=0;j<44;j++){
    const cx=(r()<.5?-1:1)*r(1.02,1.84),cz=r(-31,11)
    for(let i=0;i<r(7,23);i++){
      const x=cx+r(-.65,.65),z=cz+r(-.67,.67)
      if(z>=-16.5&&z<-8&&abs(x)>1.81)continue
      local(x,ground(z)+r(.059,.073),z,r(0,tau),r(-.22,.22),r(-.26,.26),r(.62,1.51),()=>{
        const dye=[0xab3823,0x7a2517,0x9d3519,0xd4813a,0x5f4821][Math.floor(r(0,5))]
        for(let d of signs) quad('cloth',[0,0,.041],[d*.043,.007,.022],[d*.024,.008,-.021],[0,.012,-.056],dye,.04,.04)
      })
    }
  }
  flush('Wet flagstones')
  torii(0,0,2.5,1)
  torii(0,2.4,-18.35,.871,.011)
  for(let d of signs){
    for(const z of [6.75,-1,-6.89,-12.27,-16.86,-23.3,-30.36]) toro(d*(z===-12.27?2.37:2.205),ground(z),z+r(-.17,.17),r(.821,1.021),!(z===-1&&d===1)&&!(z===-23.3&&d===-1))
    for(let i=0;i<5;i++){
      const z=-8.094-i*2,h=ground(z)+.073
      const x=2.051*d
      if(i!==2) {
        flag('stone',x,h+.143,z,.326,.329,.37,.84)
        box('red',x,h+.563,z,.167,1.107,.167,.73)
        turn('bronze',x,h+1.1,z,[[0,.135],[.068,.127],[.11,.078],[.176,.114],[.235,.074],[.28,0]],9,.76)
      }
      if(i<4) for(const offset of [.878,.392]) beam('red',[x,h+offset,z],[x,h+offset+.6,z-2],.104,.092,.78)
    }
    for(const z of [-5.84,-18.88,-26.569]){
      local(3.018*d,ground(z),z,-d*r(.16,.72),d*r(-.047,.05),r(-.05,.05),r(.88,1.029),()=>{
        flag('stone',0,.11,0,.414,.427,.31,.75)
        rod('char',0,0,0,3.18,.043,.023,7,1.57)
        beam('oak',[-.083,2.964,0],[.741,2.964,0],.017,.014,1,7)
        for(let j=0;j<4;j++)box('bronze',.036+j*.158,2.927,0,.037,.082,.02,.93)
        sign('奉納水神宮',.351,1.8,0,.537,2.213,'#71251c','#d3bc82',false,.084)
      })
    }
    for(let i=0;i<8;i++){
      const z=(i<=3?-1.48-i*.64:-24.02-(i-4)*.76)
      jizo(d*r(2.602,2.88),ground(z),z,r(.566,.96),-d*r(.57,1.53))
    }
  }
  flush('Gates and offerings')
  place(-4.68,0,-4,1.18,()=>{
    block(0,-.14,0,3.02,.84,2.7)
    for(let d of signs) {
      box('oak',d*1.31,1.076,0,.142,2.51,.138)
      flag('stone',d*1.31,.21,0,.436,.452,.44,.91)
    }
    for(let j=0;j<4;j++) {
      const Y=.948+.312*j
      box('oak',0,Y,0,2.72,.146,.086,.78)
      beam('rope',[-1.21,Y+.036,.085],[1.21,Y+.036,.085],.012,.011,.87,6)
      for(let i=0;i<10;i++) if(r()>.18) {
        local((i-4.5)*.234,Y-.11,.123,r(-.4,.4),r(-.34,.34),0,r(.88,1.08),()=>{
          for(let d of signs) beam('red',[0,.163,0],[d*.064,.057,0],.005,.007,1.23)
          box('oak',0,0,0,.199,.122,.021,r(1.35,2.08))
          for(let j=0;j<6;j++)box('char',r(-.077,.077),r(-.022,.024),.011,.005,r(.01,.059),.002,.61)
        })
      }
    }
    roof(0,2.395,0,3.33,1.04,.46,false)
    chochin(-1.467,1.71,.209,.69,false,.675)
    chochin(1.467,1.74,.212,.65,true,.684)
  })
  place(4.68,2.4,-21,-1.186,()=>{
    block(0,-.13,0,2.82,1.94,2.8)
    for(let d of signs)for(let j of signs) {
      flag('stone',d*1.173,.24,j*.746,.396,.392,.384,.87)
      box('oak',d*1.173,1.342,j*.746,.154,2.629,.154,.867)
    }
    box('oak',0,2.464,0,2.94,.147,1.831,.8)
    roof(0,2.731,0,3.47,2.9,1.036)
    for(let i of signs){
      box('stone',0,.49,i*.393,1.731,.628,.147)
      box('stone',i*.8,.49,0,.171,.628,.662)
    }
    box('pool',0,.76,0,1.5,.025,.656)
    for(let d of signs) rod('oak',.71*d,.79,-.286,.322,.041,.035,9,.826)
    beam('oak',[-.83,1.07,-.276],[.83,1.07,-.276],.047,.041,.88,8)
    for(let i=0;i<4;i++){
      const x=i*.31-.484
      beam('rope',[x,.807,.597],[x,1.135,-.382],.013,.016,.89,6)
      rod('rope',x,.836,.321,.086,.065,.075,12,1.13)
    }
    shimenawa(2.45,2.412,.884,.18,.046,5)
    chochin(-1.382,1.889,.63,.84,true)
  })
  flush('Votive wall and purification font')
  place(0,2.4,-34.73,0,()=>hall(job,sacred))
  flush('The rain sanctuary')
}

function hall(job,sacred) {
  const {box,beam,flag,rod,turn,sign,contact,block,glow}=job
  const {roof,chochin,shimenawa}=sacred
  block(0,-1,-.38,11,4.75,7)
  for(let j=0;j<3;j++) flag('stone',0,.17*(j+1),1.98-j*.394,4.069,.428,.287,1,.025)
  box('stone',0,.241,-.9,10.07,.51,3.98,.59)
  for(let i=0;i<12;i++) box('oak',0,.529,.931-i*.321,10.129,.129,.314,.88)
  for(let d of signs) {
    for(let i=0;i<3;i++) {
      const x=d*(1.761+i*1.453)
      box('red',x,2.163,.812,.242,3.357,.242,.86)
      box('tile',x,.781,.812,.298,.486,.296,.98)
      for(let j=0;j<3;j++) box('red',x,3.419+j*.157,.826,.491+j*.188,.122,.467+j*.169,.86)
      box('bronze',x,3.279,.826,.259,.091,.275,1.24)
      box('char',x,2.128,-2.49,.291,3.298,.293)
    }
    box('paper',d*3.092,2.01,-.761,3.322,2.847,.065,.919)
    for(let j=0;j<18;j++) box('char',d*(1.614+j*.183),2.02,-.706,.064,2.85,.076)
    for(let j=0;j<4;j++) box('red',d*3.141,.997+j*.717,-.646,3.256,.084,.128,.76)
    box('char',d*4.791,2.063,-1.313,.214,3.211,4.117)
    box('oak',d*.798,1.97,-.646,1.578,2.768,.164,.766)
    for(let j=0;j<10;j++) box('char',d*(.13+j*.154),2.265,-.537,.041,2.017,.038,.98)
    for(let j=0;j<3;j++) box('red',d*.793,.882+j*1.059,-.492,1.602,.122,.15,.68)
    box('red',d*1.545,2.011,-.43,.191,3.241,.176,.88)
    box('char',d*.072,1.968,-.515,.116,2.759,.103,.99)
    beam('bronze',[d*.315,1.747,-.391],[d*.315,1.747,-.487],.126,.138,1.3,12)
    for(let i=0;i<9;i++)box('red',d*(2.008+i*.319),.946,1.048,.056,.721,.067,.96)
    for(let i=0;i<2;i++) box('red',d*3.346,.77+i*.533,1.052,2.87,.113,.123,.79)
    chochin(1.351*d,2.797,1.214,1.172,true,.45)
    chochin(3.962*d,2.717,.963,.891,d===1,.563)
    sign('雨乞大祭',d*1.759,2.117,.936,.193,.942,'#c3bca9','#31251e')
  }
  box('char',0,3.756,-.69,9.791,.324,3.851)
  box('red',0,3.884,1.304,10.712,.311,.242,.93)
  roof(0,4.093,-.649,12.173,5.876,2.049)
  roof(0,3.806,1.284,4.916,2.51,.943)
  shimenawa(3.637,3.351,1.066,.404,.068,5)
  sign('水神宮',0,3.627,1.439,.349,.812)
}

export function makeArchitecture(ctx) {
  const job=carpenter(ctx), sacred=traditions(job)
  if(ctx.chapter===1) mountain(ctx,job,sacred)
  if(ctx.chapter===2) ryokan(ctx,job,sacred)
  if(ctx.chapter===3) village(ctx,job,sacred)
  if(ctx.chapter===4) cavern(ctx,job,sacred)
}

// A sukiya room is assembled by bay. Slivers of torn washi hang from the
// lattice, letting corridor light and silhouettes through the broken panes.
function shoji(job,x,y,z,w,h,weather=.12,glow=false) {
  const {box,quad,r}=job
  const nx=Math.ceil(w/.229),ny=Math.ceil(h/.299),dx=w/nx,dy=h/ny
  const m=glow?'shade':'paper',brightness=glow?.55:r(1.03,1.96)
  for(let i=0;i<=nx;i++) box('char',x-w/2+i*dx,y+h/2,z,.017,h,.038,1.68)
  for(let j=0;j<=ny;j++) box('char',x,y+j*dy,z,w,.017,.039,1.78)
  const cx=r(0,nx),cy=r(1,ny-1)
  for(let i=0;i<nx;i++) for(let j=0;j<ny;j++) {
    const a=x-w/2+i*dx,b=y+j*dy,bri=brightness*r(.86,1.1)
    const damage=weather/(1+.48*((i-cx)**2+(j-cy)**2))
    if(r()<damage) {
      const peak=dx*r(.25,.76)
      quad(m,[a,b,z],[a+dx,b,z],[a+peak,b+dy*r(.18,.66),z+r(-.06,.06)],[a,b+dy*.45,z],bri,.09,.091,r(),r())
      quad(m,[a+peak,b+dy*r(.46,.83),z+r(-.104,.104)],[a+dx,b+dy*.44,z],[a+dx,b+dy,z],[a,b+dy,z],bri,.086,.139,r(),r())
    } else quad(m,[a,b,z],[a+dx,b,z],[a+dx,b+dy,z],[a,b+dy,z],bri,.111,.157,i*.111,j*.157,false,.92)
  }
  for(let k of signs){
    box('oak',x+k*w/2,y+h/2,z,.068,h+.057,.068,.92)
    box('oak',x,y+h/2+k*h/2,z,w,.068,.069,.86)
  }
}

function household(job){
  const {box,turn,rod,beam,place,local,contact,block,glow,r,quad}=job
  function vessel(x,y,z,s,wild=false) {
    local(x,y,z,r(-.06,.06),0,0,s,()=>{
      const m=wild?'tile':'paper'
      turn(m,0,0,0,[[0,.119],[.044,.134],[.139,.183],[.227,.168],[.292,.097],[.32,.06],[.411,.062],[.434,.079],[.458,.083],[.458,.055],[.352,.044]],12,1.81)
      for(let i=0;i<2;i++) rod('bronze',0,.135+i*.009,0,.009,.184,.184,12,1.54)
      contact(0,.005,0,.44)
      if(wild) for(let i=0;i<7;i++){
        const tip=[r(-.407,.411),r(.605,1.369),r(-.283,.275)]
        beam('oak',[0,.382,0],tip,.011,.006,.846,5)
        for(let j=0;j<7;j++){
          const t=r(.61,1),x=tip[0]*t,y=.382+(tip[1]-.382)*t,z=tip[2]*t
          const dx=r(-.148,.128),dz=r(-.104,.126)
          quad('cloth',[x,y,z],[x+dx*.67,y+.02,z+dz*.51],[x+dx,y+r(-.12,.023),z+dz],[x+dx*.479,y-.019,z+dz*.672],r()<.33?0xb44a25:0x856630,.08,.08)
        }
      }
    })
  }
  function candle(x,y,z,s=1,lit=true) {
    local(x,y,z,0,0,0,s,()=>{
      turn('bronze',0,0,0,[[0,.087],[.024,.074],[.097,.018],[.135,.023],[.154,.083],[.168,.097],[.178,0]],9,1.8)
      const h=r(.095,.232)
      rod('paper',0,.17,0,h,.029,.025,8,2.14)
      if(lit)turn('ember',0,.17+h,0,[[0,.006],[.025,.016],[.078,0]],7)
    })
  }
  function cushion(x,y,z,w,d,s,tint) {
    place(x,y,z,r(-.21,.19),()=>{
      const h=s*.137
      contact(0,.009,0,w*1.493,d*1.41)
      const at=(i,j,o=0)=>[(i/5-.5)*(w+o),h*(.724+.265*sin(i/5*π)+.316*sin(j/5*π)-.348*pow(sin(i/5*π)*sin(j/5*π),2))-o,(j/5-.5)*(d+o)]
      for(let i=0;i<5;i++) for(let j=0;j<5;j++){
        quad('cloth',at(i,j+1),at(i+1,j+1),at(i+1,j),at(i,j),tint||0x264056,.105,.105,i*.105,j*.105)
      }
      box('cloth',0,h*.337,0,w,h*.646,d,tint||0x31475a)
      for(let k of signs) {
        const i=k===-1?0:5
        for(let j=0;j<5;j++){
          const a=at(i,j),b=at(i,j+1),c=at(j,i),e=at(j+1,i)
          const down=p=>[p[0],h*.626,p[2]]
          quad('cloth',a,b,down(b),down(a),tint||0x31475a,.076,.047)
          quad('cloth',c,e,down(e),down(c),tint||0x31475a,.076,.047)
        }
        box('bronze',k*w*.502,h*.586,0,.008,.008,d,.88)
      }
    })
  }
  function paper(x,y,z,s=1) {
    local(x,y,z,r(-π,π),0,0,s,()=>{
      box('paper',0,.004,0,.224,.005,.331,r(1.36,2.16))
      for(let i=0;i<8;i++) {
        const length=r(.091,.269)
        box('char',.076-.022*i,.007,(-.265+length)*.5,.006,.001,length,2.04)
      }
      box('red',-.084,.007,.124,.029,.002,.029)
    })
  }
  function desk(x,z,a=0,w=1.72,d=.892) {
    place(x,0,z,a,()=>{
      block(0,0,0,w,d,.536)
      contact(0,.023,0,w*1.768,d*1.981)
      for(let i of signs)for(let j of signs) {
        box('char',i*(w*.5-.13),.171,j*(d*.5-.11),.093,.342,.093)
        box('bronze',i*(w*.5-.13),.054,j*(d*.5-.11),.099,.062,.101,.97)
      }
      box('char',0,.258,0,w-.17,.127,d-.124,.76)
      box('oak',0,.351,0,w,.081,d,.69)
      box('char',0,.397,0,w+.023,.023,d+.021,1.27)
      for(let i=0;i<3;i++) paper(w*r(-.23,.23),.411+i*.009,d*r(-.214,.214),r(.84,1.13))
      turn('red',-w*.311,.413,-.076,[[0,.062],[.032,.093],[.078,.113],[.079,.093],[.02,.038]],12,.86)
      vessel(.31*w,.41,-.063,.547)
      candle(-w*.368,.41,.219,.79)
    })
  }
  function drawers(x,z,a=0,s=1) {
    local(x,0,z,a,0,0,s,()=>{
      block(0,.01,0,1.61,.83,1.202)
      contact(0,.027,0,2.45,1.28)
      box('char',0,.592,0,1.563,1.158,.583,1.1)
      for(let i=0;i<3;i++) for(let d of signs){
        const z=r()<.28?r(.401,.527):.314
        box('oak',.379*d,.237+i*.337,z,.724,.302,.131,r(.62,1.016))
        box('tile',.379*d,.257+i*.337,z+.071,.223,.11,.021,1.147)
        for(let j of signs) box('bronze',.379*d+.071*j,.261+i*.337,z+.088,.032,.031,.089,1.161)
        box('bronze',.379*d,.253+i*.337,z+.133,.181,.019,.027,1.46)
      }
      box('oak',0,1.177,0,1.641,.069,.716,.816)
      box('char',0,.051,0,1.628,.117,.739,1.281)
      for(let t of signs)box('bronze',.783*t,.585,.299,.029,1.087,.023,.748)
      vessel(.403,1.213,.035,.831,true)
      for(let i=0;i<4;i++)place(-.421,1.23+i*.047,0,r(-.15,.1),()=>{
        box('cloth',0,0,0,.266,.045,.304,[0x80694b,0x3b3c42,0x695242,0x7d472e][i])
        box('paper',0,0,.151,.237,.033,.009,1.229)
      })
    })
  }
  return {desk,cushion,candle,vessel,paper,drawers}
}

function ryokan(ctx,job,sacred){
  const {box,quad,turn,rod,flag,beam,sign,glow,local,place,contact,block,flush,r}=job
  const {chochin,shimenawa}=sacred
  const {desk,cushion,candle,vessel,paper,drawers}=household(job)
  // Engawa and timber ceiling, with slightly uneven and cupped boards.
  box('char',0,-.138,-9,16.4,.2,44.67,.393)
  for(let j=0;j<172;j++){
    const z=13.47-j*.261
    local(0,-.052,z,0,0,r(-.039,.038),1,()=>{
      box('oak',0,0,0,3.176,.097,.25,r(.56,1.19))
    })
    if(j%3===1) for(let d of signs)rod('tile',1.129*d,-.016,z,.016,.011,.012,5,.77)
  }
  box('char',0,3.291,-9,16.667,.181,44.853,.27)
  for(let i=0;i<40;i++) box('char',i*.413-8.02,3.139,-9,.399,.192,44.8,r(.54,1.61))
  for(let j=0;j<16;j++){
    const z=12-j*3
    box('char',0,2.991,z,16,.221,.229,1.14)
    box('oak',0,2.779,z,3.181,.219,.164,.71)
    if([3,-9,-21].includes(z))continue
    for(let d of signs) {
      box('oak',d*1.477,1.444,z,.193,2.958,.212,.804)
      box('char',d*1.457,.143,z,.258,.317,.253,1.24)
      beam('char',[d*1.488,2.339,z],[d*1.004,2.807,z],.109,.106,1.017)
    }
  }
  for(let d of signs){
    box('char',d*1.378,2.746,-9,.113,.139,44.71,1.298)
    box('char',d*1.367,2.619,-9,.062,.071,44.69,1.142)
    box('char',d*1.461,2.503,-9,.114,.289,44.6,1.53)
    box('char',d*1.397,2.336,-9,.127,.109,44.61,.957)
    box('char',d*1.367,-.012,-9,.232,.038,44.57,.747)
    box('char',d*1.418,.006,-9,.023,.014,44.57,1.291)
    box('oak',d*1.337,.006,-9,.021,.014,44.57,1.114)
  }
  for(const z of [13.299,-31.181]) {
    block(0,-.255,z,16.6,.337,4)
    box('paper',0,1.497,z,16.11,3.23,.218,.854)
    place(0,0,z+(z>0?-.167:.167),z>0?π:0,()=>{
      for(let d of signs){
        box('oak',d*.638,1.35,0,1.259,2.69,.127,.906)
        for(let k=0;k<3;k++)box('char',d*.637,.31+k*1.013,.074,1.247,.119,.071,1.128)
        for(let k=0;k<7;k++) box('char',d*(.09+k*.159),1.311,.078,.04,1.899,.051,1.17)
        beam('bronze',[d*.119,1.021,.106],[d*.119,1.021,.177],.056,.067,.921,9)
      }
      if(z<0) shimenawa(2.7,2.342,.176,.5,.041,5)
    })
  }
  for(let d of signs) for(let s of signs) {
    const z=-9+s*20.137
    block(4.831*d,-.016,z,6.671,4.28,3.1)
    place(1.501*d,0,z,-d*π/2,()=>{
      box('oak',0,.317,0,4.168,.654,.12,.86)
      box('paper',0,1.523,0,4.168,1.817,.1,1.419)
      for(let j=0;j<15;j++)box('char',-2+j*.285,.315,.074,.033,.652,.019,1.17)
      for(let k=0;k<3;k++)box('char',0,.119+k*.553,.092,4.2,.058,.057,1.19)
      sign(z>0?'湯之宿':'入浴心得',.642,1.587,.079,.324,1.109,'#bfb192','#201c1c')
      chochin(-1.472,1.756,.193,.72,(s*d)===1,.613)
      if(z>0&&d===-1) {
        vessel(-1.249,.015,.348,1.291,true)
        contact(-1.219,.009,.355,.793)
      }
    })
  }
  for(let i=0;i<43;i++) {
    if(r()<.6)paper(r(-1.271,1.217),.003,-21+r(-3.067,5.629),r(.43,.86))
    else place((r()<.5?1:-1)*r(.836,1.286),.016,r(-26,10),r(-.493,.495),()=>box('oak',0,0,0,.019,.027,r(.155,1.042),.806))
  }
  flush('Corridor of the inn')
  for(let room=0;room<3;room++){
    const z=3-room*12
    for(const side of signs)place(1.51*side,0,z,-side*π/2,()=>{
      const id=room*2+(side===1?1:0)
      const titles=['萩之間','梅之間','月見湯','女湯','水無月','神樂殿']
      // Individual side halls extend from the shared corridor. Keep the
      // door centre and the line to the middle of each room unobstructed.
      for(const d of signs) {
        block(d*3.616,-.08,0,4.783,.21,3.188)
        block(d*5.957,-.08,-3.293,.137,6.52,3.176)
        box('paper',d*5.955,1.434,-3.273,.071,3.282,6.614,.92)
        for(let j=0;j<4;j++)box('oak',d*5.894,1.496,-.151-j*2.074,.159,3.103,.159,.711)
        for(let j=0;j<3;j++)box('char',d*5.886,.207+j*1.113,-3.281,.174,.113,6.46,1.107)
        for(let j=0;j<4;j++) {
          const X=d*(1.832+j*1.161)
          box('oak',X,.222,0,1.158,.476,.088,r(.71,1))
          shoji(job,X,.435,0,1.155,1.872,r(.077,.783))
          box('char',X-d*.539,1.138,.048,.027,.188,.056,.483)
        }
        box('char',d*1.197,1.206,.016,.127,2.427,.168,1.19)
        box('char',d*3.61,2.365,0,4.811,.129,.245,1.65)
      }
      sign(titles[id],1.44,1.683,.107,.232,.744,'#512619','#eed4a2',false)
      box('char',1.44,1.683,.076,.263,.794,.06,1.543)
      if(id%2===0) {
        chochin(-1.439,1.833,.28,.737,true,.446)
        beam('char',[-1.439,2.378,0],[-1.439,2.378,.356],.037,.045)
      }
      for(let j=0;j<8;j++){
        const x=-5.23+j*1.494
        box('oak',x,2.937,-3.261,.119,.192,6.56,.757)
        box('oak',x,1.497,-6.457,.14,3.141,.151,.68)
        box('oak',x,.425,-6.5,1.512,.91,.117,.618)
        shoji(job,x,.91,-6.5,1.481,1.611,r(.67,1.65))
        box('oak',x,2.831,-6.5,1.514,.61,.131,.75)
      }
      block(0,-.08,-6.498,12,.142,3.069)
      for(let i=0;i<6;i++) for(let j=0;j<7;j++){
        const x=(i-2.5)*1.949,z=-.487-j*.922
        if(id===2||id===3) {
          box('pave',x,-.044,z,1.94,.089,.908,r(.841,1.253))
        } else {
          box('mat',x,-.052,z,1.942,.121,.909,r(.591,1.079))
          for(let k of signs) box('cloth',x,.009,z+k*.426,1.944,.012,.057,0x24302c)
        }
      }
      for(let i=0;i<3;i++)box('char',0,2.974,-1.28-i*2.092,11.817,.215,.149,1.03)
      chochin(-.711,2.194,-3.994,.86,id!==4,.569)
      if(id===0||id===1||id===4) {
        drawers(id===0?-3.53:3.844,-5.921,0,1.012)
        const side=id===0?1:-1
        desk(3.259*side,-3.866,r(-.177,.27))
        for(let j=0;j<2;j++) cushion((2.802+j)*side,.012,-2.749,.679,.66,1)
        for(let j=0;j<8;j++)paper(side*r(1.519,3.91),r(.011,.024),r(-2.681,-.453),r(.543,1))
        if(id===1) {
          for(let j=0;j<2;j++){
            cushion(3.544,.009+j*.179,-3.256,1.422,2.054,1.391,0x938979)
            cushion(3.477,.341,-3.896,.549,.358,.706,0xd6ccac)
          }
        }
        if(id===4){
          sign('水底之夢',.632,1.561,-6.271,.611,2.109,'#a48f6b','#28211f')
          for(let k=0;k<27;k++)paper(r(-2.6,2.6),r(.011,.038),r(-5.473,-2.961))
          vessel(.473,.011,-5.716,1.114,true)
        }
      }
      if(id===2||id===3) {
        for(let d of signs){
          const bx=d*3.874
          block(bx,0,-3.713,2.59,3.998,.816)
          box('pool',bx,.476,-3.713,2.35,.052,3.731)
          for(let k of signs) {
            for(let i=0;i<4;i++)flag('stone',bx+1.164*k,.613,-2.226-i*.989,.309,.986,.637,r(.631,1.093))
            flag('stone',bx,.613,-3.713+1.843*k,2.096,.313,.64,.88)
            beam('oak',[bx+.7*k,.581,-5.479],[bx+.7*k,1.19,-5.479],.061,.059,1,9)
          }
          beam('oak',[bx,1.064,-5.938],[bx,.881,-4.916],.068,.086,1,9)
          rod('oak',bx,.021,-1.146,.259,.163,.229,11,1.327)
          rod('char',bx,.278,-1.146,.005,.211,.211,11,.151)
          for(let j=0;j<2;j++)rod('tile',bx,.044+j*.161,-1.146,.018,.175+j*.044,.176+j*.044,11)
          if(d===1)glow(4.71,1.89,-5.82,3.452,.822,0x81add7)
        }
      }
      if(id===5){
        box('char',0,.484,-5.728,3.482,.97,1.202,1.121)
        block(0,0,-5.728,3.481,1.201,1.03)
        for(let d of signs) {
          vessel(1.29*d,.978,-5.78,1.12,true)
          candle(.729*d,.98,-5.377,1.301)
          glow(.729*d,1.377,-5.377,1.926,.462)
        }
        sign('水神宮',0,1.902,-5.913,.279,1.023)
        shimenawa(4.616,2.671,-5.057,.374,.061,7)
        for(let i=0;i<6;i++) cushion((i%3-1)*1.027,.011,-4.271+Math.floor(i/3)*1.028,.629,.587,1,0x693731)
      }
    })
    flush('Guest rooms '+(room+1))
    // Papers slide on separate tracks. Torn sheets admit a sliver of corridor light.
    for(const side of signs){
      const x=1.58*side,panels=[]
      for(const hand of signs){
        place(x,0,z,-side*π/2,()=>{
          shoji(job,.559*hand,.028,-.044*hand,1.116,2.284,.25)
          box('char',.119*hand,1.19,.022, .037,.281,.02,.93)
          box('oak',.56*hand,.16,.006,1.097,.284,.071,.74)
        })
        panels.push(flush('Sliding panels '+room+' '+side+' '+hand))
      }
      let slide=0,opened=false
      ctx.animate((t,dt,p,g)=>{
        if(!p)return
        const dist=Math.hypot(x-p.x,z-p.z)
        const open=dist<2.08 && (side*p.x>.08 || Math.abs(p.z-z)<.77)
        if(open&&!opened){
          g?.sound?.play('door',{x,y:1,z})
          if(g&&side*p.x>.13)g.interact=.89
        }
        opened=open
        slide+=((open?1:0)-slide)*(1-Math.exp(-dt*(open?7:2.2)))
        panels[0].position.z=-side*slide*1.07
        panels[1].position.z=side*slide*1.07
        for(const panel of panels)panel.visible=dist<16
      })
    }
  }
}

function village(ctx,job,sacred) {
  const {box,quad,turn,rod,flag,beam,sign,glow,local,place,contact,block,flush,r}=job
  const {chochin,roof,shimenawa,toro}=sacred
  const {candle,vessel}=household(job)
  function house(x,y,z,a,roll,tilt,s,kind) {
    local(x,y,z,a,roll,tilt,s,()=>{
      // Floor has collapsed, with shutter boards at the old waterline.
      block(0,-.5,0,6.59,4.52,5.4)
      box('char',0,1.344,-.133,6.589,3.55,3.932,.374)
      box('stone',0,.081,.034,6.823,1.126,4.384,.68)
      for(let i=0;i<6;i++) {
        const x=-2.584+i*1.033
        if(i===3||i===2) {
          box('oak',x,1.629,1.98,.988,2.229,.123,.687)
          for(let k=0;k<7;k++) box('char',x-.401+k*.132,1.621,2.061,.047,2.241,.047,.919)
          for(let k=0;k<4;k++) box('oak',x,.708+k*.638,2.113,1.017,.079,.064,.587)
        } else if(kind!==2) {
          box('oak',x,.956,1.918,1.013,.836,.227,.79)
          shoji(job,x,1.36,2.041,1.026,1.281,r(.337,1.914),kind===1&&i===4)
          if(r()<.56) {
            const j=r(.37,.681)
            beam('oak',[x-.611,1.984-j,2.111],[x+.597,1.984+j,2.122],.069,.206,.68)
          }
        }else for(let k=0;k<6;k++){
          const X=x-.462+k*.18
          beam('oak',[X,.528,1.973],[X+r(-.12,.12),r(.843,2.941),2.016],.167,.133,r(.43,.861))
        }
        box('char',x,2.862,1.918,1.021,.291,.184,.849)
        box('oak',x+.52,1.659,2.124,.096,2.984,.112,.616)
      }
      for(let d of signs){
        for(let j=0;j<21;j++)box('oak',3.338*d,1.757,-2.074+j*.2,.16,2.692,.187,r(.426,.983))
        for(let j=0;j<4;j++)box('char',3.42*d,.927+j*.622,-.114,.147,.184,4.398,1.31)
        for(let j=0;j<3;j++) {
          const zz=j*2.136-2.136
          box('char',3.246*d,1.746,zz,.207,3.31,.234,1.41)
        }
      }
      for(let j=0;j<3;j++)box('char',0,2.867+j*.143,2.213,6.987,.132,.204,.983)
      for(let j=0;j<10;j++)box('oak',-3.203+j*.711,3.079,2.492,.106,.109,1.038,.869)
      roof(0,3.417,.109,7.907,5.693,1.468,kind!==2)
      if(kind===1) {
        roof(0,2.711,2.818,2.964,1.686,.499,false)
        sign('渡舟場',1.139,1.896,2.251,.303,1.062,'#c1b695','#331e16')
        chochin(-1.318,2.019,2.671,.731,true)
      }
      if(kind===0) {
        chochin(1.601,2.333,2.549,.771,false)
        sign('立入禁止',.484,1.607,2.191,.393,1.117,'#bfad89','#7f2019')
      }
    })
  }
  house(-9.322,-.913,4.738,1.449,.034,.116,1.036,0)
  house(9.204,-.408,-1.74,-1.731,-.021,-.037,1.099,1)
  house(-9.467,-2.043,-6.452,1.438,-.239,-.196,1.096,2)
  house(10.337,-1.675,-12.84,-1.073,.113,.181,1.208,0)
  house(-11.012,-.841,-15.087,1.254,-.018,.065,1.212,1)
  house(9.929,-2.346,-24.191,-1.284,.227,-.226,1.139,2)
  house(-9.41,-1.461,-31.026,1.371,-.179,.06,1.035,0)
  flush('Sunken roofs')
  function boat(x,y,z,a,heel,broken=false) {
    local(x,y,z,a,0,heel,1,()=>{
      block(0,-.129,0,3.415,1.029,.573)
      const shape=[[-2.004,.143,.287],[-1.394,.48,.139],[-.654,.61,.087],[.881,.64,.093],[1.598,.475,.146],[2.08,.047,.42]]
      for(let d of signs) {
        for(let i=0;i<shape.length-1;i++){
          const at=(j,k)=>{
            const [x,z,y]=shape[j]
            return [x*(.869+k*.131),y-.436+k*.431,d*z*(.743+k*.257)]
          }
          const a=at(i,1),b=at(i+1,1)
          for(let k=0;k<3;k++)quad('oak',at(i,k/3),at(i+1,k/3),at(i+1,(k+1)/3),at(i,(k+1)/3),r(.613,1.126),.49,.095,r(),r(),true)
          beam('char',a,b,.074,.066,1.214)
          beam('oak',at(i,.062),a,.044,.057,.73)
          if(!broken||i<=2)box('oak',a[0],a[1]-.076,0,.184,.065,abs(a[2])*1.82,.746)
        }
      }
      beam('oak',[-1.623,.16,-.353],[1.262,.259,.864],.028,.041,.971,7)
      beam('oak',[.92,.246,.712],[1.761,.29,1.09],.037,.147,.799)
      vessel(-1.351,.099,.161,.477)
      candle(-.636,.201,.033,.691,!broken)
      if(!broken) glow(-.611,.427,0,1.479,.591)
    })
  }
  boat(-4.737,.018,-.37,1.181,-.214,true)
  boat(4.86,.097,-18.36,1.209,.071)
  for(let d of signs) {
    for(let i=0;i<4;i++) {
      const z=r(-26.541,-.116)
      local(d*r(5.34,6.986),-.616,z,0,r(-.34,.31),0,r(.69,1.16),()=>{
        rod('oak',0,0,0,1.748,.113,.091,10,.78)
        for(let j=0;j<5;j++) rod('rope',0,1.314+j*.046,0,.048,.121,.118,9,.717)
      })
    }
  }
  flush('Boats')
  // Six drifting toro-nagashi lanterns. Their number matches the erased names.
  for(const [i,position] of [[-3.611,2.497],[3.438,-3.915],[-1.349,-7.836],[2.93,-13.119],[-3.807,-19.643],[3.228,-23.873]].entries()){
    const [x,z]=position
    place(x,0,z,r(0,π),()=>{
      box('oak',0,.043,0,.381,.063,.382,.76)
      box('shade',0,.226,0,.229,.294,.229,.94)
      for(let d of signs)for(let f of signs)box('oak',d*.11,.231,f*.11,.015,.297,.014,.72)
      box('char',0,.385,0,.251,.023,.251)
      glow(0,.241,0,1.132,.677)
    })
    const lamp=flush('Water lantern '+(i+1))
    ctx.animate(t=>{lamp.position.y=.013*sin(2.552*t+i);lamp.position.x=.062*cos(t*.673+i)})
  }
  for(let d of signs){
    for(let i=0;i<4;i++) toro(d*(2.326+i*.164),ctx.ground(0,-29.036-i*2.986),-29.036-i*2.986,.872,i===0||i===3)
  }
  place(0,.179,-40.589,0,()=>{
    block(0,-1,-.442,44,1.702,15)
    for(const d of signs){
      block(11.88*d,-1,-.184,20.39,3.81,14)
      // Concrete zigzag retaining wall and rusted spillway bearings.
      for(let bay=0;bay<5;bay++) {
        const x=d*(3.947+bay*4.334)
        for(let j=0;j<5;j++)box('stone',x,j*2.061+.433,-.797,4.304,2.038,1.716,r(.422,.946))
        beam('stone',[x+1.992*d,-.872,1.324],[x+1.992*d,10.142,-.419],.714,1.742,.734)
        box('char',x+1.992*d,9.71,.026,.766,.436,1.311,.862)
        for(let i=0;i<6;i++) box('bronze',x+i*.711-1.88,10.751,.101,.037,1.283,.038,.552)
        for(let k=0;k<2;k++)box('bronze',x,10.479+k*.672,.1,4.416,.045,.047,.573)
      }
      box('stone',d*2.216,4.91,.613,1.274,11.649,1.597,.761)
      box('char',d*1.645,2.019,.518,.184,4.334,.536,1.192)
      sign(d===1?'水鏡堰堤':'危險',d*2.138,2.603,1.446,.544,1.551,'#ae9b72','#4c291d')
      chochin(d*1.34,2.697,.823,.876,true,1.273)
      for(let i=0;i<10;i++)box('bronze',d*2.136,5.11+i*.456,1.536,.697,.061,.637,.51)
      for(let j of signs)box('bronze',d*2.136+.343*j,7.319,1.293,.079,4.817,.127,.53)
    }
    box('stone',0,7.109,-.345,3.361,6.433,1.856,.767)
    box('char',0,4.059,.434,4.526,.487,1.491,.67)
    box('stone',0,10.127,.17,49.87,.569,1.709,.89)
    shimenawa(3.553,3.611,1.336,.496,.078,7)
  })
  flush('Spillway')
  place(0,.179,-40.589,0,()=>{
    for(const d of signs){
      box('tile',d*.799,1.913,-.431,1.576,4.286,.267,.957)
      for(let k=0;k<7;k++){
        box('bronze',d*.799,.218+k*.569,-.207,1.544,.109,.105,.47)
        for(let j=0;j<2;j++)beam('bronze',[d*(.12+j*1.33),.217+k*.569,-.129],[d*(.12+j*1.33),.217+k*.569,-.051],.047,.045,.631,6)
      }
    }
  })
  const floodgate=flush('Spillway shutter')
  let lift=0
  ctx.animate((t,dt,p,g)=>{
    if(!g||g.step<5)return
    if(lift===0)g.sound.play('door',{x:0,y:1,z:-40})
    lift=min(1,lift+dt*.52)
    floodgate.position.y=3.96*lift*lift*(3-2*lift)
  })
  for(const d of signs)box('char',1.38*d,1.271,-43,.37,4.43,5.111,.331)
  for(let i=0;i<10;i++)box('stone',0,.088-i*.19,-40.698-i*.34,2.926,.216,.36,.423)
  box('char',0,1.4,-45.007,3.399,5,.164,.139)
  flush('The stairs behind the shutter')
}

// This chamber was the shrine before the valley was flooded. Three pairs
// of funerary tablets face their own reflections, each tied to the mirror
// with a strand of red silk. Their order follows the torn boat song.
function cavern(ctx,job,sacred) {
  const {local,place,glow,quad,turn,rod,beam,box,flag,sign,flush,r,block}=job
  const {torii,toro,jizo,streamers,shimenawa,chochin}=sacred
  const {vessel,candle,paper}=household(job)
  const names=['絹','文','春','雪','葵','鈴']
  function line(a,b,drop,material,width,knots=0,arc=0){
    const steps=ctx.low?14:23
    const point=t=>[mix(a[0],b[0],t)+arc*sin(t*π),mix(a[1],b[1],t)-4*drop*t*(1-t),mix(a[2],b[2],t)]
    for(let i=0;i<steps;i++) beam(material,point(i/steps),point((i+1)/steps),width,width,material==='red'?1.6:.89)
    for(let i=0;i<knots;i++){
      const [x,y,z]=point((i+1)/(knots+1))
      streamers(x,y,z,r(.56,1.25))
    }
  }
  // A strip of wet silk sags from the crossbar. Individually torn warp ends.
  function hanging(x,y,z,len,w,tint,drift=0){
    const n=ctx.low?7:14,seed=r(-π,π),torn=Array.from({length:10},()=>r(.018,.243))
    const pos=(i,j)=>{
      const v=j/n,u=i/8,h=v*(len-torn[i]*pow(v,7))
      return [x+(u-.5)*w+sin(h*2.4+seed)*.09*v+drift*v*v,
        y-h,z+.051*cos(u*16+v*2+seed)+.108*sin(h*2.9+seed)*v]
    }
    for(let j=0;j<n;j++) for(let i=0;i<8;i++){
      const a=pos(i,j),b=pos(i+1,j),c=pos(i+1,j+1),d=pos(i,j+1)
      quad('cloth',d,c,b,a,i===0||i===7?0x952e1e:tint,w/8,len/(n*2),i/8,(n-j-1)/n)
    }
  }

  torii(0,-.56,2.6,1.11,0,true)
  for(const d of signs){
    toro(d*3.55,-.23,4.6,.93,true)
    line([2.65*d,3.32,2.6],[8.2*d,5.1,3.74],.92,'rope',.074,6)
    line([2.64*d,3.18,2.6],[5.94*d,3.8,-6],.85,'red',.034,4)
    hanging(3.26*d,3.36,2.61,2.31,.47,0xf1dfb0,.26*d)
    for(let k=0;k<4;k++)
      jizo(d*(4.5+k*.81),r(-.13,.08),4.57+r(-.42,.46),r(.69,1.15),r(-.38,.35))
  }
  flush('Threshold below the waterline')

  for(let i=0;i<6;i++){
    const d=signs[i%2],tier=Math.floor(i/2)
    const x=d*5.94,z=-6-tier*8.15,h=3.8+tier*.41
    place(x,0,z,-d*1.18,()=>{
      block(0,-.4,0,1.88,1.21,h+.84)
      flag('stone',0,.4,0,1.78,1.09,.73,.72,.074)
      flag('pave',0,.48,0,1.81,1.15,.114,.94)
      rod('red',0,.45,-.23,h,.174,.133,12,.72)
      turn('tile',0,.48,-.23,[[0,.243],[.12,.239],[.23,.21],[.67,.18]],9)
      for(let j=0;j<6;j++)rod('rope',0,h-.15+j*.048,-.23,.041,.168,.165,10,r(.6,.95))
      beam('bronze',[-.91,h-.11,-.23],[.91,h-.11,-.23],.075,.075,1.39,7)
      turn('bronze',0,h+.421,-.23,[[0,.16],[.053,.177],[.13,.102],[.26,.14],[.38,0]],10,1.77)
      for(const side of signs){
        hanging(.54*side,h-.118,-.202,h-r(.71,1.19),.43,0xebdead,.098*side)
        candle(.523*side,.483,.32,r(.82,1.25),r()>.32)
      }
      flag('stone',0,.613,.122,.665,.417,.13,1)
      box('char',0,1.225,.12,.37,1.283,.103,1.26)
      box('bronze',0,1.866,.12,.41,.074,.142,1.41)
      sign('奉納'+names[i],0,1.277,.175,.33,1.108,'#372021','#d2ba90')
      turn('red',0,.48,.394,[[0,.058],[.029,.079],[.089,.113],[.091,.09],[.022,.042]],12,.95)
      if(i!==1&&i!==4)chochin(.783,h-.83,-.172,.84,true,.557)
    })
    if(tier<2){
      line([x,h,z],[x,h+.41,z-8.15],1.33,'rope',.084,13)
      line([x-.3*d,h-.15,z],[x-.3*d,h+.21,z-8.15],1.56,'red',.04,3)
    }
    line([x,h,z],[1.19*d,5.01-tier*.42,-29.36],1.09+tier*.24,'red',.039,5-tier,.88*d)
    line([x,h,z],[x+.35*d,8.4,z-.29],.6,'rope',.048)
    jizo(d*5.4,-.031,z+1.41,1.227,-d*1.1)
    if(tier===1)toro(d*5.48,-.187,z-2.89,.98,true)
  }
  flush('The six witnesses')

  // Recessed, stepped dais, accessible at its lip. The last two metres
  // are collision-free on both sides of the return photograph.
  place(0,0,-29.38,0,()=>{
    block(0,-.41,-.01,11.1,3.65,6)
    for(let j=0;j<4;j++){
      const z=1.598-j*.387
      for(let k=-3;k<=3;k++)flag('stone',k*1.39,.145+j*.178,z,1.381,.472,.477,r(.59,.92),.023)
    }
    box('tile',0,.235,-.711,10.45,.914,1.898,.68)
    for(let j=0;j<4;j++)box('oak',0,.719,-.015-.41*j,10.67,.123,.396,.78)
    for(const d of signs){
      for(let i=0;i<2;i++){
        const x=d*(2.68+i*1.86)
        turn('stone',x,.78,-.412,[[0,.44],[.22,.4],[.284,.322],[.45,.259]],10,.91)
        rod('red',x,1.21,-.41,5,.261,.225,18,.98)
        for(let k=0;k<3;k++){
          rod('bronze',x,1.24+2.16*k,-.41,.116,.271,.267,16,1.18)
          if(k!==0)for(let m=0;m<4;m++) rod('rope',x,1.39+2.16*k+.06*m,-.41,.055,.271,.27,15,.79)
        }
        beam('char',[x,4.81,-.49],[x+d*.749,5.88,-.49],.154,.19)
        hanging(x,5.46,-.109,4.12,.612,i?0xbcb6a5:0xece2c7,.168*d)
        chochin(x-.51*d,2.661,.015,1.071,true,2.727)
      }
      box('char',d*3.58,3.74,-.866,2.11,5.25,.181)
      for(let j=0;j<13;j++)box('oak',d*(2.78+j*.144),3.5,-.722,.064,4.95,.12)
      for(let k=0;k<4;k++)box('red',d*3.6,1.29+k*1.436,-.608,1.837,.14,.173,.83)
      for(let j=0;j<8;j++){
        const x=d*(1.31+.398*j)
        candle(x,.5, .823+r(-.108,.099),r(.88,1.48),j!==3)
      }
      vessel(d*1.213,.782,-.246,.91,true)
      glow(d*1.39,1.24,.94,3.95,.84)
      toro(3.837*d,-.124,2.19,1.39,true)
      for(let j=0;j<4;j++)jizo(d*(4.69+.61*j),-.08,2.26+r(-.31,.19),r(.71,1.12),-.35*d)
    }
    box('red',0,5.78,-.412,10.642,.37,.36)
    box('tile',0,6.064,-.412,10.991,.231,.566)
    shimenawa(8.946,5.621,.093,.532,.136,17)
    for(let j=0;j<6;j++){
      const x=(j-2.5)*.424
      paper(x,.51,.841,.92)
      turn('bronze',x,.78,-.33,[[0,.084],[.04,.1],[.101,.095],[.139,.17],[.21,.197],[.227,.174],[.151,.116]],10,1.28)
    }
    // The mirror was cast with six spokes and a scalloped bezel.
    local(0,2.998,0,0,0,π/2,1,()=>{
      turn('char',0,0,0,[[-.28,0],[-.28,1.93],[-.07,2.071],[.006,1.971],[.01,1.557]],64,1.54)
      turn('bronze',0,0,0,[[0,2.018],[.075,2.007],[.096,1.894],[.076,1.869],[.071,1.713],[.133,1.684],[.121,1.603],[.032,1.557]],64,2.61)
      turn('gold',0,0,0,[[.08,1.818],[.105,1.796],[.101,1.776]],64,2.59)
      for(let k=0;k<36;k++){
        const a=tau*k/36
        const x=1.893*sin(a),z=1.893*cos(a)
        turn('gold',x,.096,z,[[0,.045],[.036,.034],[.046,0]],7,2.72)
        if(k%6===0){
          turn('bronze',x,.067,z,[[0,.218],[.069,.187],[.11,.15]],12,2.31)
          turn('red',x,.176,z,[[0,.154],[.061,.123],[.115,0]],12,1.8)
        }
      }
    })
  })
  flush('Sanctum of the drowned mirror')
  const time={value:0}
  // Juddering ripples travel across the silver instead of casting a
  // reflection. The rings occasionally meet and wipe the surface clean.
  const glass=new T.Mesh(new T.CircleGeometry(1.574,72),new T.ShaderMaterial({
    uniforms:{clock:time,haze:{value:ctx.scene.fog.color},density:{value:ctx.scene.fog.density}},
    vertexShader:`varying vec2 st; varying float dist;
    void main(){
      st=uv*2.-1.;vec4 p=modelViewMatrix*vec4(position,1.);
      dist=length(p.xyz);gl_Position=projectionMatrix*p;
    }`,
    fragmentShader:`varying vec2 st;varying float dist;uniform float clock,density;
    uniform vec3 haze;
    float hash(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
    float noise2(vec2 p){
      vec2 t=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(hash(t),hash(t+vec2(1,0)),f.x),mix(hash(t+vec2(0,1)),hash(t+vec2(1)),f.x),f.y);
    }
    void main(){
      vec2 p=st;float t=clock*.33;
      float fog=noise2(p*3.+vec2(t,0.))+.36*noise2(p*7.-vec2(.2,t));
      p+=.04*vec2(fog,noise2(p*8.+t));
      float d=length(p),r=length(st);
      float v=sin(39.*d-12.*t+1.2*fog)+sin(54.*length(p-.24)-t*17.);
      float silver=pow(max(0.,.45*fog+.36*v),4.);
      float tarnish=.45*noise2(st*37.)+.3*noise2(st*64.)+.25*noise2(st*244.);
      vec3 c=vec3(.022,.079,.096)*fog*1.81+vec3(.37,.76,.91)*(.062+.33*silver)*(1.-r);
      c+=vec3(.07,.12,.138)*pow(max(0.,.68-.48*st.x+.34*st.y),4.);
      c*=.33+.68*tarnish;
      c=mix(c,vec3(.031,.045,.042),smoothstep(.74,.99,r-.072*tarnish));
      gl_FragColor=vec4(mix(c,haze,1.-exp(-density*density*dist*dist)),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  }))
  glass.position.set(0,2.998,-29.322)
  glass.name='Water mirror'
  ctx.scene.add(glass)
  ctx.animate(t=>{time.value=t})
}
