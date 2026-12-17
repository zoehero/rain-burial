// Water for the reservoir and the cenote. All colour calculations are in linear space.
import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'

// Periodic capillary spectrum. Pack analytic slopes (RG), crest height (B) and
// curvature (A) in one mipmapped tile, independent of frame time or resolution.
function waveTexture() {
  const n=192, pixels=new Uint8Array(n*n*4), field=new Float32Array(pixels.length)
  const tau=2*Math.PI
  let seed=5142
  const roll=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  for(let i=0;i<56;i++){
    const k=Math.exp(1.08+roll()*2.95)
    const a=roll()*tau
    const x=Math.round(Math.cos(a)*k), y=Math.round(Math.sin(a)*k)
    const amp=Math.pow(k,-.28), phase=roll()*tau
    for(let j=0;j<n;j++)for(let l=0;l<n;l++){
      const p=(l*x+j*y)*tau/n+phase, u=Math.cos(p)*amp,v=Math.sin(p)*amp
      const index=(j*n+l)*4
      field[index]+=u*x/k
      field[index+1]+=u*y/k
      field[index+2]+=v/k
      field[index+3]+=v*k
    }
  }
  const scale=[24,24,104,.87]
  for(let j=0;j<pixels.length;j++) pixels[j]=Math.min(255,Math.max(0,127.5+field[j]*scale[j%4]))
  const tex=new T.DataTexture(pixels,n,n,T.RGBAFormat)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.magFilter=T.LinearFilter
  tex.minFilter=T.LinearMipmapLinearFilter
  tex.generateMipmaps=true
  tex.needsUpdate=true
  return tex
}

const rain = /*glsl*/`
uniform float time;
vec3 drop(vec2 cell){
  vec3 a=fract(cell.xyx*vec3(.1031,.103,.0973));
  a+=dot(a,a.yzx+33.33);
  return fract((a.xxy+a.yzz)*a.zyx);
}
vec3 impact(vec2 cell){
  vec3 h=drop(cell);
  float cycle=time*CYCLE+h.z;
  return vec3(.5+(drop(cell+floor(cycle)*3.47).xy-.5)*.44,fract(cycle));
}
`

const vertexShader=/*glsl*/`
uniform mat4 textureMatrix;
varying vec4 mirror;
varying vec3 wpos;
void main(){
  mirror=textureMatrix*vec4(position,1.);
  wpos=(modelMatrix*vec4(position,1.)).xyz;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}
`

const surface=/*glsl*/`
uniform sampler2D tDiffuse;
uniform sampler2D slopes;
uniform vec3 fogTint;
uniform float fogScale;
uniform float flashlight;
uniform vec4 steps[WAKE_COUNT]; // XZ, creation time, amplitude
uniform vec4 lamps[4];           // world position, signed luminance
varying vec4 mirror;
varying vec3 wpos;
`+rain+/*glsl*/`
vec2 showers(vec2 p){
  vec3 drop=impact(floor(p));
  vec2 dv=fract(p)-drop.xy;
  float radius=length(dv);
  float offset=radius-drop.z*RIPPLE_SPEED;
  // Two expanding fronts, fading before they can encounter adjacent cells.
  float ring=sin(100.*offset)*exp(-510.*offset*offset);
  return dv/(radius+.011)*ring*(1.-smoothstep(.01,.274,radius))*(1.-smoothstep(.32,.55,drop.z));
}

void main(){
  vec3 V=cameraPosition-wpos;
  float d=length(V);
  V/=d;
  vec2 xz=wpos.xz;
  vec2 u=xz*vec2(.18,.4)+vec2(.016,.054)*time;
  vec4 field=texture2D(slopes,u)-.5;
  vec4 fine=texture2D(slopes,vec2(xz.y*.85+xz.x*.4,xz.x*.61)+vec2(-.077,.031)*time)-.5;
  vec2 grad=field.xy*vec2(.12,.20)+fine.yx*.066;
  float rolloff=1.-smoothstep(1.7,18.,d);
  float splash=0.;
  if(d<18.){
    vec2 rainGradient=showers(xz*GRID);
    #if !defined(CAVE) && !defined(SIMPLE)
      rainGradient+=.71*showers(xz.yx*1.17-15.4).yx;
    #endif
    grad+=.098*rolloff*rainGradient;
    splash=.036*dot(rainGradient,rainGradient)*rolloff;

    for(int i=0;i<WAKE_COUNT;i++){
      float age=time-steps[i].z;
      if(age>=0. && age<2.15){
        vec2 dp=xz-steps[i].xy;
        float r=length(dp);
        float wave=r-.093-.84*age;
        float body=exp(-18.*wave*wave);
        float weight=steps[i].w*(1.-smoothstep(.02,2.15,age));
        float pressure=sin(35.*wave)*body*weight;
        grad+=dp/(r+.01)*pressure*.17;
        splash+=abs(pressure)*.023;
      }
    }
  }
  #ifdef CAVE
    grad*=.57;
    float depth=.206;
    float foam=0.;
    vec3 pigment=vec3(.0031,.0115,.0148);
    // Blue light falling vertically through the broken ceiling.
    vec2 shaft=xz-vec2(.47,-16.62);
    float scatter=exp(-.052*dot(shaft,shaft));
    pigment+=vec3(.019,.056,.083)*scatter*(.75+abs(.52*field.a+.71*fine.z));
  #else
    float depth=max(0.,-.164+.6*clamp((7.-xz.y)/12.,0.,1.)-.6*clamp((-xz.y-26.)/10.,0.,1.));
    vec2 foot=mat2(.892,-.453,.453,.892)*(xz-vec2(-12.43,-23.36));
    float fall=length(foot/vec2(1.32,3.06));
    float churn=1.-smoothstep(.03,1.75,fall);
    grad*=1.+churn*3.;
    float froth=field.z+fine.z+.53*fine.w;
    float foam=churn*smoothstep(-.3,.25,froth+.72-fall*.69);
    vec3 pigment=mix(vec3(.015,.026,.027),vec3(.0028,.0092,.012),smoothstep(.01,.47,depth));
  #endif
  vec3 N=normalize(vec3(grad.x,1.,grad.y));
  vec3 R=reflect(-V,N);
  float nv=clamp(dot(N,V),0.,1.);
  float fresnel=.13+.80*pow(1.-nv,3.8);

  // Forward scattering is strongest when the player-aimed lamp grazes a ripple.
  vec3 eye=(viewMatrix*vec4(V,0.)).xyz;
  float beam=flashlight*pow(max(0.,eye.z),18.)/(1.+.032*d*d);
  float caustic=.42+abs(field.w+.52*field.z+fine.w);
  pigment+=vec3(.022,.035,.04)*caustic*beam;
  #ifdef SIMPLE
    // Reflections of the two dominant landmarks, without rendering the scene again.
    vec3 reflection=fogTint*(.49+.49*smoothstep(-.1,.38,R.y)+.18*field.z);
    #ifdef CAVE
      vec2 toward=vec2(.47,-16.62)-xz;
      float ahead=clamp(dot(toward,R.xz),0.,19.);
      float offset=length(toward-R.xz*ahead);
      reflection+=vec3(.044,.11,.16)*smoothstep(.1,1.,ahead)*
                 (1.-smoothstep(0.,3.31,offset))*smoothstep(.0,.21,R.y);
    #else
      vec2 reflectedRay=mat2(.892,-.453,.453,.892)*R.xz;
      float across=foot.x/max(.05,-reflectedRay.x);
      float offset=abs(foot.y+across*reflectedRay.y);
      float mist=(1.-smoothstep(1.,2.85,offset))*(1.-smoothstep(4.7,7.4,across*R.y))*
                 smoothstep(0.,.5,-reflectedRay.x)*smoothstep(-.1,.05,R.y);
      reflection+=vec3(.21,.33,.4)*mist*(.63+field.z*.52);
    #endif
  #else
    vec2 uv=mirror.xy/mirror.w;
    vec2 distortion=(viewMatrix*vec4(grad.x,0.,grad.y,0.)).xy;
    distortion.y+=.72*dot(grad,V.xz);
    uv+=distortion*vec2(.077,.196);
    vec3 reflection=texture2D(tDiffuse,clamp(uv,.001,.999)).rgb;
    float edge=min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y));
    reflection=mix(fogTint*.72,reflection,smoothstep(-.012,.011,edge));
  #endif
  vec3 water=mix(pigment,reflection*vec3(.82,.93,.97),fresnel);

  #ifndef CAVE
    // A wide lunar lobe with a broken, tighter glint on wind-facing crests.
    float moon=dot(R,normalize(vec3(.33,.48,-1.)));
    float moonSharp=pow(max(moon,0.),192.);
    water+=vec3(.58,.83,1.)*(.027*pow(max(moon,0.),18.)+.32*moonSharp);
  #endif
  // Each lamp creates an elongated path of glints. The cooler shaft has negative w.
  for(int i=0;i<4;i++) {
    vec3 L=lamps[i].xyz-wpos;
    float attenuation=abs(lamps[i].w)/(3.+dot(L,L));
    vec3 H=normalize(V+normalize(L));
    float alignment=max(.0,dot(N,H));
    float spec=.025*pow(alignment,25.)+.54*pow(alignment,327.);
    vec3 tint=lamps[i].w<0.?vec3(.41,.73,1.):vec3(1.,.36,.082);
    water+=tint*spec*attenuation;
  }
  water+=splash*vec3(.6,.88,1.);
  water=mix(water,vec3(.35,.51,.53),foam*.86);
  float haze=1.-exp(-fogScale*fogScale*d*d);
  water=mix(water,fogTint,haze*.91);
  // Transmitted light from the mesh below vanishes exponentially with optical depth.
  float opacity=1.-(1.-fresnel)*.68*exp(-depth*5.6/max(.37,nv));
  gl_FragColor=vec4(water,clamp(opacity+foam,0.,1.));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

function beads(scene,defines,clock,level) {
  const points=[]
  const n=defines.CAVE ? 12 : 19
  for(let i=-n;i<=n;i++) for(let j=-n;j<=n;j++) points.push(i,0,j)
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,defines,
    uniforms:{time:clock,level:{value:level}},
    vertexShader:rain+/*glsl*/`
      uniform float level;
      varying float shine;
      void main(){
        vec2 cell=position.xz+floor(cameraPosition.xz*GRID);
        vec3 hit=impact(cell);
        float s=min(1.,hit.z*(5./CYCLE));
        vec2 pos=(cell+hit.xy)/GRID;
        vec4 eye=viewMatrix*vec4(pos.x,level+.24*s*(1.-s),pos.y,1.);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp(5./max(1.,-eye.z),1.,3.);
        shine=(1.-s)*(1.-smoothstep(1.,10.,length(eye.xyz)));
      }
    `,
    fragmentShader:/*glsl*/`
      varying float shine;
      void main(){
        vec2 f=gl_PointCoord*2.-1.;
        float spot=1.-smoothstep(.1,1.,dot(f,f));
        gl_FragColor=vec4(.43,.68,.82,spot*shine*.65);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const mesh=new T.Points(geometry,material)
  mesh.frustumCulled=false
  mesh.name='Raindrop crowns'
  scene.add(mesh)
  return mesh
}

export function makeLake(ctx) {
  const {chapter,scene,ground,animate,low,water}=ctx
  if(chapter!==3 && chapter!==4) return ()=>{}
  const cave=chapter===4
  const count=low ? 4 : 8
  const defines={WAKE_COUNT:count, GRID:cave?'0.82':'1.63',CYCLE:cave?'0.19':'0.77',RIPPLE_SPEED:cave?'1.12':'0.61'}
  if(cave) defines.CAVE=1
  if(low) defines.SIMPLE=1
  const shader={
    name:'Capillary waves',
    uniforms:{color:{value:null},tDiffuse:{value:null},textureMatrix:{value:new T.Matrix4()}},
    vertexShader,fragmentShader:surface
  }
  const bed=new T.PlaneGeometry(112,128)
  const lake=low ? new T.Mesh(bed,new T.ShaderMaterial(shader)) :
    new Reflector(bed,{shader,clipBias:.0005,textureWidth:608,textureHeight:342,multisample:0})
  const mat=lake.material
  mat.defines=defines
  mat.transparent=true
  lake.renderOrder=-48
  lake.rotation.x=-Math.PI/2
  lake.position.set(0,water,-14)
  lake.name='雨葬 • water mirror'
  const slopes=waveTexture()
  const steps=Array.from({length:count},()=>new T.Vector4(0,0,-99,0))
  const lamps=Array.from({length:4},()=>new T.Vector4(0,2,0,0))
  const clock={value:0}
  Object.assign(mat.uniforms,{
    time:clock,slopes:{value:slopes},steps:{value:steps},lamps:{value:lamps},
    flashlight:{value:1},
    fogTint:{value:scene.fog?.color || new T.Color(0x284052)},
    fogScale:{value:scene.fog?.density ?? .042},
  })
  scene.add(lake)
  const spray=beads(scene,defines,clock,water)
  if(!low){
    // Mirror renders omit the folded shadow and the long-haired spirit.
    // Reflector also disables shadow updates and hides the water during this pass.
    const mirror=lake.onBeforeRender.bind(lake)
    const vanish=[]
    let last=-1
    lake.onBeforeRender=(renderer,world,camera)=>{
      if(last>=0 && clock.value>=last && clock.value-last<1/25) return
      last=clock.value
      world.traverseVisible(o=>{
        if(o===spray || o.userData.spirit===3 || o.userData.spirit===4) {
          vanish.push(o)
          o.visible=false
        }
      })
      try { mirror(renderer,world,camera) }
      finally {
        for(const o of vanish) o.visible=true
        vanish.length=0
      }
    }
  }
  let lights, spot, lastX,lastZ, next=0, index=0
  animate((t,dt,p)=>{
    clock.value=t
    if(!lights){
      lights=[]
      scene.traverse(o=>{
        if(o.isPointLight) lights.push(o)
        if(o.isSpotLight) spot=o
      })
    }
    mat.uniforms.flashlight.value=spot?.visible && spot.intensity>.01 ? 1 : 0
    let i=0
    for(const lamp of lights){
      if(i>=4)break
      if(!lamp.visible || lamp.intensity<=.01)continue
      lamps[i++].set(lamp.position.x,lamp.position.y,lamp.position.z,lamp.intensity*(lamp.color.r<lamp.color.b?-1:1))
    }
    while(i<4) lamps[i++].w=0
    if(!p) return
    const {x,z,speed=0}=p
    const dx=x-(lastX??x), dz=z-(lastZ??z)
    lastX=x
    lastZ=z
    if(t<next || ground(x,z)>water) return
    const stride=speed>.1
    const side=stride ? (index%2?-1:1)*.125/Math.max(.001,Math.hypot(dx,dz)) : 0
    steps[index++%count].set(x+dz*side,z-dx*side,t,stride?Math.min(.94,.35+speed*.18):.17)
    next=t+(stride ? Math.min(.61,.68/speed) : 1.32)
  })
  return ()=>{
    lake.removeFromParent()
    spray.removeFromParent()
    slopes.dispose()
    spray.geometry.dispose()
    spray.material.dispose()
    bed.dispose()
    if(low) mat.dispose()
    else lake.dispose()
  }
}
