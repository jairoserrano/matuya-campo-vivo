// Punto de ordeño y envolvente del ganado en la escena de calle. El motor
// expresa el destino del cuidador en celdas de media unidad.
import {milking} from './medidas.js'

const {distance,back}=milking
const WEANED=270 // días al destete (campo/hato.py)
export const BUFFALO=1e6 // desde este número el animal se dibuja como búfalo
const primary=[[distance,-back,1],[-distance,back,1],[-distance,-back,1],[distance,back,1],
               [back,-distance],[-back,distance],[-back,-distance],[back,distance]]
const secondary=[[.82,.88],[-.89,.88],[-.9,-.91],[.86,-.92],[0,1.26],[0,-1.26]]

export function herds(w){
 const result=new Map()
 if(!w.lab?.flags?.sinMagia)return result
 const sheds=Object.values(w.fabricas?.plants||{}).filter(t=>t.x!=null)
 for(const h of w.homes||[]){
   const p=w.plots?.[h.pasture],big=h.animals?.vacas||0
   const calves=(h.herd||[]).filter(c=>w.day-c.born<WEANED),n=big+calves.length
   if(!n||p?.use!=='potrero')continue
   const u=Math.round(p.x*2)/2,v=Math.round(p.y*2)/2
   const group=[]
   for(let i=0;i<n;i++){
     // La ubre queda al costado del trabajador. Conservar libre la puerta,
     // también en parcelas que comparten uso con un taller de su titular.
     const places=i?secondary:primary,calf=calves[i-big],size=calf?Math.min(.8,.45+.4*(w.day-calf.born)/WEANED):1
     for(const [dx,dy,vertical] of places){
       const x=(i?p.x:u)+dx,y=(i?p.y:v)+dy
       const c=vertical?0:dx<0?-1:1,s=vertical?Math.sign(dy):0
       const bounds={x:x+.113*c*size,y:y+.113*s*size,a:(vertical?.114:.44)*size,b:(vertical?.44:.114)*size,top:.48*size,name:calf?'Ternero':'Vaca'}
       const overlaps=(x,y,a,b)=>Math.abs(bounds.x-x)<bounds.a+a&&Math.abs(bounds.y-y)<bounds.b+b
       if(group.some(({bounds:t})=>overlaps(t.x,t.y,t.a+.09,t.b+.09)))continue
       if(sheds.some(b=>overlaps(b.x,b.y,(b.halfWidth??.62)+.044,(b.halfDepth??.50)+.044)||
           overlaps(b.workX,b.workY,.196,.196)))continue
       group.push({x,y,id:h.id*3+i,size,a:Math.atan2(s,c),bounds,udder:{x:x-back*c,y:y-back*s}})
       break
     }
   }
   result.set(h.pasture,group)
 }
 return result
}

// Animales de una finca vecina dentro de una parcela sembrada.
export function strays(p,{n,kind}){
 return Array.from({length:Math.min(6,n)},(_,i)=>{
   const a=i*2.4,x=p.x+(.45+.2*i)*Math.cos(a),y=p.y+(.4+.18*i)*Math.sin(a)
   return {x,y,id:(kind==='búfalos'?BUFFALO:7000)+i,a:a*1.7,bounds:{x,y,a:.44,b:.44,top:.5,name:kind==='búfalos'?'Búfalo':'Res'}}
 })
}
