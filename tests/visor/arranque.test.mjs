import assert from 'node:assert/strict'
import {register} from 'node:module'
import test from 'node:test'

register('../../ops/agricultura/three.mjs',import.meta.url)
const {buildNow,loading,warmShaders}=await import('../../web/arranque.js')
const {skyDome}=await import('../../web/cielo.js')
const {Scene,Group,Mesh,PerspectiveCamera,OrthographicCamera,DirectionalLight,InstancedMesh,
 MeshBasicMaterial,BoxGeometry,Texture,DoubleSide,BackSide}=await import('three')

test('el archivo y la construcción por etapas producen el mismo resultado',async t=>{
 const visited=[]
 function* steps(){
   visited.push(1)
   yield 'Terreno'
   visited.push(2)
   yield 'Edificios'
   return visited.join(',')
 }
 const reference=buildNow(steps())
 assert.equal(reference,'1,2')
 visited.length=0
 let removed=false
 globalThis.document={createElement:()=>({setAttribute(){},remove(){removed=true}})}
 t.after(()=>delete globalThis.document)
 const screen=loading({after(){}})
 const promise=screen.build(steps())
 assert.deepEqual(visited,[1])
 assert.equal(await promise,reference)
 screen.done()
 assert.ok(removed)
})

test('el primer encuadre prepara solo materiales visibles sin cambiar su jerarquía',async()=>{
 const scene=new Scene(),active=new Group(),hidden=new Group(),camera=new PerspectiveCamera()
 const item=new Mesh()
 hidden.visible=false
 hidden.add(new Mesh());active.add(item);scene.add(active,hidden)
 let calls=0,params
 const renderer={extensions:{has:()=>true},compileAsync:async(...args)=>{params=args}}
 assert.ok(warmShaders(renderer,scene,camera,()=>calls++))
 assert.equal(calls,0)
 await Promise.resolve()
 assert.equal(calls,1)
 assert.deepEqual(params[0].children,[item])
 assert.equal(params[1],camera)
 assert.equal(params[2],scene)
 assert.equal(item.parent,active)
})

test('sin extensión o con fallo del controlador se puede dibujar normalmente',async t=>{
 t.mock.timers.enable({apis:['setTimeout']})
 const scene=new Scene(),camera=new PerspectiveCamera()
 const renderer={extensions:{has:()=>false},compileAsync(){throw Error('sin soporte')}}
 let count=0
 const start=()=>warmShaders(renderer,scene,camera,()=>count++)
 assert.equal(start(),false)
 renderer.extensions.has=()=>true
 assert.equal(start(),false)
 renderer.compileAsync=()=>Promise.reject(Error('rechazado'))
 assert.equal(start(),true)
 await Promise.resolve()
 assert.equal(count,1)
 let finish
 renderer.compileAsync=()=>new Promise(resolve=>{finish=resolve})
 assert.equal(start(),true)
 t.mock.timers.tick(1200)
 assert.equal(count,2)
 finish()
 await Promise.resolve()
 assert.equal(count,2)
})

test('los detalles de calle se compilan sin dibujarlos ni añadirlos a la escena',async()=>{
 const scene=new Scene(),camera=new PerspectiveCamera(),outer=new Group()
 const grove=new Mesh(),hidden=new Mesh()
 grove.userData.forest=true
 grove.visible=hidden.visible=false
 outer.add(grove,hidden);scene.add(outer)
 const cloth=new Mesh().material,paint=new Mesh().material
 let samples
 const renderer={extensions:{has:()=>true},compileAsync:async group=>{samples=group.children}}
 const closeups=[{material:cloth},{material:paint,alpha:true}]
 await new Promise(resolve=>warmShaders(renderer,scene,camera,resolve,closeups))
 assert.equal(samples.length,3)
 assert.equal(samples[0],grove)
 assert.equal(samples[1].material,cloth)
 assert.equal(samples[1].geometry.attributes.color,undefined)
 assert.equal(samples[2].material,paint)
 assert.equal(samples[2].geometry.attributes.color.itemSize,4)
 for(const s of samples.slice(1)){
   assert.equal(s.instanceColor.itemSize,3)
   assert.equal(s.parent,null)
 }
 assert.equal(scene.children.length,1)
 assert.equal(grove.visible,false)
})

test('se compilan las sombras por variante, sin cambiar la escena ni el destino del dibujo',async()=>{
 const scene=new Scene(),camera=new PerspectiveCamera(),sun=new DirectionalLight()
 sun.castShadow=true
 const box=new BoxGeometry(),wall=new MeshBasicMaterial()
 const foliage=new MeshBasicMaterial({map:new Texture(),alphaTest:.34,side:DoubleSide})
 const house=new Mesh(box,wall),roof=new Mesh(box,wall),tree=new InstancedMesh(box,foliage,1)
 house.castShadow=roof.castShadow=tree.castShadow=true
 scene.add(sun,house,roof,tree)
 const screen={},calls=[]
 let target=screen,disposed=0,read=0
 const renderer={
   extensions:{has:()=>true},shadowMap:{enabled:true},
   getRenderTarget:()=>target,setRenderTarget:t=>{target=t},
   info:{programs:[{isReady:()=>true,getUniforms:()=>read++}]},
   compileAsync:async (group,view,world)=>{calls.push({group,view,world,target})}
 }
 const release=await new Promise(resolve=>warmShaders(renderer,scene,camera,resolve))
 assert.equal(calls.length,2)
 assert.notEqual(calls[0].target,screen)
 assert.equal(calls[1].target,screen)
 assert.equal(target,screen)
 assert.equal(calls[0].world.fog,null)
 assert.deepEqual(calls[0].world.children,[sun])
 assert.equal(read,1)
 const depth=calls[0].group.children
 assert.equal(depth.length,2)
 assert.ok(depth[0].material.isMeshDepthMaterial)
 assert.equal(depth[0].material.side,BackSide)
 assert.ok(depth[1].isInstancedMesh)
 assert.equal(depth[1].material.map,foliage.map)
 assert.equal(depth[1].material.alphaTest,.34)
 assert.equal(depth[1].material.side,DoubleSide)
 assert.equal(sun.parent,scene)
 assert.equal(house.material,wall)
 assert.equal(tree.material,foliage)
 for(const sample of depth)sample.material.addEventListener('dispose',()=>disposed++)
 release()
 assert.equal(disposed,2)
})

test('un fallo al preparar sombras restaura el destino y permite el dibujo normal',()=>{
 const scene=new Scene(),sun=new DirectionalLight(),mesh=new Mesh(),camera=new PerspectiveCamera()
 sun.castShadow=mesh.castShadow=true
 scene.add(sun,mesh)
 let target=null,disposed=false
 const renderer={
   extensions:{has:()=>true},shadowMap:{enabled:true},
   getRenderTarget:()=>target,setRenderTarget:t=>{target=t},
   compileAsync(group){
     group.children[0].material.addEventListener('dispose',()=>{disposed=true})
     throw Error('No disponible')
   }
 }
 assert.equal(warmShaders(renderer,scene,camera,()=>assert.fail()),false)
 assert.equal(target,null)
 assert.equal(disposed,true)
})

test('el cielo se prepara una vez y solo se dibuja en perspectiva',async()=>{
 const scene=new Scene(),street=new PerspectiveCamera(),plan=new OrthographicCamera()
 const sky=skyDome(scene,new DirectionalLight(),null,{value:0})
 const dome=scene.getObjectByName('Cielo de Matuya')
 sky.frame(plan,2)
 assert.equal(dome.visible,false)
 assert.equal(sky.uniforms.clouds.value,null)
 sky.prepare()
 const clouds=sky.uniforms.clouds.value
 assert.equal(clouds.image.width,256)
 let samples
 const renderer={extensions:{has:()=>true},compileAsync:async group=>{samples=group.children}}
 await new Promise(done=>warmShaders(renderer,scene,plan,done))
 assert.deepEqual(samples,[dome])
 assert.equal(dome.visible,false)
 sky.frame(street,2)
 assert.equal(dome.visible,true)
 assert.equal(sky.uniforms.clouds.value,clouds)
 sky.frame(street,0)
 assert.equal(dome.visible,false)
 sky.dispose()
})

test('preparar turnos y transporte no cambia qué puestos y vehículos existen en el campo',async()=>{
 const scene=new Scene(),bus=new Group(),oven=new Group(),camera=new PerspectiveCamera()
 bus.userData.precompile=true
 bus.visible=false
 bus.add(new Mesh())
 oven.add(new Mesh())
 scene.add(bus)
 let samples
 const renderer={extensions:{has:()=>true},compileAsync:async group=>{samples=group.children}}
 const cargo=new MeshBasicMaterial({vertexColors:true})
 await new Promise(done=>warmShaders(renderer,scene,camera,done,[
   {object:oven},{material:cargo,instanced:false}
 ]))
 assert.equal(samples.length,3)
 assert.equal(samples[0],bus)
 assert.equal(samples[1],oven)
 assert.equal(samples[2].material,cargo)
 assert.ok(!samples[2].isInstancedMesh)
 assert.equal(bus.visible,false)
 assert.equal(bus.parent,scene)
 assert.equal(oven.parent,null)
 assert.deepEqual(scene.children,[bus])
})
