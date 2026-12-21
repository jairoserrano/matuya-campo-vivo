import {test} from 'node:test'
import assert from 'node:assert/strict'
import {shifts,serviceNote,facing} from '../../web/turnos.js'
import {bakeryTargets} from '../../web/panaderia.js'
import {speaking} from '../../web/ocupaciones.js'

function sample(corn){
 return {lab:{flags:{commerce:true}},shop:{stock:{corn,rice:0,banana:0,beans:0,yam:0},prices:{corn:1}},
   night:{places:['horno','mercado','cafe','plaza'].map(key=>({x:0,y:0,key,staff:1}))}}
}
test('hornear y pedir tienen focos diferentes y nunca dan por hecha una compra',()=>{
 const w=sample(0),before=structuredClone(w),turn=shifts(w)
 const bake=turn({uid:'C237',action:'Horneando pan'}),buy=turn({id:296,action:'Comprando pan'})
 assert.equal(bake.target,bakeryTargets.oven)
 assert.equal(buy.target,bakeryTargets.trays)
 assert.equal(bake.state,'empty')
 assert.match(serviceNote(bake),/Sin insumos/)
 assert.match(serviceNote(buy),/no confirma un pago/)
 assert.equal(speaking('Comprando pan'),false)
 assert.equal(speaking('Horneando pan'),false)
 assert.equal(speaking('Conversando'),true)
 assert.deepEqual(w,before)
})
test('el turno depende de la actividad y la visibilidad, y distingue un archivo incompleto',()=>{
 const job={uid:'C169',action:'Horneando pan'}
 const serve=shifts({night:sample(1).night})
 for(const absent of [{riding:'Moto'},{absent:true},{indoors:true},{action:'En camino',assignment:job.action}]){
   assert.equal(serve({...job,...absent}),null)
 }
 const replay=serve(job)
 assert.equal(replay.state,'unknown')
 assert.match(serviceNote(replay),/Sin datos/)
 for(const person of [{id:169},{id:'169'},{uid:'C169',id:999}]){
   assert.equal(serve({...job,uid:undefined,...person}).variant,replay.variant)
 }
})
test('una ración disponible no basta para una compra de mercado',()=>{
 for(const [corn,snack,sale] of [[.079,'empty','empty'],[.08,'ready','empty'],[.449,'ready','empty'],[.45,'ready','ready']]){
   const turn=shifts(sample(corn))
   for(const action of ['Atendiendo el café','Sirviendo comidas','Horneando pan','Comprando pan']){
     assert.equal(turn({action}).state,snack)
   }
   for(const action of ['Vendiendo en la madrugada','Mercando temprano'])assert.equal(turn({action}).state,sale)
 }
 const w=sample(.45)
 w.lab.flags.commerce=false
 assert.equal(shifts(w)({action:'Comprando pan'}).state,'disabled')
})
test('el servicio de comida espera a que esté libre el paso y haya personal',()=>{
 const w=sample(.08),p={action:'Sirviendo comidas'}
 assert.equal(shifts(w,null,new Set())(p).open,false)
 const open=shifts(w,null,new Set(['plaza']))(p)
 assert.equal(open.open,true)
 assert.equal(facing({service:open}),0)
 w.night.places[3].staff=0
 const closed=shifts(w)(p)
 assert.equal(closed.open,false)
 assert.match(serviceNote(closed),/Sin personal/)
})
test('el tendero mira hacia el mostrador atendido al llegar, incluso en otra casa',()=>{
 const p={uid:'C23',home:17,x:-43,y:46.5,action:'Atendiendo tienda',assignment:'Atendiendo tienda'}
 const h={id:120,x:-42,y:47.6,store:{id:89,good:'eggs'}}
 const turn=shifts({homes:[h]},new Map([[h.id,{left:-43,right:-41,face:46.5}]]))
 const m={service:turn(p),root:{position:p}}
 assert.equal(facing(m),Math.PI/2)
 assert.equal(facing({...m,moving:true}),undefined)
 assert.equal(turn({...p,x:0}).target,null)
 assert.equal(serviceNote(m.service),'')
})
