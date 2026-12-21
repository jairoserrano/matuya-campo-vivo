async () => {
 const T=await import('three')
 const {metresPerUnit,wheelbarrow}=await import('./medidas.js')
 const {finishId}=await import('./materiales.js')
 const finishes=Object.fromEntries(Object.entries(finishId).map(([name,id])=>[id,name]))
 const {drawing,contact}=await import('./piezas-rurales.js')
 const {workshop,workshops,barrow}=await import('./talleres.js')
 const {territory}=await import('./territory.js')
 const {publicWorks}=await import('./obras.js')
 const {shopfronts}=await import('./tiendas.js')
 const {nightScene}=await import('./noche.js')
 const assets=[],textures=[]
 const id=name=>'arquitectura/'+name
 // Los atributos de instancia pertenecen al lote entero. Guardar solo
 // el color y acabado que corresponden a cada pieza de esta muestra.
 function model(name,source,materials,lod='cercano',maps=[]){
   const seen=new Set(),buffers=[],instances=[],bounds=new T.Box3(),coats=new Set(materials)
   let triangles=0
   function add(g,m,color,finish=0){
     if(g===contact)return
     if(!seen.has(g)){
       for(const k of Object.keys(g.attributes).sort()){
         const attr=g.attributes[k]
         if(!attr.isInstancedBufferAttribute)buffers.push(attr.array)
       }
       if(g.index)buffers.push(g.index.array)
       seen.add(g)
     }
     if(!g.boundingBox)g.computeBoundingBox()
     bounds.union(g.boundingBox.clone().applyMatrix4(m))
     const c=new T.Color(color)
     if(finishes[finish])coats.add(finishes[finish])
     instances.push(...m.elements,c.r,c.g,c.b,finish)
     triangles+=Math.min(g.drawRange.count,g.index?.count??g.attributes.position.count)/3
   }
   function item(mesh,i){
     const m=new T.Matrix4(),c=new T.Color()
     if(mesh.isInstancedMesh){
       mesh.getMatrixAt(i,m)
       if(mesh.instanceColor)mesh.getColorAt(i,c)
     }else m.copy(mesh.matrix)
     add(mesh.geometry,m,c,mesh.geometry.attributes.finishId?.getX(i))
   }
   function group(mesh){
     mesh.updateMatrix()
     if(mesh.isInstancedMesh)for(let i=0;i<mesh.count;i++)item(mesh,i)
     else item(mesh)
   }
   async function save(){
     buffers.push(Float32Array.from(instances))
     if(!triangles||!Number.isInteger(triangles)||!buffers.every(b=>b.every(Number.isFinite)))
       throw Error('Geometría ausente o no finita en '+name)
     const bytes=new Blob(buffers)
     const hash=await crypto.subtle.digest('SHA-256',await bytes.arrayBuffer())
     assets.push({id:id(name),source,lod,materials:[...coats],textures:maps.map(id),
       dimensionsM:bounds.getSize(new T.Vector3()).toArray().map(v=>+(v*metresPerUnit).toFixed(4)),
       triangles,bytes:bytes.size,sha256:Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')})
   }
   return {item,group,save,part:drawing(add).part}
 }
 function map(name,source,{image:{width,height}}){
   textures.push({id:id(name),source,format:'RGBA8',pixels:[width,height],bytes:width*height*4})
 }

 const cloth=new Map()
 workshop.materials(cloth)
 map('tejidos','talleres.js',cloth.values().next().value.map)
 for(const kind of Object.keys(workshops))for(const near of [false,true]){
   const sample=model('taller/'+kind+(near?'/cerca':'/lejos'),'talleres.js',
     ['madera','zinc','repello','metal'],near?'cercano':'lejano',
     near&&['molino','compostera'].includes(kind)?['tejidos']:[])
   workshop(sample.part,kind,near)
   await sample.save()
 }
 for(const item of ['bloques','harina','aceite','compost','abono'])for(const near of [false,true]){
   const sample=model('carretilla/'+item+(near?'/cerca':'/lejos'),'talleres.js',
     ['madera','acero','caucho'],near?'cercano':'lejano',near&&item==='harina'?['tejidos']:[])
   barrow(sample.part,item,0,wheelbarrow.gripReach*.5,wheelbarrow.gripHeight*.534,near)
   await sample.save()
 }
 // Predios aislados y sin vecindad inmediata. Los límites recogen centros
 // de piezas, igual que la selección de sectores de la vista a pie.
 const homes=[5,1,2,4,11].map((id,i)=>({id,x:-14+i*6,y:16,level:1,condition:100}))
 homes.push({id:26,x:36.4,y:47.6,rural:true,condition:45,level:2})
 const stock={corn:80,rice:80,banana:80,yam:80,beans:80}
 const w={town:{pitch:5.6,rings:10,core:5,half:62},homes,plots:[],minute:420,farmers:[],
   lab:{flags:{commerce:true,infrastructure:true}},shop:{stock,prices:stock},village:{tasks:{}}}
 const scene=new T.Scene(),grid=territory(scene,w)
 grid.market(w)
 const signs=scene.getObjectByName('Carpintería y rótulos')
 const produce=scene.getObjectByName('Surtido del mercado')
 map('rotulos','frisos.js',signs.material.map)
 map('alimentos','bodega.js',produce.material.map)
 for(const [key,mesh,file] of [['panos',signs,'frisos.js'],['surtido',produce,'bodega.js']]){
   const sample=model(key,file,['MeshStandardMaterial'],'común',[key==='panos'?'rotulos':'alimentos'])
   sample.group(mesh);await sample.save()
 }
 // Los dos paños comparten un solo lote. Medirlo antes de animar o recortar.
 const flags=model('banderas','astas.js',['MeshStandardMaterial'],'ambas banderas en el instante inicial')
 flags.group(grid.flags.mesh)
 await flags.save()
 const rows=[...grid.structures,...grid.closeups].filter(mesh=>
   mesh!==produce&&!mesh.geometry.userData.bark&&!mesh.geometry.userData.foliage)
 async function region(name,x,y,a,b){
   const sample=model(name,'territory.js',['MeshStandardMaterial'],'estructura y detalle')
   const m=new T.Matrix4()
   for(const mesh of rows)for(let i=0;i<mesh.count;i++){
     mesh.getMatrixAt(i,m)
     const e=m.elements
     if(Math.abs(e[12]-x)<a&&Math.abs(e[13]-y)<b&&m.getMaxScaleOnAxis()<9)sample.item(mesh,i)
   }
   await sample.save()
 }
 const types=['dos-aguas','corredor','balcon','azotea','tablas']
 for(const {id,x,y,rural} of homes){
   if(rural)await region('vivienda/rural-ampliada',x,y,2.24,2.24)
   else await region('vivienda/'+types[grid.fronts.get(id).style],x,y,1.31,1.31)
 }
 for(const row of [
   ['mercado',-6,10,3.6,2.95],['alcaldia',1.5,10.65,3.62,3.1],['casa-comunal',9.3,10.3,2.7,2.5],
   ['la-loma',-15.4,1.9,2.68,1.43],['la-vega',15.3,1.9,2.68,1.43],
   ['consultorio',-16,10.5,2.5,2.5],['escuela',17,10.5,2.46,2.5],
   ['templo',-6,-16,2,1.9],['cancha',-13,-16,3.12,1.89],['banco',-5,2.34,.85,.19]
 ])await region(...row)
 for(const high of [true,false]){
   const {x,y}=grid.lamps.find(lamp=>(lamp.position.z>1.5)===high).position
   await region(high?'farol-alto':'farol-bajo',x,y,.1,.1)
 }

 const shops=shopfronts(scene,grid)
 for(const good of ['oil','milk','eggs'])for(const serving of [true,false]){
   const h={...homes[0],store:{id:1,good}},assignment='Atendiendo tienda'
   shops({...w,homes:[h],farmers:[{action:serving?assignment:'En camino',assignment,x:h.x,y:h.y}]})
   const {counters}=grid
   if(good==='oil'&&serving)map('productos','tiendas.js',counters.material.map)
   counters.geometry.userData.clip({intersectsSphere:()=>true},{pixels:()=>100})
   const sample=model('mostrador/'+good+(serving?'/atendido':'/postigo'),'tiendas.js',
     ['madera','vidrio'],'cercano',['productos'])
   sample.group(counters);await sample.save()
 }
 const draw=publicWorks(scene)
 for(const stage of [0,.1,.4,.7,1]){
   draw({...w,village:{tasks:{},vacant:[{x:0,y:0,stage}]}})
   const sample=model('obra/'+Math.round(stage*100),'obras.js',['cal','bloque','madera','metal'],'común')
   sample.group(scene.getObjectByName('Obras y toldos'));await sample.save()
 }
 for(const minutes of [0,30,60,90,120]){
   draw({...w,homes:[{...homes[0],buildPlan:{minutes,target:120}}]},null,grid.panes,grid.fronts)
   const sample=model('ampliacion/'+minutes,'obras.js',['madera','acero','bloque'],'común')
   sample.group(scene.getObjectByName('Obras y toldos'));await sample.save()
 }
 const night=nightScene(scene,grid.panes,document.createElement('select'),()=>{})
 map('ventanas','noche.js',scene.getObjectByName('Ventanas encendidas').material.map)
 const labels=new Map([['Sin insumos','sin-insumos'],['Sin datos','sin-datos']])
 const maps=new Map()
 for(const [key,mode,oven] of [['cafe'],['plaza'],['mercado'],['horno','con-insumos'],
   ['horno','sin-insumos'],['horno','sin-datos'],
   ['horno','tanda-4',{phase:'baking',count:4,elapsed:15,ready:0,flour:0}],
   ['horno','mostrador-15',{phase:'ready',count:0,elapsed:20,ready:15,flour:0}],
   ['horno','tanda-4-mostrador-11',{phase:'baking',count:4,elapsed:11,ready:11,flour:0}]]){
   const shop=mode==='sin-insumos'?{stock:{corn:0,rice:0,banana:0,beans:0,yam:0}}:mode==='sin-datos'?null:w.shop
   const site={key,x:0,y:0,staff:1,visitors:0,service:oven?{oven}:undefined}
   night({...w,shop,minute:240,night:{places:[site]}})
   const tiles=[],name=mode?key+'/'+mode:key
   const sample=model('puesto/'+name,mode?'panaderia.js':'noche.js',
     mode?['ladrillo','baldosa','madera','metal']:['madera','lona','metal','vidrio'],'común',tiles)
   for(const mesh of scene.getObjectByName('Turno '+key).children){
     if(!mesh.visible||mesh.material.isShaderMaterial)continue
     const tex=mesh.material.map
     if(tex){
       if(!maps.has(tex)){
         const pattern=mesh.name==='Horno y bandejas'
         const tile=pattern?'horno':'cartel/'+(labels.get(mesh.name)||key)
         map(tile,pattern?'panaderia.js':'noche.js',tex)
         maps.set(tex,tile)
       }
       if(!tiles.includes(maps.get(tex)))tiles.push(maps.get(tex))
     }
     sample.group(mesh)
   }
   await sample.save()
 }
 const keys=new Set([...assets,...textures].map(a=>a.id))
 if(keys.size!==assets.length+textures.length)throw Error('Identificador duplicado')
 for(const asset of assets)for(const t of asset.textures)if(!keys.has(t))throw Error('Falta la textura '+t)
 return {assets,textures}
}
