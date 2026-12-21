// Geometría mundial de la hoja de la pala, los panes y los dos agarres.
import {Vector3,Matrix4} from 'three'
import {character} from '../../web/personajes.js'
import {metresPerUnit} from '../../web/medidas.js'
import {bakeryMouth as lip,bakeryTargets} from '../../web/panaderia.js'
import {shifts} from '../../web/turnos.js'
import {shirtEnvelope} from './contactos.js'
import {handover} from './entrega.js'

export function loadOven(people){
 const point=new Vector3(),inv=new Matrix4()
 const report={frames:0,low:Infinity,high:0,side:Infinity,grip:0,shirt:Infinity,
   inside:Infinity,back:Infinity,retract:-Infinity,skew:0}
 for(const medium of [true,false])for(const p of people){
   const {root,arms,body,animate}=character(p,true,true,false,medium)
   const sleeve=shirtEnvelope(body)
   const service=root.userData.service={job:'horno',open:true,settled:true,seat:{task:'pala'}}
   root.position.set(lip.x,8.68,.096)
   root.rotation.z=Math.PI
   const forearms=arms.map(arm=>arm.getObjectByName('antebrazo'))
   for(const state of ['empty','ready']){
     service.state=state
     let innermost=0,outermost=Infinity
     for(let i=0;i<45;i++){
       animate(i*249.6,false,false,false,false,false,'Horneando pan')
       root.updateMatrixWorld()
       const blade=root.getObjectByName('Pala de horno')
       const loaves=blade.getObjectByName('Pan en la pala')
       if(loaves.visible!==(state==='ready'))throw Error('Pan en la pala sin insumos')
       const handle=blade.getWorldPosition(new Vector3())
       inv.copy(body.matrixWorld).invert()
       for(let j=0;j<2;j++){
         const arm=forearms[j],pos=arm.geometry.attributes.position
         for(let k=0;k<pos.count;k++){
           point.fromBufferAttribute(pos,k).applyMatrix4(arm.matrixWorld).applyMatrix4(inv)
           report.shirt=Math.min(report.shirt,sleeve(point)*root.scale.z*metresPerUnit)
         }
         point.set(0,0,-.151).applyMatrix4(arms[j].children[0].matrixWorld)
         const dx=Math.max(0,Math.abs(handle.x-point.x)-.157/metresPerUnit)
         report.grip=Math.max(report.grip,Math.hypot(dx,handle.y-point.y,handle.z-point.z)*metresPerUnit)
       }
       const metal=blade.getObjectByName('Hoja de la pala')
       point.set(0,-.5,0).applyMatrix4(metal.matrixWorld)
       innermost=Math.max(innermost,point.y-lip.y)
       outermost=Math.min(outermost,point.y-lip.y)
       blade.traverseVisible(mesh=>{
         if(!mesh.isMesh)return
         const pos=mesh.geometry.attributes.position
         for(let k=0;k<pos.count;k++){
           point.fromBufferAttribute(pos,k).applyMatrix4(mesh.matrixWorld)
           if(point.y<lip.y-.012)continue
           report.low=Math.min(report.low,point.z-lip.z)
           report.high=Math.max(report.high,point.z)
           report.side=Math.min(report.side,lip.halfWidth-Math.abs(point.x-lip.x))
           report.back=Math.min(report.back,lip.y+lip.depth-point.y)
         }
       })
       report.frames++
     }
     report.inside=Math.min(report.inside,innermost)
     report.retract=Math.max(report.retract,outermost)
   }
 }
 if(!(report.frames>0&&report.low>0&&report.high<lip.z+.08&&report.side>0&&report.back>0&&
   report.grip<.001&&report.shirt>0&&report.inside>.072&&report.retract<0))
   throw Error('La pala debe entrar y salir sin cruzar la camisa ni el horno '+JSON.stringify(report))
 report.sideboard=worktop(people)
 report.checkout=handover(people)
 return report
}

// Prueba del costado del mismo mostrador desde el suelo terminado. La
// distancia de cada agarre se mide sobre las matrices de los antebrazos.
export function worktop(people){
 const r={poses:0,grip:0,gap:0,center:0,stroke:Infinity,clearance:Infinity,tray:Infinity,shirt:Infinity}
 const point=new Vector3(),right=new Vector3(),inv=new Matrix4()
 const {board,rack}=bakeryTargets
 const farmers=['C1','C2','C3','C4'].map(uid=>({uid,x:-8,y:8.5,action:'Horneando pan'}))
 const workers=farmers.map(p=>p.uid)
 const oven={phase:'preparing',count:3,ready:0,flour:4}
 const site={key:'horno',x:-8,y:8,staff:4,service:{workers,oven}}
 const serve=shifts({farmers,night:{places:[site]}})
 for(const medium of [true,false])for(const person of people){
   const {root,arms,body,animate}=character(person,true,true,false,medium)
   const sleeve=shirtEnvelope(body)
   const pose=clock=>{
     animate(clock,false,false,false,false,false,'Horneando pan')
     root.updateMatrixWorld()
     r.poses++
   }
   const go=i=>{
     const s=root.userData.service=serve(farmers[i])
     s.settled=true
     const {x,y,yaw}=s.seat
     root.position.set(x,y,.098)
     root.rotation.z=yaw
   }
   go(2)
   oven.phase='preparing'
   let lo=Infinity,hi=-Infinity
   for(let f=0;f<24;f++){
     pose(16+f*68)
     const roller=root.getObjectByName('Rodillo de madera'),dough=root.getObjectByName('Masa en la tabla')
     if(!roller||!dough?.visible)throw Error('No hay masa sobre la tabla')
     roller.getWorldPosition(point)
     lo=Math.min(lo,point.x);hi=Math.max(hi,point.x)
     r.gap=Math.max(r.gap,Math.abs((point.z-board.z)*metresPerUnit-.046-.011*dough.scale.z))
     r.center=Math.max(r.center,Math.abs((point.y-board.y)*metresPerUnit+.157))
     inv.copy(body.matrixWorld).invert()
     for(const [i,arm] of arms.entries()){
       right.set(0,0,-.151).applyMatrix4(arm.children[0].matrixWorld)
       right.y-=i*.314/metresPerUnit
       r.grip=Math.max(r.grip,right.distanceTo(point)*metresPerUnit)
       const fore=arm.getObjectByName('antebrazo'),pos=fore.geometry.attributes.position
       for(let v=0;v<pos.count;v++){
         right.fromBufferAttribute(pos,v).applyMatrix4(fore.matrixWorld)
         if(right.x>=board.x)r.clearance=Math.min(r.clearance,(right.z-board.z)*metresPerUnit)
         r.shirt=Math.min(r.shirt,sleeve(right.applyMatrix4(inv))*root.scale.z*metresPerUnit)
       }
     }
   }
   r.stroke=Math.min(r.stroke,(hi-lo)*metresPerUnit)
   oven.phase='empty';pose(1784)
   if(root.getObjectByName('Masa en la tabla').visible)throw Error('Se amasa sin tanda')
   go(3)
   for(const phase of ['cooling','ready','empty']){
     oven.phase=phase
     for(let f=0;f<9;f++){
       pose(1820+f*327)
       const pan=root.getObjectByName('Pan en bandeja')
       const count=pan.visible?pan.children.filter(o=>o.visible).length:0
       if(count!==(phase==='cooling'?oven.count:0))throw Error('Enfriado duplicado o incompleto')
       root.getObjectByName('Bandeja del horno').traverseVisible(o=>{
         if(!o.isMesh)return
         const a=o.geometry.attributes.position
         for(let i=0;i<a.count;i++){
           point.fromBufferAttribute(a,i).applyMatrix4(o.matrixWorld)
           if(point.x>=rack.x)r.tray=Math.min(r.tray,(point.z-rack.z)*metresPerUnit)
         }
       })
     }
   }
 }
 if(!(r.poses&&r.grip<.004&&r.center<.003&&r.gap<.003&&r.stroke>.088&&r.clearance>0&&r.tray>0&&r.shirt>0))
   throw Error('Contacto con el mostrador '+JSON.stringify(r))
 return r
}
