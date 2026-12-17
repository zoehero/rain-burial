import {asset} from './assets.js'
/**
 * Sugi forest, old lake and karst chamber. World positions are in metres.
 * All meshes are built into indexed sectors once per act, including contacts.
 * Rebuild the original surface and foliage maps with tools/nature*.py.
 */
import * as T from 'three'

const { sin,cos,max,min,abs,PI,atan2,sqrt,floor,hypot }=Math
const tau=2*PI, sat=x=>min(1,max(0,x)), V=(x,y,z)=>new T.Vector3(x,y,z)
function hash(seed){
  return (a=0,b=1)=>{
    seed = Math.imul(1664525,seed)+1013904223>>>0
    return a+(b-a)*(seed/4294967296)
  }
}
function surface(name,roughness,amount,lite=false){
  function tex(s,normal=false){
    const t=new T.TextureLoader().load(asset('nature/'+s+'.webp'))
    t.wrapS=t.wrapT=T.RepeatWrapping
    t.anisotropy=lite?1:4
    if(!normal)t.colorSpace=T.SRGBColorSpace
    return t
  }
  if(lite){
    // Lightweight directional glints on rain-polished surfaces.
    const m=new T.MeshLambertMaterial({map:tex(name),vertexColors:true,side:T.DoubleSide})
    m.onBeforeCompile=s=>{
      s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 moon=normalize((viewMatrix*vec4(.31,.48,-.83,0.)).xyz);
        vec3 H=normalize(moon+normalize(vViewPosition));
        float damp=pow(max(0.,dot(normal,H)),25.)*(.23+diffuseColor.g*4.);
        outgoingLight+=vec3(.085,.139,.21)*damp;
        #include <opaque_fragment>
      `)
    }
    return m
  }
  return new T.MeshStandardMaterial({
    map:tex(name),normalMap:tex(name+'N',true),normalScale:new T.Vector2(amount,amount),
    roughness, vertexColors:true, side:T.DoubleSide
  })
}
function foliageMap(name,time,lite=false){
  const map=new T.TextureLoader().load(asset('nature/foliage.webp'))
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=lite?1:2
  const params={map,vertexColors:true,alphaTest:.35,side:T.DoubleSide}
  const m=lite?new T.MeshBasicMaterial({...params,color:0x88a4b6}):new T.MeshLambertMaterial(params)
  m.onBeforeCompile = s=>{
    s.uniforms.breeze=time
    s.vertexShader='uniform float breeze;\n'+s.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    float amount=fract(uv.y*2.)*.07;
    float wave=sin(breeze+position.x*.56+position.z*.28+position.y);
    transformed.x+=wave*amount;
    transformed.z+=sin(breeze*1.82+position.z+position.x*1.05)*amount*.48;
    `)
  }
  m.name=name
  return m
}
class Sector{
  p=[]; uv=[]; c=[]; idx=[]
  vert(x,y,z,u,v,tone=1,r=1,g=1,b=1){
    this.p.push(x,y,z);this.uv.push(u,v)
    this.c.push(tone*r,tone*g,tone*b)
  }
  grid(columns,rows,fill,skip=null){
    const base=this.p.length/3
    for(let j=0;j<=rows;j++) for(let i=0;i<=columns;i++){
      fill(i/columns,j/rows,i,j)
      if(i&&j&&(!skip||!skip(i,j))){
        const a=base+j*(columns+1)+i
        this.idx.push(a-columns-2,a-columns-1,a,a-columns-2,a,a-1)
      }
    }
  }
  finish(mat,name,cast){
    const g=new T.BufferGeometry()
    for(const [key,arr,n] of [['position',this.p,3],['uv',this.uv,2],['color',this.c,3]]){
      g.setAttribute(key,new T.Float32BufferAttribute(arr,n))
    }
    g.setIndex(this.idx)
    g.computeVertexNormals()
    g.computeBoundingSphere()
    const m=new T.Mesh(g,mat)
    m.name=name;m.castShadow=cast;m.receiveShadow=true
    return m
  }
}
export function makeNature(ctx){
  const {chapter,ground,block,animate,scene}=ctx
  const lite=!!(ctx.low||ctx.software)
  const soft=!!ctx.software
  const R=hash(75213+chapter*377)
  // Keep solid landmarks in identical locations at every graphics setting.
  const solid=hash(10871+chapter*251)
  const time={value:0}
  const mats={
    earth:surface('earth',.67,.77,soft),
    shale:surface('shale',.5,1.2,soft),
    cedar:surface('cedar',.54,1.07,lite),
    leaves:foliageMap('Botanical atlas',time,lite)
  }
  mats.cedar.side=mats.earth.side=T.FrontSide
  if(chapter!==4)mats.shale.side=T.FrontSide
  const batches=new Map()
  function batch(mat,x,z){
    const key=mat+'_'+(x>0?'R':'L')+floor((z+48)/15)
    if(!batches.has(key)) batches.set(key,new Sector())
    return batches.get(key)
  }
  const rise=(x,z)=>{
    const edge=max(0,abs(x)-[0,6.1,9,11,7.6][chapter],z-14,-z-[0,39,32,43,33][chapter])
    const fade=sat(edge*.35)
    const side=sin(z*.26-.46*x)+.6*cos(z*.71+.38*x)+.35*sin(z*.83-1.4*x)+.13*cos(x*3.2-z)
    const out=chapter===3 ? max(0,edge-(z<-40?0:x<0?6:9)):edge
    return max(-.23,out*(.48+.11*side)+fade*side)
  }
  function base(x,z){
    if(chapter===2)return -.44
    if(chapter===1){
      // Embed stair edges in a continuous earthen bank.
      const stair=(-z-8)/8
      if(stair>0&&stair<1) return 2.4*stair-.12
    }
    return ground(x,z)-.036
  }
  const hill=(x,z)=>base(x,z)+rise(x,z)
  const contact=[]
  function shade(x,z){
    let ao=.91
    for(let k=0;k<contact.length;k+=4){
      const d=((x-contact[k])**2+(z-contact[k+1])**2)*contact[k+2]
      if(d<1)ao*=1-(1-d)**2*contact[k+3]
    }
    return max(.18,ao)
  }
  function shadow(x,z,r,str=.74){
    if(abs(x)<15&&z>-45&&z<16)contact.push(x,z,1/(r*r),str)
  }
  function terrain(){
    const mat=chapter===4?'shale':'earth'
    const N=chapter===4?24:chapter===1?lite?42:76:24
    const bounds=chapter===4?[0,10]:[0,7,14,24,46]
    for(const side of [-1,1]) for(let k=1;k<bounds.length;k++)for(let row=chapter===4?0:-1;row<5;row++){
      const zmax=18-row*13, x0=side*bounds[k-1], x1=side*bounds[k]
      const b=batch(mat,x0+side,zmax-6)
      const count=max(5,floor(N/(k*2.9)))
      b.grid(count,Math.ceil(N*.54),(u,v)=>{
        const x=x0+(x1-x0)*(side===1?u:1-u),z=zmax-v*13
        const y=hill(x,z)+(.037*sin(5.7*x+1.87*z)*sin(3.34*z+1.9*x)+.016*cos(9*x+11*z))*sat((abs(x)-1.7)*1.85)
        const tone=(.87+.12*sin(.8*x+.2*z)+.09*sin(.9*z-.5*x))*shade(x,z)
        b.vert(x,y,z,x/2.85,-z/2.85,tone)
      })
    }
    // Distant ridges rise behind gaps in the canopy.
    if(chapter!==4)for(let i=0;i<2;i++){
      const b=batch('earth',0,-66-i*19)
      b.grid(lite?33:68,lite?5:11,(u,v)=>{
        const x=(u-.5)*100, z=-47-v*24-i*19
        const y=hill(x,-47)+v*(17+11*i+8*sin(.14*x)+2*sin(.75*x)+R(-1.8,1.8))
        b.vert(x,y,z,x/8,-z/8,.54)
      })
    }
  }
  function stone(x,y,z,w,h,d,quality=1,tint=.85,orient){
    const b=batch('shale',x,z)
    const a=orient??R(0,tau), twist=R(-.41,.41),slope=R(-.48,.48),stripe=R(1,3)
    const segments=quality===2?lite?8:13:quality?lite?6:8:5
    const rows=quality===2?lite?5:8:quality?lite?4:5:3
    const vOffset=R(0,4)
    b.grid(segments,rows,(u,v)=>{
      const theta=u*tau
      const ang=theta+v*twist
      const radius=Math.pow(max(0,sin(v*PI)),.44)*(1+.12*sin(3*theta+a)+.07*cos(5*theta+v*8)+.069*sin(theta*2+a+v*19))
      const dx=cos(ang)*radius*w,dz=-sin(ang)*radius*d
      const dy=(-cos(PI*v)+radius*.081*sin(4*theta+v*9))*h + slope*dx*.48
      const moss=sat((v-.42+.13*sin(theta*2+a)+.1*cos(theta*4-v*9))*2.5)
      const tone=tint*(.44+.52*v+.1*sin(stripe*dy+.18*dz))
      const green=chapter===4?moss*.16:moss
      b.vert(x+dx*cos(a)+dz*sin(a),y+dy,z-dx*sin(a)+dz*cos(a),
        u*max(w,d)*1.42,vOffset+v*h*.91,tone,1-.19*green,1+.17*green,1-.49*green)
    })
    if(quality===1)shadow(x,z,max(w,d)*1.6,.8)
  }
  // Tangent-transported rings allow roots, branch forks and ragged columns to
  // share a single construction scheme without flipping at vertical tangents.
  function limb(b,pts,rr,seg,tone=1,lobes=0){
    const axis=new T.Vector3(),X=new T.Vector3(),Z=new T.Vector3()
    let v0=R(.01,1.23)
    const angle=R(0,tau)
    b.grid(seg,pts.length-1,(u,v,i,j)=>{
      if(!i){
        axis.subVectors(pts[min(pts.length-1,j+1)],pts[max(0,j-1)]).normalize()
        if(!j){
          X.crossVectors(axis,abs(axis.z)>.95?V(0,1,0):V(0,0,1)).normalize()
        }else{
          v0+=pts[j].distanceTo(pts[j-1])*.37
          X.addScaledVector(axis,-axis.dot(X)).normalize()
        }
        Z.crossVectors(axis,X)
      }
      const a=u*tau,rad=rr[j]*(1+lobes*(.63*sin(5*a+angle+2*v)+.37*cos(3*a+angle-3*v)))
      const dx=cos(a)*rad,dz=sin(a)*rad
      b.vert(pts[j].x+X.x*dx+Z.x*dz,pts[j].y+X.y*dx+Z.y*dz,pts[j].z+X.z*dx+Z.z*dz,
        u*max(.24,rr[0]*1.92),v0,tone*(.79+.18*v+.09*sin(3*a+angle)),1,1+lobes*.25,1-lobes*.4)
    })
  }
  function spray(b,p,kind,az,len,width,tilt,roll=0,tone=1,curve=0){
    const ca=cos(az),sa=sin(az),st=sin(tilt),ct=cos(tilt),cr=cos(roll),sr=sin(roll)
    const ux=-sa*cr-ca*st*sr, uy=ct*sr, uz=ca*cr-sa*st*sr
    const tx=kind%3,ty=1-floor(kind/3)
    b.grid(1,curve===0?1:lite?2:3,(u,v)=>{
      const across=(u-.5)*width
      const ahead=v*len*ct
      b.vert(p.x+ux*across+ca*ahead,p.y+uy*across+st*len*v-curve*v*v,p.z+uz*across+sa*ahead,
        (tx+.006+u*.988)/3,(ty+.006+v*.988)/2,tone*(.41+.6*v))
    })
  }
  function fern(x,z,size,type=3){
    const p=V(x,hill(x,z)-.025,z)
    const b=batch('leaves',x,z)
    const tone=R(.65,1.17)
    if(type===4){
      for(let j=0;j<3;j++)spray(b,p,4,R(.1,1.1)+j*2.1,size,size*R(.82,1.32),R(1.23,1.56),R(-.3,.3),tone)
      return
    }
    for(let j=0;j<(lite?5:8);j++){
      const len=size*R(.72,1.15)
      spray(b,p,type,j*2.4+R(-.25,.25),len,len*R(.36,.54),R(.59,1.33),R(-.42,.42),tone,len*R(.43,.57))
    }
  }
  function root(x,y,z,rad){
    const b=batch('cedar',x,z)
    for(let j=0;j<(lite?4:8);j++){
      const a=R(.0,.68)+j*(lite?1.57:.78)
      const L=rad*R(3,6)
      const pts=[],rr=[]
      for(let i=0;i<=5;i++){
        const t=i/5
        const ax=x+cos(a+.18*sin(t*5+j))*(.6*rad+t*L)
        const az=z+sin(a+.18*sin(t*5+j))*(.6*rad+t*L)
        const aY=hill(ax,az)
        pts.push(V(ax,(1-t)*y+t*aY+rad*(1.69*Math.exp(-6*t)-.14*t+.2*sin(7*t+j)),az))
        rr.push(rad*.52*(1-t)+.01)
      }
      limb(b,pts,rr,lite?5:8,.8,.22)
    }
    shadow(x,z,rad*5,.89)
  }
  function tree(x,z,height,rad,maple=0,detail=1,crooked=0){
    const y=hill(x,z)-.1
    const wood=batch('cedar',x,z), leaf=batch('leaves',x,z)
    const count=detail===2?lite?9:13:detail?lite?5:8:lite?3:4
    const pts=[],rr=[]
    const sx=crooked||R(-.06,.06),sz=R(-.07,.07),bend=maple?.13:.026,phase=R(0,tau)
    for(let i=0;i<=count;i++){
      const t=i/count
      const sway=height*bend*sat(t*3.1)
      pts.push(V(x+height*sx*t+sway*sin(5*t+phase),y+height*t,z+height*sz*t+sway*.54*cos(4*t+phase)))
      rr.push(rad*(1-.97*t+.5*Math.exp(-t*24))*(1+R(-.12,.12)))
    }
    pts[0].y-=detail?1.24:3.2
    limb(wood,pts,rr,detail===2?lite?10:15:detail?lite?6:8:lite?4:5,R(.65,1),detail===2?.24:.12)
    if(detail===2)root(x,y,z,rad)
    if(!detail){
      // Layered crowns on distant, fog-occluded cedar stands.
      for(let j=0;j<2;j++)spray(leaf,pts[1],5,phase+j*1.57,height*.84,rad*R(12,19),1.57,0,.72)
      return
    }
    const foliage=R(.76,1.24)
    const number=lite?detail===2?10:6:maple?13:detail===2?23:11
    for(let n=0;n<number;n++){
      const t=(n+.2)/number
      const joint=min(count-1,floor(count*(.25+t*.74)))
      const p=pts[joint].clone().lerp(pts[joint+1],R(0,.83))
      const a=phase+n*2.4+R(-.38,.38),dx=cos(a),dz=sin(a)
      const L=R(.76,1.22)*height*(maple?.36:.185)*(1-.61*t**3)
      const slope=maple?R(.23,1.22):R(-.32,.27)
      const baseR=rr[joint]*(maple?.49:.28)
      const branch=[p],width=[baseR]
      for(let k=1;k<=4;k++){
        const f=k*.25
        branch.push(V(p.x+L*(dx*f+R(-.09,.09)),p.y+L*(slope*f+f*f*.19+R(-.08,.08)),p.z+L*(dz*f+R(-.09,.09))))
        width.push(baseR*(1-f*.97))
      }
      limb(wood,branch,width,lite?3:detail===2?6:4,.9,.065)
      const dead=(!maple&&t<.34)||R()<.12
      const forks=detail===2?lite?3:5:lite?1:2
      for(let j=0;j<forks;j++){
        const q=branch[1+(j%3)]
        const angle=a+(j%2===0?-1:1)*R(.47,1.04)
        const size=L*R(.295,.63)
        const tip=V(q.x+cos(angle)*size,q.y+size*R(-.25,.64),q.z+sin(angle)*size)
        if(detail===2&&!lite)limb(wood,[q,q.clone().lerp(tip,.57).add(V(0,R(-.26,.15),0)),tip],[baseR*.38,baseR*.22,.004],4,.92)
        if(!dead){
          spray(leaf,q,maple,angle,size*1.34,size*1.35,atan2(tip.y-q.y,size),R(-.54,.54),foliage)
          spray(leaf,tip,maple,angle+R(-.5,.5),size*.93,size*1.12,R(-.81,.38),R(-.61,.61),foliage)
        }
      }
      if(!dead)spray(leaf,branch[2],maple,a,L*.82,L*.7,slope,R(-.36,.36),foliage)
    }
  }
  function valley(){
    const shrine=chapter===1
    const sideMargin=[0,7.35,10.75,18][chapter]
    for(const s of [-1,1]){
      for(let i=0;i<37;i++){
        if(lite&&i%4===1)continue
        const z=-44+(i+R())*1.69
        const x=s*R(sideMargin,sideMargin+5)
        const maple=R()<.28?R()<.19?2:1:0
        const high=R(maple?5:8,maple?10:22)
        tree(x,z,high,high*R(.018,.037),maple,i%(lite?6:3)===0||chapter===2&&!lite?1:0)
        if(chapter!==3||abs(x)>20) {
          for(let j=0;j<(lite?2:5);j++){
            const ax=x+R(-1.68,1.68),az=z+R(-1,1)
            fern(ax,az,R(.62,1.48),R()<.58?4:1)
          }
        }
      }
      for(let i=0;i<(lite?31:90);i++){
        const x=R(sideMargin+3.7,sideMargin+21)*s,z=R(-50,23)
        tree(x,z,R(12,24),R(.2,.51),0,0)
      }
      for(let i=0;i<(lite?36:100);i++){
        const z=R(-46,22),x=s*R(sideMargin-.39,sideMargin+9)
        const h=chapter===3?R(3.1,9.8):R(.78,2.76)
        const scale=h*R(.52,.9)
        if(chapter===3&&x<0&&abs(z+23.4)<11&&x+scale>-15)continue
        stone(x,hill(x,z)-.33*h,z,scale,h,scale*.92,1,R(.56,1.1))
      }
    }
    for(let j=0;j<(lite?25:72);j++){
      const x=R(-17,17),z=j%2===0?R(-53,-42):R(16,24)
      tree(x,z,R(11,26),R(.23,.49),0,0)
    }
    if(shrine){
      // Old cedars on the pilgrim road, a few maple canopies over the gates.
      const groves=[
        [-4.8,12,17,.44], [4.23,11,12,.39],[-3.94,7.05,16,.49,0,.077],[5.33,6.86,9.5,.31,2,-.196],
        [-5.74,3.4,11,.34,1,.104],[5.47,1.3,21,.54,0,-.056],[-3.82,-.93,14.91,.43],
        [4.37,-3.89,17,.59,0,-.123],[-4.91,-8.15,9.63,.31,2,.184],
        [5.77,-10.77,13.31,.48], [-4.3,-13.3,18,.5], [3.99,-14.86,18,.45],
        [-5.45,-17.92,12,.58], [-4.41,-22.87,8,.32,1,.166],
        [5.04,-25.16,11,.32,2,-.153],[-5.43,-27.12,19,.52]
      ]
      for(const [x,z,h,rad,kind,lean] of groves){
        tree(x,z,h,rad,kind,2,lean)
        block(x,z,rad*2.26,rad*2.26,h)
      }
      const clear=(x,z)=>x<0&&abs(z+4)<2.25||x>0&&abs(z+21)<2.26||z<-28
      for(const s of [-1,1]){
        for(let j=0;j<74;j++){
          const x=s*solid(3.48,8),z=solid(-31,15)
          if(clear(x,z))continue
          const w=min(solid(.25,1.4),abs(x)-3.1)
          const h=w*solid(.4,1.13),d=w*solid(.63,1.2)
          stone(x,hill(x,z)-.18*h,z,w,h,d,1,R(.65,1.1))
          if(h>.38&&abs(x)<6.48)block(x,z,w*1.56,d*1.56,h)
        }
        for(let j=0;j<(lite?66:250);j++){
          const x=s*R(1.72,4.4),z=R(-27.3,15)
          const w=R(.028,.23)
          stone(x,hill(x,z)-.02,z,w,R(.28,.7)*w,w*R(.54,.97),0,R(.54,1.25))
        }
        for(let j=0;j<(lite?134:260);j++){
          const x=s*R(1.84,7.76),z=R(-29,14)
          const room=clear(x,z)?.32:min(1,sat((abs(x)-1.62)*.84))
          const size=R(.29,.97)*room
          fern(x,z,size,R()<.41?3:4)
        }
        // Fallen splintered branches, partly buried in moss.
        for(let j=0;j<(lite?8:19);j++){
          const x=s*R(2.16,5.68),z=R(-28,13)
          if(clear(x,z))continue
          const pts=[],L=R(.44,1.9)
          for(let k=0;k<6;k++){
            const ax=x+R(-.076,.076)+k*.055*s
            const az=z+L*k/5
            pts.push(V(ax,hill(ax,az)+.04,az))
          }
          const wood=batch('cedar',x,z)
          limb(wood,pts,[.056,.062,.05,.032,.027,.01],5,.91)
          limb(wood,[pts[1],pts[3].clone().add(V(-.16,.03,0)),pts[4].clone().add(V(-.34,.03,0))],[.03,.018,.005],4,.9)
        }
      }
      puddles()
    }
    if(chapter===3){
      for(let i=0;i<27;i++){
        const x=R(-11.7,11.7),z=R(6.6,14),w=R(.05,.42)
        if(abs(x)>4)stone(x,hill(x,z)-.05,z,w,w*.75,w*.76,1)
      }
      // Drowned sugi stumps with broken crowns emerge through the lake.
      for(let i=0;i<21;i++){
        const x=(i%2?1:-1)*R(11.9,19.4),z=R(-33,4)
        if(x<0&&z<-20&&z>-28)continue
        const wood=batch('cedar',x,z)
        const h=R(.65,3.68),w=R(.12,.33)
        const tip=V(x+R(-.35,.35),h,z+R(-.35,.35))
        limb(wood,[V(x,-1,z),V(x,.1,z),tip,tip.clone().add(V(.08,.19,-.09))],[w*1.5,w,w*.62,.002],8,.68,.28)
        for(let j=0;j<4;j++){
          const a=j*1.57
          const u=V(cos(a)*w*.4,.027,sin(a)*w*.4)
          const p=tip.clone().add(u)
          const q=tip.clone().addScaledVector(u,2).add(V(0,R(.22,.84),0))
          limb(wood,[p,q],[w*.31,.003],4,.83)
        }
      }
      waterfall()
    }
  }
  const wave=`
    float rand(vec2 p){
      vec3 h=fract(p.xyx*vec3(.1031,.1030,.0973));
      h+=dot(h,h.yzx+33.33);return fract((h.x+h.y)*h.z);
    }
    float noise2(vec2 p){
      vec2 f=fract(p);
      vec2 i=floor(p);
      f=f*f*(3.-2.*f);
      return mix(mix(rand(i),rand(i+vec2(1,0)),f.x),
        mix(rand(i+vec2(0,1)),rand(i+vec2(1)),f.x),f.y);
    }
  `
  function effect(b,name,frag,extras={}){
    const m=new T.ShaderMaterial({
      uniforms:{clock:time,...T.UniformsUtils.clone(T.UniformsLib.fog)},
      transparent:true,depthWrite:false,fog:true,side:T.DoubleSide,
      vertexShader:`
        varying vec2 st;
        varying vec3 wp;
        varying vec3 N;
        #include <fog_pars_vertex>
        void main(){
          st=uv;wp=(modelMatrix*vec4(position,1.)).xyz;N=normal;
          vec4 mvPosition=viewMatrix*vec4(wp,1.);
          gl_Position=projectionMatrix*mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader:`
        varying vec2 st;
        varying vec3 wp;
        varying vec3 N;
        uniform float clock;
        #include <fog_pars_fragment>
        ${wave}
        void main(){
          vec3 view=normalize(cameraPosition-wp);
          ${frag}
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
      ...extras
    })
    m.forceSinglePass=true
    const mesh=b.finish(m,name,false)
    mesh.receiveShadow=false
    scene.add(mesh)
    return mesh
  }
  function puddles(){
    const pools=new Sector()
    for(const s of [-1,1])for(let i=0;i<22;i++){
      const x=s*R(1.54,3.2),z=R(-27,13)
      if(z>-17&&z<-7)continue
      const y=ground(x,z)-.009,w=R(.16,.53),d=R(.38,1.42)
      pools.grid(1,1,(u,v)=>pools.vert(x+(u-.5)*w*2,y,z-(v-.5)*d*2,u,v))
    }
    effect(pools,'Forest floor • pooled rain',`
      vec2 off=st*2.-1.;
      float edge=1.-length(off)+.49*(noise2(wp.xz*4.)-.65)+.12*(noise2(wp.xz*29.)-.5);
      if(edge<=.0)discard;
      vec2 p=wp.xz*5.;
      float rest=rand(floor(p));
      float dt=fract(clock*1.6+rest*19.);
      float ring=length(fract(p)-.5)-dt*.48;
      float ripple=sin(ring*65.)*exp(-abs(ring)*14.)*(1.-dt);
      vec3 normalUp=normalize(vec3(.064*ripple,1.,.085*ripple));
      vec3 ray=reflect(-view,normalUp);
      float gap=smoothstep(.26,.81,noise2(ray.xz*18.+wp.xz*.26)+ray.y*.48);
      float f=pow(1.-abs(dot(view,normalUp)),3.);
      float sky=pow(max(0.,dot(ray,normalize(vec3(.37,.64,-1.)))),32.);
      vec3 c=mix(vec3(.007,.013,.017),vec3(.087,.164,.228),gap*(.36+.74*f))+vec3(.53,.75,1.)*(sky+.24*abs(ripple));
      gl_FragColor=vec4(c,.83*smoothstep(.0,.09,edge));
    `)
  }
  function waterfall(){
    const falls=new Sector()
    for(let j=0;j<3;j++){
      const x=-13.36-j*.31,z=-24+j*.64
      falls.grid(lite?12:19,lite?14:24,(u,v)=>{
        const y=11.3-v*v*11.5
        const span=(u-.5)*(3.5+.7*v)
        falls.vert(x+v*1.24+.14*sin(17*u)-.51*span,y,z+span,u+j,v)
      })
    }
    // Keep the lip of the falls in front of the rock face at every LOD.
    for(const side of [-1,1]){
      for(let j=0;j<14;j++){
        const w=solid(.5,1.42),h=solid(2.37,6.25)
        const z=-23.4+side*solid(2.18+w,5.31)
        const x=-14.06-.51*(z+23.4)+solid(-.48,1.31)
        stone(x,h-.46,z,w,h,w*.88,2,R(.65,1.21),-.47)
      }
    }
    stone(-16.43,4.91,-23.38,2.14,6.86,5.68,2,.79,-.47)
    stone(-15.98,8.07,-23.75,1.74,3.28,3.86,2,.67,-.47)
    for(let j=0;j<13;j++){
      const z=-23.4+R(-3.1,3.1)
      stone(-14.68-.5*(z+23.4),4.41,z,.61,R(4.85,7.27),R(.6,1.42),2,.71,-.47)
    }
    // Sedge and ferns grow on ledges along the soaked rock face.
    for(const side of [-1,1])for(let i=0;i<12;i++){
      const z=-23.4+side*R(2.07,4.31),y=R(.31,7.86),x=-14.61-.51*(z+23.4)
      const w=R(.89,1.68),h=R(.51,1.09)
      stone(x,y,z,w,h,w*.84,1,.97,-.47)
      const leaf=batch('leaves',x,z)
      for(let j=0;j<5;j++){
        const q=V(x+w*.54,y+h*.55,z+w*.29)
        spray(leaf,q,j%2?4:3,R(-.51,1.43),R(.46,1.11),R(.32,.68),R(.14,1.31),R(-.3,.3),.82,.58)
      }
    }
    effect(falls,'Reservoir • falling spillway',`
      float v=st.y;
      vec2 drift=vec2(st.x*23.+sin(st.y*6.)*.31,(v-clock*.54)*9.);
      float a=.55*noise2(drift)+.31*noise2(drift*2.56)+.14*noise2(drift*6.);
      float mist=smoothstep(.86,.99,v);
      float k=smoothstep(.05,.41,a)*smoothstep(.0,.16,min(fract(st.x),1.-fract(st.x)));
      vec3 c=vec3(.4,.68,.94)*(a*.6+.16+mist*.17);
      gl_FragColor=vec4(c,k*(.54+.32*mist)*smoothstep(.0,.16,v));
    `)
    const mist=new Sector()
    for(let j=0;j<14;j++){
      const x=R(-13,-11),z=R(-26,-20.8),w=R(1.5,3.9),h=R(.68,2.4)
      mist.grid(1,1,(u,v)=>mist.vert(x-(u-.5)*w*.52,v*h-.1,z+(u-.5)*w,u,v))
    }
    effect(mist,'Reservoir • mist',`
      float a=1.-length((st-vec2(.5,.34))*vec2(2.,1.55));
      float density=.61*noise2(wp.zy*3.-clock*.49)+.39*noise2(wp.zy*7.-clock*1.84);
      gl_FragColor=vec4(.42,.65,.87,smoothstep(0.,.82,a)*density*.52);
    `)
  }
  function cavern(){
    // Roughly wave-worn ravine, draped with calcite, plant roots and debris.
    for(let row=0;row<5;row++){
      const zhat=15-row*10
      const sink=(x,z)=>hypot((x-.84)/3.33,(z+17)/3.82)
      const b=batch('shale',0,zhat-5)
      b.grid(40,20,(u,v)=>{
        const x=(u-.5)*20,z=zhat-v*10
        const y=9.6-.029*x*x+.42*sin(x*.73-z*.27)+.38*cos(z*.96)+R(-.4,.4)
        const glint=max(0,1-abs(sink(x,z)-1))
        b.vert(x,y,z,x*.31,-z*.31,.39+.61*glint,.79,.87,1)
      },(i,j)=>sink((i-.5)*.5-10,zhat-(j-.5)*.5)<1)
      for(const s of [-1,1]){
        const wall=batch('shale',s*9,zhat-5)
        wall.grid(lite?12:28,lite?13:26,(u,v)=>{
          const z=zhat-u*10,y=v*11-.9
          const x=s*(9.51+.63*sin(z*.79+y*.16)+.26*cos(z*2.24-y*.54)+R(-.22,.22))
          const glow=.57*sat(1-abs(z+17)*.14)
          wall.vert(x,y,z,z*.31,y*.31,(.47+.52*sin(v*PI)+glow)*R(.81,1.19),.72,.92,1)
        })
      }
    }
    for(const s of [-1,1]){
      for(let j=0;j<94;j++){
        const z=solid(-35,16),x=s*solid(7.92,10.3)
        const w=solid(.6,2.45),h=solid(1.1,6.24),y=solid(.42,5.85)
        stone(x,y,z,w,h,w*solid(.51,1.14),2,R(.48,.96))
        if(y<h+1.66&&abs(x)-w<8)block(x,z,w*1.64,w*1.47,h+y)
      }
      for(let j=0;j<(lite?32:76);j++){
        const x=R(-10,10),z=s>0?R(15,18):R(-38,-34),h=R(2,8)
        stone(x,R(1,8),z,R(1,3),h,R(1.1,2.1),1,.56)
      }
      for(let j=0;j<130;j++){
        const x=s*solid(5.48,9),z=solid(-34,14),w=solid(.21,1.01),h=solid(.18,.75)
        stone(x,-.14,z,w,h,w*.8,1,.91)
        if(h>.46)block(x,z,w*1.56,w*1.36,h)
      }
    }
    for(let j=0;j<(lite?77:202);j++){
      const x=R(-8,8),z=R(-33,14)
      if(hypot((x-.84)/3.33,(z+17)/3.82)<.91)continue
      const y=9.73-.021*x*x, len=R(.53,2.22)+abs(x)*.147, r=len*R(.072,.28)
      const q=V(x,y+.58,z)
      const path=[q],radius=[r*1.42]
      for(let k=1;k<=6;k++){
        const v=k/6
        path.push(V(x+R(-.08,.08)*v,y-len*v,z+R(-.08,.08)*v))
        radius.push(r*(1-v)**1.22*R(.7,1.12))
      }
      limb(batch('shale',x,z),path,radius,7,R(.43,.89),.39)
    }
    for(let i=0;i<34;i++){
      const angle=i*tau/34
      const x=.84+3.32*cos(angle),z=-17+3.78*sin(angle)
      stone(x,10.66,z,R(.45,1.15),R(1.29,2.31),R(.48,1.2),2,1.14)
      // Tangled, thin dry roots penetrate the aperture.
      const cord=[],radius=[]
      const len=R(1.07,3.85)
      for(let k=0;k<11;k++){
        cord.push(V(x+.14*sin(k*.62+angle),10.41-k*.1*len,z+.13*cos(k*.82-angle)))
        radius.push(.035*(1-k*.093))
      }
      limb(batch('cedar',x,z),cord,radius,4,.73)
    }
    const shaft=new Sector()
    for(let j=0;j<7;j++){
      const radius=j===0?2.77:R(.14,.83),phase=R(0,tau)
      const dx=j===0?0:1.65*cos(phase),dz=j===0?0:1.86*sin(phase)
      shaft.grid(40,4,(u,v)=>{
        const a=u*tau,r=radius*(1.36-.45*v)
        shaft.vert(-1.68+dx+v*2.5+r*cos(a),11.27*v-.74,-14.2+dz-v*2.8-r*sin(a),u,v)
      })
    }
    const rays=effect(shaft,'Cenote • moon shaft',`
      float soft=pow(abs(dot(normalize(N),view)),1.43);
      float dust=.74+.35*noise2(vec2(st.x*15.+clock*.091,st.y*2.-clock*.11));
      float fade=smoothstep(.0,.12,st.y)*(.38+st.y*st.y);
      gl_FragColor=vec4(.24,.51,.81,soft*dust*fade*.23);
    `,{side:T.FrontSide,blending:T.AdditiveBlending,fog:false})
    rays.renderOrder=4
    const opening=new Sector()
    opening.grid(1,1,(u,v)=>opening.vert((u-.5)*11,12.18,-17-(v-.5)*11,u,v))
    effect(opening,'Cenote • light',`
      float f=1.-smoothstep(.04,.61,length(st-.5));
      gl_FragColor=vec4(vec3(.38,.66,.91)*(1.+f*3.),f);
    `,{fog:false})
    const glow=new T.PointLight(0x9cdcff,49,15,1.83)
    glow.position.set(.47,6.43,-16.62)
    scene.add(glow)
  }
  if(chapter===4)cavern()
  else valley()
  terrain()
  const group=new T.Group()
  group.name='Mountain • '+chapter
  const used=new Set()
  const chunks=[]
  for(const [key,b] of batches){
    const mat=key.split('_')[0]
    const mesh=b.finish(mats[mat],key,mat==='cedar'&&chapter===1&&!lite)
    mesh.matrixAutoUpdate=false
    used.add(mat)
    chunks.push(mesh)
    group.add(mesh)
  }
  for(const [key,m] of Object.entries(mats)){
    if(!used.has(key)){ m.map?.dispose();m.normalMap?.dispose();m.dispose() }
  }
  scene.add(group)
  animate((t,dt,p)=>{
    time.value=t
    if(!p)return
    for(const mesh of chunks){
      const g=mesh.geometry.boundingSphere
      mesh.visible=abs(g.center.z-p.z)<g.radius+(soft?28:41)
    }
  })
  return group
}
