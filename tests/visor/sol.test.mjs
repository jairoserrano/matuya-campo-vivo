import {test} from 'node:test'
import assert from 'node:assert/strict'
import {solar,overcast} from '../../web/sol.js'

test('sale por el este, se pone al oeste y cambia de lado en los solsticios del Caribe',()=>{
 for(const d of [1,80,172,265,355,1015,1155,1461]){
   assert.ok(solar(d,7).x>.85&&solar(d,7).z>0)
   assert.ok(solar(d,17).x<-.83&&solar(d,17).z>0)
   assert.ok(solar(d,5).z<0&&solar(d,19).z<0)
   for(let t=0;t<1440;t+=5){
     const {x,y,z}=solar(d,t/60)
     assert.ok(Math.abs(Math.hypot(x,y,z)-1)<1e-10)
   }
 }
 assert.ok(solar(172,12).y>0&&solar(355,12).y<0)
 assert.ok(Math.abs(solar(80,12).z-.985)<.005)
})

test('no desplaza los días de los archivos al pasar por febrero de 2028',()=>{
 const day=iso=>1+(Date.parse(iso)-Date.parse('2025-01-01'))/86400000
 const f=iso=>solar(day(iso),12).z
 assert.ok(f('2028-02-28')<f('2028-02-29')&&f('2028-02-29')<f('2028-03-01'))
 assert.equal(f('2029-01-01'),f('2025-01-01'))
 assert.deepEqual(solar(undefined,12),solar(1,12))
})

test('cobertura limitada, con valor estable en archivos sin clima',()=>{
 assert.ok(overcast({rain:30,rad:3})>overcast({rain:0,rad:6}))
 assert.ok(overcast({rain:300,rad:0})<=1)
 assert.ok(overcast({rain:0,rad:100})>=0)
 assert.equal(overcast(),overcast({}))
})
