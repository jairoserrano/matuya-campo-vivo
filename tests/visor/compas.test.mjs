import {test} from 'node:test'
import assert from 'node:assert/strict'
import {sample,trace,advance,playback} from '../../web/marchas.js'
import {roadMotion} from '../../web/ruta-vial.js'

// Milisegundos entre entregas medidos en producción con el reloj a 60 minutos por día.
const measured=[2983,2034,2933,2066,2984,2066,2950,1950,2933,2000,2950,2200,2933,2050,3033,1766,1717,2950,1883,3083,1900]
const cycle=[...measured,...measured]

function walk(intervals,speed,gap=1){
 const m={root:{position:{x:0,y:0,set(x,y){this.x=x;this.y=y}},rotation:{z:0}}},person={uid:'C1'}
 const send=(tick,time,flags={})=>{
   const steps=Array.from({length:gap},(_,i)=>[tick-gap+1+i,{C1:[(tick-gap+1+i)*.5,0]}])
   sample({tick,steps,speed,...flags},time)
   trace(m,person,tick*.5,0)
 }
 send(0,0,{paused:true});send(0,0)
 let now=0,tick=0,still=0
 const pauses=[],late=[]
 for(const [k,ms] of intervals.entries()){
   const end=now+ms
   for(;now<end;now+=16.7){
     const before=m.root.position.x
     advance(m,playback(m.packet,now))
     if(m.root.position.x-before>1e-6){if(k>2&&still>60)pauses.push(Math.round(still));still=0}
     else still+=16.7
   }
   late.push(tick-m.root.position.x*2)
   tick+=gap
   send(tick,now)
 }
 return {pauses,late}
}

test('con el reloj lento nadie se detiene a esperar la entrega siguiente',()=>{
 const {pauses,late}=walk(cycle,.4)
 assert.deepEqual(pauses,[],'pausas de '+pauses.join(', ')+' ms')
 assert.ok(Math.max(...late)<1.6,'retraso de '+Math.max(...late)+' minutos')
})

test('el retraso no se acumula a ninguna velocidad',()=>{
 for(const [speed,gap] of [[.8,1],[2,2],[4,4],[8,8],[24,24]]){
   const mean=gap/speed*1000,intervals=Array.from({length:80},(_,i)=>mean*(1+.18*Math.sin(i*2.1)))
   const {pauses,late}=walk(intervals,speed,gap)
   assert.deepEqual(pauses,[],'velocidad '+speed+': '+pauses.join(', '))
   assert.ok(Math.max(...late.slice(20))<gap*1.3,'velocidad '+speed+': '+Math.max(...late.slice(20)))
 }
})

test('una entrega que falta no provoca un salto con el reloj lento',()=>{
 const {pauses}=walk([2500,2500,2500,2500,2500,3900,2500,2500],.4)
 assert.ok(pauses.every(ms=>ms<900),pauses.join(', '))
})

test('los vehículos tampoco se detienen entre dos entregas',t=>{
 let now=1e6
 t.mock.method(performance,'now',()=>now)
 const m=roadMotion()
 let x=0,tick=5000,still=0
 m.set({tick,speed:.4,paused:true},[[0,0]],0);m.set({tick,speed:.4},[[0,0]],0)
 const pauses=[]
 for(const [k,ms] of cycle.entries()){
   m.set({tick:++tick,speed:.4},[[x+=.5,0]],0)
   for(const end=now+ms;now<end;now+=16.7){
     m.frame(16.7)
     if(m.distance>1e-6){if(k>3&&still>60)pauses.push(Math.round(still));still=0}
     else still+=16.7
   }
 }
 assert.deepEqual(pauses,[])
})
