// Los buses no aparecen ni se borran: entre viajes quedan estacionados donde dice el motor (campo/paradero.py)
// y entran o salen del carril con una maniobra. Aquí solo se decide el dibujo de ese trayecto corto.

const LANE=6.5
const EAST=17 // en la escuela se estaciona mirando al pueblo, por donde vuelve a salir
export const slotAngle=stop=>stop===EAST?Math.PI:0

// Curva entre dos posiciones con rumbo. Sirve para orillarse, incorporarse y dar la vuelta.
export function maneuver(a,b,n=12){
 const d=Math.hypot(b.x-a.x,b.y-a.y),k=Math.max(.9,.55*d),points=[]
 const x1=a.x+k*Math.cos(a.angle),y1=a.y+k*Math.sin(a.angle)
 const x2=b.x-k*Math.cos(b.angle),y2=b.y-k*Math.sin(b.angle)
 for(let i=1;i<=n;i++){
   const t=i/n,u=1-t
   points.push([u*u*u*a.x+3*u*u*t*x1+3*u*t*t*x2+t*t*t*b.x,u*u*u*a.y+3*u*u*t*y1+3*u*t*t*y2+t*t*t*b.y])
 }
 return points
}

// Lleva la cuenta de si el bus está en su cupo o en la calle. `pose` es la posición dibujada.
export function busPilot(){
 let place=null,tick=null,lastStop=null
 return (w,trip,row,pose)=>{
   const angle=trip?(trip.back?Math.PI:0):slotAngle(row.stop)
   if(place===null||w.paused||w.jumpTo!=null||!(w.tick>=tick)||w.tick-tick>32){
     place=trip?'calle':'cupo';tick=w.tick;lastStop=row.stop
     return {points:[trip?[trip.x,LANE]:[row.x,row.y]],angle,reset:true}
   }
   if(w.tick===tick)return {points:[],angle}
   tick=w.tick
   if(trip&&place==='cupo'){
     // Arranca cuando el viaje va por delante. Mientras tanto suben los pasajeros.
     const turn=Math.cos(pose.angle)*Math.cos(angle)<0
     if(!turn&&(trip.x-pose.x)*Math.cos(angle)<1.2)return {points:[[row.x,row.y]],angle:pose.angle}
     place='calle'
     return {points:maneuver(pose,{x:trip.x,y:LANE,angle}),angle}
   }
   if(trip)return {points:[[trip.x,LANE]],angle}
   if(place==='calle'||lastStop!==row.stop){
     place='cupo'
     const heading=Math.cos(pose.angle)<0?Math.PI:0
     const end={'-22':-22,'-6':-6,'17':17}[row.stop]
     lastStop=row.stop
     return {points:[[end,LANE],...maneuver({x:end,y:LANE,angle:heading},{x:row.x,y:row.y,angle})],angle}
   }
   return {points:[[row.x,row.y]],angle}
 }
}

// El camión viene de fuera. Mientras espera su hora sigue por la carretera, más allá de la última finca.
const ROAD_SPEED=.47 // casillas por minuto: la misma marcha del viaje registrado (campo/transporte.py)
const HIDDEN=27 // minutos hasta quedar detrás del monte
export function beyond(v){
 if(v.status!=='En bodega')return v
 if(!(v.wait>=0&&v.wait<=HIDDEN))return null
 return {...v,x:v.x-ROAD_SPEED*v.wait,y:v.y}
}
