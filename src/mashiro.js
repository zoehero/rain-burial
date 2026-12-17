import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {asset} from './assets.js'
import {createMotion} from './character-motion.js'

function shade(m,low,moisture) {
  const a=m.material,name=a.name
  const hair=/_Hair$/.test(name), skin=/_Head$/.test(name)
  const cloth=/_Body$/.test(name)
  m.frustumCulled=false
  m.castShadow=!low
  m.receiveShadow=!low
  if(a.map){
    a.map.anisotropy=low?2:8
    // The face atlas has very tight UV islands. Coarser mip levels bleed
    // neighbouring colours into the cheeks even at portrait distance.
    if(skin){
      a.map.minFilter=T.LinearFilter
      a.map.generateMipmaps=false
    }
    // Retain some colour in the unlit interior chapters.
    a.emissiveMap=a.map
    a.emissive.setScalar(skin?.048:hair?.018:.032)
  }
  if(!low&&(hair||cloth||skin)){
    a.onBeforeCompile=shader=>{
      shader.uniforms.rainAmount=moisture
      shader.vertexShader='varying vec3 vBody;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vBody=position;')
      shader.fragmentShader='varying vec3 vBody; uniform float rainAmount;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 cell=vBody*vec3(120.,94.,120.);
        vec3 seed=fract(floor(cell)*vec3(.1031,.1136,.0973));
        seed+=dot(seed,seed.yxz+31.71);
        seed=fract((seed.xxy+seed.yxx)*seed.zyx);
        vec3 p=fract(cell)-(.26+.48*seed);
        float pearl=1.-smoothstep(.028,.088,length(p));
        float facing=max(0.,dot(normal,normalize(vViewPosition)));
        outgoingLight+=vec3(.28,.40,.52)*rainAmount*pearl*step(.68,seed.y)*(.17+.52*facing);
        ${hair?'outgoingLight+=vec3(.045,.054,.066)*pow(1.-facing,3.)*(.5+.65*rainAmount);':''}
        #include <opaque_fragment>`)
    }
    a.customProgramCacheKey=()=>hair?'wetHair':'wetSurface'
  }
  const dry=a.color.clone(), r=a.roughness
  const damp=skin?.94:cloth?.79:hair?.76:.87
  return wet=>{
    a.roughness=T.MathUtils.lerp(r,Math.max(.2,r*(hair?.79:.63)),wet)
    a.color.copy(dry).multiplyScalar(T.MathUtils.lerp(1,damp,wet))
  }
}

// Story names stay independent of the artists' filenames.
const actors={
  mashiro:{name:'真白',file:'daiyan.glb',camera:true},
  mio:{name:'澪',file:'mio.glb',camera:false}
}

export async function makeMashiro({low=false,role='mashiro'}={}) {
  const actor=actors[role],loader=new GLTFLoader()
  const [model,prop]=await Promise.all([
    loader.loadAsync(asset(actor.file)),
    actor.camera?loader.loadAsync(asset('heroCamera.glb')):null
  ])
  const root=new T.Group(),camera=prop?.scene
  root.name=actor.name
  root.add(model.scene)
  model.scene.rotation.y=Math.PI
  if(camera){
    camera.name='Antique camera'
    root.add(camera)
  }
  const moisture={value:0},fits=[]
  model.scene.traverse(o=>{
    if(o.isSkinnedMesh)fits.push(shade(o,low,moisture))
  })
  const animate=createMotion(root,model,camera)
  function update(dt,state={}){
    animate(dt,state)
    const rain=T.MathUtils.clamp(state.wet||0,0,1)
    if(moisture.value!==rain){
      moisture.value=rain
      for(const apply of fits)apply(rain)
    }
  }
  update(0)
  return {root,update}
}
