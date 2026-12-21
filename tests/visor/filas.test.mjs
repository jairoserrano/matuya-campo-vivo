import {test} from 'node:test'
import assert from 'node:assert/strict'
import {shifts,serviceNote,serviceTitle} from '../../web/turnos.js'
import {approach,atCounter} from '../../web/filas.js'
import {walkingSpace} from '../../web/paso-libre.js'

const actor=(n,action='Comprando pan',x=-7.5,y=8)=>({uid:'C'+n,x,y,action})
const sample=()=>{
 const workers=[3,4,5,6].map(i=>actor(i,'Horneando pan',-8,8.5))
 const service={workers:workers.map(p=>p.uid),line:['C2','C1'],orders:{C1:'waiting',C2:'served'},
   oven:{ready:0,count:0,elapsed:0,phase:'empty',flour:0}}
 return {tick:40,night:{day:2,places:[{key:'horno',x:-8,y:8,staff:4,visitors:2,service}]},
   farmers:[actor(1),actor(2),...workers]}
}
test('la llegada confirmada manda incluso si el identificador y el archivo están al revés',()=>{
 const w=sample(),copy=structuredClone(w),s=shifts(w)
 const [p,q,b,c,r,t]=w.farmers.map(s)
 assert.deepEqual([b,c,r,t].map(x=>x.seat.task),['pala','despacho','rodillo','lata'])
 assert.equal(p.seat.task,'fila')
 assert.equal(q.seat.task,'pedir')
 assert.equal(q.seat.x,c.seat.x)
 assert.equal(q.exchange,c.exchange)
 assert.equal(serviceTitle(q),'Recibiendo el pan')
 assert.equal(serviceTitle(c),'Entregando pan')
 assert.equal(serviceNote(q),'Pago registrado')
 assert.match(serviceTitle(p),/fila/)
 assert.deepEqual(w,copy)
})
test('la última pieza pagada no vuelve al mostrador y queda libre el primer lugar',()=>{
 const w=sample(),orders={},[p,q]=w.farmers
 const at=()=>shifts(w,null,null,orders)
 const first=at()(q)
 w.tick++
 assert.equal(at()(q).exchange,first.exchange)
 const service=w.night.places[0].service
 service.orders.C2='collected'
 service.line=['C1']
 w.tick++
 const latest=at()
 assert.equal(latest(p).seat.task,'pedir')
 assert.equal(latest(q).seat,undefined)
 assert.equal(latest(p).exchange,undefined)
 assert.equal(serviceTitle(latest(q)),'Con el pan comprado')
 assert.equal(serviceNote(latest(q)),'Compra completada')
})
test('una sola persona puede volverse hacia la cola sin abandonar el horno',()=>{
 const w=sample(),site=w.night.places[0],worker=w.farmers[2]
 site.staff=1
 site.service.workers=[worker.uid]
 const [p,q,s]=w.farmers.map(shifts(w))
 assert.equal(p.seat.task,'fila')
 assert.equal(q.seat.x,s.seat.x)
 assert.equal(s.seat.task,'despacho')
 assert.equal(q.exchange,s.exchange)
 site.service.orders.C2='waiting'
 const waiting=shifts(w)(worker)
 assert.equal(waiting.seat.task,'pala')
 assert.deepEqual([waiting.seat.x,waiting.seat.y],[s.seat.x,s.seat.y])
})
test('las dos cajas despachan raciones distintas y el recibo no viaja a la fila vecina',()=>{
 const vendors=[actor(1,'Vendiendo en la madrugada',-4,8.5),actor(2,'Vendiendo en la madrugada',-6,8.5)]
 const buyers=[3,4,5].map(n=>actor(n,'Mercando temprano',n===4?-6:-4,8))
 const service={workers:['C1','C2'],orders:{C3:'served',C4:'served',C5:'waiting'},
   line:['C4','C3','C5'],lanes:{C3:0,C4:1},receipts:{
     C3:{tick:78,item:'corn',qty:.45,amount:.45,lane:0,host:'C1'},
     C4:{tick:77,item:'rice',qty:.45,amount:.765,lane:1,host:'C2'}
   }}
 const w={tick:78,farmers:[...vendors,...buyers],night:{day:2,places:[{key:'mercado',x:-5,y:8,staff:2,service}]}}
 const before=structuredClone(w),memory={}
 const [a,b,c,d,e]=w.farmers.map(shifts(w,null,null,memory))
 assert.equal(a.exchange,c.exchange)
 assert.equal(b.exchange,d.exchange)
 assert.notEqual(a.exchange,b.exchange)
 assert.equal(e.exchange,undefined)
 assert.equal(a.seat.x,c.seat.x)
 assert.equal(b.seat.x,d.seat.x)
 assert.match(serviceNote(c),/Maíz · 450 g/)
 assert.match(serviceNote(d),/Arroz · 450 g/)
 assert.deepEqual(w,before)
 w.tick++
 service.orders.C4='collected'
 service.line=['C3','C5']
 service.lanes={C3:0,C5:1}
 const [aa,bb,cc,dd,ee]=w.farmers.map(shifts(w,null,null,memory))
 assert.equal(aa.exchange,a.exchange)
 assert.equal(cc.exchange,c.exchange)
 assert.equal(dd.seat,undefined)
 assert.equal(ee.seat.x,d.seat.x)
 assert.equal(bb.exchange,undefined)
 assert.equal(ee.receipt,undefined)
})
test('separar existencias de pan, harina, masa y cocción',()=>{
 const w=sample(),p=w.farmers[1],service=w.night.places[0].service
 const info=()=>serviceNote(shifts(w)(p))
 service.orders.C2='empty'
 assert.equal(info(),'Sin insumos')
 service.oven.flour=4
 assert.equal(info(),'Sin pan listo')
 for(const [phase,text] of [['preparing','Preparando la masa'],['baking','Pan en el horno'],['cooling','Enfriando la tanda']]){
   service.oven.phase=service.orders.C2=phase
   assert.equal(info(),text)
 }
})
test('el cliente se acerca despacio, se congela al pausar y solo pide en posición',()=>{
 const seat={x:1,y:0}
 const space=walkingSpace({revision:1,blocked:()=>false,crossing:()=>false})
 const m={root:{position:{x:0,y:0},rotation:{z:0}},service:{seat},packet:{space},person:{},drawX:0,drawY:0}
 const frame=stopped=>{
   m.moving=false
   approach(m,100,stopped)
   atCounter(m)
   return m.drawX=m.root.position.x
 }
 const first=frame(false)
 assert.ok(first>0&&first<.05)
 assert.equal(m.service.settled,false)
 assert.equal(frame(true),first)
 for(let i=0;i<30;i++)frame(false)
 assert.equal(m.drawX,1)
 assert.equal(m.service.settled,true)
})
test('ni la ruta de reproducción de un solo punto ni el recorte de cámara cambian el turno',()=>{
 const s=sample(),p=s.farmers[2],duty=shifts(s)(p)
 const space=walkingSpace({revision:1,blocked:()=>false,crossing:()=>false})
 const m={root:{position:{x:p.x,y:p.y},rotation:{z:0}},service:duty,path:[[0,p.x,p.y]],packet:{space},person:p}
 approach(m,0,true)
 atCounter(m)
 assert.equal(duty.settled,true)
 assert.equal(m.root.position.x,duty.seat.x)
 assert.equal(m.root.position.y,duty.seat.y)
})
test('cada caja y cada puesto de espera caben en la terraza del mercado',()=>{
 const vendors=Array.from({length:8},(_,i)=>actor(i,'Vendiendo en la madrugada',-5,8.5))
 const buyers=Array.from({length:40},(_,i)=>actor(i+10,'Mercando temprano',-5,8))
 const w={farmers:[...buyers,...vendors],night:{places:[{key:'mercado',x:-5,y:8,staff:8,visitors:40}]}}
 const seats=w.farmers.map(shifts(w)).map(s=>s.seat)
 assert.equal(seats.filter(s=>s.task==='pedir').length,2)
 for(const [i,a] of seats.entries()){
   assert.ok(a.y>7.55&&a.y<8.8)
   for(const b of seats.slice(i+1))assert.ok(Math.hypot(a.x-b.x,a.y-b.y)>.248)
 }
})
