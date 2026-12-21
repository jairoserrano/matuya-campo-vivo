// Comprobar en coordenadas de la escena el relevo entre dos esqueletos
// reales, tanto con el repartidor dibujado primero como con el cliente.
import {Vector3,Matrix4} from 'three'
import {character} from '../../web/personajes.js'
import {metresPerUnit as M} from '../../web/medidas.js'
import {shifts} from '../../web/turnos.js'
import {atCounter} from '../../web/filas.js'
import {shirtEnvelope} from './contactos.js'

export function handover(people){
 const report={poses:0,shift:0,near:Infinity,wrist:0,shirt:Infinity,low:Infinity,high:0}
 const hand=new Vector3(),point=new Vector3(),inv=new Matrix4(),prior=new Vector3()
 const rig=(person,medium)=>{
   const avatar=character(person,true,true,false,medium)
   avatar.sleeve=shirtEnvelope(avatar.body)
   avatar.elbows=avatar.arms.map(a=>a.getObjectByName('antebrazo'))
   return avatar
 }
 const attach=(m,s)=>{
   m.root.userData.service=s
   m.root.rotation.z=s.seat.yaw
   m.root.position.set(s.seat.x,s.seat.y,.096)
   atCounter({root:m.root,service:s})
 }
 for(const medium of [true,false])for(const [i,p] of people.entries()){
   const clerk=rig(p,medium),client=rig(people[(i+29)%people.length],medium)
   for(const [bread,lane,alone] of [[true,0,false],[true,0,true],[false,0,false],[false,1,false]]){
     const key=bread?'horno':'mercado',x=bread?-7.5:lane?-6:-4
     const goods=bread?'Pan comprado':'Paquete del mercado'
     const worker={uid:'C2',action:bread?'Horneando pan':'Vendiendo en la madrugada',x,y:8.5}
     const buyer={uid:'C3',action:bread?'Comprando pan':'Mercando temprano',x,y:8}
     const workers=bread&&!alone||lane?['C1','C2']:['C2']
     const receipt={item:bread?'pan':'corn',qty:bread?.08:.45,amount:.2,tick:123,host:'C2',lane}
     const service={orders:{C3:'served'},line:['C3'],workers,receipts:{C3:receipt},lanes:{C3:lane}}
     if(bread)service.oven={count:0,elapsed:0,phase:'empty',ready:0,flour:0}
     const place={key,x,y:8,staff:workers.length,service}
     const get=shifts({tick:123,night:{places:[place]},farmers:[worker,buyer]})
     const sale=get(buyer),packet=get(worker)
     if(sale.exchange!==packet.exchange)throw Error('Recibo desvinculado')
     attach(clerk,packet)
     attach(client,sale)
     const pair=[[clerk,worker],[client,buyer]]
     if(i%2)pair.reverse()
     for(const ms of [0,120,250,300,358,359,360,361,384,420,490,555,630,700,800,970,1290]){
       let count=0
       for(const [m,actor] of pair){
         const {root,animate,body,elbows,sleeve}=m
         animate(1800+ms,false,false,false,false,false,actor.action)
         root.updateMatrixWorld()
         inv.copy(body.matrixWorld).invert()
         for(const arm of elbows){
           const pos=arm.geometry.attributes.position
           for(let j=0;j<pos.count;j++){
             point.fromBufferAttribute(pos,j).applyMatrix4(arm.matrixWorld).applyMatrix4(inv)
             report.shirt=Math.min(report.shirt,sleeve(point)*root.scale.z*M)
           }
         }
         root.traverseVisible(part=>{
           if(part.name!==goods)return
           count++
           if((m===client)!==(ms>=360))throw Error('Cambio de mano a destiempo')
           part.getWorldPosition(point)
           if(ms===359)prior.copy(point)
           if(ms===360)report.shift=Math.max(report.shift,prior.distanceTo(point)*M)
           if(m===client){
             hand.set(0,0,-.151).applyMatrix4(m.arms[1].children[0].matrixWorld)
             report.wrist=Math.max(report.wrist,point.distanceTo(hand)*M)
           }
           report.low=Math.min(report.low,(point.z-root.position.z)*M)
           report.high=Math.max(report.high,(point.z-root.position.z)*M)
         })
       }
       if(count!==1)throw Error('La mercancía desapareció o se duplicó '+count)
       const plate=clerk.root.getObjectByName(bread?'Bandeja del horno':'Bandeja de despacho')
       hand.set(0,0,-.151).applyMatrix4(client.arms[1].children[0].matrixWorld)
       inv.copy(plate.matrixWorld).invert()
       hand.applyMatrix4(inv)
       const extent=Math.hypot(Math.max(0,Math.abs(hand.x)-.208),Math.max(0,Math.abs(hand.y)-.133),hand.z+.023)
       report.near=Math.min(report.near,extent)
       report.poses++
     }
   }
 }
 if(!(report.poses>0&&report.shift<.001&&report.shirt>0&&report.near>.03&&
   report.wrist<.09&&report.low>.75&&report.high<1.40))
   throw Error('La entrega debe caber entre las manos y la bandeja '+JSON.stringify(report))
 return report
}
