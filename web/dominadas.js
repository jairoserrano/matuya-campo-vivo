// Una vuelta comprende dos vuelos y dos apoyos. Las posiciones del pie se
// expresan en el marco de la figura, el vuelo y el radio en metros de calle.
import {units,flightTime} from './medidas.js'

export const maxStride=.174
// Una pelota de talla adulta también necesita separación de la espinilla
// cuando el calzado es corto. Apoyar más cerca de la punta en esos casos.
export const bootForward=scale=>Math.max(.102,units(.104)/scale.y)
export const lateral=.061
export const lift=.068
// Empeine en el momento del toque, con la punta ligeramente elevada.
export const contactHeight=lift+.0124
export const reach=stride=>.222+.02*stride
export const peak=n=>units(.35+.034*(n%5))
export const interval=n=>flightTime(peak(n))
const smooth=t=>t*t*(3-2*t)
const air=(from,to,u,d0,d1)=>from+(to-from)*smooth(u)+u*(1-u)*(d0*(1-u)-d1*u)

// t=0 es el instante del toque. En el apoyo el pie avanza respecto a
// la cadera en sentido opuesto al desplazamiento real del caminante.
// Los dos periodos de apoyo se solapan para que siempre haya pie firme.
export function jugglingFoot(out,t,stride){
 const a=.18,b=.72,speed=4*stride
 const level=lift-.043
 let y,z,pitch
 if(t<a){
   const u=t/a,k=1-smooth(u)
   y=air(-reach(stride),speed*(a-.45),u,0,speed*a)
   z=.043+level*k+.36*u*(1-u)**4
   pitch=-.207*k-.32*u*(1-u)**3
 }else if(t<b){
   y=speed*(t-.45);z=.043;pitch=0
 }else{
   const u=(t-b)/(1-b),k=smooth(u)
   y=air(speed*(b-.45),-reach(stride),u,speed*(1-b),0)
   const toe=Math.sin(Math.PI*u)**2
   // Preparar el empeine antes del impacto y acompañar el balón durante
   // el despegue. La planta contraria sigue apoyada hasta cambiar de pie.
   pitch=.16*toe-.207*k+1.17*(1-u)*u**5
   z=.043+level*k+(.018+stride*.23)*toe-.25*(1-u)*u**5
 }
 out.y=y;out.z=z;out.pitch=pitch
 return out
}
