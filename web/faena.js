import {units} from './medidas.js'

// El motor fija el puesto, la actividad y el trabajo hecho. Los apoyos en
// el surco son locales a ese puesto, nunca alimentan trace, la selección
// de una parcela ni el tiempo que tarda en realizarse la tarea.
const preparation='Preparando terreno'
const tasks=new Map([
 [preparation,{radius:.82,stride:.205,reach:.29,bias:.33}],
 ['Regando',{radius:.63,stride:.235,reach:.248,bias:.21}],
 ['Sembrando',{radius:.59,stride:.155,reach:.19,bias:.16}],
 ['Cosechando',{radius:.64,stride:.183,reach:.178,bias:.28}],
 // Mirar una hoja o comprobar una alerta requiere acercarse, no rondar
 // la parcela como si se estuviera preparando la tierra.
 ['Revisando',{radius:.32,stride:0,reach:.154,bias:0}],
 ['Inspeccionando',{radius:.32,stride:0,reach:.154,bias:0}]
])
const clip=(v,a,b)=>Math.max(a,Math.min(v,b))
const same=(a,b)=>Math.abs(a-b)<.00001
const clearance=units(1.14)

function parcel(f,plots){
 if(f.action!==preparation)return f.focus
 // La preparación es un encargo, sin focus. Misma distancia máxima
 // por eje que preparacion.py. El polígono real se filtra en workLanes.
 return plots.findIndex(z=>z.prep>0&&Math.abs(z.x-f.x)<=2&&Math.abs(z.y-f.y)<=2)
}

// Reservar franjas, no fotogramas. Dos personas en el mismo pasillo
// pueden repartírselo a lo largo. La preparación admite pasillos vecinos
// porque aún no hay plantas que pisar.
function choose(options,crew,physics,x,y,z,preparing){
 for(const lane of options){
   if(!preparing&&lane!==options[0])break
   if(Math.abs(lane.x-x)>.42||Math.abs(lane.x-z.x)>1.94)continue
   if(physics.crossing(x,y,lane.x,y))continue
   let y0=Math.max(lane.y0,z.y-1.94),y1=Math.min(lane.y1,z.y+1.94)
   for(const other of crew){
     if(Math.abs(other.x-lane.x)>=clearance)continue
     if(y<other.y0)y1=Math.min(y1,other.y0-clearance)
     else if(y>other.y1)y0=Math.max(y0,other.y1+clearance)
     else{y1=-Infinity;break}
   }
   if(y0>y||y1<y||y1-y0<.115)continue
   if(physics.crossing(lane.x,y,lane.x,y0))y0=y
   if(physics.crossing(lane.x,y,lane.x,y1))y1=y
   if(y1-y0<.115)continue
   return {...lane,y0,y1}
 }
}
function face(row){
 const {lane,spec,direction}=row
 const across=Math.min(1,lane.gap/spec.reach)
 // La hoja de la azada trabaja delante y a la izquierda de los pies.
 // Regadera y cesta alcanzan la hilera lateral más próxima.
 const side=row.action===preparation?0:across*lane.side
 return Math.atan2(side,-direction*Math.sqrt(1-side*side))+spec.bias
}

export function fieldWork(fields,world){
 const physics=world.routes||world
 const crews=new Map()
 function begin(){crews.clear()}
 function assign(m,w){
   const f=m.person,spec=tasks.get(f.action)
   const prev=m.row
   m.row=null
   if(!spec||m.indoor||f.riding||m.unplaced||w.jumpTo!=null||w.speed>=144)return
   const i=parcel(f,w.plots),z=w.plots[i]
   if(!z||z.use==='potrero'||!z.crop||z.crop==='empty')return
   const x=m.endX,y=m.endY,preparing=f.action===preparation
   if(!same(x,f.x)||!same(y,f.y))return
   const progress=preparing?-z.prep:f.progress
   if(!Number.isFinite(progress)||!preparing&&progress<=0)return
   let crew=crews.get(i)
   if(!crew)crews.set(i,crew=[])
   const valid=prev&&prev.action===f.action&&prev.i===i&&prev.version===z.version&&
     prev.crop===z.crop&&prev.ax===x&&prev.ay===y&&prev.revision===world.buildingRevision&&
     w.tick>=prev.tick&&w.tick-prev.tick<=32&&progress>=prev.progress
   if(valid&&!crew.some(l=>Math.abs(l.x-prev.lane.x)<clearance-1e-6&&
      l.y0<prev.lane.y1+clearance&&l.y1>prev.lane.y0-clearance)){
     // Como máximo un paso autorizado pendiente. Una entrega tardía de
     // varios minutos no se convierte en una carrera para recuperar tiempo.
     if(progress>prev.progress&&w.tick>prev.tick)prev.ready=true
     prev.tick=w.tick;prev.progress=progress
     crew.push(prev.lane)
     m.row=prev
     return
   }
   const options=fields.workLanes(i,x,y,spec.radius)
   const lane=choose(options,crew,physics,x,y,z,preparing)
   if(!lane)return
   crew.push(lane)
   const direction=lane.y1-y<.13?-1:y-lane.y0<.13?1:((f.id+i)%2?1:-1)
   m.row={spec,action:f.action,i,ax:x,ay:y,lane,version:z.version,crop:z.crop,
     revision:world.buildingRevision,progress,tick:w.tick,direction,wait:0,
     ready:false,target:y,fold:0,entered:false}
 }
 return {begin,assign}
}

function advanceRow(r,dt){
 const {lane,spec}=r
 if(!r.ready||!r.entered||!spec.stride)return
 r.wait+=dt
 if(r.wait<r.rest)return
 r.ready=false;r.wait=0;r.fold=185
 let next=clip(r.target+r.direction*spec.stride,lane.y0,lane.y1)
 if(Math.abs(next-r.target)<.1){
   r.direction*=-1
   next=clip(r.target+r.direction*spec.stride,lane.y0,lane.y1)
 }
 r.target=next
}

// Entre el cálculo de la ruta y la separación de cuerpos. baseX/baseY y
// raw continúan en el puesto confirmado mientras los pies cambian de apoyo.
export function rowStep(m,dt,stopped,space){
 const p=m.root.position,r=m.row
 m.rowAngle=undefined;m.rowStep=false
 if(m.indoor||m.unplaced||m.person.riding||m.moving||m.path||m.interrupted){
   m.rowOffset=null
   return
 }
 let offset=m.rowOffset
 if(!r&&!offset)return
 if(r&&!offset&&!r.ready){m.rowAngle=face(r);return}
 if(!offset)offset=m.rowOffset={x:0,y:0}
 const ax=p.x,ay=p.y
 p.x+=offset.x;p.y+=offset.y
 if(r)m.rowAngle=face(r)
 if(stopped||!dt)return
 const ms=Math.min(100,dt)
 const speed=units(m.look?.elder?.76:1.04)
 // Entrar de lado al pasillo antes de avanzar. Al acabar, volver sobre
 // el mismo tramo si la posición confirmada todavía no ha cambiado.
 const x=r?.lane.x??ax,y=r?.target??ay
 if(r&&!r.entered&&!r.ready)return
 let dx=x-p.x,dy=y-p.y
 if(r&&Math.abs(dx)>.00001)dy=0
 if(!r&&Math.abs(dy)>.00001)dx=0
 const d=Math.hypot(dx,dy)
 if(d<=.00001){
   if(!r){m.rowOffset=null;return}
   if(!r.entered){
     r.entered=true;r.ready=false
     r.rest=1580+47*((m.look?.n||0)%9)
   }
   advanceRow(r,ms)
   m.rowStep=r.fold>0
   return
 }
 if(r&&r.fold>0){
   r.fold=Math.max(0,r.fold-ms)
   m.rowStep=true
   return
 }
 const f=Math.min(1,ms*speed*.001/d)
 const u=p.x+f*dx,v=p.y+f*dy
 if(space.occupied(m,u,v,.115)||m.packet?.space?.crossing(p.x,p.y,u,v)){
   if(r){r.target=p.y;r.ready=false;r.wait=0}
   return
 }
 p.x=u;p.y=v
 offset.x=u-ax;offset.y=v-ay
 const a=Math.atan2(dx,-dy)-m.root.rotation.z
 const turn=Math.atan2(Math.sin(a),Math.cos(a))
 m.root.rotation.z+=clip(turn,-ms*.007,ms*.007)
 m.rowStep=true
}
