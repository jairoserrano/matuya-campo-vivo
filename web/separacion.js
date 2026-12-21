import {cycleScale} from './medidas.js'
import {onBody} from './colisiones.js'
import {recreation} from './recreo.js'

// Separación de muy corto alcance en pantalla. Las reservas del modelo siguen
// siendo la única fuente de verdad. Ni el desvío ni la cámara entran al reloj.
const arc=Array.from({length:48},(_,i)=>[Math.cos(i*Math.PI/24),Math.sin(i*Math.PI/24)])
const steering=[0,Math.PI/8,-Math.PI/8,Math.PI/4,-Math.PI/4],straight=[0]
const angles=18
const offsets=Array.from({length:angles},(_,i)=>{
 const a=(i%2?-1:1)*Math.ceil(i/2)*Math.PI*2/angles
 return [Math.cos(a),Math.sin(a)]
})
const key=(x,y)=>x*4096+y
// La persona sentada en la vía tiene las piernas extendidas.
const spacing=m=>m.person.waitingSince!=null?.226:Math.min(.235,m.root.scale.x*.21)
export function separation(world){
 const cells=new Map()
 const games=[]
 const bins=[]
 let count=0
 function insert(k,m){
   if(!cells.has(k)){
     const bucket=bins[count]??=[]
     count++
     bucket.length=0
     cells.set(k,bucket)
   }
   cells.get(k).push(m)
 }
 function begin(){
   cells.clear()
   games.length=0
   count=0
 }
 const person={round:true}
 function close(x,y,r,bike,skip){
   const reach=bike?1:.5
   for(let i=Math.floor(x-reach);i<=Math.floor(x+reach);i++){
     for(let j=Math.floor(y-reach);j<=Math.floor(y+reach);j++){
       const bucket=cells.get(key(i,j))
       if(!bucket)continue
       for(const other of bucket){
         if(other===skip)continue
         const p=other.root.position
         const dx=x-p.x,dy=y-p.y,limit=(r+spacing(other))**2
         if(dx*dx+dy*dy<limit)return other
         if(bike){
           person.x=p.x;person.y=p.y;person.a=spacing(other)
           if(onBody(x,y,bike.cos,bike.sin,bike.a,bike.b,other.bike||person))return other
         }else if(other.bike){
           person.x=x;person.y=y;person.a=r
           const q=other.bike
           if(onBody(p.x,p.y,q.cos,q.sin,q.a,q.b,person))return other
         }
       }
     }
   }
   return false
 }
 // Cuando ya no queda un paso corto, dos peatones pueden abrirse espacio.
 // Mover como máximo a un vecino, una sola vez, sin encadenar empujones.
 // Ambos segmentos deben quedar transitables hasta su nueva posición.
 function share(p,px,py,ux,uy,r,floor){
   for(let ring=0;ring<=22;ring++)for(const [c,s] of arc){
     if(!ring&&c!==1)break
     const x=px+(ux*c-uy*s)*ring*.045,y=py+(uy*c+ux*s)*ring*.045
     const other=close(x,y,r,null)
     if(!other||other.bike||other.yielded||other.resting||other.helping!=null||other.person.waitingSince!=null)continue
     const q=other.root.position,ox=q.x-other.vx,oy=q.y-other.vy
     const dx=q.x-x,dy=q.y-y,d=Math.hypot(dx,dy)
     const size=spacing(other),gap=r+size+.001
     if(!d||gap-d>.24||world.vehicleAt(x,y,r)||world.crossing(px,py,x,y)||close(x,y,r,null,other))continue
     for(const [cos,sin] of offsets){
       if(cos<.65)break
       const u=x+(dx*cos-dy*sin)*gap/d,v=y+(dy*cos+dx*sin)*gap/d
       if((u-q.x)**2+(v-q.y)**2>.24**2||(u-ox)**2+(v-oy)**2>.96**2)continue
       if(close(u,v,size,null,other)||world.vehicleAt(u,v,size)||world.crossing(ox,oy,u,v)||world.crossing(q.x,q.y,u,v))continue
       const from=key(Math.floor(q.x),Math.floor(q.y)),to=key(Math.floor(u),Math.floor(v))
       if(to!==from){
         const group=cells.get(from)
         group.splice(group.indexOf(other),1)
         insert(to,other)
       }
       other.yielded=true
       other.vx=u-ox;other.vy=v-oy
       other.shiftX+=u-q.x;other.shiftY+=v-q.y
       other.drawX=q.x=u;other.drawY=q.y=v
       if(floor)q.z=floor.height(u,v)
       p.x=x;p.y=y
       return
     }
   }
 }
 function place(m,dt,floor){
   if(m.indoor||m.unplaced||m.person.action==='Ambulancia en camino')return
   if(recreation(m.person.action))games.push(m)
   m.yielded=false
   const root=m.root,p=root.position
   const x=p.x,y=p.y,r=spacing(m)
   const ox=m.shiftX||0,oy=m.shiftY||0
   const previous=Math.hypot(ox,oy)
   const px=m.drawX??x,py=m.drawY??y
   const moved=px!==x||py!==y
   const vx=x-(m.lastX??x),vy=y-(m.lastY??y)
   m.lastX=x;m.lastY=y
   const riding=m.person.riding
   let angle=root.rotation.z,cos=riding&&Math.cos(angle),sin=riding&&Math.sin(angle)
   // Al acelerar a 24 o 48 minutos por segundo una moto puede cubrir tres diagonales
   // de media unidad por minuto y una bicicleta dos (Live.walk). Limitar
   // el avance al tiempo transcurrido más una fracción del retraso y,
   // aun tras un cuadro perdido, como máximo a un minuto sobre ruedas.
   const burst=riding&&m.packet?.pace>=24&&m.packet.fast
   const minute=(riding==='Moto'?1.5:1)*Math.SQRT2
   const stride=burst?Math.min(minute,Math.max(.98,dt*m.packet.pace*.001*minute+.42*previous)):.98
   // La bicicleta conserva sus dimensiones al cambiar de conductor.
   const cycle=riding&&cycleScale(riding)
   function fits(u,v){return !riding||world.ridingSpace(u,v,cos,sin,cycle)}
   // Al recorrer un paso estrecho, alinear el manillar con el avance antes
   // de buscar otro sitio. Girar transversalmente puede encajar las ruedas
   // en las fachadas aunque la ruta central tenga espacio de sobra.
   if(riding&&!fits(x,y)){
     const forward=Math.atan2(vx,-vy)
     for(const next of [m.bearing,forward,Math.round(forward/(Math.PI/2))*(Math.PI/2)]){
       if(!Number.isFinite(next))continue
       const c=Math.cos(next),s=Math.sin(next)
       if(!world.ridingSpace(x,y,c,s,cycle))continue
       angle=next;cos=c;sin=s
       break
     }
   }
   const bike=m.bike=riding?(m.bike||{}):null
   if(bike){
     bike.a=.22*cycle;bike.b=.58*cycle
     bike.cos=cos;bike.sin=sin
   }
   function clear(u,v){return !close(u,v,r,bike)&&!world.vehicleAt(u,v,r)&&fits(u,v)}
   function free(u,v){
     return clear(u,v)&&!world.crossing(x,y,u,v)&&(!moved||!world.crossing(px,py,u,v))
   }
   const auto=world.vehicle(x,y,r),other=close(x,y,r,bike)
   let via=false
   let placed=!auto&&!other&&fits(x,y)
   if(previous&&previous<=.003&&moved&&placed)placed=!world.crossing(px,py,x,y)
   if(previous>.003){
     // El ritmo de una corrección lateral pequeña no alcanza para
     // volver desde otra parcela con el reloj acelerado. Ganar distancia
     // de forma gradual. La comprobación de la esquina y el tope por
     // cuadro siguen aplicándose al movimiento completo.
     const catchup=m.packet?.fast?Math.min(.033,.0045+.016*Math.max(0,previous-.5)):.0045
     const decay=placed?Math.max(Math.exp(-dt/107),1-dt*catchup/previous):1
     placed=free(x+ox*decay,y+oy*decay)
     if(placed){p.x+=ox*decay;p.y+=oy*decay}
   }
   // El centro puede haber completado un giro antes que las ruedas. En
   // ese caso recuperar el vértice accesible desde el último cuadro, y
   // probar la dirección de entrada y la de salida antes de retroceder.
   if(!placed&&bike&&moved&&m.drawX!=null&&!world.blocked(px,py)){
     let cx=x,cy=y,out
     if(world.crossing(px,py,x,y)){
       const route=[[0,px,py]]
       if(m.packet?.space?.append(route,[1,x,y])&&route.length>2){
         cx=route[1][1];cy=route[1][2]
         via=true
         out=Math.atan2(route[2][1]-cx,cy-route[2][2])
       }
     }
     const dir=Math.atan2(cx-px,py-cy)
     const span=Math.hypot(cx-px,cy-py)
     const original=angle
     let best
     for(const z of [original,dir,Math.round(dir/(Math.PI/2))*(Math.PI/2),out]){
       if(!Number.isFinite(z))continue
       bike.cos=cos=Math.cos(z)
       bike.sin=sin=Math.sin(z)
       const turn=1-Math.cos(z-original)
       const radius=Math.min(span,burst?stride:.96)
       if(!radius)continue
       for(const [c,s] of offsets){
         if(c<.15)break
         const u=px+((cx-px)*c-(cy-py)*s)*radius/span
         const v=py+((cy-py)*c+(cx-px)*s)*radius/span
         const score=(u-cx)**2+(v-cy)**2+.055*turn
         if(best&&score>=best.score)continue
         if(clear(u,v)&&!world.crossing(px,py,u,v))best={u,v,z,score}
       }
     }
     if(best){p.x=best.u;p.y=best.v;angle=best.z;placed=true}
     bike.cos=cos=Math.cos(angle)
     bike.sin=sin=Math.sin(angle)
   }
   // Evitar repetir la misma búsqueda sin salida en cada cuadro.
   const stop=m.blockedReturn
   if(!placed&&stop&&stop.x===x&&stop.y===y&&stop.px===px&&stop.py===py&&
      stop.revision===world.revision&&clear(px,py)){
     placed=true;p.x=px;p.y=py
   }
   if(!placed){
     const dx=x-px,dy=y-py,distance=Math.hypot(dx,dy)
     // trace borra drawX si se interrumpe la trayectoria. Un cuadro lento
     // puede superar varias unidades y aun así debe respetar la esquina.
     const valid=m.drawX!=null&&!world.blocked(px,py)
     // Entre la posición anterior y la ruta. Al cruzarse, preferir el
     // lateral más cercano antes que retroceder delante de otro peatón.
     const blend=distance>.95 ? .65 : auto ? .32 : .13
     let cx=valid?px+dx*blend:x,cy=valid?py+dy*blend:y
     let ux=-dy/(distance||1),uy=dx/(distance||1)
     if(auto){
       ux=-auto.sin;uy=auto.cos
       if(auto.a<auto.b){ux=auto.cos;uy=auto.sin}
       if((px-auto.x)*ux+(py-auto.y)*uy<0){ux=-ux;uy=-uy}
       cx+=ux*.23;cy+=uy*.23
     }else if(other){
       const rx=other.vx-vx,ry=other.vy-vy,speed=Math.hypot(rx,ry)
       if(speed>.001){ux=-ry/speed;uy=rx/speed}
       else{ux=Math.cos(root.rotation.z);uy=Math.sin(root.rotation.z)}
       const q=other.root.position
       if((px-q.x)*ux+(py-q.y)*uy<0){ux=-ux;uy=-uy}
       cx+=ux*.107;cy+=uy*.107
     }else if(!distance){ux=1;uy=0}
     let alternative
     search:for(let ring=0;ring<=23;ring++){
       const d=ring<=10?ring*.045:.45+(ring-10)*.11
       for(const [c,s] of offsets){
         if(!ring&&c!==1)break
         const u=cx+(ux*c-uy*s)*d,v=cy+(uy*c+ux*s)*d
         if((u-x)**2+(v-y)**2>3.61)continue
         if(!clear(u,v)||(valid?world.crossing(px,py,u,v):world.blocked(u,v)))continue
         if(world.crossing(x,y,u,v)){
           alternative??=[u,v]
           continue
         }
         p.x=u;p.y=v;placed=true
         break search
       }
     }
     if(!placed&&alternative){p.x=alternative[0];p.y=alternative[1];placed=true}
     else if(!placed&&valid&&(!clear(x,y)||world.crossing(px,py,x,y))){
       // Al ceder el paso se pudo perder el giro. Buscarlo de nuevo desde
       // el lado visible, sin desplazar a nadie a través de la pared.
       let sx=dx,sy=dy
       if(world.crossing(px,py,x,y)){
         const path=[[0,px,py]]
         if(m.packet?.space?.append(path,[1,x,y])){
           via=true
           sx=path[1][1]-px;sy=path[1][2]-py
         }else if(clear(px,py)){
           if(m.packet?.space)m.blockedReturn={x,y,px,py,revision:world.revision}
           sx=sy=0
         }
       }
       const span=Math.hypot(sx,sy)||1
       sx/=span;sy/=span
       const stride=Math.hypot(vx,vy)>.01 ? .56 : .48
       fallback:for(const jump of [Math.min(span,stride),.37,.18,0,.68,.84,.98,1.22,1.54]){
         for(const [c,s] of offsets){
           const u=px+(sx*c-sy*s)*jump,v=py+(sy*c+sx*s)*jump
           if(!clear(u,v)||world.crossing(px,py,u,v))continue
           p.x=u;p.y=v;placed=true
           break fallback
         }
       }
     }
     // En un grupo compacto, agotar los huecos entre los radios
     // anteriores antes de aceptar la posición de otro peatón.
     if(!placed&&(!clear(p.x,p.y)||valid&&world.crossing(px,py,p.x,p.y))){
       const a=valid?px:x,b=valid?py:y
       outer:for(let ring=1;ring<=24;ring++){
         const d=.1*ring
         for(const [c,s] of arc){
           const u=a+d*c,v=b+d*s
           if(!clear(u,v)||(valid?world.crossing(a,b,u,v):world.blocked(u,v)))continue
           p.x=u;p.y=v
           break outer
         }
       }
     }
   }
   // Recuperar la ruta en varios cuadros tras ceder el paso. El límite
   // se aplica a la corrección lateral, respetando el avance de la ruta.
   if(dt>0&&m.drawX!=null&&(previous>.003||Math.abs(p.x-px)>.48||Math.abs(p.y-py)>.48)){
     const dx=p.x-px,dy=p.y-py
     const speed=Math.hypot(vx,vy)
     const reach=Math.min(.83,Math.max(.12,dt*.011,speed+dt*.005))
     // Un rodeo seguro puede alejarse del destino antes de alcanzar
     // la esquina. No acortarlo a cero por el aumento momentáneo de
     // distancia. El tope por cuadro sigue vigente en ambos casos.
     if(dx*dx+dy*dy>reach*reach&&(!via||dx*dx+dy*dy>1)){
       const span=Math.hypot(dx,dy),limit=Math.max(1.92,previous+Math.min(.58,speed+.16))**2
       const ux=dx/span,uy=dy/span
       // Una moto puede avanzar más de una unidad por cuadro cuando el
       // equipo mantiene pocos cuadros por segundo. No extrapolar por una
       // sola demora y nunca saltar un obstáculo para ganar distancia.
       const slow=riding&&m.packet?.frameMs>45&&dt>45&&!m.packet.lag
       const cap=slow&&!burst?Math.min(1.55,span,Math.max(.98,speed+dt*.005)):Math.min(span,stride)
       let fallback
       // En una puerta concurrida, recuperar primero terreno en la
       // dirección de salida. Un paso en sentido contrario puede encerrar
       // al agente entre el grupo y la fachada en cada nuevo cuadro.
       // En avance acelerado priorizar el paso largo ya admitido si
       // el retraso supera el ancho de un cuerpo y hay espacio libre.
       const late=m.packet?.fast&&previous>.28&&span>.98
       const steps=burst||slow||previous>1.4||late?[cap,(reach+cap)/2,reach,reach*.6,0]:[reach,(reach+cap)/2,cap,reach*.6,0]
       shorten:for(const d of steps){
         for(let i=0;i<offsets.length;i++){
           const [c,s]=offsets[i]
           const u=px+(ux*c-uy*s)*d,v=py+(uy*c+ux*s)*d
           if(!clear(u,v)||world.crossing(px,py,u,v))continue
           const off=(u-x)**2+(v-y)**2
           if(off>limit||previous>1.4&&i>3){
             if(!fallback||off<fallback.off)fallback={u,v,off}
             continue
           }
           fallback=null
           p.x=u;p.y=v
           break shorten
         }
       }
       if(fallback){p.x=fallback.u;p.y=fallback.v}
       if((p.x-px)**2+(p.y-py)**2>Math.max(1,cap*cap+.00001)){
         // Antes de dar un salto, probar huecos más estrechos y, sobre
         // ruedas, un giro corto. Comprobar siempre el manillar y las ruedas.
         search:for(const turn of bike?steering:straight){
           if(bike){bike.cos=cos=Math.cos(angle+turn);bike.sin=sin=Math.sin(angle+turn)}
           for(let ring=16;ring>=1;ring--){
             const d=ring*.062
             for(const [c,s] of arc){
               const u=px+(ux*c-uy*s)*d,v=py+(uy*c+ux*s)*d
               if(!clear(u,v)||world.crossing(px,py,u,v))continue
               p.x=u;p.y=v
               angle+=turn
               break search
             }
           }
         }
         if(bike){bike.cos=Math.cos(angle);bike.sin=Math.sin(angle)}
         else if((p.x-px)**2+(p.y-py)**2>1)share(p,px,py,ux,uy,r,floor)
       }
     }
   }
   if(riding)root.rotation.z=m.bearing=angle
   else m.bearing=undefined
   m.vx=p.x-px;m.vy=p.y-py
   m.shiftX=p.x-x;m.shiftY=p.y-y
   m.drawX=p.x;m.drawY=p.y
   // Una rueda puede estar en la celda vecina. Solo se amplía el
   // índice de los ciclistas, sin incrementar las búsquedas a pie.
   const pad=bike?.5:0
   if(bike){bike.x=p.x;bike.y=p.y}
   for(let i=Math.floor(p.x-pad);i<=Math.floor(p.x+pad);i++){
     for(let j=Math.floor(p.y-pad);j<=Math.floor(p.y+pad);j++){
       insert(key(i,j),m)
     }
   }
 }
 function occupied(m,x,y,r){
   return !!(close(x,y,r,null,m)||world.vehicleAt(x,y,r))
 }
 return {begin,place,occupied,games}
}
