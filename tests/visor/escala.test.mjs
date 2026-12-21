import test from 'node:test'
import assert from 'node:assert/strict'
import {metresPerUnit,observer,roads,walkCycle,cycleSize,cycleScale,
        takeoff,flightTime,arcHeight,fall,visitorSpeed} from '../../web/medidas.js'
import {pace} from '../../web/pisada.js'
import {collisionWorld} from '../../web/colisiones.js'

const near=(a,b,eps=1e-9)=>assert.ok(Math.abs(a-b)<eps,a+' ≠ '+b)
const rates=[15,30,60,120]
test('la calle admite peatones lado a lado y una moto a escala de la fachada',()=>{
 near(roads.street*metresPerUnit,3.2)
 near(observer.eye*metresPerUnit,1.6)
 near(observer.body*metresPerUnit,1.76)
 near(2*observer.radius*metresPerUnit,.64)
 assert.ok(4*observer.radius+cycleScale('Moto')*.424<roads.street)
 assert.ok(roads.main>roads.street&&roads.path<roads.street)
})
test('el visitante recorre la misma distancia a distintas cadencias y se detiene ante una fachada',()=>{
 const world=collisionWorld()
 world.piece('Fachada',2,0,.01,1,0,1)
 for(const hz of rates)for(const [low,running,metres] of [[true,false,1.18],[true,true,2.12],[false,false,2.4],[false,true,5.6]]){
   const speed=visitorSpeed(low,running)
   const p={x:0,y:0}
   for(let i=0;i<hz;i++)world.move(p,speed/hz,0,0)
   near(p.x*metresPerUnit,metres)
   for(let i=0;i<6*hz;i++)world.move(p,speed/hz,0,0)
   const gap=2-.01-observer.radius-p.x
   assert.ok(gap>=0&&gap<=speed/hz)
   assert.equal(world.move(p,speed/hz,0,0),'Fachada')
 }
})
test('solo el visitante agachado cabe bajo un alero y conserva su ancho y el apoyo del suelo',()=>{
 const w=collisionWorld(),low=observer.body-observer.bend
 near(low*metresPerUnit,1.16)
 near((observer.eye-observer.bend)*metresPerUnit,1)
 const roof=1.3/metresPerUnit
 w.solid('Alero',.7,0,.35,.8,roof,1)
 w.solid('Poste',1.4,0,.04,.04,0,1)
 assert.equal(w.move({x:0,y:0},.7,0,0),'Alero')
 const p={x:0,y:0}
 assert.equal(w.move(p,.7,0,0,low,()=>0),'')
 assert.equal(w.hit(p.x,p.y,0),'Alero')
 assert.equal(w.hit(p.x,p.y,0,null,null,low),'')
 near(w.vertical(p.x,p.y,0,.22,0,low),roof-low)
 assert.equal(w.move(p,.2,0,0,low,x=>x>.8?.06:0),'Alero')
 assert.ok(p.x<=.8)
 assert.equal(w.move(p,1,0,0,low),'Poste')
 assert.ok(p.x<=1.4-.04-observer.radius)
})
test('salto en A pie desde el suelo, el camino y el andén en cualquier cadencia',()=>{
 for(const hz of rates)for(const z of [-.217,-.039,0,.0325,.056,.0785,.096,.113]){
   const duration=flightTime(observer.jump)
   const ground=(x,y,old,next,floor)=>Math.max(floor,next)
   let f={height:0,vz:takeoff},peak=0
   for(let j=1;j<=Math.ceil(duration*hz);j++){
     f=fall(f.height,f.vz,1/hz,z,0,0,ground)
     near(f.height,arcHeight(Math.min(1,j/(duration*hz)),observer.jump))
     peak=Math.max(peak,f.height)
     assert.equal(f.grounded,j/hz>=duration)
   }
   near(peak*metresPerUnit,.39,.006)
   near(f.vz,0)
 }
})
test('un techo frena el ascenso sin dejar al observador en el aire',()=>{
 const cap=(x,y,old,next,floor)=>Math.min(.053,Math.max(next,floor))
 const top=fall(0,takeoff,.1,.02,0,0,cap)
 assert.equal(top.grounded,false)
 near(top.height,.033)
 near(top.vz,0)
 let f=top
 for(let i=0;i<4;i++)f=fall(f.height,f.vz,.06,.02,0,0,cap)
 near(f.height,0)
 assert.ok(f.grounded)
 const step=fall(.12,-.42,.1,.05,0,0,()=>.14)
 near(step.height,.09)
 assert.ok(step.grounded)
})
test('el desplazamiento y la pausa gobiernan pasos, rueda y bielas',()=>{
 for(const hz of rates)for(const riding of [false,'Bicicleta','Moto']){
   const d=.36,scale=.51
   const m={person:{riding},vx:d/hz,vy:0,root:{scale:{y:scale}}}
   for(let j=0;j<hz;j++)pace(m,1000/hz,false)
   if(riding){
     const rotation=d/(cycleSize.wheel*cycleScale(riding))
     near(m.roll,rotation)
     near(m.crank||0,riding==='Moto'?0:rotation/2.35)
   }else near(m.phase,2*Math.PI*d/(walkCycle*scale))
   const expected=structuredClone(m)
   pace(m,500,true)
   assert.deepEqual(m,expected)
   m.vx=0
   pace(m,250,false)
   near(m.phase||m.roll,expected.phase||expected.roll)
   assert.ok(m.strength<expected.strength)
 }
})
