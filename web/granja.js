// Un registro por patio, potrero o taller. Las poses lejanas y las fachadas
// se construyen una vez. Solo los animales en primer plano mueven articulaciones.
import * as T from 'three'
import {instances} from './instancias.js'
import {drawing,ruralMaterials,lawn,earth,tuft,timber,contact} from './piezas-rurales.js'
import {wheelbarrow,milking,doorSize} from './medidas.js'
import {random} from './plantas.js'
import {herds,strays} from './ganado.js'
import {ahead,steer,carriers,REACH} from './empuje.js'
import {cow,hen,coats} from './corral.js'
import {workshops,workshop,stockLevel,barrow,tyreRadius} from './talleres.js'

// Mantener libre todo el vano de la puerta bajo el tablero de 0,148 u.
const boardZ=.076+doorSize.height+.077
const board=new T.PlaneGeometry(.536,.134)
  .rotateX(Math.PI/2).rotateZ(Math.PI/2)
function sign(name){
 const canvas=document.createElement('canvas')
 canvas.width=384;canvas.height=96
 const g=canvas.getContext('2d')
 g.fillStyle='#193a30ed';g.beginPath();g.roundRect(4,6,376,84,18);g.fill()
 g.strokeStyle='#dbbd7e';g.lineWidth=3;g.stroke()
 g.fillStyle='#fff9e8';g.font='600 44px Georgia,serif';g.textAlign='center';g.textBaseline='middle'
 g.fillText(name,192,49,340)
 const map=new T.CanvasTexture(canvas)
 map.colorSpace=T.SRGBColorSpace
 return {
   label:new T.SpriteMaterial({map,depthWrite:false,transparent:true}),
   plaque:new T.MeshStandardMaterial({map,roughness:.82,alphaTest:.5})
 }
}

function room(physics,u,v,a){
 // El radio de observación ya deja .10 u libres en el punto de prueba.
 // Incluir el alcance adicional del pico durante el giro de la cabeza.
 return !physics.blocked(u,v)&&!physics.blocked(u+.042*Math.cos(a),v+.042*Math.sin(a))
}
function stable(floor,x,y,h,heading){
 for(const dx of [-.055,.055])for(const dy of [-.055,.055]){
   if(Math.abs(floor.height(x+dx,y+dy)-h)>.002)return false
 }
 // Al picotear, la punta del pico toca el suelo a 0,093 u del centro.
 // También debe quedar libre el volumen barrido por la cabeza al bajar.
 const c=Math.cos(heading),s=Math.sin(heading)
 for(const u of [.071,.127])for(const v of [-.023,.023]){
   if(Math.abs(floor.height(x+c*u-s*v,y+s*u+c*v)-h)>.002)return false
 }
 return Math.abs(floor.height(x+.093*c,y+.093*s)-h)<=.002
}
const orientations=[0,.62,-.62,2.4,-2.4]
function hens(h,n,floor,physics,roads,previous=[]){
 // Si llega una moto al patio, solo se recolocan los ejemplares afectados.
 const flock=previous.filter(t=>room(physics,t.x,t.y,t.a))
 // Paths.java redondea la meta de faenas.py a media unidad. El pico,
 // la cola y los dedos caben en un círculo de radio .12 en (cx,cy).
 const x=Math.round((h.x+.9)*2)/2,y=Math.round((h.y+1.1)*2)/2
 const streets=roads.filter(s=>Math.abs(h.x-s.x)<s.a+3&&Math.abs(h.y-s.y)<s.b+3)
 function place(cx,cy,bearing){
   if(!h.rural&&(Math.abs(cx-h.x)>1.38||Math.abs(cy-h.y)>1.04||
      cy<h.y-.42&&Math.abs(cx-h.x)<.64))return
   const d=(cx-x)**2+(cy-y)**2
   if(d<.225**2||flock.some(t=>(t.cx-cx)**2+(t.cy-cy)**2<.24**2))return
   if(streets.some(s=>Math.abs(s.x-cx)<s.a+.12&&Math.abs(s.y-cy)<s.b+.12))return
   // Buscar primero un apoyo desde el que pueda picotear hacia la faena.
   for(const offset of orientations){
     const a=bearing+offset
     const u=cx-.018*Math.cos(a),v=cy-.018*Math.sin(a)
     if(!room(physics,u,v,a))continue
     const z=floor.height(u,v)
     if(!stable(floor,u,v,z,a))continue
     let id=h.id*13+flock.length
     if(previous.length){
       id=h.id*13
       while(flock.some(t=>t.id===id))id++
     }
     flock.push({x:u,y:v,z:z-.0015,cx,cy,id,a})
     return
   }
 }
 // Primero dispersar en torno a la faena. En los patios urbanos estrechos
 // aprovechar también el lindero trasero y los laterales de la vivienda.
 const seed=h.id*2.46
 for(let j=0;j<72&&flock.length<n;j++){
   const a=seed+(j+1)*2.4,r=.258+.122*(j%6)+.022*Math.floor(j/6)
   place(x+r*Math.cos(a),y+r*Math.sin(a),a+Math.PI+.4*Math.sin(j))
 }
 for(let j=0;j<7&&flock.length<n;j++)for(let i=0;i<11&&flock.length<n;i++){
   if(j&&i>1&&i<9)continue
   const u=1.368-.2736*i+.01*Math.sin(seed+i*2+3*j)
   const v=.817-j*.27+.012*Math.sin(seed-j+i)
   const a=i===0||i===10?Math.PI/2*(j%2?1:-1)+.17*Math.sin(seed+j):seed+i*1.84+j*2.17
   place(h.x+u,h.y+v,a)
 }
 return flock
}
function decorate({part,origin},r){
 const {type,x,y,z,level}=r
 origin(x,y,z,r.heading)
 if(type==='taller'){
   workshop(part,r.kind,level>0,r.stock)
   if(level)part(timber,0x704427,.618,0,boardZ,.016,.552,.148)
 }
 if(type==='cerca'){
   // Postes de cerca o estacas vivas, sin alambre: el paso lo decide el motor.
   const height=r.live?.1+.32*r.grown:.27
   for(let i=0;i<8;i++)for(const [u,v] of [[-1,i/4-1],[i/4-1,1],[1,1-i/4],[1-i/4,-1]]){
     part(timber,r.live?0x6d5a35:0x7a5836,1.94*u,1.9*v,height/2,.034,.034,height)
     if(r.live&&level>=1&&r.grown>.15)part(tuft,0x5f8f3a,1.94*u,1.9*v,height*.8,.16,.16,.1+.16*r.grown,i)
   }
 }
 if(type==='potrero'){
   part(lawn,0xa1c45c,0,0,.008,3.46,3.37,1)
   if(level>=1){
     const rng=random(Math.round(17*x+31*y))
     const milkX=Math.round(x*2)/2,milkY=Math.round(y*2)/2
     for(let i=0;i<(level>=2?260:44);i++){
       const u=rng()*3.33-1.665,v=rng()*3.18-1.59
       if(r.buildings.some(t=>Math.abs(x+u-t.x)<(t.halfWidth??.62)+.08&&
          Math.abs(y+v-t.y)<(t.halfDepth??.50)+.10||
          Math.abs(x+u-t.workX)<.35&&Math.abs(y+v-t.workY)<.32))continue
       const h=.025+rng()*.069
       const grazed=Math.abs(x+u-milkX)<.18&&Math.abs(y+v-milkY)<.18||
         r.animals.some(({bounds:b})=>Math.abs(x+u-b.x)<b.a&&Math.abs(y+v-b.y)<b.b)
       part(tuft,i%3?0xa9b753:0x76a24b,u,v,.008,.091,.091,grazed?.014:h,rng()*6)
     }
   }
 }
 for(const a of r.animals){
   origin(a.x,a.y,a.z,a.a,a.size)
   if(type==='patio'&&level>0)part(earth,0xcfa46e,0,0,.0004,.116,.098,1)
   if(level<2)r.pose(part,a.id,level,0)
 }
}

export function farmyard(scene,floor,{physics,coating,land}){
 const root=new T.Group();root.name='Granja y fábricas';scene.add(root)
 const signs=new Map(),clock={value:0},materials=ruralMaterials(coating,clock,land?.ground?.material)
 workshop.materials?.(materials)
 let animalsReady=false
 const plain=new T.MeshStandardMaterial({roughness:.91})
 const color=new T.Color(),point=new T.Vector3(),volume=new T.Sphere()
 const fixed=instances(root),moving=instances(root),carts=instances(root)
 const brushes=batch=>drawing((g,m,c,joint)=>batch.add(g,m,color.setHex(c),materials.get(g)||plain,joint))
 const dynamic=brushes(moving),cart=brushes(carts)
 const records=new Map(),near=[],cargo=carriers()
 let changed=true,revision=0,posed=-1,last=-1,time=0,previousCarts=false,layout=-1,night=false,previousQuality
 let pieces=[],posesChanged=false
 function outline(a){
   // Incluir el barrido completo del pico y la altura de la cresta.
   // La envolvente de la res incluye su cola y su sombra de contacto.
   if(a.bounds){
     volume.center.set(a.bounds.x,a.bounds.y,a.z+.24)
     volume.radius=.6
   }else{
     volume.center.set(a.cx,a.cy,a.z+.09)
     volume.radius=.16
   }
   return volume
 }
 const bake=drawing((g,m,c)=>pieces.push([g,m.clone(),c]))
 function put(key,type,x,y,stamp,make){
   const old=records.get(key)
   if(old&&old.x===x&&old.y===y&&old.stamp===stamp){
     old.seen=revision;return
   }
   old?.sign?.removeFromParent()
   old?.plaque?.removeFromParent()
   const z=floor.height(x,y)
   const row={x,y,z,type,stamp,seen:revision,level:-1,animals:[],...make()}
   const radius=type==='potrero'||type==='intrusos'||type==='cerca'?2.72:type==='patio'?1.12:1.49
   row.sphere=new T.Sphere(new T.Vector3(x,y,z+(type==='taller'?.63:.16)),radius)
   if(type==='taller'){
     const name=workshops[row.kind]?.name||'Taller'
     if(!signs.has(name))signs.set(name,sign(name))
     const {label,plaque}=signs.get(name)
     const sprite=row.sign=new T.Sprite(label)
     sprite.scale.set(1.06,.265,1);sprite.position.set(x,y,z+(row.kind==='trapiche'?1.68:1.41))
     sprite.renderOrder=5
     const plate=row.plaque=new T.Mesh(board,plaque)
     plate.position.set(x+.627*Math.cos(row.heading),y,z+boardZ)
     plate.rotation.z=row.heading
     root.add(sprite,plate)
   }
   records.set(key,row);changed=true
 }
 function draw(w,groups=herds(w)){
   revision++
   night=w.minute>=1080||w.minute<360
   root.visible=!!w.lab?.flags?.sinMagia
   if(!root.visible){cargo.clear();changed=true;return}
   if(!animalsReady){coats(materials);animalsReady=true}
   const plants=Object.entries(w.fabricas?.plants||{}).filter(([,p])=>Number.isFinite(p.x)&&Number.isFinite(p.y))
   const power=w.lab.flags.energia&&w.energia?.plant
   // El tanque de la planta usa el mismo rango de cuatro marcas que las bodegas.
   if(power?.workX!=null)plants.push(['energia',{...power,kind:'planta',plot:null,stock:4**(4*(w.energia.fuel||0)/900)-1}])
   const byField=new Map()
   for(const [key,p] of plants){
     put('t'+key,'taller',p.x,p.y,p.kind+'/'+p.workX,()=>({
       kind:p.kind,heading:p.workX<p.x?Math.PI:0
     }))
     const row=records.get('t'+key),stock=stockLevel(p.stock)
     if(row.stock!==stock){row.stock=stock;row.baked=-1;changed=true}
     if(p.plot!=null){
       if(!byField.has(p.plot))byField.set(p.plot,[])
       byField.get(p.plot).push(p)
     }
   }
   for(const h of w.homes||[]){
     const n=h.animals?.gallinas
     if(n)put('h'+h.id,'patio',h.x+.9,h.y+1.1,n,()=>({
       house:{id:h.id,x:h.x,y:h.y,rural:h.rural},pose:hen
     }))
   }
   for(let i=0;i<w.plots.length;i++){
     const p=w.plots[i]
     if(p.use!=='potrero')continue
     const group=groups.get(i)||[],buildings=byField.get(i)||[]
     const stamp=[...group.map(a=>a.id+','+a.x+','+a.y),
       ...buildings.map(b=>[b.x,b.y,b.workX,b.workY,b.halfWidth,b.halfDepth].join(','))].join('/')
     put('p'+i,'potrero',p.x,p.y,stamp,()=>({
       animals:group.map(a=>({...a,z:floor.height(a.x,a.y)+milking.ground})),pose:cow,buildings
     }))
   }
   // Ganado ajeno y cercas de las parcelas (campo/linderos.py).
   for(const [i,x] of Object.entries(w.linderos?.inside||{})){
     const p=w.plots[i]
     if(p)put('v'+i,'intrusos',p.x,p.y,x.kind+x.n,()=>({
       animals:strays(p,x).map(a=>({...a,z:floor.height(a.x,a.y)})),pose:cow
     }))
   }
   if(w.lab.flags.linderos)for(let i=0;i<w.plots.length;i++){
     const p=w.plots[i],live=!(p.cerca>5)&&p.cercaViva
     if(!live&&!(p.cerca>5))continue
     const grown=live?Math.min(1,Math.floor(6*(w.day-p.cercaViva)/365)/6):1
     put('c'+i,'cerca',p.x,p.y,(live?'v':'p')+grown,()=>({live:!!live,grown}))
   }
   for(const [key,r] of records)if(r.seen!==revision){
     r.sign?.removeFromParent();r.plaque?.removeFromParent();records.delete(key);changed=true
   }
   for(const f of w.farmers){
     const uid=f.uid||'C'+f.id
     if(f.riding||f.indoors||f.absent){cargo.read(uid,null,false,w.tick);continue}
     // Solo el oficio iniciado modula el gesto. Una asignación en camino
     // aún no implica que el cuidador esté junto al animal.
     if(f.action==='Alimentando gallinas'||f.action==='Ordeñando'){
       const key=f.action==='Ordeñando'?'p'+w.homes?.[f.home-1]?.pasture:'h'+f.home
       const r=records.get(key)
       if(r&&Math.hypot(f.x-Math.round(r.x*2)/2,f.y-Math.round(r.y*2)/2)<.26){
         r.careAt=revision
         r.workerX=f.x;r.workerY=f.y
       }
     }
     const action=f.action==='En camino'?f.assignment:f.action
     cargo.read(uid,action,f.action===action,w.tick)
   }
 }
 function settle(){
   // El estacionamiento se resuelve después de draw. Consultar solo al
   // cambiar la distribución o el inventario, tras ubicar motos y bicicletas.
   const routes=physics.routes
   if(!changed&&layout===routes.revision)return
   for(const r of records.values())if(r.type==='patio'){
     if(r.animals.length===r.stamp&&!r.animals.some(a=>!room(routes,a.x,a.y,a.a)))continue
     r.animals=hens(r.house,r.stamp,floor,routes,land?.streets||[],r.animals)
     // Para el recorte cuenta la distribución real. La distancia de
     // detalle se sigue midiendo desde el mismo punto de alimentación.
     r.envelope??=new T.Sphere()
     r.envelope.makeEmpty()
     for(const a of r.animals)r.envelope.union(outline(a))
     changed=true;r.baked=-1
   }
   layout=routes.revision
 }
 function select(view,camera,frustum,quality){
   let dirty=changed
   for(const r of records.values()){
     const at=r.sphere.center
     const visible=frustum.intersectsSphere(r.envelope||r.sphere)&&view.centered(point.copy(at).project(camera))
     const size=visible?view.pixels(at):0
     const l=size*(.58+.42*quality)
     const detail=l*(r.level===2?1.12:1),medium=l*(r.level>=1?1.12:1)
     const level=!visible?-1:r.type==='patio'?(medium<57?0:detail<132?1:2):
       r.type==='potrero'||r.type==='intrusos'?(medium<16?0:detail<76?1:2):Number(size>=32)
     if(level===2)for(const a of r.animals){
       const inView=frustum.intersectsSphere(outline(a))
       if(inView!==a.inView){a.inView=inView;posesChanged=true}
     }
     if(r.sign){
       // Desde la calle, la placa se apoya en el dintel para que el propio
       // techo no oculte las letras. En el plano se conserva la etiqueta.
       const front=(camera.position.x-r.plaque.position.x)*Math.cos(r.heading)
       const close=camera.isPerspectiveCamera&&size>=(r.plaque.visible?111:126)&&
         front>.52*Math.abs(camera.position.y-r.y)
       r.plaque.visible=close&&view.textVisible(point.copy(r.plaque.position).project(camera))
       r.sign.visible=!close&&size>=39&&view.textVisible(point.copy(r.sign.position).project(camera))
     }
     if(level===r.level&&(level<0||r.baked===level))continue
     r.level=level;dirty=true
     if(level>=0&&r.baked!==level){
       pieces=[]
       decorate(bake,r)
       r.pieces=pieces;r.baked=level
     }
   }
   if(!dirty)return
   fixed.begin();near.length=0
   for(const r of records.values())if(r.level>=0){
     for(const [g,m,c] of r.pieces)fixed.add(g,m,color.setHex(c),materials.get(g)||plain)
     if(r.level===2&&r.animals.length)near.push(r)
   }
   fixed.finish();changed=false;last=-1
 }
 // El ancho barrido por una persona ya incluye 0,10 u de radio.
 const free=(x,y,a)=>!physics.routes.crossing(x,y,x+REACH*Math.sin(a),y-REACH*Math.cos(a))
 let pushes=0,turned=null
 // La carretilla se queda donde la soltó, apoyada en sus patas y un poco al costado de las piernas.
 function leave(actor,item,dt,view){
   let wheel=actor.userData.barrow
   // Puede ir a sentarse a una banca cercana. Si nunca se le vio empujar, queda delante.
   const {x:u,y:v}=actor.position
   if(!wheel||Math.hypot(u-wheel.x,v-wheel.y)>3)wheel=actor.userData.barrow={roll:0,x:u,y:v,angle:actor.rotation.z}
   wheel.seen=pushes
   const a=wheel.angle,cx=Math.cos(a),cy=Math.sin(a)
   if(!wheel.aside)wheel.side=[1,-1].find(k=>free(wheel.x+.22*k*cx,wheel.y+.22*k*cy,a))||0
   wheel.aside=Math.min(1,(wheel.aside||0)+dt/420)
   const x=wheel.x+.22*wheel.side*wheel.aside*cx,y=wheel.y+.22*wheel.side*wheel.aside*cy
   const ground=floor.height(x+wheelbarrow.axle*cy,y-wheelbarrow.axle*cx)
   cart.origin(x,y,ground,a-Math.PI/2)
   barrow(cart.part,item,wheel.roll,wheelbarrow.gripReach*actor.scale.y,
     wheelbarrow.gripHeight*actor.scale.z*(1-wheel.aside)+wheelbarrow.restHeight*wheel.aside,view.pixels(actor.position)>54,true)
 }
 function push(roots,view,dt){
   if(!cargo.size&&!previousCarts)return
   pushes++
   carts.begin()
   for(const actor of roots){
     const {uid,model}=actor.userData,item=cargo.item(uid)
     const state=item?cargo.state(uid,model?.cursor??Infinity):null
     // multitud.js pone las manos en los mangos solo mientras se empuja de verdad.
     actor.userData.hauling=state==='empuja'?item:null
     if(!state||!actor.visible||actor.userData.indoors)continue
     if(state==='parada'){leave(actor,item,dt,view);continue}
     const {x,y,z}=actor.position
     // Quien vuelve a cargar, o a verse, no arrastra el giro de la vez anterior.
     let wheel=actor.userData.barrow
     if(wheel?.seen!==pushes-1)wheel=actor.userData.barrow={roll:0}
     wheel.seen=pushes;wheel.aside=0
     const px=wheel.x??x,py=wheel.y??y
     // El cuerpo y la carretilla giran juntos. El giro de la marcha se descarta: con dos
     // módulos corrigiendo el mismo ángulo la persona cabeceaba junto a cada esquina.
     const a=actor.rotation.z=steer(wheel,x,y,model?ahead(model,REACH):null,free,dt,actor.rotation.z)
     if(dt>0)wheel.roll+=((x-px)*Math.sin(a)-(y-py)*Math.cos(a))/tyreRadius
     const ground=floor.height(x+wheelbarrow.axle*Math.sin(a),y-wheelbarrow.axle*Math.cos(a))
     cart.origin(x,y,ground,a-Math.PI/2)
     barrow(cart.part,item,wheel.roll,wheelbarrow.gripReach*actor.scale.y,wheelbarrow.gripHeight*actor.scale.z+z-ground,view.pixels(actor.position)>54)
   }
   carts.finish();previousCarts=!!cargo.size
 }
 function frame(roots,view,camera,frustum,ms,freeze,moved,quality=1){
   if(!root.visible)return
   const dt=freeze||turned==null?0:Math.min(100,Math.max(0,ms-turned))
   turned=ms
   settle()
   if(changed||moved||quality!==previousQuality)select(view,camera,frustum,quality)
   previousQuality=quality
   if(!freeze)time=clock.value=ms*.001
   if(last<0||posesChanged||near.length&&(time-last>=1/30||freeze&&posed!==revision)){
     const blend=freeze||last<0?1:1-Math.exp(-4*(time-last))
     moving.begin();last=time;posed=revision;posesChanged=false
     for(const r of near)for(const a of r.animals){
       if(!a.inView)continue
       dynamic.origin(a.x,a.y,a.z,a.a,a.size)
       // Las aves del otro lado de una pared no reaccionan a la comida.
       if(r.careAt===revision&&a.checkedAt!==revision){
         a.checkedAt=revision
         a.tended=r.type==='patio'?
           Math.hypot(a.cx-r.workerX,a.cy-r.workerY)<.79&&!physics.crossing(r.workerX,r.workerY,a.x,a.y):
           a===r.animals[0]
       }
       const tended=r.careAt===revision&&a.tended
       a.care=(a.care??0)*(1-blend)+blend*Number(tended)
       a.dark=(a.dark??0)*(1-blend)+blend*Number(night)
       r.pose(dynamic.part,a.id,2,time,a.care,a.dark)
     }
     moving.finish()
   }
   push(roots,view,dt)
 }
 const closeups=[tuft,contact].map(g=>({material:materials.get(g)}))
 return {draw,frame,closeups}
}
