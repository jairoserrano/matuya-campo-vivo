import test from 'node:test'
import assert from 'node:assert/strict'
import {herds} from '../../web/ganado.js'
import {milking,observer,metresPerUnit} from '../../web/medidas.js'
import {collisionWorld} from '../../web/colisiones.js'
import {outdoorFurniture} from '../../web/paso-libre.js'

function pasture(){
 return {lab:{flags:{sinMagia:true}},plots:[{x:-18.12,y:21.23,use:'potrero'}],
   homes:[{id:2,pasture:0,animals:{vacas:2}}]}
}

test('se puede ordeñar en la coordenada del motor sin pasar por la res',()=>{
 const w=pasture(),herd=herds(w),animals=herd.get(0)
 assert.equal(animals.length,2)
 const scene=collisionWorld(62)
 scene.displays(outdoorFurniture(w,[],herd))
 const x=-18,y=21
 assert.equal(scene.hit(x,y,0),'')
 assert.equal(scene.routes.blocked(x,y),'')
 const {udder,bounds}=animals[0]
 assert.ok(Math.abs(Math.hypot(udder.x-x,udder.y-y)-milking.distance)<1e-8)
 assert.ok((milking.distance-Math.min(bounds.a,bounds.b))>=observer.radius)
 assert.ok((milking.distance-milking.side)*metresPerUnit<.6)
 for(const a of animals){
   assert.equal(scene.hit(a.x,a.y,0),'Vaca')
   assert.equal(scene.routes.crossing(a.x,a.y-.62,a.x,a.y+.62),'Vaca')
 }
})

test('el ganado evita el taller y su zona de trabajo',()=>{
 const w=pasture()
 const shop={kind:'molino',x:-17.05,y:20.1,workX:-18.05,workY:20.1}
 w.fabricas={plants:{shop}}
 const herd=herds(w)
 const scene=collisionWorld(62)
 scene.displays(outdoorFurniture(w,[],herd))
 assert.equal(herd.get(0).length,2)
 assert.equal(scene.routes.blocked(shop.workX,shop.workY),'')
 for(const a of herd.get(0))assert.equal(scene.routes.blocked(a.x,a.y),'Vaca')
})

test('una referencia vieja al potrero no deja animales invisibles',()=>{
 const w=pasture()
 const scene=collisionWorld(62)
 const res=herds(w).get(0)[0]
 scene.displays(outdoorFurniture(w,[],herds(w)))
 w.plots[0].use='cultivo'
 assert.equal(herds(w).size,0)
 scene.displays(outdoorFurniture(w,[],herds(w)))
 assert.equal(scene.routes.blocked(res.x,res.y),'')
 w.plots[0].use='potrero'
 w.lab.flags.sinMagia=false
 assert.equal(herds(w).size,0)
})
