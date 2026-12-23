import {tempo} from './compas.js'
// El servidor es la autoridad sobre la distancia recorrida. Al adelantar el
// reloj se conservan los vértices intermedios, aunque lleguen en un solo lote.
export function roadMotion(){
 const queue=[]
 const pose={x:0,y:0,angle:0}
 let tick,time,last,rate=0,distance=0,steer=0
 function set(w,points,angle,reset=false){
   const target=points.at(-1)
   if(!target)return
   const now=performance.now()
   const {duration}=tempo(w,now)
   if(!last||reset||w.paused||w.jumpTo!=null||!Number.isFinite(w.tick)||tick>w.tick||w.tick-tick>32){
     queue.length=0
     distance=steer=0
     pose.x=target[0];pose.y=target[1];pose.angle=angle
   }else if(tick===w.tick)return
   else{
     for(const next of points){
       const a=queue.at(-1)||[pose.x,pose.y]
       if(a[0]===next[0]&&a[1]===next[1])continue
       const b=queue.at(-2)||[pose.x,pose.y]
       // Solo comprimir tramos rectos del mismo sentido. Nunca una esquina.
       if(queue.length&&((b[0]===a[0]&&a[0]===next[0]&&(a[1]-b[1])*(next[1]-a[1])>0)||
          (b[1]===a[1]&&a[1]===next[1]&&(a[0]-b[0])*(next[0]-a[0])>0)))queue.pop()
       queue.push(next)
     }
     let x=pose.x,y=pose.y,d=0
     for(const [u,v] of queue){d+=Math.hypot(x-u,y-v);x=u;y=v}
     // El mismo plazo que las personas: quien sube y el bus llegan a la vez.
     rate=d/Math.max(120,duration||Math.min(1150,now-time))
   }
   last=target;time=now;tick=w.tick
 }
 function frame(dt){
   distance=0
   if(dt>0&&steer){
     steer*=Math.exp(-dt/92)
     if(Math.abs(steer)<.0005)steer=0
   }
   if(!queue.length||dt<=0)return pose
   const [x,y]=queue[0],dx=x-pose.x,dy=y-pose.y
   const dist=Math.hypot(dx,dy)
   const turn=Math.atan2(dy,dx)-pose.angle
   const delta=Math.atan2(Math.sin(turn),Math.cos(turn))
   const rotation=Math.min(Math.abs(delta),dt*.024)
   if(rotation>.001)steer=Math.sign(delta)*Math.min(.15,Math.abs(delta)*.46)
   pose.angle+=Math.sign(delta)*rotation
   if(Math.abs(delta)-rotation>.05)return pose
   // Al comprimir el día puede haber más avance por segundo que cuadros.
   // Mantener una esquina por cuadro y limitar la recuperación tras una pausa.
   const reach=rate*Math.min(dt,Math.max(67,.98/(rate||1)))
   distance=dist<=reach+.00001?dist:reach
   if(dist<=reach+.00001){
     pose.x=x;pose.y=y;queue.shift()
   }else if(dist){
     pose.x+=dx*reach/dist;pose.y+=dy*reach/dist
   }
   return pose
 }
 // Los saltos de archivo, reinicios y cambios de vehículo no son rodadura.
 return {set,frame,pose,get idle(){return !queue.length},get last(){return last},get distance(){return distance},get steer(){return steer}}
}

// Camino de la bodega a la plaza de campo/transporte.py. La vía vertical
// evita la diagonal que atraviesa las casas cuando llegan varios minutos juntos.
export function freightTurns(previous,x,y){
 const p=[]
 if(previous&&previous[0]!==x&&previous[1]!==y){
   if(previous[0]!==-9.5)p.push([-9.5,previous[1]])
   if(x!==-9.5)p.push([-9.5,y])
 }
 p.push([x,y])
 return p
}

// En el despacho clásico el motor retira del tránsito a quien espera
// auxilio (indoors). Su alerta lo sitúa en la vía hasta cerrar el caso.
// No destapar viviendas, pasajeros ni personas trasladadas al puesto.
export function roadsideAlert(person,traffic){
 if(!person.indoors||person.action!=='Esperando auxilio'||!person.uid)return
 return traffic?.alerts?.find(a=>a.uid===person.uid&&a.x===person.x&&a.y===person.y)
}

export function ambulanceRoute(alert){
 const trip=alert.ambulance
 if(!alert.medic||!trip||!['access','driving','parked'].includes(trip.phase)||!Array.isArray(trip.route))return null
 const i=trip.index
 if(!Number.isInteger(i)||i<0||i>=trip.route.length||trip.route.length<2)return null
 // Una grabación antigua o incompleta no autoriza a trazar diagonales.
 for(let j=0;j<trip.route.length;j++){
   const p=trip.route[j],prev=trip.route[j-1]
   if(!Array.isArray(p)||!Number.isFinite(p[0])||!Number.isFinite(p[1]))return null
   if(prev&&(Math.abs(p[0]-prev[0])+Math.abs(p[1]-prev[1])!==.5||
      p[0]!==prev[0]&&p[1]!==prev[1]))return null
 }
 const a=trip.route[Math.max(0,i-1)],b=trip.route[i||1]
 return {points:trip.route,index:i,angle:Math.atan2(b[1]-a[1],b[0]-a[0])}
}

// Un mismo centro para las líneas pintadas y el vehículo. Los cuatro
// espacios por parada conservan su índice. En los extremos se aparca en
// paralelo, en el borde de la calzada y sin tapar el cruce de la calle 22.
export const bays=[-22,-6,17].flatMap(stop=>
 [-1.5,-.5,.5,1.5].map(i=>({
   x:stop+(stop===-6?.62:.84)*i+(stop===-22?.58*Math.sign(i):0),
   y:stop===-6?5.25:stop===-22?5.96:5.91,turn:stop!==-6
 }))
)

// El pie de la señal de cada parada ocupa el mismo punto en el dibujo
// y en las pruebas de paso. La placa está por encima del manillar.
export const parkingPosts=bays.filter((_,i)=>i%4===0).map(({x,y,turn})=>({
 name:'Señal de parqueo',x:x-(turn?.42:.31)-.07,y,a:.025,b:.025,top:1.285
}))

// Mantener el ancho útil de la vía, incluyendo los extremos de cada tramo.
export function inLane(x,y,a,b,vehiclesOnly=false){
 const u=Math.abs(x),v=Math.abs(y)
 // Los camiones giran en la intersección y al salir de la descarga.
 if(y>5&&y<8&&x>-11&&x<-4||v<1.6&&Math.abs(x+9.5)<1.6){
   for(const [cx,cy] of [[-9.5,0],[-9.5,6.5],[-8.4,6.5],[-6,6.5]]){
     if(Math.max(0,Math.abs(x-cx)-a)**2+Math.max(0,Math.abs(y-cy)-b)**2<.78**2)return true
   }
 }
 if(u<a+.34||v<b+.36)return true
 if(Math.abs(u-22)<a+.34&&v<28+b+.62)return true
 // El barrido de la esquina llega más lejos que la banda recta.
 const avenueOpen=y>=-13-b-.62&&y<=7+b+.62
 for(const avenue of [0,9.5,22]){
   if(avenue===9.5&&!avenueOpen)continue
   const dx=Math.max(0,Math.abs(u-avenue)-a)
   if(dx>=.68)continue
   const row=avenue===9.5?Math.min(v,Math.abs(v-3.5),Math.abs(v-6.5)):
     Math.min(v,Math.abs(v-3.5),Math.abs(v-6.5),Math.abs(v-20.5),Math.abs(y-17.5),Math.abs(y-14.5))
   if(dx*dx+Math.max(0,row-b)**2<.68**2)return true
 }
 if(Math.abs(u-9.5)<a+.34&&(vehiclesOnly?avenueOpen:v<28+b))return true
 if(u<=28+a&&(Math.abs(v-6.5)<b+.38||Math.abs(v-3.5)<b+.34))return true
 if(u>22+a+.62)return false
 if(Math.abs(v-20.5)<b+.34||Math.abs(y-17.5)<b+.34||Math.abs(y-14.5)<b+.34)return true
 return !vehiclesOnly&&(Math.abs(y+23.5)<b+.34||Math.abs(y+13)<b+.34||Math.abs(y+9)<b+.34)
}
