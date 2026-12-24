// Al pasar el cursor por el mapa, un rótulo dice qué es cada cosa: persona, casa, fábrica,
// gallinero, potrero, parcela, lugar del pueblo o bosque. Solo lee el estado que ya trae /live.
import * as T from 'three'
import {places} from './territory.js'
import {hitPerson} from './multitud.js'
import {hitPlot} from './parcelas.js'
import {status} from './contadores.js'

const CROP={yam:'Ñame',rice:'Arroz',banana:'Plátano',corn:'Maíz',beans:'Fríjol',cassava:'Yuca',ahuyama:'Ahuyama',empty:'Sin cultivo'}
const SIDE=['La Loma','La Vega']
const PLANT={
 bloquera:['Bloquera','Hace bloques de cemento para reparar casas; los vende a la ferretería o directo a los hogares','bloques'],
 compostera:['Compostera','Hace compost con residuos de cosecha; sustituye al abono químico','bultos de compost'],
 quesera:['Quesera','Compra leche a los hogares y hace queso','kg de queso'],
 molino:['Molino','Muele maíz de los hogares para la tienda','kg de harina'],
 trapiche:['Trapiche','Prensa palma y saca aceite para la tienda','kg de aceite'],
 aserradero:['Aserradero','Saca tablas de los troncos que quedan al abrir monte','unidades de tabla']
}
const ground=new T.Plane(new T.Vector3(0,0,1),0)
const n=(v,d=0)=>Number(v||0).toLocaleString('es-CO',{maximumFractionDigits:d})

// Usar la misma condición de visibilidad que granja.js. Una fábrica puede
// mudarse o desaparecer al cambiar el escenario sin recargar el visor.
const located=p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y)
const factories=w=>w.lab?.flags?.sinMagia?w.fabricas?.plants:null
export function workshopMenu(select){
 const entries=new Map()
 return w=>{
   const plants={...factories(w)}
   if(w.lab?.flags?.energia&&w.energia?.plant)plants.energia={...w.energia.plant,title:'Planta de energía'}
   if(w.lab?.flags?.cementerio&&w.cementerio?.site)plants.cementerio={...w.cementerio.site,title:'Cementerio'}
   for(const [key,option] of entries)if(!located(plants[key])){
     option.remove()
     entries.delete(key)
   }
   for(const [key,p] of Object.entries(plants)){
     if(!located(p))continue
     const value='fab:'+p.x+','+p.y
     const title=p.title||'Fábrica · '+(PLANT[p.kind]?.[0]||p.kind)+' · '+(SIDE[p.side]||'')
     const option=entries.get(key)
     if(!option){
       const item=new Option(title,value)
       select.add(item);entries.set(key,item)
     }else{
       if(option.value!==value)option.value=value
       if(option.text!==title)option.text=title
     }
   }
 }
}

export function hover(canvas,{extra,camera,state,plots,roots,view,physics,tracked,walking}){
 const tip=document.createElement('div')
 tip.id='hoverTip';tip.setAttribute('role','tooltip');tip.hidden=true
 tip.style.cssText='position:fixed;z-index:30;pointer-events:none;max-width:300px;padding:7px 10px;border-radius:8px;background:rgba(18,38,33,.94);color:#f4efe2;font:12.5px/1.4 system-ui,sans-serif;white-space:pre-line;box-shadow:0 4px 14px rgba(0,0,0,.35)'
 document.body.append(tip)
 const ray=new T.Raycaster(),point=new T.Vector3()
 tip.style.maxWidth='min(300px, calc(100vw - 36px))'
 let pending=null,last='',job=0
 function hide(){
   if(job)cancelAnimationFrame(job)
   job=0;pending=null;tip.hidden=true;last=''
 }
 function person(w,uid){
   const f=w.farmers.find(f=>f.uid===uid||f.id===uid||!f.uid&&'C'+f.id===uid)
   const h=f?w.homes?.[f.home-1]:w.homes?.find(h=>h.relatives?.some(r=>r.uid===uid))
   const person=f||h?.relatives.find(r=>r.uid===uid)
   if(!person)return ''
   return (f?'C'+f.id:uid)+(h?' · '+h.name:'')+(person.age!=null?' · '+person.age+' años':'')+'\n'+(person.action||'Sin acción')+(person.cash!=null?'\n'+n(person.cash,1)+' UM':'')+'\nClic: ¿por qué hizo esto?'
 }
 function plant(w,p){
   const [name,what,unit]=PLANT[p.kind]||[p.kind,'','']
   const owner=w.farmers.find(f=>f.id===p.owner)
   const idle=p.workDay!=null&&w.day-p.workDay>2?'\nSin trabajar desde el día '+p.workDay:''
   const family=w.homes?.[owner?.home-1]?.name
   return name+' de C'+p.owner+(family?' · '+family:'')+' · '+(SIDE[p.side]||'')+'\n'+what+'\nEn bodega: '+n(p.stock,1)+' '+unit+' · vendidos '+n(p.sold,1)+(p.kind==='aserradero'?' · '+n(p.logs,1)+' m³ de troncos en patio':'')+idle
 }
 function home(w,h){
   const b=h.bodega||{}
   const stored=['abono','compost','materiales','herramientas'].filter(k=>b[k]>0).map(k=>n(b[k],1)+' '+k).join(', ')
   const a=h.animals||{}
   const calves=(h.herd||[]).filter(c=>w.day-c.born<270).length
   const animals=[a.vacas?a.vacas+' vacas':'',calves?calves+(calves===1?' cría':' crías'):'',a.gallinas?a.gallinas+' gallinas':'',...Object.keys(h.aperos||{})].filter(Boolean).join(', ')
   return 'Casa '+h.name+' · '+(SIDE[h.side]||'')+'\n'+(h.members?.length||0)+' personas · vivienda '+n(h.condition)+' %'+(h.tools!=null?' · '+h.tools+' herramientas':'')+(animals?'\n'+animals:'')+(stored?'\nGuardado: '+stored:'')+(extra?.house(w,h)||'')
 }
 function plot(w,i){
   const z=w.plots[i]
   const who=z.tenant?'arrienda C'+z.tenant:z.owner?'de C'+z.owner:'tierra comunal'
   if(z.use==='potrero'){
     const h=w.homes?.find(h=>h.pasture===i)
     return 'P'+(i+1)+' · Potrero'+(h?' de '+h.name+' · '+((h.animals||{}).vacas||0)+' vacas':'')+'\nPasto para el ganado · '+who
   }
   const guests=w.linderos?.inside?.[i]
   const edge=(guests?'\n'+guests.n+' '+(guests.kind==='ganado'?'reses':guests.kind)+' de una finca vecina se están comiendo el cultivo':'')+
     (z.cerca>5?'\nCercada con postes · '+n(z.cerca)+' %':z.cercaViva?'\nCerca viva sembrada el día '+z.cercaViva:'')
   if(z.use==='palma')return 'P'+(i+1)+' · Palma de aceite\n'+who+' · arrendada a una empresa hasta el día '+z.palmUntil
   return 'P'+(i+1)+' · '+(CROP[z.crop]||z.crop)+(z.stage&&z.crop!=='empty'?' · '+z.stage:'')+'\n'+who+' · suelo '+z.soil+'\nFertilidad '+n(z.fertility)+' % · agua '+n(z.water)+' %'+(z.pest?' · plaga':'')+(z.dry?' · seca':'')+edge
 }
 function describe(e){
   const w=state()
   if(!w||walking())return ''
   const box=canvas.getBoundingClientRect()
   ray.setFromCamera({x:(e.clientX-box.left)*2/box.width-1,y:1-(e.clientY-box.top)*2/box.height},camera())
   const uid=hitPerson(ray.ray,roots(),view,physics,tracked())
   if(uid)return person(w,uid)
   if(!ray.ray.intersectPlane(ground,point))return ''
   const near=(x,y,r)=>Math.hypot(point.x-x,point.y-y)<r
   const scene=extra?.describe(w,point.x,point.y)
   if(scene)return scene
   for(const [kind,b] of Object.entries(w.buses||{})){
     const trip=kind==='Bus'?w.traffic?.cars?.find(c=>c.kind==='Bus'):w.bus
     const at=trip||b,people=trip?.passengers?.length??((trip?.children?.length||0)+(trip?.adults?.length||0))
     if(Math.abs(point.x-at.x)<1.4&&Math.abs(point.y-at.y)<.6)
       return (kind==='Bus'?'Bus público':'Colectivo escolar')+(!trip?' · estacionado\nSale de aquí cuando hay viaje y alguien lo conduce':trip.empty?' · va vacío\nLo llevan al paradero del próximo viaje':' · '+people+' pasajeros')
   }
   for(const p of Object.values(factories(w)||{}))if(located(p)&&near(p.x,p.y,1.1))return plant(w,p)
   const power=w.lab?.flags?.energia&&w.energia?.plant
   if(located(power)&&near(power.x,power.y,1.1))return 'Planta de energía\n'+status(w)+'\nTanque: '+n(w.energia.fuel)+' galones de ACPM'+(w.energia.operators?.length?'\nLa operan '+w.energia.operators.map(i=>'C'+i).join(' y '):'')
   for(const h of w.homes||[]){
     if(w.lab?.flags?.sinMagia&&h.animals?.gallinas&&near(h.x+.9,h.y+1.1,.65))return 'Gallinero de '+h.name+'\n'+h.animals.gallinas+' gallinas · huevos para la casa'
     if(near(h.x,h.y,1.05))return home(w,h)
   }
   for(const p of places)if(near(p.x,p.y,2.4))return p.name
   const i=hitPlot(ray.ray,plots)
   if(i>=0)return plot(w,i)
   const half=w.town?.half
   if(half&&Math.max(Math.abs(point.x),Math.abs(point.y))>half-1)return 'Bosque · monte que se tala para abrir tierra'
   return ''
 }
 function show(){
   const e=pending;pending=null;job=0
   if(!e)return
   const text=describe(e)
   if(!text){hide();return}
   if(text!==last){tip.textContent=text;last=text}
   tip.hidden=false
   const x=Math.max(6,Math.min(e.clientX+14,innerWidth-tip.offsetWidth-6))
   const y=Math.max(6,Math.min(e.clientY+16,innerHeight-tip.offsetHeight-6))
   tip.style.left=x+'px';tip.style.top=y+'px'
 }
 canvas.addEventListener('pointermove',e=>{
   if(e.pointerType!=='mouse'||e.buttons){hide();return}
   if(!job)job=requestAnimationFrame(show)
   pending=e
 })
 canvas.addEventListener('pointerleave',hide)
 canvas.addEventListener('pointerdown',hide)
 canvas.addEventListener('wheel',hide,{passive:true})
 document.getElementById('cameraMode')?.addEventListener('change',hide)
 window.addEventListener('blur',hide)
}
