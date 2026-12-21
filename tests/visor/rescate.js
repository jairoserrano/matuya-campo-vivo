import {Vector3,Matrix4,Group,Scene,DirectionalLight,WebGLRenderer,OrthographicCamera} from 'three'
import {character} from '../../web/personajes.js'
import {metresPerUnit,units} from '../../web/medidas.js'
import {carriedPatient,rescue} from '../../web/rescate.js'
import {shirtEnvelope} from './contactos.js'

const check=(condition,message)=>{if(!condition)throw Error(message)}
const carrier='Cargando a un herido al puesto'
const flat={height:()=>0}
function incident(seed=0){
 const ids=[1,4,9].map(n=>'C'+(seed*12+n))
 const alert={id:'caso-'+seed,uid:ids[0],medic:ids[1],helpers:{[ids[2]]:'acudir'},transfer:true,scene:ids.slice(1)}
 const people=ids.map((uid,i)=>({
   uid,sex:(i+seed)%3?'M':'F',age:[24,42,63,51,72][(i+seed)%5],
   action:i?carrier:carriedPatient,
   aid:{role:['victim','medic','helper'][i],event:alert.id,carriers:2,transfer:true}
 }))
 return {alert,people}
}
const height=m=>(m.rig?.legs[0].position.z??0)*m.root.scale.z*metresPerUnit
function subject(person,medium){
 const rig=character(person,true,true,true,medium)
 const root=new Group()
 root.userData.uid=person.uid
 root.scale.copy(rig.root.scale)
 return {person,rig,root}
}
function arrange(team,distance,angle=0){
 for(const [i,m] of team.entries()){
   const d=units(distance)*[0,1,-1][i]
   m.root.position.set(2+d*Math.cos(angle),-3+d*Math.sin(angle),0)
   m.root.rotation.z=i*.23
 }
}

function frame(aid,team,t){
 const before=team.map(m=>[m.root.position.clone(),m.root.quaternion.clone(),JSON.stringify(m.person)])
 for(const m of team){
   m.rig.root.position.copy(m.root.position)
   m.rig.root.quaternion.copy(m.root.quaternion)
   m.phase=t*.297
   m.moving=t%9!==0
   m.strength=m.moving?.91:0
   check(aid.defer(m),'Falta una persona de la acción')
 }
 aid.draw(1500+t*30,()=>{})
 for(const [i,m] of team.entries()){
   const [position,q,record]=before[i]
   check(m.root.position.equals(position)&&m.root.quaternion.equals(q),'Se desplazó el ancla')
   check(m.rig.root.position.equals(position),'El cuerpo se apartó del ancla')
   check(JSON.stringify(m.person)===record,'Se alteró el episodio')
   check(m.rig.root.matrixWorld.elements.every(Number.isFinite),'Transformación inválida')
 }
}

// Distancia al contorno de la pernera a la altura del apoyo. Se acota la
// zona recta del muslo antes de la influencia de la rodilla en cuerpo.js.
function thigh({x,y,z}){
 if(z<-.182||z>-.042)return Infinity
 const dx=.056+.14*(z+.115),dy=.063+.127*(z+.115)
 return (Math.hypot(x/dx,(y-.002)/dy)-1)*dx
}

function measure(team,stats,envelope){
 const [patient,...helpers]=team
 const {body,legs}=patient.rig
 const point=new Vector3(),delta=new Vector3(),mat=new Matrix4()
 for(const [j,m] of helpers.entries())for(let i=0;i<2;i++){
   const front=i!==j
   const ref=front?legs[1-j]:body
   const test=front?thigh:envelope
   const elbow=m.rig.arms[i].children[0]
   const adjusted=m.rig.anatomy
   mat.copy(ref.matrixWorld).invert().multiply(elbow.matrixWorld)
   point.set(0,0,adjusted?-.118:-.151).applyMatrix4(mat)
   const x=adjusted?(front?.08:.118):(front?.078:.12)
   const y=adjusted?(front?.063+.024*m.root.scale.z/patient.root.scale.z:
     .077+.032*m.root.scale.y/patient.root.scale.y):front?.058:.105
   const target=new Vector3(j?-x:x,y,front?-.115:.552)
   const gap=point.applyMatrix4(ref.matrixWorld).distanceTo(target.applyMatrix4(ref.matrixWorld))*metresPerUnit
   stats.maxErrorM=Math.max(stats.maxErrorM,gap)
   check(gap<.001,'Se perdió un apoyo de la muñeca')
   stats.contacts++
   if(!adjusted)continue
   // Reproducir el canal de agarre aplicado en GPU a la mano MPFB.
   const mesh=elbow.getObjectByName(i?'mano izquierda':'mano derecha')
   mat.copy(ref.matrixWorld).invert().multiply(mesh.matrixWorld)
   const {position,forma0}=mesh.geometry.attributes
   const grip=mesh.userData.joint.quaternion.x
   let near=Infinity
   for(let k=0;k<position.count;k++){
     point.fromBufferAttribute(position,k).addScaledVector(delta.fromBufferAttribute(forma0,k),grip)
     near=Math.min(near,test(point.applyMatrix4(mat)))
   }
   near*=metresPerUnit*Math.min(patient.root.scale.x,patient.root.scale.y)
   stats.nearestM=Math.min(stats.nearestM,near)
   stats.farthestM=Math.max(stats.farthestM,near)
   check(Math.abs(near)<.014,'La mano perdió el contorno de la ropa '+near)
 }
}

export function coordination(){
 const stats={frames:0,contacts:0,lifted:0,grounded:0,maxErrorM:0,nearestM:0,farthestM:0}
 for(const medium of [false,true])for(let seed=0;seed<52;seed++){
   const {alert,people}=incident(seed)
   const aid=rescue(flat)
   aid.update([alert])
   const team=people.map(p=>subject(p,medium))
   const outline=shirtEnvelope(team[0].rig.body)
   for(const d of [.51,.58,.67,1.60]){
     arrange(team,d,seed*.45)
     let previous
     for(let t=0;t<18;t++){
       frame(aid,t%2?team:[team[2],team[0],team[1]],t)
       const z=height(team[0]),lifted=z>.8
       check(previous==null||previous===lifted,'Cambio de apoyo provocado por una zancada')
       previous=lifted
       if(lifted){
         check(d<1&&z>=.899&&z<=1.036,'Paciente suspendido fuera de alcance')
         measure(team,stats,outline)
         stats.lifted++
       }else{
         check(z<.142,'El herido quedó de pie')
         stats.grounded++
       }
       stats.frames++
     }
   }
 }
 check(stats.lifted>=1000&&stats.grounded>=1872,'Faltan casos positivos o negativos')
 return stats
}

export function unconfirmed(){
 const options=[
   (a,g)=>a.update(),
   (a,g,r)=>{r.scene.length=1},
   (a,g)=>{delete g[1].person.aid},
   (a,g)=>{g[2].person.aid.event='otro'},
   (a,g)=>{g[0].person.aid.carriers=1},
   (a,g)=>{g[2].person.aid.role='witness'},
   (a,g)=>{g[2].person.age=11},
   (a,g)=>{g[2].absent=true},
   (a,g)=>{g[2].root.visible=false},
   (a,g)=>{g[1].root.position.z=units(.12)},
   (a,g)=>{g[1].root.position.x=g[2].root.position.x+.02},
   (a,g,r)=>{r.medic='C404'},
   (a,g,r)=>{delete r.helpers[g[2].person.uid]},
   (a,g)=>{g.pop()},
   (a,g)=>{g[2]=g[1]}
 ]
 for(let i=0;i<=options.length;i++){
   const {alert,people}=incident()
   const aid=rescue(flat,{routes:{blocked:()=>i===options.length}})
   const team=people.map(p=>subject(p,true))
   arrange(team,.51)
   aid.update([alert])
   options[i]?.(aid,team,alert)
   frame(aid,team,0)
   check(height(team[0])<.142,'Falso contacto en condición '+i)
 }
 // Un médico y un auxiliar de episodios distintos pueden estar en la
 // misma calle. No completar la pareja juntando guías de casos diferentes.
 const aid=rescue(flat),first=incident(0),other=incident(1)
 aid.update([first.alert,other.alert])
 const a=first.people.map(p=>subject(p,false)),b=other.people.map(p=>subject(p,true))
 arrange(a,.51)
 arrange(b,.51)
 frame(aid,[a[0],b[0],a[1],b[2]],5)
 check(height(a[0])<.142&&height(b[0])<.142,'Cruce de episodios')
 return options.length+2
}

// Mismo camino que campo.js, con el lote GPU real. No gastar un esqueleto
// extra cuando la cámara se aleja, ni reutilizar al ausente del cuadro previo.
export async function rescueScene(){
 const {anchor,crowd}=await import('../../web/multitud.js')
 const scene=new Scene(),sun=new DirectionalLight(0xffffff,2)
 scene.add(sun)
 const camera=new OrthographicCamera(-.5,.5,.4,-.4,.01,20)
 camera.up.set(0,0,1);camera.position.set(2,-6,.57);camera.lookAt(2,-3,.32)
 const renderer=new WebGLRenderer({antialias:true})
 renderer.setSize(500,400)
 const figures=crowd(scene,sun,flat,{value:Array.from({length:4},()=>new Vector3())})
 const {alert,people}=incident()
 const team=people.map(p=>({...anchor(p),person:p,moving:true,strength:1}))
 for(const m of team)scene.add(m.root)
 arrange(team,.53)
 const counts=[]
 try{
   figures.episodes([alert])
   for(const [px,cap,expected] of [[300,3,true],[88,3,true],[18,3,false],[160,2,false],[160,3,true],[160,3,false]]){
     if(counts.length===5)figures.episodes([])
     for(const m of team)figures.collect(m,px/m.root.scale.z,null)
     figures.draw(2200+counts.length*31,cap)
     renderer.render(scene,camera)
     const n=team.filter(m=>m.rig).length
     counts.push(n)
     check(n<=cap&&team[0].seated,'Presupuesto o postura de la silueta')
     check(expected?height(team[0])>=.89:height(team[0])<.142,'Cambio de nivel con pose imposible')
     if(counts.length===6)for(const m of team.slice(1)){
       const hand=m.rig.root.getObjectByName('mano derecha')
       check(hand.quaternion.w===1&&hand.position.z===-.151,'Agarre residual sin episodio')
     }
     check(renderer.getContext().getError()===0,'Error WebGL durante traslado')
   }
 }finally{renderer.dispose()}
 return counts
}
