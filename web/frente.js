// Despeje de objetos que giran con el usuario. Las muestras cubren todo el
// barrido de la herramienta. No cambian ni el destino ni la posición BESA.
import {units} from './medidas.js'
import {facing} from './turnos.js'
import {bakeryTargets} from './panaderia.js'

// Coordenadas locales de la figura, radio de prueba y desnivel máximo
// admitido en las piezas que descansan en el suelo.
const hoe=[[-.17,-.251,.107],[-.292,-.429,.125],[-.18,-.51,.126,.038],[.07,-.302,.106]]
const harvest=[[-.276,-.272,.183],[-.112,-.355,.11],[.105,-.366,.102,.029],[.105,-.52,.066,.029]]
const sweep=[[-.373,-.317,.115,.039],[-.195,-.326,.111,.039],[.042,-.325,.112,.039]]
const pour=[[-.105,-.251,.148],[-.153,-.456,.103],[.075,-.258,.099]]
const kit=[[-.132,-.235,.106],[.082,-.229,.11]]
const bag=[[-.216,-.142,.132],[.087,-.217,.095]]
const collection=[[-.19,-.602,.11],[-.19,-.39,.13],[-.26,-.225,.132],[-.31,-.14,.12],[.15,-.21,.093]]
// Barrido de la mano y abanico de granos hasta el suelo del patio.
const flock=[[-.14,-.17,.12],[.18,-.264,.124],[.11,-.46,.14],
  [-.038,-.68,.13],[.16,-.734,.16],[.346,-.74,.12],[.11,-.941,.136]]
// El caballete tiene medidas fijas en metros, independientes del operario.
const bench=[[-.24,-.546,.133,.018],[.24,-.546,.133,.018],[0,-.54,.165,.018]]
// En metros, incluye bandeja (44 x 27 cm), asas, paño y bolsa.
const service=[[-.19,-.36,.16],[.19,-.36,.16],[0,-.49,.12]]
const bakery=[[-.14,-.27,.12],[.14,-.27,.12],[0,-.40,.125]]
// En el lateral del horno los antebrazos trabajan por encima del tablero.
// La caja de paso del mostrador ya incluye el radio de un cuerpo de pie.
const kneading=[[-.20,-.35,.136],[.20,-.35,.136],[0,-.53,.14]]
const footprints=new Map()
for(const [layout,tasks] of [
 [hoe,['Preparando terreno','Tumbando monte','En la huerta','Volteando compost','Manteniendo vía']],
 [harvest,['Cosechando','Sembrando']],
 [sweep,['Barriendo']],
 [pour,['Regando']],
 [kit,['Reparando equipos','Reparando red','Inspeccionando','Revisando']],
 [bag,['Clasificando residuos','Recogiendo residuos']],
 [flock,['Alimentando gallinas']],
 [bench,['Construyendo','Reparando vivienda','Autoconstrucción','Reparación concertada',
          'Reparación por encargo','Conservando la vivienda','Arreglando la casa']]
])for(const action of tasks)footprints.set(action,layout)
const offsets=[0,-1,1,-2,2,-3,3,4].map(i=>i*Math.PI/4)

// undefined deja que la actividad oriente al personaje. null pide recoger
// el útil hasta que quepa. occupied excluye al operario y usa unidades 3D.
export function workAngle(m,physics,floor,preferred=m.root.rotation.z,occupied,reserve){
 const station=m.service?.seat&&m.service.settled
 const task=station&&m.service.seat.task
 const side=task==='rodillo'||task==='lata'
 const bin=m.cleanup?.settled&&m.cleanup.job==='Recolección'&&m.cleanup.bin
 const layout=bin?collection:side?kneading:station?bakery:m.service?service:footprints.get(m.person?.action)
 if(!layout||m.moving||m.person.riding||m.indoor||m.absent)return
 const route=physics?.routes||physics
 const {position:p,scale}=m.root
 if(side){
   const top=task==='rodillo'?bakeryTargets.board:bakeryTargets.rack
   // El tablero es alcanzable desde su costado, sin eximir del filtro
   // los demás objetos que puedan quedar entre el operario y su tarea.
   if(Math.hypot(top.x-p.x,top.y-p.y)>units(.55))return null
   if(physics?.occluded?.({x:p.x,y:p.y,z:p.z+units(1.36)},
     {x:top.x,y:top.y,z:top.z+units(.091)}))return null
 }
 if(bin){
   const d=Math.hypot(bin.x-p.x,bin.y-p.y)
   if(d>units(.89)||d<units(.695))return null
   preferred=Math.atan2(bin.x-p.x,p.y-bin.y)+Math.asin(units(.19)/d)
 }
 const metric=layout===bench||layout===service||station||bin
 const sx=metric?units(1):scale.x,sy=metric?sx:scale.y
 const sr=Math.max(sx,sy),level=floor?.height(p.x,p.y)
 outer:for(const delta of offsets){
   if((station||bin)&&delta)break
   const angle=preferred+delta,c=Math.cos(angle),s=Math.sin(angle)
   for(const probe of layout){
     const x=p.x+c*probe[0]*sx-s*probe[1]*sy,y=p.y+s*probe[0]*sx+c*probe[1]*sy
     const block=!side&&route?.blocked(x,y)
     // El radio de paso de una persona incluye su tronco. Solo las manos
     // y la bolsa pueden penetrar la reserva del contenedor asignado.
     const own=bin&&block==='Residuos'&&Math.hypot(bin.x-x,bin.y-y)<bin.a+units(.321)
     if(block&&!own||probe[3]&&floor&&Math.abs(floor.height(x,y)-level)>probe[3]||
        occupied?.(x,y,probe[2]*sr))continue outer
   }
   if(reserve)for(const probe of layout){
     reserve(p.x+c*probe[0]*sx-s*probe[1]*sy,p.y+s*probe[0]*sx+c*probe[1]*sy,probe[2]*sr)
   }
   return angle
 }
 return null
}

// Solo se dibujan herramientas en los cuerpos articulados. La consulta
// de vecinos sigue cubriendo a toda la población y a los vehículos. Un
// segundo útil tampoco puede coincidir en el hueco entre dos personas.
export function workSpace(physics,floor,passers){
 const probes=[]
 let count=0,subject
 function reserve(x,y,r){
   const slot=probes[count]??={}
   slot.x=x;slot.y=y;slot.r=r;count++
 }
 function occupied(x,y,r){
   if(passers?.occupied(subject,x,y,r))return true
   for(let i=0;i<count;i++){
     const p=probes[i]
     if((p.x-x)**2+(p.y-y)**2<(p.r+r)**2)return true
   }
   return false
 }
 function align(m,clock){
   subject=m
   const rotation=m.root.rotation
   const preferred=m.cleanup?.yaw??facing(m)??m.rowAngle??rotation.z
   const angle=m.cleanup&&!m.cleanup.settled?null:workAngle(m,physics,floor,preferred,occupied,reserve)
   const last=m.toolClock
   m.toolClock=clock
   m.confined=angle===null||!!m.rowStep
   if(!Number.isFinite(angle))return
   const gap=angle-rotation.z
   const turn=Math.atan2(Math.sin(gap),Math.cos(gap))
   // No hay giro pendiente en una foto fija o al entrar por primera vez.
   // Durante el giro mantener recogida la herramienta hasta estar de frente.
   const limit=last==null||clock<last||clock-last>260||!clock?Math.PI:(clock-last)*.0068
   rotation.z+=Math.max(-limit,Math.min(limit,turn))
   if(Math.abs(turn)>limit+.02)m.confined=true
 }
 return {begin(){count=0;subject=null},align}
}
