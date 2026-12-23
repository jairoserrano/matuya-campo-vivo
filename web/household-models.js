import * as T from 'three'
import {anchor} from './multitud.js'
import {signature} from './personajes.js'
import {trace} from './marchas.js'
import {SCHOOL_DOOR,homeDoor} from './umbral.js'
export function householdModels(scene,figures,doorOf=()=>null){
 const resident=new Map()
 const pos=new T.Vector3()
 // La puerta por la que entra o de la que sale alguien, según lo que hace adentro.
 const last=new Map()
 const doorFor=(action,h)=>action==='En la escuela'?SCHOOL_DOOR:doorOf(action)||homeDoor(h)
 function update(w){
   if(!w.lab)return
   const active=new Set(),rows=new Map()
   let seat=0
   for(const h of w.homes)for(const [i,r] of h.relatives.entries()){
     rows.set(r.uid,[r,h])
     if(!r.uid||r.action==='En ruta escolar'||r.action==='Durmiendo'||(!r.action&&(w.minute<360||w.minute>=1200)))continue
     const school=w.humanRegistry?r.action==='En la escuela':r.attended&&w.minute>=420&&w.minute<720
     if(school&&w.life?.schoolPolicy)continue
     active.add(r.uid)
     let m=resident.get(r.uid)
     const n=school?seat++:i
     if(m?.signature!==signature(r)){
       if(m)scene.remove(m.root)
       m=anchor(r);resident.set(r.uid,m);scene.add(m.root)
       m.root.rotation.z=school?(n%2?.25:-.25):(i%2?-.48:.48)
     }
     // Compatibilidad con cortes históricos sin coordenadas individuales.
     const x=r.mapX??(school?14.6+(n%10)*.53:h.x-.58+(i%3)*.58)
     const y=r.mapY??(school?9.25-Math.floor(n/10)*.53:h.y-1.19-Math.floor(i/3)*.65)
     const before=last.get(r.uid)
     m.gone=false
     trace(m,r,x,y,false,before&&!before.out?doorFor(before.action,h):null)
     last.set(r.uid,{action:r.action,out:true})
     m.root.userData.indoors=m.unplaced
   }
     // Quien entra a dormir o sube a la ruta escolar camina hasta la puerta antes de salir del dibujo.
   for(const [uid,m] of resident)if(!active.has(uid)){
     if(!m.gone&&rows.has(uid)){
       const [r,h]=rows.get(uid)
       trace(m,{...r,indoors:true},h.x,h.y,false,doorFor(r.action,h))
       m.person={...r,riding:null,action:'Entrando'}
     }
     m.gone=true
     if(!m.leaving){scene.remove(m.root);resident.delete(uid)}
   }
   for(const [uid,[r]] of rows)if(!active.has(uid))last.set(uid,{action:r.action,out:false})
 }
 function frame(view,camera,visible,people,tracked){
   for(const m of resident.values()){
     const g=m.root
     pos.copy(g.position);pos.z+=.5*g.scale.z
     g.visible=people&&!m.absent&&!m.unplaced&&(!m.gone||!!m.leaving)&&visible(pos.project(camera))
     if(g.visible)figures.collect(m,view.pixels(g.position),tracked)
   }
 }
 return {update,frame,models:()=>resident.values(),roots:()=>Array.from(resident.values(),m=>m.root)}
}
