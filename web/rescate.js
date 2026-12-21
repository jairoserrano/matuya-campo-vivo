// El motor decide quién traslada a quién. La vista solo resuelve la pose
// conjunta cuando están presentes las tres personas y sus cuatro apoyos.
import {Vector3} from 'three'
import {units} from './medidas.js'

export const carriedPatient='Trasladado al puesto de salud'
const carrier='Cargando a un herido al puesto'

// Longitudes en la malla del habitante, medidas desde el codo.
// La mano MPFB gira desde la muñeca y el gesto de reserva usa la palma.
const wrist=.118
const palm=.151

// Marco de la mano en la ropa. Los dedos siguen el contorno hacia el
// centro del herido. La palma mira hacia la tela en vez de atravesarla.
function supports(patient,sign,helper){
 const thigh=patient.legs[sign>0?1:0].matrixWorld
 const back=patient.body.matrixWorld
 function point(frame,x,y,z){
   return {
     pos:new Vector3(sign*x,y,z).applyMatrix4(frame),
     fingers:new Vector3(-sign,0,0).transformDirection(frame),
     inward:new Vector3(0,-1,0).transformDirection(frame)
   }
 }
 // Las figuras de reserva sin malla de manos conservan el centro de agarre.
 if(!helper.anatomy)return [point(thigh,.078,.058,-.115),point(back,.12,.105,.552)]
 // Profundidad de la tela más el espesor de la palma del auxiliar,
 // expresado en el sistema del paciente para que no dependa de su talla.
 const a=helper.root.scale,p=patient.root.scale
 return [point(thigh,.08,.063+.024*a.z/p.z,-.115),point(back,.118,.077+.032*a.y/p.y,.552)]
}

function orientHands(rig,hands){
 const meshes=[]
 rig.root.updateMatrixWorld()
 for(let i=0;i<2;i++){
   const elbow=rig.arms[i].children[0]
   const hand=elbow.getObjectByName(i?'mano izquierda':'mano derecha')
   const frame=elbow.matrixWorld.clone().invert()
   const z=hands[i].fingers.clone().negate().transformDirection(frame)
   const x=hands[i].inward.clone().multiplyScalar(i?-1:1).transformDirection(frame)
   const y=new Vector3().crossVectors(z,x).normalize()
   x.crossVectors(y,z)
   hand.quaternion.setFromRotationMatrix(frame.makeBasis(x,y,z))
   hand.position.set(0,0,wrist-palm).applyQuaternion(hand.quaternion)
   hand.position.z-=wrist
   meshes.push(hand)
 }
 // Al cambiar de acción o fallar el segundo apoyo, restaurar las muñecas.
 return ()=>{
   for(const m of meshes){
     m.quaternion.identity()
     m.position.set(0,0,-palm)
   }
 }
}

// Conservar la altura y el apoyo que resolvió la marcha. Inclinar el pecho
// alrededor de la pelvis lo mínimo que permita asir con los dos brazos.
// Al exceder el límite se descarta la pose de los tres, sin estirar huesos.
function leanAndGrasp(goals,forearm,stance,body,head,legs,arms){
 // Comprobar con la pelvis en la parte más alta de la marcha. Si solo
 // alcanzase al doblar la rodilla, el herido caería al terminar cada paso.
 const height=legs[0].position.z
 let bend=stance.brace ? .019 : 0
 const top=Math.max(.5073,height),bottom=Math.min(.479,height)
 body.scale.z=.938
 function reachSquared(angle){
   const c=Math.cos(angle),s=Math.sin(angle)
   let limit=0
   for(let i=0;i<2;i++){
     const {x,y,z}=arms[i].position
     const h=(z-.375)*body.scale.z
     const a=(goals[i].x-x*body.scale.x)/body.scale.x
     const b=(goals[i].y-y*body.scale.y*c+h*s)/body.scale.y
     const requested=goals[i].z+bend-h*c-y*body.scale.y*s
     const d=Math.max(Math.abs(requested-top),Math.abs(requested-bottom))/body.scale.z
     limit=Math.max(limit,a*a+b*b+d*d)
   }
   return limit
 }
 const reach=.166+forearm
 let low=.11,high=.445
 // La flexión compensa la talla. Evitar escalones cuando varía la
 // distancia entre anclas. A 0,445 rad se agota el margen de inclinación.
 if(stance.brace&&reachSquared(.41)>(reach-.012)**2){
   let from=bend,to=.064
   for(let i=0;i<7;i++){
     bend=(from+to)*.5
     if(reachSquared(.41)>(reach-.012)**2)from=bend
     else to=bend
   }
   bend=to
 }
 if(reachSquared(high)>(reach-.001)**2)return false
 const hip=height-bend
 if(reachSquared(low)>(reach-.022)**2){
   for(let i=0;i<6;i++){
     const mid=(high+low)*.5
     if(reachSquared(mid)>(reach-.022)**2)low=mid
     else high=mid
   }
 }else high=low
 stance.brace?.(hip)
 body.rotation.set(high,0,0)
 body.position.set(0,0,-.375*body.scale.z).applyQuaternion(body.quaternion)
 body.position.z+=hip
 head.rotation.set(.24-.68*high,0,0)
 for(let i=0;i<2;i++){
   const {x,y,z}=goals[i]
   stance.grasp(i,x,y,z,.78,.24,-.92,forearm)
 }
 return true
}

function inReach(m,angle,hands,clock,floor){
 const rig=m.rig,root=rig.root
 root.rotation.z=angle
 root.updateMatrix()
 const inverse=root.matrix.clone().invert()
 const goals=hands.map(v=>v.pos.clone().applyMatrix4(inverse))
 if(goals[0].x>goals[1].x){goals.reverse();hands.reverse()}
 if(goals[0].x>-.03||goals[1].x<.03)return false
 let reached=false
 const forearm=rig.anatomy?wrist:palm
 const lift={support(stance,...args){
   if(rig.anatomy&&!stance.brace)return
   reached=leanAndGrasp(goals,forearm,stance,...args)
   if(reached&&rig.anatomy)return orientHands(rig,hands)
 }}
 rig.animate(clock,m.moving,false,false,false,false,carrier,m.phase||0,
   m.moving?Math.min(.58,m.strength??1):0,0,floor,false,lift)
 if(!reached)return false
 root.updateMatrixWorld()
 const joint=new Vector3()
 for(let i=0;i<2;i++){
   const elbow=rig.arms[i].children[0]
   joint.set(0,0,-forearm).applyMatrix4(elbow.matrixWorld)
   if(!(joint.distanceTo(hands[i].pos)<units(.001)))return false
 }
 return true
}

function sides(p,a,b,route){
 const x=p.root.position,u=a.root.position,v=b.root.position
 const da=Math.hypot(u.x-x.x,u.y-x.y),db=Math.hypot(v.x-x.x,v.y-x.y)
 if(Math.min(da,db)<units(.43)||Math.max(da,db)>units(.75))return
 // Hay que alcanzar ambos lados desde el mismo plano de apoyo. La
 // cercanía BESA de medio paso equivale a 1,60 m y por sí sola no basta.
 if(Math.abs(u.z-x.z)>units(.075)||Math.abs(v.z-x.z)>units(.075))return
 const dot=((u.x-x.x)*(v.x-x.x)+(u.y-x.y)*(v.y-x.y))/(da*db)
 if(dot>-.90)return
 for(const y of [u,v]){
   if(route?.crossing?.(x.x,x.y,y.x,y.y))return
   if(route?.blocked?.((x.x+y.x)/2,(x.y+y.y)/2))return
 }
 return {a,b,angle:Math.atan2(u.y-v.y,u.x-v.x),score:da+db+(1+dot)*.4}
}

function pair(group,route){
 const {patient,helpers}=group
 if(!patient||helpers.length<2)return
 // Usar la identidad, nunca el orden de dibujo o la distancia a la cámara.
 helpers.sort((a,b)=>a.person.uid<b.person.uid?-1:a.person.uid>b.person.uid?1:0)
 let best
 for(let i=0;i<helpers.length-1;i++)for(let j=i+1;j<helpers.length;j++){
   const a=helpers[i],b=helpers[j]
   if(a.person.uid===b.person.uid)continue
   const next=sides(patient,a,b,route)
   if(next&&(!best||next.score<best.score))best=next
 }
 return best
}

function supported(patient,a,b){
 // Un equipo alto puede sostener al herido algo más arriba en lugar de
 // alargar los antebrazos. El ajuste común no depende de la fase del paso.
 const floor=patient.root.position.z
 const level=m=>m.root.position.z-floor+.555*m.root.scale.z
 const rise=Math.min(units(.135),Math.max(0,Math.max(level(a),level(b))-units(.9)))
 const delta=rise/patient.root.scale.z
 return {support(stance,body,head,legs){
   // Los codos del herido quedan delante de los brazos de los auxiliares.
   body.position.z+=delta
   for(const leg of legs)leg.position.z+=delta
   const hip=legs[0].position.z
   stance.grasp(0,-.039,-.093,hip+.117,.35,-.45,-.92)
   stance.grasp(1,.053,-.098,hip+.086,.35,-.45,-.92)
   head.rotation.x=.36
 }}
}

function lift(patient,{a,b,angle},clock,floor){
 const rig=patient.rig
 rig.root.rotation.z=angle
 rig.animate(clock,false,false,true,false,false,carriedPatient,0,0,0,floor,false,supported(patient,a,b))
 rig.root.updateMatrixWorld()
 return inReach(a,angle-Math.PI/2,supports(rig,1,a.rig),clock,floor)&&
        inReach(b,angle+Math.PI/2,supports(rig,-1,b.rig),clock,floor)
}

function onGround(m,patient,clock,floor){
 const {rig,moving}=m
 rig.root.quaternion.copy(m.root.quaternion)
 const victim=m.person.action===carriedPatient
 if(!victim&&!moving&&patient){
   const p=patient.root.position,h=m.root.position
   rig.root.rotation.z=Math.atan2(p.x-h.x,h.y-p.y)
 }
 // La guarda ya puede decir «Cargando» mientras el auxiliar se aproxima.
 // Mantener la acción del panel y cambiar únicamente el gesto mostrado.
 const action=victim?carriedPatient:moving?null:'Esperando ayuda para cargar'
 rig.animate(clock,moving,false,victim,false,false,action,m.phase||0,m.strength,0,floor)
 rig.root.updateMatrixWorld()
}

export function rescue(floor,physics){
 const pending=[],episodes=new Map(),linked=new Set()
 function update(alerts){
   episodes.clear()
   for(const r of alerts||[])if(r.id&&r.uid&&r.transfer===true&&Array.isArray(r.scene))
     episodes.set(r.id,{r,patient:null,helpers:[]})
 }
 // Se difiere únicamente a los actores con esqueleto en el cuadro actual.
 // Un LOD sin manos, un recorte de cámara o una repetición sin el episodio
 // completo mantienen al herido en tierra. No se amplía el cupo de mallas.
 function defer(m){
   const p=m.person
   if(p.riding||p.action!==carrier&&p.action!==carriedPatient)return false
   pending.push(m)
   const aid=p.aid,group=episodes.get(aid?.event)
   if(!group||aid.transfer!==true||!Number.isInteger(aid.carriers)||aid.carriers<2||
      !p.uid||m.root.userData.uid!==p.uid||
      m.absent||m.indoor||m.unplaced||m.ready===false||!m.root.visible)return true
   const r=group.r
   if(p.action===carriedPatient&&aid.role==='victim'&&p.uid===r.uid&&p.age>=12)
     group.patient=m
   else if(p.action===carrier&&p.uid!==r.uid&&p.age>=18&&r.scene.includes(p.uid)&&
      (aid.role==='medic'&&p.uid===r.medic||aid.role==='helper'&&Object.hasOwn(r.helpers||{},p.uid)))
     group.helpers.push(m)
   return true
 }
 function draw(clock,copyPart){
   if(!pending.length)return
   for(const group of episodes.values()){
     const choice=pair(group,physics?.routes||physics)
     if(choice&&lift(group.patient,choice,clock,floor)){
       linked.add(group.patient)
       linked.add(choice.a)
       linked.add(choice.b)
     }
   }
   for(const m of pending){
     if(!linked.has(m)){
       const group=episodes.get(m.person.aid?.event)
       onGround(m,group?.helpers.includes(m)?group.patient:null,clock,floor)
     }
     m.rig.root.traverseVisible(copyPart)
   }
   for(const group of episodes.values()){
     group.patient=null
     group.helpers.length=0
   }
   linked.clear()
   pending.length=0
 }
 return {update,defer,draw}
}
