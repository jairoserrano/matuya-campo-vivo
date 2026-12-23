import {vehicleShadows} from './rodaje.js'
import {chassis,crateGeometry,glass,trim,wipers} from './chapa.js'
import {roadMotion,freightTurns} from './ruta-vial.js'
import {beyond} from './paraderos.js'
import {transit} from './transito.js'
import {colectivo} from './movilidad.js'
import * as T from 'three'

// Coordenadas del servidor en el plano XY. El eje +X es el frente del vehículo.
const partMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.88})
function truck(id){
 const paint=id===1?0x167878:0xd8892c,cream=0xffefd2,steel=0xbfc4bd
 const body=chassis('camión-'+paint,{axles:[-.63,.63],side:.415,radius:.202},({panel:p,strip})=>{
   p(trim,0,0,.264,1.98,.626,.127)
   p(paint,.577,0,.542,.795,.828,.249,.044)
   p(paint,.306,0,.338,.24,.841,.203)
   p(trim,.925,0,.352,.122,.835,.137,.031)
   p(paint,.498,0,.839,.615,.839,.435,.037,.094)
   p(glass,.507,0,.86,.626,.85,.314,.039,.079)
   p(cream,.461,0,1.048,.594,.902,.079,.035)
   p(paint,.856,0,.678,.235,.832,.102,.042)
   wipers(strip,.83,.735,.815)
   p(trim,.972,0,.525,.027,.415,.178)
   p(steel,.992,0,.333,.103,.908,.084,.021)
   p(0xeda528,1.039,0,.38,.015,.159,.069)
   for(let j=0;j<4;j++)p(steel,.989,0,.464+j*.042,.015,.389,.012)
   p(trim,-.438,0,.412,1.126,.936,.067)
   p(0x935b3d,-.426,0,.456,1.112,.912,.039)
   for(const s of [-1,1]){
     p(trim,.395,s*.428,.59,.097,.019,.022)
     p(paint,.249,s*.421,.851,.076,.02,.414)
     strip(paint,[.80,s*.41,.724],[.727,s*.41,1.029],.034,.032)
     strip(trim,[.69,s*.41,.752],[.661,s*.494,.827],.021)
     p(trim,.657,s*.492,.852,.033,.104,.139,.015)
     p(steel,.639,s*.492,.855,.007,.088,.122)
     p(0xfff1b6,.969,s*.301,.543,.039,.148,.093,.019)
     p(0xffc52a,.964,s*.392,.544,.032,.034,.081)
     p(0xb42612,-1.005,s*.347,.395,.032,.152,.085)
     p(0xffc233,-1.022,s*.392,.396,.009,.053,.081)
     p(steel,.287,s*.413,.221,.252,.088,.044)
     p(trim,-.888,s*.397,.231,.029,.158,.282)
     for(let k=0;k<4;k++){
       p([0xc58a54,0xb7733a,0xa4673a,0xcc935a][k],-.426,s*.441,.534+k*.096,1.122,.046,.079)
       for(let j=0;j<3;j++)p(0x985928,-.756+j*.285,s*.465,.516+.096*k+j*.014,.131+j*.062,.003,.005)
     }
     for(const x of [-.955,-.442,.094]){
       p(paint,x,s*.466,.674,.045,.044,.476)
       for(const h of [.526,.73,.827])p(steel,x,s*.489,h,.017,.006,.017)
     }
     p(paint,-.422,s*.451,.907,1.151,.057,.043)
   }
   for(const x of [-.986,.126]){
     for(let k=0;k<4;k++)p(k%2?0xb46e35:0xc08551,x,0,.534+k*.096,.047,.845,.079)
     for(const y of [-.362,.362])p(paint,x-.029,y,.683,.036,.05,.432)
     p(paint,x,0,.906,.05,.881,.041)
   }
   p(trim,-1.012,0,.287,.065,.932,.071)
   p(0xefd32a,-1.04,0,.395,.009,.175,.07)
 })
 body.name='Camión '+id
 const m=new T.Matrix4()
 const cargo=new T.InstancedMesh(crateGeometry(),partMat,8)
 cargo.name='Carga'
 for(let i=0;i<8;i++){
   cargo.setMatrixAt(i,m.makeScale(.454,.362,.239).setPosition(-.67+.5*(i%2),-.2+.4*((i>>1)%2),.595+.239*(i>>2)))
   cargo.setColorAt(i,new T.Color([0x569357,0xedae36,0xb65031][i%3]))
 }
 body.add(cargo)
 return {body,cargo}
}

export function freight(scene,physics,floor){
 const bus=colectivo(scene,floor),roads=transit(scene,physics,floor)
 const pool=new Map(),shade=vehicleShadows(scene,floor)
 let fleet=[]
 function update(w){
   bus.update(w,w.buses?.Colectivo);roads.update(w)
   fleet=(w.shop?.fleet||[]).map(beyond).filter(Boolean)
   for(const entry of pool.values())entry.active=false
   fleet.forEach(v=>{
     let entry=pool.get(v.id)
     if(!entry){
       entry=truck(v.id)
       entry.motion=roadMotion()
       entry.body.scale.setScalar(.65)
       scene.add(entry.body)
       pool.set(v.id,entry)
     }
     const {body,cargo,motion}=entry
     motion.set(w,freightTurns(motion.last,v.x,v.y),v.angle,!body.visible||entry.day!==w.day)
     entry.active=true;entry.day=w.day
     body.userData.vehicle=v.id
     // La descarga sigue al registro del proveedor. La hora solo se usa
     // como compatibilidad en grabaciones anteriores sin ese campo.
     const delivered=w.shop.delivered!=null?w.shop.delivered===w.day:w.minute>=1020
     cargo.count=v.status==='Hacia la plaza'||(v.status==='En plaza'&&!delivered)?8:0
   })
   for(const entry of pool.values())entry.body.visible=entry.active
 }
 function frame(dt,now=performance.now()){
   const positions=[]
   fleet.forEach(v=>{
     const {body,motion}=pool.get(v.id),p=motion.frame(dt)
     const contacts=body.userData.place(p,motion,floor)
     positions.push({...p,name:body.name,a:.69,b:.36,top:.74+body.position.z,contacts})
   })
   bus.frame(dt,positions);roads.frame(dt,positions,now)
   physics.vehicles(positions)
   shade(positions,roads.standing)
 }
 // La carga y los pasajeros de mototaxi usan color RGB por vértice.
 // Puerta del bus al que sube alguien, según su acción.
 const doorOf=action=>{
   const at=/colectivo$|ruta escolar$/.test(action)?bus.at:/ Bus$/.test(action)?roads.bus:null
   return at?[at.x,at.y]:null
 }
 // El vehículo en que va alguien, para que la cámara siga el viaje.
 const cabins=new Map()
 const vehicleOf=person=>{
   const a=person.action||'',at=/colectivo$|ruta escolar$/.test(a)?bus.at:/ Bus$/.test(a)?roads.bus:null
   if(!at)return / Mototaxi$/.test(a)?roads.taxiOf(person.uid):null
   if(!cabins.has(at))cabins.set(at,{position:at,scale:{z:1.6}})
   return cabins.get(at)
 }
 return {update,frame,doorOf,vehicleOf,detail:roads.detail,cargoMaterial:partMat}
}
