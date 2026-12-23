import test from 'node:test'
import assert from 'node:assert/strict'
import {farewell,arrival,cross} from '../../web/umbral.js'
import {busPilot,maneuver,beyond} from '../../web/paraderos.js'

const open={point:(t,x,y)=>[t,x,y],append:(path,p)=>path.push(p)}
const floor={height:()=>0}
const model=()=>({root:{position:{x:0,y:0,z:0},rotation:{z:0}}})

test('termina el camino pendiente y llega a la puerta antes de ocultarse',()=>{
 const m=model(),r=farewell([0,0],[[1,0],[2,0]],[2,1],open,0,1000)
 assert.equal(r.total,3)
 let seen=0,previous=0
 for(let t=0;t<r.ms;t+=16){
   assert.ok(cross(m,r,t,16,floor,false));seen++
   assert.ok(Math.hypot(m.vx,m.vy)<.2);previous=m.root.position.x
 }
 assert.ok(seen>20&&previous>1.9&&m.root.position.y>.9)
 assert.equal(cross(m,r,r.ms,16,floor,false),false)
})

test('un salto del reloj no se dibuja como una entrada',()=>{
 assert.equal(farewell([0,0],[],[30,0],open,0,1000),null)
 assert.equal(farewell([0,0],[],[1,0],open,0,0),null)
 assert.equal(farewell([0,0],[],[0,0],open,0,1000),null)
})

test('quien sale parte de la puerta y llega antes de la entrega siguiente',()=>{
 const r=arrival([17,9.6],[14,6],open,0,800),m=model()
 cross(m,r,0,16,floor,false)
 assert.deepEqual([m.root.position.x,m.root.position.y],[17,9.6])
 assert.ok(r.ms<=720)
})

test('el bus espera en su cupo, sale al carril y vuelve a orillarse',()=>{
 const go=busPilot(),row={stop:-22,x:-19.5,y:7.25},pose={x:-19.5,y:7.25,angle:0}
 assert.ok(go({tick:1},null,row,pose).reset)
 assert.deepEqual(go({tick:2},{x:-22,back:false},row,pose).points,[[-19.5,7.25]])
 const out=go({tick:5},{x:-18.2,back:false},row,pose)
 assert.ok(!out.reset&&out.points.length>5)
 assert.deepEqual(out.points.at(-1),[-18.2,6.5])
 const there={stop:-6,x:-2.6,y:7.25}
 const end=go({tick:20},null,there,{x:-7,y:6.5,angle:0})
 assert.deepEqual(end.points[0],[-6,6.5])
 assert.deepEqual(end.points.at(-1),[-2.6,7.25])
})

test('las maniobras son continuas',()=>{
 let p=[0,0]
 for(const q of maneuver({x:0,y:0,angle:0},{x:4,y:.75,angle:Math.PI})){
   assert.ok(Math.hypot(q[0]-p[0],q[1]-p[1])<2);p=q
 }
})

test('el camión entra y sale por fuera del mapa',()=>{
 assert.equal(beyond({status:'En bodega',x:-51.5,y:0,wait:300}),null)
 assert.ok(beyond({status:'En bodega',x:-51.5,y:0,wait:20}).x<-60)
 assert.equal(beyond({status:'En bodega',x:-51.5,y:0,wait:0}).x,-51.5)
 assert.equal(beyond({status:'En bodega',x:-51.5,y:0}),null)
 assert.equal(beyond({status:'En plaza',x:1,y:0}).x,1)
})
