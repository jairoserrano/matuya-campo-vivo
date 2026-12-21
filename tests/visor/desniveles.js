// Prueba la malla de ambas suelas, la extensión real de las piernas y
// el movimiento vertical de la pelvis al cruzar el borde en diagonal.
import {Vector3,Quaternion} from 'three'
import {character,appearance} from '../../web/personajes.js'
import {metresPerUnit,walkCycle} from '../../web/medidas.js'
import {pelvisHeight} from '../../web/pisada.js'

const tau=2*Math.PI
const stairs=[
 {height:(x,y)=>y>0?.1:0},
 {height:(x,y)=>y>0?0:.1},
 {height:(x,y)=>.18*y+.084*x-.12}
]
const people=[
 {uid:'C2',sex:'M',age:36},
 {uid:'C4',sex:'F',age:43},
 {uid:'C5',sex:'M',age:76}
]

export function slopes(){
 const point=new Vector3(),origin=new Vector3(),inverse=new Quaternion()
 let poses=0,penetration=0,length=0,bend=0,rate=0,landing=0,air=0
 for(const medium of [false,true])for(const data of people){
   const {root,legs,feet,animate}=character(data,true,true,false,medium)
   const {n,elder}=appearance(data)
   const soles=feet.map(f=>f.children.find(o=>o.userData.sole))
   for(const floor of stairs)for(const fps of [15,30,60,120]){
     for(const yaw of [0,.63,-.95,1.146])for(const run of [false,true]){
       const dt=1000/fps
       const cycle=walkCycle*(run?1.27:elder?.76:1)
       const period=cycle*root.scale.y,speed=run?.86:.44
       const start=-(.13/Math.cos(yaw)+.085),end=-start+.42*speed
       root.rotation.z=yaw
       inverse.copy(root.quaternion).invert()
       let last
       for(let t=0;t<(end-start)*1000/speed;t+=dt){
         const d=start+t*speed/1000
         const pos=root.position.set(Math.sin(yaw)*d,-Math.cos(yaw)*d,0)
         pos.z=floor.height(pos.x,pos.y)
         const phase=t*speed*tau/(1000*period)
         animate(t,true,run,false,false,false,'En camino',phase,1,0,floor)
         root.updateMatrixWorld()
         poses++
         // Restar el balanceo del paso para aislar el efecto del desnivel.
         const flat=pelvisHeight((phase+n)%tau/tau,cycle/4,run)
         const height=(legs[0].position.z-flat)*root.scale.z+pos.z
         if(t)rate=Math.max(rate,Math.abs(height-last)/dt)
         last=height
         let gap=Infinity
         for(let i=0;i<2;i++){
           const sole=soles[i],p=sole.geometry.attributes.position
           for(let j=0;j<p.count;j++){
             point.fromBufferAttribute(p,j).applyMatrix4(sole.matrixWorld)
             gap=Math.min(gap,point.z-floor.height(point.x,point.y))
           }
           const from=legs[i].getWorldPosition(origin)
           const to=feet[i].getWorldPosition(point)
           length=Math.max(length,to.sub(from).applyQuaternion(inverse).divide(root.scale).length())
           bend=Math.max(bend,legs[i].children[0].rotation.x)
         }
         penetration=Math.max(penetration,-metresPerUnit*gap)
         if(!run)air=Math.max(air,metresPerUnit*gap)
       }
       if(floor!==stairs[2])landing=Math.max(landing,Math.abs(last-root.position.z))
     }
   }
 }
 const report={poses,penetration,length,bend,rate,landing,air,market:marketSteps()}
 if(!(penetration<.0001&&length<=.465&&bend<2.8&&rate<.00084&&landing<.001&&air<.05))
   throw Error('Desnivel fuera de tolerancia '+JSON.stringify(report))
 return report
}

// El primer peldaño del mercado mide 33,92 cm. Comprobar la suela real
// de quienes trabajan en (x, 7.5), antes y después de mover las manos.
function marketSteps(){
 const floor={height:(x,y)=>y>=7.55?.096:y>=7.444?.052:.008}
 const point=new Vector3()
 let worst=0,gap=0,poses=0
 for(const medium of [false,true])for(const person of people){
   const {root,legs,feet,animate}=character(person,true,true,false,medium)
   root.position.set(-8,7.5,.052)
   root.userData.service={job:'horno',state:'empty',variant:1,open:true}
   for(const yaw of [Math.PI,2.81,2.53])for(const t of [0,16,32,48]){
     root.rotation.z=yaw
     animate(t,false,false,false,false,false,'Horneando pan',0,0,0,floor)
     root.updateMatrixWorld()
     poses++
     for(let i=0;i<2;i++){
       const sole=feet[i].children.find(o=>o.userData.sole),p=sole.geometry.attributes.position
       let min=Infinity
       for(let j=0;j<p.count;j++){
         point.fromBufferAttribute(p,j).applyMatrix4(sole.matrixWorld)
         min=Math.min(min,point.z-floor.height(point.x,point.y))
       }
       gap=Math.max(gap,Math.abs(min)*metresPerUnit)
       worst=Math.max(worst,legs[i].children[0].rotation.x)
     }
   }
 }
 if(worst>.72||gap>.001)throw Error('Apoyo en mercado '+JSON.stringify({worst,gap}))
 return {poses,worst,gap}
}
