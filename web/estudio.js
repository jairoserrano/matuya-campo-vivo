const $=id=>document.getElementById(id)
const esc=x=>String(x??'—').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const num=x=>x==null?'—':Number(x).toLocaleString('es-CO',{maximumFractionDigits:3})
const time=m=>[Math.floor(m/60),m%60].map(x=>String(x).padStart(2,'0')).join(':')
const table=(headers,rows)=>'<table><thead><tr>'+headers.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
const panel=(title,body,full=false)=>'<section class="'+(full?'full':'')+'"><h2>'+title+'</h2>'+body+'</section>'
const stats=items=>'<div class="stats">'+items.map(([k,v])=>'<div class="stat"><small>'+k+'</small><b>'+v+'</b></div>').join('')+'</div>'
const details=(label,obj)=>'<details><summary>'+label+'</summary><pre>'+esc(JSON.stringify(obj,null,2))+'</pre></details>'
const jump=u=>state.roster.some(r=>r.uid===u)?'<button class="link" data-uid="'+esc(u)+'">'+esc(u)+'</button>':esc(u)
const meter=v=>'<meter min="0" max="100" value="'+Number(v)+'"></meter> '+num(v)
const query=new URLSearchParams(location.search)
let state,version=0,view=query.get('view')||'life',metric='social'
const byJob=(name)=>state.territory.contracts?.[name]
function bars(values){
 const pairs=Object.entries(values).sort((a,b)=>b[1]-a[1]),max=Math.max(1,...Object.values(values))
 return '<div class="bars">'+pairs.map(([k,v])=>'<span>'+esc(k)+'</span><i style="width:'+100*v/max+'%"></i><b>'+num(v)+'</b>').join('')+'</div>'
}
function reasoning(r){
 const before=r.pre||{},chosen=r.winner||{},next=r.alternate||{}
 const factors=[...new Set([...Object.keys(chosen),...Object.keys(next)])]
 const compare=factors.length?table(['Factor de parcela','Elegida','Alternativa'],factors.map(k=>[esc(k),num(chosen[k]||0),num(next[k]||0)])):''
 const vitals=r.pre?table(['Estado','Antes','Después'],[['Energía',num(before.energy),num(r.energy)],['Saldo UM',num(before.cash),num(r.cash)]]):''
 return '<details><summary><b>'+time(r.minute)+'</b> '+esc(r.action)+' · '+esc(r.reason)+'</summary>'+
  '<p>'+esc([r.rule,r.emotion,r.trigger].filter(Boolean).join(' · '))+'</p>'+vitals+compare+
  (r.choice?'<p>Softmax · P'+(1+r.choice.second)+' tenía '+num(100*r.choice.pSecond)+' % de probabilidad. Sorteo '+num(r.choice.draw)+' · temperatura '+num(r.choice.temperature)+' · elegida P'+(1+r.focus)+'</p>':'')+
  (r.pressure?'<p>Presión por incidente '+num(r.pressure)+'</p>':'')+
  (r.events||[]).map(e=>'<p>'+esc(e.text)+'</p>').join('')+details('Registro original',r)+'</details>'
}
function goalName(k){
 const l=state.learning,g=l?.goals.find(g=>g.id===k)
 return esc(state.cognition?.catalog[k]?.name||(g?g.id+' · '+l.kinds[g.metric]:k))
}
function learningPanel(individual=false){
 const l=state.learning
 if(!l)return ''
 const p=l.person,goals=individual?Object.values(p?.goals||{}):l.goals
 const samples=individual?(p?.samples||[]).filter(s=>s.energyLimit!=null):[]
 const history=samples.length?'<h3>Cómo percibió sus necesidades</h3>'+
  '<p>Valor observado / umbral personal. Se requieren dos señales en siete días. Para la despensa se descuenta el faltante de complementos y se considera la reserva disponible.</p>'+
  '<div style="overflow:auto">'+table(['Día','Energía','Vivienda','Faltante básico (%)','Reserva (días)','Proyecto pendiente'],samples.map(s=>[
   s.day,num(s.energy)+' / '+num(s.energyLimit),num(s.condition)+' / '+num(s.conditionLimit),
   (s.need?num(100*s.stapleGap/s.need):'—')+' / '+num(100*s.shortageLimit),
   num(s.coverage)+' / '+num(s.buffer),esc(s.project||'Ninguno')]))+'</div>':''
 const entries=goals.map(g=>[esc(g.id),jump(g.uid)+' · H'+g.home,esc(l.kinds[g.metric])+' ≥ '+num(g.target),
   g.via?jump(g.via)+' · '+esc(g.parent):'Propia',esc(g.root),g.wins+' / '+g.trials,num(g.prob*100)+' %',g.expires])
 const log=individual?p?.episodes||[]:l.log
 const activity=table(['Día','Persona','Hecho','Meta','Origen','Resultado'],log.map(r=>[r.day,jump(r.uid||state.person.uid),esc(r.event),esc(r.goal),r.via?jump(r.via):esc(r.root),r.success==null?esc(r.reason):r.success?'Cumplida':'No alcanzada']))
 const title=individual?'Aprendizaje personal':'Aprendizaje y difusión'
 const summary=individual?'':stats([['Metas en memoria',goals.length],['Orígenes',new Set(goals.map(g=>g.root)).size],['Hogares con adopción',new Set(goals.filter(g=>g.parent&&g.trials).map(g=>g.home)).size],['Último cierre',l.days[0]?.day??'—']])
 return panel(title,'<p>Modo '+esc(l.mode)+' · '+esc(l.modes[l.mode])+'</p>'+summary+history+
 '<p class="sub">Las metas aprendidas tienen código G y se evalúan a las 18:00. Llegar al destino no garantiza el resultado. Una adopción requiere una prueba evaluable de una meta recibida.</p>'+
 (entries.length?'<details '+(individual?'open':'')+'><summary>Metas y procedencia · '+entries.length+'</summary>'+table(['ID','Titular','Objetivo','Recibida de','Raíz','Éxitos / pruebas','Estimación','Vence'],entries)+'</details>':'<p>Sin metas aprendidas en este corte.</p>')+
 (log.length?'<details><summary>Episodios recientes</summary>'+activity+'</details>':'')+
 (individual?(p?details('Percepciones, preferencias y evidencia',p):''):(l.days.length?'<details><summary>Evolución diaria</summary>'+table(['Día','Modo','Metas','Raíces','Hogares con recepción','Con adopción','Diversidad en bits'],l.days.map(d=>[d.day,esc(d.mode),d.active,d.roots,d.contacts,d.adopters,num(d.entropy)]))+'</details>':'')+
 (l.votes.length?details('Convocatorias y votación',l.votes):'')),true)
}
function performancePanel(r){
 if(!r?.steps)return ''
 return panel('Coste del motor · últimos '+r.steps+' pasos',stats([['Mediana',num(r.p50)+' ms'],['Percentil 95',num(r.p95)+' ms'],['Puente por paso',num(r.bridgeMs/r.steps)+' ms'],['Envío por paso',num(r.requestBytes/r.steps/1024)+' KiB']])+
 '<p>'+r.agendas+' propuestas · '+r.decisions+' decisiones de tarde · '+num(r.selectorMs)+' ms acumulados dentro del selector Java.</p><p class="sub">CPU del proceso Python '+num(r.pythonMs)+' ms. El tiempo del puente incluye el selector y la espera. Los tiempos se solapan. La ventana se reinicia al arrancar el servidor.</p>',true)
}
function autobiography(){
 const m=state.memoryV2
 if(!m)return ''
 const d=m.plan
 const status=m.enabled?'':'<p class="sub">La reflexión está desactivada en este corte o modo.</p>'
 const summary=stats([['Episodios propios',m.own.length],['Relatos recibidos',m.heard.length],['Planes realizados',m.own.filter(e=>e.done).length]])
 const plan=d?'<h3>Decisión del día '+d.day+' · '+esc(d.situation)+'</h3>'+
 '<p>Primera elección · '+goalName(d.initial||d.selected)+'<br>Alternativa · '+(d.fallback?goalName(d.fallback):'Sin otra opción compatible')+'</p>'+
 (d.switched?'<p>Cambió en el paso '+d.switched+' tras 30 minutos sin avance. Las probabilidades corresponden a la primera elección.</p>':'')+
 table(['Meta','Recuerdos','Experiencia','Relato','Fuente','Ajuste al puntaje'],d.options.map(o=>[goalName(o.id),num(o.samples),num(o.recall),num(o.socialSignal),o.witness?jump(o.witness):'—',num(o.adjustment)])):'<p>Sin deliberación registrada con memoria en este corte.</p>'
 const own=m.own.length?table(['Día','Meta','Contexto','Minutos','Resultado','Cambio de estrés','Valor aprendido'],m.own.map(e=>[e.day,goalName(e.goal),esc(e.context),e.minutes,e.done?'Realizada':'Incompleta',num(e.stressDelta),num(e.reward)])):'<p>Los episodios se registran al cierre de las 18:00.</p>'
 const heard=m.heard.length?table(['Día','Fuente','Meta','Valor comunicado','Diálogo'],m.heard.map(e=>[e.day,jump(e.source),goalName(e.goal),num(e.reward),esc(e.dialogue)])):'<p>Aún no hay relatos de otros habitantes.</p>'
 return panel('Memoria autobiográfica y social',status+summary+plan+'<h3>Experiencias propias</h3>'+own+'<h3>Experiencias compartidas</h3>'+heard+'<p class="sub">La variación del estrés se mide hasta el cierre. Otros sucesos del día también pueden influir.</p>',true)
}
function personalGoals(s,c){
 if(!c||!s.axes)return ''
 const d=s.intention, name=goalName
 const axes=stats(['Felicidad','Seguridad','Esperanza'].map((label,i)=>[label,num(s.axes[i])]))
 const family=Object.keys(c.family.selected)
 const summary=family.length?table(['Meta del hogar','Elegidas','Realizadas'],family.map(k=>[name(k),c.family.selected[k],c.family.done[k]||0])):'Sin elecciones en el hogar durante este día.'
 const criteria=d?.criteria
 const basis=criteria&&['B','C','D'].includes(d.learningMode)?
  '<p>Propósito · '+esc(criteria.purpose||'Sin definir')+' · Proyecto pendiente · '+esc(criteria.project||'Ninguno')+'</p>'+
  '<p>Tolerancia al riesgo '+num(criteria.tolerance)+' · Umbrales personales de energía '+num(criteria.energyLimit)+', vivienda '+num(criteria.conditionLimit)+' y faltante básico '+num(100*criteria.shortageLimit)+' % · Reserva de referencia '+num(criteria.buffer)+' días.</p>':''
 const decision=d?'<h3>'+name(d.selected)+'</h3><p>Día '+d.day+' · paso '+d.tick+' · '+d.minutes+' de '+(d.plannedMinutes||10)+' min en destino · '+(d.blocked?esc(d.blocked):d.done?'realizada':d.day<state.day||state.minute>=1080?'sin completar':'en curso')+'</p>'+
 (d.wageCents?'<p>Encargo en H'+num(d.options.find(o=>o.id===d.selected)?.workHome)+' · oferta '+money(d.wageCents)+' · cobrado '+money(d.paidCents||0)+'</p>':'')+
 (d.plannedMinutes?'<p>Conservación · '+d.repairs+' sesiones efectivas · +'+num(d.improvement)+' puntos aportados · meta al cierre '+num(d.options.find(o=>o.id===d.selected)?.target)+'</p>':'')+
 basis+table(['Alternativa','Nivel','Base total','Afinidad incluida','Riesgo descontado','Factor emocional','Puntaje','Probabilidad'],d.options.map(o=>[name(o.id),o.shift?o.tier+' (era '+o.tierBase+': '+esc(o.shift)+')':o.tier,num(o.base),num(o.alignment||0),num(o.risk||0),num(o.factor),num(o.score),o.active?num(100*o.probability)+' %':'Bajo umbral']))+
 '<p>Temperatura '+num(d.temperature)+' · sorteo '+num(d.draw)+' · estrés al elegir '+num(d.stressBefore)+(d.done?' · al terminar '+num(d.stressAfter):'')+'</p>'+details('Evidencia al elegir',d):'<p>Sin deliberación de tarde registrada. La escuela, los cuidados y los turnos tienen sus propias reglas.</p>'
 return panel('Emociones y metas eBDI',axes+'<p class="sub">Escalas de −1 a 1. Los extremos inferiores representan tristeza, inseguridad e incertidumbre.</p>'+details('Percepciones actuales',s.beliefs)+decision+'<h3>Hogar · día '+state.day+'</h3>'+summary,true)
}
function collectiveGoals(c){
 if(!c)return ''
 const sum=x=>Object.values(x).reduce((a,b)=>a+b,0)
 const rows=Object.entries(c.catalog).map(([k,g])=>[esc(g.name),g.tier,esc(g.status),c.town.selected[k]||0,c.town.done[k]||0,c.activity[k]||0,c.events[k]||0])
 const days=c.days.length?table(['Día','Hogares','Elecciones','Realizadas','Cambio de estrés'],[...c.days].reverse().slice(0,7).map(d=>[d.day,d.households,d.people,d.completed,num(d.delta)])):''
 return panel('Metas del pueblo · día '+state.day,stats([['Elecciones',sum(c.town.selected)],['Realizadas',sum(c.town.done)],['Hogares',c.town.households],['Minutos en destino',c.town.minutes]])+
 '<p>Entre las 16:00 y las 17:00 los trabajadores disponibles eligen una meta. Solo cuenta como realizada tras diez minutos en destino antes de las 18:00.</p>'+
 (c.cases.length?'<details><summary>Abrir decisiones individuales</summary>'+table(['Persona','Hogar','Meta','Minutos'],c.cases.map(i=>[jump(i.uid),i.home,goalName(i.goal),i.minutes]))+'</details>':'')+
 '<details id="goalCatalog"><summary>Catálogo de '+rows.length+' metas</summary><p>1 · deber, 2 · estratégica, 3 · abierta. Los minutos de actividad y los eventos incluyen rutinas independientes de la elección. Las metas pendientes carecen de ejecución verificada.</p>'+table(['Meta','Nivel','Registro','Elegidas','Realizadas','Min de actividad','Eventos'],rows)+'</details>'+
 (days?'<h3>Cierres a las 18:00</h3>'+days+'<p class="sub">Cambio medio de estrés entre elección y finalización entre quienes completaron su meta. Es una asociación descriptiva.</p>':''),true)
}
const placeNames={plaza:'Restaurante',cafe:'Café bar',horno:'Tienda de pan',mercado:'Mercado',ronda:'Vigilancia',relevo:'Relevo'}
const outcomes={delegates:'Integrantes de juntas',adults:'Población adulta',sleeping:'Personas dormidas',load:'Carga fisiológica media',debt:'Deuda de sueño media (min)',stress:'Estrés medio del grupo laboral',isolated:'Trabajadores con conexión baja',effects:'Acciones agrícolas por hora',gini:'Gini del efectivo laboral',members:'Personas asociadas',fund:'Fondo solidario (UM)',external:'Ingresos externos acumulados (UM)',absent:'Trabajadores ausentes'}
let outcome='sleeping'
function logSocial(rows){
 return rows.length?table(['Momento','Suceso','Detalle','Personas'],rows.map(x=>[x.day+' · '+time(x.minute),esc(x.kind),esc(x.text),x.users.map(jump).join(' ')])):'<p>Sin sucesos registrados en este corte.</p>'
}
function healthPanel(){
 const b=state.pueblo,p=b?.person
 if(!p)return ''
 const h=p.health,m=p.socialMind
 return panel('Bienestar y decisiones de '+esc(state.person.uid),
 (m?.estimates?'<p>Día '+m.day+' · '+esc(m.chosen||'Se abstuvo')+' · disposición '+m.score+' · aprendizaje '+m.learning+' · asistencia previa de contactos '+m.norm+'</p><p>'+Object.entries(m.estimates).map(([k,v])=>esc(k)+' '+v).join(' · ')+'</p>':'')+
 stats([['Carga física',num(h.fisica)],['Carga mental',num(h.mental)],['Sed',num(h.sed)],['Necesidad de aseo',num(h.aseo)],['Sueño anterior',h.ayer==null?'Sin día completo':num(h.ayer)+' min'],['Deuda estimada',num(h.deuda)+' min'],['Reputación',num(p.reputation)],['Cooperativa',p.member?'Miembro':'Sin afiliación'],['Junta',p.delegate?'Participa':'—'],['Destino laboral',esc(p.destination)]])+
 '<p>'+esc(h.etapa)+' · '+esc(p.goal||'Sin objetivo aprendido esta jornada')+'</p>'+
 (p.episode?'<p>Última experiencia evaluada · '+esc(p.episode.action)+' · recompensa '+num(p.episode.score)+'</p>':'')+
 table(['Hogar','Carga / 100','Cooperativa'],b.family.map(r=>[jump(r.uid),num(r.load),r.member?'Sí':'—']))+
 '<details><summary>Aprendizaje y sucesos personales</summary>'+table(['Actividad','Preferencia'],Object.entries(p.habits).map(([k,v])=>[esc(placeNames[k]),num(v)]))+logSocial(p.diary||[])+'</details>',true)
}
function networkReport(b){
 const rows=b.networkDays||[],r=rows.at(-1),g=b.gathering,c=b.creditCircle
 const proposal=g?'<p>Día '+g.day+' · '+esc(g.cause||'Sin grupo suficiente')+' · '+Object.values(g.votes).reduce((a,v)=>a+v,0)+' apoyos · '+Object.keys(g.invited).length+' invitaciones · '+(g.participants??'pendiente')+' asistentes</p>'+bars(g.votes):''
 const finances='<p>Préstamos vigentes · '+(c?.loans.length||0)+' &nbsp; Vencimientos incompletos · '+(c?.defaults||0)+' &nbsp; Trueques del último corte · '+(b.barter?.swaps.length||0)+'</p>'
 return panel('Redes y acción colectiva',proposal+finances+(r?
 stats([['Diversidad de acciones (bits)',r.entropy],['Modularidad por sector',r.modularity],['Densidad',r.density],['Gini patrimonial',r.gini??'—'],['Moran espacial',r.moran??'—'],['Senderos',r.paths]])+
 '<p>Día '+r.day+' · Mayor grado '+jump(r.leader)+' con '+r.degree+' vínculos. Cambiaron de quintil '+r.mobility+' de '+r.matched+' hogares comparables. Coincidencia familiar '+r.shared+' de '+r.pairs+' pares con voto.</p>'+
 '<details><summary>Últimos 14 cortes · 17:45</summary>'+rows.slice(-14).reverse().map(d=>'<p>Día '+d.day+' · modularidad '+d.modularity+' · déficit alimentario '+(100*d.shortage).toFixed(1)+' % · '+(r.day-d.day<2?'<a href="campo.html?replay='+d.tick+'">Revisar escena</a>':'tick '+d.tick)+'</p>').join('')+'</details>':
 '<p>Primer corte de redes pendiente a las 17:45 del pueblo.</p>'),true)
}
function community(){
 const b=state.pueblo
 if(!b)return networkReport(b)+panel('Vida en comunidad','Este corte todavía no tiene mediciones sociales.')
 const s=b.samples,last=s.at(-1),max=Math.max(1,...s.map(x=>x[outcome]))
 const graph=s.length?'<svg class="chart" viewBox="0 0 740 175" role="img" aria-label="'+outcomes[outcome]+'"><path stroke="#bbccc5" d="M8 154H732"/><polyline stroke="#14775d" stroke-width="3" fill="none" points="'+s.map((r,i)=>(9+722*i/Math.max(1,s.length-1))+','+(154-140*r[outcome]/max)).join(' ')+'"/>'+s.map((r,i)=>'<circle fill="#136451" r="3" cx="'+(9+722*i/Math.max(1,s.length-1))+'" cy="'+(154-140*r[outcome]/max)+'"><title>Día '+r.day+' · '+time(r.minute)+' · '+num(r[outcome])+'</title></circle>').join('')+'</svg><div class="row"><span>Día '+s[0].day+' · '+time(s[0].minute)+'</span><b>Último valor · '+num(last[outcome])+'</b><span>Día '+last.day+' · '+time(last.minute)+'</span></div>':'<p>La primera medición se publica a la próxima hora en punto.</p>'
 return stats([['Fondo común',num(b.fund)+' UM'],['Aportes',num(b.dues)+' UM'],['Hospedajes',num(b.visits)],['Ventas externas y hospedaje',num(b.external)+' UM'],['Casos abiertos',b.cases.filter(r=>r.status==='Abierto').length]])+
 '<div class="grid">'+networkReport(b)+panel('Vida en comunidad','<select id="outcome" aria-label="Serie social">'+Object.entries(outcomes).map(([k,v])=>'<option value="'+k+'" '+(outcome===k?'selected':'')+'>'+v+'</option>').join('')+'</select>'+graph+
 '<p class="sub">Hasta siete días de cortes horarios. El sueño se estima cada 15 minutos. La deuda requiere un día completo de seguimiento.</p>',true)+
 panel('Decisión municipal','<p>Prioridad vigente · <b>'+esc(b.platform||'Pendiente de votación')+'</b></p>'+bars(b.votes||{})+'<p>Próxima elección · '+(b.nextVote?'día '+b.nextVote:'primera asamblea')+' a las 18:00</p>')+
 panel('Actividad de los locales',table(['Lugar','Ventas','Importe UM','Comisión UM'],Object.entries(b.venues).map(([k,x])=>[esc(placeNames[k]),x.sales,num(x.total),num(x.commission)])))+
 panel('Comunidades',table(['Sector','Personas','Carga media','Asociados'],b.groups.map(g=>[esc(g.name),g.people,num(g.load),g.members])))+
 panel('Costumbres por sector','<p>Visitas de al menos diez minutos entre adultos del grupo laboral. La tendencia combina las últimas jornadas y modifica las invitaciones siguientes.</p><a href="campo.html?replay=last">Ver la última hora en cámara lenta ↗</a>'+
 table(['Sector','Actividad','Noche','Visitas','Tendencia','Cambio diario'],Object.values(b.traditions||{}).map(r=>{
 const a=r.history.at(-1),z=r.history.at(-2)
 return [esc(r.name),esc(placeNames[r.site]),a.day,a.visits+' / '+a.population,num(100*r.value)+' %',z?num(100*(r.value-z.value))+' pp':'—']
 }))+details('Historial de las últimas 14 noches',b.traditions||{}),true)+
 panel('Despensas vecinales',table(['Día','Hogares con necesidad','Atendidos','Kg compartidos'],(b.pantryDays||[]).slice().reverse().map(r=>[r.day,r.requests,r.deliveries,num(r.kg)]))+
 details('Intercambios de la última ronda',b.pantryDays?.at(-1)?.rows||[]))+
 panel('Juntas de sector',table(['Sector','Representante','Integrantes'],(b.boards||[]).map(r=>[esc(r.name),jump(r.chair),r.seats])))+
 panel('Participación de adultos',last?.adults&&state.flags.cooperativas?stats([['Cooperativa',num(100*last.members/last.adults)+' %'],['Juntas',num(100*last.delegates/last.adults)+' %']])+'<p class="sub">Referencia nacional de 2023 · 1,4 % en cooperativas de trabajo y 5,1 % en juntas de acción comunal. Los grupos del modelo tienen funciones distintas. <a href="https://www.dane.gov.co/files/operaciones/ECP/bol-ECP-2023.pdf#page=16" rel="noreferrer">DANE · ECP, tabla 10</a></p>':'Sin medición de participación.')+
 panel('Relaciones regionales',table(['Destino','Noches','Kg vendidos','UM','Jornadas fuera'],Object.entries(b.trade).map(([k,x])=>[esc(k),x.nights,num(x.exports),num(x.revenue),x.workers])))+
 panel('Convivencia y reparación',table(['Día','Participantes','Pérdida UM','Restitución UM','Estado'],b.cases.map(c=>[c.day,c.users.map(jump).join(' '),num(c.amount),num(c.returned),esc(c.status)])),true)+
 panel('De los sucesos a las personas',logSocial(b.events),true)+'</div>'
}

function life(){
 const {person:p,family:h,timeline,dialogues,milestones}=state,s=p.social,project=p.traits.project
 const peers=Object.entries(s.links||{}).sort((a,b)=>b[1].strength-a[1].strength)
 const plan=project?'<p>'+esc(project.mode)+' · '+num(project.done)+' de '+num(project.target)+' min</p>'+table(['Alternativa','Base','Contexto',project.selection?'Probabilidad':'Azar','Total'],Object.entries(project.scores||{}).map(([k,v])=>{
   const f=project.factors?.[k]||{}
   return [esc(k),num(f.base),num(f.adjust),project.selection?num(100*project.selection.probabilities[k])+" %":num(f.noise),num(v)]
 })):'Todavía no hay plan semanal en este corte.'
 const diary=timeline.map(reasoning).join('')
 const past=$('cut').value?'&tick='+state.tick:''
 return stats([['Habitante',esc(p.uid)],['Edad',p.age+' años'],['Saldo personal',num(p.cash)],['Energía',num(p.energy)],['Diversidad diaria',num(p.diversity)+' bits']])+
 '<div class="grid">'+panel(esc(p.job),'<p><b>'+esc(p.action)+'</b> · '+esc(p.reason)+'</p><p>'+esc(p.emotion||s.mood)+' · '+esc(p.trigger||p.role)+'</p>'+
 (s.mourningUntil>state.day?'<p>Duelo por '+esc(s.loss)+' hasta el día '+s.mourningUntil+'</p>':'')+
 (p.lastTeacher?'<p>Último docente '+jump(p.lastTeacher)+'</p>':'')+
 '<a href="campo.html?uid='+encodeURIComponent(p.uid)+past+'">Localizar en Campo ↗</a> · <a href="generaciones.html?uid='+encodeURIComponent(p.uid)+past+'">Perfil ↗</a>'+
 details('Rasgos y experiencia',p.traits)+(byJob(p.job)?.uid===p.uid?details('Selección del contrato',byJob(p.job)):'')+
 '<h3>Muestras de actividad del día '+esc(s.sampleDay)+'</h3>'+bars(s.samples||{}))+
 panel('Hogar H'+h.id+' · '+esc(h.sector),'<p>Vivienda '+(h.condition==null?'—':meter(h.condition))+' · Agua '+(h.water==null?'—':h.water?'sí':'no')+' · Electricidad '+(h.power==null?'—':h.power?'sí':'no')+'</p><p>'+num(h.cash)+' UM · Cuidado '+num(h.care)+' / '+num(h.target)+' min</p>'+table(['Persona','Edad','Actividad'],h.members.map(r=>[jump(r.uid),r.age,esc(r.action)]))+
 (h.wearTotal!=null?'<h3>Conservación del inmueble</h3><p>Daño pendiente '+num(h.condition==null?null:100-h.condition)+' · deterioro acumulado '+num(h.wearTotal)+' · restaurado '+num(h.restored)+' puntos · valor estimado '+num(h.valuation)+' UM'+(h.unfinished?' · En construcción':'')+'</p>':'')+
 '<h3>Relaciones</h3>'+table(['Contacto','Días','Intensidad'],peers.map(([u,x])=>[jump(u),x.days,num(x.strength)])))+
 healthPanel()+autobiography()+rhythmsPanel(true)+traffic(true)+mobility(true)+enterprise(true)+repairs(true)+propertyPanel(true)+schedulePanel(true)+familyWork(state.housing?.family)+personalGoals(s,state.cognition)+learningPanel(true)+
 panel('Plan personal',plan+(project?.selection?details('Sorteo semanal',project.selection):'')+'<p class="sub">El plan orienta la semana. Emergencias, cuidados y obligaciones pueden desplazarlo.</p>')+
 panel('Memoria de vida',(s.episodes||[]).slice(0,8).map(r=>'<p>Día '+r.day+' · '+esc(r.text)+'</p>').join('')+details('Hitos registrados ('+milestones.length+')',milestones))+
 panel('Decisiones del día · '+timeline.length,'<p class="sub">De más reciente a más antigua. Abre cada registro para ver la evidencia disponible. Los familiares tienen registros de cambios de actividad.</p>'+(diary||'Sin cambios registrados hasta este momento.'),true)+
 panel('Interacciones',dialogues.map(r=>'<details><summary>Día '+r.day+' · '+time(r.minute)+' · '+esc(r.kind)+' · '+esc(r.status)+'</summary>'+jump(r.source)+' → '+jump(r.target)+'<pre>'+esc(JSON.stringify(r,null,2))+'</pre></details>').join('')||'Sin diálogos registrados.',true)+'</div>'
}
const money=cents=>num(cents/100)+' UM'
function familyWork(p){
 if(!p)return ''
 const rows=p.history.map(e=>[e.day+' · '+time(e.minute),esc(e.stage),e.uid?jump(e.uid):'—',esc(e.reason),e.amount?money(e.amount):'—'])
 return panel('Plan familiar de vivienda · H'+p.home,
  '<p>Meta '+esc(p.goal)+' de '+jump(p.owner)+' · condición '+num(p.start)+' → '+num(p.target)+' · día '+p.day+' · <b>'+esc(p.stage)+'</b></p>'+
  stats([['Fondo disponible',money(p.fund)],['Materiales disponibles',p.units+' unidades'],['Compra acumulada',money(p.materials)],['Jornales acumulados',money(p.wages)]])+
  '<p>Al planificar, faltaban '+p.needed+' bloques de diez minutos. Presupuesto de la jornada '+money(p.budget)+'.</p>'+
  '<p>Trabajo registrado en esa jornada · '+(Object.entries(p.contributors).map(([uid,n])=>jump(uid)+' ('+n+' bloques)').join(', ')||'Sin bloques efectivos')+'</p>'+
  '<div style="overflow:auto">'+table(['Día y hora','Etapa','Persona','Motivo','Importe'],rows)+'</div>'+
  '<p class="sub">Últimos 12 registros. Una oferta solo genera un pago cuando se ejecuta el bloque. Los acumulados corresponden al hogar.</p>',true)
}
function schedulePanel(personal=false){
 const d=state.appointments
 if(!d)return ''
 const rows=personal?d.entries:d.slots
 const rep=d.reputation
 if(personal&&!rows.length&&!rep)return ''
 const profile=personal&&rep?'<p>Fiabilidad '+num(rep.score*100)+' % · '+rep.paid+' pagados · '+rep.onTime+' puntuales · '+rep.missed+' vencidos</p>':''
 return panel(personal?'Agenda personal y familiar':'Agenda de jornales',
  profile+(personal?'':stats(Object.entries(d.counts).map(([k,n])=>[k,n])))+
  '<p>Se negocia a las 18:01 para la mañana siguiente. Cada encargo requiere diez minutos efectivos en destino.</p>'+
  (rows.length?'<div style="overflow:auto;max-height:360px">'+table(['Día','Horario','Hogar','Trabajador','Oferta','Solicitado','Min','Estado','Motivo'],rows.map(s=>[s.day,time(s.start)+'–'+time(s.end),'H'+s.home,jump(s.uid),money(s.offer),s.price?money(s.price):'—',s.minutes,esc(s.status),esc(s.reason)]))+'</div>':'Sin encargos en este corte.'),true)
}
function rhythmsPanel(personal=false){
 const b=state.rhythms
 if(!b)return ''
 const hm=t=>t==null?'—':time(t%1440)
 const plan=p=>p.site?hm(p.start)+' – '+hm(p.end):'—'
 const result=p=>p.minutes?num(p.minutes)+' min':p.declined?'Declinó':p.accepted?'Aceptó':'Sin asistencia registrada'
 const purchase=p=>p.purchase?num(p.purchase.amount)+' UM · '+hm(p.purchase.minute):'—'
 const night='Noche del día '+b.day+' al '+(b.day+1)
 if(personal){
   const p=b.person
   if(!p)return ''
   return panel('Mi noche','<p>'+night+'</p>'+stats([
     ['Descanso previsto',hm(p.bed)+' – '+hm(p.wake)],['Sueño observado',num(p.slept||0)+' min'],
     ['Actividad prevista',esc(p.action||'Sin salida')],['Horario',plan(p)],['Llegada',hm(p.arrival)],
     ['Influencia del sector',num(p.collective)],['Participación',result(p)],['Ingreso',num(p.paid||0)+' UM'],['Compra',purchase(p)],['Encuentro',p.partner?jump(p.partner):'—']
   ]))
 }
 const people=b.rows
 const hours=[...b.hours].sort((a,b)=>(a.minute+720)%1440-(b.minute+720)%1440)
 return panel('Vida nocturna y madrugada','<p>'+night+' · Acumulado hasta el último corte</p>'+stats([
   ['Trabajaron',people.filter(p=>p.staff&&p.minutes).length],['Visitaron',people.filter(p=>!p.staff&&p.minutes).length],
   ['Compraron',people.filter(p=>p.purchase).length],['Pagos por turno',num(people.reduce((v,p)=>v+(p.paid||0),0))+' UM']
 ])+'<details><summary>Actividad cada media hora</summary>'+table(['Hora','Trabajadores dormidos','En turno','Visitantes'],
 hours.map(h=>[hm(h.minute),h.sleeping,h.staff,h.visitors]))+'</details><details><summary>Turnos y salidas por persona</summary>'+
 table(['Persona','Actividad propuesta','Horario','Llegada','Participación','Compra','Ingreso UM','Encuentro'],
 people.map(p=>[jump(p.uid),esc(p.action),plan(p),hm(p.arrival),result(p),purchase(p),num(p.paid||0),p.partner?jump(p.partner):'—']))+'</details>',true)
}

function traffic(personal=false){
 const m=state.mobility,s=m?.traffic
 if(!s)return ''
 const u=state.person.uid
 const log=(m.trafficLog||[]).filter(r=>!personal||r.uid===u||r.peer===u||r.passengers?.includes(u))
 const parked=s.parked.filter(p=>!personal||p.uid===u)
 const incidents=s.alerts.filter(r=>!personal||r.uid===u||r.medic===u)
 const active=s.cars.filter(c=>!personal||c.driver===u||c.passengers.includes(u))
 if(personal&&!log.length&&!parked.length&&!incidents.length&&!active.length)return ''
 return panel(personal?'Mi actividad vial':'Tráfico y emergencias',
 stats([['En servicio',active.length],['Estacionados',parked.length],['Emergencias activas',incidents.length],...(personal?[]:[['Espera acumulada (min)',s.wait]])])+
 (incidents.length?table(['Persona','Personal sanitario','Espera y atención (min)','Atención efectiva'],incidents.map(r=>[jump(r.uid),jump(r.medic),state.tick-r.since,r.care+' / 5'])):'')+
 (active.length?table(['Servicio','Conductor','Pasajeros','Espera (min)'],active.map(c=>[c.kind,jump(c.driver),c.passengers.map(jump).join(' '),c.wait])):'')+
 '<div style="max-height:300px;overflow:auto">'+table(['Día','Hora','Evento','Persona','Participantes','Pasajes UM','Duración (min)'],log.map(r=>[r.day,time(r.minute),esc(r.kind),jump(r.uid),r.passengers?.map(jump).join(' ')||jump(r.peer),num(r.amount),num(r.duration)]))+'</div>'+
 '<details><summary>Ubicación de vehículos estacionados</summary>'+table(['Titular','Tipo','X','Y','Plaza'],parked.map(p=>[jump(p.uid),esc(p.kind),num(p.x),num(p.y),p.bay==null?'Fuera de zona':p.bay+1]))+'</details>',true)
}
function mobility(personal=false){
 const m=state.mobility
 if(!m)return ''
 const uid=state.person.uid
 const trips=m.journeys.filter(t=>!personal||t.driver===uid||t.children.includes(uid)||t.adults.includes(uid))
 const fleet=m.fleet.filter(v=>!personal||v.owner===uid)
 const ops=m.journal.filter(r=>!personal||r.uid===uid||r.peer===uid)
 if(personal&&!trips.length&&!fleet.length&&!ops.length)return ''
 const list=xs=>xs.map(jump).join(' ')||'—'
 return panel(personal?'Mis desplazamientos':'Movilidad y transporte escolar',
   (!m.enabled?'<p>Movilidad desactivada</p>':'')+
   stats([['Bicicletas',fleet.filter(v=>v.kind==='Bicicleta').length],['Motos',fleet.filter(v=>v.kind==='Moto').length],['Distancia acumulada',fleet.reduce((n,v)=>n+v.distance,0)],['Trayectos en el historial',trips.length]])+
   '<p>Servicio escolar de lunes a viernes. Ida 06:31 y regreso 12:01. Cada trayecto tiene hasta 12 plazas.</p>'+
   (trips.length?'<div style="overflow:auto;max-height:290px">'+table(['Día','Ruta','Conductor','Escolares','Otros pasajeros','Pasajes UM','Aporte público neto UM'],trips.map(t=>[t.day,t.back?'Regreso':'Ida',jump(t.driver),list(t.children),list(t.adults),num(t.fares),num(t.subsidy)]))+'</div>':'')+
   (fleet.length?'<details><summary>Vehículos particulares</summary><div style="overflow:auto;max-height:300px">'+table(['Titular','Vehículo','Día de compra','Estado %','Combustible','Distancia en mapa'],fleet.map(v=>[jump(v.owner),esc(v.kind),v.day,num(v.condition),v.kind==='Moto'?num(v.fuel):'—',num(v.distance)]))+'</div></details>':'')+
   '<details><summary>Pasajes, compras, combustible y taller</summary><div style="overflow:auto;max-height:300px">'+table(['Día','Hora','Movimiento','Persona','Relacionado','Importe UM'],ops.map(r=>[r.day,time(r.minute),esc(r.kind),jump(r.uid),jump(r.peer),num(r.amount)]))+'</div></details>',true)
}
function enterprise(personal=false){
 const b=state.businesses
 if(!b)return ''
 const uid=state.person.uid
 const mine=f=>!personal||[f.owner,f.worker,f.relieved,f.previous].includes(uid)
 const firms=b.firms.filter(mine)
 const log=b.log.filter(mine)
 const label=k=>({eggs:'Huevos',milk:'Leche',oil:'Aceite'})[k]||esc(k)
 const days=b.days.map(d=>({...d,rows:d.rows.filter(mine)})).filter(d=>d.rows.length)
 const sum=(rows,k)=>num(rows.reduce((n,f)=>n+(f[k]||0),0))
 const d=days[0],bid=b.decision
 if(personal&&!log.length&&!firms.length&&!bid&&!b.receipts?.length&&!days.length)return ''
 const ledger=rows=>'<div style="max-height:360px;overflow:auto">'+table(['Tienda','Rubro','Titular','Encargado','Minutos','Precio / kg','Compras kg','Merma kg','Ventas kg','Ventas UM','Jornal','Tributo','Resultado'],rows.map(f=>['T'+f.id,label(f.good),jump(f.owner),jump(f.worker),num(f.minutes),num(f.price),num(f.bought),num(f.spoilage),num(f.sold),num(f.sales),num(f.paid),num(f.tax),num(f.profit)]))+'</div>'
 const transport=!personal&&b.fleet?.length?'<h3>Transporte de mercancías</h3>'+table(['Camión','Fase','Cupo kg','Entregó kg','Estado %','Viajes'],b.fleet.map(v=>[v.id,esc(v.status),num(v.capacity),num(v.kg),num(v.condition),v.trips])):''
 const coverage=d?'<h3>Coordinación y confianza · día '+d.day+'</h3><div style="overflow:auto">'+table(['Tienda','Relevado','Encargado','Minutos','Impedimentos en minutos','Selección','Vínculo','Confianza','Reputación'],d.rows.map(f=>['T'+f.id,jump(f.relieved),jump(f.worker),f.minutes,esc(Object.entries(f.delays||{}).map(([k,v])=>k+' '+v).join(' · '))||'—',num(f.selection),esc(f.outcome||'—'),num(f.trust),num(f.reliability)]))+'</div>':''
 const receipt=personal&&b.receipts?.length?'<h3>Última compra familiar en tiendas</h3>'+table(['Tienda','Producto','Kg','UM'],b.receipts.map(r=>['T'+r.firm,label(r.good),num(r.qty),num(r.amount)])):''
 const choice=personal&&bid?'<p>Día '+bid.day+' · '+esc(({open:'Postularse para abrir',manage:'Gestionar tienda',work:'Ofrecer trabajo',rest:'Descansar'})[bid.choice])+' · Puntuación '+num(bid.score)+' · '+(bid.choice==='work'?'Jornal solicitado '+num(bid.ask)+' UM':'Margen propuesto '+num(100*bid.margin)+' %')+'</p>':''
 return panel(personal?'Participación comercial':'Tiendas familiares',
  (!b.enabled?'<p>Actividad en pausa. Requiere Compradores y Tiendas familiares en el laboratorio.</p>':'')+
  choice+receipt+transport+coverage+
  (d?'<h3>Último cierre · día '+d.day+'</h3>'+stats([['Establecimientos',d.rows.length],['Ventas (UM)',sum(d.rows,'sales')],['Jornales (UM)',sum(d.rows,'paid')],['Impuestos (UM)',sum(d.rows,'tax')],['Resultado neto (UM)',sum(d.rows,'profit')],['Merma (kg)',sum(d.rows,'spoilage')]])+ledger(d.rows):'<p>Las candidaturas se resuelven a las 06:02 y las ventas a las 17:00.</p>')+
  (firms.length?'<h3>Establecimientos activos</h3>'+table(['Tienda','Producto','Sede','Titular','Encargado','Turno','Caja','Inventario kg','Costo en stock','Margen','Resultado acumulado'],firms.map(f=>['T'+f.id,label(f.good),'H'+f.home,jump(f.owner),jump(f.worker),num(f.minutes)+' / 60',num(f.cash),num(f.stock),num(f.basis),num(100*f.markup)+' %',num(f.total)])):'')+
  (days.length>1?'<details><summary>Resultados de cierres anteriores</summary>'+table(['Día','Ventas','Jornales','Tributos','Resultado'],days.slice(1).map(x=>[x.day,sum(x.rows,'sales'),sum(x.rows,'paid'),sum(x.rows,'tax'),sum(x.rows,'profit')]))+'</details>':'')+
  (log.length?'<details><summary>Aperturas, contratos y liquidaciones</summary><div style="overflow:auto;max-height:260px">'+table(['Día','Tienda','Titular','Operación','Encargado','UM'],log.map(x=>[x.day,'T'+x.firm,jump(x.owner),esc(x.kind)+(x.reason?' · '+esc(x.reason):''),jump(x.worker),num(x.amount)]))+'</div></details>':'')+
  '<p class="sub">Los importes están en UM. Un contrato indica la oferta. El jornal corresponde al tiempo efectivo. El resultado incluye cambios de inventario, gastos e impuestos.</p>',true)
}
function repairs(personal=false){
 const m=state.maintenance
 if(!m)return ''
 const uid=state.person.uid,d=m.days[0],p=m.plan,v=m.vote
 const records=m.log.filter(r=>!personal||[r.uid,r.worker,r.firm].includes(uid))
 const log=records.length?'<details open><summary>Actividad reciente</summary><div style="overflow:auto;max-height:260px">'+table(['Día','Acción','Persona','Oficial','Taller','Pago del hogar','Aporte público','Jornal'],records.map(r=>[r.day,esc(r.kind),jump(r.uid),jump(r.worker),jump(r.firm),num(r.paid),num(r.aid),num(r.wage)]))+'</div></details>':''
 if(personal){
   if(!p&&!log)return ''
   return panel('Decisión de mantenimiento',(p?'<p>Día '+p.day+' · H'+p.home+' · <b>'+esc(p.choice)+'</b> · '+esc(p.result??'Sin orden')+'</p>'+
   stats([['Daño',num(p.damage)],['Efectivo (UM)',num(p.cash)],['Confianza',num(p.trust)],['Estrés',num(p.stress)],['Ejemplo vecinal',p.example?'Sí':'No'],['Puntuación',num(p.score)]])+
   '<p class="sub">Se conservan 5 UM. Contratar requiere '+(6-p.aid)+' UM adicionales y 13 puntos. La espera sube la prioridad. '+(p.worker?'Oficial '+jump(p.worker)+' · taller de '+jump(p.firm):'')+(p.after?' · Estado '+num(p.before)+' → '+num(p.after):'')+'</p>':'')+log,true)
 }
 const n=m.bands.reduce((s,b)=>s+b.n,0),affected=m.bands.reduce((s,b)=>s+b.affected,0)
 return panel('Mantenimiento y economía local',
  (m.active?'':'<p>Desactivado. Requiere talleres, infraestructura y pedidos de reparación.</p>')+
  (d?stats([['Día',d.day],['Talleres / cupos',m.tools.length+' / '+(m.limit??8)],['Pedidos',d.requests],['Asignados',d.assigned],['Entregados',d.done],['Parciales',d.partial??0],['Sin atender',d.unmet],['Ventas (UM)',num(d.sales)],['Jornales (UM)',num(d.payroll)],['Subsidios (UM)',num(d.aid)]]):'<p>La próxima ronda de pedidos comienza a las 05:59.</p>')+
  (v?'<p>Votación de subsidio · '+v.yes+' de '+v.total+' a favor · '+(v.passed?'aprobado':'rechazado')+' hasta el día '+v.until+'</p>':'')+
  log+'<details><summary>Histórico y herramientas</summary>'+table(['Día','Pedidos','Asignados','Entregas','Parciales','Ventas','Jornales','Ayuda'],m.days.map(x=>[x.day,x.requests,x.assigned,x.done,x.partial??0,num(x.sales),num(x.payroll),x.aid]))+
  table(['Taller','Estado de herramientas'],m.tools.map(x=>[jump('C'+x.id),meter(x.tool)]))+'</details>'+
  '<h3>Movilidad y vivienda</h3>'+stats([['Fuera del pueblo',m.away],['Remesas acumuladas (UM)',num(m.remittances)],['Adultos en vivienda bajo 85/100',n?num(100*affected/n)+' %':'—'],['Ajuste por edad ECV',m.weighted==null?'Sin cobertura':num(100*m.weighted)+' %']])+
  '<details><summary>Referencia de edad · DANE ECV 2025, Bolívar</summary>'+table(['Edad','Adultos','En vivienda bajo 85','Peso de referencia'],m.bands.map(b=>[esc(b.age),b.n,b.affected,num(100*b.weight)+' %']))+
  '<p class="sub">Se aplican pesos de edad a los resultados simulados. El umbral de daño es experimental. La encuesta aporta únicamente la estructura de edad.</p></details>',true)
}
function propertyPanel(personal=false){
 const m=state.propertyMarket
 if(!m?.rows.length)return ''
 const home=state.family.id,uid=state.person.uid
 const rows=personal?m.rows.filter(r=>r.home===home||r.owner===uid):m.rows
 const events=personal?m.events.filter(e=>e.home===home||e.uid===uid||e.other===uid):m.events
 const n=key=>rows.filter(r=>r.tenure===key).length
 const label=r=>r.home?'H'+r.home:'Solar '+(r.lot+1)
 const list=table(['Inmueble','Ocupación','Titular','Avalúo','Canon diario','Arriendo pendiente','Capital hipotecario','Cuota vencida e interés','Autoconstrucción'],
  rows.map(r=>[label(r),esc(r.tenure),jump(r.owner),money(r.price),r.rent?money(r.rent):'—',r.arrears?money(r.arrears):'—',r.loan.principal?money(r.loan.principal):'—',r.loan.principal?money(r.loan.due+r.loan.interest):'—',r.build?r.build.minutes+' / '+r.build.target+' min':'—']))
 const d=personal&&m.decision
 const actions={buy:'Comprar de contado',mortgage:'Solicitar hipoteca',build:'Autoconstruir',invest:'Ofertar por vivienda libre'}
 const decision=d?'<h3>Última decisión de vivienda · día '+d.day+'</h3><p>'+esc(actions[d.choice]||'Aplazar')+' · importe '+money(d.cost)+' · efectivo '+num(d.cash)+' UM · tolerancia al riesgo '+num(d.risk)+' · aspiración '+num(d.ambition)+'</p><p class="sub">La elección muestra la intención. Consulta los movimientos para confirmar el resultado.</p>':''
 return panel(personal?'Vivienda y patrimonio':'Mercado inmobiliario',
  (m.enabled?'':'<p>Mercado en pausa.</p>')+
  (personal?'':stats([['Propias',n('Propia')],['En arriendo',n('Arriendo')],['Libres',n('Libre')],['Hipotecas activas',rows.filter(r=>r.loan.principal).length],['En autoconstrucción',rows.filter(r=>r.build).length]]))+
  decision+'<div style="overflow:auto;max-height:360px">'+list+'</div>'+
  (events.length?'<details '+(personal?'open':'')+'><summary>Movimientos recientes · '+events.length+'</summary><div style="max-height:320px;overflow:auto">'+table(['Día','Inmueble','Operación','Persona','Contraparte','Importe'],events.map(e=>[e.day,label(e),esc(e.kind),jump(e.uid),e.other?jump(e.other):'—',money(e.amount)]))+'</div></details>':'')+
  '<p class="sub">El avalúo depende de la ubicación, el estado y los servicios. Las operaciones usan unidades monetarias simuladas. La hipoteca indica el precio de venta y la cuota indica el pago efectivo.</p>',true)
}
function realEstate(v){
 const b=state.buildings,t=v.tasks?.['Construcción']
 if(!b)return ''
 const units=v.vacant??(v.constructionSite?[{...v.constructionSite,lot:v.ready}]:[])
 const phase=t?(t.work<72?'Cimientos':t.work<234?'Muros':t.work<324?'Cubierta':'Acabados'):''
 return panel('Vivienda y crecimiento del pueblo',stats([['Hogares',b.occupied],['Viviendas libres',units.length+' / '+(v.reserveTarget??'—')],['En terminación',b.unfinished],['Estado inferior a 60',b.critical]])+
 '<p>Daño pendiente de las viviendas familiares · '+num(b.damage)+' puntos. Hogares de cinco o más personas · '+num(v.pressure)+' · hogares con potencial de emancipación '+num(v.potentialHomes)+'.</p>'+
 (t?'<p>Solar '+(t.lot+1)+' · '+phase+' · '+num(t.work)+' / 360 unidades de trabajo</p><progress max="360" value="'+Number(t.work)+'"></progress>':'<p>Sin construcción municipal en curso.</p>')+
 (units.length?table(['Solar libre','Ubicación','Estado','Entrega'],units.map(u=>[u.lot+1,num(u.x)+', '+num(u.y),num(u.condition),u.day??'Anterior'])):''),true)
}
function worksOverview(){
 const rows=state.housing?.rows||[]
 if(!rows.length)return panel('Obras familiares','Sin planes registrados en este corte.',true)
 const total=k=>rows.reduce((sum,p)=>sum+p[k],0)
 return panel('Obras familiares',stats([['Planes activos',rows.filter(p=>p.active).length],['Bloques acumulados',total('blocks')],['Materiales comprados',money(total('materials'))],['Jornales pagados',money(total('wages'))]])+
 '<p>Selecciona al titular para consultar el plan familiar. Los importes y bloques son acumulados.</p>'+
 '<div style="overflow:auto;max-height:420px">'+table(['Hogar','Titular','Meta','Última etapa','Fondo','Unidades','Bloques','Pagos por trabajo'],rows.map(p=>['H'+p.home,jump(p.owner),esc(p.goal),esc(p.stage),money(p.fund),p.units,p.blocks,money(p.wages)]))+'</div>',true)
}
function work(){
 const {territory:v,municipal:m,openings}=state
 const contracts=Object.entries(v.contracts||{})
 return stats([['Contratos',contracts.length],['Vacantes',openings.length],['Pagado hoy',num(v.paid)+' UM'],['Por pagar',num(Object.values(v.due||{}).reduce((a,b)=>a+b,0)/100)+' UM'],['Pensiones',num(v.pension)+' UM'],['Recaudo',num(v.taxes)+' UM']])+
 '<div class="grid">'+rhythmsPanel()+traffic()+mobility()+enterprise()+repairs()+realEstate(v)+propertyPanel()+schedulePanel()+worksOverview()+panel('Contratos de servicio',table(['Oficio','Titular','Hasta día','UM / hora','Min hoy','En servicio','Postulantes'],contracts.map(([job,c])=>[esc(job),jump(c.uid),c.until,num(.6*c.rate),v.shifts[job]||0,v.working[job]?'Sí':'—',c.applicants]))+
 '<p class="sub">Vacantes · '+(openings.map(esc).join(', ')||'Ninguna')+'</p>',true)+
 panel('Puestos municipales',table(['Servicio','Turno','Presente'],Object.entries(m.staff||{}).map(([j,u])=>[esc(j),jump(u),m.working[j]?'Sí':'—'])))+
 panel('Actividad laboral y etapas',bars(state.roles))+
 panel('Infraestructura',table(['Activo','Estado / 100'],Object.entries(v.assets||{}).map(([name,a])=>[esc(name),meter(a.condition)]))+'<p>Electricidad · '+num(v.power)+' / '+num(v.demand)+' unidades</p>')+
 panel('Obras',table(['Lugar','Oficio','Minutos'],Object.entries(v.tasks||{}).map(([j,a])=>[esc(a.name),esc(j),a.work]))+'<p>'+num(v.repairs)+' reparaciones · '+num(v.built)+' viviendas terminadas · '+num(v.recycled)+' residuos clasificados</p>')+
 panel('Sectores al inicio del día',table(['Sector','Hogares','Saldo medio (UM)','Estado medio','Sin electricidad'],Object.entries(v.zones||{}).map(([k,z])=>[esc(k),z.homes,num(z.cash),num(z.condition),z.outages])),true)+'</div>'
}
const metrics={social:'Actividades del pueblo · bits',individual:'Persona media · bits',household:'Hogar medio · bits',economic:'Distribución del saldo · bits',gini:'Gini de saldos',condition:'Estado de activos',energy:'Hogares sin electricidad',water:'Hogares sin agua',pending:'Residuos pendientes',balance:'Tesorería · UM',teaching:'Clase con docente · min',uncovered:'Clase sin docente · min'}
function incidents(r){
 if(!r)return ''
 const events=[...r.active,...r.history]
 const series=events.flatMap(e=>[['Inicio',e.before],['Última muestra',e.during],['Fin',e.final],['24 h después',e.follow]].filter(([,s])=>s).map(([stage,s])=>['#'+e.id,stage,s.tick,num(s.stress),s.workers,num(s.shortage),num(s.cash),num(s.repairs)]))
 const rows=events.map(e=>['#'+e.id+' '+esc(e.kind)+' · '+(e.manual?'manual':'natural'),esc(e.uid||(e.home?'H'+e.home:'Pueblo')),e.start,num(e.peak),num(e.level),e.end?num(e.end-e.until)+' min':'En curso',num(e.load)])
 return panel('Incidentes y recuperación',(rows.length?table(['Origen','Alcance','Paso inicial','Máximo','Actual','Disipación','Carga acumulada'],rows):'<p>Sin incidentes registrados desde la activación.</p>')+
 '<p>La carga suma intensidades por minuto simulado. La disipación mide cuánto tarda en cesar el efecto directo después de la fase inicial. Las consecuencias económicas y sociales pueden durar más.</p>'+(series.length?'<details><summary>Comparar antes, durante y después</summary>'+table(['Caso','Fase','Paso','Estrés medio','Trabajadores','Déficit kg','Caja mercado','Reparaciones'],series)+'<p>Estrés del grupo indicado. Los otros indicadores corresponden al pueblo. Pueden coincidir varios incidentes y cambios de horario.</p></details>':'')+details('Parámetros e historial',r),true)
}
function town(){
 const {territory:v,metrics:m}=state,points=(v.days||[]).filter(d=>d[metric]!=null)
 const values=points.map(d=>d[metric]),max=Math.max(...values),min=Math.min(...values)
 const xy=values.map((a,i)=>[12+716*i/Math.max(1,values.length-1),max===min?96:178-162*(a-min)/(max-min)])
 const svg='<svg class="chart" viewBox="0 0 740 195" role="img" aria-label="Serie de '+metrics[metric]+'"><polyline points="'+xy.join(' ')+'" stroke="#11755e" stroke-width="3" fill="none"/>'+xy.map(([x,y],i)=>'<circle cx="'+x+'" cy="'+y+'" r="4" fill="#165746"><title>Día '+points[i].day+' · '+num(values[i])+'</title></circle>').join('')+'</svg>'
 return stats([['Personas',state.roster.length],['Gini',num(m.gini)],['Instituciones',num(m.institutional)+' bits'],['Residuos por zona',num(m.territorial)+' bits'],['Tesorería',num(m.balance)]])+
 '<div class="grid">'+collectiveGoals(state.cognition)+learningPanel()+performancePanel(state.performance)+incidents(state.risk)+panel('Evolución diaria','<select id="metric" aria-label="Indicador">'+Object.entries(metrics).map(([k,v])=>'<option value="'+k+'" '+(metric===k?'selected':'')+'>'+v+'</option>').join('')+'</select>'+
 (points.length?svg+'<div class="row"><span>Día '+points[0].day+' · '+num(values[0])+'</span><span>Día '+points.at(-1).day+' · '+num(values.at(-1))+'</span></div>':'Sin muestras.')+
 '<p class="sub">Última muestra de cada día, cada 15 minutos simulados. El último día puede estar incompleto.</p>',true)+panel('Actividad en este corte',bars(state.distribution))+
 panel('Cómo leer la diversidad','<p>Shannon mide cómo se reparten las observaciones. Más bits indican mayor diversidad. No puntúa el bienestar ni el realismo.</p><p>Persona utiliza muestras de su día. Hogar y pueblo comparan las actividades simultáneas. Instituciones reparte los minutos entre oficios y territorio distribuye los residuos pendientes entre zonas. La concentración económica se mide también con el Gini de saldos individuales de trabajadores.</p>'+details('Configuración del experimento',state.flags))+'</div>'
}
function download(name,obj){
 const url=URL.createObjectURL(new Blob([JSON.stringify(obj,null,2)],{type:'application/json'}))
 const a=document.createElement('a');a.href=url;a.download=name+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
}
function review(){
 return '<div class="grid">'+panel('Muestra de auditoría','<p>Hasta dos residentes por grupo de edad y zona urbana o rural, con semilla '+state.seed+'. Cada código abre sus registros.</p>'+state.sample.map(jump).join(' '),true)+panel('Auditar una decisión','<p>Elige una decisión y registra tu juicio. La evaluación se descarga en tu dispositivo. Evita datos personales de participantes.</p><form id="audit"><label>Registro<select id="decision">'+state.timeline.map((r,i)=>'<option value="'+i+'">'+time(r.minute)+' · '+esc(r.action)+'</option>').join('')+'</select></label><p id="evidence"></p><label>Evaluación<select id="rating"><option>Sin evidencia suficiente</option><option>Plausible</option><option>Poco plausible</option><option>Contradice la observación</option></select></label><label>Dimensión<select id="criterion"><option>Motivación</option><option>Horario</option><option>Distancia</option><option>Remuneración</option><option>Relación familiar</option></select></label><p></p><button '+(state.timeline.length?'':'disabled')+'>Descargar evaluación</button></form>')+
 panel('Contraste con observaciones','<p>Carga un CSV agregado y anonimizado con columnas <b>indicador,observado,n</b>. Se compara con la muestra seleccionada. El archivo permanece en este navegador.</p><input type="file" id="csv" accept=".csv"><p id="error"></p><div id="comparison"></div>'+details('Indicadores admitidos y unidades',metrics)+'<p class="sub">Exige la misma unidad, población y hora. Una diferencia pequeña no demuestra validez. Usa observaciones independientes para contrastar un ajuste.</p>')+'</div>'
}
function render(){
 document.querySelectorAll('[data-view]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.view===view)))
 if(!state)return
 $('content').innerHTML=({life,work,town,community,review}[view]||life)()
 const params=new URLSearchParams({uid:state.person.uid,view})
 if($('cut').value)params.set('tick',state.tick)
 history.replaceState(null,'','?'+params)
 if($('outcome'))$('outcome').onchange=e=>{outcome=e.target.value;render()}
 if($('metric'))$('metric').onchange=e=>{metric=e.target.value;render()}
 if($('audit')){
   const d=$('decision'),row=()=>state.timeline[d.value]
   d.onchange=()=>$('evidence').textContent=row()?.reason||'Sin registros'
   d.onchange()
   $('audit').onsubmit=e=>{
     e.preventDefault()
     download('evaluacion-'+state.person.uid+'-'+row().tick,{version:1,uid:state.person.uid,tick:row().tick,day:state.day,seed:state.seed,decision:row(),rating:$('rating').value,criterion:$('criterion').value})
   }
   $('csv').onchange=async e=>{
     const f=e.target.files[0];if(!f)return
     $('comparison').textContent='';$('error').textContent=''
     try{
       if(f.size>100000)throw Error()
       const [head,...lines]=(await f.text()).trim().split(/\r?\n/)
       if(head!=='indicador,observado,n'||!lines.length)throw Error()
       const rows=lines.map(line=>{
         const [k,val,n,...extra]=line.split(',')
         if(!Object.hasOwn(metrics,k)||!val?.trim()||!Number.isFinite(+val)||!Number.isSafeInteger(+n)||+n<1||extra.length)throw Error()
         const sim=state.metrics[k]
         return [metrics[k],num(+n),num(+val),num(sim),sim==null?'—':num(sim-val)]
       })
       $('comparison').innerHTML=table(['Indicador','n','Observado','Modelo','Diferencia'],rows)
     }catch{$('error').textContent='Revisa encabezado, indicadores y valores numéricos. Usa punto decimal.'}
   }
 }
}
function options(id,values,selected){
 $(id).replaceChildren(...values.map(([k,v])=>new Option(v,k)))
 $(id).value=String(selected)
}
async function load(uid='',tick=''){
 const seq=++version
 $('notice').textContent='Consultando el corte…';$('download').disabled=true
 try{
   const r=await fetch('study?'+new URLSearchParams({uid,tick}))
   const data=await r.json()
   if(seq!==version)return
   if(!r.ok){
     if(uid&&r.status===404&&data.error?.startsWith('Persona'))return load('',tick)
     throw Error(data.error||'No se pudo consultar el archivo')
   }
   state=data
   const archived=new Set(data.coldDays||[])
   options('cut',[['','Ahora'],...data.frames.map(([k,d,t])=>[k,'Día '+d+' · '+time(t)+(archived.has(d)?' · Parquet':'')])],tick)
   const homes=[...new Set(data.roster.map(a=>a.home))].sort((a,b)=>a-b)
   options('home',homes.map(h=>[h,'Hogar H'+h]),data.family.id)
   options('person',data.roster.map(a=>[a.uid,a.uid+' · '+a.age+' años · H'+a.home]),data.person.uid)
   $('notice').textContent=(tick?(archived.has(data.day)?'Archivo Parquet':'Archivo reciente'):'Última consulta')+' · Día '+data.day+' · '+time(data.minute)+' · Paso '+data.tick+' · Semilla '+data.seed+(data.territory.sample?'':' · Sin indicadores nuevos en este corte')
   $('download').disabled=false;render()
 }catch(e){if(seq===version){$('notice').textContent=e.message;state=null;$('content').replaceChildren()}}
}
$('cut').onchange=()=>load($('person').value,$('cut').value)
$('person').onchange=$('refresh').onclick=() =>load($('person').value,$('cut').value)
$('home').onchange=()=>load(state?.roster.find(r=>r.home===Number($('home').value))?.uid,$('cut').value)
$('download').onclick=()=>download('matuya-'+state.person.uid+'-'+state.tick,state)
$('tabs').onclick=e=>{if(e.target.dataset.view){view=e.target.dataset.view;render()}}
$('content').onclick=e=>{if(e.target.dataset.uid){view='life';load(e.target.dataset.uid,$('cut').value)}}
if(!['life','work','town','community','review'].includes(view))view='life'
load(query.get('uid')||'',query.get('tick')||'')
