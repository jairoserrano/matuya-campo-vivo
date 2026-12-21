import {test} from 'node:test'
import assert from 'node:assert/strict'
import {roadsideAlert,ambulanceRoute,roadMotion,freightTurns,bays,inLane} from '../../web/ruta-vial.js'
import {collisionWorld} from '../../web/colisiones.js'
import {outdoorFurniture} from '../../web/paso-libre.js'

function follow(motion,from,to){
 let last=from
 const visited=[]
 for(let j=0;j<120;j++){
   const {x,y}=motion.frame([16.7,33.3,85,10][j%4])
   assert.ok(x===last[0]||y===last[1],'ningún cuadro corta una esquina')
   last=[x,y]
   visited.push(last)
 }
 assert.deepEqual(last,to)
 return visited
}

test('un conductor a pie o un corte incompleto no produce una ambulancia',()=>{
 const dispatch={uid:'C8',medic:'C2'}
 assert.equal(ambulanceRoute(dispatch),null)
 const route=[[-10,6.5],[-9.5,6.5],[-9.5,6]]
 const driving={route,phase:'driving',index:1}
 for(const bad of [{phase:'foot'},{index:3},{index:-1},{route:[null,0]},{route:[route[0],route[2]]}]){
   assert.equal(ambulanceRoute({...dispatch,ambulance:{...driving,...bad}}),null)
 }
 assert.equal(ambulanceRoute({ambulance:driving}),null)
 assert.equal(ambulanceRoute({...dispatch,ambulance:driving}).angle,0)
 const parked=ambulanceRoute({...dispatch,ambulance:{...driving,index:2,phase:'parked'}})
 assert.equal(parked.angle,-Math.PI/2)
})

test('una ruta nueva conserva las esquinas pendientes de la respuesta anterior',()=>{
 const m=roadMotion()
 m.set({tick:0},[[-11,6.5]],0)
 m.set({tick:1},[[-10.5,6.5],[-10,6.5],[-9.5,6.5]],0)
 const p=m.frame(20)
 const from=[p.x,p.y]
 assert.ok(p.x>-11&&p.x<-9.5)
 m.set({tick:3},[[-9.5,6],[-9.5,5.5],[-9.5,5],[-9.5,4.5]],-Math.PI/2)
 const poses=follow(m,from,[-9.5,4.5])
 assert.ok(poses.some(([x,y])=>x===-9.5&&y===6.5))
 assert.equal(m.frame(20).angle,-Math.PI/2)
})

test('un camión de ida o de regreso conserva las dos esquinas hasta la plaza',()=>{
 for(const reverse of [false,true]){
   const start=[-11,0],end=[-6,6.5]
   const [a,b]=reverse?[end,start]:[start,end]
   const path=freightTurns(a,...b)
   assert.deepEqual(path,[[-9.5,a[1]],[-9.5,b[1]],b])
   const m=roadMotion()
   m.set({tick:0},[a],reverse?Math.PI:0)
   m.set({tick:16},path,reverse?Math.PI:0)
   const poses=follow(m,a,b)
   for(const y of [0,6.5])assert.ok(poses.some(q=>q[0]===-9.5&&q[1]===y))
 }
 assert.deepEqual(freightTurns([-9.5,0],-9.5,2),[[-9.5,2]])
})

test('repetir, pausar, rebobinar o cambiar de viaje no añade movimiento fantasma',()=>{
 const m=roadMotion()
 m.set({tick:1},[[-22,6.5]],0)
 m.set({tick:6},[[-16,6.5]],0)
 m.set({tick:6},[[-16,6.5]],0)
 assert.equal(m.frame(0).x,-22)
 assert.ok(m.frame(16).x<-16)
 m.set({tick:6,paused:true},[[-16,6.5]],0)
 assert.equal(m.frame(1000).x,-16)
 m.set({tick:0},[[14,6.5]],Math.PI)
 assert.equal(m.frame(1).x,14)
 m.set({tick:1},[[0,6.5]],0,true)
 assert.equal(m.frame(4000).x,0)
 m.set({tick:100},[[1,6.5]],0)
 assert.equal(m.frame(1).x,1)
})

test('el giro de rueda acumula solo el recorrido y no la distancia entre cortes',()=>{
 const v=roadMotion()
 v.set({tick:0},[[-11,0]],0)
 v.set({tick:1},[[-9.5,0],[-9.5,1.5]],Math.PI/2)
 let travelled=0,peak=0
 for(let i=0;i<150;i++){
   v.frame(16)
   travelled+=v.distance
   peak=Math.max(peak,v.steer)
 }
 assert.ok(Math.abs(travelled-3)<1e-8)
 assert.ok(peak>0&&peak<=.15)
 assert.equal(v.steer,0)
 for(const tick of [57,0,100]){
   v.set({tick},[[12+tick,3]],0)
   v.frame(16)
   assert.equal(v.distance,0)
   assert.equal(v.steer,0)
 }
})

test('las doce plazas conservan el índice y dejan espacio para bus y camión',()=>{
 const w=collisionWorld(62)
 const rows=[-22,-6,17].flatMap(x=>[-1.5,-.5,.5,1.5].map(i=>({x:x+.62*i,y:5.53})))
 const result=w.parking(rows.map((p,bay)=>({...p,bay,kind:'Bicicleta'})))
 assert.equal(result.length,12)
 result.forEach(({x,y,turn},i)=>{
   assert.deepEqual({x,y,turn},bays[i])
   assert.ok(Math.hypot(x-rows[i].x,y-rows[i].y)<=1.3)
   assert.equal(inLane(x,y,turn?.39:.15,turn?.15:.39),false)
   assert.equal(w.vehicleAt(x,y),'Bicicleta estacionada')
 })
})

test('las bicicletas sin bahía buscan las bandas sin perder su punto de recogida',()=>{
 const w=collisionWorld(62)
 const rows=[-16.5,-16].map(y=>({x:-13.5,y,kind:'Bicicleta',bay:null}))
 const before=structuredClone(rows),positions=w.parking(rows)
 assert.deepEqual(rows,before)
 assert.equal(positions.length,rows.length)
 positions.forEach(({x,y,turn},i)=>{
   assert.ok(turn&&Math.abs(y+16)>1.28)
   assert.ok(Math.hypot(x-rows[i].x,y-rows[i].y)<=1.3)
   assert.equal(w.vehicleAt(x,y),'Bicicleta estacionada')
 })
 assert.ok(Math.abs(positions[0].y+16)>1.625)
 assert.equal(w.vehicleAt(-13.5,-16),'')
 assert.deepEqual(w.parking(rows),positions)
})

test('las ruedas y el manillar pueden chocar aunque el centro esté libre',()=>{
 const w=collisionWorld(62)
 w.piece('Muro',0,.55,.3,.05,0,1)
 assert.equal(w.blocked(0,0),'')
 assert.equal(w.ridingSpace(0,0,1,0,1),false)
 assert.equal(w.ridingSpace(0,0,0,1,1),true)
 w.vehicles([{x:.5,y:0,angle:0,name:'Bus',a:.12,b:.42}])
 assert.equal(w.ridingSpace(0,0,0,1,1),false)
})

test('de madrugada el mercado emplea su propio mostrador sin duplicarlo',()=>{
 const market={x:-5,y:8,staff:1,key:'mercado'}
 const cafe={x:-5,y:0,staff:1,key:'cafe'}
 const items=places=>outdoorFurniture({night:{places}})
 assert.deepEqual(items([market]),[])
 const counter=items([cafe])
 assert.equal(counter.length,3)
 assert.ok(counter.every(p=>Math.abs(p.x-(cafe.x-1.25))<=1.04&&p.y+p.b<-.6&&p.y-p.b>-.98))
 assert.deepEqual(items([{...cafe,staff:0}]),[])
})

test('la señal de parqueo solo ocupa espacio con las paradas visibles',()=>{
 const w=collisionWorld(62),flags={traffic:true,mobility:true}
 const data={traffic:{},lab:{flags}}
 const posts=outdoorFurniture(data)
 assert.equal(posts.length,3)
 w.displays(posts)
 for(const {x,y} of posts)assert.equal(w.crossing(x-.5,y,x+.5,y),'Señal de parqueo')
 flags.mobility=false
 w.displays(outdoorFurniture(data))
 assert.equal(w.hit(posts[0].x,posts[0].y,0),'')
})

test('el observador a pie respeta ambas ruedas, el giro y la bajada de la moto',()=>{
 const w=collisionWorld(62)
 const bike={a:.22*.56,b:.58*.56,cos:0,sin:1}
 const actor={position:{x:0,y:0},scale:{x:.452,z:.534},userData:{uid:'C4',bike}}
 w.people([actor])
 assert.equal(w.hit(.414,0,0),'C4')
 assert.equal(w.hit(.428,0,0),'')
 assert.equal(w.hit(0,.414,0),'')
 assert.equal(w.hit(.414,0,0,null,actor),'')
 actor.userData.bike=null
 w.people([actor])
 assert.equal(w.hit(.414,0,0),'')
 assert.equal(w.hit(.185,0,0),'C4')
 assert.equal(w.hit(.20,0,0),'')
 actor.userData.absent=true
 w.people([actor])
 assert.equal(w.hit(.185,0,0),'')
})

test('el borde del vehículo respeta el ancho del peatón también en otra celda',()=>{
 const w=collisionWorld()
 w.vehicles([{x:1.18,y:0,angle:0,name:'Ambulancia',a:.6,b:.32}])
 assert.equal(w.vehicleAt(2.004,0),'')
 assert.equal(w.vehicleAt(2.004,0,.235),'Ambulancia')
 assert.equal(w.vehicleAt(2.02,0,.235),'')
})

test('la espera de auxilio solo se ve en el lugar de una alerta vigente',()=>{
 const patient=Object.freeze({uid:'C5',x:3,y:4,indoors:true,action:'Esperando auxilio'})
 const traffic={alerts:[{x:3,y:4,uid:'C5',medic:'C3'}]}
 assert.ok(roadsideAlert(patient,traffic))
 assert.equal(roadsideAlert(patient,null),undefined)
 assert.equal(roadsideAlert(patient,{alerts:[]}),undefined)
 for(const diff of [{uid:'C3'},{x:4},{y:3},{action:'Durmiendo'},{action:'Trasladado al puesto de salud'}]){
   assert.equal(roadsideAlert({...patient,...diff},traffic),undefined)
 }
 assert.ok(patient.indoors)
})

test('un corte anterior a las bahías permite girar en el mismo sitio sin invadir la calzada',()=>{
 const w=collisionWorld(62)
 const [p]=w.parking([{uid:'C2',kind:'Moto',x:7,y:4}])
 assert.equal(p.x,7)
 assert.equal(p.y,4)
 assert.equal(p.turn,true)
 assert.equal(w.hit(7,4,0),'Moto estacionada')
 assert.equal(w.vehicleAt(7,3.5),'')
 assert.equal(inLane(p.x,p.y,.39,.15),false)
})
