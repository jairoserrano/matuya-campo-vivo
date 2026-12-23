// Reloj exclusivo del visor. La red trae muestras irregulares y entre 8 y 32
// posiciones recientes. El inicio y el fin siguen los pasos del servidor.
import {arrival,farewell} from './umbral.js'
import {tempo} from './compas.js'
let batch
const limit=(n,min,max)=>Math.max(min,Math.min(n,max))

// La marca t describe el paso que llega a t. El cambio de vehículo
// se dibuja al inicio de ese paso, junto al punto de recogida. Una
// bajada intermedia conserva la plaza de ese minuto, no la del final.
function planRides(mounts,start){
 const rides=new Map()
 if(!mounts)return rides
 const first=mounts.findLast(([t])=>t<=start+1)
 let active=first?.[1]||{}
 for(const uid in active)rides.set(uid,[[start,active[uid]]])
 if(first?.[0]===start+1)for(const p of first[2]||[])rides.set(p.uid,[[start,null,p]])
 for(const [t,row,stops] of mounts){
   if(t<=start+1)continue
   for(const uid in active)if(!row[uid]){
     rides.get(uid).push([t-1,null,stops?.find(p=>p.uid===uid)])
   }
   for(const uid in row)if(row[uid]!==active[uid]){
     if(!rides.has(uid))rides.set(uid,[[start,null]])
     rides.get(uid).push([t-1,row[uid]])
   }
   active=row
 }
 return rides
}

export function sample(w,now=performance.now(),space=null){
 const revision=space?.revision
 const prev=batch
 if(prev&&prev.space===space&&prev.revision===revision&&w.tick===prev.tick&&!w.paused&&!prev.paused&&w.jumpTo==null&&!prev.jump)return
 const tick=w.tick, gap=prev?tick-prev.tick:0
 // Una reserva breve absorbe la variación de red. Nunca extrapolar después
 // de la última muestra ni acumular una cola de varios segundos.
 const clock=tempo(w,now)
 // Sin entrega anterior se parte de los minutos que ya trae la respuesta.
 const opening=prev?.tick===tick?0:clock.opening
 const reset=!opening&&(!prev||gap<=0||clock.reset)
 const duration=reset?0:clock.duration
 const previous=opening?tick-opening:prev?.tick
 // Aunque la entrega llegue tarde, cruzar una puerta se dibuja si el reloj avanzó poco.
 const doorway=opening?0:duration||(prev&&gap>0&&gap<=3&&!w.paused&&!prev.paused&&w.jumpTo==null&&!prev.jump?900:0)
 const frames=duration?(w.steps||[]).filter(([t])=>t>previous&&t<=tick):[]
 const seed=opening?w.steps.find(([t])=>t===previous)?.[1]:null
 const parked=new Set()
 // Cada cambio contiene la lista de quienes están montados en ese minuto.
 // Las grabaciones antiguas conservan su contrato de dos coordenadas.
 const mounts=duration&&!opening&&w.mounts?.length?w.mounts:null
 const rides=planRides(mounts,prev?.tick)
 if(duration&&!opening)for(const p of w.traffic?.parked||[])if(p.kind==='Moto')parked.add(p.uid)
 batch={tick,space,revision,mounts,rides,switches:[],rows:w.traffic?.parked||[],
   before:duration&&!opening?prev.rows:[],pace:w.speed,previous,seed,frameMs:reset||opening?0:prev.frameMs,
   fast:w.speed>8&&w.speed<144,paused:w.paused,jump:w.jumpTo!=null,time:now,duration,doorway,frames,parked}
}

// Un reloj de presentación por respuesta, compartido por todos los peatones.
// Tras perder varios cuadros, repartir hasta 200 ms de marcha entre los
// siguientes. Una suspensión o el siguiente paquete cancelan esa espera.
export function playback(packet,now){
 if(!packet?.duration)return now
 if(packet.frame===now)return packet.drawTime
 const dt=Math.max(0,now-(packet.frame??packet.time))
 // Medir una sola vez por cuadro. Una demora aislada no representa
 // la cadencia del equipo al dibujar los siguientes.
 if(dt&&dt<110)packet.frameMs=packet.frameMs?packet.frameMs*.82+dt*.18:dt
 const extra=dt>70?dt-40:-dt*.4
 packet.lag=dt>=500?0:limit((packet.lag||0)+extra,0,200)
 packet.frame=now
 packet.drawTime=now-packet.lag
 return packet.drawTime
}

function plausible(a,b,ride,parked){
 const dt=b[0]-a[0]
 // En una misma respuesta se puede aparcar y terminar a pie. Live.walk
 // permite a la moto tres pasos de media casilla por eje en un minuto.
 // Admitirlos solo entre muestras contiguas y con la moto identificada.
 if(parked&&dt===1&&Math.max(Math.abs(b[1]-a[1]),Math.abs(b[2]-a[2]))<=1.5)return true
 const length=Math.hypot(b[1]-a[1],b[2]-a[2])
 return dt>0&&length<=Math.min(ride?12:6,dt*(ride?3.5:1.6))
}

// Rodear una pared puede añadir varios metros a un solo paso de dibujo.
// Distribuir ese exceso entre los tramos contiguos que ya estaban en marcha.
// Los extremos y las esperas permanecen intactos. Solo cambia el dibujo.
function spread(points,limitPerStep,stages){
 const length=i=>Math.hypot(points[i][1]-points[i-1][1],points[i][2]-points[i-1][2])
 for(let start=0;start<points.length-1;){
   let end=start,total=0,fast=false
   while(end+1<points.length){
     const d=length(end+1)
     if(d===0)break
     total+=d
     if(d>limitPerStep*(points[end+1][0]-points[end][0]))fast=true
     end++
     if(stages?.length>1&&stages.some(([t])=>t===points[end][0]))break
   }
   if(fast&&end>start+1){
     const time=points[start][0],span=points[end][0]-time
     let covered=0
     for(let i=start+1;i<end;i++){
       covered+=length(i)
       points[i]=[time+span*covered/total,points[i][1],points[i][2]]
     }
   }
   start=end===start?end+1:end
 }
}

// Conservar los giros pendientes si la respuesta llega antes de terminar el
// tramo. Cuando falta el comienzo de un lote, únicamente unir los extremos
// cercanos durante el tiempo que falta. Un hueco explícito significa que la
// persona no estaba en el exterior. No dibujar un trayecto a través de la casa.
function trajectory(m,person,raw,garden,adjust){
 const {tick,previous,duration,frames,space,revision}=batch
 if(!duration||m.tick!==previous||!m.ready||person.indoors&&!garden||person.uid!==m.person.uid)return null
 // El motor incluye la huerta en el hogar. El mapa ya la representa en el
 // patio exterior. Solo enlazar ese patio con su salida o entrada cercana.
 const patio=!!(garden||m.garden)
 if(patio&&(!person.home||person.home!==m.person.home))return null
 if(!patio&&(person.action==='En la huerta'||m.person.action==='En la huerta'))return null
 const pos=m.root.position
 const here=m.absent?[m.cursor]:adjust?[m.cursor??previous,m.drawX,m.drawY]:
   [m.cursor??previous,m.baseX??pos.x,m.baseY??pos.y]
 // Una obra o un puesto que acaba de abrir obliga a comprobar de nuevo
 // los tramos pendientes. Los demás peatones pueden seguir caminando.
 const changed=space&&(adjust||m.packet?.revision!==revision)
 const origin=changed&&!m.absent?space.point(...here):here
 if(!origin)return null
 const points=[origin]
 let detour=adjust
 function append(p){
   if(!space){points.push(p);return true}
   const a=points[points.length-1]
   if(a.length===1){
     const start=space.point(...p)
     if(!start)return false
     points.push(start)
     return true
   }
   const end=space.point(...p,a)
   const count=points.length
   if(!end||!space.append(points,end,p))return false
   const to=points[points.length-1]
   if(points.length>count+1||to[1]!==p[1]||to[2]!==p[2])detour=true
   return true
 }
 // Los giros de un rodeo pertenecen al punto de partida anterior.
 // Volver a calcular el acceso a la última muestra si hubo que apartarse.
 let pending=m.path||m.interrupted
 if(adjust&&m.path){
   // Volver a la última muestra sin perder una parada aún sin dibujar.
   const stops=m.transfer?.stages.filter(({t})=>t>here[0])
   pending=stops?.length?m.path.filter(p=>p[0]===m.raw[0]||stops.some(({t})=>t===p[0])):[m.raw]
 }
 if(pending)for(const p of pending)if(p[0]>here[0]){
   if(!changed||p.length===1)points.push(p)
   else if(!append(p))return null
 }
 // Caben dos entregas de 32 pasos aunque quede pendiente el giro
 // anterior. Las esquinas de un rodeo consumen vértices, no minutos.
 // La duración del dibujo sigue acotada por el reloj de cada entrega.
 if(tick-points[0][0]>64||points.length>96)return null
 const riding=person.riding||m.person.riding||batch.rides.has(person.uid),parked=batch.parked.has(person.uid)
 let last=m.raw,entered=false
 function join(next,edge){
   // El patio se dibuja desplazado del centro. La salida opuesta
   // puede quedar a más de 2,55 incluso en la misma vivienda.
   // Una caída termina el viaje antes del siguiente paquete. La marca de
   // la alerta permite conservar los pasos en moto anteriores al incidente.
   const beforeCrash=person.waitingSince!=null&&next[0]<=person.waitingSince
   const possible=!last||(edge?Math.hypot(last[1]-next[1],last[2]-next[2])<=3.5:plausible(last,next,riding,parked||beforeCrash))
   // Las grabaciones previas permiten que un familiar sea desplazado
   // al llegar un vehículo. Solo enlazar muestras exteriores contiguas
   // y cercanas si el barrido de obstáculos admite un camino real.
   const legacy=!possible&&space&&!edge&&person.uid?.startsWith('R')&&next[0]===last[0]+1&&
     Math.hypot(last[1]-next[1],last[2]-next[2])<=2.8
   if(!(possible||legacy)||!append(next))return false
   if(legacy)detour=true
   last=next
   return true
 }
 for(const [t,positions] of frames){
   const p=positions[person.uid]
   if(!p){
     // El despacho clásico suspende las coordenadas exteriores mientras
     // se espera en el lugar de la alerta. Allí no hay entrada a una casa.
     if(person.waitingSince!=null&&t>=person.waitingSince)continue
     if(m.garden&&last===m.raw)continue
     if(garden){entered=true;continue}
     // Un paso sin coordenadas exteriores separa dos recorridos. Conservar
     // ambos tramos y su hora, sin unir la entrada y la salida por el interior.
     if(t===tick)return null
     points.push([t])
     last=null
     continue
   }
   // Puede salir al umbral y volver al mismo patio entre dos lecturas.
   // Exigir proximidad y un trayecto exterior libre para cada tramo.
   if(t===tick)continue
   if(!join([t,p[0],p[1]],entered||m.garden&&last===m.raw))return null
   entered=false
 }
 if(!join(raw,garden||m.garden&&last===m.raw))return null
 // A velocidad alta la moto puede recorrer una diagonal entera en
 // un solo cuadro. Repartir el recorrido por longitud. Conservar las
 // esquinas, las esperas, las entradas a edificios y ambos extremos.
 if((detour||batch.fast)&&!points.some(p=>p.length===1)){
   const stages=batch.rides.get(person.uid)
   const stops=m.transfer?m.transfer.stages.map(({t})=>[t]).concat(stages||[]):stages
   spread(points,batch.fast?1:1.6,stops)
 }
 return points
}

// Una persona puede bajarse y seguir andando antes de la próxima lectura.
// Asociar cada cambio de vehículo al reloj de la trayectoria, incluso si
// aún queda pendiente el último giro del envío anterior. No editar la ficha.
function transferRecord(k,record){
 k.record=record
 for(const stage of k.stages){
   stage.person=stage.kind===(record.riding||null)?record:{...record,riding:stage.kind}
 }
}
function transfers(m,record,path){
 const prior=m.transfer
 m.transfer=null
 if(!path||!batch.mounts||!record.uid||!batch.rides.has(record.uid)&&!prior&&!m.person.riding)return
 const uid=record.uid,from=path[0][0],stages=[]
 const add=(t,kind,parked)=>{
   if(kind!=='Moto'&&kind!=='Bicicleta')kind=null
   if(stages.length&&stages.at(-1).kind===kind)return
   stages.push({t,kind,parked})
 }
 add(from,m.person.riding)
 if(prior)for(const event of prior.stages){
   if(event.t<=batch.previous&&(event.t>from||event.t===from&&prior.hold))add(event.t,event.kind,event.parked)
 }
 const changes=batch.rides.get(uid)
 if(changes)for(const [t,kind,parked] of changes)add(t,kind,parked)
 else add(batch.previous,null)
 add(batch.tick,record.riding)
 if(stages.length===1)return
 const old=prior?prior.parked:batch.before.find(p=>p.uid===uid)
 const end=batch.rows.find(p=>p.uid===uid)
 m.transfer={stages,index:-1,old,end,arrival:prior?.hold?prior.arrival:null}
 transferRecord(m.transfer,record)
 batch.switches.push(m)
}

// Adelantar una sola vez a quien cambia de vehículo para sincronizar las
// ruedas y la plaza de aparcamiento antes de calcular el paso de los demás.
export function parkingAt(now){
 if(!batch?.switches.length)return null
 let changed=false
 for(const m of batch.switches){
   const k=m.transfer
   if(!k)continue
   const pos=m.root.position
   pos.x=m.baseX;pos.y=m.baseY
   k.stop=k.stages[Math.max(0,k.index)+1]?.t
   k.moving=advance(m,playback(m.packet,now))
   k.projected=true
   const stages=k.stages
   let i=0
   while(i+1<stages.length&&stages[i+1].t<=m.cursor)i++
   const park=stages[i].parked
   const end=m.packet.time+m.packet.duration
   const wait=m.person.riding&&i>Math.max(0,k.index)&&m.drawX!=null&&m.cursor===k.stop&&!m.absent&&
      Math.hypot(m.drawX-(park?.x??m.baseX),m.drawY-(park?.y??m.baseY))>1.4
   if(wait)k.arrival??=now
   else k.arrival=null
   // Live.walk permite recoger a 1,4 unidades. Dar al cuerpo hasta diez
   // cuadros a 60 Hz para alcanzar la parada sin retener el lote siguiente.
   k.hold=wait&&now-k.arrival<166&&now<end+80
   if(k.hold)i--
   if(i===k.index)continue
   k.index=i
   m.person=stages[i].person
   k.parked=stages[i].kind?null:i===0?k.old:i===stages.length-1?k.end:stages[i].parked
   changed=true
 }
 if(!changed)return null
 let rows=batch.rows
 for(const m of batch.switches){
   const k=m.transfer
   if(!k||k.parked===k.end||!k.parked&&!k.end)continue
   if(rows===batch.rows)rows=rows.slice()
   const index=rows.findIndex(p=>p.uid===k.record.uid)
   if(index!==-1)rows.splice(index,1)
   if(k.parked)rows.push(k.parked)
 }
 return rows
}

// Lo que le faltaba por caminar a quien acaba de entrar, incluidos los pasos de esta entrega.
function pendingStops(m,uid){
 const stops=[]
 for(const p of m.path||[])if(p.length>1&&p[0]>m.cursor)stops.push([p[1],p[2]])
 for(const [,positions] of batch.frames){
   const p=positions[uid]
   if(!p)break
   stops.push([p[0],p[1]])
 }
 return stops
}

// Poner a la persona donde estaba unos minutos antes, como si esa entrega se hubiera visto.
function begin(m,person){
 const p=batch.seed[person.uid]
 if(!p)return
 const at=[batch.previous,p[0],p[1]]
 const spot=batch.space?batch.space.point(...at):at
 if(!spot)return
 m.raw=at
 m.tick=m.cursor=batch.previous
 m.person=person
 m.ready=true
 m.garden=m.absent=m.unplaced=false
 m.path=m.interrupted=m.transfer=m.rowOffset=m.approach=null
 m.drawX=m.drawY=null
 m.shiftX=m.shiftY=0
 m.baseX=m.endX=spot[1];m.baseY=m.endY=spot[2]
 m.root.position.set(spot[1],spot[2],.05)
}

export function trace(model,person,x,y,garden=false,door=null){
 const outside=(!person.indoors||garden)&&person.action!=='Ambulancia en camino'
 if(model.packet===batch&&model.person?.uid===person.uid&&model.ready===outside&&model.garden===garden&&
    model.raw[1]===x&&model.raw[2]===y){
   if(model.transfer){
     const k=model.transfer
     transferRecord(k,person)
     model.person=k.stages[k.index]?.person||person
   }else model.person=person
   return
 }
 if(batch.seed&&model.packet!==batch&&outside&&!garden)begin(model,person)
 const from=model.raw
 const enters=outside&&!model.ready&&!model.unplaced&&!person.absent&&!person.riding&&batch.space&&batch.doorway&&
   (door||model.tick===batch.previous&&from)
 model.arriving=null
 if(outside)model.leaving=null
 else if(model.ready&&!model.absent&&!model.unplaced&&!person.absent&&batch.space&&model.tick===batch.previous){
   const {x:px,y:py}=model.root.position
   model.leaving=farewell([px,py],pendingStops(model,person.uid),door||[x,y],batch.space,batch.time,batch.doorway)
 }
 const raw=[batch.tick,x,y]
 // Tras ceder el paso junto a una esquina, iniciar el siguiente tramo
 // en la posición visible. Volver a comprobar los giros antes de usarla.
 // Al dejar un surco, arrancar donde están los pies. El destino y los
 // pasos intermedios siguen procediendo de la misma respuesta de BESA.
 const leaving=(model.rowOffset||model.approach)&&(model.raw?.[1]!==x||model.raw?.[2]!==y)
 const adjust=batch.space&&!model.transfer?.hold&&!model.absent&&model.drawX!=null&&
   (leaving||Math.hypot(model.shiftX,model.shiftY)>.6)
 if(leaving||batch.jump||model.tick>batch.tick||batch.tick-model.tick>32){
   model.rowOffset=null
   model.approach=null
 }
 let points=outside?trajectory(model,person,raw,garden,adjust):null
 if(adjust&&outside){
   if(points){
     model.shiftX=model.shiftY=0
     model.lastX=model.drawX;model.lastY=model.drawY
   }else points=trajectory(model,person,raw,garden,false)
 }
 let target=points?points[points.length-1]:raw
 if(!points&&batch.space&&outside){
   const same=model.ready&&model.person.uid===person.uid&&model.raw[1]===x&&model.raw[2]===y
   target=batch.space.point(...raw,same?[model.tick,model.endX,model.endY]:null)
 }
 const path=points?.some(p=>p[1]!==target[1]||p[2]!==target[2])?points:null
 model.raw=raw
 model.unplaced=!target
 transfers(model,person,path)
 model.packet=batch
 model.person=person
 model.garden=garden
 model.ready=outside&&!!target
 model.endX=target?.[1]??x;model.endY=target?.[2]??y
 model.offset=Math.hypot(x-model.endX,y-model.endY)
 model.interrupted=path?.some(p=>p.length===1)?path:null
 model.path=model.interrupted?null:path
 model.absent=!!(path&&path[0].length===1)
 model.segment=1
 model.tick=batch.tick
 model.cursor=path?path[0][0]:batch.tick
 if(!path){
   if(model.baseX!==model.endX||model.baseY!==model.endY||!batch.space){
     model.shiftX=model.shiftY=0
     model.drawX=model.drawY=null
   }
   model.baseX=model.endX;model.baseY=model.endY
   model.root.position.set(model.endX,model.endY,.05)
   if(enters&&target)model.arriving=arrival(door||[from[1],from[2]],[model.endX,model.endY],batch.space,batch.time,batch.doorway)
 }
}

export function advance(model,now){
 const path=model.path||model.interrupted
 if(!path)return false
 const {time,duration,tick,space}=model.packet
 const g=model.root
 const f=limit((now-time)/duration,0,1)
 let cursor=Math.max(model.cursor,path[0][0]+(tick-path[0][0])*f)
 // Incluir la parada en el dibujo aunque el último cuadro llegue tarde.
 const stop=model.transfer?.stop
 if(model.person.riding&&stop>=path[0][0]&&stop>=model.cursor&&stop<tick)cursor=Math.min(cursor,stop)
 const px=g.position.x,py=g.position.y
 let i=model.segment
 while(i<path.length-1&&path[i][0]<=cursor)i++
 const b=path[i],a=cursor>=tick?b:path[i-1]
 const resumed=model.absent
 model.absent=a.length===1
 if(model.absent){
   model.segment=i;model.cursor=cursor
   model.drawX=model.drawY=null
   model.shiftX=model.shiftY=0
   return false
 }
 const t=b.length===1||b===a?0:(cursor-a[0])/(b[0]-a[0])
 let x=t?a[1]+(b[1]-a[1])*t:a[1],y=t?a[2]+(b[2]-a[2])*t:a[2]
 // Un cuadro tardío también debe pasar por la última esquina alcanzable.
 // Los saltos de reloj y las pausas ya descartan la ruta en sample().
 if(space&&!resumed&&i>model.segment&&space.crossing(px,py,x,y)){
   do{
     i--
     if(path[i].length===1){i++;break}
     cursor=path[i][0];x=path[i][1];y=path[i][2]
   }while(i>model.segment&&space.crossing(px,py,x,y))
 }
 model.segment=i+(path[i][0]===cursor?1:0)
 model.cursor=cursor
 if(cursor>=tick){
   g.position.set(model.endX,model.endY,.05)
   model.path=model.interrupted=null
 }else g.position.set(x,y,.05)
 const dx=x-px,dy=y-py
 model.baseX=g.position.x;model.baseY=g.position.y
 const distance=Math.hypot(g.position.x-px,g.position.y-py)
 if(resumed||distance<.00001)return false
 // La orientación sigue el giro de la ruta. La pisada usa la posición
 // final después de las comprobaciones de espacio.
 const dt=limit(now-(model.lastMove??now-200),0,200)
 model.lastMove=now
 if(dx||dy){
   const turn=Math.atan2(dx,-dy)-g.rotation.z
   g.rotation.z+=Math.atan2(Math.sin(turn),Math.cos(turn))*(1-Math.exp(-dt/55))
 }
 return true
}

// Al seguir a alguien, despejar un óvalo en la escenografía que tapa su cuerpo.
// El material no se modifica fuera del seguimiento y el suelo conserva su profundidad.
export function sightline(scene){
 const range={value:0}
 for(const m of new Set(scene.children.filter(o=>o.userData.detail).map(o=>o.material))){
   // El recorte se suma al acabado que ya trae la pieza. Conservar también
   // su clave evita que Three reutilice el programa de otro material.
   const before=m.onBeforeCompile,key=m.customProgramCacheKey()
   m.customProgramCacheKey=()=>key+'-sightline'
   m.onBeforeCompile=(shader,renderer)=>{
     before.call(m,shader,renderer)
     shader.uniforms.personDepth=range
     shader.vertexShader='varying float sceneryHeight;\n'+shader.vertexShader.replace('#include <project_vertex>',`
       #include <project_vertex>
       #ifdef USE_INSTANCING
         sceneryHeight=(modelMatrix*instanceMatrix*vec4(transformed,1.0)).z;
       #else
         sceneryHeight=(modelMatrix*vec4(transformed,1.0)).z;
       #endif
     `)
     shader.fragmentShader='varying float sceneryHeight; uniform float personDepth;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
       #include <clipping_planes_fragment>
       if(sceneryHeight>.19 && personDepth>0.0 && vViewPosition.z < personDepth-.14){
         vec2 delta=vViewPosition.xy*personDepth/max(.01,vViewPosition.z);
         float ring=length(delta*vec2(1.28,.90));
         if(ring < .88 || (ring<1.10 && fract(sin(dot(floor(gl_FragCoord.xy),vec2(12.9898,78.233)))*43758.545)>((ring-.88)/.22)))discard;
       }
     `)
   }
 }
 return range
}
