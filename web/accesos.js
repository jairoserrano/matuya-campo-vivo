import {finishId as surface} from './materiales.js'

// Cotas compartidas por las bases, mostradores, herrajes y columnas.
export const civicFloor=.005,warehouseFloor=-.021

// Un bisel consta de cuatro trapecios. Su punto más alto es el borde
// interior y cada diagonal coincide con las esquinas de floor.ramp().
export function border(quad,x,y,w,d,z,rise,width,color){
 const corners=(u,v,t)=>[[x-u,y-v,t],[x+u,y-v,t],[x+u,y+v,t],[x-u,y+v,t]]
 const inner=corners(w/2,d/2,z),outer=corners(w/2+width,d/2+width,z+rise)
 for(let i=0;i<4;i++){
   const j=(i+1)%4
   quad('paint',[outer[i],outer[j],inner[j],inner[i]],color)
 }
}

export function paving({clad},{quad},floor,base){
 function slab(x,y,w,d,z,color,skin){
   // La cimentación atraviesa la cota del terreno en ambas topografías.
   clad(skin,color,x,y,(z-.144)/2,w,d,z+.144)
 }
 function slope(x,y,w,d,z,width,tint,lower){
   floor?.ramp?.(x,y,w,d,z,width,lower)
   border(quad,x,y,w,d,z,lower-z,width,tint)
 }
 function apron(x,y,w,d,z,width,color,tint,skin=surface.lime,lower=base){
   slab(x,y,w,d,z,color,skin)
   slope(x,y,w,d,z,width,tint,lower)
 }
 function terrace(x,y,w,d,z,color,tread=.106){
   // Contrahuellas iguales de hasta 17,3 cm. El último tramo enlaza
   // con el terreno natural. Todas las caras planas registran su cota.
   const n=Math.ceil((z-base)/.054),step=(z-base)/n
   for(let i=0;i<n;i++){
     const width=w+2*i*tread,depth=d+2*i*tread,top=z-step*i
     slab(x,y,width,depth,top,i?0xd6bc93:color,surface.lime)
     if(i)border(quad,x,y,width-.028,depth-.028,top+.001,0,.014,0xf0d4a4)
     if(i===n-1)slope(x,y,width,depth,top,.156,0xc4ab84,base)
   }
 }
 return {apron,terrace}
}
