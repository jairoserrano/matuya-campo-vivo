// El eje local X apunta hacia el frente. Las medidas son diámetros completos.
// Una sola transformación temporal por lote, también al articular los animales.
import * as T from 'three'
import {texture} from './superficies.js'
import {random} from './plantas.js'
import {finishId} from './materiales.js'

export const block=new T.BoxGeometry()
export const plaster=block.clone(),clay=block.clone(),timber=block.clone()
export const ball=new T.SphereGeometry(.5,10,7)
export const rough=new T.IcosahedronGeometry(.5)
export const rod=new T.CylinderGeometry(.5,.5,1,10).rotateX(Math.PI/2)
export const tip=new T.ConeGeometry(.5,1,8).rotateX(Math.PI/2)
export const wheel=new T.TorusGeometry(.412,.088,6,16)
export const lawn=new T.PlaneGeometry()
export const earth=new T.CircleGeometry(.5,20)
export const contact=new T.PlaneGeometry()
export const tuft=new T.BufferGeometry()
export const halfTurn=Math.PI/2

// Haz de hojas en cinta. La base queda apoyada incluso en la versión
// corta que se coloca alrededor de las pezuñas y del puesto de ordeño.
{
 const points=[],colors=[]
 for(let i=0;i<11;i++){
   const a=i*2.4,u=Math.cos(a),v=Math.sin(a),h=.67+.29*Math.sin(i*3.8)
   const base=.06+.08*Math.cos(4*a),spread=.51+.24*Math.sin(3*a)
   const l=[base*u-.02*v,base*v+.02*u,0],r=[base*u+.02*v,base*v-.02*u,0]
   const left=[.27*u-.027*v,.27*v+.027*u,h*.78],right=[.27*u+.027*v,.27*v-.027*u,h*.78]
   const top=[spread*u,spread*v,h]
   points.push(...l,...r,...left,...left,...r,...right,...left,...right,...top)
   for(const lum of [.29,.35,.75,.75,.35,.82,.75,.82,1.07])colors.push(lum,lum,lum*.82)
 }
 tuft.setAttribute('position',new T.Float32BufferAttribute(points,3))
 tuft.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 tuft.computeVertexNormals()
}

// Perfil longitudinal con radios independientes de flanco y lomo, y
// curva central para que la caja del tórax descienda hacia el pecho.
export function profile(rows,n=12){
 const geo=new T.BufferGeometry(),pts=[],index=[]
 let i=0
 for(const [x,width,height,z=0] of rows){
   for(let j=0;j<n;j++){
     const t=j*2*Math.PI/n,k=i+j,l=i+(j+1)%n
     pts.push(x,width*Math.cos(t),z+height*Math.sin(t))
     if(i)index.push(k-n,l-n,k,l-n,l,k)
   }
   i+=n
 }
 geo.setAttribute('position',new T.Float32BufferAttribute(pts,3))
 geo.setIndex(index);geo.computeVertexNormals()
 return geo
}

function surface(seed,grass){
 const rng=random(seed)
 const map=texture(256,256,g=>{
   g.fillStyle='#d4d8cd';g.fillRect(0,0,256,256)
   for(let i=0;i<4800;i++){
     g.fillStyle=i%3?'#63705142':'#ffffff8c'
     const x=rng()*256,y=rng()*256
     g.fillRect(x,y,1.3+rng()*2,grass?2+rng()*5:1+rng()*2)
   }
   if(!grass){
     g.globalCompositeOperation='destination-in'
     const fade=g.createRadialGradient(128,128,0,128,128,128)
     fade.addColorStop(0,'#0008');fade.addColorStop(1,'#0000')
     g.fillStyle=fade;g.fillRect(0,0,256,256)
   }
 })
 map.repeat.setScalar(grass?3:1)
 return new T.MeshStandardMaterial({map,roughness:1,transparent:!grass,depthWrite:grass})
}
function pasture(ground){
 if(!ground)return surface(84,true)
 // Reutilizar el acabado y los mapas del terreno con coordenadas de mundo.
 // El mapa de color general abarca toda la vereda y no cabe en cada lote.
 const material=new T.MeshStandardMaterial({roughness:1})
 material.onBeforeCompile=ground.onBeforeCompile
 material.customProgramCacheKey=()=>ground.customProgramCacheKey()+'-potrero'
 return material
}
export function ruralMaterials(coating,clock={value:0},ground){
 const shadow=texture(64,64,g=>{
   const fade=g.createRadialGradient(32,32,0,32,32,32)
   fade.addColorStop(0,'#2318097a');fade.addColorStop(.52,'#23180956');fade.addColorStop(1,'#23180900')
   g.fillStyle=fade;g.fillRect(0,0,64,64)
 })
 const blades=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:1})
 blades.onBeforeCompile=shader=>{
   shader.uniforms.grassTime=clock
   shader.vertexShader='uniform float grassTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
     #include <begin_vertex>
     float wind=dot(instanceMatrix[3].xy,vec2(.73,.37));
     transformed.x+=.056*position.z*position.z*sin(1.73*grassTime+wind);
   `)
 }
 return new Map([
   [lawn,pasture(ground)],[earth,surface(17,false)],
   [tuft,blades],
   [contact,new T.MeshBasicMaterial({map:shadow,transparent:true,depthWrite:false})],
   [block,new T.MeshStandardMaterial({roughness:.87})],
   [plaster,coating(finishId.lime)],[clay,coating(finishId.metal)],[timber,coating(finishId.wood)],
   [rod,new T.MeshStandardMaterial({roughness:.58,metalness:.15})]
 ])
}
for(const g of [block,plaster,clay,timber])g.userData.caster=true
rod.userData.caster=true
// Los animales y los detalles pequeños reciben la sombra del mapa.
// Su sombra de contacto acompaña a los pies sin recalcular la luz solar.
export function drawing(put){
 const v=new T.Vector3(),matrix=new T.Matrix4(),euler=new T.Euler(0,0,0,'ZYX')
 let x=0,y=0,z=0,heading=0,c=1,s=0,k=1
 // size reduce la pieza completa: las crías usan la misma malla del adulto.
 function origin(u,v,w,a=0,size=1){
   x=u;y=v;z=w;heading=a;k=size;c=k*Math.cos(a);s=k*Math.sin(a)
 }
 function part(geo,color,u,vv,w,dx,dy,dz,turn=0,pitch=0,roll=0,joint){
   matrix.makeRotationFromEuler(euler.set(roll,pitch,heading+turn))
   matrix.scale(v.set(k*dx,k*dy,k*dz))
   matrix.setPosition(x+c*u-s*vv,y+s*u+c*vv,z+k*w)
   put(geo,matrix,color,joint)
 }
 return {origin,part}
}
