// Restos visibles del avance de tala comunicado por el motor. Son indicios
// de trabajo, no un inventario de madera. Los ejes de paso quedan libres.
import {roads,units} from './medidas.js'

export function timberLayout(lot,channel,blocked=()=>false){
 if(lot.stage==='abierto'||!(lot.cut>0))return []
 const items=[]
 let seed=(Math.round(lot.x*10)*73856093^Math.round(lot.y*10)*19349663)>>>0
 const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 const number=Math.min(12,Math.round(12*lot.cut))
 for(let i=0;i<number;i++){
   const s=i%2?1:-1
   const right=i%4<2?1:-1,band=Math.floor(i/4)
   const x=lot.x+right*(1.31+.26*(random()-.5))
   const y=lot.y+s*(.73+.62*band+.126*(random()-.5))
   const radius=units(.125+.087*random()),length=units(2.15+1.47*random())
   const yaw=(random()-.5)*.49
   const a=length/2,c=Math.cos(yaw),d=Math.sin(yaw)
   // Las trozas quedan dentro del lote aun con giro. El tocón se coloca
   // junto al extremo de corte, separado del tronco y de los senderos.
   const tx=x+right*(a+.19)*c,ty=y+right*(a+.19)*d
   const stump=radius*1.2,high=units(.26+.17*random())
   function free(u,v,r){
     if(u<0&&Math.abs(v)<roads.rural*.5+r+.15)return false
     if(channel&&Math.abs(v-channel(u))<1.82+r)return false
     return !blocked(u,v)
   }
   if(!free(tx,ty,stump))continue
   let ok=true
   for(let j=-4;j<=4;j++)if(!free(x+c*j*a/4,y+d*j*a/4,radius)){ok=false;break}
   if(!ok)continue
   items.push({x,y,radius,length,yaw,tx,ty,stump,high})
 }
 return items
}
