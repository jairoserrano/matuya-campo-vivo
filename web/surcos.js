// Tramos visuales en las coordenadas XY del visor. El trabajo se realiza
// junto a una fila. La anchura para el cuerpo vale en el lindero y frente
// a un muro. Las hojas de un arrozal sí pueden rozar las piernas.
import {observer} from './medidas.js'

const margin=observer.radius+.035
const minLength=.18
export const noLanes=Object.freeze([])

// Conservar solo el intervalo conectado al ancla. Aplicar también la
// separación a todo el desplazamiento lateral para entrar al surco.
function limit(segment,lo,hi){
 if(hi<segment.y)segment.y0=Math.max(segment.y0,hi)
 else if(lo>segment.y)segment.y1=Math.min(segment.y1,lo)
 else return false
 return segment.y1-segment.y0>=minLength
}
function clip(segment,ax,inner,buildings){
 const left=Math.min(ax,segment.x)-margin,right=Math.max(ax,segment.x)+margin
 for(const b of buildings){
   const w=b.halfWidth??.62,h=b.halfDepth??.5
   if(left<=b.x+w&&right>=b.x-w&&!limit(segment,b.y-h-margin,b.y+h+margin))return false
   if(left<=b.workX+.35&&right>=b.workX-.35&&
      !limit(segment,b.workY-.32-margin,b.workY+.32+margin))return false
 }
 // Intersección de cada arista con la franja barrida. Sirve también en
 // las zonas cóncavas del mapa inicial y en linderos no paralelos a Y.
 for(let i=0;i<inner.length;i++){
   const a=inner[i],b=inner[(i+1)%inner.length]
   const p=a.x<=b.x?a:b,q=p===a?b:a
   if(q.x<left||p.x>right)continue
   const slope=q.x===p.x?0:(q.y-p.y)/(q.x-p.x)
   const y0=p.y+Math.max(0,left-p.x)*slope,y1=q.y-Math.max(0,q.x-right)*slope
   if(!limit(segment,Math.min(y0,y1)-margin,Math.max(y0,y1)+margin))return false
 }
 return true
}

// x = eje de paso. y = proyección de la posición confirmada, y0/y1 =
// extremos. El signo de side apunta a la hilera por el eje X. gap es la
// distancia lateral mínima al eje de una raíz, en unidades del visor.
export function laneOptions(bed,buildings,phase,ax,ay,radius,identity){
 const {inner,rows,dx,dy}=bed,options=[]
 const reach=radius*radius,cap=Math.min(.5,dy*.6)
 const preferred=identity%2?1:-1
 for(let i=0;i<rows.length;i++){
   const row=rows[i]
   if(!row.runs.length)continue
   for(const side of [-1,1]){
     const other=rows[i-side]
     const edge=side<0?row.max:row.min
     const space=other?.runs.length?(side<0?other.min-edge:edge-other.max):dx
     // En plátano hay más de tres metros entre filas. El eje central
     // quedaría fuera del alcance de las manos. Usar sus dos flancos.
     const gap=Math.min(.22,space*.5),x=edge-side*gap
     const distance=reach-(x-ax)**2
     if(gap<=0||distance<=0)continue
     const d=Math.sqrt(distance)
     for(const run of row.runs){
       if(ay<run.start-cap||ay>run.end+cap)continue
       const y0=Math.max(ay-d,run.start-cap),y1=Math.min(ay+d,run.end+cap)
       if(y1-y0<minLength)continue
       const segment={x,y:ay,y0,y1,side,phase,gap}
       if(!clip(segment,ax,inner,buildings))continue
       // Dos hileras estrechas comparten el mismo paso. Preferir el
       // lado con más recorrido y resolver empates sin azar por cuadro.
       const k=options.findIndex(t=>Math.abs(t.x-x)<1e-6)
       if(k<0)options.push(segment)
       else{
         const old=options[k]
         const gain=segment.y1-segment.y0-(old.y1-old.y0)
         if(gain>1e-6||Math.abs(gain)<=1e-6&&side===preferred)options[k]=segment
       }
     }
   }
 }
 if(!options.length)return noLanes
 options.sort((a,b)=>Math.abs(a.x-ax)-Math.abs(b.x-ax)||a.x-b.x)
 if(options.length>5)options.length=5
 for(const option of options)Object.freeze(option)
 return Object.freeze(options)
}
