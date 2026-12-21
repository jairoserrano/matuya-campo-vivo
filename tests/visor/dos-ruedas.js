// Ensayos sobre mallas y matrices ya ensambladas. Se sirven desde
// dos_ruedas.py en una página aislada con el mismo importmap de campo.
import * as T from 'three'
import {cycleScale,cycleBody,cycleSize as dim,metresPerUnit} from '../../web/medidas.js'
import {collisionWorld,onBody} from '../../web/colisiones.js'
import {wasteSites} from '../../web/residuos.js'
import {vehiculo,spin,mount,wheelSupport} from '../../web/movilidad.js'
import {parked,prop} from '../../web/ciclos-rurales.js'
import {cycleFinish,cycleTint} from '../../web/perfiles-ciclos.js'
import {transit} from '../../web/transito.js'
import {vehicleShadows,wheelShadows} from '../../web/rodaje.js'
import {taxi,disposeTaxi} from '../../web/mototaxi.js'

const check=(ok,message)=>{if(!ok)throw Error(message)}
const close=(a,b)=>Math.abs(a-b)<1e-6
const floor={height:(x,y)=>.021*x-.036*y+.002*Math.sin(y*6)}
const ray=new T.Raycaster(),hit=new T.Vector3(),v=new T.Vector3(),m=new T.Matrix4()
const tires=g=>g.children.filter(o=>o.userData.spoke!=null)
const light=g=>g.children.some(o=>{
 const a=o.geometry?.attributes.polish
 for(let i=0;i<a?.count;i++)if(a.getY(i)>0)return true
 return false
})

function contacts(kind,compact){
 const moto=kind==='Moto',model=vehiculo(kind,compact,'C3'),other=vehiculo(kind,compact,'C5')
 const clone=model.children.every((p,i)=>p!==other.children[i]&&p.geometry===other.children[i].geometry)
 check(clone&&model!==other,'Se copiaron mallas o se comparten posturas')
 const wheels=tires(model),frame=model.getObjectByName(moto?'Bastidor':'Cuadro')
 check(wheels.length===2&&wheels[0].geometry===wheels[1].geometry,'Ruedas duplicadas')
 const legs=parked(kind,!compact)
 check(!light(legs)&&light(model),'La óptica de circulación sigue encendida al estacionar')
 const box=new T.Box3().setFromObject(legs)
 check(box.min.x>=-.22&&box.max.x<=.22&&box.min.y>=-.58&&box.max.y<=.58&&
   close(box.min.z,0)&&box.max.z<=.72,'Una pieza excede el volumen de '+kind)
 const parts=model.children.filter(o=>o.isMesh)
 const triangles=parts.reduce((n,o)=>n+o.geometry.index.count/3,0)
 const budget=compact?(moto?1600:1320):(moto?5200:3400)
 check(triangles<=budget&&parts.length<=(moto?4:7),kind+' excedió el presupuesto')
 model.updateMatrixWorld()
 // El cuadro, las zapatas de freno, la horquilla y el guardabarros deben
 // dejar pasar toda la envolvente del neumático, en sus dos perfiles.
 const width=moto?.026:.014
 let rays=0
 for(const wheel of wheels)for(let j=0;j<160;j++)for(const x of [-width,0,width]){
   const angle=j*Math.PI/80
   ray.ray.origin.set(x,wheel.position.y,dim.wheel)
   ray.ray.direction.set(0,Math.sin(angle),Math.cos(angle))
   ray.near=moto?.139:.155;ray.far=dim.wheel
   check(!ray.intersectObject(frame).length,kind+' roza la goma en '+[wheel.name,j,x])
   rays++
 }
 // Medir también el modelo visible en cada ancla, no sólo los nodos
 // que describen el lugar de las palmas y las suelas.
 const down=new T.Vector3(0,0,-1)
 function top(object,p,height){
   ray.set(v.copy(p).addScaledVector(down,-.023),down)
   ray.near=0;ray.far=.04
   const contact=ray.intersectObject(object)[0]?.point.z
   check(Math.abs(contact-p.z-height)<.001,object.name+' sin superficie en '+p.toArray())
 }
 for(const a of model.children){
   if(a.name==='puño')top(frame,a.position,.011)
   if(a.name==='estribo')top(frame,hit.set(Math.sign(a.position.x)*dim.peg,dim.pegY,a.position.z),.011)
 }
 const scale=cycleScale(kind)
 let distance=0,slip=0
 for(let j=0;j<64;j++){
   const angle=j*Math.PI/32
   distance+=.011
   const roll=distance/(dim.wheel*scale)
   spin(model,roll,angle);model.updateMatrixWorld()
   for(const wheel of wheels){
     const point=hit.set(0,dim.wheel,0).applyMatrix4(wheel.matrixWorld)
     const real=Math.atan2(point.z-dim.wheel,point.y-wheel.position.y)
     slip=Math.max(slip,Math.abs(Math.atan2(Math.sin(real-roll),Math.cos(real-roll))))
   }
   for(const p of model.children)if(p.userData.pedal){
     const k=p.userData.pedal
     check(close(p.position.y,-dim.crank*k*Math.sin(angle))&&
       close(p.position.z,dim.wheel+dim.crank*k*Math.cos(angle)),'Pedal sin biela')
     top(p,p.position,.0085)
   }
   const pitch=wheelSupport(floor,.1,.3,angle,kind,{})
   const projected=[]
   wheelShadows(.1,.3,angle,pitch.pitch,kind,(x,y)=>projected.push({x,y}))
   for(const wheel of wheels){
     const axis=hit.copy(wheel.position).multiplyScalar(scale)
       .applyEuler(new T.Euler(pitch.pitch,0,angle,'ZXY'))
     const mark=projected.shift()
     check(close(mark.x,.1+axis.x)&&close(mark.y,.3+axis.y),'La huella se aparta del eje inclinado')
     const d=wheel.position.y*scale
     const h=floor.height(.1-d*Math.sin(angle),.3+d*Math.cos(angle))
     const contact=pitch.height+d*Math.sin(pitch.pitch)+scale*dim.wheel*(Math.cos(pitch.pitch)-1)
     check(close(h,contact),'Falta contacto en un desnivel')
     check(close(tires(other)[0].rotation.x,0),'Un segundo vehículo hereda la rotación')
   }
 }
 check(slip<1e-6,'Las ruedas no giran según la distancia')
 return {triangles,parts:parts.length,rays,slip}
}

function parking(){
 const scene=new T.Scene()
 const physics={revision:0,parking:rows=>rows.map(p=>({...p}))}
 const traffic=transit(scene,physics,floor)
 const rows=[{uid:'C3',x:-1,y:1,kind:'Moto',turn:true},{uid:'C5',x:2,y:-3,kind:'Bicicleta'}]
 const old=JSON.stringify(rows)
 const update=()=>traffic.update({traffic:{parked:rows,cars:[],alerts:[]}})
 const level=(size,expected)=>{
   traffic.detail({pixels:()=>size},{intersectsSphere:()=>size>0},true)
   check(traffic.standing.every(p=>p.detail===expected),'Salto de nivel con '+size+' píxeles')
 }
 update()
 for(const [size,id] of [[0,0],[9,1],[25,2],[46,3],[42,3],[285,4],[260,4],[247,3],[300,4]])level(size,id)
 const active=scene.children.filter(o=>o.visible&&o.isInstancedMesh)
 check(active.length===3,'Compartir dos carrocerías y el lote de patas')
 const props=active.find(o=>o.geometry.name==='Pata de apoyo')
 check(props?.count===2,'Una pata por vehículo')
 let gap=0
 for(const [i,row] of rows.entries()){
   const paint=active.find(o=>o.geometry.name===row.kind+' aparcada')
   const tint=new T.Color()
   paint.getColorAt(0,tint)
   const root=new T.Group()
   root.userData.uid=row.uid
   const rider={root}
   mount(rider,row.kind)
   const enamel=rider.vehicle.children.find(o=>o.userData.enamel).userData.enamel
   check(cycleTint(row.kind,row.uid)===enamel&&close(tint.r,enamel.r)&&
     close(tint.g,enamel.g)&&close(tint.b,enamel.b),'Cambió el esmalte al aparcar')
   props.getMatrixAt(i,m)
   const pad=v.set(prop.x,0,-prop.h).applyMatrix4(m)
   gap=Math.max(gap,Math.abs(floor.height(pad.x,pad.y)-pad.z)*metresPerUnit)
 }
 check(gap<.001&&old===JSON.stringify(rows),'Apoyo desalineado o posición alterada')
 const total=scene.children.length
 const version=props.instanceMatrix.version
 update();level(303,4)
 check(props.instanceMatrix.version===version,'Se volvió a subir un lote estacionado inmóvil')
 for(let i=0;i<5;i++){level(10,1);level(60,3);level(400,4)}
 check(scene.children.length===total,'Se retienen copias al volver al aparcamiento')
 return {gap,groups:active.length}
}

function sanitation(){
 const flat={height:()=>0},physics=collisionWorld(62,[],flat)
 const traffic=transit(new T.Scene(),physics,flat)
 const bins=wasteSites({Mercado:{x:-6,y:8,bags:4}},flat)
 const {x,y}=bins[0]
 // La primera fila no cabe. La segunda sí, en el centro de recogida.
 physics.piece('Casa',-40,0,3,3,0,3)
 for(const kind of ['Moto','Bicicleta']){
   const rows=[{kind,uid:'C3',x:-40,y:0,bay:null},{kind,uid:'C5',x,y}]
   const old=JSON.stringify(rows)
   const {a,b}=cycleBody(kind)
   for(const items of [[],bins,[]]){
     physics.displays(items)
     traffic.update({traffic:{parked:rows,cars:[],alerts:[]}})
     const [p]=traffic.standing
     check(traffic.standing.length===1&&p.uid==='C5'&&p.enamel===cycleTint(kind,'C5'),
       'Una fila descartada cambió la identidad de la siguiente')
     check(items.length?!items.some(o=>onBody(p.x,p.y,p.turn?0:1,p.turn?1:0,a,b,o)):
       p.x===x&&p.y===y,'No se respetó el volumen del contenedor de aseo')
     check(old===JSON.stringify(rows),'Se modificó el estacionamiento recibido')
   }
 }
}

function shadows(){
 const scene=new T.Scene(),shade=vehicleShadows(scene,floor)
 const staticRows=[{x:1,y:-1,a:.12,b:.32,angle:0,kind:'Moto'}]
 shade([],staticRows)
 const mesh=scene.children[0],attr=mesh.instanceMatrix
 const before=attr.version
 shade([],staticRows)
 check(mesh.count===3&&before===attr.version,'Se repiten sombras fijas')
 const car={x:-1,y:.1,a:.4,b:.6,contacts:[{x:-.7,y:.2,z:0},{x:-.7,y:-.3,z:0}]}
 const taxi={...staticRows[0],x:2,angle:Math.PI/2}
 shade([car,taxi],staticRows)
 const last=attr.updateRanges.at(-1)
 check(mesh.count===9&&last.start===48&&last.count===96,'La última huella queda fuera del búfer')
 for(const index of [1,2,7,8]){
   mesh.getMatrixAt(index,m)
   const {x,y,z}=v.setFromMatrixPosition(m)
   check(close(z,floor.height(x,y)+.003),'Sombra a una altura distinta del pavimento')
 }
}

function taxiRoll(){
 const body=taxi([])
 body.userData.distance(90)
 const wheels=body.children.find(o=>o.geometry?.name==='Neumático con tambor')
 const frame=body.children.find(o=>o.geometry?.name==='Bastidor')
 check(wheels.count===2&&frame.material===cycleFinish&&light(body),'Faro o ruedas de la mototaxi')
 const before=wheels.instanceMatrix.version
 const radius=cycleScale('Moto')*dim.wheel
 body.userData.roll(0,radius)
 check(wheels.instanceMatrix.version===before,'Ruedas de taxi en pausa')
 body.userData.roll(Math.PI*radius/2,radius)
 for(let i=0;i<2;i++){
   wheels.getMatrixAt(i,m)
   check(close(m.elements[5],0)&&close(m.elements[6],1),'El taxi no avanza un cuarto de vuelta')
 }
 disposeTaxi(body)
}

export function twoWheels(){
 const models={}
 for(const kind of ['Bicicleta','Moto'])for(const compact of [true,false])
   models[kind+(compact?' media':' cerca')]=contacts(kind,compact)
 shadows()
 taxiRoll()
 sanitation()
 return {...models,parking:parking()}
}
