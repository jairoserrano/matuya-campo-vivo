// Quien entra a una casa o sube a un bus termina de caminar hasta la puerta antes de dejar de verse.
// Quien sale aparece en la puerta y camina hasta su primer lugar en la calle. El motor ya lo tiene
// adentro o afuera: este tramo es solo del dibujo y dura menos de dos segundos.

const LONGEST=11 // más lejos no es una entrada: es un salto del reloj
export const SCHOOL_DOOR=[17,9.6]
export const homeDoor=h=>[h.x,h.y-.95] // la fachada de cada casa mira al sur

// from: posición dibujada. stops: lo que faltaba por recorrer. door: a dónde entra.
export function farewell(from,stops,door,space,now,duration){
 if(!duration||!space)return null
 const path=[[0,from[0],from[1]]]
 for(const [x,y] of stops){
   const last=path.at(-1),goal=space.point(path.length,x,y,last)
   if(goal&&Math.hypot(goal[1]-last[1],goal[2]-last[2])>.02&&!space.append(path,goal))return null
 }
 const last=path.at(-1),goal=door&&space.point(path.length,door[0],door[1],last)
 if(goal&&Math.hypot(goal[1]-last[1],goal[2]-last[2])>.02)space.append(path,goal)
 const lengths=[0]
 for(let i=1;i<path.length;i++)lengths.push(lengths[i-1]+Math.hypot(path[i][1]-path[i-1][1],path[i][2]-path[i-1][2]))
 const total=lengths.at(-1)
 if(total<.05||total>LONGEST)return null
 return {path,lengths,total,start:now,ms:Math.max(160,Math.min(total*420,duration*1.15,1900))}
}

// Lo contrario: de la puerta al primer lugar. Termina antes de la entrega siguiente, que sigue desde ahí.
export function arrival(door,to,space,now,duration){
 const start=space?.point(0,door[0],door[1])
 const r=start&&farewell([start[1],start[2]],[to],null,space,now,duration)
 if(r)r.ms=Math.min(r.ms,duration*.9)
 return r||null
}

// Avanza a la persona por ese tramo. Devuelve false cuando ya cruzó la puerta.
export function cross(m,r,now,dt,floor,stopped){
 const u=(now-r.start)/r.ms
 if(stopped||u>=1)return false
 const d=Math.max(0,u)*r.total
 let i=1
 while(i<r.path.length-1&&r.lengths[i]<d)i++
 const a=r.path[i-1],b=r.path[i],span=r.lengths[i]-r.lengths[i-1]
 const t=span?Math.min(1,(d-r.lengths[i-1])/span):1
 const pos=m.root.position,x=a[1]+(b[1]-a[1])*t,y=a[2]+(b[2]-a[2])*t
 m.vx=x-(r.x??a[1]);m.vy=y-(r.y??a[2])
 r.x=pos.x=x;r.y=pos.y=y;pos.z=floor.height(x,y)
 if(span){
   const gap=Math.atan2(b[1]-a[1],a[2]-b[2])-m.root.rotation.z
   m.root.rotation.z+=Math.atan2(Math.sin(gap),Math.cos(gap))*(1-Math.exp(-dt/60))
 }
 m.moving=true
 return true
}
