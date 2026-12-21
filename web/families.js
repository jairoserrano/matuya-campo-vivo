import {receipt} from './trading.js'
import * as T from 'three'

const $=id=>document.getElementById(id)
const money=n=>n.toLocaleString('es-CO',{maximumFractionDigits:1})+' UM'
const time=m=>Math.floor(m/60)+' h '+m%60+' min'
const age=n=>n===0?'bebé':n===1?'1 año':n+' años'

export function households(boot,focus,edit){
 const homes=boot.homes||[]
 $('familyPanel').hidden=!homes.length
 const select=$('familySelect')
 const pins=homes.map(h=>{
   select.add(new Option('Familia '+h.name,h.id))
   const pin=document.createElement('button')
   pin.className='familyPin'
   pin.title='Visitar a la familia '+h.name
   pin.onclick=()=>{select.value=h.id;$('socialTab').click();visit()}
   $('labels').append(pin)
   return {pin,position:new T.Vector3(h.x,h.y,1.8)}
 })
 let current=boot
 function visit(){
   const h=current.homes[Number(select.value)-1]
   focus(h.x,h.y,9)
   display(current)
 }
 select.onchange=visit
 $('visitHome').onclick=visit
 $('careAid').onchange=e=>edit({op:'care',value:e.target.checked})
 function display(w){
   if(!w.homes)return
   current=w
   const people=new Map(w.farmers.map(f=>[f.id,f]))
   const total=w.farmers.length+w.homes.reduce((s,h)=>s+h.relatives.length,0)
   const needed=w.homes.reduce((s,h)=>s+h.target,0)
   const done=w.homes.reduce((s,h)=>s+h.provided,0)
   const h=w.homes[Number(select.value)-1]
   receipt(h)
   if(w.lab){
     let link=$('residents')
     if(!link){link=document.createElement('a');link.id='residents';link.textContent='Explorar generaciones ↗';$('familyMembers').before(link)}
     link.href='generaciones.html?home='+h.id+(location.search.includes('tick=')?'&tick='+w.tick:'')
   }
   const adults=h.members.map(id=>people.get(id))
   const livestock=$('livestock')
   if(livestock){
     const {gallinas=0,vacas=0}=h.animals||{}
     livestock.hidden=!w.lab?.flags?.sinMagia||!h.animals
     const field=w.plots[h.pasture]?.use==='potrero'?'Potrero P'+(h.pasture+1):'Sin potrero asignado'
     livestock.textContent='Granja · '+gallinas+(gallinas===1?' gallina':' gallinas')+' · '+
       vacas+(vacas===1?' vaca':' vacas')+(vacas?' · '+field:'')
   }
   $('population').textContent=total+' habitantes · '+w.homes.length+' hogares'
   $('careSummary').textContent='Hoy se han cubierto '+time(done)+' de '+time(needed)+'. Déficit acumulado al cierre de cada día · '+time(w.care.unmet)
   $('careAid').checked=w.care.allowance
   $('careMoney').textContent='Valor estimado · '+money(w.care.minutes*w.care.rate/60)+' · Apoyo pagado · '+money(w.care.paid)
   $('careProgress').max=Math.max(1,h.target)
   $('careProgress').value=h.provided
   $('careDetail').textContent='Cuidado de hoy · '+time(h.provided)+' de '+time(h.target)+(h.yesterday&&!h.yesterday.partial?' · Ayer faltaron '+h.yesterday.missing+' min':'')
   $('pantry').textContent=h.food?'Día '+h.food.day+' · Huerta '+h.food.garden.toFixed(1)+' kg · Propio '+(h.food.own||0).toFixed(1)+' kg · Comunidad '+(h.food.community??h.food.received).toFixed(1)+' kg · Compras '+(h.receipt?.purchased||0).toFixed(1)+' kg · Faltante '+h.food.missing.toFixed(1)+' kg':''
   $('familyCash').textContent='Saldo familiar · '+money(adults.reduce((s,a)=>s+a.cash,0))+' · Repartido · '+money(h.shared)
   $('familyMembers').textContent=[...adults.map(f=>'C'+f.id+' · '+[f.category,f.role,f.stage].filter(Boolean).join(' · ')+' · '+age(f.age)+'\n'+f.action+' · '+f.careToday+' min de cuidado · '+(f.domesticToday||0)+' min de cocina y huerta'),...h.relatives.map(r=>[r.uid,r.category,r.role,r.stage,age(r.age),r.action|| (r.attended?'Con cupo escolar':'')].filter(Boolean).join(' · '))].join('\n')
   w.homes.forEach((family,i)=>{
     const inside=family.members.filter(id=>people.get(id).indoors).length
     const name=family.name+' · '+inside+'/'+family.members.length
     if(pins[i].pin.textContent!==name)pins[i].pin.textContent=name
     pins[i].pin.classList.toggle('occupied',inside>0)
   })
 }
 const point=new T.Vector3()
 function frame(camera,view){
   for(const row of pins){
     const {pin,position}=row
     const p=point.copy(position).project(camera)
     let hidden=!view.textVisible(p)||view.pixels(position)<42||Math.abs(p.x)>.96||Math.abs(p.y)>.95||Math.abs(p.z)>1
     if(!hidden){
       const x=(1+p.x)*view.width/2,y=(1-p.y)*view.height/2
       const w=22+pin.textContent.length*6.7
       const offset=[0,28,56,84,-28].find(d=>view.space.reserve(x,y+d,w,25))
       hidden=offset==null
       if(!hidden&&(x!==row.x||y+offset!==row.y)){
         row.x=x;row.y=y+offset
         pin.style.left=row.x+'px';pin.style.top=row.y+'px'
       }
     }
     if(pin.hidden!==hidden)pin.hidden=hidden
   }
 }
 return {display,frame}
}
