import test from 'node:test'
import assert from 'node:assert/strict'
import {workAngle} from '../../web/frente.js'

const user=action=>({
 person:{action},root:{position:{x:7,y:-5,z:.3},rotation:{z:.3},scale:{x:.47,y:.53}}
})
const flat={height:()=>.3}
const free={blocked:()=>''}
const full={routes:{blocked:()=> 'casa'}}

test('El frente sólo orienta el trabajo estacionario con espacio variable',()=>{
 for(const action of ['Ordeñando','En camino','Atendiendo tienda','Dando primeros auxilios','En la cancha']){
   assert.equal(workAngle(user(action),full,flat),undefined)
 }
 const m=user('Preparando terreno')
 assert.equal(workAngle(m,free,flat),.3)
 for(const key of ['moving','indoor','absent'])assert.equal(workAngle({...m,[key]:true},full,flat),undefined)
 m.person.riding='Moto'
 assert.equal(workAngle(m,free,flat),undefined)
})

test('Buscar un frente despejado antes de extender el objeto. Conservar la posición original',()=>{
 const wall={routes:{blocked:(x,y)=>y< -5.23?'cerca':''}}
 const m=user('Preparando terreno'),copy=structuredClone(m)
 const angle=workAngle(m,wall,flat,0)
 assert.ok(Number.isFinite(angle)&&Math.abs(angle)>=Math.PI/4)
 assert.equal(workAngle(m,full,flat),null)
 assert.deepEqual(m,copy)
})

test('Evitar el barrido sobre un vecino y la herramienta suspendida en el borde del andén',()=>{
 const curb={height:(x,y)=>Math.hypot(x-7,y+5)>.14?.2:.3}
 const nearby=(x,y,r)=>Math.hypot(x-6.91,y+5.27)<.1+r
 for(const a of ['Preparando terreno','Barriendo','Construyendo','Cosechando','Sembrando']){
   const m=user(a)
   assert.equal(workAngle(m,free,curb),null)
   assert.equal(workAngle(m,free,flat,0,()=>true),null)
   assert.equal(workAngle(m,free,flat,0,()=>false),0)
 }
 const angle=workAngle(user('Preparando terreno'),free,flat,0,nearby)
 assert.ok(Number.isFinite(angle)&&Math.abs(angle)>=Math.PI/4)
})
