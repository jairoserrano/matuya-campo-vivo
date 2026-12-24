import * as T from 'three'
import {places} from './territory.js'
import {pointedWork} from './vallas.js'
import {pointedSeats} from './sentarse.js'
const $=id=>document.getElementById(id)

// El eje de la mirada tiene prioridad sobre la cercanía. Un adulto a un
// lado de un niño y un edificio detrás de él no deben robarle el foco.
export function pointedPerson(eye,dir,roots,physics){
 const delta=new T.Vector3()
 let closest=Infinity,person=null
 for(const root of roots){
   if(!root.visible)continue
   delta.subVectors(root.position,eye)
   delta.z+=.55*root.scale.z
   const depth=delta.dot(dir)
   if(depth<=0||depth>2.9)continue
   const offset=delta.addScaledVector(dir,-depth).length()
   if(offset>.52*root.scale.x+.043*depth)continue
   const score=offset+.075*depth
   if(score>=closest)continue
   // Si el cuerpo queda detrás de un objeto bajo, intentar con la cabeza.
   // Una persona al otro lado de una fachada no debe capturar la tecla E.
   delta.copy(root.position);delta.z+=.55*root.scale.z
   if(physics?.occluded(eye,delta)){
     delta.z+=.31*root.scale.z
     if(physics.occluded(eye,delta))continue
   }
   closest=score;person=root
 }
 return person
}

export function interaction(physics,view,inspect,choose,resting){
 let action=null
 function use(){
   if(!action)return
   // Sentarse y levantarse no abren nada: el ratón sigue moviendo la mirada.
   if(document.pointerLockElement&&!action.quiet)document.exitPointerLock()
   action()
 }
 $('use').onclick=use
 window.addEventListener('keydown',e=>{
   if($('foot').hidden||e.repeat||e.code!=='KeyE'||e.altKey||e.ctrlKey||e.metaKey||
     document.querySelector('dialog[open]')||e.target.matches('input,select,textarea'))return
   e.preventDefault();use()
 })
 return (camera,state,roots,plots,zones=[])=>{
   if($('foot').hidden||!state)return
   const eye=camera.position,dir=camera.getWorldDirection(new T.Vector3())
   let best=Infinity,label='Acércate',fn=null
   const delta=new T.Vector3()
   function test(pos,radius,limit,name,callback,house){
     const depth=delta.subVectors(pos,eye).dot(dir)
     if(depth<0||depth>limit)return
     const offset=delta.addScaledVector(dir,-depth).length()
     if(offset>radius+.09*depth)return
     const score=depth-radius+offset
     if(score>=best||house&&physics.occluded(eye,pos,'Vivienda H'+house))return
     best=score;fn=callback;label=name
   }
   const quiet=fn=>Object.assign(fn,{quiet:true}),seated=view.seated()
   const panel=fn=>{if(document.body.classList.contains('expanded'))$('expand').click();fn()}
   if(state.lab){
     const person=pointedPerson(eye,dir,roots(),physics)
     if(person){
       label='Ver '+person.userData.uid
       fn=()=>inspect(person.userData.uid)
     }
     if(seated&&!fn){label='Levantarse';fn=quiet(view.rise)}
     const job=!fn&&!$('lifeTab').hidden&&pointedWork(eye,dir,zones,physics)
     if(job){
       label='Ver obra'
       fn=()=>panel(()=>{
         $('works').dataset.job=job
         $('lifeTab').click()
         $('works').scrollIntoView({block:'nearest'})
       })
     }
     if(!fn)for(const {place:p,x} of pointedSeats(eye,dir,resting.open(eye.x,eye.y))){
       const at=new T.Vector3(x,p.sitY,p.z+p.height)
       if(!physics.occluded(eye,at,'Banco'))test(at,.24,1.5,'Sentarse',quiet(()=>{if(view.sit(p,()=>resting.hold(null)))resting.hold(p)}))
     }
     if(!fn)for(const h of state.homes)test(new T.Vector3(h.x,h.y,.65),1,4.1,'Hogar H'+h.id,()=>inspect(null,h.id),h.id)
   }
   if(!fn)for(const p of places)test(new T.Vector3(p.x,p.y,1),1.78,5.6,p.name,()=>panel(()=>view.open(p,false)))
   if(!fn&&dir.z<-.08){
     const spot=eye.clone().addScaledVector(dir,-eye.z/dir.z)
     if(spot.distanceTo(eye)<5){
       const i=plots.findIndex(p=>Math.abs(spot.x-p.center.x)<1.91&&Math.abs(spot.y-p.center.y)<1.85)
       if(i>=0){fn=()=>panel(()=>choose(i));label='Parcela P'+(i+1)}
     }
   }
   action=fn
   $('use').disabled=!fn
   if($('use').textContent!=='E · '+label)$('use').textContent='E · '+label
 }
}
