import * as T from 'three'
import {crown} from './arbolado.js'

// Ordenar una vez de mayor a menor, conservando la pareja matriz/color.
// El recorte afecta solo al dibujo. Los sólidos se construyeron con todas
// las piezas y se conservan también en el mapa lejano.
function order(mesh,fronts){
 const rows=[]
 const finish=mesh.geometry.attributes.finishId
 const width=new T.Vector3()
 const round=mesh.geometry.type==='CylinderGeometry'
 for(let i=0;i<mesh.count;i++){
   const transform=new T.Matrix4(),color=new T.Color()
   mesh.getMatrixAt(i,transform)
   mesh.getColorAt(i,color)
   width.setFromMatrixScale(transform)
   if(round){width.x*=2;width.y*=2}
   const [a,b,c]=width.toArray().sort((x,y)=>x-y)
   rows.push({i,transform,color,skin:finish?.getX(i),size:Math.max(b,.24*Math.sqrt(b*c),a)})
 }
 rows.sort((a,b)=>b.size-a.size)
 // El mostrador debe poder recuperar los índices tras ordenar los lotes.
 const indices=mesh.geometry.type==='BoxGeometry'?new Uint32Array(rows.length):null
 rows.forEach(({transform,color,i:old,skin},i)=>{
   if(finish)finish.setX(i,skin)
   if(indices)indices[old]=i
   mesh.setMatrixAt(i,transform)
   mesh.setColorAt(i,color)
 })
 if(indices)for(const front of fronts.values())for(const part of front.parts){
   if(part.mesh===mesh)part.i=indices[part.i]
 }
 mesh.computeBoundingSphere()
 const sizes=rows.map(r=>r.size)
 return pixels=>{
   const min=.72/pixels
   let low=0,high=sizes.length
   while(low<high){
     const mid=(low+high)>>1
     if(sizes[mid]>=min)low=mid+1
     else high=mid
   }
   mesh.count=low
 }
}

// A poca distancia una sola malla puede abarcar toda la vereda. Usar
// una copia compacta de los sectores visibles. El original ordenado sigue
// siendo la referencia de las fachadas que se abren o cierran durante el día.
export function sectors(source,near=null){
 const cells=new Map(),matrix=new T.Matrix4(),p=new T.Vector3(),size=new T.Vector3()
 const box=source.geometry.type==='BoxGeometry'
 // Un sector de bosque puede contener varias jardineras. Para las flores
 // importa el tamaño proyectado de un pétalo y la distancia a cada cama.
 const span=near?.userData.sectorSize??8,threshold=near?.userData.detailPixels??39
 for(let i=0;i<source.count;i++){
   source.getMatrixAt(i,matrix)
   p.setFromMatrixPosition(matrix);size.setFromMatrixScale(matrix)
   const r=size.length()*(box?.5:1)
   const key=r>6&&!source.userData.forest?'grande':Math.floor(p.x/span)*4096+Math.floor(p.y/span)
   if(!cells.has(key))cells.set(key,{sphere:new T.Sphere(),indices:[],level:-1})
   const cell=cells.get(key)
   cell.sphere.union(new T.Sphere(p,r))
   cell.height=Math.max(cell.height||0,Math.min(source.userData.forest?18:6,p.z+r))
   cell.indices.push(i)
 }
 function batch(geometry){
   const draw=new T.InstancedMesh(geometry,source.material,source.count)
   if(source.instanceColor)draw.instanceColor=new T.InstancedBufferAttribute(new Float32Array(source.count*3),3)
   draw.castShadow=source.castShadow;draw.receiveShadow=source.receiveShadow
   draw.frustumCulled=false;draw.visible=false
   source.parent.add(draw)
   const layers=[[source.instanceMatrix,draw.instanceMatrix]]
   if(source.instanceColor)layers.push([source.instanceColor,draw.instanceColor])
   if(box)layers.push([source.geometry.attributes.finishId,geometry.attributes.finishId])
   for(const [,target] of layers)target.setUsage(T.DynamicDrawUsage)
   return {draw,layers}
 }
 const batches=[batch(box?source.geometry.clone():source.geometry)]
 if(near)batches.push(batch(near))
 const region=new T.Sphere()
 let version=-1,limit=-1
 return (frustum,sunX,sunY,moved,view)=>{
   source.visible=!frustum
   for(const {draw} of batches)draw.visible=!!frustum&&draw.count>0
   if(!frustum)return
   let dirty=source.instanceMatrix.version!==version||limit!==source.count
   // La sombra puede venir de un sector sin copas en pantalla. Solo los
   // sectores cercanos y visibles necesitan la geometría de mayor detalle.
   if(moved||dirty)for(const cell of cells.values()){
     region.copy(cell.sphere)
     const z=cell.height*.5
     region.center.x+=sunX*z;region.center.y+=sunY*z
     region.radius+=1+z*Math.hypot(sunX,sunY)
     let level=frustum.intersectsSphere(region)?0:-1
     if(near&&level===0&&frustum.intersectsSphere(cell.sphere)&&
         view.pixels(cell.sphere.center)>threshold*(cell.level===1?33/39:1))level=1
     if(cell.level!==level){cell.level=level;dirty=true}
   }
   if(!dirty)return
   version=source.instanceMatrix.version;limit=source.count
   for(let level=0;level<batches.length;level++){
     const {draw,layers}=batches[level]
     for(const [from,to] of layers){
       let offset=0
       const a=from.array,b=to.array,stride=from.itemSize
       for(const cell of cells.values()){
         if(cell.level!==level)continue
         for(const i of cell.indices){
           if(i>=limit)break
           for(let k=i*stride,end=k+stride;k<end;k++)b[offset++]=a[k]
         }
       }
       draw.count=offset/stride
       draw.visible=draw.count>0
       to.clearUpdateRanges()
       if(offset)to.addUpdateRange(0,offset)
       to.needsUpdate=true
     }
   }
 }
}

// Barandillas, listones, flores y marcos vienen ordenados por barrios.
// Agrupar solo los barrios visibles mantiene una llamada por geometría.
// Si el mostrador oculta un marco se invalida la copia de ese lote.
function joinCloseups(rows){
 const groups=new Map()
 for(const mesh of rows){
   const geo=mesh.geometry
   if(!groups.has(geo))groups.set(geo,{geo,parts:[]})
   mesh.visible=false
   groups.get(geo).parts.push({mesh,active:false})
 }
 return (frustum,view,moved)=>{
   for(const group of groups.values()){
     const {parts,geo}=group
     let dirty=false,count=0
     for(const p of parts){
       const {instanceMatrix,boundingSphere}=p.mesh
       if(moved){
         const min=geo.userData.leaf?56:geo.userData.bark?43:27
         const active=!!frustum&&frustum.intersectsSphere(boundingSphere)&&view.pixels(boundingSphere.center)>min*(p.active?.875:1)
         if(active!==p.active){p.active=active;dirty=true}
       }
       if(p.active){
         if(p.version!==instanceMatrix.version)dirty=true
         p.version=instanceMatrix.version
         count+=p.mesh.count
       }
     }
     if(!dirty)continue
     let draw=group.draw
     if(!count){if(draw)draw.visible=false;continue}
     if(!draw||draw.instanceMatrix.count<count){
       if(draw){draw.removeFromParent();draw.dispose()}
       const base=parts[0].mesh
       const cap=Math.max(512,Math.ceil(count*1.32))
       draw=group.draw=new T.InstancedMesh(geo,base.material,cap)
       draw.instanceColor=new T.InstancedBufferAttribute(new Float32Array(cap*3),3)
       draw.instanceMatrix.setUsage(T.DynamicDrawUsage)
       draw.instanceColor.setUsage(T.DynamicDrawUsage)
       draw.frustumCulled=false
       base.parent.add(draw)
     }
     draw.count=count;draw.visible=true
     let first=0
     for(const {active,mesh} of parts){
       if(!active)continue
       draw.instanceMatrix.array.set(mesh.instanceMatrix.array,first*16)
       draw.instanceColor.array.set(mesh.instanceColor.array,first*3)
       first+=mesh.count
     }
     for(const attr of [draw.instanceMatrix,draw.instanceColor]){
       attr.clearUpdateRanges()
       attr.addUpdateRange(0,count*attr.itemSize)
       attr.needsUpdate=true
     }
   }
 }
}

export function scaleDetail(grid,sun){
 const nearby=joinCloseups(grid.closeups)
 const levels=grid.structures.map(mesh=>{
   const visible=order(mesh,grid.fronts),local=sectors(mesh,mesh.nearGeometry)
   const source=mesh.geometry
   const distant=source.userData.foliage&&!source.userData.leaf?crown(0):source.type==='DodecahedronGeometry'?new T.IcosahedronGeometry(1):
     source.type==='CylinderGeometry'?new T.CylinderGeometry(1,1,1,5).rotateX(Math.PI/2):null
   return (pixels,frustum,x,y,moved)=>{
     visible(pixels)
     if(distant)mesh.geometry=pixels<(source.userData.foliage?22:10)?distant:source
     local(frustum,x,y,moved,scaled)
   }
 })
 const frustum=new T.Frustum(),projection=new T.Matrix4()
 let last=0,sx,sy,store,reach=1,origin
 const scaled={pixels:p=>origin.pixels(p)*reach}
 return (view,camera,moved=true,distance=1)=>{
   moved=moved||reach!==distance
   reach=distance;origin=view
   const pixels=camera.isOrthographicCamera?scaled.pixels():Infinity
   const active=pixels>22
   const z=Math.max(1,sun.position.z-sun.target.position.z)
   const x=Math.round(4*(sun.target.position.x-sun.position.x)/z)/4
   const y=Math.round(4*(sun.target.position.y-sun.position.y)/z)/4
   const changed=moved||pixels!==last||x!==sx||y!==sy
   if(active&&changed)frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
   if(grid.counters?.visible){
     const g=grid.counters.geometry
     if(changed||store!==g)g.userData.clip?.(pixels>=30?frustum:null,scaled)
     store=g
   }
   if(!changed&&!active)return
   if(changed)for(const show of grid.land.forest||[])show(active?frustum:null,x,y,true,scaled)
   nearby(active?frustum:null,scaled,changed)
   for(const show of levels)show(pixels,active?frustum:null,x,y,changed)
   last=pixels;sx=x;sy=y
 }
}
