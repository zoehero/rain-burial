import * as T from 'three'
const noise=`
float hash(vec2 p){
 vec3 p3=fract(p.xyx*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);
}
float noise2(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
`
const post=/*glsl*/`
uniform sampler2D source,depth;
uniform vec2 pixel,pan;
uniform float clock,pain,danger,plate,flash,power,beam,indoors;
varying vec2 U;
${noise}
float Z(vec2 uv){return 5./(100.-texture2D(depth,uv).r*99.95);}
vec3 tone(vec3 c){
 c=max(vec3(.0),c);
 c=pow((c*(2.05*c+.072))/(c*(2.12*c+.65)+.17),vec3(.48));
 c=c*vec3(.9,1.,.99)+vec3(.004,.014,.02);
 float l=dot(c,vec3(.22,.69,.09));
 return mix(c,vec3(l)*vec3(.77,1.,1.02),.08+plate*.44);
}
void main(){
 vec2 a=U-.5;
 float rad=dot(a,a), v=rad*2.;
 float warp=(.0004+.0038*danger)*danger;
 vec2 uv=U+a*(.015+plate*.055)*rad+warp*vec2(sin(32.*U.y+clock*4.8),sin(45.*U.x-clock*4.));
 vec2 shift=a*(.002+danger*.012+pain*.028+plate*.003)*v;
 float z=Z(uv);
 vec3 c=texture2D(source,uv).rgb;
 c.rb=vec2(texture2D(source,uv+shift).r,texture2D(source,uv-shift).b);
 float ao=.0;
 vec3 glow=vec3(.0);
 float spread=clamp(21./max(.8,z),2.,15.);
 float dof=smoothstep(14.,38.,z)*.54+(1.-smoothstep(.08,.7,z))*.55;
 #ifndef LITE
 for(int j=0;j<9;j++){
  float i=float(j),r=(i+1.)/9.;
  vec2 dir=vec2(sin(i*2.4),cos(i*2.4));
  float delta=z-Z(uv+dir*pixel*spread*sqrt(r));
  ao+=smoothstep(.022,.16,delta)*(1.-smoothstep(.35,1.2,delta));
  vec3 s=texture2D(source,uv+dir*pixel*(4.+r*12.)).rgb;
  glow+=min(vec3(2.),max(vec3(0.),s-.34));
  c+=texture2D(source,uv+dir*pixel*(.4+dof*3.)+pan*(r-.5)).rgb*.09;
 }
 c=c/1.81*(1.-.054*ao)+glow*.036;
 #endif
 float shaft=exp(-16.*dot(a*vec2(1.5,1),a*vec2(1.5,1)));
 float veil=(noise2(U*vec2(4.,8.)+vec2(clock*.083,0.))+.45*noise2(U*vec2(9.,14.)+clock*.06));
 c+=vec3(.05,.12,.14)*(1.-exp(-z*.07))*(.08+.37*veil)*mix(1.,.34,indoors);
 c+=vec3(.05,.068,.079)*shaft*beam*min(1.,z*.14)*(.38+veil);
 c=tone(c*power);
 c*=1.-(.61+plate*.32)*pow(v,1.22);
 c*=1.-.25*danger*v;
 c+=vec3(.54,.014,.007)*(pain+.075*danger)*v;
 c+=vec3(.82,.94,1.)*flash*flash;
 float grain=hash(gl_FragCoord.xy+fract(clock)*31.)-.5;
 c+=grain*(.032+plate*.024+danger*.056);
 gl_FragColor=vec4(c,1.);
}
`
export function grading(renderer,low){
 const target=new T.WebGLRenderTarget(2,2,{type:renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType,depthTexture:new T.DepthTexture(2,2)})
 const scene=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,0,1)
 const u={source:{value:target.texture},depth:{value:target.depthTexture},pixel:{value:new T.Vector2()},pan:{value:new T.Vector2()}}
 for(const n of 'clock pain danger plate flash power beam indoors'.split(' '))u[n]={value:0}
 const mat=new T.ShaderMaterial({uniforms:u,defines:low?{LITE:1}:{},vertexShader:'varying vec2 U; void main(){U=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:post,depthWrite:false,depthTest:false})
 const plane=new T.Mesh(new T.PlaneGeometry(2,2),mat)
 scene.add(plane)
 return {resize(w,h){target.setSize(w,h);u.pixel.value.set(1/w,1/h)},
 draw(world,game,dy){
  const {camera,scene:objects}=world
  u.danger.value=game.combat.fear;u.clock.value=game.time;u.pain.value=game.hurt+Math.max(0,.24-game.combat.hp/100)
  u.flash.value=game.flash;u.power.value=game.cfg.light*1.04;u.plate.value=game.aim;u.indoors.value=game.chapter%2===0?1:0
  u.beam.value=game.lamp?1:0;u.pan.value.set(Math.max(-.022,Math.min(.022,dy*.06)),0)
  renderer.setRenderTarget(target);renderer.render(objects,camera)
  world.metrics={...renderer.info.render,width:target.width,height:target.height}
  renderer.setRenderTarget(null);renderer.render(scene,cam)
 },dispose(){target.dispose();plane.geometry.dispose();mat.dispose()}}
}
export function effects(ctx) {
 const {scene,chapter,camera,low,animate}=ctx
 const out=chapter%2!==0
 let t={value:0}
 const sky=new T.Mesh(new T.SphereGeometry(76,40,24),new T.ShaderMaterial({
  depthWrite:false,side:T.BackSide,uniforms:{clock:t,fogTint:{value:scene.fog.color}},
  vertexShader:'varying vec3 ray; void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`uniform vec3 fogTint;varying vec3 ray;uniform float clock;
  ${noise}
  void main(){
   vec3 d=normalize(ray);
   float dist=distance(d,normalize(vec3(9.,15.,-27.)));
   float fog=1.-smoothstep(.01,.62,abs(d.y));
   vec2 uv=d.xz/(.25+max(d.y,0.))*3.+clock*.007;
   float cloud=.6*noise2(uv)+.28*noise2(uv*2.8)+.12*noise2(uv*7.);
   vec3 col=mix(vec3(.006,.018,.03),fogTint,fog);
   col+=vec3(.55,.8,1.)*(.013+.14*exp(-3.4*dist)+1.3*exp(-15.*dist)+2.7*(1.-smoothstep(.038,.04,dist)))*(.9-cloud*.86);
   gl_FragColor=vec4(col,1.);
  }`}))
 sky.renderOrder=-99;scene.add(sky)
 animate(time=>{sky.position.copy(camera.position);t.value=time})
 if(out){
  const count=low?1450:4000,v=[]
  for(let i=0;i<count;i++){
   const x=Math.random()*20-10,y=Math.random()*12,z=Math.random()*20-10
   v.push(x,y,z,x,y+.24+Math.random()*.26,z)
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(v,3))
  const rain=new T.LineSegments(geo,new T.ShaderMaterial({uniforms:{time:t},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
   vertexShader:`uniform float time;varying float alpha;void main(){
    vec3 p=position;
    float dt=mod(time,120.);
    float seed=fract(sin(p.x*212.2+p.z*71.9)*6412.);
    float offset=mod(float(gl_VertexID),2.);
    p.y=mod(p.y-(10.+seed*4.)*dt,12.)-5.;
    p.xz=mod(p.xz+vec2(10.)-cameraPosition.xz,20.)-10.;
    p.x+=.13*p.y+sin(time*.93)*.24;
    p+=cameraPosition;
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    alpha=(.035+seed*.15)*offset*smoothstep(.4,2.,gl_Position.w);
   }`,fragmentShader:'varying float alpha;void main(){gl_FragColor=vec4(.36,.53,.63,alpha);}' }))
  rain.frustumCulled=false;scene.add(rain)
 }
 // Local banks of moving mist between trunks and just above the waterline.
 const fog=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{clock:t,amount:{value:chapter===2?.034:chapter===4?.12:.14}},
  vertexShader:`varying vec2 v;varying float a;
  void main(){
   v=uv;
   vec4 mv=modelViewMatrix*instanceMatrix*vec4(position,1.);
   a=smoothstep(1.,6.,-mv.z)*(1.-smoothstep(14.,33.,-mv.z));
   gl_Position=projectionMatrix*mv;
  }`,
  fragmentShader:`varying vec2 v;varying float a; uniform float amount,clock;
  ${noise}
  void main(){
   vec2 p=v*vec2(5.,2.)-vec2(clock*.11,0.);
   float f=.66*noise2(p)+.34*noise2(p*2.+clock*.09);
   gl_FragColor=vec4(.17,.28,.33,a*amount*f*(1.-smoothstep(.13,.5,length(v-.5))));
  }`}),19)
 for(let i=0;i<19;i++){
  const x=Math.sin(i*7.3)*4,z=7-2.53*i
  fog.setMatrixAt(i,new T.Matrix4().makeRotationY(Math.sin(i)*.79).scale(new T.Vector3(15,3.1,1)).setPosition(x,ctx.ground(x,z)+.9,z))
 }
 scene.add(fog)
 const dots=new T.BufferGeometry(),particles=[]
 for(let j=0;j<370;j++)particles.push(Math.random()*18-9,Math.random()*5,12-Math.random()*54)
 dots.setAttribute('position',new T.Float32BufferAttribute(particles,3))
 const motes=new T.Points(dots,new T.ShaderMaterial({uniforms:{clock:t},transparent:true,blending:T.AdditiveBlending,depthWrite:false,
  vertexShader:`uniform float clock;varying float b;void main(){
   vec3 p=position;p.x+=.37*sin(clock*.6+p.z*6.);p.y+=.45*sin(p.x+clock*.44);
   vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;
   gl_PointSize=clamp(10./-mv.z,1.,6.);b=(.27+.21*sin(p.x*2.+clock*2.))*(1.-smoothstep(5.,19.,-mv.z));
  }`,fragmentShader:`varying float b;void main(){gl_FragColor=vec4(.7,.81,.78,b*(1.-smoothstep(.01,.48,length(gl_PointCoord-.5))));}`}))
 scene.add(motes)
}
