import {counters,burials,woodReport} from './contadores.js'
import {farm,animals,neighbours,wellbeing} from './finca.js'
import {workDescription} from './vallas.js'
const $=id=>document.getElementById(id)
const time=m=>Math.floor(m/60)+' h '+m%60+' min'
const week=['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo']
const hour=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')

export function wasteReport(s){
 const {zones,working,routes,wasteFlow:flow}=s
 const stock=Object.entries(zones).map(([name,z])=>{
   const jobs=['Barrido','Recolección'].filter(job=>working?.[job]&&routes?.[working[job]]===name)
   return [name,z.loose+(z.loose===1?' suelto':' sueltos'),z.bags+' en bolsas',...jobs].join(' · ')
 })
 stock.push('Retirados desde el inicio · '+s.removed+' de '+s.generated)
 const inventory=stock.join('\n')
 if(!flow)return {inventory,origin:'Este registro no incluye el origen de los residuos.'}
 const entries=Object.entries(flow.last).sort((a,b)=>b[1].minute-a[1].minute)
 const origin=[
   'Día '+flow.day+' desde las '+hour(flow.since)+' · '+(flow.activity+flow.background)+' en total',
   'Por afluencia · '+flow.activity,
   'Por azar · '+flow.background+' ('+flow.quiet+' sin afluencia registrada)'
 ]
 if(entries.length){
   origin.push('\nÚltimo aporte por zona')
   for(const [zone,d] of entries){
     const parts=[]
     if(d.activity)parts.push(d.activity+' por afluencia')
     if(d.background)parts.push(d.background+' por azar')
     origin.push(hour(d.minute)+' · '+zone+' · '+parts.join(' y '))
   }
 }
 origin.push('\nCada 15 min de 06:00 a 19:45 se suma un residuo por cada ocho personas contabilizadas y se sortea otro por zona, incluso sin gente. El registro es colectivo.')
 origin.push('La probabilidad es del 50 % en el mercado y del 20 % en cada una de las demás zonas. El mapa muestra parte del saldo. Las hojas representan el azar, los papeles de colores la afluencia y los grises un origen desconocido.')
 return {inventory,origin:origin.join('\n')}
}

export function diversity(group){
 const counts=new Map()
 let n=0
 for(const {action} of group){
   if(!action)continue
   counts.set(action,(counts.get(action)||0)+1)
   n++
 }
 if(!n)return 'Sin actividades registradas'
 let bits=0
 for(const count of counts.values()){
   const p=count/n
   bits-=p*Math.log2(p)
 }
 return bits.toFixed(2)+' bits · '+counts.size+(counts.size===1?' actividad · ':' actividades · ')+n+(n===1?' persona':' personas')
}

export function lifePanel(boot,edit){
 $('lifeTab').hidden=!boot.life
 if(!boot.life)return ()=>{}
 for(const op of ['seats','appointments'])$(op).onchange=e=>edit({op,value:Number(e.target.value)})
 const member=$('person')
 let current
 member.onchange=()=>render(current)
 $('gathering').onchange=e=>edit({op:'gathering',id:Number(member.value),value:e.target.value})
 const meters=counters($('meterBlock')),accounts=farm($('farmBlock'))
 function render(w){
   current=w
   const pin=document.querySelector('#landmarks [data-site="school"]')
   if(pin){
     const total=w.homes.reduce((sum,h)=>sum+h.relatives.filter(r=>r.action==='En la escuela').length,0)
     pin.textContent=total?'Escuela · '+total+' en clase':'Escuela'
   }
   const info=$('works')
   const details=info.dataset.job?workDescription(w,info.dataset.job):''
   if(info.dataset.job&&!details)delete info.dataset.job
   if($('lifePanel').hidden)return
   const v=w.village
   $('works').textContent=v?[w.lab.flags.careers?Object.keys(v.contracts).length+' contratos · '+Object.keys(v.working).length+' en servicio':'Contratos suspendidos',w.lab.flags.infrastructure?Object.keys(v.tasks).length+' obras pendientes · '+(v.outages??0)+' hogares sin electricidad':'Infraestructura suspendida'].join(' · '):''
   if(details)info.textContent=details+'\n'+info.textContent
   const s=w.municipal
   $('serviceBlock').hidden=!s
   if(s){
     const course=s.teacher?'En clase con '+s.teacher:s.uncovered&&w.minute>=420&&w.minute<720?'Sin docente presente':'Jornada de 07:00 a 12:00'
     $('classInfo').textContent=course+' · '+s.taught+' min con docente · '+s.uncovered+' min sin cobertura hoy'
     $('crew').replaceChildren()
     for(const [job,uid] of Object.entries(s.staff)){
       const link=document.createElement('a')
       link.href='campo.html?uid='+encodeURIComponent(uid)
       link.textContent=uid
       link.style.textDecoration='underline'
       const person=w.farmers.find(a=>a.uid===uid)
       $('crew').append(job+' · ',link,' · '+(person?.action||'Sin turno')+'\n')
     }
     const wages=Object.values(s.paid).reduce((a,b)=>a+b,0)
     $('payroll').textContent='Nómina de hoy · '+wages.toFixed(2)+' UM'
     const report=wasteReport(s)
     $('waste').textContent=report.inventory
     $('wasteOrigin').textContent=report.origin
   }
   meters(w)
   const graves=burials(w),timber=woodReport(w)
   $('graveBlock').hidden=!graves;$('graveData').textContent=graves
   $('woodBlock').hidden=!timber;$('woodData').textContent=timber
   accounts(w)
   for(const [id,text] of [['herd',animals(w)],['edge',neighbours(w)],['well',wellbeing(w)]]){
     $(id+'Block').hidden=!text;$(id+'Data').textContent=text
   }
   const family=w.homes.flatMap(h=>h.relatives)
   $('entropyTown').textContent='Pueblo · '+diversity([...w.farmers,...family])
   $('entropySchool').textContent='5 a 17 años · '+diversity(family.filter(r=>r.age>=5&&r.age<18))
   const l=w.life,m=l.minutes,a=l.attendance
   const all=Object.values(l.people)
   const due=all.filter(p=>p.due<=w.day).length
   const asleep=all.filter(p=>p.rest!==null)
   const rest=asleep.length?time(Math.round(asleep.reduce((s,p)=>s+p.rest,0)/asleep.length)):'Sin noche completa registrada'
   $('lifeDay').textContent=week[(w.day-1)%7]+' · Día '+w.day
   $('seats').value=l.seats
   $('appointments').value=l.appointments
   $('schoolData').textContent=(a?'Día '+a.day+' · '+a.present+' de '+a.eligible+' escolares asistieron.':'Primer registro de lunes a viernes a las 07:00.')+' Acumulado · '+l.schoolMissed+' ausencias y '+time(m.school)+' de formación para adultos.'
   $('clinicData').textContent=due+' personas pendientes de cita · '+l.consultations+' consultas completadas. Atención entre semana desde las 08:30.'
   $('sportData').textContent=time(m.sport)+' de recreación en la cancha. Los sábados también hay formación para adultos.'
   $('faithData').textContent='Domingos desde las 14:00 · '+time(m.faith)+' en encuentros religiosos y '+time(m.secular)+' en reuniones vecinales.'
   $('welfare').textContent='Sueño medio · '+rest+'\nHogares con déficit alimentario · '+(w.homes.some(h=>h.food)?w.homes.filter(h=>h.food?.missing>0).length:'Sin cierre')+'\nCuidado pendiente hoy · '+time(w.homes.reduce((s,h)=>s+Math.max(0,h.target-h.provided),0))
   const ids=w.farmers.map(f=>f.id).join(',')
   if(member.dataset.ids!==ids){
     member.dataset.ids=ids
     const old=member.value
     member.replaceChildren(...w.farmers.map(f=>new Option('C'+f.id+' · '+w.homes[f.home-1].name,f.id)))
     if(l.people[old])member.value=old
   }
   const p=l.people[member.value]
   $('gathering').disabled=!p
   if(!p){$('personal').textContent='Sin agentes';return}
   $('gathering').value=p.choice
   $('personal').textContent='Próxima cita desde el día '+p.due+' · '+p.visits+' consultas\nRecreación · '+time(p.leisure)+'\nFormación · '+time(p.training)+'\nEncuentros · '+time(p.meetings)
 }
 return render
}
