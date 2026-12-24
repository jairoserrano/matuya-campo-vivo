import {roadsideAlert} from './ruta-vial.js'
import {visit} from './visita.js?v=32b'
import {nightScene} from './noche.js'
import {shifts,serviceNote,serviceTitle} from './turnos.js'
import {anchor,crowd,step,hitPerson} from './multitud.js'
import {freight} from './carga.js'
import {publicWorks} from './obras.js'
import {shopfronts} from './tiendas.js'
import {sanitation} from './aseo.js'
import {cleanupPosts} from './residuos.js'
import {inMarketQueue} from './filas.js'
import {separation} from './separacion.js'
import {fieldWork} from './faena.js'
import {walkingSpace,outdoorFurniture,availableCounters} from './paso-libre.js'
import {workZones} from './vallas.js'
import {sample,trace,sightline} from './marchas.js'
import {interaction} from './caminata.js'
import {signature} from './personajes.js'
import {portraits} from './retratos.js'
import {places} from './territory.js'
import {homeDoor} from './umbral.js'
import {householdModels} from './household-models.js'
import {laboratory,flags as scenarioNames} from './laboratory.js'
import {titles} from './estates.js'
import {marketPanel} from './trading.js'
import {lifePanel} from './vida.js'
import {vereda} from './vereda.js'
import {libreta} from './libreta.js'
import {households} from './families.js'
import {territorySteps} from './territory.js'
import {environmentSteps} from './ambiente.js'
import {scaleDetail} from './escala.js'
import {resolution,viewerMeter} from './resolucion.js'
import {presentation} from './calidad.js'
import {explore} from './explore.js'
import {initSociety,renderSociety,borders} from './society.js'
import * as T from 'three'
import {OrbitControls} from './vendor/OrbitControls.js'
import {inside,random} from './plantas.js'
import {footing,trailSurface} from './suelo.js'
import {parcels,hitPlot} from './parcelas.js'
import {serverUpdates} from './actualizacion.js'
import {herds} from './ganado.js'
import {farmyard} from './granja.js'
import {hover,workshopMenu} from './tooltip.js'
import {scenes} from './escenas.js'
import {utilities} from './servicios.js'
import {streetPower} from './red-electrica.js'
import {reasons} from './porque.js'
import {seats} from './asientos.js'
import {loading,warmShaders} from './arranque.js'
const $=id=>document.getElementById(id)
const canvas=$('worldCanvas'),scene=new T.Scene()
const drawWorks=publicWorks(scene)
const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true})
const meter=viewerMeter($('resources'),canvas)
const resolutionControl=resolution(ratio=>renderer.setPixelRatio(ratio))
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFSoftShadowMap
renderer.shadowMap.autoUpdate=false
let camera=new T.OrthographicCamera(-20,20,16,-16,.1,650)
camera.up.set(0,0,1)
const controls=new OrbitControls(camera,canvas)
controls.maxPolarAngle=1.18
controls.minPolarAngle=.05
controls.screenSpacePanning=false
controls.enablePan=true
controls.mouseButtons={LEFT:T.MOUSE.PAN,MIDDLE:T.MOUSE.DOLLY,RIGHT:T.MOUSE.ROTATE}
const vec=(...v)=>new T.Vector3(...v)

const hemi=new T.HemisphereLight(0xfff9e5,0xdbdfbd,1.65);scene.add(hemi)
const sun=new T.DirectionalLight(0xffe3b4,2.13)
sun.position.set(-9,-6,13)
sun.castShadow=true
Object.assign(sun.shadow.camera,{left:-30,right:30,bottom:-30,top:30,near:.25,far:140})
sun.shadow.mapSize.set(2048,2048)
sun.shadow.normalBias=.014;sun.shadow.bias=-.0002
scene.add(sun,sun.target)
function mesh(geo,color,parent=scene,x=0,y=0,z=0){
 const o=new T.Mesh(geo,new T.MeshStandardMaterial({color,flatShading:true}))
 o.position.set(x,y,z);o.castShadow=o.receiveShadow=true
 parent.add(o);return o
}
const cube=(p,c,x,y,z,w,d,h)=>mesh(new T.BoxGeometry(w,d,h),c,p,x,y,z)
function cyl(p,c,x,y,z,a,b,h){
 const o=mesh(new T.CylinderGeometry(a,b,h,12),c,p,x,y,z)
 o.rotation.x=Math.PI/2;return o
}
function ball(p,c,x,y,z,r){return mesh(new T.IcosahedronGeometry(r,1),c,p,x,y,z)}
const {zones}=await (await fetch('matuya.json')).json()
const cut=new URLSearchParams(location.search).get('tick')
const liveHeaders={'X-Matuya-Visor':'campo-v1'}
const startResponse=await (cut?fetch('frozen?tick='+encodeURIComponent(cut)):fetch('live',{headers:liveHeaders}))
if(!startResponse.ok){
 document.body.innerHTML='<p>El corte solicitado no está disponible. <a href="generaciones.html">Volver al archivo</a></p>'
 throw Error('Corte no disponible')
}
const boot=await startResponse.json()
const reader=!!cut||(await window.matuyaSesion)?.rol==='lector'
document.body.classList.toggle('read-only',reader)
if(reader){
 for(const id of ['duration','until','speed','pause'])$(id).disabled=true
 $('timeRead').hidden=false
 $('timeButton').setAttribute('aria-label','Consultar duración del día')
}
$('timebar').addEventListener('toggle',e=>{
 if(e.newState==='closed'&&document.activeElement===document.body)$('timeButton').focus({preventScroll:true})
})
$('generationsLink').hidden=!boot.lab
if(cut){
 $('generationsLink').href='generaciones.html?tick='+boot.tick
 for(const id of ['timebar','timeButton','pause','speed'])$(id).style.display='none'
}
const startup=loading(canvas)
await startup.stage('Preparando el terreno…')
const floor=footing()
const grid=await startup.build(territorySteps(scene,boot,floor))
await startup.stage('Trazando las parcelas…')
const drawWaste=sanitation(scene,floor,grid.physics)
const drawShops=shopfronts(scene,grid)
const detail=scaleDetail(grid,sun)
const sidewalks=walkingSpace(grid.physics)
const resting=seats({streets:grid.land?.streets,town:boot.town,floor,routes:grid.physics.routes,space:sidewalks})
const passers=separation(grid.physics)
let readyCounters
const arrivals={}
const drawNight=nightScene(scene,grid.panes,$('destinations'),look)
const trucks=freight(scene,grid.physics,floor)
const focusDepth=sightline(scene)
// Enfoque en coordenadas de cámara, con el suelo continuo como referencia.
const cuts=Array.from({length:4},()=>new T.Plane())
renderer.localClippingEnabled=true
const scenery=scene.children.filter(o=>o.userData.detail)
let lastFocus=false
function clipScenery(isolated){
 if(isolated!==lastFocus){
   for(const o of scenery){
     o.material.clippingPlanes=isolated?cuts:null
     o.material.clipShadows=isolated
     o.material.needsUpdate=true
   }
   lastFocus=isolated
 }
 if(!isolated)return
 for(let i=0;i<4;i++){
   const sign=i%2?1:-1
   if(camera.isPerspectiveCamera){
     const axis=i<2?'x':'y'
     const normal=vec(0,0,-.76*Math.tan(camera.fov*Math.PI/360)*(i<2?camera.aspect:1))
     normal[axis]=sign
     cuts[i].setFromNormalAndCoplanarPoint(normal.normalize().applyQuaternion(camera.quaternion),camera.position)
     continue
   }
   cuts[i].normal.setFromMatrixColumn(camera.matrixWorld,i>>1).multiplyScalar(sign)
   cuts[i].constant=.76*(i<2?camera.right:camera.top)/camera.zoom-cuts[i].normal.dot(controls.target)
 }
}
if(boot.town)zones.length=0
for(const z of boot.plots.slice(zones.length)){
 zones.push({region:[[ -2,-1.85],[1.85,-1.85],[2,1.85],[-1.9,1.85]].map(([dx,dy])=>new T.Vector2(z.x+dx,z.y+dy))})
}
const fields=parcels(scene,zones,boot,grid)
const harvesters=fieldWork(fields,grid.physics)
const {plots}=fields
for(const p of plots)floor.plot(p.box,(x,y)=>inside(x,y,p.pts,0))
const rand=random(43)
function tree(x,y,s){
 grid.physics.piece('Árbol',x,y,.12*s,.12*s,0,1.3*s,0,true)
 const g=new T.Group();scene.add(g);g.position.set(x,y,0);g.scale.setScalar(s)
 cyl(g,0x744527,0,0,.58,.075,.15,1.3)
 for(let j=0;j<9;j++){
   const a=j*2.4
   ball(g,[0x538330,0x396b38,0x729833,0x8aad40][j%4],.4*Math.cos(a),.4*Math.sin(a),1.1+j*.087,.43+rand()*.18)
 }
}
if(!boot.town)for(const [x,y,s] of [[-9.3,4.8,1.15],[-9.5,3.6,.73],[-9.9,-2.9,.8],[9.4,4.45,1.2],[8.4,4.7,.84],[9.55,.5,.74],[8.9,-5.1,.8],[-3.6,5.4,.85]])tree(x,y,s)
const windows=[]
function cottage(x,y){
 grid.physics.piece('Vivienda',x,y,.9,.52,0,1.2)
 const g=new T.Group();scene.add(g);g.position.set(x,y,.01)
 cube(g,0xfbe3ad,0,0,.4,1.8,1.04,.8)
 for(const k of [-1,1]){
   cube(g,0xb34e29,0,k*.36,.97,2.12,.88,.1).rotation.x=-k*.5
   windows.push(cube(g,0x28685b,k*.57,-.53,.43,.32,.04,.32))
 }
 cube(g,0x643821,0,-.54,.31,.31,.04,.62)
}
if(!boot.town)cottage(-7.62,5.03)
const porch=new T.PointLight(0xffb853,0,5)
porch.position.set(-7.62,4.05,1.39);if(!boot.town)scene.add(porch)
await startup.stage('Preparando el horizonte…')
const ambience=await startup.build(environmentSteps(scene,grid,boot,sun,hemi,renderer,$('sky')))
const yard=farmyard(scene,floor,grid)
const daily=scenes(scene,floor)
const services=utilities(scene,floor,grid)
const extra={describe:(w,x,y)=>daily.describe(w,x,y)||services.describe(w,x,y),house:(w,h)=>daily.house(w,h)+services.house(w,h)}
function lighting(hour,day){
 ambience.light(hour,day)
 const change=T.MathUtils.smoothstep
 const lit=change(hour,17.8,19)*(1-change(hour,20.8,21.1))+change(hour,5,5.25)*(1-change(hour,6,6.5))
 porch.intensity=lit*6
 windows.forEach(o=>{o.material.emissive.set(0xffaf42);o.material.emissiveIntensity=lit*2})
 renderer.shadowMap.needsUpdate=true
}
const pad=v=>String(v).padStart(2,'0')
const hm=t=>pad(Math.floor(t/60))+':'+pad(t%60)
const phase=t=>t<300?'Noche':t<420?'Amanecer':t<720?'Mañana':t<1020?'Tarde':t<1140?'Atardecer':'Noche'
const palette=['#0c87b3','#cb4162','#663fb4','#e58113','#105848','#b73098','#373e9d','#89391b']
const tint=id=>palette[(id-1)%palette.length]
await startup.stage('Preparando los habitantes…')
const figures=crowd(scene,sun,floor,drawNight.lights,grid.physics,passers)
const residents=householdModels(scene,figures,a=>trucks.doorOf(a))
const agents=new Map()
// Reservar primero el cuerpo de quienes circulan sobre ruedas. El orden
// de las fichas, la selección y las decisiones del motor no cambia.
// Dar prioridad a quien ya está quieto al recibir el estado. Separar las
// listas una vez por lectura evita ordenar a toda la población por cuadro.
const riders=[],walkers=[],movingWalkers=[]
const setText=(node,value)=>{if(node.textContent!==value)node.textContent=value}
function farmer(f){
 const id=f.id,color=tint(id)
 const model=anchor({...f,uid:f.uid||'C'+id})
 const {root}=model
 scene.add(root)
 const tag=document.createElement('span');tag.className='tag'
 tag.style.setProperty('--c',color);tag.textContent='C'+id;$('labels').append(tag)
 const card=document.createElement('div');card.className='agent'
 card.style.setProperty('--c',color)
 card.innerHTML='<button><b></b><br><small></small></button><button title="Retirar campesino" aria-label="Retirar C'+id+'">×</button>'
 card.firstChild.onclick=()=>look(root.position.x,root.position.y,6)
 card.lastChild.onclick=()=>edit({op:'remove',id})
 if(boot.lab)card.lastChild.insertAdjacentHTML('beforebegin','<a style="font-size:12px;color:#086548" href="vida-red.html?id='+id+(cut?'&day='+boot.day+'&minute='+boot.minute:'')+'">Vida ↗</a>')
 $('people').append(card)
 tag.style.whiteSpace='nowrap'
 const a=root.userData.model={...model,tag,card,heading:card.querySelector('b'),note:card.querySelector('small')}
 agents.set(id,a);return a
}
let state,selected=4,previous=''
const names={yam:'Ñame',cassava:'Yuca',rice:'Arroz',banana:'Plátano',corn:'Maíz',beans:'Fríjol',ahuyama:'Ahuyama',empty:'Sin cultivo'}
const kg=new Intl.NumberFormat('es-CO',{maximumFractionDigits:2})
function fieldStatus(w,z){
 const grazing=z.use==='potrero',pending=z.waitingSeed>0,preparing=z.prep>0
 const animals=grazing?w.homes?.find(h=>h.pasture===selected)?.animals?.vacas||0:0
 const title=grazing?'Potrero'+(animals?' · '+animals+(animals===1?' vaca':' vacas'):''):z.use==='palma'?'Palma arrendada':names[z.crop]
 const stage=pending?'Pendiente de semilla':preparing?'Preparando terreno':z.stage+' · Día '+z.age+'/'+z.cycle
 const details=pending?'Faltan '+kg.format(z.waitingSeed)+' kg de '+title.toLowerCase()+
   (w.lab?.flags?.sinMagia?' · Próxima búsqueda a las 06:00':' · Búsqueda desactivada'):
   preparing?kg.format(z.prep)+' min de trabajo pendientes':'Biomasa '+kg.format(z.biomass)+' kg'
 const reserve=Object.entries(z.savedSeed||{}).map(([crop,n])=>kg.format(n)+' kg de '+(names[crop]||crop).toLowerCase())
 if(z.unidentifiedSeedKg)reserve.push(kg.format(z.unidentifiedSeedKg)+' kg sin identificar')
 const hint=reader?'Solo el administrador puede editar la parcela.':grazing&&animals?
    'El potrero tiene ganado. Cambiar el uso afecta al hogar.':w.lab?.flags?.sinMagia?
    'La siembra usa semilla disponible. La reserva anterior queda en esta parcela.':''
 setText($('editHint'),hint);$('editHint').hidden=!hint
 setText($('cropTitle'),title)
 setText($('stage'),z.crop==='empty'?'':stage)
 setText($('biomass'),z.crop==='empty'?'':details)
 return reserve.length?'Semilla guardada · '+reserve.join(' · '):''
}
function job(f){
 return f.titles?f.titles+' en propiedad':f.employer?'Jornal con C'+f.employer:'Sin tierra · comunal'
}
function registry(w){
 $('deed').hidden=$('landPanel').hidden=!w.land
 if(!w.land)return
 const ids=w.farmers.map(f=>f.id).join(',')
 const owner=$('owner')
 if(owner.dataset.ids!==ids){
   owner.dataset.ids=ids
   const previous=owner.value
   owner.replaceChildren(...w.farmers.map(f=>new Option('C'+f.id+' · H'+f.home,f.id)))
   owner.value=previous
   $('ledger').replaceChildren(...w.farmers.map(f=>{
     const b=document.createElement('button')
     b.onclick=()=>{
       const a=state.farmers.find(a=>a.id===f.id)
       const i=state.plots.findIndex(z=>z.owner===a.id)
       if(i>=0)selected=i
       const dest=i>=0?state.plots[i]:a
       $('farmTab').click();look(dest.x,dest.y,10)
     }
     return b
   }))
 }
 drawDeed(w,selected)
 if($('socialPanel').hidden)return
 const titles=new Map()
 w.plots.forEach((z,i)=>{
   if(!z.owner)return
   if(!titles.has(z.owner))titles.set(z.owner,[])
   titles.get(z.owner).push('P'+(i+1))
 })
 const n=w.farmers.filter(f=>f.titles).length
 const hired=w.farmers.filter(f=>f.employer).length
 $('census').textContent=w.plots.length+' parcelas · '+w.plots.filter(z=>!z.owner).length+' comunales · '+n+' propietarios · '+(w.farmers.length-n)+' sin tierra'
 $('income').textContent=hired+' contratos · '+w.land.wages+' UM en jornales · '+w.land.dividends.toFixed(1)+' UM repartidas por ventas'
 w.farmers.forEach((f,i)=>{
   const ids=titles.get(f.id)||[]
   setText($('ledger').children[i],'C'+f.id+' · '+(ids.join(', ')||job(f))+' · '+f.cash.toFixed(1)+' UM'+(f.paidDay===w.day?' · cobró hoy':''))
 })
}
const senderos=new T.Mesh(new T.BufferGeometry(),new T.ShaderMaterial({
 transparent:true,depthWrite:false,
 vertexShader:`varying vec2 wear;
   void main(){wear=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:`varying vec2 wear;
   void main(){
     float edge=1.-smoothstep(.22,.50,abs(wear.y-.5+.031*cos(wear.x*41.)));
     float end=1.-smoothstep(.41,.50,abs(wear.x-.5));
     gl_FragColor=vec4(.66,.48,.245,.50*edge*end);
   }`
}))
senderos.visible=false
scene.add(senderos)
let trailKey=''
function drawTrails(w){
 const paths=w.footpaths||[],key=JSON.stringify(paths)
 if(key===trailKey)return
 trailKey=key
 const {points,uv,triangles}=trailSurface(paths,floor.height,floor.trailGaps)
 senderos.geometry.dispose()
 const geo=senderos.geometry=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 geo.setIndex(triangles)
 senderos.visible=triangles.length>0
}
let invalidate=true,actorsDirty=true,barriers=[]
// Un lote puede terminar de cargarse con el mundo pausado y la cámara quieta.
window.addEventListener('matuya-recursos',()=>{invalidate=actorsDirty=true})
function show(){
 const w=state
 if(!w)return
 updateField(w)
 updatePeople(w)
}
function updateField(w){
 factoryDestinations(w)
 actorsDirty=invalidate=true
 grid.clock?.(w.minute)
 ambience.weather(w.weather,w.via)
 drawTrails(w)
 drawShops(w)
 readyCounters=availableCounters(w,roots,$('foot').hidden?null:controls.target,readyCounters)
 drawNight(w,readyCounters)
 lab.update(w,selected)
 drawShop(w)
 drawLife(w)
 barriers=workZones(w,grid.floor)
 drawWorks(w,grid.physics,grid.panes,grid.fronts,barriers)
 drawRural(w)
 drawBooks(w)
 families.display(w)
 registry(w)
 renderSociety(w.society,names)
 view.update(w.society)
 view.mini(w,selected)
 const socialView=!$('socialPanel').hidden&&w.society
 const overviewMode=w.speed>=144&&!w.paused
 const breaks=w.farmers.filter(f=>f.reason==='Pausa de mediodía')
 const lunch=breaks.length>0 && breaks.length===w.farmers.length
 const period=lunch?'Pausa hasta las 14:00':phase(w.minute)
 $('clock').textContent='Día '+w.day+' · '+hm(w.minute)+' · '+(overviewMode?'Luz fija':period)
 $('summary').textContent=[
   w.farmers.length+(w.farmers.length===1?' campesino':' campesinos'),
   w.inspections+(w.inspections===1?' alerta revisada':' alertas revisadas'),
   w.harvests+(w.harvests===1?' cosecha':' cosechas')
 ].join(' · ')
 const status=$('status')
 if(update.pending)status.textContent='Mapa pendiente de actualizar'
 else if(cut)status.textContent='Archivo · Día '+w.day+' · '+hm(w.minute)
 else if(w.error)status.textContent=w.error==='Reloj detenido'?'⚠ Reloj detenido':'⚠ BESA desconectado'
 else if(w.jumpTo)status.textContent='Avanzando a '+hm(w.jumpTo)
 else status.textContent=w.paused?'Ⅱ En pausa':'● En vivo · BESA'
 $('pause').textContent=w.jumpTo?'Detener salto':w.paused?'Continuar':'Pausar'
 if(!sliding)displayRate(w.speed)
 const current=w.plots[selected]
 setText($('rain'),'Lluvia '+w.weather.rain+' mm')
 setText($('evaporation'),'ET '+w.weather.et+' mm')
 setText($('harvest'),Math.round(w.yieldKg).toLocaleString('es-CO')+' kg cosechados')
 const home=w.farmers.filter(f=>f.indoors&&!roadsideAlert(f,w.traffic))
 $('home').hidden=!!w.homes||overviewMode||!home.length
 $('home').textContent=home.filter(f=>f.action==='Durmiendo').length===home.length?'☾ '+home.length+' durmiendo':'⌂ '+home.length+' en casa'
 if(lastTick!==(overviewMode?-2:w.tick)){
   lastTick=overviewMode?-2:w.tick
   lighting(overviewMode?11:w.minute/60,w.day)
 }
 $('title').textContent='Parcela '+(selected+1)
 const parish=w.society?.groups[current.community]?.name
 const reservation=fieldStatus(w,current)
 setText($('community'),[parish,current.soil?(current.frontier?'Selva abierta · ':'')+'suelo '+current.soil+(current.soilFit===false?' (no apto)':''):''].filter(Boolean).join(' · '))
 const empty=current.crop==='empty'
 $('growing').hidden=empty
 for(const [id,name,v] of [['waterLabel','Agua',current.water],['fertilityLabel','Fertilidad',current.fertility]]){
   setText($(id),empty?'':name+' '+Math.round(v)+'%')
   $(id).style.setProperty('--level',Math.max(0,Math.min(100,v||0))+'%')
 }
 const warning=empty?'':current.urgent?'Alerta urgente':current.alert&&lab.visible(selected)?'Alerta':''
 const note=[warning,current.blocked?'Espera turno de riego':'',reservation].filter(Boolean).join(' · ')
 setText($('fieldNote'),note);$('fieldNote').hidden=!note
 $('alert').textContent=current.alert?'Quitar alerta':'Crear alerta'
 $('alert').dataset.op=current.alert?'clear':'alert'
 document.querySelectorAll('[data-op]').forEach(b=>{
   const op=b.dataset.op
   if(op==='cassava')b.hidden=!w.lab?.flags?.yuca
   if(op==='ahuyama')b.hidden=!w.lab?.flags?.cultivosBolivar
   b.classList.toggle('active',op===current.crop)
   b.disabled=reader||op===current.crop||(!current.cycle&&['dry','alert','clear','urgent'].includes(op))||(op==='add'&&w.farmers.length>=(w.capacity??50))
 })
 fields.update(w,selected,socialView?borders:null)
}
function updatePeople(w){
 const overviewMode=w.speed>=144&&!w.paused
 const herd=herds(w)
 const furniture=outdoorFurniture(w,readyCounters,herd,barriers)
 const bins=drawWaste.update(w,furniture)
 grid.physics.displays(furniture.concat(bins))
 yard.draw(w,herd)
 daily.update(w)
 services.update(w)
 ambience.power(streetPower(w))
 trucks.update(w)
 sample(w,performance.now(),sidewalks)
 residents.update(w)
 figures.episodes(w.traffic?.alerts)
 const activeIds=new Set(w.farmers.map(f=>f.id))
 for(const [id,a] of agents)if(!activeIds.has(id)){

   scene.remove(a.root);a.card.remove();a.tag.remove();agents.delete(id)
 }
 riders.length=walkers.length=movingWalkers.length=0
 harvesters.begin()
 const service=shifts(w,grid.fronts,readyCounters,arrivals)
 const cleaning=cleanupPosts(w.municipal,bins,grid.physics,floor,inMarketQueue)
 w.farmers.forEach(person=>{
   const waiting=roadsideAlert(person,w.traffic)
   const f=waiting?{...person,indoors:false,waitingSince:waiting.since??w.tick}:person
   let a=agents.get(f.id)
   if(a&&f.uid&&a.signature!==signature(f)){
     scene.remove(a.root);a.card.remove();a.tag.remove();agents.delete(f.id);a=null
   }
   if(!a)a=farmer(f)
   if(f.riding)riders.push(a)
   // Mantener el sitio de quien ya espera cuando llega la persona que atiende.
   else if(waiting)walkers.unshift(a)
   else if((a.vx||0)**2+(a.vy||0)**2>.04**2)movingWalkers.push(a)
   else walkers.push(a)
   const garden=f.action==='En la huerta'?w.homes?.[f.home-1]:null
   let door=null
   if(a.wasIndoors!==f.indoors){
     // Puede ser la casa de una vecina a la que ayuda, no siempre la propia.
     const h=w.homes?.find(h=>Math.abs(h.x-f.x)<2&&Math.abs(h.y-f.y)<2)
     door=trucks.doorOf(f.indoors?f.action:a.lastAction)||(h?homeDoor(h):null)
   }
   a.lastAction=f.action;a.wasIndoors=f.indoors
   trace(a,f,garden?garden.x+.54:f.x,garden?garden.y-1.16:f.y,!!garden,door)
   const next=vec(f.x,f.y,.05)
   a.walking=!!a.target&&a.target.distanceTo(next)>.025
   if(a.walking&&!a.path)a.root.rotation.z=Math.atan2(next.x-a.target.x,a.target.y-next.y)
   a.target=next
   if(a.leaving)a.person={...f,indoors:false,riding:null,action:'Entrando'}
   a.indoor=f.indoors&&!garden&&!a.leaving
   a.root.userData.indoors=a.indoor||a.unplaced||f.action==='Ambulancia en camino'
   a.inside=overviewMode||f.indoors
   a.root.userData.patient=!!waiting
   a.resting=!!waiting||f.reason==='Pausa de mediodía'
   a.gathering=boot.town&&f.action==='En encuentro vecinal'
   a.eating=f.action==='Almorzando'
   const rest=resting.find(f,f.uid||'C'+f.id,f.reason==='Pausa de mediodía')
   a.standing=rest==='pie'
   a.rest=rest&&!a.standing?rest:null
   const cow=f.action==='Ordeñando'&&herd.get(w.homes?.[f.home-1]?.pasture)?.[0]
   a.milking=cow?cow.udder:null
   a.service=service(f)
   const post=cleaning.get(f.uid)
   a.cleanup=post&&post.action===f.action&&!f.riding&&!f.indoors?post:null
   if(a.cleanup)drawWaste.attend(a)
   const label=waiting?f.action:a.resting?f.action+' · hasta las 14:00':f.action==='En espera'?'En espera':f.action==='Recuperándose'?'Recuperando energía':''
   setText(a.tag,'C'+f.id+(label?' · '+label:f.reason==='Alerta urgente'?' !':''))
   const caseFile=f.action==='Atendiendo accidente'&&w.traffic?.alerts?.find(r=>r.medic===f.uid)
   a.helping=caseFile?w.farmers.find(p=>p.uid===caseFile.uid)?.id:null
   a.working=f.progress>0||a.helping!=null
   harvesters.assign(a,w)
   const jobTitle=overviewMode?(f.visits||0)+' visitas':serviceTitle(a.service,f.action||'Iniciando')+(f.focus>=0?' P'+(f.focus+1):'')
   const info=overviewMode?(f.knowledge||0)+' parcelas conocidas':
     (f.reason||'Pendiente')+' · '+(f.visits||0)+' visitas · Energía '+Math.round(f.energy??90)+'% · Hambre '+Math.round(f.hunger??12)+'%'
   const role=w.land?' · '+w.homes[f.home-1].name+' · '+[f.category,f.role,f.age+' años'].filter(Boolean).join(' · ')+' · '+job(f)+' · '+f.cash.toFixed(1)+' UM':''
   const mood=f.emotion?' · '+f.emotion+' ('+f.trigger+')':''
   setText(a.heading,'C'+f.id+' · '+jobTitle)
   const serviceInfo=serviceNote(a.service)
   setText(a.note,info+role+mood+(serviceInfo?' · '+serviceInfo:''))
   const title='Fatiga '+Math.round(f.fatigue??10)+'% · Motivación '+Math.round(f.motivation??85)+'% · Riesgo '+(f.risk??0)+'% · Parcelas conocidas '+(f.knowledge??0)
   if(a.card.firstChild.title!==title)a.card.firstChild.title=title
 })
 walkers.push(...movingWalkers)
 resting.forget(new Set(w.farmers.map(f=>f.uid||'C'+f.id)))
 roots=[...Array.from(agents.values(),a=>a.root),...residents.roots()]
 if(overviewMode){
   const summary=Object.entries(w.yieldByCrop).map(([kind,kg])=>names[kind]+' '+Math.round(kg).toLocaleString('es-CO')+' kg').join(' · ')
   $('log').textContent=summary||'Simulación acelerada. Pausa para ver las últimas acciones.'
   previous=''
   return
 }
 if(lab.individual){$('log').textContent='';previous='';return}
 const logs=JSON.stringify(w.log)
 if(previous!==logs){
   $('log').replaceChildren(...w.log.slice(0,6).map(e=>{
     const d=document.createElement('div');d.textContent=(e.day?'D'+e.day+' '+hm(e.minute):'Paso '+e.tick)+' · '+e.text;return d
   }))
   previous=logs
 }
}
let queue=Promise.resolve(),notice,lastTick=-1,sliding=false,dragCount=0
const rates=Array.from($('speed').options,o=>Number(o.value)).filter(Number.isFinite)
function displayRate(rate){
 const seconds=1440/rate
 const label=seconds>=60?Number((seconds/60).toFixed(2))+' min':Number(seconds.toFixed(2))+' s'
 const nearest=rates.reduce((a,b)=>Math.abs(a-rate)<Math.abs(b-rate)?a:b)
 $('duration').value=rates.indexOf(nearest)
 $('duration').setAttribute('aria-valuetext',label+' por día')
 $('rate').textContent=label+' por día'+(boot.regions&&rate>16?' · objetivo':'')
 $('timeBrief').textContent=label
 $('equiv').textContent=rate===1440?'7 s = 1 semana':rate>=48?'1 s = '+Number((rate/60).toFixed(2))+' h simuladas':'1 s = '+Number(rate.toFixed(2))+' min simulados'
 $('speed').value=rates.includes(rate)?String(rate):'custom'
}
// La primera respuesta ya contiene la escena y su versión. Reutilizarla
// evita descargar el pueblo dos veces al abrir el visor.
let version=startResponse.headers.get('X-Matuya-Version')||'',failures=0
const sceneKey='matuya.vista:'+location.pathname+location.search
const update=serverUpdates(startResponse.headers.get('X-Matuya-Build')||'',boot,()=>{
 try{
   sessionStorage.setItem(sceneKey,JSON.stringify({
     at:Date.now(),camera:view.snapshot(),selected,tab:document.querySelector('#tabs [aria-pressed=true]')?.id,
     target:$('destinations').value,follow:follow.value
   }))
 }catch{}
 location.reload()
},scenarioNames)
function restoreScene(){
 if(cut)return
 let saved
 try{
   saved=JSON.parse(sessionStorage.getItem(sceneKey))
   sessionStorage.removeItem(sceneKey)
 }catch{return}
 if(!saved||Date.now()-saved.at>120000)return
 if(Number.isInteger(saved.selected)&&state.plots[saved.selected])selected=saved.selected
 // Restaurar el panel sin simular un clic. Su manejador también llama a
 // show() y reconstruiría el campo y todos los habitantes por duplicado.
 selectTab(saved.tab)
 if(saved.target&&places.some(p=>p.id===saved.target))view.open(places.find(p=>p.id===saved.target),false)
 view.restore(saved.camera)
 requested=saved.follow||null;destination=null;address=0
}
function request(command){
 if(command&&(reader||update.pending)){
   $('message').hidden=false
   $('message').textContent=update.pending?'Actualiza el mapa antes de editar.':cut?'Corte histórico de solo lectura':'Solo un administrador puede cambiar la simulación.'
   clearTimeout(notice);notice=setTimeout(()=>$('message').hidden=true,2800)
   return Promise.resolve()
 }
 if(cut){
   state=boot;show();focusLink()
   return Promise.resolve()
 }
 queue=queue.then(async()=>{
   // Una respuesta anterior de la cola puede haber invalidado el trazado.
   if(update.pending)return
   const r=await fetch('live',command?
     {method:'POST',headers:{...liveHeaders,'X-Campo':'1','Content-Type':'application/json'},body:JSON.stringify(command)}:
     {headers:version?{...liveHeaders,'X-Matuya-Version':version}:liveHeaders,signal:AbortSignal.timeout?.(15000)})
   update.build(r.headers.get('X-Matuya-Build'))
   if(r.status===204){failures=0;return}
   version=r.headers.get('X-Matuya-Version')||""
   const w=await r.json()
   if(!r.ok)throw Error(w.error)
   if((w.townRevision||0)!==(boot.townRevision||0)||grid.treeConflict(w)){
     failures=0
     $('status').textContent='Mapa pendiente de actualizar'
     update.reload('Cambió el trazado del pueblo')
     return
   }
   update.state(w)
   failures=0;state=w;show();focusLink()
 }).catch(e=>{
   $('message').hidden=false;$('message').textContent=e.message
   clearTimeout(notice);notice=setTimeout(()=>$('message').hidden=true,3000)
   version=""
   if(!command){failures++;$('status').textContent='Sin conexión'}
 })
 return queue
}
await startup.stage('Situando la cámara…')
const edit=c=>request(c)
const lab=laboratory(boot,edit,show,look,canvas,reader)
const drawDeed=titles(edit,show)
const selectTab=initSociety(edit,show)
const drawShop=marketPanel(boot,edit,look)
const drawLife=lifePanel(boot,edit)
const drawRural=vereda(boot,edit)
const drawBooks=libreta(cut)
const families=households(boot,look,edit)
function choose(i){
 selected=i;$('farmTab').click()
}
const view=explore(camera,controls,canvas,grid,plots,boot,choose,c=>{camera=c})
// Ampliar solo el detalle geométrico. Los rótulos, las interacciones y el
// tamaño aparente de cada persona se calculan siempre con la cámara real.
const detailView={centered:view.centered,textVisible:view.textVisible,
 pixels:p=>view.pixels(p)*graphics.value.reach}
const graphics=presentation(renderer,sun,ambience,figures,resolutionControl,$('graphics'))
function resize(){
 graphics.resize(canvas.clientWidth,canvas.clientHeight)
 view.resize()
}
new ResizeObserver(resize).observe(canvas)
resize()
function look(x,y,d){release();view.focus(x,y,d)}
let portrait
const dialog=$('portraitDialog')
dialog.addEventListener('close',()=>{if($('cameraMode').value==='walk')canvas.focus({preventScroll:true})})
$('closePortrait').onclick=()=>dialog.close()
$('characters').hidden=!boot.lab
$('characters').onclick=()=>inspect()
if(boot.lab){
 const btn=document.createElement('button')
 btn.textContent='Ver familia en 3D'
 btn.onclick=()=>inspect(null,Number($('familySelect').value))
 $('visitHome').after(btn)
}
function locate(p){
 if(dialog.open)dialog.close()
 $('actors').checked=true
 const inClass=p.action==='En la escuela'&&state.life?.schoolPolicy
 const figure=roots.find(g=>g.userData.uid===p.uid&&!g.userData.indoors)
 if(figure&&!$('foot').hidden)grid.physics.people(roots)
 const pos=inClass?{x:17,y:11}:figure?.position||state.homes.find(h=>h.id===p.home)
 if(pos&&(!figure||!view.face(pos.x,pos.y,pos.z+figure.scale.z*.55,figure)))look(pos.x,pos.y,4.8)
 figures.select(p.uid)
 if(!figure){
   $('message').textContent=p.uid+(inClass?' está en el colegio · ':p.action==='Ambulancia en camino'||p.action==='En ruta escolar'?' · ':' está en casa · ')+(p.action||'En interior')
   $('message').hidden=false;clearTimeout(notice);notice=setTimeout(()=>$('message').hidden=true,3500)
 }
}
// Tocar a alguien abre sus razones y la cámara la acompaña. En un corte histórico solo hay retrato.
const why=reasons((uid)=>inspect(uid))
const ask=(uid,house)=>cut||!uid?inspect(uid,house):why.open(uid)
function inspect(uid,house){
 if(!boot.lab||!state)return
 if(document.pointerLockElement)document.exitPointerLock()
 const all=state.farmers.map(f=>{
   const s=agents.get(f.id)?.service
   return {...f,uid:f.uid||'C'+f.id,serviceInfo:serviceNote(s),displayAction:serviceTitle(s,f.action)}
 })
 for(const h of state.homes)for(const r of h.relatives)if(r.uid)all.push({...r,home:h.id})
 const p=all.find(p=>p.uid===uid)||all.find(p=>p.home===house)||all[0]
 figures.select(p?.uid)
 if(!dialog.open)dialog.showModal()
 portrait??=portraits($('portraits'),null,locate)
 portrait({residents:all,tick:state.tick},p,cut,uid?'single':house?'home':'sample')
}

let tracked=null,restSince=0
// A quién se pulsó. La cámara la acompaña aunque entre a una casa o suba a un vehículo.
let chosen=null,chosenAt=-Infinity,aim=null,ride=null
const follow=$('follow'),caption=$('followText')
follow.hidden=!boot.lab
function release(){
 figures.select()
 tracked=null;view.untrack()
 chosen=aim=ride=null;$('nextPerson').hidden=false
 follow.value='';caption.hidden=true
 document.body.classList.remove('tracking')
}
const uidOf=p=>p.uid||'C'+p.id
const personOf=uid=>{
 const f=state.farmers.find(p=>uidOf(p)===uid)
 if(f)return f
 for(const h of state.homes||[]){const r=h.relatives.find(r=>r.uid===uid);if(r)return r}
}
const modelOf=uid=>{
 for(const a of agents.values())if(uidOf(a.person)===uid)return a
 for(const m of residents.models())if(m.person.uid===uid)return m
}
function accompany(uid){
 release()
 chosen=uid;chosenAt=performance.now()
 figures.select(uid)
 caption.hidden=false;$('nextPerson').hidden=true
 document.body.classList.add('tracking')
 $('actors').checked=true
 $('isolate').checked=false
 describe();escort()
}
// En cada cuadro: la persona si se ve, su vehículo si viaja, o la puerta por donde entró.
function escort(){
 if(!chosen)return
 const m=modelOf(chosen),u=m?.root.userData
 tracked=m?.root.parent&&!u.indoors&&!u.absent?m:null
 const next=tracked?.root||ride
 if(next){
   if(aim!==next){aim=next;view.accompany(next)}
 }else if(aim&&!aim.still){
   aim={still:true,position:aim.position.clone(),scale:{z:aim.scale.z}}
   view.accompany(aim)
 }
}
function followPerson(group,next=false){
 if(!group||!state)return release()
 chosen=aim=ride=null;$('nextPerson').hidden=false
 restSince=0
 const choices=[...residents.models(),...agents.values()].filter(m=>{
   const r=m.person
   if(!r||r.indoors||r.action==='Durmiendo')return false
   switch(group){
     case 'carrera':return r.age>=4&&r.age<15&&r.gait==='Corriendo'
     case 'ninas':return r.sex==='F'&&r.age>=2&&r.age<12
     case 'ninos':return r.sex==='M'&&r.age>=2&&r.age<12
     case 'mayores':return r.role==='Abuela'||r.role==='Abuelo'
     case 'mujeres':return r.sex==='F'&&r.age>=18&&r.age<60
     case 'hombres':return r.sex==='M'&&r.age>=18&&r.age<60
     default:return false
   }
 })
 const score=m=>(m.person.role==='Abuela'? -14:0)+Math.hypot(m.root.position.x,m.root.position.y)+(m.person.gait==='Paseando'||m.person.gait==='Corriendo'||m.walking?0:15)
 choices.sort((a,b)=>score(a)-score(b))
 const index=choices.indexOf(tracked)
 tracked=choices[next&&index>=0?(index+1)%choices.length:0]
 caption.hidden=false
 if(!tracked){
   view.untrack()
   document.body.classList.remove('tracking')
   $('followBio').hidden=true
   $('followName').textContent='Sin actividad exterior en este grupo · '+(cut?'Corte histórico':'Esperando')
   return
 }
 document.body.classList.add('tracking')
 $('actors').checked=true
 $('isolate').checked=false
 view.track(tracked.root)
 describe()
}
function introduce(p,service,inside){
 $('followName').textContent=[p.uid,p.role,p.age!=null&&p.age+' años',!inside&&p.gait,serviceTitle(service,p.action),inside&&'adentro',p.passage].filter(Boolean).join(' · ')
 $('followBio').hidden=false
 $('followBio').href='generaciones.html?uid='+p.uid+(cut?'&tick='+state.tick:'')
}
function describe(){
 if(chosen){
   const p=personOf(chosen)
   // Quien muere o se va del pueblo deja de seguirse.
   if(!p)return release()
   const m=modelOf(chosen)
   ride=trucks.vehicleOf(p)
   introduce({...p,uid:chosen},m?.service,!ride&&!(m?.root.parent&&!m.root.userData.indoors))
   return
 }
 if(!follow.value)return
 if(!tracked||tracked.person.indoors||!tracked.root.parent){
   followPerson(follow.value)
   return
 }
 const p=tracked.person
 if(follow.value==='carrera'&&p.gait!=='Corriendo'&&!cut&&!state.paused){
   if(!restSince)restSince=performance.now()
   if(performance.now()-restSince>5500){followPerson(follow.value);return}
 }else restSince=0
 introduce(p,tracked.service)
}
follow.onchange=()=>followPerson(follow.value)
$('nextPerson').onclick=()=>followPerson(follow.value,true)
$('stopFollow').onclick=release
for(const id of ['cameraMode','destinations','sector','parcel','actors'])$(id).addEventListener('change',release,true)
$('map').addEventListener('click',release,true)
window.addEventListener('keydown',e=>{if((tracked||chosen)&&['Escape','w','a','s','d'].includes(e.key)&&!dialog.open)release()})

let requested=new URLSearchParams(location.search).get('seguir')
let destination=new URLSearchParams(location.search).get('uid')
let address=Number(new URLSearchParams(location.search).get('home'))
function focusLink(){
 if(requested){
   follow.value=requested;requested=null;followPerson(follow.value)
 }else describe()
 if(!destination&&address){
   const h=state.homes?.find(h=>h.id===address)
   address=0
   if(h)look(h.x,h.y,Math.max(9,9*canvas.clientHeight/canvas.clientWidth))
 }
 if(!destination)return
 const p=state.farmers.find(a=>a.uid===destination)
 const h=state.homes?.find(h=>h.relatives.some(a=>a.uid===destination))
 if(p||h)locate(p||{...h.relatives.find(a=>a.uid===destination),home:h.id})
 destination=null
}
if(new URLSearchParams(location.search).get('camera')==='walk'){
 $('cameraMode').value='walk'
 $('cameraMode').dispatchEvent(new Event('change'))
}
let timer,reading=false,started=false
function schedule(){
 if(cut||document.hidden||update.pending)return
 const delay=state.paused?1200:state.farmers.length>13?Math.max(450,Math.min(1100,900/state.speed)):160
 timer=setTimeout(poll,failures?Math.min(15000,1000*2**Math.min(failures-1,4)):delay)
}
async function poll(){
 if(!started||reading||document.hidden||cut||update.pending)return
 reading=true
 try{await request()}finally{reading=false;schedule()}
}
document.addEventListener('visibilitychange',()=>{
 clearTimeout(timer)
 if(!document.hidden)poll()
})

$('pause').onclick=()=>state&&edit({op:'pause',value:state.jumpTo?true:!state.paused})
$('speed').onchange=e=>edit({op:'speed',value:+e.target.value})
$('duration').oninput=e=>{
 const rate=rates[Number(e.target.value)]
 dragCount++
 sliding=rate!==state.speed
 displayRate(rate)
}
$('duration').onpointercancel=()=>{sliding=false;displayRate(state.speed)}
$('duration').onchange=e=>{
 const token=++dragCount
 edit({op:'speed',value:rates[Number(e.target.value)]}).then(()=>{
   if(token===dragCount){sliding=false;displayRate(state.speed)}
 })
}
$('until').onchange=async e=>{
 if(!e.target.value)return
 const value=Number(e.target.value)
 e.target.disabled=true
 await edit({op:'until',value})
 e.target.value='';e.target.disabled=false
}
$('zoom').onclick=()=>{const z=state.plots[selected];look(z.x,z.y,8)}
document.querySelectorAll('[data-op]').forEach(b=>b.onclick=()=>edit({op:b.dataset.op,plot:selected}))
let start
canvas.addEventListener('pointerdown',e=>start=e.isPrimary&&e.button===0?[e.clientX,e.clientY]:null)
canvas.addEventListener('pointercancel',()=>{start=null})
canvas.parentElement.addEventListener('pointerdown',e=>{if(!e.isPrimary)start=null},true)
canvas.addEventListener('pointermove',e=>{
 if(start&&Math.hypot(e.clientX-start[0],e.clientY-start[1])>4)start=null
})
canvas.addEventListener('pointerup',e=>{
 if(!state||!start||Math.hypot(e.clientX-start[0],e.clientY-start[1])>5)return
 if($('cameraMode').value==='walk')return
 // El segundo toque de un doble clic no debe soltar a quien se acaba de escoger.
 if(performance.now()-chosenAt<450)return
 const box=canvas.getBoundingClientRect()
 pick((e.clientX-box.left)*2/box.width-1,1-(e.clientY-box.top)*2/box.height)
})
// Mando de juego (mando.js): elige lo que está en la mira del centro.
canvas.addEventListener('mando',e=>{
 if(e.detail==='elegir'&&state)pick(0,0)
 if(e.detail==='mover'&&(tracked||chosen))release()
 if(e.detail==='atras'&&why.uid){why.close();e.preventDefault()}
})
function pick(x,y){
 const ray=new T.Raycaster()
 ray.setFromCamera({x,y},camera)
 if(boot.lab){
   const uid=hitPerson(ray.ray,humanRoots(),view,grid.physics,tracked)
   if(uid){
     if(!cut)accompany(uid)
     // En una pantalla angosta el panel taparía a la persona: queda en el botón «¿Por qué?».
     if(cut||innerWidth>810)ask(uid)
     return
   }
 }
 if(view.hit(ray.ray))return
 const index=hitPlot(ray.ray,plots)
 if(index>=0)choose(index)
}
canvas.addEventListener('dblclick',e=>{
 if($('cameraMode').value==='walk'||performance.now()-chosenAt<900)return
 const rect=canvas.getBoundingClientRect(),ray=new T.Raycaster()
 ray.setFromCamera({x:2*(e.clientX-rect.left)/rect.width-1,y:1-2*(e.clientY-rect.top)/rect.height},camera)
 const point=ray.ray.intersectPlane(new T.Plane(vec(0,0,1),0),vec())
 if(point)look(point.x,point.y,Math.max(4,Math.min(28,12/camera.zoom)))
})
let roots=[]
const humanRoots=()=>roots
const contextual=interaction(grid.physics,view,ask,choose,resting)
hover(canvas,{extra,camera:()=>camera,state:()=>state,plots,roots:humanRoots,view,physics:grid.physics,tracked:()=>tracked,walking:()=>$('cameraMode').value==='walk'})
$('followWhy').onclick=()=>{const uid=chosen||tracked&&uidOf(tracked.person);if(uid)why.open(uid)}
$('followWhy').hidden=!!cut
const factoryDestinations=workshopMenu($('destinations'))
const tourFrame=visit(canvas,controls,()=>state,release,!cut&&boot.town&&boot.shop)
// Primera entrada de cada cuenta: la visita guiada arranca sola, una vez.
window.matuyaSesion?.then(s=>{
 if(!s||s.visita||$('visit').hidden)return
 const wait=setInterval(()=>{
  if(!state)return
  clearInterval(wait)
  $('visit').click()
  fetch('cuenta/visita',{method:'POST',headers:{'X-Campo':'1'}})
 },500)
})
state=boot
restoreScene()
await startup.stage('Leyendo el estado del campo…')
updateField(boot)
await startup.stage('Situando a los habitantes…')
updatePeople(boot)
focusLink()

await startup.stage('Preparando la vista…')
ambience.prepareSky()
// El motor omite night al mediodía incluso con los turnos activados.
const hasShifts=!!(boot.night||boot.town&&boot.lab?.flags?.rhythms)
const oven=hasShifts?drawNight.prepare():null
let firstFrame=true,precompile=true,compiling=false,releaseWarmup
const position=vec()
const projection=new T.Matrix4(),frustum=new T.Frustum()
let last=0,rest=0,animationTime=0
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
for(const event of ['input','change','click','visibilitychange','pointerdown','keydown']){
 document.addEventListener(event,()=>{invalidate=true},true)
}
canvas.addEventListener('webglcontextrestored',()=>{
 renderer.shadowMap.needsUpdate=true
 invalidate=true
})
renderer.setAnimationLoop(now=>{
 if(document.hidden||compiling){graphics.reset();return}
 const dt=Math.min(100,now-last);last=now
 const stopped=state.paused||!!state.error||!!cut||update.pending
 if(!stopped){graphics.frame(now);animationTime+=dt}
 else graphics.reset()
 if(!stopped||actorsDirty){
   actorsDirty=false
   trucks.frame(dt,now)
   passers.begin()
   for(const a of riders)step(a,now,passers,dt,floor,stopped)
   for(const a of walkers)step(a,now,passers,dt,floor,stopped)
   for(const m of residents.models())step(m,now,passers,dt,floor,stopped)
 }
 if(!$('foot').hidden&&(!stopped||invalidate))grid.physics.people($('actors').checked?humanRoots():[])
 tourFrame(dt)
 escort()
 const changed=view.frame(now,dt)||graphics.changed()
 // Con el reloj parado la cámara, los paneles y la visita siguen respondiendo.
 // No repetir el mismo dibujo si está en pausa o en un corte del archivo.
 if(invalidate||changed||!stopped){rest=now;invalidate=false}
 if(stopped&&now-rest>220){meter(true);return}
 const visible=q=>Math.abs(q.x)<1.1&&Math.abs(q.y)<1.15&&Math.abs(q.z)<1&&view.centered(q)
 const vegetation=$('crops').checked
 const people=$('actors').checked
 const isolated=$('isolate').checked
 clipScenery(isolated)
 ambience.frame(camera,controls.target,animationTime,stopped||reduced.matches)
 drawWaste.frame(dt,stopped,reduced.matches)
 const q=graphics.value
 detail(view,camera,changed,q.reach)
 if(changed){
   frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
   const home=position.set(state.land?0:-7.62,5.03,1.6).project(camera)
   $('home').style.left=(1+home.x)*50+'%';$('home').style.top=(1-home.y)*50+'%'
 }
 trucks.detail(detailView,frustum,changed)
 fields.frame(view,camera,frustum,lab,reduced.matches?0:animationTime,vegetation,39,q.foliage,q.reach)
 residents.frame(view,camera,visible,people,tracked)
 view.space.people(changed)
 // A poca distancia los nombres de las familias del primer plano pueden
 // tapar la cara de un vecino. Desplazar el rótulo, no a la persona.
 const closeLabels=(camera.isPerspectiveCamera||view.pixels()>=42)&&$('names').checked
 if(closeLabels&&people)for(const root of roots){
   if(root.userData.indoors||root.userData.absent)continue
   const size=view.pixels(root.position)*root.scale.z
   if(size<22)continue
   position.copy(root.position);position.z+=.91*root.scale.z
   position.project(camera)
   if(Math.abs(position.z)>1||!view.centered(position))continue
   view.space.protect((1+position.x)*view.width/2,(1-position.y)*view.height/2,.22*size)
 }
 if(changed||closeLabels)families.frame(camera,view)
 for(const a of agents.values()){
   const {root}=a
   const size=view.pixels(root.position)
   position.copy(root.position);position.z+=.57*root.scale.z
   root.visible=people&&!a.unplaced&&!a.absent&&!a.indoor&&a.person.action!=='Ambulancia en camino'&&visible(position.project(camera))
   if(!root.visible){if(!a.tag.hidden)a.tag.hidden=true;continue}
   if(!a.moving&&a.milking)root.rotation.z=Math.atan2(a.milking.x-root.position.x,root.position.y-a.milking.y)
   if(!a.moving&&a.gathering)root.rotation.z=Math.atan2(-a.target.x,a.target.y)
   if(a.helping!=null&&!a.moving){
     const patient=agents.get(a.helping)
     if(patient?.ready&&!patient.absent){
       const p=patient.root.position
       root.rotation.z=Math.atan2(p.x-root.position.x,root.position.y-p.y)
     }
   }
   figures.collect(a,size,tracked)
   if(size*root.scale.z<(agents.size<=13?11:20)||a.inside){if(!a.tag.hidden)a.tag.hidden=true;continue}
   const pos=position.copy(root.position)
   pos.z+=(a.seated&&!a.person.riding?.90:1.16)*root.scale.z+.08
   pos.project(camera)
   let hidden=!view.textVisible(pos)||Math.abs(pos.z)>1
   if(!hidden){
     const x=(1+pos.x)*view.width/2,y=(1-pos.y)*view.height/2
     hidden=!view.space.reserve(x,y,18+a.tag.textContent.length*6.1)
   }
   if(a.tag.hidden!==hidden)a.tag.hidden=hidden
   if(hidden||!changed&&pos.x===a.screenX&&pos.y===a.screenY)continue
   a.screenX=pos.x;a.screenY=pos.y
   a.tag.style.left=(1+pos.x)*50+'%';a.tag.style.top=(1-pos.y)*50+'%'
 }
 services.frame(people?roots:[])
 yard.frame(people?roots:[],detailView,camera,frustum,animationTime,stopped||reduced.matches,changed,q.foliage)
 figures.draw(animationTime)
 lab.frame(camera,agents)
 focusDepth.value=tracked?camera.position.distanceTo(controls.target):0
 contextual(camera,state,humanRoots,plots,barriers)
 if(precompile){
   precompile=false
   const closeups=[...figures.closeups,{material:fields.cropMaterial}]
   if(state.lab?.flags?.sinMagia)closeups.push(...yard.closeups)
   if(state.traffic||state.shop)closeups.push({material:trucks.cargoMaterial,instanced:false})
   if(oven)closeups.push({object:oven})
   const ready=release=>{
     releaseWarmup=release
     compiling=false;last=performance.now()
     invalidate=actorsDirty=true
     graphics.reset()
   }
   compiling=true
   startup.stage('Preparando luces y sombras…').then(()=>{
     if(!warmShaders(renderer,scene,camera,ready,closeups))ready()
   })
   return
 }
 renderer.render(scene,camera)
 if(firstFrame){
   firstFrame=false
   releaseWarmup?.()
   releaseWarmup=null
   startup.done()
   started=true
   schedule()
 }
 meter(stopped)
})
