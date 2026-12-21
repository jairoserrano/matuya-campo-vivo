import * as T from 'three'

// Un búfer reutilizable por geometría. Cada geometría tiene un solo material
// dentro del lote. Solo se sube a la GPU el prefijo de instancias en uso.
export function instances(scene){
 const groups=new Map()
 function create(geo,material,capacity){
   const articulated=geo.userData.pivot!=null
   const mesh=new T.InstancedMesh(articulated?geo.clone():geo,material,capacity)
   if(articulated){
     const joint=new T.InstancedBufferAttribute(new Float32Array(capacity*4),4)
     mesh.geometry.setAttribute('jointRotation',joint.setUsage(T.DynamicDrawUsage))
   }
   mesh.count=0
   mesh.frustumCulled=false // El llamante ya recortó los elementos por cámara.
   mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
   mesh.receiveShadow=material.isMeshStandardMaterial
   mesh.castShadow=!!geo.userData.caster
   scene.add(mesh)
   return mesh
 }
 function add(geo,matrix,color,material,joint){
   let mesh=groups.get(geo)
   if(!mesh){
     mesh=create(geo,material,64)
     groups.set(geo,mesh)
   }else if(mesh.count===mesh.instanceMatrix.count){
     const old=mesh
     mesh=create(geo,material,old.count*2)
     mesh.instanceMatrix.array.set(old.instanceMatrix.array)
     mesh.count=old.count
     if(old.instanceColor){
       mesh.setColorAt(0,color)
       mesh.instanceColor.array.set(old.instanceColor.array)
     }
     if(joint){
       mesh.geometry.attributes.jointRotation.array.set(old.geometry.attributes.jointRotation.array)
       old.geometry.dispose()
     }
     groups.set(geo,mesh)
     old.removeFromParent()
     old.dispose()
   }
   mesh.setMatrixAt(mesh.count,matrix)
   if(joint){
     const q=joint.quaternion,k=q.w<0?-1:1
     mesh.geometry.attributes.jointRotation.setXYZW(mesh.count,k*q.x,k*q.y,k*q.z,k*q.w)
   }
   if(color){
     mesh.setColorAt(mesh.count,color)
     if(!mesh.count)mesh.instanceColor.setUsage(T.DynamicDrawUsage)
   }
   mesh.count++
 }
 function begin(){
   for(const mesh of groups.values())mesh.count=0
 }
 function finish(){
   for(const mesh of groups.values()){
     mesh.visible=!!mesh.count
     if(!mesh.visible)continue
     for(const attr of [mesh.instanceMatrix,mesh.instanceColor,mesh.geometry.attributes.jointRotation])if(attr){
       attr.clearUpdateRanges()
       attr.addUpdateRange(0,mesh.count*attr.itemSize)
       attr.needsUpdate=true
     }
   }
 }
 return {add,begin,finish}
}
