import test from 'node:test'
import assert from 'node:assert/strict'
import {workZones,pointedWork,workDescription,footDepth} from '../../web/vallas.js'
import {collisionWorld} from '../../web/colisiones.js'
import {outdoorFurniture} from '../../web/paso-libre.js'
import {metresPerUnit} from '../../web/medidas.js'

const state=()=>({lab:{flags:{infrastructure:true}},homes:[],
 village:{tasks:{
   'Obras viales':{name:'Vía norte',x:0,y:14.5,work:0},
   Mecánica:{name:'Acueducto',x:2,y:8,work:0},
   Electricidad:{name:'Red eléctrica',x:1,y:8,work:8}
 },assets:{'Vía norte':{condition:42.5}}}})
test('las órdenes contiguas conservan su posición lógica y sus pies caben en el mismo escalón',()=>{
 const w=state(),before=structuredClone(w)
 const floor={height:(x,y)=>y<7.9?.0215:y<8.005?.0718:y<8.13?.122:-.041}
 const zones=workZones(w,floor),[span,north]=zones
 assert.equal(zones.length,2)
 assert.deepEqual(outdoorFurniture(w,null,null,zones),zones.map(z=>z.bounds))
 for(const {bounds:b,legs} of zones)for(const {x,z} of legs){
   for(const corner of [-1,1])assert.equal(floor.height(x,b.y+corner*footDepth/2)-.002,z)
   assert.ok(Math.abs((b.top-z)*metresPerUnit-1.22)<1e-7)
 }
 assert.equal(span.orders.length,2)
 assert.ok(span.y<8&&span.y>=7.95)
 assert.equal(north.y,14.5)
 assert.deepEqual(w,before)
})
test('E distingue la cara y los extremos, elige la obra apuntada y respeta muros y distancia',()=>{
 const w=state(),zones=workZones(w),space=collisionWorld()
 space.displays(zones.map(z=>z.bounds))
 const aim=(x,y,a=0,b=1)=>pointedWork({x,y,z:.32},{x:a,y:b,z:0},zones,space)
 assert.equal(aim(-1,14.5,1,0),'Obras viales')
 assert.equal(aim(1,7),'Electricidad')
 assert.equal(aim(2,7),'Mecánica')
 assert.equal(aim(2.25,9,0,-1),'Mecánica')
 assert.equal(aim(2,4),undefined)
 assert.equal(aim(2,9),undefined)
 assert.equal(aim(2,7,0,-1),undefined)
 space.solid('Pared',2,7.5,.3,.03,0,1)
 assert.equal(aim(2,7),undefined)
 assert.equal(workDescription(w,'Obras viales'),'Vía norte · Obras viales · Pendiente de inicio · Estado 43/100')
 assert.equal(workDescription(w,'Electricidad'),'Red eléctrica · Electricidad · Con trabajo registrado')
 w.lab.flags.infrastructure=false
 assert.deepEqual(workZones(w),[])
 assert.equal(workDescription(w,'Obras viales'),'')
 assert.deepEqual(workZones({}),[])
})
