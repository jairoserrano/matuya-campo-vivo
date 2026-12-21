import {observer,cycleBody,cycleScale,court,units} from './medidas.js'
import {bays,inLane} from './ruta-vial.js'

// El observador ocupa un cilindro vertical. Los volúmenes se construyen al crear
// las piezas del mapa, sin depender del zoom, del encuadre o de la cámara.
const {radius,body}=observer
const key=(x,y)=>x*4096+y
const cell=x=>Math.floor(x/2)
function add(index,s){
 const reach=Math.hypot(s.a,s.b)+.235
 for(let i=cell(s.x-reach);i<=cell(s.x+reach);i++)
   for(let j=cell(s.y-reach);j<=cell(s.y+reach);j++){
     const k=key(i,j)
     if(!index.has(k))index.set(k,[])
     index.get(k).push(s)
   }
}
function gap(s,x,y){
 const dx=x-s.x,dy=y-s.y
 if(s.round)return Math.hypot(dx,dy)-s.a-radius
 const u=Math.abs(dx*s.cos+dy*s.sin)-s.a
 const v=Math.abs(dy*s.cos-dx*s.sin)-s.b
 return Math.hypot(Math.max(u,0),Math.max(v,0))+Math.min(0,Math.max(u,v))-radius
}
// Barrido de una cápsula por el plano XY. Una caja con esquinas redondeadas
// equivale a dos rectángulos y cuatro círculos. Se comprueba todo el segmento,
// también si la cámara salta varios fotogramas o el poste es muy delgado.
function touches(x,y,dx,dy,r){
 const t=Math.max(0,Math.min(1,-(x*dx+y*dy)/(dx*dx+dy*dy||1)))
 return (x+t*dx)**2+(y+t*dy)**2<r*r
}
function box(x,y,dx,dy,a,b){
 let low=0,high=1
 if(dx===0){
   if(Math.abs(x)>=a)return false
 }else{
   const t=(-a-x)/dx,u=(a-x)/dx
   low=Math.max(low,Math.min(t,u));high=Math.min(high,Math.max(t,u))
 }
 if(dy===0){
   if(Math.abs(y)>=b)return false
 }else{
   const t=(-b-y)/dy,u=(b-y)/dy
   low=Math.max(low,Math.min(t,u));high=Math.min(high,Math.max(t,u))
 }
 return high>low
}
function crosses(s,x,y,u,v){
 const dx=x-s.x,dy=y-s.y
 if(s.round)return touches(dx,dy,u,v,s.a+radius)
 const px=dx*s.cos+dy*s.sin,py=dy*s.cos-dx*s.sin
 const vx=u*s.cos+v*s.sin,vy=v*s.cos-u*s.sin
 const a=s.a,b=s.b
 if(Math.min(px,px+vx)>=a+radius||Math.max(px,px+vx)<=-a-radius||
    Math.min(py,py+vy)>=b+radius||Math.max(py,py+vy)<=-b-radius)return false
 return box(px,py,vx,vy,a+radius,b)||box(px,py,vx,vy,a,b+radius)||
   touches(px-a,py-b,vx,vy,radius)||touches(px-a,py+b,vx,vy,radius)||
   touches(px+a,py-b,vx,vy,radius)||touches(px+a,py+b,vx,vy,radius)
}

// El rayo de la mirada no tiene el grosor del cuerpo. Recortar primero
// a la altura del objeto permite ver por encima de un banco o bajo un techo.
function intercepts(s,eye,dx,dy,dz){
 let lo=0,hi=1
 if(dz===0){
   if(eye.z<=s.bottom||eye.z>=s.top)return false
 }else{
   const a=(s.bottom-eye.z)/dz,b=(s.top-eye.z)/dz
   lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b))
   if(hi<=lo)return false
 }
 const x=eye.x+dx*lo-s.x,y=eye.y+dy*lo-s.y
 const u=dx*(hi-lo),v=dy*(hi-lo)
 if(s.round)return touches(x,y,u,v,s.a)
 return box(x*s.cos+y*s.sin,y*s.cos-x*s.sin,u*s.cos+v*s.sin,v*s.cos-u*s.sin,s.a,s.b)
}

// Los dos ejes del vehículo y los dos del otro cuerpo. La prueba es
// simétrica también para dos vehículos con rumbos diferentes.
export function onBody(x,y,c,s,a,b,t){
 const dx=t.x-x,dy=t.y-y
 const u=Math.abs(dx*c+dy*s)-a,v=Math.abs(dy*c-dx*s)-b
 if(t.round)return Math.max(0,u)**2+Math.max(0,v)**2<t.a*t.a
 const p=Math.abs(c*t.cos+s*t.sin),q=Math.abs(c*t.sin-s*t.cos)
 return u<p*t.a+q*t.b&&v<q*t.a+p*t.b&&
   Math.abs(dx*t.cos+dy*t.sin)<t.a+p*a+q*b&&
   Math.abs(dy*t.cos-dx*t.sin)<t.b+q*a+p*b
}

// Distancia vertical respecto al plano que une los puntos de contacto.
// Dos ruedas al mismo nivel pueden quedar incrustadas lateralmente en
// una contrahuella. Revisar ambos lados de la goma y la pata de apoyo.
export function parkingError(floor,x,y,turn,kind){
 if(!floor)return 0
 const s=cycleScale(kind),width=kind==='Moto'?.065:.029
 const at=(a,b)=>turn?floor.height(x-b*s,y+a*s):floor.height(x+a*s,y+b*s)
 const front=at(0,-.38),back=at(0,.38)
 const slope=(back-front)/.76,center=(front+back)/2
 let error=Math.max(Math.abs(slope)-.087*s,Math.abs(at(0,0)-center),
   Math.abs(at(.18,.088)-center-.088*slope))
 for(const axle of [-.38,.38])for(const dx of [-width,width]){
   for(const v of [-.11,0,.11]){
     const b=axle+v
     error=Math.max(error,Math.abs(at(dx,b)-center-b*slope))
   }
 }
 return error
}

export function collisionWorld(half,lots=[],floor=null){
 const trucks=new Map(),parked=new Map(),stalls=new Map()
 let revision=0,displayRevision=0,history='',presentation=''
 function displays(rows){
   const key=JSON.stringify(rows)
   if(presentation===key)return
   presentation=key;displayRevision++;stalls.clear()
   for(const {name,x,y,a,b,top,bottom=0,round=false} of rows){
     add(stalls,{name,x,y,a,b,bottom,top,round,cos:1,sin:0})
   }
 }
 const works=new Map(),fixed=new Map(),fences=new Map(),actors=new Map(),installed=new Set()
 const limit=half?half-6:Infinity
 const openings=lots.filter(l=>l.home)
 function accessible(x,y){
   if(Math.max(Math.abs(x),Math.abs(y))<=limit)return true
   return openings.some(l=>Math.abs(x-l.x)<=2.800001&&Math.abs(y-l.y)<=2.800001)
 }
 function piece(name,x,y,a,b,bottom,top,angle=0,round=false){
   if(top<=.205||bottom>2.28)return
   solid(name,x,y,a,b,bottom,top,angle,round)
 }
 // Elementos bajos que ocupan suelo transitable. No descartar una troza
 // como haríamos con molduras. La cota real permite salvarla de un salto.
 function solid(name,x,y,a,b,bottom,top,angle=0,round=false){
   revision++
   add(fixed,{name,x,y,a,b,bottom,top,round,cos:Math.cos(angle),sin:Math.sin(angle)})
 }
 function fence(index,mesh,enabled){
   if(installed.has(index)===enabled)return
   revision++
   if(!enabled){installed.delete(index);return}
   installed.add(index)
   if(mesh.userData.solid)return
   mesh.userData.solid=true
   // Mismas matrices para la malla y para los postes y tramos de colisión.
   const data=mesh.instanceMatrix.array
   for(let k=0;k<mesh.count*16;k+=16){
     const length=Math.hypot(data[k],data[k+1])
     add(fences,{name:'Cerca P'+(index+1),index,x:data[k+12],y:data[k+13],
       a:length/2,b:Math.hypot(data[k+4],data[k+5])/2,cos:data[k]/length,
       sin:data[k+1]/length,bottom:0,top:data[k+14]+data[k+10]/2})
   }
 }
 function people(roots){
   actors.clear()
   for(const g of roots){
     if(g.userData.indoors||g.userData.absent)continue
     const {x,y}=g.position
     const body=g.userData.bike||{a:g.userData.patient?.226:Math.min(.235,.21*g.scale.x),b:0,round:true}
     add(actors,{actor:g,name:g.userData.uid,x,y,...body,bottom:g.position.z||0,top:(g.position.z||0)+1.14*(g.scale.z||1),mobile:true})
   }
 }
 function sites(rows){
   const key=JSON.stringify(rows.map(({x,y,stage})=>[x,y,stage<.2,stage<1]))
   if(history===key)return
   history=key;revision++
   works.clear()
   for(const {x,y,stage=1} of rows)add(works,{name:stage<1?'Obra':'Vivienda libre',x,y,a:1,b:.85,bottom:0,top:stage<.2?.84:1.95,cos:1,sin:0,mobile:true})
 }
 function vehicles(rows){
   trucks.clear()
   for(const {x,y,angle,name,a=1.04,b=.49,top=1.12} of rows)add(trucks,{x,y,name,a,b,bottom:0,top,cos:Math.cos(angle),sin:Math.sin(angle),mobile:true})
 }
 // Prueba de ejes separadores en las celdas vecinas. Además del centro
 // cuentan el largo, el ancho y el giro. No depende de la cámara ni del zoom.
 function fits(x,y,c,s,a,b,layers){
   const w=a*Math.abs(c)+b*Math.abs(s),h=b*Math.abs(c)+a*Math.abs(s)
   for(let i=cell(x-w);i<=cell(x+w);i++)for(let j=cell(y-h);j<=cell(y+h);j++){
     const k=key(i,j)
     for(const layer of layers){
       const list=layer.get(k)
       if(!list)continue
       for(const t of list){
         if(t.bottom>=.8||layer===fences&&!installed.has(t.index))continue
         if(onBody(x,y,c,s,a,b,t))return false
       }
     }
   }
   return true
 }
 function ridingSpace(x,y,c,s,scaleX,scaleY=scaleX){
   return fits(x,y,c,s,.22*scaleX,.58*scaleY,screens)
 }
 // También se comprueba el acceso desde donde se baja el conductor.
 // El ajuste visual queda dentro del radio de la parada, sin cambiar el
 // dueño, el índice de bahía o el próximo destino en la simulación.
 const choices=[[0,.43],[0,.59],[0,.78],[.43,.63],[.43,.84],[.78,.76],[1.02,.79],[.79,1.02],[0,1.2]]
 function parking(rows){
   parked.clear();parkingRevision++
   const result=[]
   function assign({kind,x,y,bay,uid},i){
     const size=cycleBody(kind)
     let fallback=null
     const nearCourt=(u,v,a,b)=>half&&Math.abs(u-court.x)<court.a+.49+a&&Math.abs(v-court.y)<court.b+.485+b
     const alleyY=bay===null&&blocked(x-.5,y)&&blocked(x+.5,y)
     const alleyX=bay===null&&blocked(x,y-.5)&&blocked(x,y+.5)
     function place(u,v,turn,a,b){
       add(parked,{name:kind+' estacionada',x:u,y:v,a,b,bottom:0,top:size.top,cos:1,sin:0,mobile:true})
       result[i]={x:u,y:v,kind,turn}
       // Un registro sin hueco queda fuera del resultado. Conservar el
       // identificador para que los siguientes mantengan su pintura.
       if(uid!=null)result[i].uid=uid
       return true
     }
     function park(u,v,turn,relax=0){
       const a=turn?size.b:size.a,b=turn?size.a:size.b
       // Reservar un paso de .47 junto a las líneas de la cancha
       // antes de ocupar el borde cuando el espacio es insuficiente.
       if(half&&inLane(u,v,a,b,relax===2))return false
       if(!relax&&nearCourt(u,v,a,b))return false
       if(!fits(u,v,1,0,a,b,all))return false
       if(bay===null&&!relax){
         if(alleyY&&Math.abs(x-u)<a+radius||alleyX&&Math.abs(y-v)<b+radius)return false
         // En la boca de un callejón el centro de la parada puede quedar
         // fuera de las paredes. Buscar un lado transitable en cada eje.
         const margin=radius+.02,w=a+margin,h=b+margin
         if(crossing(u-w,v-h,u-w,v+h)&&crossing(u+w,v-h,u+w,v+h))return false
         if(crossing(u-w,v-h,u+w,v-h)&&crossing(u-w,v+h,u+w,v+h))return false
         // Una rueda atravesada en la boca puede cerrar una calle aunque
         // quepa en el hueco. Comprobar ambos sentidos en las coordenadas
         // de la rejilla antes de aceptar el sitio. Priorizar el sentido
         // largo del callejón si había paso entre las fachadas.
         const j=Math.round(u*2)/2,k=Math.round(v*2)/2
         if(Math.abs(j-u)<a+margin&&blocked(j-.626,v)&&blocked(j+.626,v)&&
            !crossing(j,v-.62,j,v+.62,all))return false
         if(Math.abs(k-v)<b+margin&&blocked(u,k-.626)&&blocked(u,k+.626)&&
            !crossing(u-.62,k,u+.62,k,all))return false
         const dx=turn?a*.53:0,dy=turn?0:b*.53
         if(crossing(u-dx,v-dy,u+dx,v+dy))return false
       }
       if(bay===null&&crossing(x,y,u,v)&&!blocked(x,y)&&
          (crossing(x,y,x,v)||crossing(x,v,u,v))&&
          (crossing(x,y,u,y)||crossing(u,y,u,v)))return false
       const error=parkingError(floor,u,v,turn,kind)
       if(error>units(.018)){
         if(!fallback||error<fallback.error)fallback={error,u,v,turn,a,b}
         return false
       }
       return place(u,v,turn,a,b)
     }
     if(bay!==null){
       const slot=half&&Number.isInteger(bay)&&bays[bay]
       if(slot&&Math.hypot(x-slot.x,y-slot.y)<=1.3&&park(slot.x,slot.y,slot.turn))return
       // Las grabaciones antiguas no traen índice de bahía. Intentar
       // ambos sentidos en el punto registrado antes de desplazarlo.
       if(park(x,y,false)||bay===undefined&&park(x,y,true))return
     }
     const side=crossing(x,y-.75,x,y+.75)&&!crossing(x-.75,y,x+.75,y)
     for(const [along,lateral] of choices){
       for(const across of side?[true,false]:[false,true]){
         for(const d of [lateral,-lateral])for(const h of along?[along,-along]:[0]){
           if(park(x+(across?h:d),y+(across?d:h),across))return
         }
       }
     }
     // Una parada registrada en el círculo central no siempre alcanza
     // la banda dentro de las 1,3 unidades de recogida. Agotar primero
     // el exterior y después priorizar las ruedas paralelas al borde
     // más cercano, en vez de dejar la bicicleta en mitad del juego.
     for(const relax of [0,1,2]){
       if(relax===1&&nearCourt(x,y,size.b,size.b)){
         const side=y>=court.y?1:-1
         for(const k of [side,-side]){
           for(const offset of [0,-.27,.27,-.51,.51,-.68,.68]){
             const u=x+offset,v=y+k*Math.sqrt(1.295**2-offset**2)
             if(Math.abs(v-court.y)<1.05)continue
             if(park(u,v,true,relax))return
           }
         }
       }
       for(const d of [.5,.7,.9,1.1,1.295]){
         for(let j=0;j<24;j++){
           const u=x+d*Math.cos(j*Math.PI/12),v=y+d*Math.sin(j*Math.PI/12)
           if(park(u,v,false,relax)||park(u,v,true,relax))return
         }
       }
     }
     if(park(x,y,false,2))return
     // Solo al agotar las opciones habituales. El radio de recogida sigue siendo 1,3.
     for(let j=0;j<128;j++){
       const u=x+1.29999*Math.cos(2*j*Math.PI/128),v=y+1.29999*Math.sin(2*j*Math.PI/128)
       if(park(u,v,false,1)||park(u,v,true,1)||park(u,v,false,2)||park(u,v,true,2))return
     }
     // Un terreno muy accidentado puede no ofrecer un apoyo plano
     // en 1,3 unidades. Conservar el vehículo en el mejor sitio libre.
     if(fallback)place(fallback.u,fallback.v,fallback.turn,fallback.a,fallback.b)
   }
   // Una plaza asignada tiene prioridad frente a los vehículos sin plaza.
   rows.forEach((p,i)=>{if(p.bay!==null)assign(p,i)})
   rows.forEach((p,i)=>{if(p.bay===null)assign(p,i)})
   return result.filter(Boolean)
 }
 // El observador tiene un radio fijo. Un cuerpo escalado en la escena
 // puede sobresalir hasta .235, margen que también incluye el índice.
 function vehicle(x,y,r=radius){
   const k=key(cell(x),cell(y))
   const moving=trucks.get(k),still=parked.get(k),extra=Math.max(0,r-radius)
   if(moving)for(const s of moving)if(gap(s,x,y)<extra)return s
   if(still)for(const s of still)if(gap(s,x,y)<extra)return s
 }
 function vehicleAt(x,y,r){return vehicle(x,y,r)?.name||''}
 function contacts(x,y,visit,includePeople=true){
   const k=key(cell(x),cell(y))
   for(const layer of [fixed,fences,works,stalls,actors,trucks,parked]){
     if(layer===actors&&!includePeople)continue
     const items=layer.get(k)
     if(!items)continue
     for(const s of items){
       if(layer===fences&&!installed.has(s.index))continue
       const d=gap(s,x,y)
       if(d<0)visit(s,d)
     }
   }
 }
 function hit(x,y,z,from,subject,stature=body){
   if(!accessible(x,y))return 'Selva cerrada · solo se sale por la carretera'
   let name=''
   contacts(x,y,(s,d)=>{
     if(subject&&s.actor===subject)return
     if(z+1e-5>=s.top||z+stature<=s.bottom)return
     // Un transeúnte puede aproximarse al observador. Permitir que se separen.
     if(from&&s.mobile&&gap(s,from.x,from.y)<=d)return
     name=s.name
   })
   return name
 }
 function vertical(x,y,old,next,ground=0,stature=body){
   let z=next
   contacts(x,y,s=>{
     if(old>=s.top-1e-5&&next<=s.top)z=Math.max(z,s.top)
     if(old+stature<=s.bottom+1e-5&&next+stature>=s.bottom)z=Math.min(z,s.bottom-stature)
   },false)
   return Math.max(ground,z)
 }
 function move(pos,dx,dy,z,stature=body,floor){
   const count=Math.max(1,Math.ceil(Math.hypot(dx,dy)/.045))
   let obstacle=''
   for(let i=0;i<count;i++){
     for(const [axis,step] of [['x',dx/count],['y',dy/count]]){
       if(!step)continue
       const x=pos.x+(axis==='x'?step:0),y=pos.y+(axis==='y'?step:0)
       const h=hit(x,y,z+(floor?floor(x,y):0),pos,null,stature)
       if(h)obstacle=h
       else pos[axis]+=step
     }
   }
   return obstacle
 }
 // Solo elementos inmóviles durante la muestra. Un vehículo o el propio
 // peatón no deben cortar el trayecto de los ocho pasos anteriores.
 const buildings=[fixed,fences,works]
 // Sólo al montar el paisaje. Una rama puede pasar por encima de un
 // tejado, pero el fuste debe caber hasta el suelo. La prueba usa las
 // piezas reales de las fachadas, no un radio fijo para todas las casas.
 function treeClearance(x,y,size,sites=[]){
   const base=.13*size,branch=1.02*size+.025
   let high=0
   for(let i=cell(x-branch);i<=cell(x+branch);i++)for(let j=cell(y-branch);j<=cell(y+branch);j++){
     const parts=fixed.get(key(i,j))
     if(!parts)continue
     for(const part of parts){
       const d=gap(part,x,y)+radius
       if(d<base)return -1
       if(d<branch&&part.name!=='Árbol')high=Math.max(high,part.top)
     }
   }
   for(const {x:u,y:v,a,b,top} of sites){
     const d=Math.hypot(Math.max(0,Math.abs(x-u)-a),Math.max(0,Math.abs(y-v)-b))
     if(d<base)return -1
     if(d<branch)high=Math.max(high,top)
   }
   return high+.29*size
 }
 const scenery=[...buildings,stalls]
 const screens=[...scenery,parked,trucks]
 const all=[...scenery,parked]
 let parkingRevision=0
 function occluded(eye,target,ignore){
   const dx=target.x-eye.x,dy=target.y-eye.y,dz=target.z-eye.z
   if(!Number.isFinite(dx+dy+dz))return true
   let i=cell(eye.x),j=cell(eye.y)
   const endX=cell(target.x),endY=cell(target.y)
   // Solo las celdas recorridas por el rayo, incluso al hacer clic en el
   // mapa general con una cámara muy alejada.
   const sx=Math.sign(dx),sy=Math.sign(dy)
   const tx=dx?2/Math.abs(dx):Infinity,ty=dy?2/Math.abs(dy):Infinity
   let nextX=dx?((i+(sx>0?1:0))*2-eye.x)/dx:Infinity
   let nextY=dy?((j+(sy>0?1:0))*2-eye.y)/dy:Infinity
   for(;;){
     const k=key(i,j)
     for(const layer of screens){
       const list=layer.get(k)
       if(!list)continue
       for(const s of list){
         if(s.name===ignore||layer===fences&&!installed.has(s.index))continue
         if(intercepts(s,eye,dx,dy,dz))return true
       }
     }
     if(i===endX&&j===endY)return false
     if(i!==endX&&(j===endY||nextX<nextY)){i+=sx;nextX+=tx}
     else{j+=sy;nextY+=ty}
   }
 }
 function blocked(x,y,layers=scenery){
   const k=key(cell(x),cell(y))
   for(const layer of layers){
     const group=layer.get(k)
     if(!group)continue
     for(const s of group){
       if(s.bottom>=body||layer===fences&&!installed.has(s.index))continue
       if(gap(s,x,y)<0)return s.name
     }
   }
   return ''
 }
 function crossing(x,y,u,v,layers=scenery){
   if(x===u&&y===v)return blocked(x,y,layers)
   const left=cell(Math.min(x,u)),right=cell(Math.max(x,u))
   const low=cell(Math.min(y,v)),high=cell(Math.max(y,v))
   for(let i=left;i<=right;i++)for(let j=low;j<=high;j++){
     const k=key(i,j)
     for(const layer of layers){
       const group=layer.get(k)
       if(!group)continue
       for(const s of group){
         if(s.bottom>=body||layer===fences&&!installed.has(s.index))continue
         if(crosses(s,x,y,u-x,v-y))return s.name
       }
     }
   }
   return ''
 }
 const routes={blocked:(x,y)=>blocked(x,y,all),crossing:(x,y,u,v)=>crossing(x,y,u,v,all),
   get revision(){return revision+displayRevision+parkingRevision}}
 return {routes,piece,solid,fence,people,sites,displays,vehicles,parking,vehicle,vehicleAt,hit,vertical,move,
   builtAt:(x,y)=>blocked(x,y,buildings),treeClearance,get buildingRevision(){return revision},
   blocked,crossing,occluded,ridingSpace,accessible,get revision(){return revision+displayRevision}}
}
