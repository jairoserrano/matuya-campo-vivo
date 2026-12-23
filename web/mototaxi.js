// En el viaje de mototaxi BESA mantiene a las dos personas a bordo.
// Un único cuadro y dos puestos independientes, con apoyos de tamaño fijo.
import * as T from 'three'
import {cycleScale,passengerSeat as seat} from './medidas.js'
import {vehiculo} from './movilidad.js'
import {taxiBench} from './ciclos-rurales.js'
import {cycleFinish,cycleTint,mold} from './perfiles-ciclos.js'
import {character,appearance} from './personajes.js'
import {anatomyReady} from './rostros.js'
import {rigid,passengers} from './rodaje.js'

const cube=new T.BoxGeometry(),pipe=new T.CylinderGeometry(1,1,1,10).rotateX(Math.PI/2)
const metal=0x333d41,cushion=0x31353a
const paints=new Map(),up=new T.Vector3(0,0,1)
function part(g,color,x,y,z,w,d,h,geometry=cube){
 if(!paints.has(color))paints.set(color,new T.MeshStandardMaterial({color}))
 const obj=new T.Mesh(geometry,paints.get(color))
 obj.position.set(x,y,z);obj.scale.set(w,d,h);g.add(obj)
 return obj
}
function tube(g,k,x,y,z,u,v,h,r=.011,color=metal){
 const dir=new T.Vector3(k*(u-x),v-y,h-z)
 const mesh=part(g,color,k*(x+u)/2,(y+v)/2,(z+h)/2,r,r,dir.length(),pipe)
 mesh.quaternion.setFromUnitVectors(up,dir.normalize())
 return mesh
}

// Una moto corriente con sillín corrido y respaldo. Aquí los mototaxis no llevan techo.
function back(){
 const {hull,cast}=mold()
 // Los dos extremos del pasamanos quedan por detrás del tapizado.
 hull(0,[[.386,.648,.107,.064,cushion],[.399,.654,.125,.087,0x424040],
   [.428,.654,.123,.086,cushion],[.438,.654,.111,.067,metal]],12,.53)
 return cast('Respaldo de mototaxi')
}
let rest
function shell(g,detailed){
 if(!detailed){
   part(g,cushion,0,seat.y,.516,.202,.231,.045)
   part(g,cushion,0,.42,.64,.2,.05,.13)
   return
 }
 g.getObjectByName('Sillín').geometry=taxiBench()
 g.add(new T.Mesh(rest??=back(),cycleFinish))
 for(const k of [-1,1]){
   // Anclar los dos largueros a la parrilla trasera, lejos de los codos.
   tube(g,k,.103,.26,.496,.221,.411,.65)
   // Cada agarradera deja espacio a los dedos entre el asiento y el tubo.
   tube(g,k,.103,.27,.504,seat.grip,seat.handY+.059,seat.handZ)
   tube(g,k,seat.grip,seat.handY-.059,seat.handZ,seat.grip,seat.handY+.059,seat.handZ,.014,0x262a2e).name='asidero'
   tube(g,k,seat.grip,seat.handY-.059,seat.handZ,.084,.154,.493)
   tube(g,k,.073,.176,.358,seat.peg-.026,seat.pegY,seat.pegZ-.016,.013)
   part(g,0x282d31,k*seat.peg,seat.pegY,seat.pegZ-.012,.093,.077,.024).name='estribo trasero'
   for(let j=-1;j<=1;j++)part(g,0x677273,k*seat.peg,seat.pegY+j*.021,seat.pegZ-.001,.087,.008,.002)
   tube(g,k,.218,.411,.653,.218,.451,.653,.014)
 }
 part(g,metal,0,.448,.653,.441,.026,.029)
}

export function taxiFrame(uid){
 const g=vehiculo('Moto',false,uid)
 shell(g,true)
 return g
}

export function taxiOccupant(data,passenger){
 const actor=character(data,true,true,false,true)
 actor.animate(0,false,false,true,false,'Moto',passenger?'Pasajero':null)
 actor.root.position.y=passenger?seat.y:0
 actor.root.scale.divideScalar(cycleScale('Moto'))
 return actor
}

function distant(people){
 const g=new T.Group()
 part(g,metal,0,.133,.437,.193,.711,.17)
 part(g,cycleTint('Moto',people[0]?.uid),0,-.192,.348,.193,.285,.25)
 for(const k of [-1,1])part(g,0x2c3434,0,k*.38,.19,.104,.314,.378)
 shell(g,false)
 for(const [i,person] of people.entries()){
   if(!person)continue
   const {skin,shirt}=appearance(person)
   const y=i?seat.y:0
   part(g,shirt,0,y-(i?.034:.086),.757,.221,.19,.381).rotation.x=i?.17:.51
   part(g,skin,0,y-(i?.076:.183),.972,.156,.17,.174)
   part(g,0x214853,0,y-(i?.076:.183),1.04,.188,.207,.095)
 }
 return rigid(g)
}

export function disposeTaxi(g){
 g.traverse(mesh=>{
   if(mesh.geometry?.userData.privatePose)mesh.geometry.dispose()
   if(mesh.isInstancedMesh)mesh.dispose()
 })
}

export function taxi(people){
 const g=rigid(taxiFrame(people[0]?.uid))
 const frame=g.children.slice(),far=distant(people)
 let crew,loaded
 g.add(far)
 g.userData.distance=size=>{
   const near=size>(far.visible?45:37)
   // A distancia no se crean esqueletos ni copias privadas. Si el primer
   // plano precede al GLB, renovar sólo a los ocupantes al completarse.
   if(near&&(!crew||loaded!==anatomyReady())){
     if(crew){crew.removeFromParent();disposeTaxi(crew)}
     const riders=new T.Group()
     loaded=anatomyReady()
     for(const [i,person] of people.entries())if(person)riders.add(taxiOccupant(person,i===1).root)
     crew=riders.children.length?passengers(riders):riders
     disposeTaxi(riders)
     g.add(crew)
   }
   far.visible=!near
   if(crew)crew.visible=near
   for(const part of frame)part.visible=near
 }
 g.userData.distance(0)
 g.scale.setScalar(cycleScale('Moto'))
 return g
}
