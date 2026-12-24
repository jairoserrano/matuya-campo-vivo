// Medidas de la escena de calle. Las coordenadas de BESA, su reloj y la escala
// regional de percepción (111 m por unidad) son independientes de este dibujo.
export const metresPerUnit=3.2
export const units=metres=>metres/metresPerUnit
// El ancho de los huecos se mide entre jambas y la altura desde el
// pavimento terminado, sin contar el dintel.
export const doorSize=Object.freeze({
 width:units(1),height:units(2.12),handle:units(1.02),workWidth:units(1.12)
})
export const wheelbarrow=Object.freeze({
 radius:units(.185),halfGrip:units(.238),gripReach:.137,gripHeight:.533,axle:.463,reach:.49,restHeight:.232
})
// Del centro de la res al puesto del cuidador y del flanco al balde.
// Las cuatro tetillas y la postura comparten la misma referencia del suelo.
export const milking=Object.freeze({
 distance:units(.72),back:units(.42),side:units(.176),
 halfGrip:units(.069),height:units(.48),ground:.01
})
export const observer=Object.freeze({
 radius:units(.32),body:units(1.76),eye:units(1.60),
 // La coronilla y los ojos bajan juntos. El ancho al pasar no cambia.
 // Al sentarse los ojos quedan a esta altura sobre el asiento.
 seated:units(.78),
 bend:units(.60),lowWalk:units(1.18),lowRun:units(2.12),
 // Velocidades de exploración del visitante en A pie, por segundo real.
 walk:units(2.4),run:units(5.6),gravity:units(9.80665),jump:units(.39)
})
// Solo el visitante. La tecla de carrera también alarga la zancada
// en cuclillas sin modificar la altura ni el radio de colisión.
export function visitorSpeed(low,running){
 if(low)return running?observer.lowRun:observer.lowWalk
 return running?observer.run:observer.walk
}
// Se conserva la variedad por edad y constitución. Los retratos usan el
// encuadre original. En la calle la suela y la coronilla distan cerca de 1
// en coordenadas locales del esqueleto, antes de aplicar estas dimensiones.
export function stature(scale){
 scale.x*=.452
 scale.y*=.527
 scale.z*=units(1.71)
 return scale
}
export const cycleScale=kind=>kind==='Moto'?.56:.504
export function cycleBody(kind){
 const s=cycleScale(kind)
 return {a:.22*s,b:.58*s,top:.72*s}
}
export const roads=Object.freeze({
 path:units(1.35),farm:units(2.9),rural:units(3.84),
 street:units(3.2),main:units(5.25)
})
// Centro y semiejes de las líneas pintadas, antes del borde y la rampa.
export const court=Object.freeze({x:-13,y:-16,a:2.62,b:1.45})
export const ballRadius=units(.109)
export const takeoff=Math.sqrt(2*observer.gravity*observer.jump)
export const walkCycle=.83
// Alturas en el sistema local del cuadro. Solo se regula el sillín,
// como en una bicicleta con tija. El manillar y los ejes son fijos.
export const cycleSize=Object.freeze({
 wheel:.19,crank:.09,pedal:.088,grip:.163,handle:-.246,bar:.678,
 peg:.166,pegY:-.083,pegZ:.183,seat:.575
})
// Segundo puesto de la mototaxi, en el mismo sistema del cuadro. El
// origen sigue siendo el del conductor. No se desplaza el vehículo.
export const passengerSeat=Object.freeze({
 y:.276,peg:.191,pegY:.173,pegZ:.259,grip:.181,handY:.165,handZ:.616
})
export function hipOnBike(kind,height){
 return kind==='Moto'?cycleSize.seat:Math.min(cycleSize.seat,.109+.479*height/cycleScale(kind))
}
// Vuelos de la pelota y pequeños saltos en segundos del visor.
// La altura y la duración proceden de la misma aceleración que A pie.
export const flightTime=peak=>Math.sqrt(8*peak/observer.gravity)
export const arcHeight=(u,peak)=>4*peak*u*(1-u)

// Resolver primero todas las colisiones en cotas absolutas. Comparar
// (z + salto) − z con salto interrumpiría el impulso por redondeo de coma
// flotante al despegar desde una acera o desde terreno bajo la cota cero.
export function fall(height,vz,seconds,ground,x,y,vertical,stature=observer.body){
 const next=ground+height+vz*seconds-.5*observer.gravity*seconds*seconds
 const end=vertical(x,y,ground+height,next,ground,stature)
 return {
   height:end-ground,
   grounded:end>next||end===ground,
   vz:end!==next||end===ground?0:vz-observer.gravity*seconds
 }
}
