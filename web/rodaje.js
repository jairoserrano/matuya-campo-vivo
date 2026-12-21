import * as T from 'three'
import {texture} from './superficies.js'
import {cycleScale,cycleSize} from './medidas.js'

export const finish=new T.MeshStandardMaterial({roughness:.78})
const painted=new T.MeshStandardMaterial({roughness:.76,vertexColors:true})
const matrix=new T.Matrix4(),scale=new T.Vector3()

// Lotes estáticos para las señales y la mototaxi con sus ocupantes.
export function rigid(group){
 const pieces=new Map(),spokes=[]
 group.updateMatrixWorld()
 group.traverseVisible(part=>{
   if(!part.isMesh||part.material.transparent)return
   if(!pieces.has(part.geometry))pieces.set(part.geometry,[])
   pieces.get(part.geometry).push(part)
 })
 group.clear()
 for(const [geometry,items] of pieces){
   const surface=geometry.userData.cycle?items[0].material:geometry.attributes.color?painted:finish
   const mesh=new T.InstancedMesh(geometry,surface,items.length)
   items.forEach((part,i)=>{
     mesh.setMatrixAt(i,part.matrixWorld)
     mesh.setColorAt(i,part.userData.enamel??part.material.color)
     const {spoke}=part.userData
     if(spoke!=null)spokes.push({mesh,i,part,spoke})
   })
   mesh.computeBoundingSphere()
   group.add(mesh)
 }
 if(spokes.length){
   let roll=0
   group.userData.roll=(distance,radius)=>{
     if(!distance)return
     roll=(roll+distance/radius)%(Math.PI*2)
     for(const {mesh,i,part,spoke} of spokes){
       part.rotation.x=spoke+roll
       part.updateMatrix()
       mesh.setMatrixAt(i,part.matrix)
     }
     spokes[0].mesh.instanceMatrix.needsUpdate=true
   }
 }
 return group
}

// Los dos pasajeros conservan la misma postura durante el trayecto. Sus
// codos, rodillas, manos y caras ya están deformados en la CPU. Unirlos una
// sola vez evita una llamada de dibujo por cada malla anatómica distinta.
// Sólo se aplica a figuras estáticas opacas, nunca a las ruedas ni al suelo.
export function passengers(group){
 let vertices=0,indices=0
 const parts=[]
 group.updateMatrixWorld()
 group.traverseVisible(part=>{
   if(!part.isMesh||part.material.transparent)return
   const {index,attributes:{position}}=part.geometry
   parts.push(part)
   vertices+=position.count
   indices+=index?index.count:position.count
 })
 const geom=new T.BufferGeometry()
 const buffer=()=>new T.BufferAttribute(new Float32Array(vertices*3),3)
 const position=buffer(),normal=buffer(),color=buffer()
 const order=vertices>65535?new Uint32Array(indices):new Uint16Array(indices)
 const v=new T.Vector3(),normals=new T.Matrix3(),tint=new T.Color()
 let base=0,next=0
 for(const {geometry,material,matrixWorld:m} of parts){
   const {index,attributes:{position:p,normal:n,color:c}}=geometry
   const mirror=m.determinant()<0
   normals.getNormalMatrix(m)
   for(let j=0;j<p.count;j++){
     v.fromBufferAttribute(p,j).applyMatrix4(m)
     position.setXYZ(base+j,v.x,v.y,v.z)
     v.fromBufferAttribute(n,j).applyNormalMatrix(normals)
     normal.setXYZ(base+j,v.x,v.y,v.z)
     if(c)tint.fromBufferAttribute(c,j).multiply(material.color)
     else tint.copy(material.color)
     color.setXYZ(base+j,tint.r,tint.g,tint.b)
   }
   const count=index?index.count:p.count
   for(let j=0;j<count;j+=3){
     const a=index?index.getX(j):j,b=index?index.getX(j+1):j+1,c=index?index.getX(j+2):j+2
     order[next++]=base+a
     order[next++]=base+(mirror?c:b)
     order[next++]=base+(mirror?b:c)
   }
   base+=p.count
 }
 geom.setAttribute('position',position)
 geom.setAttribute('normal',normal)
 geom.setAttribute('color',color)
 geom.setIndex(new T.BufferAttribute(order,1))
 geom.userData.privatePose=true
 return new T.Mesh(geom,painted)
}

// Centro de cada eje tras inclinar el cuadro, proyectado sobre el suelo.
// Los dos lotes reciben semiejes, tanto si usan círculos como cuadrados.
export function wheelShadows(x,y,angle,pitch,kind,stamp){
 const s=cycleScale(kind),dx=Math.sin(angle),dy=Math.cos(angle)
 const reach=.38*s*(pitch?Math.cos(pitch):1),advance=pitch?cycleSize.wheel*s*Math.sin(pitch):0
 const width=kind==='Moto'?.058:.041
 for(let j=-1;j<=1;j+=2){
   const offset=j*reach-advance
   stamp(x-dx*offset,y+dy*offset,width,.09,angle)
 }
}

// Sombra de contacto compartida. No se recalcula el mapa solar al circular.
// El suelo es el mismo que para los peatones, incluidas las plazoletas.
export function vehicleShadows(scene,floor){
 const map=texture(64,64,ctx=>{
   const g=ctx.createRadialGradient(32,32,1,32,32,32)
   g.addColorStop(0,'#fff');g.addColorStop(.48,'#ffffffaa');g.addColorStop(1,'#ffffff00')
   ctx.fillStyle=g;ctx.fillRect(0,0,64,64)
 })
 const mat=new T.MeshBasicMaterial({map,color:0x201806,transparent:true,opacity:.59,depthWrite:false})
 const surface=new T.PlaneGeometry()
 let mesh,last
 function stamp(x,y,a,b,angle){
   matrix.makeRotationZ(angle).scale(scale.set(a*2,b*2,1))
   matrix.setPosition(x,y,(floor?.height(x,y)??0)+.003)
   mesh.setMatrixAt(mesh.count++,matrix)
 }
 function shadow({x,y,a,b,angle=0,contacts,kind,pitch=0},cycle=false){
   const z=floor?.height(x,y)??0
   matrix.makeRotationZ(angle).scale(scale.set(a*2.8,b*2.6,1)).setPosition(x,y,z+.004)
   mesh.setMatrixAt(mesh.count++,matrix)
   if(cycle)wheelShadows(x,y,angle,pitch,kind,stamp)
   if(contacts)for(const point of contacts){
     matrix.makeRotationZ(angle).scale(scale.set(.29,.224,1)).setPosition(point.x,point.y,point.z+.004)
     mesh.setMatrixAt(mesh.count++,matrix)
   }
 }
 return (cars,parked)=>{
   const fixed=parked.length*3
   let count=cars.length+fixed
   for(const car of cars)count+=car.kind==='Moto'?2:car.contacts?.length||0
   if(!mesh||mesh.instanceMatrix.count<count){
     if(mesh){mesh.removeFromParent();mesh.dispose()}
     last=null
     mesh=new T.InstancedMesh(surface,mat,Math.max(64,count*2))
     mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
     mesh.frustumCulled=false;scene.add(mesh)
   }
   const rebuild=last!==parked
   last=parked
   mesh.visible=!!count
   if(!count)return
   // La parte fija del búfer solo se actualiza al llegar otro estacionamiento.
   mesh.count=rebuild?0:fixed
   if(rebuild)for(const p of parked)shadow(p,true)
   for(const p of cars)shadow(p,p.kind==='Moto')
   if(!rebuild&&!cars.length)return
   mesh.instanceMatrix.clearUpdateRanges()
   // Las ruedas de camiones y buses también cambian entre dos cortes.
   mesh.instanceMatrix.addUpdateRange(rebuild?0:fixed*16,(rebuild?count:count-fixed)*16)
   mesh.instanceMatrix.needsUpdate=true
 }
}
