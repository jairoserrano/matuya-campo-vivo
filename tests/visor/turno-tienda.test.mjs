import {test} from 'node:test'
import assert from 'node:assert/strict'
import {storeHome,staffedStores} from '../../web/turno-tienda.js'

const own={id:17,x:-17,y:-22,store:{id:92,good:'oil'}}
const other={id:120,x:-42,y:47.6,store:{id:89,good:'eggs'}}
const worker={uid:'C23',home:17,action:'Atendiendo tienda',assignment:'Atendiendo tienda',
              destX:0,destY:0,x:-43,y:46.5}
const w={homes:[own,other],farmers:[worker]}

test('la casa del empleado no sustituye al destino de un turno atendido',()=>{
 const original=structuredClone(w)
 for(const minute of [0,810,1230]){
   const next={...w,minute}
   assert.equal(storeHome(next,worker),other)
   assert.deepEqual([...staffedStores(next)],[120])
 }
 assert.deepEqual(w,original)
})
test('la asignación por sí sola, el viaje y la ausencia no abren el mostrador',()=>{
 for(const change of [{action:'En camino'},{action:'En casa'},{assignment:''},{absent:true}]){
   const p={...worker,...change}
   assert.equal(storeHome(w,p),null)
   assert.equal(staffedStores({...w,farmers:[p]}).size,0)
 }
})
test('la posición real prevalece sobre destinos antiguos y permite el trazado sin vías',()=>{
 const shifted={...worker,destX:own.x,destY:own.y}
 assert.equal(storeHome(w,shifted),other)
 assert.equal(storeHome(w,{...shifted,x:-18,y:-23}),own)
 assert.equal(storeHome(w,{...shifted,x:-18,y:-21}),null)
 const direct={...w,lab:{flags:{roads:false}}}
 assert.equal(storeHome(direct,worker),null)
 assert.equal(storeHome(direct,{...worker,x:other.x,y:other.y}),other)
})
test('la repetición y los destinos ambiguos conservan la presentación neutra',()=>{
 for(const farmers of [undefined,[],[{action:worker.action}], [{...worker,x:undefined}]])
   assert.equal(staffedStores({...w,farmers}),null)
 for(const homes of [[own],[own,{...other,store:null}],[own,other,{...other,id:122}]]){
   assert.equal(storeHome({homes},worker),null)
   assert.equal(staffedStores({...w,homes}),null)
 }
})
