import * as T from 'three'
import {OrbitControls} from './vendor/OrbitControls.js'
import {landscape3D} from './archivo-3d.js'
import {outdoorFurniture} from './paso-libre.js'
import {shifts,serviceTitle,serviceNote} from './turnos.js'

const $=id=>document.getElementById(id)
document.title='Matuya · Repetición'
document.querySelectorAll('style,link[rel=stylesheet]:not([href^="selectores.css"],[href^="cabecera.css"])').forEach(x=>x.remove())
const style=document.createElement('link')
style.rel='stylesheet';style.href='replay.css?v=31';document.head.append(style)
document.body.innerHTML=`
<header data-page="repeticion"><span data-state>Solo lectura · reloj independiente</span>
<a href="campo.html" data-go="campo">En vivo</a><a href="estudio.html?view=community" data-go="estudio">Comunidad</a>
<div data-tools><button type="button" id="pick">Abrir archivo</button><input id="open" type="file" accept=".json" hidden><button disabled id="save" class="mh-accent">Guardar episodio</button></div></header>
<main><section><canvas id="scene"></canvas><b id="stamp">Consultando el archivo…</b><div id="hint">Arrastra para girar · Pellizca para acercar · Dos dedos para desplazar</div></section>
<aside><h2>Explorar fenómenos</h2>
<div id="error" role="alert"></div>
<select id="events" aria-label="Fenómenos recientes"></select>
<div class="line"><button id="recent">Última hora</button><button id="example" hidden>Plaza · día 385</button><button id="center">Plaza</button><button id="wide">Pueblo</button></div>
<h3>Seguir a una persona</h3><select id="who" aria-label="Persona"></select>
<div id="reason">Selecciona un habitante para ver su actividad.</div>
<p id="notes"></p>
<h3>Historia del pueblo</h3>
<select id="site" aria-label="Lugar"></select>
<small>Máximo simultáneo · minutos-persona por día. Elige una barra para ver el pico disponible.</small>
<div id="trend"></div>
<h3>Recortar episodio</h3>
<div class="line"><label>Desde el paso<input id="from" type="number"></label><label>Hasta el paso<input id="to" type="number"></label></div>
<p><button id="apply">Abrir intervalo</button> <button id="copy">Copiar enlace</button></p>
<small id="available"></small><h3>Registro</h3><p id="range"></p><small>Posiciones por minuto. Los gestos y movimientos intermedios se ilustran en 3D. El archivo incluye identidades simuladas y sus motivos.</small>
<p><small>SHA-256 del episodio</small></p><code id="digest"></code></aside></main>
<footer><button id="prev" aria-label="Minuto anterior">−1 min</button><button id="play">▶ Reproducir</button><button id="next" aria-label="Minuto siguiente">+1 min</button>
<input type="range" id="rail" min="0" max="1" value="0" step="1" aria-label="Minuto del episodio">
<select id="rate" aria-label="Velocidad"><option value=".1">0,1×</option><option value=".25" selected>0,25×</option><option value=".5">0,5×</option><option value="1">1×</option><option value="2">2×</option><option value="8">8×</option></select>
<label><input type="checkbox" id="loop"> Repetir</label><small>1× = 1 min/s</small></footer>`
window.matuyaHeader()
$('pick').onclick=()=>$('open').click()
const names={mercado:'Mercado',plaza:'Plaza',horno:'Panadería',cafe:'Café bar',escuela:'Escuela'}
const hm=m=>[Math.floor(m/60),m%60].map(v=>String(v).padStart(2,'0')).join(':')
const date=f=>'Día '+f.day+' · '+hm(f.minute)
const label=(tick,d,t,name)=>'D'+d+' · '+hm(t)+' · '+name
const params=new URLSearchParams(location.search)
let catalog,doc,raw,position=0,playing=false,previous=-1,last=0,sequence=0,follow='',local=false
const canvas=$('scene'),renderer=new T.WebGLRenderer({canvas,antialias:true})
renderer.setPixelRatio(Math.min(devicePixelRatio,1.6))
const camera=new T.PerspectiveCamera(42,1,.08,600)
camera.up.set(0,0,1)
const orbit=new OrbitControls(camera,canvas)
orbit.maxPolarAngle=1.5;orbit.minDistance=.84;orbit.maxDistance=235
const v=(...args)=>new T.Vector3(...args)
function focus(x,y,d=12){
 orbit.target.set(x,y,.48)
 camera.position.set(x+d*.23,y-d*.79,.5+d*.62)
 orbit.update()
}
focus(0,0,32)
let dirty=true,film,layout,arrivals={}
const duties=new Map()
window.addEventListener('matuya-recursos',()=>{dirty=true})
orbit.addEventListener('change',()=>{dirty=true})
canvas.addEventListener('webglcontextrestored',()=>{dirty=true;renderer.shadowMap.needsUpdate=true})
new ResizeObserver(()=>{
 dirty=true
 const w=canvas.clientWidth,h=canvas.clientHeight
 if(w&&h){
   camera.aspect=w/h;camera.updateProjectionMatrix()
   if(film)film.quality.resize(w,h)
   else renderer.setSize(w,h,false)
 }
}).observe(canvas)
function landscape(key){
 if(key===layout)return
 film?.dispose()
 film=landscape3D(renderer,camera,orbit,doc.layouts[key],focus)
 layout=key
}
function track(reset=false){
 const f=doc.frames[Math.floor(position)]
 const a=f.actors.find(a=>a[0]===follow)
 if(!a){$('reason').textContent='Elige una persona para ver su actividad y su motivo.';return}
 const h=doc.layouts[f.layout].homes[a[3]-1]
 const x=a[4]??h?.x,y=a[5]??h?.y
 if(reset&&Number.isFinite(x))focus(x,y,2.72)
 const post=duties.get(a[0])
 $('reason').textContent=[a[0]+' · '+a[1]+' años · H'+a[3],serviceTitle(post,a[6]||'Sin actividad'),serviceNote(post),a[7],a[9],a[11]>=0?'Parcela '+(a[11]+1):'', 'Energía '+a[8].toFixed(1),a[4]==null?'Sin posición exterior · referencia del hogar':''].filter(Boolean).join('\n')
}
function renderFrame(){
 const i=Math.floor(position),u=position-i,f=doc.frames[i],g=doc.frames[i+1]||f
 landscape(f.layout)
 if(i!==previous){
   const stage={tick:f.tick,minute:f.minute,night:{places:f.places},
     farmers:f.actors.map(a=>({uid:a[0],home:a[3],x:a[4],y:a[5],indoors:a[4]==null,action:a[6]}))}
   film.night(stage)
   if(previous!==i-1||!i)arrivals={}
   duties.clear()
   const service=shifts(stage,film.grid.fronts,null,arrivals)
   film.grid.physics.displays(outdoorFurniture(stage))
   $('stamp').textContent=date(f)+' · Paso '+f.tick
   $('rail').value=i
   $('notes').textContent=[...f.events.map(e=>e.kind+' · '+e.text),...Object.entries(f.counts).filter(([,n])=>n).map(([k,n])=>names[k]+' · '+n)].join(' · ')
   const next=new Map(g.actors.map(a=>[a[0],outside(a,g)]))
   const actors=[]
   for(const a of f.actors){
     const from=outside(a,f)
     if(!from)continue
     const [uid,age,sex]=a,[x,y]=from,[u,v]=next.get(uid)||from
     const person={uid,age,sex,x,y,u,v,action:a[6],reason:a[7],gait:a[10],effect:a[12]}
     const post=service(person)
     if(post)duties.set(uid,post)
     actors.push({...person,service:post})
   }
   film.frame(i,f.minute,actors,f.crops,f.day)
   track()
   previous=i
 }
 film.draw(u,(f.tick+u)*1000,follow)
}
function outside(a,f){
 if(a[6]==='En la huerta'){
   const h=doc.layouts[f.layout].homes[a[3]-1]
   if(h)return [h.x+.54,h.y-1.16]
 }
 return a[4]!=null&&a[5]!=null?[a[4],a[5]]:null
}
function play(on){dirty=true;playing=on;last=performance.now();$('play').textContent=playing?'Ⅱ Pausar':'▶ Reproducir'}
function step(delta){
 if(!doc)return
 play(false);position=Math.max(0,Math.min(doc.frames.length-1,Math.floor(position)+delta))
}
$('play').onclick=()=>{if(!doc)return;if(position>=doc.frames.length-1)position=0;play(!playing)}
$('next').onclick=()=>step(1);$('prev').onclick=()=>step(-1)
$('rail').oninput=()=>{play(false);position=+$('rail').value}
$('who').onchange=()=>{dirty=true;follow=$('who').value;track(true)}
function center(x,y,d){follow='';$('who').value='';focus(x,y,d);if(doc)track()}
$('center').onclick=()=>center(0,0,24)
$('wide').onclick=()=>center(0,0,165)
document.addEventListener('visibilitychange',()=>{last=performance.now()})
renderer.setAnimationLoop(now=>{
 if(!doc||document.hidden||!playing&&!dirty){film?.quality.reset();return}
 if(playing)film?.quality.frame(now)
 if(playing){
   position+=Math.max(0,Math.min(250,now-last))*Number($('rate').value)/1000
   if(position>=doc.frames.length-1){
     if($('loop').checked)position=0
     else{position=doc.frames.length-1;play(false)}
   }
 }
 last=now
 dirty=false
 renderFrame()
})
function error(e){$('error').textContent=e.message}
async function parse(text){
 const json=JSON.parse(text)
 const start=text.indexOf(',"data":')+8
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text.slice(start,-1)))
 const hex=Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('')
 if(text!=='{"sha256":"'+hex+'","data":'+text.slice(start,-1)+'}'||hex!==json.sha256)throw Error('La huella del episodio no coincide.')
 const d=json.data
 const invalid=()=>{throw Error('Formato de episodio no admitido.')}
 if(d.version!==1||!d.frames?.length||d.frames.length>121)invalid()
 const finite=x=>typeof x==='number'&&Number.isFinite(x)&&Math.abs(x)<10000
 for(const map of Object.values(d.layouts)){
   if(!(map.town.rings>0&&map.town.rings<=50&&map.town.pitch>0&&map.town.core>0&&map.town.half<=300)||map.homes.length>2000||map.plots.length>2500)invalid()
   if(![map.town.core,map.town.pitch,map.town.half,map.town.rings].every(finite))invalid()
   if(map.town.borde!=null&&!(map.town.borde>=map.town.half&&map.town.borde<=300))invalid()
   for(const p of [...map.homes,...map.plots])if(!finite(p.x)||!finite(p.y))invalid()
 }
 for(const [i,f] of d.frames.entries()){
   if(!Number.isSafeInteger(f.tick)||!Number.isSafeInteger(f.minute))invalid()
   if(f.tick!==d.frames[0].tick+i||!Object.hasOwn(d.layouts,f.layout)||f.actors.length>2500||f.crops.length!==d.layouts[f.layout].plots.length)invalid()
   for(const [k,g] of f.crops)if(!['empty','rice','corn','yam','beans','banana','cassava','ahuyama'].includes(k)||!finite(g))invalid()
   for(const a of f.actors)if(!/^[A-Za-z]\d+$/.test(a[0])||!finite(a[8])||!finite(a[1])||a[4]!=null&&(!finite(a[4])||!finite(a[5])))invalid()
   if(!Array.isArray(f.events)||!Array.isArray(f.places)||!f.counts)invalid()
 }
 return json
}
async function load(text,anchor,place,seq,file=false){
 const parsed=await parse(text)
 if(seq!==sequence)return
 play(false);raw=text;doc=parsed.data;local=file
 const first=doc.frames[0],end=doc.frames.at(-1)
 position=Math.min(doc.frames.length-1,Math.max(0,(anchor??first.tick)-first.tick))
 previous=-1;layout=null
 $('rail').max=doc.frames.length-1
 $('rail').value=position
 $('save').disabled=false
 $('from').value=first.tick;$('to').value=end.tick
 $('copy').disabled=local
 $('apply').disabled=!catalog
 $('copy').textContent='Copiar enlace'
 $('play').disabled=first===end
 $('error').textContent=''
 $('digest').textContent=parsed.sha256
 $('range').textContent=(local?'Archivo local · ':'')+date(first)+' → '+date(end)+' · '+doc.frames.length+' muestras'
 const roster=[...new Set(doc.frames.flatMap(f=>f.actors.map(a=>a[0])))].sort((a,b)=>a.localeCompare(b,'es',{numeric:true}))
 $('who').replaceChildren(new Option('Cámara libre',''),...roster.map(u=>new Option(u,u)))
 follow=place?.startsWith('@')?place.slice(1):''
 if(!roster.includes(follow))follow=''
 $('who').value=follow
 if(follow)track(true)
 else if(Object.hasOwn(names,place)){const [x,y]=doc.sites[place];focus(x,y,13)}
 else focus(0,0,32)
 if(file==='example'){
   history.replaceState(null,'','?replay=plaza')
   $('range').textContent='Ejemplo guardado · '+date(first)+' → '+date(end)
 }else if(!file){
   const url=new URLSearchParams({replay:anchor,start:first.tick,end:end.tick,place:place||''})
   history.replaceState(null,'','?'+url)
 }else history.replaceState(null,'','?replay=last')
}
async function show(anchor,place='',start,end){
 if(!catalog?.last&&catalog?.last!==0)return
 const id=++sequence
 play(false)
 start=start??Math.max(catalog.first,anchor-20)
 end=end??Math.min(catalog.last,anchor+40)
 $('error').textContent='Cargando episodio…'
 try{
   const r=await fetch('replay?'+new URLSearchParams({start,end}))
   if(!r.ok)throw Error((await r.json()).error)
   await load(await r.text(),anchor,place,id)
 }catch(e){if(id===sequence)error(e)}
}
function trend(){
 const key=$('site').value
 const rows=catalog.days.filter(r=>r[1]===key),max=Math.max(1,...rows.map(r=>r[2]))
 $('trend').replaceChildren(...rows.map(([d,k,n,t,sum])=>{
   const btn=document.createElement('button')
   btn.textContent='Día '+d+' · '+n+' personas · '+sum+' min-persona'
   btn.style.setProperty('--v',100*n/max+'%')
   btn.disabled=t<catalog.first
   btn.onclick=()=>show(t,k)
   return btn
 }))
 if(!rows.length)$('trend').textContent='Sin actividad registrada.'
}
$('site').replaceChildren(...Object.entries(names).map(([k,name])=>new Option(name,k)))
$('site').onchange=trend
$('events').onchange=()=>{
 if(!$('events').value)return
 const [k,,,title,place]=catalog.marks[+$('events').value]
 if(Object.hasOwn(names,place)){$('site').value=place;trend()}
 show(k,place)
}
$('save').onclick=()=>{
 const a=document.createElement('a')
 a.download='Matuya-'+doc.frames[0].tick+'-'+doc.frames.at(-1).tick+'.json'
 a.href=URL.createObjectURL(new Blob([raw],{type:'application/json'}))
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
$('open').onchange=async e=>{
 const file=e.target.files[0]
 if(!file)return
 const id=++sequence
 try{
   if(file.size>32*1024*1024)throw Error('El archivo supera 32 MiB.')
   await load(await file.text(),null,'',id,true)
 }catch(e){error(e)}
 e.target.value=''
}
async function index(initial=false){
 try{
   const r=await fetch('replay')
   if(!r.ok)throw Error('No se pudo consultar el registro.')
   catalog=await r.json()
   $('example').hidden=!catalog.example
   if(catalog.error)throw Error('El registro informa de un error. Revisa el servidor.')
   if(catalog.first==null)throw Error('Aún no hay minutos registrados. Activa las series horarias del Laboratorio.')
   $('available').textContent='Pasos '+catalog.first+' a '+catalog.last+' · Hasta 121 muestras consecutivas.'
   $('events').replaceChildren(new Option('Elegir momento…',''),...catalog.marks.map((m,i)=>new Option(label(...m),i)))
   if(catalog.days.length)$('site').value=catalog.days[0][1]
   trend()
   if(initial&&params.get('replay')==='plaza')return example()
   if(initial&&local)return
   if(initial&&/^\d+$/.test(params.get('replay'))){
     const k=Number(params.get('replay'))
     if(k<catalog.first||k>catalog.last)throw Error('Este minuto no está disponible. Abre un archivo guardado o la última hora.')
     return show(k,params.get('place'),params.has('start')?+params.get('start'):undefined,params.has('end')?+params.get('end'):undefined)
   }
   const start=Math.max(catalog.first,catalog.last-60)
   const mark=catalog.marks.find(m=>m[0]>=start&&m[4])
   return show(start,mark?.[4],start,catalog.last)
 }catch(e){error(e);$('stamp').textContent='Archivo de Matuya'}
}
$('recent').onclick=()=>index()
$('apply').onclick=()=>{
 const a=$('from').valueAsNumber,b=$('to').valueAsNumber
 if(!catalog||![a,b].every(Number.isSafeInteger)||a<catalog.first||b>catalog.last||b<a||b-a>120)return error(Error('Elige hasta 121 muestras dentro del intervalo disponible.'))
 show(a,follow?'@'+follow:'',a,b)
}
$('copy').onclick=async()=>{
 if(!doc||local)return
 const q=new URLSearchParams({replay:doc.frames[Math.floor(position)].tick,start:doc.frames[0].tick,end:doc.frames.at(-1).tick,place:follow?'@'+follow:'',rate:$('rate').value})
 history.replaceState(null,'','?'+q)
 try{await navigator.clipboard.writeText(location.href);$('copy').textContent='Enlace copiado'}
 catch{error(Error('Copia la dirección actual desde el navegador.'))}
}
if([...$('rate').options].some(o=>o.value===params.get('rate')))$('rate').value=params.get('rate')
async function example(){
 const seq=++sequence
 try{
   const response=await fetch('replay/example')
   if(!response.ok)throw Error('Ejemplo no instalado.')
   await load(await response.text(),null,'plaza',seq,'example')
 }catch(e){error(e)}
}
$('example').onclick=example

index(true)
