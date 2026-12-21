// Punto de ordeño y envolvente del ganado en la escena de calle. El motor
// expresa el destino del cuidador en celdas de media unidad.
import {milking} from './medidas.js'

const {distance,back}=milking
const primary=[[distance,-back,1],[-distance,back,1],[-distance,-back,1],[distance,back,1],
               [back,-distance],[-back,distance],[-back,-distance],[back,distance]]
const secondary=[[.82,.88],[-.89,.88],[-.9,-.91],[.86,-.92],[0,1.26],[0,-1.26]]

export function herds(w){
 const result=new Map()
 if(!w.lab?.flags?.sinMagia)return result
 const sheds=Object.values(w.fabricas?.plants||{}).filter(t=>t.x!=null)
 for(const h of w.homes||[]){
   const p=w.plots?.[h.pasture],n=h.animals?.vacas
   if(!n||p?.use!=='potrero')continue
   const u=Math.round(p.x*2)/2,v=Math.round(p.y*2)/2
   const group=[]
   for(let i=0;i<n;i++){
     // La ubre queda al costado del trabajador. Conservar libre la puerta,
     // también en parcelas que comparten uso con un taller de su titular.
     const places=i?secondary:primary
     for(const [dx,dy,vertical] of places){
       const x=(i?p.x:u)+dx,y=(i?p.y:v)+dy
       const c=vertical?0:dx<0?-1:1,s=vertical?Math.sign(dy):0
       const bounds={x:x+.113*c,y:y+.113*s,a:vertical?.114:.44,b:vertical?.44:.114,top:.48,name:'Vaca'}
       const overlaps=(x,y,a,b)=>Math.abs(bounds.x-x)<bounds.a+a&&Math.abs(bounds.y-y)<bounds.b+b
       if(group.some(({bounds:t})=>overlaps(t.x,t.y,t.a+.09,t.b+.09)))continue
       if(sheds.some(b=>overlaps(b.x,b.y,(b.halfWidth??.62)+.044,(b.halfDepth??.50)+.044)||
           overlaps(b.workX,b.workY,.196,.196)))continue
       group.push({x,y,id:h.id*3+i,a:Math.atan2(s,c),bounds,udder:{x:x-back*c,y:y-back*s}})
       break
     }
   }
   result.set(h.pasture,group)
 }
 return result
}
