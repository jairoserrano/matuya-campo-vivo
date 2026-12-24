import * as T from 'three'

const $=id=>document.getElementById(id)
const num=x=>Number(x).toLocaleString('es-CO',{maximumFractionDigits:1})
const sum=o=>Object.values(o||{}).reduce((a,b)=>a+b,0)
const crops={corn:'Maíz',beans:'Fríjol',banana:'Plátano',rice:'Arroz',yam:'Ñame',cassava:'Yuca',ahuyama:'Ahuyama'}
function stops(w){
 const all=w.homes.flatMap(h=>h.relatives)
 const night=w.night?.places||[]
 const busy=night.filter(p=>p.staff+p.visitors).sort((a,b)=>b.staff+b.visitors-a.staff-a.visitors)[0]
 const active=w.farmers.find(a=>a.focus>=0&&!a.indoors&&a.progress>0)
 const plot=active?.focus??w.plots.findIndex(z=>z.crop!=='empty'&&z.dry)
 const i=plot<0?Math.max(0,w.plots.findIndex(z=>z.crop!=='empty')):plot
 const delivery=w.neighborhood?.rows?.[0]
 const id=delivery?.target??w.homes.find(h=>h.relatives.length)?.id??1
 const home=w.homes[id-1]
 const child=all.find(a=>a.mapX!=null&&['Juego compartido','Explorando'].includes(a.action))
 const list=[
  [0,0,44,'El pueblo',s=>{
    const people=s.farmers.concat(s.homes.flatMap(h=>h.relatives))
    return people.length+' habitantes en '+s.homes.length+' hogares · '+people.filter(a=>a.action==='Durmiendo').length+' durmiendo'
  }],
  [0,0,15,'Plaza mayor',s=>s.farmers.filter(a=>!a.indoors&&Math.abs(a.x)<8.6&&Math.abs(a.y)<5.8).length+' trabajadores en la plaza · '+s.farmers.filter(a=>!a.indoors).length+' al aire libre en el pueblo'],
  [-6,9,11,'Mercado',s=>num(sum(s.shop.stock))+' kg en inventario · '+num(s.shop.cash)+' UM en caja'],
  [17,9,12,'Escuela',s=>s.homes.flatMap(h=>h.relatives).filter(r=>r.action==='En la escuela').length+' estudiantes en clase · '+s.homes.flatMap(h=>h.relatives).filter(r=>r.age>=5&&r.age<18).length+' residentes de 5 a 17 años'],
  [w.plots[i].x,w.plots[i].y,7,'Parcela '+(i+1),s=>{
    const z=s.plots[i],worker=s.farmers.find(a=>a.focus===i&&!a.indoors&&a.progress>0)
    return (crops[z.crop]||'Sin cultivo')+' · '+num(z.growth)+' % de crecimiento · '+num(z.water)+' % de agua'+(worker?' · '+worker.uid+' '+worker.action:'')
  }],
  [home.x,home.y,7,'Hogar H'+id,s=>{
    const h=s.homes[id-1]
    return (h.members.length+h.relatives.length)+' personas · '+num(sum(h.pantry))+' kg en despensa'
  }],
  [9,10,12,'Casa comunal',s=>{
    const a=s.neighborhood
    return a?'Ayuda del día '+a.day+' · '+a.deliveries+' de '+a.requests+' hogares solicitantes atendidos · '+num(a.kg)+' kg compartidos':'La ronda de despensas se organiza a las 16:30. Aún no hay un balance.'
  }],
  [1.5,11,12,'Alcaldía',s=>num(s.society.state.budget)+' UM de presupuesto · '+num(s.society.state.spent)+' UM de gasto registrado']
 ]
 if(delivery){
   const donor=w.homes[delivery.source-1]
   list.splice(6,0,[donor.x,donor.y,7,'Red de apoyo · día '+w.neighborhood.day,s=>
     'H'+delivery.source+' compartió '+num(delivery.kg)+' kg de '+(crops[delivery.product]||delivery.product).toLowerCase()+' con H'+delivery.target+' · '+num(sum(s.homes[delivery.source-1].pantry))+' kg disponibles ahora'])
 }
 if(busy)list.splice(2,0,[busy.x,busy.y,8,busy.name,s=>{
   const p=s.night?.places.find(q=>q.key===busy.key)
   return p?p.staff+' en turno · '+p.visitors+' visitantes':'Terminó la actividad'
 }])
 if(child)list.splice(5,0,[child.mapX,child.mapY,6,'Vida infantil · '+child.uid,s=>{
   const r=s.homes.flatMap(h=>h.relatives).find(a=>a.uid===child.uid)
   return r?r.age+' años · '+r.action+' · '+num(r.energy)+' % de energía':'Fuera de seguimiento'
 },child.uid])
 return list
}
export function visit(canvas,controls,world,release,enabled){
 const start=$('visit'),panel=$('tour')
 if(!enabled){start.hidden=true;return ()=>{}}
 let route=[],i=0,elapsed=0,paused=false,from,target,offset
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
 function stop(){
   panel.hidden=true;start.textContent='Visita guiada';route=[]
 }
 function go(index){
   i=(index+route.length)%route.length
   elapsed=0
   from=controls.object.position.clone()
   target=controls.target.clone()
   offset=new T.Vector3(.32,-1,.69).normalize()
   $('tourTitle').textContent=(i+1)+' / '+route.length+' · '+route[i][3]
   update()
 }
 function update(){
   const s=world()
   $('tourData').textContent=route[i][4](s)
   $('tourTime').textContent='Día '+s.day+' · '+[Math.floor(s.minute/60),s.minute%60].map(x=>String(x).padStart(2,'0')).join(':')+(s.paused?' · Mundo en pausa':'')
 }
 start.onclick=()=>{
   if(route.length)return stop()
   if(!world())return
   release()
   $('cameraMode').value='orbit'
   $('cameraMode').dispatchEvent(new Event('change'))
   route=stops(world());panel.hidden=false;paused=false
   start.textContent='Finalizar visita';$('tourPause').textContent='Pausar'
   go(0)
 }
 $('tourPrev').onclick=()=>go(i-1)
 $('tourNext').onclick=()=>go(i+1)
 $('tourPause').onclick=()=>{paused=!paused;$('tourPause').textContent=paused?'Continuar':'Pausar'}
 $('tourEnd').onclick=stop
 for(const ev of ['pointerdown','wheel'])canvas.addEventListener(ev,stop,{passive:true})
 canvas.addEventListener('mando',stop)
 for(const id of ['cameraMode','follow','destinations','sector','parcel'])$(id)?.addEventListener('change',stop)
 $('map').addEventListener('click',stop)
 window.addEventListener('keydown',e=>{if(['Escape','w','a','s','d','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))stop()})
 let tick
 return dt=>{
   if(!route.length||document.hidden)return
   if(tick!==world().tick){tick=world().tick;update()}
   if(paused&&elapsed>=2400)return
   elapsed+=dt
   if(elapsed>=10500){
     if(i===route.length-1)return stop()
     go(i+1)
   }
   const [x,y,d]=route[i]
   const actor=route[i][5]&&world().homes.flatMap(h=>h.relatives).find(a=>a.uid===route[i][5])
   const dest=new T.Vector3(actor?.mapX??x,actor?.mapY??y,0)
   const u=reduced?1:Math.min(1,elapsed/2400),f=u*u*(3-2*u)
   const delta=offset.clone().applyAxisAngle(new T.Vector3(0,0,1),reduced?0:elapsed*.000045).multiplyScalar(d)
   controls.target.lerpVectors(target,dest,f)
   controls.object.position.lerpVectors(from,dest.clone().add(delta),f)
   controls.object.position.z+=Math.sin(f*Math.PI)*Math.min(38,target.distanceTo(dest)*.55)
   controls.update()
 }
}
