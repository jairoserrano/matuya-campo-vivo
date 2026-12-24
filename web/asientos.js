// Dónde se sienta quien descansa afuera: una banca cercana, el borde de un jardín o el pasto junto a la vía.
// Nunca en mitad de la calle. Solo cambia el dibujo: el motor conserva la posición y la hora de cada persona.

// Bancas del parque y de la escuela. territory.js las dibuja con estos mismos datos.
export const parkBenches=[-5,5].flatMap(x=>[-3.12,3.12].map(y=>({x,y:Math.sign(y)*2.34,side:Math.sign(y),width:1.6,column:null})))
export const schoolBenches=[-1,1].map(dx=>({x:17+dx,y:9,side:1,width:1.35,column:-dx*.277}))
const SEAT=.146 // altura de los listones sobre su suelo
const REACH=2.5 // hasta dónde camina a sentarse, igual que para llegar a una fila
const GAP=.52 // espacio entre dos personas sentadas
const VISIT='visita' // quien recorre el pueblo a pie ocupa un puesto como cualquiera

// Quien está herido espera donde cayó.
const hurt=new Set(['Recuperándose de una caída','Esperando auxilio','Esperando traslado','Inconsciente','Trasladado al puesto de salud'])
const tired=new Set(['Descansando','Recuperándose','Descanso voluntario','Pausa fisiológica','Siesta','En reposo'])
// Con tiempo libre se usa una banca o el jardín si están al lado; si no, se sigue de pie.
const calm=new Set(['Tiempo libre','Libre','En espera'])

const garden=(x,y,m=0)=>Math.abs(Math.abs(x)-5)<2.63-m&&Math.abs(Math.abs(y)-3.12)<1.57-m
const flowers=(x,y)=>Math.abs(Math.abs(Math.abs(x)-5)-1.71)<.98&&Math.abs(Math.abs(y)-4.07)<.5
const square=(x,y)=>Math.abs(x)<8.75&&Math.abs(y)<6

export function seats({streets=[],town,floor,routes,space}){
 const held=new Map()
 const benches=town?[...parkBenches,...schoolBenches]:[]
 const near=(x,y)=>streets.filter(s=>Math.abs(x-s.x)<s.a+REACH+1&&Math.abs(y-s.y)<s.b+REACH+1)
 const inside=(list,x,y,m)=>list.some(s=>Math.abs(x-s.x)<s.a+m&&Math.abs(y-s.y)<s.b+m)
 const taken=(uid,x,y)=>{
   for(const [other,p] of held)if(other!==uid&&p.seat&&Math.hypot(p.seat.sitX-x,p.seat.sitY-y)<GAP)return true
   return false
 }
 function reachable(x,y,u,v){
   const goal=space.point(1,u,v)
   const path=[[0,x,y]]
   if(!goal||Math.hypot(goal[1]-u,goal[2]-v)>.04||!space.append(path,goal))return false
   // Un sitio al otro lado de una cerca no está cerca.
   let length=0
   for(let i=1;i<path.length;i++)length+=Math.hypot(path[i][1]-path[i-1][1],path[i][2]-path[i-1][2])
   return length<=1.5*Math.hypot(u-x,v-y)+.4
 }
 const places=b=>b.column===null?[-.53,0,.53]:[-Math.sign(b.column)*.34]
 const front=(b,u)=>[.3,.36,.42,.5,.6].find(k=>!routes.blocked(u,b.y-b.side*k))
 function bench(uid,x,y){
   let best=null
   for(const b of benches){
     if(Math.hypot(b.x-x,b.y-y)>REACH+.6)continue
     for(const dx of places(b)){
       const u=b.x+dx,d=Math.hypot(u-x,b.y-y)
       if(d>REACH||best&&d>=best.d||taken(uid,u,b.y))continue
       const step=front(b,u)
       if(!step)continue
       const v=b.y-b.side*step
       if(!reachable(x,y,u,v))continue
       best={d,x:u,y:v,sitX:u,sitY:b.y-b.side*.018,yaw:b.side>0?0:Math.PI,height:SEAT}
     }
   }
   return best
 }
 // El borde del jardín, de frente a la plaza y con los pies hacia el adoquín.
 function edge(uid,x,y){
   if(!town||!square(x,y))return null
   let best=null
   for(const cx of [-5,5])for(const cy of [-3.12,3.12]){
     for(const [u,v,yaw] of [
       [Math.max(cx-2.3,Math.min(cx+2.3,x)),cy-1.5,0],[Math.max(cx-2.3,Math.min(cx+2.3,x)),cy+1.5,Math.PI],
       [cx-2.56,Math.max(cy-1.2,Math.min(cy+1.2,y)),-Math.PI/2],[cx+2.56,Math.max(cy-1.2,Math.min(cy+1.2,y)),Math.PI/2]]){
       for(const slide of [0,.6,-.6,1.2,-1.2]){
         const p=u+(yaw===0||yaw===Math.PI?slide:0),q=v+(yaw===0||yaw===Math.PI?0:slide)
         if(Math.abs(p-cx)>2.57||Math.abs(q-cy)>1.51)continue
         const d=Math.hypot(p-x,q-y)
         if(d>REACH||best&&d>=best.d||taken(uid,p,q)||routes.blocked(p,q)||!reachable(x,y,p,q))continue
         best={d,x:p,y:q,sitX:p,sitY:q,yaw,height:0}
       }
     }
   }
   return best
 }
 function grass(uid,x,y,list){
   for(let r=.3;r<=REACH;r+=.2)for(let i=0;i<20;i++){
     const a=i*2.39996,c=Math.cos(a),s=Math.sin(a),u=x+r*c,v=y+r*s
     const park=garden(u,v,.2)
     if(!(park?!flowers(u,v):floor.grass(u,v)&&!(town&&square(u,v))))continue
     // Fuera del parque los pies tampoco quedan en la calzada.
     if(!park&&(inside(list,u,v,.08)||inside(list,u-.32*c,v-.32*s,0)))continue
     if(taken(uid,u,v)||routes.blocked(u,v)||!reachable(x,y,u,v))continue
     return {x:u,y:v,sitX:u,sitY:v,yaw:Math.atan2(-c,s),height:0}
   }
   return null
 }
 // Devuelve el asiento, null si puede sentarse donde está, o 'pie' si está en la calle y no hay dónde.
 function find(f,uid,pause){
   const {x,y}=f,rest=pause||tired.has(f.action)
   if(f.indoors||f.absent||f.riding||f.waitingSince!=null||hurt.has(f.action)||!(rest||calm.has(f.action))||!Number.isFinite(x)){
     held.delete(uid)
     return null
   }
   const prior=held.get(uid)
   if(prior&&prior.x===x&&prior.y===y&&(prior.seat?!routes.blocked(prior.seat.x,prior.seat.y):prior.revision===routes.revision))return prior.result
   const list=near(x,y)
   const street=inside(list,x,y,.08)||town&&square(x,y)&&!garden(x,y)
   let seat=bench(uid,x,y)
   if(!seat&&(rest?!floor.grass(x,y)&&!garden(x,y,.1)&&street:town&&square(x,y)))seat=edge(uid,x,y)||grass(uid,x,y,list)
   const result=seat||(street?'pie':null)
   held.set(uid,{x,y,seat,result,revision:routes.revision})
   return result
 }
 function forget(active){for(const uid of held.keys())if(uid!==VISIT&&!active.has(uid))held.delete(uid)}
 // Los puestos libres de las bancas cercanas, para quien recorre el pueblo a pie.
 function open(x,y,reach=1.6){
   const list=[]
   for(const b of benches)if(Math.hypot(b.x-x,b.y-y)<reach+.6)for(const dx of places(b)){
     const u=b.x+dx,sitY=b.y-b.side*.018
     if(Math.hypot(u-x,b.y-y)>reach||taken(VISIT,u,b.y))continue
     const step=front(b,u)
     if(step)list.push({x:u,y:b.y-b.side*step,sitX:u,sitY,z:floor.height?.(u,sitY)??0,height:SEAT,from:b.x-b.width/2,to:b.x+b.width/2,look:b.side>0?Math.PI:0})
   }
   return list
 }
 function hold(seat){if(seat)held.set(VISIT,{seat});else held.delete(VISIT)}
 return {find,forget,open,hold}
}

// Al llegar al puesto se gira y se acomoda. La posición guardada sigue siendo la del acceso.
export function settle(m,dt,stopped){
 const r=m.rest,pos=m.root.position
 if(!r)return
 r.settled=!m.moving&&Math.hypot(pos.x-r.x,pos.y-r.y)<.09
 r.blend=r.settled?(r.blend||0)+dt/420:0
 r.blend=Math.min(1,r.blend)
 if(stopped&&r.settled)r.blend=1
 if(!r.settled)return
 pos.x+=(r.sitX-pos.x)*r.blend;pos.y+=(r.sitY-pos.y)*r.blend
 const gap=r.yaw-m.root.rotation.z
 m.root.rotation.z+=Math.atan2(Math.sin(gap),Math.cos(gap))*(stopped?1:1-Math.exp(-dt/110))
}
