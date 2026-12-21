import * as T from 'three'
import {finishCheck} from './acabados.js'
import {anatomyReady,requestAnatomy} from '../../web/rostros.js'
import {appearance,character,signature} from '../../web/personajes.js'
import {anchor,crowd} from '../../web/multitud.js'
import {metresPerUnit} from '../../web/medidas.js'

const check=(ok,message)=>{if(!ok)throw Error(message)}
const person={uid:'C3',age:25,sex:'F'}
function motionCheck(medium=false){
 const data={uid:'C13',sex:'M',age:34}
 const actor=character(data,true,true,false,medium)
 const {root,arms,legs}=actor
 root.position.set(-3,1.8,.034)
 root.rotation.z=.43
 const position=root.position.clone(),orientation=root.quaternion.clone()
 let jointGap=0,penetration=0
 const v=new T.Vector3(),point=new T.Vector3()
 for(const running of [false,true])for(let i=0;i<120;i++){
   actor.animate(i*12,true,running,false,false,null,null,i*Math.PI/60,1)
   root.updateMatrixWorld()
   for(const foot of actor.feet){
     const sole=foot.children.find(o=>o.userData.sole)
     const p=sole.geometry.attributes.position
     for(let j=0;j<p.count;j++){
       v.fromBufferAttribute(p,j).applyMatrix4(sole.matrixWorld)
       penetration=Math.max(penetration,metresPerUnit*(position.z-v.z))
     }
   }
 }
 for(const action of ['Barriendo','Regando','Cosechando','Sirviendo comidas','En la huerta','Estudios']){
   for(let i=0;i<18;i++){
     actor.animate(2000+100*i,false,false,false,true,null,action)
     root.updateMatrixWorld()
     for(const arm of arms){
       const mesh=arm.getObjectByName('antebrazo'),p=mesh.geometry.attributes.position
       // Primer anillo del antebrazo y eje de la muñeca, tras aplicar
       // tanto la rotación del codo como la escala corporal del habitante.
       point.set(0,0,0)
       const ring=medium?8:12
       for(let j=0;j<ring;j++)point.add(v.fromBufferAttribute(p,j))
       point.multiplyScalar(1/ring).applyMatrix4(mesh.matrixWorld)
       v.set(0,0,medium?-.125:-.124).applyMatrix4(arm.children[0].matrixWorld)
       jointGap=Math.max(jointGap,point.distanceTo(v)*metresPerUnit)
     }
   }
 }
 check(jointGap<.0001,'El antebrazo perdió la muñeca')
 check(penetration<.0001,'La suela atraviesa el suelo '+penetration)
 actor.animate(4000,false)
 const before=arms[1].quaternion.clone()
 actor.animate(4016,false,false,false,false,null,'Conversando')
 check(arms[1].quaternion.angleTo(before)<.08,'Salto al empezar el diálogo')
 actor.animate(4300,false,false,false,false,null,'Conversando')
 check(arms[1].quaternion.angleTo(before)>.18,'Falta el gesto de conversación')
 let hip=legs[0].position.z
 for(let i=1;i<=46;i++){
   actor.animate(4300+16*i,false,false,true,false,null,'Siesta')
   const next=legs[0].position.z
   check(next<=hip+.000001&&hip-next<.023,'Cambio brusco al sentarse')
   hip=next
 }
 check(Math.abs(hip-.057)<1e-6,'Falta el apoyo al descansar')
 check(root.position.equals(position)&&root.quaternion.equals(orientation),'La animación movió la raíz')
 return {jointGap,penetration}
}

function workCheck(){
 const point=new T.Vector3(),head=new T.Vector3(),line=new T.Line3()
 let closest=Infinity,lowest=Infinity,poses=0
 for(const medium of [false,true])for(const id of [3,6,14,17,32,45]){
   const record={uid:'C'+id,age:id%2?34:67,sex:'F'}
   const {n,skirt}=appearance(record)
   const {root,animate,legs,feet}=character(record,true,true,false,medium)
   check(skirt&&root.getObjectByName('pantalón corto'),'Falta la prenda interior')
   const hem=root.getObjectByName('falda')
   const p=hem.geometry.attributes.position
   for(const action of ['Ordeñando','Preparando terreno','Atendiendo accidente','Siesta']){
     const count=action==='Preparando terreno'?44:1
     for(let i=0;i<count;i++){
       const cycle=(1+i/count-(n*.037)%1)%1
       animate(cycle*(1580+47*(n%9)),false,false,action==='Siesta',false,null,action)
       root.updateMatrixWorld()
       poses++
       for(let j=0;j<p.count;j++){
         point.fromBufferAttribute(p,j).applyMatrix4(hem.matrixWorld)
         check(Number.isFinite(point.z)&&point.z>0,'La falda se hunde en el suelo')
       }
       if(action==='Ordeñando')for(const leg of legs){
         leg.children[0].getWorldPosition(point)
         check(point.z/root.scale.z>=.0499,'La rodilla atraviesa el suelo al ordeñar')
       }
       if(action!=='Preparando terreno')continue
       const tool=root.getObjectByName('azada')
       root.getObjectByName('rostro').getWorldPosition(head)
       line.start.set(0,0,0).applyMatrix4(tool.matrixWorld)
       line.end.set(0,0,.76).applyMatrix4(tool.matrixWorld)
       line.closestPointToPoint(head,true,point)
       closest=Math.min(closest,metresPerUnit*head.distanceTo(point))
       point.set(0,-.077,-.011).applyMatrix4(tool.matrixWorld)
       lowest=Math.min(lowest,metresPerUnit*point.z)
     }
   }
   // La primera pisada sólo alcanza el desnivel con la puntera.
   const floor={height:(x,y)=>y<-.055*root.scale.y?.027:0}
   animate(0,false,false,false,false,null,null,0,0,0,floor)
   root.updateMatrixWorld()
   for(const foot of feet){
     const sole=foot.children.find(o=>o.userData.sole),p=sole.geometry.attributes.position
     for(let i=0;i<p.count;i++){
       point.fromBufferAttribute(p,i).applyMatrix4(sole.matrixWorld)
       check(point.z>floor.height(point.x,point.y)-.00001,'La puntera corta el bordillo')
     }
   }
 }
 check(closest>.103,'El mango alcanzó la cara a '+closest+' m')
 check(Math.abs(lowest)<.0001,'El filo no llega al suelo')
 return {poses,closest,lowest}
}

function bodyCheck(data,medium){
 const actor=character(data,true,true,false,medium)
 actor.animate(0,false)
 actor.root.updateMatrixWorld()
 let triangles=0
 actor.root.traverseVisible(o=>{
   if(!o.isMesh)return
   triangles+=(o.geometry.index||o.geometry.attributes.position).count/3
   check(o.matrixWorld.determinant()>0,'Reflexión o escala degenerada')
   const p=o.geometry.attributes.position
   for(const q of p.array)check(Number.isFinite(q),'Vértice no finito')
 })
 const face=actor.root.getObjectByName('rostro')
 const skin=face.material.color.getHex()
 check(skin===appearance(data).skin,'Color del rostro y del censo incompatible')
 check(!!face.geometry.attributes.color===actor.anatomy,'Geometría distinta de la solicitada')
 if(data.age>=18){
   const top=new T.Vector3()
   const p=face.geometry.attributes.position
   let height=0
   for(let i=0;i<p.count;i++)height=Math.max(height,top.fromBufferAttribute(p,i).applyMatrix4(face.matrixWorld).z)
   check(height*metresPerUnit>1.4&&height*metresPerUnit<2,'Talla adulta fuera del intervalo de diseño')
 }
 return {triangles,actor,face}
}

async function audit(){
 const loaded=location.search==='?completo'
 let readyEvents=0
 window.addEventListener('matuya-recursos',()=>readyEvents++)
 check(!anatomyReady(),'Carga inesperada antes del primer plano')
 const fallback=bodyCheck(person,false)
 check(!fallback.actor.anatomy,'El primer cuadro no debe esperar al GLB')
 const ok=await Promise.all([requestAnatomy(),requestAnatomy()])
 check(ok.every(success=>success===loaded)&&anatomyReady()===loaded,'Carga o degradación incorrecta')
 check(readyEvents===Number(loaded),'Invalidación de la escena incorrecta')
 if(!loaded){
   check(!bodyCheck(person,false).actor.anatomy,'Se usó un GLB ausente o alterado')
   return {fallback:true}
 }
 const changed={...person,role:'Abuela',home:8,action:'Ordeñando',indoors:true}
 check(JSON.stringify(appearance(changed))===JSON.stringify(appearance(person)),'El trabajo cambió el aspecto')
 check(signature(person)===signature(changed),'Se recrea la figura por un cambio de ocupación')
 const shape=appearance(person).shape
 check(appearance({...person,uid:'R3'}).shape!==shape,'Colisión de identidad familiar')
 const ranges={cerca:[Infinity,0],medio:[Infinity,0]}
 for(const medium of [false,true])for(let i=1;i<=37;i++){
   const p={uid:'C'+i,sex:i%2?'F':'M',age:[0,1,2,5,6,11,12,17,18,35,46,56,60,74,81][i%15]}
   check(appearance({...person,age:p.age}).shape===shape,'Se perdió identidad al envejecer')
   const {triangles,actor}=bodyCheck(p,medium)
   check(actor.anatomy&&actor.medium===medium,'Nivel de figura incorrecto')
   check(triangles<(medium?9200:25000),'Presupuesto excedido '+triangles)
   if(p.age>=2){
     const range=ranges[medium?'medio':'cerca']
     range[0]=Math.min(range[0],triangles);range[1]=Math.max(range[1],triangles)
   }
 }
 const {actor,face}=bodyCheck(person,false)
 const positions=face.geometry.attributes.position
 const before=positions.array.slice()
 actor.animate(320,false,false,false,false,false,'Durmiendo')
 check(before.some((n,i)=>Math.abs(n-positions.array[i])>.005),'Ningún párpado se mueve')
 check(actor.root.position.lengthSq()===0,'El gesto alteró la posición del motor')

 const scene=new T.Scene()
 const camera=new T.OrthographicCamera(-1,1,1,-1,.1,20)
 camera.up.set(0,0,1);camera.position.set(0,-3,1);camera.lookAt(0,0,.32)
 const renderer=new T.WebGLRenderer({canvas:document.querySelector('canvas'),antialias:true})
 renderer.setSize(640,400)
 const sun=new T.DirectionalLight(0xffffff,1.8)
 sun.position.set(-2,-3,5)
 scene.add(sun,new T.HemisphereLight(0xffffff,0xe0dea6,1.4))
 const lamps={value:Array.from({length:4},()=>new T.Vector3())}
 const figures=crowd(scene,sun,{height:()=>0},lamps)
 const models=Array.from({length:36},(_,i)=>{
   const agent={uid:'C'+(i+1),age:20+i,sex:i%2?'F':'M',action:'Conversando'}
   const model={...anchor(agent),person:agent}
   scene.add(model.root)
   model.root.position.set(.32*(i%6-2.5),.24*(Math.floor(i/6)-2.5),0)
   return model
 })
 const tracked=models.at(-1)
 function frame(size,budget){
   for(const m of models)figures.collect(m,size/m.root.scale.z,tracked)
   figures.draw(1300,budget)
   renderer.render(scene,camera)
   return {...renderer.info.render,geometries:renderer.info.memory.geometries}
 }
 const a=frame(160,8)
 check(models.filter(m=>m.rig).length===8,'Cupo de esqueletos incorrecto')
 check(models.filter(m=>m.rig&&!m.rig.medium).length===3,'Exceso de detalle facial')
 check(tracked.rig&&!tracked.rig.medium,'Se perdió al visitante en seguimiento')
 const close=models[0].rig
 frame(140,8)
 check(models[0].rig===close,'Se perdió la histéresis')
 const b=frame(110,8)
 check(models[0].rig.medium,'No bajó el detalle al alejarse')
 frame(20,8)
 check(models.filter(m=>m.rig).length===1&&tracked.rig,'Persisten esqueletos lejanos')
 const c=frame(160,8)
 check(c.geometries<=b.geometries+1,'Aumento de geometrías tras alternar niveles')
 // A igualdad de tamaño tienen preferencia el seguido y la segunda
 // selección, incluida una persona ajena al primer grupo de candidatos.
 const secondary=models.at(-2)
 const budgets=[]
 for(const [q,expected,faces] of [[0,8,1],[.55,18,4],[1,32,12],[1.32,36,16]]){
   figures.quality(q);figures.select(secondary.root.userData.uid)
   frame(320)
   const count=models.filter(m=>m.rig).length
   const high=models.filter(m=>m.rig&&!m.rig.medium).length
   check(count===expected&&high===faces,'Cupo de calidad incompatible con '+q)
   check(tracked.rig&&!tracked.rig.medium&&secondary.rig,'Fallo de prioridad en '+q)
   budgets.push([count,high])
 }
 figures.select(null);figures.quality()
 frame(20)
 check(!secondary.rig&&tracked.rig,'No se soltó la selección secundaria')
 tracked.person.action='Cosechando'
 tracked.person.effect='harvest'
 frame(20)
 check(tracked.rig.root.getObjectByName('cosecha')?.visible,'Una cosecha no equivale a una nueva siembra')
 check(renderer.getContext().getError()===0,'Error de WebGL')
 renderer.dispose()
 return {ranges,budgets,draws:[a.calls,b.calls,c.calls],geometries:c.geometries,motion:[motionCheck(),motionCheck(true)],work:workCheck(),finishing:finishCheck()}
}
window.auditPeople=audit()
