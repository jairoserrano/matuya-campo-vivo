import {binParts} from './acopio.js'
import * as T from 'three'
import {inMarketQueue} from './filas.js'
import {wasteSites,scraps} from './residuos.js'
import {texture} from './superficies.js'

// El pliegue superior y el nudo nacen de la misma superficie. Una base
// plana impide colocar el peso de la bolsa sobre un vértice aislado.
function sack(){
 const positions=[],colors=[],faces=[],steps=16
 const loop=[[0,.42],[.032,.8],[.16,.95],[.38,1],[.65,.84],[.81,.52],
   [.85,.19],[.88,.23],[.91,.14],[.978,.33],[1,.18],[.94,0]]
 for(let i=0;i<loop.length;i++){
   const [h,r]=loop[i]
   for(let j=0;j<steps;j++){
     const a=Math.PI*2*j/steps,fold=Math.sin(6*a+.76*h)
     const width=r*(.895+.059*Math.sin(3*a)+fold*(.03+.13*h*h))
     const z=h+Math.min(.045,h*.14,(1-h)*.41)*Math.sin(2*a+.38)
     const n=positions.length/3
     positions.push(Math.cos(a)*width+.19*h*h,Math.sin(a)*width*.94-.11*h,z)
     const c=(.68+.32*h+.14*fold)*(i===7?1.82:1)
     colors.push(c,c,c)
     if(!i)continue
     const b=n+(j===steps-1?1-steps:1)
     faces.push(n-steps,b-steps,n,n,b-steps,b)
   }
 }
 const shape=new T.BufferGeometry()
 shape.setAttribute('position',new T.Float32BufferAttribute(positions,3))
 shape.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 shape.setIndex(faces)
 shape.computeVertexNormals()
 return shape
}

// La parte aleatoria del modelo se representa con hojarasca. El papel
// identifica la afluencia agregada. Un estado antiguo no permite inferir
// orígenes ni que un vecino concreto haya arrojado algo.
function litter(){
 const fold=new T.PlaneGeometry(.077,.044,2,1)
 const p=fold.attributes.position
 for(const i of [0,2,3,5])p.setZ(i,i===5?.012:.003)
 fold.computeVertexNormals()
 const leaf=new T.InstancedBufferAttribute(new Float32Array(160),1)
 fold.setAttribute('isLeaf',leaf)
 const map=texture(256,128,c=>{
   c.fillStyle='#fffcf3'
   c.beginPath();c.moveTo(4,11);c.lineTo(110,4);c.lineTo(124,79)
   c.lineTo(114,113);c.lineTo(22,123);c.lineTo(2,93);c.closePath();c.fill()
   c.fillStyle='#58452c65'
   c.fillRect(24,23,44,16)
   for(let y=48;y<100;y+=10)c.fillRect(24,y,y===88?43:78,4)
   c.fillStyle='#ffefbf'
   c.beginPath();c.moveTo(137,67);c.bezierCurveTo(167,-1,217,23,253,60)
   c.bezierCurveTo(193,117,164,107,137,67);c.fill()
   c.strokeStyle='#846449'
   c.lineWidth=4
   c.beginPath();c.moveTo(129,71);c.quadraticCurveTo(184,62,235,60);c.stroke()
   c.lineWidth=2
   for(let x=155;x<221;x+=12)for(const sign of [-1,1]){
     c.beginPath();c.moveTo(x,65);c.lineTo(x+14,65+sign*19);c.stroke()
   }
 })
 const m=new T.MeshStandardMaterial({side:T.DoubleSide,map,alphaTest:.43})
 m.onBeforeCompile=shader=>{
   shader.vertexShader='attribute float isLeaf;\n'+shader.vertexShader
     .replace('#include <uv_vertex>','#include <uv_vertex>\nvMapUv.x=(vMapUv.x+isLeaf)*.5;')
 }
 return new T.InstancedMesh(fold,m,160)
}

export function sanitation(scene,floor,physics){
 const palette=[0xbba271,0xe7e0c9,0x93553b,0x73a3a2,0x82817c].map(hex=>new T.Color(hex))
 const colors=[0x333c3b,0x464d46,0x363f44].map(hex=>new T.Color(hex))
 const paper=litter(),leaf=paper.geometry.attributes.isLeaf
 const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.62})
 const {body,lid,hinge}=binParts()
 const bins=new T.InstancedMesh(body,material,5)
 const covers=new T.InstancedMesh(lid,material,5)
 const sacks=new T.InstancedMesh(sack(),material,15)
 const shadowMap=texture(32,32,c=>{
   const g=c.createRadialGradient(16,16,4,16,16,16)
   g.addColorStop(0,'#211709d9');g.addColorStop(1,'#21170900')
   c.fillStyle=g;c.fillRect(0,0,32,32)
 })
 const shade=new T.InstancedMesh(new T.PlaneGeometry(),new T.MeshBasicMaterial(
   {map:shadowMap,transparent:true,depthWrite:false}),5)
 const pose=new T.Object3D(),joint=new T.Matrix4(),turn=new T.Matrix4()
 const batches=[paper,bins,covers,sacks,shade]
 paper.name='Aseo · residuos sueltos'
 bins.name='Aseo · contenedores'
 covers.name='Aseo · tapas'
 sacks.name='Aseo · bolsas'
 shade.name='Aseo · contacto'
 for(const mesh of batches){
   mesh.count=0;mesh.visible=false;mesh.receiveShadow=mesh!==shade;scene.add(mesh)
 }
 const changes=[],crew=[],angles=new Map(),handling=new WeakMap()
 let last='',layout='',items=[],spots=[],prevTick,prevZones,instant=true

 function cover(b,i,t){
   bins.getMatrixAt(i,joint)
   joint.multiply(turn.makeTranslation(hinge.x,hinge.y,hinge.z))
   joint.multiply(turn.makeRotationX(-1.51*t*t*(3-2*t)))
   covers.setMatrixAt(i,joint)
   angles.set(b.zone,t)
 }
 function placePaper(piece,i,progress){
   const {angle,x,y,z,kind,index}=piece
   const f=1-progress,drift=kind==='F'
   const turn=angle*5.23
   const d=f*piece.travel
   pose.position.set(x+d*Math.cos(turn),y+d*Math.sin(turn),z+f*(drift?.29:.086))
   pose.rotation.set(.54*f*Math.sin(f*7),.33*f,turn+f*2)
   if(drift)pose.scale.set(.91,.88,1)
   else pose.scale.set(.6+.46*Math.abs(Math.sin(index)),.8+.29*Math.cos(index),1)
   pose.updateMatrix()
   paper.setMatrixAt(i,pose.matrix)
 }
 function upload(mesh){
   mesh.visible=!!mesh.count
   mesh.instanceMatrix.needsUpdate=true
   if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
   if(mesh.count)mesh.computeBoundingSphere()
 }
 function locate(zones,near){
   const occupied=(x,y)=>physics.builtAt(x,y)||near.some(o=>Math.abs(x-o.x)<o.a+.13&&Math.abs(y-o.y)<o.b+.13)
   items=wasteSites(zones,floor,occupied,inMarketQueue)
   const max=Object.fromEntries(Object.entries(zones||{}).map(([zone,z])=>[zone,{...z,loose:32}]))
   spots=scraps(max,floor,occupied,items)
   bins.count=covers.count=shade.count=items.length
   for(let i=0;i<items.length;i++){
     const b=items[i]
     pose.position.set(b.x,b.y,b.bottom)
     pose.rotation.set(0,0,b.yaw)
     pose.scale.set(1,1,1);pose.updateMatrix()
     bins.setMatrixAt(i,pose.matrix)
     cover(b,i,angles.get(b.zone)||0)
     pose.position.z+=.002
     pose.scale.set(b.a*3.3,b.a*3.3,1);pose.updateMatrix()
     shade.setMatrixAt(i,pose.matrix)
   }
   upload(bins);upload(shade);upload(covers)
   if(covers.count)covers.boundingSphere.radius+=.25
 }
 function update(w,furniture){
   crew.length=0
   const state=w.municipal,zones=state?.zones
   const sites=Object.values(zones||{})
   const near=furniture.filter(o=>sites.some(s=>Math.abs(o.x-s.x)<4.21+o.a&&Math.abs(o.y-s.y)<2.21+o.b))
   const stamp=JSON.stringify([Object.keys(zones||{}),sites.map(z=>[z.x,z.y]),near,physics.buildingRevision])
   const key=JSON.stringify([zones,state?.wasteSample])
   const movedBack=w.tick<prevTick
   const continuous=prevTick!=null&&w.tick>prevTick&&w.tick-prevTick<=2&&!w.paused&&w.jumpTo==null
   const previous=continuous&&layout===stamp?prevZones:null
   if(movedBack||w.tick-prevTick>2)instant=true
   prevTick=w.tick
   prevZones=zones
   if(!movedBack&&key===last&&layout===stamp)return items
   last=key
   changes.length=0
   if(stamp!==layout){layout=stamp;locate(zones,near)}
   paper.count=sacks.count=0
   // Se ve una muestra superior del contenido cuando se abre la tapa.
   // El saldo exacto de unidades lógicas sigue en el panel de la vereda.
   for(const b of items){
     const count=Math.min(3,zones[b.zone].bags)
     for(let j=0;j<count;j++){
       const a=j*2.094+b.yaw,r=count===1?0:.052
       pose.position.set(b.x+r*Math.cos(a),b.y+r*Math.sin(a),b.bottom+.055)
       pose.rotation.set(0,0,a)
       const scale=count===1?.067:.036
       pose.scale.set(scale,scale,.107+j*.006);pose.updateMatrix()
       sacks.setColorAt(sacks.count,colors[j])
       sacks.setMatrixAt(sacks.count++,pose.matrix)
     }
   }
   for(const piece of spots){
     const {zone,index,x,y}=piece
     if(index>=zones[zone].loose)continue
     const kind=piece.kind=state.wasteSample?.[zone]?.[index]||'?'
     const drift=kind==='F',i=paper.count++
     leaf.setX(i,drift?1:0)
     paper.setColorAt(i,palette[drift?0:kind==='A'?1+index%3:4])
     const event=state.wasteFlow?.last?.[zone]
     const fresh=index>=previous?.[zone]?.loose&&event?.minute===w.minute&&kind!=='?'
     piece.travel=0
     if(fresh){
       const d=drift?.145:.035,a=piece.angle*5.23
       if(!physics.routes.crossing(x,y,x+d*Math.cos(a),y+d*Math.sin(a)))piece.travel=d
       changes.push({piece,i,t:0,ms:drift?713:325})
     }
     placePaper(piece,i,fresh?0:1)
   }
   leaf.needsUpdate=true
   upload(paper);upload(sacks)
   return items
 }
 function frame(dt,stopped,reduced){
   if(changes.length&&(!stopped||reduced)){
     for(let k=changes.length-1;k>=0;k--){
       const c=changes[k]
       c.t+=dt
       const t=reduced?1:Math.min(1,c.t/c.ms)
       placePaper(c.piece,c.i,t*t*(3-2*t))
       if(t===1)changes.splice(k,1)
     }
     paper.instanceMatrix.needsUpdate=true
   }
   let changed=false,open=false
   for(let i=0;i<items.length;i++){
     const b=items[i],t=angles.get(b.zone)
     let target=0,collector
     for(const a of crew){
       if(a.cleanup?.bin!==b||!a.cleanup.settled||a.absent||a.unplaced)continue
       if(Math.hypot(a.root.position.x-b.x,a.root.position.y-b.y)>.527)continue
       target=1
       if(a.cleanup.job==='Recolección')collector=a
     }
     const amount=instant||reduced?1:stopped?0:Math.min(100,dt)/420
     const next=t+Math.max(-amount,Math.min(amount,target-t))
     if(next!==t){cover(b,i,next);changed=true}
     if(next>0)open=true
     // Una extracción por visita. La animación no se reinicia al llegar
     // otro minuto del servidor ni se adelanta durante una pausa.
     if(!collector){handling.delete(b);continue}
     const post=collector.cleanup
     let event=handling.get(b)
     if(event?.uid!==post.uid){
       event={uid:post.uid,pull:0}
       handling.set(b,event)
     }
     if(instant||reduced)event.pull=1
     else if(next>.86&&!stopped&&!collector.confined)event.pull=Math.min(1,event.pull+Math.min(100,dt)/1640)
     post.pull=event.pull
     post.open=next
   }
   if(changed)covers.instanceMatrix.needsUpdate=true
   sacks.visible=open&&sacks.count>0
   instant=false
 }
 return {update,frame,attend:a=>crew.push(a)}
}
