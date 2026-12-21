import test from 'node:test'
import assert from 'node:assert/strict'
import {preferences,profile,adaptiveLevel,initialLevel} from '../../web/perfiles.js'
import {resolution} from '../../web/resolucion.js'

test('la elección gráfica es local y solo admite los cuatro niveles declarados',()=>{
 for(const p of [null,12,'0',{},[],{profile:'__proto__',air:3,ao:'4',ratio:'0',tone:'3'}])
   assert.deepEqual(preferences(p),{profile:'auto'})
 const min=profile(preferences({profile:'0'}),2)
 assert.equal(min.shadow+min.texture+min.foliage,0)
 const high=profile(preferences({profile:'2',resolution:'0',shadow:'0',character:'1',tone:'1'}),0)
 assert.equal(high.shadow,0)
 assert.equal(high.texture,512)
 assert.equal(high.character,.55)
 assert.equal(high.tone,1)
 assert.ok(high.variable)
 assert.equal(profile(preferences({profile:'3'}),0).texture,1024)
 assert.equal(initialLevel({hardwareConcurrency:8,deviceMemory:2}),0)
 assert.equal(initialLevel({hardwareConcurrency:4}),1)
 assert.equal(initialLevel({hardwareConcurrency:8}),2)
})

test('la adaptación espera una tendencia, respeta 30 Hz y tarda más en volver a subir',()=>{
 const levels=[],auto=adaptiveLevel({},q=>levels.push(q))
 let t=0
 const render=(n,d)=>{for(let i=0;i<n;i++)auto.frame(t+=d,1,1)}
 render(300,33.33)
 render(1,180)
 render(1,800)
 render(95,50)
 assert.deepEqual(levels,[])
 render(90,50)
 assert.deepEqual(levels,[1])
 render(920,16.67)
 assert.equal(auto.value,1)
 render(1500,16.67)
 assert.deepEqual(levels,[1,2])
 render(2900,15)
 assert.equal(auto.value,2)
 auto.reset()
 render(2400,51)
 assert.equal(auto.value,0)
})

test('los límites reducen solo el búfer, respetan la elección fija y sobreviven al redimensionado',()=>{
 const control=resolution(()=>{})
 control.resize(1200,800,2)
 const run=()=>{for(let i=0;i<600;i++)control.frame(i*52)}
 control.configure(profile(preferences({profile:'2'}),0))
 run()
 assert.equal(control.ratio,1.6)
 control.configure(profile(preferences({profile:'0'}),2))
 assert.equal(control.ratio,1)
 control.configure(profile(preferences({resolution:'2'}),2))
 assert.equal(control.ratio,1.5)
 control.resize(1200,800,1)
 assert.equal(control.ratio,1)
 control.configure(profile(preferences({profile:'auto'}),2))
 run()
 assert.equal(control.ratio,.8)
})
