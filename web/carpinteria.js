// Acabados del Caribe para las plantas de territory.js. La misma distribución
// de vanos sirve al campo, a la repetición y al paseo. Los remates se añaden
// como detalle visual, sin ocupar el camino ni cambiar los sólidos del visor.
import * as T from 'three'
import {doorSize} from './medidas.js'
import {panels} from './frisos.js'

const timber=0x775039,fascia=0x62402c,steel=0x768785,cream=0xffeac7
const lime=[0xf5e3c4,0xffedc8,0xf2e6ce,0xe5ceae,0xebead0,0xf5dbaf,0xd3dfce,0xf4cfae]
const frames=[0x276658,0x934432,0x784b37,0x205962,0x39778a,0xb36438,0x586b46,0xa3652a]
const boards=[0xb07448,0x5d9085,0xc28a56,0xd18b78,0x6893a0,0xc28b49,0xa35d45,0x986047]
const zinc=[0x688280,0x818f92,0x557470,0x7c908b,0x606f76]

// La planta conserva la asignación previa. La pintura y la cubierta proceden
// del identificador del predio y jamás de atributos de sus habitantes.
export function dwellingStyle({id,rural},tile){
 const style=rural?(id%2?1:4):[0,2,3,1,4][(id*3+Math.floor(id/7))%5]
 const key=Math.imul(id+13,0x9e3779b1)>>>0
 const roof=style===4||style===1&&key%3!==0||style===0&&key%4===1?zinc[(key>>>8)%zinc.length]:tile
 const wall=style===4?boards[(key>>>16)%boards.length]:lime[(key>>>8)%lime.length]
 return {style,wall,paint:frames[(key>>>24)%frames.length],roof}
}

// Prisma triangular compartido. La cumbrera sigue el eje X y el apoyo
// coincide con z = 0. Un único par de triángulos tapa los dos hastiales.
function gable(){
 const shape=new T.BufferGeometry()
 shape.name='Hastial'
 shape.setAttribute('position',new T.Float32BufferAttribute([
   -.5,-.5,0, -.5,.5,0, -.5,0,1, .5,-.5,0, .5,.5,0, .5,0,1
 ],3))
 shape.setIndex([0,2,1,3,4,5,0,1,4,0,4,3,0,3,5,0,5,2,1,2,5,1,5,4])
 shape.computeVertexNormals()
 return shape
}

export function carpentry({box,pole,accent}){
 const trim=panels(),end=gable()
 // El cierre de madera apoya sobre el muro y su cara vista vuela 2,9 cm
 // por cada lado. Si coincide con el plano del revoco, el búfer de
 // profundidad alterna entre los dos al caminar bajo el alero.
 const overlap=.009
 const edge=(color,x,y,z,w,d,h,a=0)=>accent(box,color,x,y,z,w,d,h,a)
 // Una riostra se define por sus dos apoyos. Evita separar los extremos
 // cuando cambian la longitud de un corredor o la inclinación del techo.
 function beam(color,[x,y,z],[u,v,t],width,height=width){
   const dx=u-x,dy=v-y,dz=t-z,d=Math.hypot(dx,dy)
   accent(box,color,(x+u)/2,(y+v)/2,(z+t)/2,width,Math.hypot(d,dz),height,
     Math.atan2(-dx,dy),Math.atan2(dz,d))
 }
 function sign(name,x,y,z,width,height){
   edge(fascia,x,y,z,width+.028,.044,height+.021)
   trim.add(name,x,y-.024,z,width,height)
 }
 function closeRoof(x,y,z,width,depth,color,angle=0){
   accent(end,color,x,y,z-.055,width+2*overlap,depth,.235*depth,angle)
 }
 function home(h,f,palette){
   const {style,wall,paint}=palette,{x,y,s}=f
   const width=[1.9,1.82,1.87,1.85,1.687][style],rear=style===1?.632:(y-f.face)/s
   f.leftWall=x-width*s/2
   const depth=rear+(y-f.face)/s,middle=rear-depth/2
   const balcony=style===2,flat=style===3,board=style===4
   const height=flat?1.09:balcony?1.868:style===1?1.03:.95
   const at=(c,u,v,z,w,d,t,a=0)=>edge(c,x+u*s,y+v*s,z*s,w*s,d*s,t*s,a)
   const panel=(name,u,v,z,w,t,a=0,tint)=>trim.add(name,x+u*s,y+v*s,z*s,w*s,t*s,a,tint)
   const vent=h.id%2?'screen':'slats'
   trim.skirting(f,h,flat?0x89523a:board?fascia:paint,
     balcony?1.9:width,balcony?1.28:depth,middle,balcony?.219:.175)

   if(board){
     // Las tablas frontales ya fijan la silueta. Cerrar la cara de atrás
     // con el mismo hastial deja de mostrar cielo por debajo del zinc.
     accent(end,wall,x,y,.985*s,1.23*s+2*overlap,width*s,.552*s,Math.PI/2)
     at(steel,0,0,1.629,.095,1.598,.033)
     at(timber,0,.621,1.016,1.74,.043,.058)
     panel('slats',0,.635,1.17,.54,.121,Math.PI)
     for(const k of [-1,1]){
       at(cream,.817*k,-.681,.482,.045,.034,1.02)
       at(cream,.817*k,.627,.477,.045,.031,1.02)
     }
   }else if(!flat){
     const cy=style===1?-.103:0,d=style===1?1.98:balcony?1.62:1.6
     closeRoof(x,y+cy*s,height*s,width*s,d*s,fascia)
     const l=style===1?2.24:balcony?2.22:2.16
     // Canal posterior, codo y bajante. El agua se conduce al patio.
     const p=x-s*(width/2-.042),q=y+(cy+d/2+.042)*s,r=y+rear*s+.025,top=height*s
     edge(steel,x,q,top-.044,l*s,.046,.033)
     beam(steel,[p,q,top-.044],[p,r,top-.134],.034)
     accent(pole,steel,p,r,(top-.11)/2,.015,.015,top-.11)
     for(const z of [.22,.67])edge(fascia,p,r,z*top,.045,.054,.013)
     if(balcony){
       for(const k of [-1,1]){
         at(paint,k*.881,-.773,1.246,.045,.272,.041)
         at(paint,k*.88,-.751,1.107,.033,.032,.259)
       }
       at(timber,0,-.863,1.861,1.949,.081,.062)
     }
   }else{
     // Zuncho, aletas de sombra, tanque con nervios, válvula y bajante.
     at(0x945338,0,.637,1.315,1.87,.076,.214)
     for(const k of [-1,1]){
       at(0xd4b692,k*.878,-.649,.542,.081,.041,1.091)
       at(0xe7cfaa,k*.9,.014,1.432,.127,1.345,.031)
     }
     at(0xe7cfaa,0,-.664,1.432,1.929,.113,.031)
     const u=x+.451*s,v=y+.119*s
     for(const z of [1.25,1.394,1.544,1.659])
       accent(pole,0x273f47,u,v,z*s,.264*s,.264*s,.018*s)
     accent(pole,0x3f4d50,u,v,1.758*s,.115*s,.115*s,.04*s)
     at(0xced8d0,.451,.469,1.274,.034,.21,.034)
     at(0x995335,.451,.497,1.303,.091,.018,.021)
     at(0xced8d0,.451,.566,1.233,.034,.035,.115)
     for(let j=h.level>=2?3:0;j<7;j++)at(timber,.967,0,.223+j*.174,.031,.358,.034)
     panel(vent,-.506,-.651,.89,.56,.118)
   }

   // En el piso bajo, las ventanas laterales miran al paso entre casas.
   // La ampliación tapa la pared derecha y conserva una celosía propia.
   const windows=balcony?[.524,1.427]:[.535]
   for(const z of windows){
     for(const k of [-1,1]){
       const u=k*(width/2+.005)
       if(k>0&&(h.level>=2&&z<.8||flat))continue
       const v=middle+.021
       panel('shutters',u,v,z,.352,.321,k*Math.PI/2)
       at(fascia,u,v,z-.163,.061,.396,.03)
     }
     for(const k of [-1,1]){
       const v=rear+.005
       panel(k<0?'shutters':'window',k*.47,v,z,.373,.342,Math.PI)
       at(fascia,k*.47,v,z-.171,.42,.065,.032)
     }
   }
   if(!board)panel(vent,0,rear+.006,balcony?1.712:flat?.926:.805,1.17,.138,Math.PI)
   if(style===1){
     for(const k of [-1,1]){
       at(paint,k*.839,-.866,.073,.102,.101,.124)
       at(cream,k*.839,-.865,.907,.101,.097,.054)
       for(let j=0;j<3;j++)at(paint,k*(.397+.144*j),-.865,.144,.032,.034,.264)
     }
   }
   if(style===0||style===1||board){
     const top=(board?.012:f.base/s)+doorSize.height/s
     const v=style===1?-.493:board?-.669:-.634
     if(top<.78)panel(vent,0,v,top+.098,.384,.092)
   }
   if(h.level>=2){
     trim.add('slats',x+1.05,y,.429,.627,.157,Math.PI/2)
     edge(timber,x+1.05,y,.345,.066,.676,.035)
     edge(steel,x+1.114,y,.692,.035,1.103,.041)
   }
 }
 return {beam,sign,closeRoof,home,edge,panel:trim.add,install:trim.install,
   dial:trim.dial,quad:trim.quad}
}
