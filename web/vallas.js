import {units} from './medidas.js'

// La base tiene 26 cm de fondo. Si la orden está en el filo de un
// escalón, alinear la valla entera con la huella más próxima (≤ 16 cm).
// No desplazar el centro de la orden entregada por la simulación.
export const footDepth=units(.26)
function support(legs,y,floor){
 if(!floor)return y
 const d=footDepth/2
 const flat=u=>legs.every(({x})=>{
   const z=floor.height(x,u)
   for(const dx of [-.074,0,.074])for(const dy of [-d,d]){
     if(Math.abs(floor.height(x+dx,u+dy)-z)>.003)return false
   }
   return true
 })
 if(!flat(y))for(let i=1;i<=5;i++)for(const sign of [-1,1]){
   const u=y+i*sign*.01
   if(flat(u))return u
 }
 return y
}

// Una sola referencia para el dibujo, los límites de paso y la mirada.
// Dos órdenes contiguas pueden compartir tablón, pero conservan su centro.
export function workZones(w,floor){
 if(!w.lab?.flags?.infrastructure||!w.village?.tasks)return []
 const zones=[]
 const orders=Object.entries(w.village.tasks).map(([job,{x,y}])=>({job,x,y}))
 for(const order of orders.sort((a,b)=>a.y-b.y||a.x-b.x)){
   const {x,y}=order
   if(!Number.isFinite(x)||!Number.isFinite(y))continue
   const end=zones.at(-1)
   if(end&&y===end.y&&x-.56<=end.right){
     end.right=x+.56
     end.orders.push(order)
   }else zones.push({y,left:x-.56,right:x+.56,orders:[order]})
 }
 for(const zone of zones){
   const {left,right}=zone,width=right-left
   const n=Math.ceil((width-.16)/1.1),legs=[]
   let high=-Infinity,low=Infinity
   for(let i=0;i<=n;i++)legs.push({x:left+.08+i*(width-.16)/n})
   const y=zone.y=support(legs,zone.y,floor)
   for(const leg of legs){
     leg.z=(floor?.height(leg.x,y)??.002)-.002
     high=Math.max(high,leg.z);low=Math.min(low,leg.z)
   }
   zone.legs=legs
   zone.bounds={name:'Barrera',x:(left+right)/2,y,a:width/2+.01,b:footDepth/2,
     bottom:low,top:high+units(1.22)}
 }
 return zones
}

// El rayo ha de alcanzar el tablero o sus postes antes que otra obra.
// En los extremos se puede consultar una valla aunque se vea de perfil.
export function pointedWork(eye,dir,zones,physics){
 let nearest=2.7,chosen
 for(const {bounds:b,orders,legs} of zones){
   if(Math.abs(eye.x-b.x)>nearest+b.a||Math.abs(eye.y-b.y)>nearest+b.b)continue
   const slab=(x,y,z,a,d,h)=>{
     let start=0,end=nearest
     for(const [p,v,c,r] of [[eye.x,dir.x,x,a],[eye.y,dir.y,y,d],[eye.z,dir.z,z,h]]){
       if(Math.abs(v)<1e-8){
         if(Math.abs(p-c)>r)return
         continue
       }
       const lo=(c-p-r)/v,hi=(c-p+r)/v
       start=Math.max(start,Math.min(lo,hi));end=Math.min(end,Math.max(lo,hi))
       if(start>=end)return
     }
     const target={x:eye.x+dir.x*start,y:eye.y+dir.y*start,z:eye.z+dir.z*start}
     if(physics.occluded(eye,target,'Barrera'))return
     nearest=start
     chosen=orders.reduce((prev,o)=>Math.abs(o.x-target.x)<Math.abs(prev.x-target.x)?o:prev)
   }
   slab(b.x,b.y,b.top-.057,b.a,b.b,.083)
   for(const {x,z} of legs)slab(x,b.y,(b.top+z)/2,.063,b.b,(b.top-z)/2)
 }
 return chosen?.job
}

// El reloj de trabajo puede estar parado por presupuesto, turno u otra
// causa. Los minutos acumulados por sí solos no confirman personal activo.
export function workDescription(w,job){
 const v=w.village,t=w.lab?.flags?.infrastructure&&v?.tasks?.[job]
 if(!t)return ''
 const a=t.home?w.homes.find(h=>h.id===t.home):v.assets?.[t.name]
 const status=t.work>0?'Con trabajo registrado':'Pendiente de inicio'
 return [t.name||'Obra',job,status,Number.isFinite(a?.condition)?'Estado '+Math.round(a.condition)+'/100':''].filter(Boolean).join(' · ')
}
