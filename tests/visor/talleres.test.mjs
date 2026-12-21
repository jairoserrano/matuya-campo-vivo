import test from 'node:test'
import assert from 'node:assert/strict'
import {register} from 'node:module'
import {collisionWorld} from '../../web/colisiones.js'
import {outdoorFurniture} from '../../web/paso-libre.js'

register('../../ops/agricultura/three.mjs',import.meta.url)
const {workshops,workshop,stockLevel,barrow}=await import('../../web/talleres.js')
const {drawing}=await import('../../web/piezas-rurales.js')
const {workshopMenu,hover}=await import('../../web/tooltip.js')

test('La carretilla distingue la caja de herramientas, los bultos y los bloques al regresar',()=>{
 const parts=(item,detail)=>{
   const pieces=[]
   barrow((...part)=>pieces.push(part),item,0,.07,.29,detail)
   return pieces
 }
 const sack=parts('harina',true).at(-1)[0]
 for(const item of ['abono','compost']){
   assert.equal(parts(item,true).at(-1)[0],sack)
   assert.notEqual(parts(item,false).at(-1)[0],sack)
 }
 const kit=parts('herramientas',true)
 assert.equal(kit.length,parts('abono',true).length+6)
 assert.notEqual(kit.at(-1)[0],sack)
 assert.ok(parts('bloques',true).length>kit.length)
 for(const item of ['abono','compost','bloques','herramientas']){
   assert.equal(parts(item,false).length,parts('harina',false).length)
   assert.ok(parts(item,true).every(([, ...rest])=>rest.every(Number.isFinite)))
 }
})

test('cada taller representa cinco niveles de existencias con geometría acotada',()=>{
 assert.deepEqual([undefined,NaN,-1,0,.1,3,4,16,64,1e12].map(stockLevel),[0,0,0,0,1,1,2,3,4,4])
 for(const kind of Object.keys(workshops))for(const detail of [false,true]){
   const shapes=new Set()
   for(let level=0;level<=4;level++){
     const matrices=[]
     const {part}=drawing((g,m)=>{
       assert.ok(m.elements.every(Number.isFinite))
       matrices.push(m.toArray())
     })
     workshop(part,kind,detail,level)
     assert.ok(matrices.length<140,kind)
     shapes.add(JSON.stringify(matrices))
   }
   assert.equal(shapes.size,5,kind)
 }
})

test('Explorar conserva una sola opción al mudar un taller y la retira al desactivarlo',t=>{
 const options=new Set()
 globalThis.Option=class {
   constructor(text,value){this.text=text;this.value=value}
   remove(){options.delete(this)}
 }
 t.after(()=>delete globalThis.Option)
 const update=workshopMenu({add:o=>options.add(o)})
 const p={kind:'molino',side:0,x:0,y:8}
 const w={lab:{flags:{sinMagia:true}},fabricas:{plants:{m:p,t:{x:2,y:null}}}}
 update(w);update(w)
 assert.equal(options.size,1)
 const [option]=options
 assert.equal(option.value,'fab:0,8')
 p.x=7;p.side=1
 update(w)
 assert.equal(option.value,'fab:7,8')
 assert.match(option.text,/Molino · La Vega/)
 w.lab.flags.sinMagia=false;update(w)
 assert.equal(options.size,0)
 w.lab.flags.sinMagia=true;update(w)
 assert.equal(options.size,1)
 delete w.fabricas;update(w)
 assert.equal(options.size,0)
})

test('salir antes del siguiente cuadro cancela el rótulo pendiente',t=>{
 const events={},jobs=new Map()
 const target={addEventListener:(name,fn)=>{events[name]=fn}}
 const tip={style:{},setAttribute(){}}
 const stubs={
   document:{createElement:()=>tip,body:{append(){}},getElementById:()=>target},
   window:target,requestAnimationFrame:fn=>{jobs.set(1,fn);return 1},cancelAnimationFrame:id=>jobs.delete(id)
 }
 Object.assign(globalThis,stubs)
 t.after(()=>{for(const k in stubs)delete globalThis[k]})
 hover(target,{})
 for(const event of ['pointerleave','pointerdown','wheel','blur','change']){
   events.pointermove({pointerType:'mouse'})
   assert.equal(jobs.size,1)
   events[event]()
   assert.equal(jobs.size,0)
   assert.equal(tip.hidden,true)
 }
})

test('el acceso a la selva termina en los lotes asignados por el motor',()=>{
 const scene=collisionWorld(62,[{x:58.8,y:2.8,home:1},{x:58.8,y:-2.8}])
 for(const x of [56,56.1,58.8,61.58])assert.equal(scene.hit(x,2.8,0),'')
 assert.match(scene.hit(58.8,-2.8,0),/Selva/)
 assert.match(scene.hit(61.7,2.8,0),/Selva/)
})

test('el centro del molino bloquea al visitante y las rutas, la puerta queda libre',()=>{
 const scene=collisionWorld(62)
 const w={lab:{flags:{sinMagia:true}},homes:[],fabricas:{plants:{
   m:{x:4,y:8,workX:5,workY:8,kind:'molino',halfWidth:.62,halfDepth:.50}
 }}}
 scene.displays(outdoorFurniture(w,[]))
 assert.match(scene.hit(4,8,0),/molino/)
 assert.match(scene.routes.crossing(3,8,5,8),/molino/)
 assert.equal(scene.hit(5,8,0),'')
 w.lab.flags.sinMagia=false
 scene.displays(outdoorFurniture(w,[]))
 assert.equal(scene.routes.blocked(4,8),'')
})
