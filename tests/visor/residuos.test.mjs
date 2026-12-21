import test from 'node:test'
import assert from 'node:assert/strict'
import {register} from 'node:module'
import {wasteSites,scraps,cleanupPosts,clearOfCourt} from '../../web/residuos.js'
import {wasteReport} from '../../web/vida.js'
import {collisionWorld} from '../../web/colisiones.js'
import {metresPerUnit as metre,observer} from '../../web/medidas.js'
import {bays,inLane} from '../../web/ruta-vial.js'
register('../../ops/agricultura/three.mjs',import.meta.url)
const T=await import('three')
const {character}=await import('../../web/personajes.js')
const {inMarketQueue}=await import('../../web/filas.js')
const {workAngle}=await import('../../web/frente.js')

const floor={height:()=>.038}
const sites={'Mercado':[-6,8],Plaza:[0,5.5],Colegio:[17,7],Cancha:[-13,-14],'Alcaldía':[1.5,8]}
const zones=Object.fromEntries(Object.entries(sites).map(([k,[x,y]])=>[k,{x,y,bags:238,loose:53}]))

test('las cinco zonas conservan su inventario, el barrido, las bahías y el paso de auxilio',()=>{
 const copy=structuredClone(zones),items=wasteSites(zones,floor)
 assert.deepEqual(items,wasteSites(zones,floor))
 assert.deepEqual(copy,zones)
 assert.equal(items.length,5)
 assert.deepEqual(new Set(items.map(i=>i.zone)),new Set(Object.keys(zones)))
 const scene=collisionWorld(62)
 scene.displays(items)
 for(const [x,y] of Object.values(sites))assert.equal(scene.blocked(x,y),'')
 for(const [i,p] of items.entries()){
   assert.equal(p.bottom,floor.height(p.x,p.y))
   assert.ok(Math.abs(p.a*metre-.382)<1e-9)
   assert.ok(Math.abs((p.top-p.bottom)*metre-1.13)<1e-9)
   assert.ok(clearOfCourt(p.x,p.y,p.a))
   assert.equal(scene.hit(p.x,p.y,p.bottom),'Residuos')
   const touched=items.filter(q=>Math.hypot(q.x-p.x,q.y-p.y)<observer.radius+q.a)
   assert.equal(scene.vertical(p.x,p.y,1,0),Math.max(...touched.map(q=>q.top)))
   assert.equal(inLane(p.x,p.y,p.a,p.a),false)
   assert.ok(bays.every(b=>Math.hypot(p.x-b.x,p.y-b.y)>.42))
   for(const q of items.slice(0,i))assert.ok(Math.hypot(p.x-q.x,p.y-q.y)>p.a+q.a)
 }
})

test('vaciar conserva la posición, construir la invalida y no hay contenedores sobre escalones',()=>{
 const scene=collisionWorld(62)
 const plaza={Plaza:{...zones.Plaza,bags:1}}
 const [first]=wasteSites(plaza,floor)
 const {x,y}=first
 const revision=scene.buildingRevision
 scene.displays([first])
 assert.equal(scene.ridingSpace(x,y,1,0,.5),false)
 assert.equal(scene.builtAt(x,y),'')
 assert.equal(scene.buildingRevision,revision)
 const before=scene.routes.revision
 scene.displays(wasteSites({Plaza:{...zones.Plaza,bags:0}},floor))
 assert.equal(before,scene.routes.revision)
 assert.equal(scene.ridingSpace(x,y,1,0,.5),false)
 assert.equal(scene.routes.crossing(x-.2,y,x+.2,y),'Residuos')
 const [other]=wasteSites(plaza,{height:u=>u>x?.2:0})
 assert.ok(Math.abs(other.x-x)>other.a)
 scene.sites([{x,y,stage:.5}])
 assert.ok(scene.buildingRevision>revision)
 assert.equal(scene.builtAt(x,y),'Obra')
 assert.notDeepEqual(wasteSites(plaza,floor,scene.builtAt),[first])
 assert.deepEqual(wasteSites(plaza,floor,()=>true),[])
})

test('las muestras y los dos puestos de aseo dejan libre la cancha y la cola del mercado',()=>{
 const scene=collisionWorld(62)
 const bins=wasteSites(zones,floor,scene.builtAt,inMarketQueue)
 scene.displays(bins)
 assert.equal(bins.length,5)
 const pieces=scraps(zones,floor,scene.builtAt,bins)
 assert.ok(pieces.length<=160)
 for(const o of pieces){
   assert.ok(clearOfCourt(o.x,o.y,.043))
   assert.ok(o.index<32)
   assert.ok(!inLane(o.x,o.y,.1,.1))
   assert.ok(bins.every(b=>Math.hypot(o.x-b.x,o.y-b.y)>b.a))
 }
 for(const b of bins){
   assert.equal(inMarketQueue(b.x,b.y,b.a),false)
   const state={working:{Barrido:'C40','Recolección':'C212'},routes:{C212:b.zone,C40:b.zone}}
   const posts=cleanupPosts(state,bins,scene,floor,inMarketQueue)
   assert.equal(posts.size,2,b.zone)
   for(const p of posts.values()){
     assert.ok(!scene.routes.blocked(p.x,p.y))
     assert.ok(!inMarketQueue(p.x,p.y,.097))
     assert.equal(p.zone,b.zone)
     assert.equal(p.bin,b)
   }
   const pick=posts.get('C212')
   pick.settled=true
   const m={person:{action:pick.action},root:{position:pick,scale:{x:.52,y:.52}},cleanup:pick}
   const turn=workAngle(m,scene,floor,pick.yaw)
   assert.ok(turn!=null&&Math.cos(turn-pick.yaw)>.9999,b.zone)
   assert.equal(workAngle(m,scene,floor,pick.yaw,()=>true),null)
   assert.equal(workAngle(m,{blocked:()=> 'Casa'},floor,pick.yaw),null)
 }
 assert.equal(cleanupPosts({working:{},routes:{C212:'Cancha'}},bins,scene,floor).size,0)
})

test('afluencia, azar e inventario anterior conservan su significado al abrir una repetición',()=>{
 const state={zones,removed:5,generated:1460,working:{Barrido:'C40'},routes:{C40:'Mercado'}}
 const before=wasteReport(state)
 assert.match(before.origin,/no incluye el origen/)
 assert.match(before.inventory,/Mercado · 53 sueltos · 238 en bolsas · Barrido/)
 const wasteFlow={day:60,since:336,background:8,activity:12,quiet:4,last:{
   Cancha:{minute:435,background:1,activity:2},Plaza:{minute:480,background:1,activity:0}}}
 const {inventory,origin}=wasteReport({...state,wasteFlow})
 assert.equal(inventory,before.inventory)
 assert.match(origin,/20 en total/)
 assert.match(origin,/8 \(4 sin afluencia/)
 assert.match(origin,/08:00 · Plaza · 1 por azar\n07:15 · Cancha · 2 por afluencia y 1 por azar/)
})

test('la extracción deja la bolsa dentro de la boca antes de pasar por encima del labio',()=>{
 const point=new T.Vector3()
 for(const age of [39,68])for(const id of [212,3,5,48,60,10])for(const distance of [.71,.816,.89]){
   const a=character({uid:'C'+id,age,sex:'F'},true,true,false)
   const x=-.19/metre,y=-Math.sqrt(distance**2-.19**2)/metre
   const post=a.root.userData.cleanup={bin:{x,y,bottom:0},open:1,pull:0,job:'Recolección',settled:true}
   let inside=false,above=false
   for(let k=0;k<=100;k++){
     post.pull=k/100
     a.animate(10000+16*k,false,false,false,true,null,'Recogiendo residuos')
     a.root.updateMatrixWorld()
     const g=a.root.getObjectByName('reciclaje')
     if(!g.visible)continue
     const mesh=g.children[0],v=mesh.geometry.attributes.position
     let min=Infinity
     for(let i=0;i<v.count;i++){
       point.fromBufferAttribute(v,i).applyMatrix4(mesh.matrixWorld)
       const r=metre*Math.hypot(point.x-x,point.y-y),z=metre*point.z
       min=Math.min(min,z)
       if(z<=1.006&&r<=.374){
         assert.ok(r<.33-.064*(1-z),'La bolsa atraviesa la papelera')
         if(z<.86)inside=true
       }
     }
     if(inside&&min>1.015)above=true
   }
   assert.ok(inside&&above)
   post.open=.2
   a.animate(12000,false,false,false,true,null,'Recogiendo residuos')
   assert.equal(a.root.getObjectByName('reciclaje').visible,false)
 }
})
