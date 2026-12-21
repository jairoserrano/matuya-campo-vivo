// La plaza se dibuja a 3,2 metros por unidad. El reloj es el de animación
// del visor, no el de las jornadas BESA. Las cotas se miden desde z = 0.
import {observer,units} from './medidas.js'

const {gravity}=observer
function jet(count,start,height,peak,drop,water,width){
 const vz=Math.sqrt(2*gravity*(peak-height))
 const time=(vz+Math.sqrt(2*gravity*(peak-water)))/gravity
 const vr=(drop-start)/time
 return {count,start,height,drop,water,width,vz,vr,time}
}

// Cada grupo comparte la boquilla, el punto de caída y el centro de las ondas.
export const falls=jet(10,.64,1.294,1.383,1.22,.4115,units(.044))
export const plume=jet(5,.034,1.299,1.742,.251,1.2625,units(.029))

export function pointOnJet(jet,fraction){
 const {start,height,vz,vr,width,time}=jet
 const t=fraction*time,up=vz-gravity*t
 // Con caudal constante, la sección se estrecha al ganar velocidad.
 const v=Math.hypot(vr,up),r=width*Math.sqrt(Math.hypot(vr,vz)/v)
 return {radius:start+vr*t,z:height+vz*t-gravity*t*t/2,up,velocity:v,r}
}

// Se conservan los cilindros de la fuente original, incluso en el mapa
// general y en las repeticiones. La textura, las gotas y los adornos no
// reservan celdas ni modifican las rutas o la altura del pavimento.
export function fountainSpace(physics){
 for(const [r,z,h] of [[2.08,.025,.067],[1.67,.21,.34],[1.48,.394,.035],
                       [.22,.78,.8],[.79,1.16,.14],[.72,1.24,.045]])
   physics.piece('Fuente',0,0,r,r,z-h/2,z+h/2,0,true)
}
