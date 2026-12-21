import test from 'node:test'
import assert from 'node:assert/strict'
import {falls,plume,pointOnJet,fountainSpace} from '../../web/surtidores.js'
import {observer} from '../../web/medidas.js'
import {collisionWorld} from '../../web/colisiones.js'

test('las 15 boquillas descargan dentro de su vaso con el caudal y la gravedad de escena',()=>{
 assert.equal(falls.count+plume.count,15)
 for(const jet of [plume,falls]){
   const {start,height,drop,water,width,time}=jet
   const first=pointOnJet(jet,0),last=pointOnJet(jet,1)
   assert.equal(first.radius,start)
   assert.equal(first.z,height)
   assert.ok(first.up>0&&last.up<0)
   assert.ok(Math.abs(last.z-water)<1e-12&&Math.abs(last.radius-drop)<1e-12)
   const flux=first.velocity*width**2
   for(let i=0;i<=200;i++){
     const {radius,z,up,r,velocity}=pointOnJet(jet,i/200)
     assert.ok(Math.abs(up-(first.up-observer.gravity*time*i/200))<1e-10)
     assert.ok(Math.abs(velocity*r*r-flux)<1e-12)
     // El chorro inferior ha de pasar sobre la cenefa antes de caer.
     if(jet===falls&&radius+r>=.72&&radius-r<=.79)assert.ok(z-r>1.304)
     if(jet===plume)assert.ok(radius+r<.72)
     assert.ok(radius*Math.sin(Math.PI/jet.count)>r)
   }
 }
})

test('perfil de piedra y surtidores conservan la huella circular de la fuente',()=>{
 const w=collisionWorld(62)
 fountainSpace(w)
 for(let i=0;i<48;i++){
   const a=i*Math.PI/24
   assert.equal(w.blocked(1.64*Math.cos(a),1.64*Math.sin(a)),'Fuente')
   assert.equal(w.blocked(1.84*Math.cos(a),1.84*Math.sin(a)),'')
 }
 assert.equal(w.blocked(0,0),'Fuente')
})
