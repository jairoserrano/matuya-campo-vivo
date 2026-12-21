import {court,ballRadius as reach} from './medidas.js'
import {reach as step,bootForward,lateral,maxStride} from './dominadas.js'

const game='En la cancha',play='Juego compartido',outing='Explorando'
export const recreation=action=>action===game||action===play||action===outing
export const hasBall=m=>!m.watch&&!m.person.riding&&(m.person.age??18)>=5&&
 (m.person.action===game||m.person.action===play||m.person.action===outing&&m.look.n%3===1)
const centerDistance=({root:{position:p}})=>(p.x-court.x)**2+(p.y-court.y)**2
const onPitch=(p,margin=0)=>Math.abs(p.x-court.x)<=court.a+margin&&Math.abs(p.y-court.y)<=court.b+margin
const yaw=(p,q)=>Math.atan2(q.x-p.x,p.y-q.y)
const angles=[0,1,-1,2,-2,3,-3,4].map(i=>i*Math.PI/4)

// La envolvente de la cometa en sus dos extremos, desde el hombro.
// Si un tejado corta el hilo se conserva la postura de exploración.
function clearSky(m,physics){
 if(!physics?.occluded)return true
 const {position:p,scale,rotation:{z:a}}=m.root
 const c=Math.cos(a),s=Math.sin(a)
 const start={x:p.x-.12*scale.x*c,y:p.y-.12*scale.x*s,z:p.z+.8*scale.z}
 for(const side of [-1.40,-.85,-.30]){
   const x=p.x+side*scale.x*c+.64*scale.y*s,y=p.y+side*scale.x*s-.64*scale.y*c
   if(physics.occluded(start,{x,y,z:p.z+2.48*scale.z}))return false
 }
 return true
}

// La coordinación es de poses. No se adjudican eventos, pases ni
// puntos. Participan también las personas fuera del encuadre.
export function practice(passers,physics,floor){
 const route=physics?.routes||physics
 let player=null
 function free(m,angle){
   const {position:p,scale}=m.root
   const d=(step(maxStride)+bootForward(scale))*scale.y
   const x=p.x+Math.sin(angle)*d,y=p.y-Math.cos(angle)*d
   const r=reach+lateral*scale.x
   if(m.person.action===game&&!onPitch({x,y},-r))return false
   if(route?.blocked(x,y)||route?.crossing?.(p.x,p.y,x,y)||passers.occupied(m,x,y,r))return false
   if(!floor)return true
   // No arrancar una dominada sobre un escalón, ni siquiera si afecta
   // sólo a uno de los dos empeines. El giro tampoco permite atajos.
   const dx=Math.cos(angle)*lateral*scale.x,dy=Math.sin(angle)*lateral*scale.x
   return Math.abs(floor.height(x,y)-p.z)<.027&&
     Math.abs(floor.height(x+dx,y+dy)-p.z)<.027&&Math.abs(floor.height(x-dx,y-dy)-p.z)<.027
 }
 function forward(m,target,clock){
   const {rotation}=m.root
   const dt=clock-m.turnAt,gap=target-rotation.z
   const angle=Math.atan2(Math.sin(gap),Math.cos(gap))
   const amount=dt>=0&&dt<250&&clock?dt*.0058:Math.PI
   rotation.z+=Math.max(-amount,Math.min(amount,angle))
   m.turnAt=clock
 }
 function placeBall(m){
   if(m.moving)return free(m,m.root.rotation.z)?m.root.rotation.z:undefined
   // Buscar la zona libre hacia el centro de la cancha. El titular del
   // balón conserva el frente si el espacio sigue libre.
   if(m===player&&free(m,m.ballAngle))return m.ballAngle
   const p=m.root.position
   const start=centerDistance(m)<.03?0:yaw(p,court)
   for(const delta of angles)if(free(m,start+delta))return start+delta
 }
 function eligible(m){
   return m.person.action===game&&!m.person.riding&&
     (m.person.age??18)>=5&&onPitch(m.root.position,.02)
 }
 function frame(clock){
   const group=passers?.games
   if(!group?.length){player=null;return null}
   let chosen=null,distance=Infinity
   for(const m of group){
     m.watch=false
     if(!eligible(m))continue
     const d=m===player?-1:centerDistance(m)
     if(d>distance||d===distance&&m.person.uid>=chosen.person.uid)continue
     const angle=placeBall(m)
     if(angle==null)continue
     m.ballAngle=angle;chosen=m;distance=d
   }
   player=chosen
   for(const m of group){
     const {action}=m.person,p=m.root.position
     if(action===game){
       if(!m.moving){
         const target=m===player?m.ballAngle:yaw(p,player?.root.position||court)
         forward(m,target,clock)
       }else m.turnAt=null
       m.watch=m!==player||!free(m,m.root.rotation.z)
     }else if(action===outing&&m.person.age>=5&&m.look?.n%3===0){
       m.watch=onPitch(p,.35)||!clearSky(m,physics)
     }else if((action===play||action===outing&&m.look?.n%3===1)&&m.person.age>=5){
       // Los juegos de los niños en otros lugares nunca añaden
       // balones a la cancha, ni atraviesan muros o transeúntes.
       m.watch=onPitch(p,.35)||!free(m,m.root.rotation.z)
     }
   }
   return player
 }
 return frame
}
