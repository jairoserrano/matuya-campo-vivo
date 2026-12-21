import test from 'node:test'
import assert from 'node:assert/strict'
import {serverUpdates} from '../../web/actualizacion.js'

function start(t){
 const nodes=new Map()
 const element=()=>({hidden:true,replaceChildren(...items){this.children=items},setAttribute(){},classList:{add(){},remove(){}}})
 globalThis.document={title:'Matuya',createElement:element,getElementById(id){
   if(!nodes.has(id))nodes.set(id,element())
   return nodes.get(id)
 }}
 t.after(()=>{delete globalThis.document})
 t.mock.timers.enable({apis:['Date','setTimeout'],now:1})
 let reloads=0
 const updates=serverUpdates('old',{lab:{flags:{clima:true}}},()=>reloads++)
 return {updates,reloads:()=>reloads,button:id=>nodes.get('serverUpdate'+id)}
}

test('cambios repetidos de trazado, build y escenario respetan el mismo plazo',t=>{
 const {updates,reloads,button}=start(t)
 updates.reload('Nuevo trazado')
 for(let i=1;i<=19;i++){
   t.mock.timers.tick(1000)
   updates.reload('Otro trazado')
   updates.build('build-'+i)
   updates.state({lab:{flags:{clima:false}}})
   assert.equal(reloads(),0)
 }
 assert.equal(button('Count').textContent,'Recarga en 1 s')
 t.mock.timers.tick(1000)
 button('Now').onclick()
 assert.equal(reloads(),1)
})

test('aplazar mantiene el acceso y no permite escribir en un mapa obsoleto',t=>{
 const {updates,reloads,button}=start(t)
 updates.state({lab:{flags:{clima:false}}})
 updates.build('new')
 button('Later').onclick()
 updates.reload('Nuevo trazado')
 t.mock.timers.tick(30000)
 assert.equal(updates.pending,true)
 assert.equal(button('Text').children[0].textContent,'Nuevo trazado')
 assert.match(button('Text').children[1].textContent,/hasta actualizar/)
 assert.equal(button('Later').hidden,true)
 assert.equal(button('').hidden,false)
 assert.equal(button('Now').hidden,false)
 assert.equal(reloads(),0)
 button('Now').onclick()
 assert.equal(reloads(),1)
})
