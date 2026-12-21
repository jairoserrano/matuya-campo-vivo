import test from 'node:test'
import assert from 'node:assert/strict'
import {pace,ankleAt,pelvisHeight,atRest} from '../../web/pisada.js'
import {walkCycle,metresPerUnit} from '../../web/medidas.js'

const turn=2*Math.PI
test('la suela plantada conserva su sitio incluso cuando el paso se acorta',()=>{
 for(const hz of [15,30,60,120])for(const elder of [false,true])for(const speed of [.12,.4,.76,1.21]){
   const scale=.51,delta=speed/(hz*metresPerUnit)
   const person={person:{},look:{elder},root:{scale:{y:scale}},vx:delta,vy:0}
   let previous,contact=0
   for(let i=0;i<hz*5;i++){
     pace(person,1000/hz,false)
     const s=person.strength,t=person.phase/turn
     const stride=.25*walkCycle*(elder?.76:1)*s
     const sole=ankleAt({},t,stride,s,false)
     const y=sole.y*scale-i*delta
     if(i>hz&&previous.t<t&&t<.5){
       const slide=Math.abs(previous.y-y)*metresPerUnit
       assert.ok(slide<1e-6,'Deslizamiento de '+slide+' m a '+speed+' m/s')
       contact++
     }
     previous={t,y}
   }
   assert.ok(contact>hz,'Faltaron apoyos medibles')
 }
})

test('talón y punta transfieren la carga sin atravesar el piso ni estirar la rodilla',()=>{
 const sole=[[-.112,-.033],[-.106,-.038],[-.095,-.042],[-.074,-.043],[.036,-.043],[.041,-.037]]
 for(const running of [false,true])for(const strength of [.12,.36,.65,.89,1]){
   const stride=walkCycle*(running?1.27:1)*.25*strength
   let planted=0
   for(let i=0;i<2000;i++){
     const t=i/2000,hip=pelvisHeight(t,stride,running)
     const {y,z,pitch}=ankleAt({},t,stride,strength,running)
     assert.ok(Math.hypot(hip-z,y)<=.465,'Tobillo fuera de alcance')
     const clearance=Math.min(...sole.map(([a,b])=>z+a*Math.sin(pitch)+b*Math.cos(pitch)))
     assert.ok(clearance>=-1e-8,'Penetra el piso a los '+Math.round(100*t)+' % del ciclo')
     if(clearance<1e-8)planted++
   }
   assert.ok(Math.abs(planted/2000-(running?.50:.59))<.002)
 }
})

test('el reposo responde al estado del motor',()=>{
 for(const action of ['Descansando','Siesta','Recuperándose','Inconsciente'])assert.ok(atRest(action))
 for(const action of ['Regando','Bebiendo agua','En camino','En espera'])assert.ok(!atRest(action))
})
