// Sentarse en una banca al recorrer el pueblo a pie. Solo mueve la mirada de quien visita:
// no ocupa tiempo ni cambia nada en la simulación.
import {observer} from './medidas.js'
const smooth=k=>k*k*(3-2*k)
// Se puede mirar cualquier parte de la banca. Primero va el puesto libre más cercano a donde se mira.
export function pointedSeats(eye,dir,places){
 return places.map(place=>{
   const x=dir.y?eye.x+dir.x*(place.sitY-eye.y)/dir.y:place.sitX
   return {place,x:Math.max(place.from,Math.min(place.to,x))}
 }).sort((a,b)=>Math.abs(a.place.sitX-a.x)-Math.abs(b.place.sitX-b.x))
}

export function chair(still=()=>false){
 let s=null
 function begin(from,time){s.from=[...from];s.at=0;s.done=0;s.time=still()?0:time}
 function leave(){const tell=s?.leave;if(s)s.leave=null;tell?.()}
 return {
   get active(){return !!s},
   get down(){return !!s&&!s.out},
   sit(place,eye,yaw,pitch,told){
     const goal=[place.sitX,place.sitY,place.z+place.height+observer.seated]
     const turn=place.look-yaw
     s={goal,turn:Math.atan2(Math.sin(turn),Math.cos(turn)),tilt:-.05-pitch,leave:told,last:eye,out:false,calm:false}
     begin(eye,.35+.45*Math.hypot(goal[0]-eye[0],goal[1]-eye[1]))
   },
   rise(){
     if(!s||s.out)return
     s.out=true;s.turn=s.tilt=0;begin(s.last,.4);leave()
   },
   // Al cambiar de cámara o de lugar no hay nada que animar.
   drop(){leave();s=null},
   // Moverse levanta, pero solo si antes se soltó la tecla con la que se llegó.
   wants(moving){
     if(!moving&&s)s.calm=true
     return !!s&&!s.out&&moving&&s.calm
   },
   step(seconds,stand){
     if(!s)return {eye:stand,yaw:0,pitch:0}
     s.at+=seconds
     const k=s.time?smooth(Math.min(1,s.at/s.time)):1,goal=s.out?stand:s.goal
     const r={eye:goal.map((v,i)=>k===1?v:s.from[i]+(v-s.from[i])*k),yaw:s.turn*(k-s.done),pitch:s.tilt*(k-s.done)}
     s.done=k;s.last=r.eye
     if(k===1&&s.out)s=null
     return r
   }
 }
}
