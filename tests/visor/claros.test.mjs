import test from 'node:test'
import assert from 'node:assert/strict'
import {timberLayout} from '../../web/claros.js'
import {collisionWorld} from '../../web/colisiones.js'
import {metresPerUnit,roads} from '../../web/medidas.js'

test('las trozas caben en el claro sin cerrar sus accesos, el río ni la salida',()=>{
 const channel=x=>-58.9+.55*Math.cos(x*.31)+.36*Math.sin(x*.72)
 for(let i=0;i<22;i++)for(const sign of [-1,1])for(const north of [false,true]){
   const p=(i-10.5)*5.6
   const lot={x:north?p:sign*58.8,y:north?sign*58.8:p,cut:1,stage:'secado',home:1}
   const all=timberLayout(lot,channel)
   assert.deepEqual(all,timberLayout(lot,channel))
   const w=collisionWorld(62,[lot])
   for(const {x,y,tx,ty,length:l,radius:r,yaw:a,stump:b,high:h} of all){
     assert.ok(l*metresPerUnit>=2.15&&l*metresPerUnit<=3.62)
     assert.ok(Math.abs(tx-lot.x)+b<2.34&&Math.abs(ty-lot.y)+b<2.34)
     for(let j=-16;j<=16;j++){
       const u=x+Math.cos(a)*l*j/32,v=y+Math.sin(a)*l*j/32
       assert.ok(Math.abs(u-lot.x)+r<2.3&&Math.abs(v-lot.y)+r<2.3)
       assert.ok(Math.abs(v-channel(u))>1.65+r)
       if(u<0)assert.ok(Math.abs(v)>roads.rural/2+r)
       assert.equal(w.blocked(u,v),'')
     }
     w.solid('Troza',x,y,l/2,r,0,2*r,a)
     assert.equal(w.blocked(tx,ty),'')
     w.solid('Tocón',tx,ty,b,b,0,h,0,true)
     assert.equal(w.hit(x,y,0),'Troza')
     assert.equal(w.hit(tx,ty,0),'Tocón')
     assert.equal(w.vertical(x,y,1,0),2*r)
     assert.equal(w.hit(x,y,2*r),'')
   }
   assert.equal(w.crossing(lot.x-2.8,lot.y,lot.x+2.8,lot.y),'')
   assert.equal(w.crossing(lot.x,lot.y-2.8,lot.x,lot.y+2.8),'')
 }
})

test('la tala progresa sin mover la madera anterior y cesa al abrir la parcela',()=>{
 const lot={x:58.8,y:19.6,cut:0,stage:'tala'}
 assert.deepEqual(timberLayout(lot),[])
 const a=timberLayout({...lot,cut:.5}),b=timberLayout({...lot,cut:.96})
 assert.equal(a.length,6)
 assert.deepEqual(a,b.slice(0,6))
 assert.deepEqual(timberLayout({...lot,cut:1,stage:'abierto'}),[])
 assert.deepEqual(timberLayout({...lot,cut:1},null,()=>true),[])
})
