// Quien empuja una carretilla la lleva por delante: la rueda va marcando el camino y el cuerpo la sigue.
// Solo es dibujo. La posición de la persona sigue siendo la que entrega el motor.
import {wheelbarrow} from './medidas.js'
import {occupation} from './ocupaciones.js'

export const REACH=wheelbarrow.reach // de los pies de la persona al frente de la carretilla
const PAUSE=new Set(['reposo','mesa','vaso','aseo']) // descansar, comer, beber o asearse
const LONGEST=30 // minutos que se espera a que retome el mismo encargo
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))

// Qué carga lleva cada quien y desde cuándo. El dibujo va algo por detrás de la última entrega:
// la carretilla aparece y se va cuando el cuerpo llega a ese minuto, no cuando cambia el rótulo.
// Si la persona se detiene a comer o a descansar sin haber entregado, el encargo sigue pendiente en
// el motor y la carretilla se queda parada a su lado en vez de borrarse.
export function carriers(){
 const trips=new Map()
 function read(uid,action,done,tick){
   let trip=trips.get(uid)
   if(trip&&(tick<trip.to||tick-trip.to>LONGEST)){trips.delete(uid);trip=null}
   if(action?.startsWith('Llevando ')){
     const item=action.split(' ')[1]
     if(!trip||trip.item!==item||trip.done&&!done)trips.set(uid,trip={item,from:tick})
     trip.to=tick;trip.done=done;trip.now='carga'
   }else if(trip)trip.now=!trip.done&&PAUSE.has(occupation(action))?'pausa':'fin'
 }
 // cursor: minuto que se está dibujando de esa persona.
 function state(uid,cursor){
   const trip=trips.get(uid)
   if(!trip||cursor<trip.from)return null
   if(trip.now==='carga'||cursor<trip.to)return 'empuja'
   return trip.now==='pausa'?'parada':null
 }
 return {read,state,item:uid=>trips.get(uid)?.item,clear:()=>trips.clear(),get size(){return trips.size}}
}

// Punto del camino por el que pasará la rueda. Si el camino conocido se acaba, sigue recto.
export function ahead(m,reach){
 const path=m.path||m.interrupted
 if(!path)return null
 let {x,y}=m.root.position,left=reach,dx=0,dy=0
 for(let i=Math.max(1,m.segment);i<path.length;i++){
   const p=path[i],q=path[i-1]
   if(p.length===1)break
   // La dirección sale del tramo entero: a un milímetro del vértice sería ruido.
   if(q.length>1&&(p[1]!==q[1]||p[2]!==q[2])){
     const l=Math.hypot(p[1]-q[1],p[2]-q[2])
     dx=(p[1]-q[1])/l;dy=(p[2]-q[2])/l
   }
   const d=Math.hypot(p[1]-x,p[2]-y)
   if(d>=left)return {x:x+(p[1]-x)*left/d,y:y+(p[2]-y)*left/d}
   left-=d;x=p[1];y=p[2]
 }
 return dx||dy?{x:x+dx*left,y:y+dy*left}:null
}

// Ángulo libre más cercano al del camino. Entre dos salidas parecidas se queda con la que ya
// había elegido: decidir de nuevo en cada cuadro hacía cabecear a la persona.
function clear(want,chosen,x,y,free){
 if(free(x,y,want))return want
 let best=want,score=Infinity
 for(let k=-1.95;k<2;k+=.13){
   const cost=Math.abs(k)+(chosen==null?0:.8*Math.abs(wrap(want+k-chosen)))
   if(cost<score&&free(x,y,want+k)){score=cost;best=want+k}
 }
 return best
}

export function steer(state,x,y,goal,free,dt,facing=0){
 const fresh=state.angle==null
 if(fresh){state.angle=facing;state.x=x;state.y=y}
 const moved=Math.hypot(x-state.x,y-state.y)
 state.x=x;state.y=y
 if(!goal||!(dt>0)&&!fresh||goal.x===x&&goal.y===y)return state.angle
 const want=state.want=clear(Math.atan2(goal.x-x,y-goal.y),state.want,x,y,free)
 if(fresh)return state.angle=want
 let turn=wrap(want-state.angle)
 // Si por el lado corto la rueda barrería una pared, dar la vuelta por el otro. El sentido
 // se decide una vez y se conserva hasta terminar el giro.
 if(Math.abs(turn)<.6)state.way=0
 else{
   if(!state.way){
     const other=turn-Math.sign(turn)*2*Math.PI
     state.way=free(x,y,state.angle+turn*.5)||!free(x,y,state.angle+other*.5)?Math.sign(turn):Math.sign(other)
   }
   if(turn*state.way<0){
     const round=turn+state.way*2*Math.PI
     if(Math.abs(round)<4.4)turn=round
     else state.way=0
   }
 }
 // Con peso delante se gira poco a poco: una parte por tiempo y otra por lo que se avanza.
 const limit=dt*.0042+moved*3.4
 state.angle=wrap(state.angle+Math.max(-limit,Math.min(limit,turn*(1-Math.exp(-dt/170-moved/.22)))))
 return state.angle
}
