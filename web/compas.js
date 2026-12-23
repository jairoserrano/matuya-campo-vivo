// Compás del dibujo. Las entregas llegan a destiempo: con el reloj lento, entre 1,7 y 3,1 s
// para el mismo minuto. Dibujar cada una en un plazo fijo deja a todo el pueblo quieto hasta la
// siguiente. Aquí se mide cuánto dura un paso y se guarda una reserva pequeña que absorbe la demora.
// Personas y vehículos comparten el mismo plazo. No cambia nada de la simulación.
const limit=(n,min,max)=>Math.max(min,Math.min(n,max))
const RESERVE=.6 // parte de una entrega que queda por dibujar cuando llega la siguiente
let last=null

export function tempo(w,now){
 const prev=last
 if(prev&&w.tick===prev.tick&&!w.paused&&!prev.paused&&w.jumpTo==null&&!prev.jump)return prev
 const gap=prev?w.tick-prev.tick:0,interval=prev?now-prev.time:0
 // Un paso lento puede tardar más que el margen habitual sin que se haya perdido la conexión.
 const step=w.speed>0?1000/w.speed:0
 const reset=!prev||w.paused||prev.paused||prev.jump||w.jumpTo!=null||
   !(gap>0)||gap>32||interval<0||interval>Math.max(3500,2.5*step)
 const row={tick:w.tick,time:now,speed:w.speed,paused:!!w.paused,jump:w.jumpTo!=null,reset,duration:0,from:w.tick,beat:0,cadence:0}
 if(!reset){
   const same=prev.beat&&prev.speed===w.speed
   row.beat=same?prev.beat*.68+interval/gap*.32:interval/gap
   row.cadence=same?prev.cadence*.68+interval*.32:interval
   // Lo que aún no se había dibujado de la entrega anterior.
   const drawn=prev.duration?limit((now-prev.time)/prev.duration,0,1):1
   const behind=(prev.tick-prev.from)*(1-drawn)
   row.from=prev.tick-behind
   // Un poco más despacio mientras falta reserva, un poco más deprisa si sobra.
   const pace=limit(1+.1*(1-behind*row.beat/(RESERVE*row.cadence)),.8,1.1)
   row.duration=limit((gap+behind)*row.beat*pace,100,Math.max(2600,4*step))
 }
 return last=row
}
