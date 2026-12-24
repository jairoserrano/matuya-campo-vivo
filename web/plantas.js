import * as T from 'three'

import {units} from './medidas.js'
import {botanicalMesh} from './botanica.js'

export function random(seed){
  return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
}
export function inside(x,y,points,margin){
 let ok=false
 for(let i=0;i<points.length;i++){
   const a=points[i],b=points[(i+1)%points.length],dx=b.x-a.x,dy=b.y-a.y
   if((a.y>y)!=(b.y>y)&&x<dx*(y-a.y)/dy+a.x)ok=!ok
   const u=Math.min(1,Math.max(0,((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy||1)))
   if((x-a.x-dx*u)**2+(y-a.y-dy*u)**2<margin**2)return false
 }
 return ok
}

// Separaciones en metros del modelo de calle. La muestra representa el
// porte y la distribución de cada especie, no el conteo de la cosecha.
// Entre filas, dentro de fila, margen, salto de fila y salto en la fila.
const layout={
 banana:[3.02,2.94,2.14,1,1],corn:[.86,.34,.81,2,3],rice:[.47,.43,.39,3,3],
 cassava:[1,.96,.54,2,2],yam:[1,.5,.43,2,2],beans:[.65,.44,.35,2,2],
 ahuyama:[1.6,1.3,.8,1,2],palma:[6.4,6.1,2.6,1,1]
}
export function gridOf(kind,{min,max}){
 const [spacing,interval,edge]=Object.hasOwn(layout,kind)?layout[kind]:[.86,.43,.46]
 const dx=units(spacing),dy=units(interval),margin=units(edge)
 // El talud perimetral llega hasta el 93 % × 90 % del polígono. Nunca
 // apoyar una raíz a z=0 sobre las caras inclinadas de ese talud.
 const ex=Math.max(margin,.035*(max.x-min.x)+.065)
 const ey=Math.max(margin,.05*(max.y-min.y)+.065)
 const nx=Math.max(0,1+Math.floor((max.x-min.x-2*ex)/dx))
 const ny=Math.max(0,1+Math.floor((max.y-min.y-2*ey)/dy))
 return {dx,dy,margin,nx,ny,x0:(min.x+max.x-(nx-1)*dx)/2,y0:(min.y+max.y-(ny-1)*dy)/2}
}
// En estates.js el portón ocupa el quinto central del primer lindero.
// Si el taller quedó en el predio se despeja también el recorrido visual
// hasta el puesto de trabajo y el frente necesario para una carretilla.
function access(pts,buildings){
 if(!buildings.length)return []
 const gate=new T.Vector2().lerpVectors(pts[0],pts[1],.5)
 const half=Math.min(.21,.20*gate.distanceTo(pts[1]))
 return buildings.map(b=>{
   if(!Number.isFinite(b.workX)||!Number.isFinite(b.workY)||!inside(b.workX,b.workY,pts,0))return {b}
   const dx=gate.x-b.workX,dy=gate.y-b.workY
   return {b,dx,dy,half,ratio:1/(dx*dx+dy*dy||1),dir:Math.sign(b.workX-b.x)}
 })
}
function occupied(x,y,margin,plans){
 for(const {b,dx,dy,half,ratio,dir} of plans){
   const u=x-b.workX,v=y-b.workY
   if(Math.abs(x-b.x)<(b.halfWidth??.62)+margin&&Math.abs(y-b.y)<(b.halfDepth??.5)+margin||
      Math.abs(u)<.31+margin&&Math.abs(v)<.29+margin)return true
   if(ratio){
     if(u*dir>0&&u*dir<.94+margin&&Math.abs(v)<.29+margin)return true
     const t=Math.max(0,Math.min(1,(u*dx+v*dy)*ratio))
     if((u-dx*t)**2+(v-dy*t)**2<(half+margin)**2)return true
   }
 }
 return false
}

function buffer(capacity){
 const matrix=new Float32Array(capacity*16),colors=new Float32Array(capacity*3)
 let count=0
 function add(obj,color){
   obj.updateMatrix()
   obj.matrix.toArray(matrix,count*16)
   color.toArray(colors,count*3)
   count++
 }
 function finish(){
   return {matrix:matrix.subarray(0,count*16),colors:colors.subarray(0,count*3),count}
 }
 return {add,finish}
}

// Cada fila de ñame tiene hilos verticales y un alambre que se detiene
// ante una construcción o una interrupción de la fila. Se separa de la
// vegetación para que el crecimiento y el viento nunca deformen el soporte.
function support(limit){
 const parts=buffer(limit*2),obj=new T.Object3D(),color=new T.Color()
 const height=units(1.6)
 let lo,hi,column
 function post(x,y,wood){
   const r=units(wood?.029:.004)
   obj.position.set(x,y,0)
   obj.rotation.set(0,0,0)
   obj.scale.set(r,r,height)
   parts.add(obj,color.setHex(wood?0x73522f:0x999580))
 }
 function wire(){
   if(hi===lo)return
   const r=units(.005)
   obj.position.set(column,lo,height)
   obj.rotation.set(-Math.PI/2,0,0)
   obj.scale.set(r,r,hi-lo)
   parts.add(obj,color.setHex(0x888675))
 }
 function add(x,y){
   if(column!==x||y-hi>units(.58)){
     if(column!=null)post(column,hi,true)
     wire()
     column=x;lo=hi=y
   }else{
     if(y-lo>units(8)){
       wire()
       lo=hi
     }
     post(x,hi,lo===hi)
     hi=y
   }
 }
 function finish(){
   if(column!=null)post(column,hi,true)
   wire()
   return parts.finish()
 }
 return {add,finish}
}

function borderPlants(pts,index,plans){
 const rng=random(7201+index*79),obj=new T.Object3D(),color=new T.Color()
 const count=pts.length*8,parts=buffer(count)
 const center=new T.Box2().setFromPoints(pts).getCenter(new T.Vector2())
 for(let i=0;i<count;i++){
   const edge=i%pts.length,a=pts[edge],b=pts[(edge+1)%pts.length]
   const t=.07+.86*rng(),d=.097+.066*rng()
   const x=(a.x+(b.x-a.x)*t)*(1-d)+d*center.x,y=(a.y+(b.y-a.y)*t)*(1-d)+d*center.y
   if(!inside(x,y,pts,.078)||occupied(x,y,.087,plans))continue
   obj.position.set(x,y,0)
   obj.rotation.z=rng()*Math.PI*2
   obj.scale.setScalar(.51+.82*rng())
   parts.add(obj,color.setRGB(.85+rng()*.26,.79+rng()*.24,.65+rng()*.26))
 }
 return parts.finish()
}

// Recorte por tramos contiguos de un surco. Cada tramo es una vista del
// mismo búfer. Alejar la cámara o cambiar de fase no copia sus vértices.
function segments(field,kind,dx){
 const step=units(kind==='corn'?.81:kind==='banana'?2.14:kind==='palma'?3.4:kind==='ahuyama'?1.1:.42)
 const top=units({rice:1.35,banana:4.8,corn:2.1,yam:1.9,cassava:2,beans:.85,ahuyama:.7,palma:4.6}[kind])
 const {matrix,colors,count}=field,result=[]
 for(let i=0;i<count;){
   const x=matrix[16*i+12],y=matrix[16*i+13]
   let j=i+1
   while(j<count&&j-i<7&&Math.abs(matrix[16*j+12]-x)<dx*.5)j++
   const bounds=new T.Box3(new T.Vector3(x-step-.044,y-step,-.02),
     new T.Vector3(x+step+.044,matrix[16*(j-1)+13]+step,top))
   result.push({count:j-i,bounds,matrix:matrix.subarray(i*16,j*16),colors:colors.subarray(i*3,j*3)})
   i=j
 }
 return result
}

// Las instancias y los tramos de trabajo comparten la misma secuencia.
// Se puede consultar la distribución completa antes del primer dibujo,
// incluso con el detalle reducido o la capa de vegetación oculta.
function seedbed(kind,pts,buildings){
 const box=new T.Box2().setFromPoints(pts),center=box.getCenter(new T.Vector2())
 const inner=pts.map(p=>new T.Vector2(center.x+(p.x-center.x)*.93,center.y+(p.y-center.y)*.90))
 return {kind,pts,box,inner,plans:access(pts,buildings),...gridOf(kind,box)}
}
function eachRoot(bed,index,centered,sparse,put){
 const {kind,pts,box,inner,plans,dx,dy,margin,nx,ny,x0,y0}=bed
 const [,,,step,within]=layout[kind]
 const rng=random(29+index),jitter=Math.min(.023,dy*.15)
 for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){
   // Consumir siempre la misma secuencia. A media distancia permanecen
   // exactamente las mismas raíces y las mismas variaciones de color.
   const u=rng()-.5,v=rng()-.5,turn=rng(),size=rng(),value=rng()
   if(sparse&&(i%step||j%within))continue
   const x=(centered?x0:box.min.x+margin)+i*dx+(kind==='yam'?0:u*jitter)
   const y=(centered?y0:box.min.y+margin)+j*dy+v*jitter
   if(!inside(x,y,inner,.042)||!inside(x,y,pts,margin*.96)||occupied(x,y,margin,plans))continue
   put(x,y,turn,size,value,i,j)
 }
}
// Resumir por fila sin construir mallas, matrices ni atributos de color.
// Conservar los cortes en los que falta una raíz por una fachada o un acceso.
export function workRows(kind,pts,index,buildings=[]){
 if(!Object.hasOwn(layout,kind))return null
 const bed=seedbed(kind,pts,buildings)
 const {inner,dx,dy,nx}=bed
 const rows=Array.from({length:nx},()=>({min:Infinity,max:-Infinity,runs:[]}))
 let prev=-1,last=-1,run
 eachRoot(bed,index,true,false,(x,y,turn,size,value,i,j)=>{
   const row=rows[i]
   // La posición en la GPU se guarda en las matrices de 32 bits.
   x=Math.fround(x);y=Math.fround(y)
   row.min=Math.min(row.min,x);row.max=Math.max(row.max,x)
   if(prev!==i||j!==last+1){
     run={start:y,end:y}
     row.runs.push(run)
   }else run.end=y
   prev=i;last=j
 })
 return {inner,dx,dy,rows}
}

export function planting(kind,pts,index,centered=false,buildings=[],sparse=false){
 if(!Object.hasOwn(layout,kind))return buffer(0).finish()
 const [,,,step,within]=layout[kind]
 const bed=seedbed(kind,pts,buildings)
 const {inner,plans,dx,nx,ny}=bed
 const capacity=sparse?Math.ceil(nx/step)*Math.ceil(ny/within):nx*ny
 const wood=kind==='yam'&&!sparse?support(capacity):null
 const parts=buffer(capacity),obj=new T.Object3D(),shade=new T.Color()
 eachRoot(bed,index,centered,sparse,(x,y,turn,size,value)=>{
   obj.position.set(x,y,0)
   // Las hojas del maíz siguen dos hileras en cada caña. Tanto el
   // ángulo como el lado de la mazorca varían dentro del mismo surco.
   obj.rotation.z=kind==='corn'?((turn%.5)-.25)*2.28+(turn>=.5?Math.PI:0):turn*Math.PI*2
   const s=.88+.154*size
   const spread=sparse&&kind!=='banana'&&kind!=='corn'?1.22*s:s
   obj.scale.set(spread,spread,kind==='yam'?1:s)
   shade.setRGB(.84+.21*value,.86+.22*value,.76+.23*(1-value))
   parts.add(obj,shade)
   if(wood)wood.add(x,y)
 })
 const field=parts.finish()
 if(wood)field.guides=wood.finish()
 if(!sparse){
   field.verge=borderPlants(inner,index,plans)
   field.segments=segments(field,kind,dx)
 }
 return field
}

// El desplazamiento de la base es nulo. La parte rígida del tutor se
// excluye por vértice y la flexión de cada lámina crece hacia la punta.
export function cropMaterial(breeze){
 const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.86,side:T.DoubleSide})
 material.onBeforeCompile=shader=>{
   shader.uniforms.breeze=breeze
   const varying='varying vec3 bladeData;\n'
   shader.vertexShader='uniform float breeze; attribute vec4 leaf;\n'+varying+
     shader.vertexShader.replace('#include <begin_vertex>',`
       #include <begin_vertex>
       bladeData=leaf.xyz;
       if (leaf.z>.5 && leaf.z<4.5) {
         float noiseLeaf=sin(dot(instanceMatrix[3].xy,vec2(47.1,13.9))+position.z*4.);
         transformed.z+=noiseLeaf*leaf.w*min(.057,position.z*.096);
       }
       if (leaf.z>=0. && breeze>0.) {
         float wave=dot(instanceMatrix[3].xy,vec2(.73,.37));
         float gust=.013*sin(1.73*breeze+wave)+.005*sin(3.5*breeze+1.7*wave);
         float height=max(0.,position.z);
         float local=gust*min(.39,height*height*1.8)+leaf.w*min(.022,height*.054)*sin(2.3*breeze+wave+position.x*4.);
         vec2 wind=vec2(1.,.36);
         transformed.xy+=local*vec2(dot(instanceMatrix[0].xy,wind),dot(instanceMatrix[1].xy,wind));
       }
     `)
   // Nervaduras en coordenadas propias de cada hoja. Las derivadas
   // retiran trazos que quedarían más finos que un píxel.
   shader.fragmentShader=varying+shader.fragmentShader.replace('#include <color_fragment>',`
     #include <color_fragment>
     vec2 uvLeaf=bladeData.xy;
     float breed=bladeData.z;
     float xLeaf=abs(uvLeaf.x), yLeaf=uvLeaf.y;
     float rib=(yLeaf-.16*xLeaf)*(breed<2.5?57.:11.);
     float fadeLeaf=1.-smoothstep(.12,.53,fwidth(rib));
     float spanLeaf=fwidth(uvLeaf.x);
     float midrib=(1.-smoothstep(.005,.036+spanLeaf,xLeaf))*(1.-smoothstep(.04,.23,spanLeaf));
     if (breed>.5) {
       float veins=pow(max(0.,cos(rib*6.28318)),5.)*fadeLeaf;
       float lightRib=breed<4.5?.32*midrib:0.;
       diffuseColor.rgb*=1.+lightRib+.115*veins;
       if (breed>4.5) {
         float sheath=sin(23.*uvLeaf.x+2.4*yLeaf)+.46*cos(62.*uvLeaf.x+yLeaf);
         diffuseColor.rgb*=vec3(.94,.92,.89)+vec3(.14,.18,.16)*sheath;
       } else {
         if (!gl_FrontFacing) diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.34,.44,.09),.135);
         diffuseColor.rgb*=1.-.10*xLeaf*xLeaf;
       }
     }
   `)
 }
 return material
}

export function sow(kind,pts,index,centered=false){
 const {matrix,colors,count}=planting(kind,pts,index,centered)
 const breeze={value:0}
 const field=new T.InstancedMesh(foliage(kind,true),cropMaterial(breeze),count)
 field.userData.breeze=breeze
 field.instanceMatrix.array.set(matrix)
 field.instanceColor=new T.InstancedBufferAttribute(colors,3)
 field.castShadow=field.receiveShadow=true
 return field
}

// Compatibilidad con las llamadas originales de dos argumentos.
export function foliage(kind,close,phase=3){
 return botanicalMesh(kind,phase,typeof close==='boolean'?(close?3:1):close)
}
