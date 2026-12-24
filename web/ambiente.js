import {fountain} from './fuente.js'
import {buildNow} from './arranque.js'
import {materialMap,vertexFinish,fragmentFinish} from './materiales.js'
import * as T from 'three'
import {texture} from './superficies.js'
import {random} from './plantas.js'
import {horizon} from './horizonte.js'
import {forestMaps} from './arbolado.js'
import {landscape,coat} from './paisaje.js'
import {skyDome} from './cielo.js'
import {reflections} from './chapa.js'

const smooth=T.MathUtils.smoothstep
const C=hex=>new T.Color(hex)

// Sombra de contacto y manchas de hierba. Se pintan una vez en el espacio
// del terreno, no por fotograma. Al acercarse se añade grano a escala fina.
function meadow({ground,trees,lots=[]},w){
 const {width,height}=ground.geometry.parameters
 const rng=random(87)
 return texture(1024,1024,ctx=>{
   ctx.fillStyle='#f7faff';ctx.fillRect(0,0,1024,1024)
   ctx.translate(512,512);ctx.scale(1024/width,-1024/height)
   function patch(x,y,a,b,color){
     ctx.save()
     ctx.translate(x,y);ctx.scale(a,b)
     const gradient=ctx.createRadialGradient(0,0,.12,0,0,1)
     gradient.addColorStop(0,color)
     gradient.addColorStop(1,'rgba(255,255,255,0)')
     ctx.fillStyle=gradient
     ctx.fillRect(-1,-1,2,2);ctx.restore()
   }
   for(let i=0;i<4400;i++){
     const r=.3+rng()**3*3.2
     patch((rng()-.5)*width,(rng()-.5)*height,r,r*.78,i%3?'#34784934':'#ffde8678')
   }
   for(const {x,y,s} of trees)patch(x,y,1.21*s,1.05*s,'#1b3526d2')
   for(const h of w.homes||[])patch(h.x,h.y,2.15,1.65,'#302a23cd')
   for(const z of w.plots)patch(z.x,z.y,3.26,3.24,'#36251696')
   // Monte tumbado (campo/selva.py): hojarasca y palos secos.
   for(const l of lots)if(l.stage!=='abierto'&&l.cut>0){
     for(let k=0;k<6;k++){
       const a=(k+l.x)*2.4+l.y
       patch(l.x+Math.cos(a)*1.17,l.y+Math.sin(a)*1.17,.8+1.05*l.cut,1.46,'#c39b6866')
     }
   }
 })
}

function surfaceNoise(){
 const rng=random(794)
 const map=texture(256,256,ctx=>{
   const bytes=ctx.createImageData(256,256)
   for(let y=0;y<256;y++)for(let x=0;x<256;x++){
     const k=(y*256+x)*4
     bytes.data[k]=rng()*255
     bytes.data[k+1]=127+45*Math.sin(.049087*x+.8*Math.sin(.098175*y))+
       31*Math.cos((x+y)*.098175)+22*Math.cos(x*.3927+y*.1718)+rng()*50-25
     bytes.data[k+2]=rng()>.975?255:0
     bytes.data[k+3]=255
   }
   ctx.putImageData(bytes,0,0)
 })
 map.colorSpace=T.NoColorSpace
 return map
}

const grass=`
 vec3 fine=texture2D(terrainNoise,localPlace.xy*.172).rgb;
 float stains=texture2D(terrainNoise,localPlace.xy*.052).g;
 diffuseColor.rgb*=vec3(.74,.92,.98)*(.74+.26*fine.r+.16*fine.g+.17*stains);
 diffuseColor.rgb+=vec3(.028,.018,.002)*fine.b;
 float blade=texture(localGrain,vec3(localPlace.xy*.76,7.)).r;
 diffuseColor.rgb*=.21+1.31*blade;
`
const road=`
 vec3 fine=texture2D(terrainNoise,localPlace.xy*.124).rgb;
 diffuseColor.rgb*=.82+.16*fine.r+.19*fine.g-.19*fine.b;
`
const architecture=`
 vec2 surface=localPlace.xy+localPlace.z*vec2(.43,.73);
 vec3 fine=texture2D(terrainNoise,surface*.146).rgb;
 diffuseColor.rgb*=.928+.073*fine.r+.07*fine.g;
 if(localPlace.z<.20){
   diffuseColor.rgb*=.87+.16*fine.r+.08*fine.g-.16*fine.b;
   // Juntas de las losas de la plaza. Al reducir el mapa se funden con el pavimento.
   if(localPlace.z>.05 && localPlace.z<.06 && abs(localPlace.x)<8.56 && abs(localPlace.y)<5.81){
     vec2 tile=localPlace.xy*vec2(1.72,2.84);
     tile.x+=mod(floor(tile.y),2.)*.5;
     vec2 edge=abs(fract(tile)-.5);
     float aa=max(.01,fwidth(localPlace.y)*2.84);
     diffuseColor.rgb*=1.-.22*smoothstep(.467-aa,.47+aa,max(edge.x,edge.y))*(1.-smoothstep(.05,.25,aa));
   }
 }
`
const water=`
 float ripple=sin(22.*localPlace.y+4.*sin(1.55*localPlace.x+waterTime)+sin(waterTime*1.6+localPlace.x));
 diffuseColor.rgb*=vec3(.79,1.04,1.08)*(.965+.05*ripple);
 diffuseColor.rgb+=.13*smoothstep(.89,.99,ripple)*smoothstep(.3,.84,texture2D(terrainNoise,localPlace.xy*.18).g);
`
// Los faroles no cambian de lugar. Acumular una vez su dirección y caída
// sobre el plano, y proyectarlas sobre la normal de cada fachada o camino.
// El mismo mapa de 256 KiB sirve tanto al acercarse como al recorrer la plaza.
function lanterns(lamps){
 const n=256,span=64,step=span/n
 const sum=new Float32Array(n*n*3),data=new Uint8Array(n*n*4)
 for(const {position:p,distance:r} of lamps){
   const lo=v=>Math.max(0,Math.floor((v-r)/step+n/2))
   const hi=v=>Math.min(n,Math.ceil((v+r)/step+n/2))
   for(let j=lo(p.y);j<hi(p.y);j++)for(let i=lo(p.x);i<hi(p.x);i++){
     const x=p.x-(i+.5-n/2)*step,y=p.y-(j+.5-n/2)*step
     const d2=x*x+y*y+p.z*p.z
     if(d2>=r*r)continue
     const weight=7/Math.PI*(1-(d2/(r*r))**2)**2/(d2*Math.sqrt(d2))
     const k=(j*n+i)*3
     sum[k]+=x*weight;sum[k+1]+=y*weight;sum[k+2]+=p.z*weight
   }
 }
 for(let i=0;i<n*n;i++){
   const k=i*3,value=Math.hypot(sum[k],sum[k+1],sum[k+2])
   if(!value)continue
   for(let j=0;j<3;j++)data[4*i+j]=Math.round(127.5*(1+sum[k+j]/value))
   data[4*i+3]=Math.round(255*Math.min(1,value))
 }
 const map=new T.DataTexture(data,n,n)
 map.minFilter=map.magFilter=T.LinearFilter
 map.needsUpdate=true
 return {streetMap:{value:map},nightLevel:{value:0}}
}
const evening=`
 if(nightLevel>.001){
   vec4 lamp=texture2D(streetMap,localPlace.xy/64.+.5);
   vec3 direction=mat3(viewMatrix)*(lamp.xyz*2.-1.);
   float height=smoothstep(.03,1.15,localPlace.z);
   float shade=1.-smoothstep(1.44,2.98,localPlace.z);
   float light=.13+max(0.,dot(normal,direction))*(1.08+1.42*height);
   reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(1.,.50,.155)*lamp.w*light*shade*nightLevel;
 }
`

// La brisa usa la misma fase espacial que los cultivos. Solo alcanza las
// copas verdes. Los troncos, cimientos y cuerpos de colisión siguen fijos.
const breeze=`
 if(instanceMatrix[3].z>.55){
   float phase=dot(instanceMatrix[3].xy,vec2(.73,.37));
   float sway=.011*sin(1.73*waterTime+phase)+.005*sin(3.5*waterTime+1.7*phase+position.x*2.6);
   transformed.xy+=vec2(1.,.36)*sway*(1.+position.z);
 }
`

function foliageMaterial(material,map,clock,forest){
 material.map=map
 material.side=T.DoubleSide
 material.alphaTest=.34
 material.color.setScalar(forest?2.08:1.91)
 // Las caras internas y externas comparten la normal de la copa. Usar
 // siempre la misma para evitar paños que pasan de verde a negro al girar.
 material.onBeforeCompile=shader=>{
   shader.uniforms.waterTime=clock
   shader.vertexShader='uniform float waterTime;\n'+shader.vertexShader
     .replace('#include <begin_vertex>','#include <begin_vertex>\n'+breeze)
   shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',
     '#include <normal_fragment_begin>\n normal*=faceDirection;')
 }
}

function finish(material,key,noise,clock,lights,fragment,atlas=null,fixed=0){
 const before=material.onBeforeCompile
 const stamp=material.customProgramCacheKey()
 material.customProgramCacheKey=()=>stamp+key+fixed
 material.onBeforeCompile=(shader,renderer)=>{
   before.call(material,shader,renderer)
   if(atlas)shader.uniforms.localGrain={value:atlas}
   shader.uniforms.terrainNoise={value:noise}
   shader.uniforms.waterTime=clock
   Object.assign(shader.uniforms,lights)
   const built=key==='buildings',cut=key==='counter'
   const grain=atlas?'uniform highp sampler2DArray localGrain;\n':''
   const uv=cut?'varying vec3 surfaceUv; varying float lampPickup;\n':built?'varying vec3 surfaceUv;\n':''
   const surface=fixed?'const float finishId='+fixed.toFixed(1)+';\n':'attribute float finishId;\n'
   const attributes=cut?uv+'attribute vec4 cutFinish;\n':built?uv+surface:''
   shader.vertexShader=attributes+'uniform float waterTime; varying vec3 localPlace;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
     #include <begin_vertex>
     #ifdef USE_INSTANCING
       ${key==='trees'?breeze:''}
       localPlace=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
     #else
       localPlace=(modelMatrix*vec4(transformed,1.)).xyz;
     #endif
     ${built?vertexFinish:cut?'surfaceUv=cutFinish.xyz; lampPickup=cutFinish.w;':''}
   `)
   // La tira bajo la cornisa ilumina solo el mostrador y su rótulo en la
   // noche. Se mantiene el mismo número de luces dinámicas en la escena.
   const warm=cut?'reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(1.12,.64,.26)*lampPickup*nightLevel;':''
   shader.fragmentShader=grain+uv+'uniform sampler2D streetMap;uniform float nightLevel,reflections;uniform sampler2D terrainNoise; uniform float waterTime; varying vec3 localPlace;\n'+
     shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n'+fragment)
     .replace('#include <lights_fragment_end>','#include <lights_fragment_end>\n'+evening+warm)
   coat(shader,key,lights)
 }
}

function streetlights(scene,lamps){
 // Mantener dos luces locales evita evaluar todos los faroles en cada píxel.
 // Vidrios y halos comparten geometría, también a distancia.
 scene.remove(...lamps)
 const nearby=[new T.PointLight(0xffbc62,0,6),new T.PointLight(0xffbc62,0,6)]
 scene.add(...nearby)
 const halo=texture(64,64,ctx=>{
   const g=ctx.createRadialGradient(32,32,0,32,32,32)
   g.addColorStop(0,'#fff');g.addColorStop(.17,'#ffffffb0')
   g.addColorStop(.58,'#ffffff38');g.addColorStop(1,'#ffffff00')
   ctx.fillStyle=g;ctx.fillRect(0,0,64,64)
 })
 const glow=new T.MeshBasicMaterial({color:0xff9835,map:halo,transparent:true,blending:T.AdditiveBlending,depthWrite:false})
 const circle=new T.PlaneGeometry(1,1)
 const bulbs=new T.InstancedMesh(circle,glow,lamps.length)
 const glass=new T.InstancedMesh(new T.CylinderGeometry(1,1,1,8).rotateX(Math.PI/2),
   new T.MeshBasicMaterial({color:0xffdf8d,transparent:true,depthWrite:false}),lamps.length)
 const matrix=new T.Matrix4()
 lamps.forEach(({position:p,userData:{glass:{r,h}}},i)=>{
   glass.setMatrixAt(i,matrix.makeScale(r+.002,r+.002,h*2).setPosition(p))
 })
 bulbs.frustumCulled=false
 bulbs.userData.precompile=glass.userData.precompile=true
 scene.add(bulbs,glass)
 const one=new T.Vector3(),scale=new T.Vector3()
 return (camera,target,darkness)=>{
   bulbs.visible=glass.visible=darkness>.02
   for(const l of nearby)l.intensity=0
   if(!bulbs.visible)return
   glow.opacity=.69*darkness
   glass.material.opacity=darkness
   const eye=camera.isPerspectiveCamera?camera.position:target
   let d1=Infinity,d2=Infinity,d3=Infinity,best,next
   lamps.forEach(({position:p},i)=>{
     const d=p.distanceToSquared(eye)
     if(d<d1){d3=d2;d2=d1;next=best;d1=d;best=p}
     else if(d<d2){d3=d2;d2=d;next=p}
     else if(d<d3)d3=d
     const size=p.z>1.5?2.26:1.65
     one.copy(p)
     bulbs.setMatrixAt(i,matrix.makeRotationFromQuaternion(camera.quaternion).scale(scale.set(size,size,1)).setPosition(one))
   })
   bulbs.instanceMatrix.needsUpdate=true
   for(const [i,p] of [best,next].entries())if(p){
     nearby[i].position.copy(p)
     nearby[i].intensity=darkness*2.1*smooth(d3-(i?d2:d1),0,7)
   }
 }
}

// El archivo y el paseo usan los mismos acabados sin instalar el reloj
// ni las conexiones del campo vivo. Soltar mapas al cambiar de paisaje.
export function surfaces(scene,grid,world,atlas=materialMap()){
 const {ground,paths}=grid.land
 const lamps=streetlights(scene,grid.lamps)
 const noise=surfaceNoise(),clock={value:0},lights=lanterns(grid.lamps)
 const forest=forestMaps()
 const grove=grid.land.grove
 if(grove){
   foliageMaterial(grove.leaves,forest.leaves,clock,true)
   grove.bark.map=forest.bark
 }
 // Las cercas y los talleres aparecen también después de la carga inicial.
 // Reutilizar el atlas y la iluminación de las viviendas para esas piezas.
 const rural=new Map()
 grid.coating=id=>{
   if(!rural.has(id)){
     const m=new T.MeshStandardMaterial({roughness:.88})
     finish(m,'buildings',noise,clock,lights,architecture+fragmentFinish,atlas,id)
     rural.set(id,m)
   }
   return rural.get(id)
 }
 ground.material.map=meadow(grid.land,world)
 finish(ground.material,'grass',noise,clock,lights,grass,atlas)
 paths.forEach(({material},i)=>finish(material,i<4?'water':'dirt',noise,clock,lights,i<4?water:road))
 const handled=new Set()
 for(const o of scene.children){
   if(!o.userData.detail||o===grid.flags.mesh||handled.has(o.material))continue
   handled.add(o.material)
   const built=!!o.geometry.attributes.finishId||o===grid.counters
   const finishCode=architecture+(built?fragmentFinish:'')
   const {foliage,leaf,bark}=o.geometry.userData
   if(bark)o.material.map=forest.bark
   if(foliage&&!leaf){
     foliageMaterial(o.material,forest.leaves,clock,false)
     continue
   }
   finish(o.material,o===grid.counters?'counter':built?'buildings':foliage?'trees':'architecture',noise,clock,lights,finishCode,built?atlas:null)
 }
 function dispose(){
   for(const m of rural.values())m.dispose()
   atlas.dispose()
   forest.bark.dispose()
   forest.leaves.dispose()
   noise.dispose()
   lights.streetMap.value.dispose()
 }
 const decorate=(m,key,fragment)=>finish(m,key,noise,clock,lights,fragment)
 return {clock,lights,lamps,dispose,decorate}
}

export function environment(scene,grid,world,sun,hemi,renderer,sky){
 return buildNow(environmentSteps(scene,grid,world,sun,hemi,renderer,sky))
}
export function* environmentSteps(scene,grid,world,sun,hemi,renderer,sky){
 const {width,height}=grid.land.ground.geometry.parameters
 const backdrop=horizon(scene,grid.land,grid.physics,grid.floor)
 yield 'Preparando los materiales…'
 const atlas=materialMap()
 yield 'Preparando la vegetación…'
 const {clock,lights,lamps,dispose,decorate}=surfaces(scene,grid,world,atlas)
 yield 'Iluminando el pueblo…'
 const terrain=landscape(renderer)
 grid.landscape=terrain
 lights.reflections=reflections
 Object.assign(lights,terrain.uniforms)
 terrain.weather(world.weather,world.via)
 let range=1,air=2
 function quality(q){
   range=q.reach
   air=q.air
   lights.reflections.value=q.reflections
   terrain.quality(q.texture)
   terrain.uniforms.aoStrength.value=q.ao
 }
 const fog=scene.fog=new T.Fog(0xc8e7e5,30,130)
 const direction=new T.Vector3()
 const shadow=sun.shadow.camera
 let span=0,darkness=0,powered=true
 const dome=skyDome(scene,sun,hemi,clock,sky)
 const spring=world.town?fountain(scene,dome.uniforms,decorate,grid.beds):null
 let conditions=world.weather
 function weather(next,via){
   conditions=next
   terrain.weather(next,via)
 }
 function light(hour,day=world.day){
   darkness=dome.light(hour,day,conditions,direction)
   lights.nightLevel.value=powered?darkness:0
   renderer.shadowMap.needsUpdate=true
 }
 // Sin energía en la red se apagan los faroles. La noche sigue igual.
 function power(on){
   powered=on;lights.nightLevel.value=on?darkness:0
 }
 function frame(camera,target,now,paused){
   terrain.frame()
   if(!paused)clock.value=now*.001
   grid.flags.frame(clock.value,camera)
   const plan=camera.isOrthographicCamera
   dome.frame(camera,air)
   spring?.frame(camera,range)
   const reach=plan?Math.hypot(camera.right,camera.top)/camera.zoom:camera.position.distanceTo(target)
   const humid=dome.uniforms.cover.value
   fog.near=plan?387:Math.max(air?15-5*humid:64,reach*.72)
   fog.far=plan?502:Math.max(air?(189-71*humid)*range:260,reach*2.05)
   const padding=reach/Math.max(.32,camera.matrixWorld.elements[10])+5
   backdrop.visible=!plan||Math.abs(target.x)+padding>width*.5||Math.abs(target.y)+padding>height*.5
   lamps(camera,target,powered?darkness:0)
   // Encajar la sombra en bandas evita recalcularla durante cada milímetro
   // del desplazamiento. El sol conserva el ángulo que corresponde a la hora.
   const next=reach<8?13:reach<19?28:reach<41?58:106
   if(span!==next||sun.target.position.distanceToSquared(target)>(next*.16)**2){
     span=next
     Object.assign(shadow,{left:-span,right:span,bottom:-span,top:span,near:1,far:390})
     shadow.updateProjectionMatrix()
     sun.shadow.normalBias=.009+span*.00056
     sun.shadow.bias=-.000035
     sun.target.position.copy(target)
     renderer.shadowMap.needsUpdate=true
   }
   sun.position.copy(direction).add(sun.target.position)
 }
 function prepareSky(){if(air>0)dome.prepare()}
 return {light,power,quality,frame,weather,terrain,prepareSky,dispose(){spring?.dispose();dome.dispose();terrain.dispose();dispose()}}
}
