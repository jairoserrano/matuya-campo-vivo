import {BackSide,BufferGeometry,Color,DoubleSide,Float32BufferAttribute,FrontSide,
 Group,InstancedMesh,Mesh,MeshDepthMaterial,RGBADepthPacking,Scene,WebGLRenderTarget} from 'three'

// El archivo 3D y las mediciones de geometría necesitan el resultado
// inmediato. El campo en vivo recorre la misma secuencia cediendo el hilo.
export function buildNow(sequence){
 let step=sequence.next()
 while(!step.done)step=sequence.next()
 return step.value
}

// Separar las tareas grandes permite atender entradas y pintar el aviso.
// El temporizador deja espacio para el repintado entre continuaciones y
// también progresa cuando la pestaña se abre en segundo plano.
export function loading(canvas){
 const message=document.createElement('div')
 message.id='preparing'
 message.setAttribute('role','status')
 message.textContent='Cargando el campo…'
 canvas.after(message)
 let nextLabel=performance.now()+750
 function stage(label){
   // Evitar una sucesión de textos ilegibles al arrancar en equipos rápidos.
   if(performance.now()>=nextLabel){
     message.textContent=label
     nextLabel=performance.now()+750
   }
   return new Promise(resolve=>setTimeout(resolve,0))
 }
 return {
   stage,
   async build(sequence){
     let step=sequence.next()
     while(!step.done){
       await stage(step.value)
       step=sequence.next()
     }
     return step.value
   },
   done(){message.remove()}
 }
}

// En r160 compileAsync prepara el color, pero el primer render también
// enlaza los programas del mapa de sombras. Reproducir las variantes que
// usa la luz direccional con los materiales presentes en este encuadre.
function shadows(renderer,scene,camera,visible,materials){
 if(!renderer.shadowMap?.enabled)return
 const lights=new Scene(),samples=new Group(),variants=new Set()
 scene.traverseVisible(o=>{if(o.isLight)lights.children.push(o)})
 if(!lights.children.some(o=>o.isDirectionalLight&&o.castShadow))return
 for(const o of visible.children){
   if(!o.castShadow||!o.isMesh||o.customDepthMaterial)continue
   for(const m of Array.isArray(o.material)?o.material:[o.material]){
     const side=m.shadowSide??(m.side===DoubleSide?DoubleSide:m.side===BackSide?FrontSide:BackSide)
     const key=[!!o.isInstancedMesh,!!o.instanceColor,side,m.map?.channel,m.alphaMap?.channel,m.alphaTest>0].join(',')
     if(variants.has(key))continue
     variants.add(key)
     const depth=new MeshDepthMaterial({depthPacking:RGBADepthPacking,side,
       map:m.map||null,alphaMap:m.alphaMap||null,alphaTest:m.alphaTest||0})
     materials.push(depth)
     const mesh=o.isInstancedMesh?new InstancedMesh(o.geometry,depth,0):new Mesh(o.geometry,depth)
     if(o.instanceColor)mesh.instanceColor=o.instanceColor
     samples.add(mesh)
   }
 }
 if(!materials.length)return
 // El mapa de profundidad usa salida lineal y no tiene niebla. No se
 // dibuja el destino temporal ni se cambian la cámara o la luz reales.
 const target=new WebGLRenderTarget(1,1,{depthBuffer:false})
 const previous=renderer.getRenderTarget()
 try{
   renderer.setRenderTarget(target)
   return renderer.compileAsync(samples,camera,lights)
 }finally{
   renderer.setRenderTarget(previous)
   target.dispose()
 }
}

// Three compila también los objetos ocultos si recibe la escena completa.
// Seleccionar al final del primer encuadre y mantener las luces de la escena.
// La lista temporal comparte referencias, sin cambiar padres ni transformaciones.
export function warmShaders(renderer,scene,camera,resume,closeups=[]){
 if(!renderer.compileAsync||!renderer.extensions.has('KHR_parallel_shader_compile'))return false
 const visible=new Group()
 scene.traverseVisible(o=>{if(o.material)visible.children.push(o)})
 // Incluir también los que dependen de la hora o de la escala de la vista.
 scene.traverse(o=>{
   if(!o.visible&&(o.userData.precompile||o.userData.forest||o.userData.updateMarket))visible.children.push(o)
 })
 // Los lotes articulados nacen al entrar en A pie. El compilador solo
 // necesita conocer su material y que tienen un color por instancia.
 // No construir personajes, sembrar parcelas ni añadir objetos al mundo.
 if(closeups.length){
   // Rostros y bicicletas guardan información de pigmento en el canal alfa.
   // Three compila programas distintos para los colores RGB y RGBA.
   const geometry=new BufferGeometry(),rgba=new BufferGeometry(),white=new Color()
   rgba.setAttribute('color',new Float32BufferAttribute([],4))
   for(const {material,alpha,object,instanced=true} of closeups){
     if(object){visible.children.push(object);continue}
     if(!instanced){visible.children.push(new Mesh(geometry,material));continue}
     const sample=new InstancedMesh(alpha?rgba:geometry,material,1)
     sample.setColorAt(0,white)
     visible.children.push(sample)
   }
 }
 let waiting=true
 const materials=[]
 function finish(){
   if(!waiting)return
   waiting=false
   clearTimeout(limit)
   resume(()=>{for(const material of materials)material.dispose()})
 }
 function prepare(){
   if(!waiting)return
   const programs=renderer.info?.programs
   if(!programs?.length)return finish()
   // Three r160 consulta las ubicaciones de los uniformes y atributos al
   // primer uso. Hacerlo tras el enlace, antes de enviar dibujos a la GPU.
   let i=0
   function batch(){
     if(!waiting)return
     const until=performance.now()+6
     try{
       while(i<programs.length){
         const p=programs[i]
         if(p.isReady&&!p.isReady())break
         p.getUniforms?.()
         i++
         if(performance.now()>=until)break
       }
     }catch{return finish()}
     if(i===programs.length)finish()
     else setTimeout(batch,0)
   }
   batch()
 }
 // Si el controlador deja de contestar, probar el dibujo normal una sola vez.
 const limit=setTimeout(finish,1200)
 try{
   const depth=shadows(renderer,scene,camera,visible,materials)
   const color=renderer.compileAsync(visible,camera,scene)
   const ready=depth?Promise.all([depth,color]):color
   ready.then(prepare,finish)
   return true
 }catch{
   clearTimeout(limit)
   for(const material of materials)material.dispose()
   return false
 }
}
