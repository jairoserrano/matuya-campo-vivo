import * as T from 'three'
import {finishId as surface} from './materiales.js'
import {doorSize} from './medidas.js'
import {shopTrim} from './tiendas.js'
import {workZones,footDepth} from './vallas.js'

const wood=surface.wood,lime=surface.lime,brick=surface.brick,metal=surface.metal
const phase=(done,total)=>Math.max(0,Math.min(1,(done||0)/Math.max(1,total||1)))

// Un travesaño encastrado dejaba su veta justo en el plano del
// extremo naranja. Los remates y los reflectantes tienen espesor real.
function barriers(part,zones){
 for(const {left,right,y,bounds,legs} of zones){
   const {x,top}=bounds,width=right-left
   const n=2*Math.round((width/.133-1)/2)+1
   const stripe=(width-.018)/n
   for(const {x:u,z} of legs){
     // Las dos zapatas y el collar se apoyan sobre la acera o la calle.
     part(u,y,z+.012,.149,footDepth,.032,0x363939)
     part(u,y,z+.041,.112,.066,.034,0x424547)
     const end=top-.072
     part(u,y,(end+z+.049)/2,.035,.036,end-z-.049,0x8c633e,0,wood)
     part(u,y,z+.076,.044,.045,.037,0xc68737,0,metal)
   }
   for(let i=0;i<n;i++){
     const u=left+.009+(i+.5)*stripe,c=i%2?0xedead9:0xd85317
     part(u,y,top-.056,stripe,.043,.112,c)
     for(const sign of [-1,1]){
       part(u,y+sign*.0227,top-.083,stripe,.0036,.012,i%2?0xffffff:0xffb54b)
     }
   }
   for(const sign of [-1,1]){
     part(x+sign*(width-.009)/2,y,top-.056,.009,.048,.112,0xbe4617)
     for(const {x:u} of legs){
       part(u,y+sign*.023,top-.035,.011,.005,.011,0x656569,0,metal)
       part(u,y+sign*.026,top-.035,.006,.002,.006,0xc3c5bb,0,metal)
     }
   }
 }
}
// Solo las obras sin ocupante precisan otro edificio. Una vez ocupado el
// solar, la vivienda permanente y su propia colisión ya existen.
function site(part,{x,y,stage=1,condition=100}){
 const b=(u,v,z,w,d,h,c,skin=0,tilt=0)=>part(x+u,y+v,z,w,d,h,c,tilt,skin)
 if(stage===0){
   for(const dx of [-.979,.979])for(const dy of [-.829,.829])b(dx,dy,.185,.042,.042,.59,0x77543a,wood)
   for(const k of [-1,1]){
     b(k*.979,0,.38,.022,1.66,.039,0xeab34c)
     b(0,k*.829,.38,1.96,.022,.039,0xeab34c)
   }
   return
 }
 // La losa llega al terreno. Los huecos se dejan al levantar la pared.
 b(0,0,.03,2.1,1.8,.32,0xa29482,lime)
 if(stage<.2){
   for(const dx of [-.87,.87])for(const dy of [-.7,.7]){
     b(dx,dy,.372,.079,.079,.365,0x97816a,lime)
     for(const u of [-.023,.023])b(dx+u,dy,.65,.009,.009,.359,0x705344)
   }
   for(let n=0;n<4;n++)b(-.4,0,.23+n*.08,.96,.3,.08,0xa96a45,brick)
   return
 }
 const h=Math.min(1.25,.15+stage*1.52),plastered=stage>=.85
 const wall=plastered?0xf4d9a9:0xc4805b,skin=plastered?lime:brick
 for(const k of [-1,1]){
   b(k*.88,0,.18+h/2,.16,1.46,h,wall,skin)
   b(k*.531,-.7,.18+h/2,.749,.15,h,wall,skin)
 }
 b(0,.7,.18+h/2,1.75,.16,h,wall,skin)
 if(stage>=.65){
   const z=.18+h
   b(0,-.7,z,1.8,.16,.144,0x74573c,wood)
   const finish=condition<70?0x96604a:0xb65334
   for(const k of [-1,1]){
     b(0,.48*k,.4+h,2.28,1.12,.12,finish,surface.tile,-.38*k)
     b(0,.98*k,z,2.279,.078,.125,0x75442c,wood)
   }
   b(0,0,.62+h,2.31,.145,.132,finish)
   for(let n=0;n<4;n++)b(0,0,z+.038+n*.096,1.873,1.474-n*.35,.099,0x966644,wood)
 }
 if(stage>=.9){
   // Umbral en la cara terminada de la losa. La altura de las hojas
   // coincide con las viviendas habitadas, incluso en el último tramo.
   const {width,height,handle}=doorSize
   b(0,-.736,.19+height/2,width,.095,height,0x426454,surface.plank)
   b(width*.326,-.799,.19+handle,.031,.035,.034,0xf6c760)
   b(0,-.7,.185+(height+h)/2,.313,.15,h-height-.01,wall,skin)
   b(0,-.79,.205+height,width+.09,.055,.044,0x734832,wood)
   for(const k of [-1,1]){
     b(.528*k,-.781,.742,.354,.042,.382,0x345867,surface.glass)
     b(.528*k,-.813,.742,.023,.021,.386,0xffefcc)
     b(.528*k,-.813,.742,.36,.021,.026,0xffefcc)
     b(.528*k,-.809,.537,.395,.095,.039,0x75442c,wood)
     b(.485*k,-.777,.273,.917,.029,.179,0x426454)
   }
 }
}

function extension(part,h,front,stage){
 const {x,y}=h
 if(h.unfinished&&front){
   // Revoco sin terminar en el paño lateral. La obra pública sobre una
   // vivienda ocupada conserva la entrada, sin reservar otro solar.
   for(let i=stage;i<5;i++)
     part(front.leftWall-.006,y+.313*front.s,(.221+i*.105)*front.s,
       .019,.352*front.s,.105*front.s,0xc58461,0,brick)
 }
 if(!h.buildPlan)return
 // El andamio coincide con la reserva física de paso-libre.js.
 for(const k of [-1,1]){
   const v=y+.48*k
   part(x+1.04,v,.501,.042,.042,1.238,0x685747)
   part(x+1.04,v,.031,.122,.122,.148,0x413d35)
   part(x+.72,v,.89,.68,.06,.07,0xc3915e,0,wood)
   part(x+1.04+k*.021,y,.518,.019,Math.hypot(.96,.892),.022,0x6f726e,k*Math.atan2(.892,.96))
 }
 part(x+1.04,y,.91,.127,1.06,.06,0xd4ae77,0,wood)
 for(let i=0;i<=stage;i++)part(x+1,y,.063+i*.135,.065,.88,.135,0xbd653e,0,brick)
}

function awning(part,h,bay,pane){
 const {x,y,store}=h,colour=shopTrim(store.good)
 const wall=bay?.face??pane?.y??y-.66,z=Math.max(.897,(bay?.top??.84)+.067)
 const cx=bay?(bay.left+bay.right)/2:pane?.x??x+.54
 const span=bay?bay.right-bay.left+.13:1,pitch=span/7
 for(const k of [-1,1]){
   const u=cx+k*(span/2-.026)
   part(u,wall-.021,z-.061,.028,.046,.23,0x744628,0,wood)
   part(u,wall-.138,z-.045,.027,.371,.026,0x744628,.235,wood)
   part(u,wall-.146,z-.105,.028,.309,.021,0x916446,-.369,wood)
 }
 for(let i=-3;i<=3;i++){
   const c=i%2?colour:0xfff3cb
   part(cx+i*pitch,wall-.152,z,pitch,.42,.027,c,.245)
   part(cx+i*pitch,wall-.352,z-.079,pitch,.022,.058,c)
   part(cx+i*pitch,wall-.352,z-.115,pitch*.82,.022,.014,c)
 }
}

// Viviendas en reserva, reparaciones y comercios comparten material y lote.
// La capacidad crece solo cuando se agota, incluidos los cortes antiguos.
export function publicWorks(scene){
 const material=new T.MeshStandardMaterial({roughness:.9})
 function batch(capacity){
   const geometry=new T.BoxGeometry()
   geometry.setAttribute('finishId',new T.InstancedBufferAttribute(new Uint8Array(capacity),1))
   const batch=new T.InstancedMesh(geometry,material,capacity)
   batch.name='Obras y toldos'
   batch.userData.detail=true;batch.receiveShadow=true;batch.count=0
   scene.add(batch)
   return batch
 }
 let mesh=batch(320),key=''
 const pose=new T.Object3D(),shade=new T.Color()
 function grow(){
   const old=mesh
   mesh=batch(old.count*2)
   mesh.instanceMatrix.array.set(old.instanceMatrix.array)
   mesh.setColorAt(0,shade)
   mesh.instanceColor.array.set(old.instanceColor.array)
   mesh.geometry.attributes.finishId.array.set(old.geometry.attributes.finishId.array)
   mesh.count=old.count
   scene.remove(old);old.geometry.dispose();old.dispose()
 }
 function part(x,y,z,width,length,height,color,tilt=0,skin=0){
   if(mesh.count===mesh.instanceMatrix.count)grow()
   pose.position.set(x,y,z)
   pose.scale.set(width,length,height)
   pose.rotation.set(tilt,0,0);pose.updateMatrix()
   mesh.geometry.attributes.finishId.setX(mesh.count,skin)
   mesh.setColorAt(mesh.count,shade.set(color))
   mesh.setMatrixAt(mesh.count++,pose.matrix)
 }
 return (w,physics,panes=[],fronts=null,zones=workZones(w))=>{
   const v=w.lab?.flags?.infrastructure?w.village:null
   if(!v){mesh.count=0;key='';physics?.sites([]);return}
   const jobs=(w.lab.shifts??[]).filter(s=>s.site&&s.day===w.day&&s.minutes<90&&w.minute<720)
   const build=v.tasks['Construcción']
   const stores=[],stages=[]
   for(const h of w.homes){
     fronts?.get(h.id)?.maintain?.(h.condition)
     if(h.store&&shopTrim(h.store.good))stores.push(h)
     if(h.buildPlan||h.unfinished){
       const plan=h.buildPlan,p=plan?phase(plan.minutes,plan.target):
         build?.occupant===h.id?phase(build.work,360):0
       stages.push([h,Math.floor(5*p)])
     }
   }
   // La reserva comienza al asignar el solar, incluso antes del primer minuto.
   const sites=[...(v.vacant??(v.constructionSite?[v.constructionSite]:[]))]
   if(build&&!build.occupant)sites.push({x:build.x,y:build.y+1.5,stage:phase(build.work,360)})
   // Los cambios de jornal o minutos sin efecto gráfico no regeneran el lote.
   const current=JSON.stringify([zones.map(t=>[t.bounds,t.legs]),sites.map(t=>[t.x,t.y,t.stage,t.condition<70]),
     stages.map(([h,n])=>[h.id,n,!!h.buildPlan,!!h.unfinished]),
     stores.map(h=>[h.id,h.store.good]),jobs.map(s=>[s.site,Math.floor(s.minutes/30)])])
   if(current===key)return
   key=current;mesh.count=0
   for(const h of stores){
     const bay=fronts?.get(h.id)
     awning(part,h,bay,bay?null:panes.find(p=>p.id===h.id&&p.x>=h.x&&p.z<.9))
   }
   for(const [h,n] of stages)extension(part,h,fronts?.get(h.id),n)
   for(const s of jobs){
     const {x,y}=w.homes[s.site-1]
     for(const dx of [-.67,.67])part(x+dx,y-.765,.55,.05,.05,1.1,0x385764)
     part(x,y-.765,.31,1.51,.15,.049,0xbf8749,0,wood)
     part(x,y-.765,1.05,1.4,.04,.065,0xebaa31,0,wood)
     for(let i=0;i<=Math.floor(s.minutes/30);i++)part(x-.4+i*.28,y-.765,.388,.23,.11,.108,0xad5230,0,brick)
   }
   barriers(part,zones)
   physics?.sites(sites)
   for(const lot of sites)site(part,lot)
   mesh.instanceMatrix.needsUpdate=true
   mesh.geometry.attributes.finishId.needsUpdate=true
   if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
   mesh.computeBoundingSphere()
 }
}
