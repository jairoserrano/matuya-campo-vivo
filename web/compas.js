// Compás del dibujo. Las entregas llegan a destiempo: con el reloj lento, entre 1,7 y 3,1 s
// para el mismo minuto. Dibujar cada una en un plazo fijo deja a todo el pueblo quieto hasta la
// siguiente. Aquí se mide cuánto dura un paso y se guarda una reserva pequeña que absorbe la demora.
// Personas y vehículos comparten el mismo plazo. No cambia nada de la simulación.
const limit=(n,min,max)=>Math.max(min,Math.min(n,max))
const RESERVE=.6 // parte de una entrega que queda por dibujar cuando llega la siguiente
const OPENING=1.2 // al empezar se dibuja más despacio: aún no hay reserva
const FIRST=1000 // ms que tarda, más o menos, la primera entrega con el reloj rápido
let last=null

// Al abrir la página o volver a la pestaña no hay una entrega anterior desde la cual caminar.
// El servidor manda los últimos minutos: se empieza por ellos y el pueblo ya aparece andando.
function opening(w,step){
 if(!(step>0)||w.speed>24)return 0
 const known=new Set((w.steps||[]).map(([t])=>t))
 const want=Math.max(1,Math.round(FIRST/step))
 let n=0
 while(n<want&&known.has(w.tick-n-1))n++
 return n
}

export function tempo(w,now){
 const prev=last
 if(prev&&w.tick===prev.tick&&!w.paused&&!prev.paused&&w.jumpTo==null&&!prev.jump)return prev
 const gap=prev?w.tick-prev.tick:0,interval=prev?now-prev.time:0
 // Un paso lento puede tardar más que el margen habitual sin que se haya perdido la conexión.
 const step=w.speed>0?1000/w.speed:0
 const reset=!prev||w.paused||prev.paused||prev.jump||w.jumpTo!=null||
   !(gap>0)||gap>32||interval<0||interval>Math.max(3500,2.5*step)
 const row={tick:w.tick,time:now,speed:w.speed,paused:!!w.paused,jump:w.jumpTo!=null,reset,duration:0,from:w.tick,opening:0,beat:0,cadence:0}
 const same=prev?.beat&&prev.speed===w.speed
 // El reloj del pueblo no va más rápido que su velocidad. Es el piso de lo que dura un paso.
 row.beat=same?prev.beat:step
 row.cadence=same?prev.cadence:0
 if(reset){
   if(!row.paused&&!row.jump&&(!prev||gap>0)){
     row.opening=opening(w,step)
     row.from=w.tick-row.opening
     row.duration=row.opening*row.beat*OPENING
   }
 }else{
   // Quien abre la página llega a mitad de un minuto: la primera espera es un pedazo, y al cambiar
   // la velocidad mezcla las dos. Sirve para saber que el motor va atrasado, nunca adelantado.
   const seen=interval/gap,steady=same&&!prev.reset
   row.beat=Math.max(step,steady?prev.beat*.68+seen*.32:seen)
   row.cadence=steady&&prev.cadence?prev.cadence*.68+interval*.32:Math.max(interval,gap*row.beat)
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
