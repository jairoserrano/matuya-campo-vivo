import {Vector3} from 'three'

const controls={variability:'Variabilidad de decisiones',influence:'Influencia social',wear:'Desgaste material',incidence:'Probabilidad diaria de incidente',emotion:'Peso del estrés en la elección',forget:'Olvido de reconciliaciones',recovery:'Recuperación y reparaciones',volatility:'Recargo máximo de importación'}
const incidents={personal:'Tensión personal',familiar:'Sobrecarga del hogar',comunitario:'Desconfianza en avisos',económico:'Alza de complementos',ambiental:'Transporte reducido',institucional:'Demora en obras'}
import {flags} from './banderas.js'
export {flags}
const layers={
 news:['Avisos','Dorado · señal   /   Turquesa · aviso recibido'],
 contacts:['Contactos','Líneas desde la persona hasta sus contactos'],
 care:['Cuidado','Naranja · pendiente   /   Verde · cubierto'],
 cash:['Dinero','Azul · 10 UM o más   /   Naranja · menos de 10'],
 water:['Agua','Azul · servicio   /   Rojo · sin servicio'],
 land:['Tenencia','Oro · propia   /   Azul · arrendada   /   Verde · comunal'],
 mood:['Emociones','Rojo · estrés > 54   /   Oro · alegría > 63   /   Verde · resto'],
 health:['Salud','Rojo · reposo   /   Verde · sin reposo']
}
const groups=[
 ['Cultivos, agua y clima','sinMagia preparacion water climate clima fao56 gradosDia radiacion anegamiento contagio drought adjudicacion aprendeSiembra cultivosBolivar hato linderos aperos cuentasFinca energia'],
 ['Territorio y transporte','selva fronteraAgricola madera peligros viajes roads viaLluvia closure vehicles mobility traffic busReal avoidance cedePaso infrastructure maintenance landscape'],
 ['Comercio y economía','localMarket commerce enterprises credit creditoFormal interesInformal plaza tendero choques crisis cooperativas housingMarket mortgages escalaReal libros'],
 ['Personas y familias','demography casaFamiliar households despensas relations convivencia fisiologia personality psychology habitos saludReal rhythms lifePlans socialLife migration'],
 ['Trabajo y comunidad','collective initiatives workshops regionalSkills careers coordination respuesta council justicia elecciones cementerio registroCivil culture costumbres vecindad locales regionViva']
]
const normalize=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
function scenario(panel,reader){
 const used=new Set(),sections=[]
 const search=panel.querySelector('#findFlag')
 for(const [title,keys] of [...groups,['Decisiones y observación',Object.keys(flags).join(' ')]]){
   const options=keys.split(' ').filter(k=>flags[k]&&!used.has(k))
   if(!options.length)continue
   const section=document.createElement('details'),summary=document.createElement('summary')
   const count=document.createElement('small')
   summary.append(title,count);section.append(summary)
   const items=options.map(k=>{
     used.add(k)
     const label=document.createElement('label'),input=document.createElement('input')
     input.type='checkbox';input.id='flag-'+k;input.disabled=reader
     label.append(input,flags[k]);section.append(label)
     return {key:k,label,input,match:normalize(title+' '+flags[k]+' '+k)}
   })
   panel.querySelector('#labFlags').append(section)
   section.open=!sections.length
   sections.push({section,count,items})
 }
 const result=panel.querySelector('#flagResult')
 search.oninput=()=>{
   const query=normalize(search.value.trim())
   let n=0
   for(const group of sections){
     if(!group.searching)group.wasOpen=group.section.open
     group.searching=!!query
     let visible=0
     for(const item of group.items){
       item.label.hidden=!item.match.includes(query)
       if(!item.label.hidden)visible++
     }
     group.section.hidden=!visible
     group.section.open=query?!!visible:group.wasOpen
     n+=visible
   }
   result.textContent=query?n+' de '+used.size+' opciones':''
 }
 search.addEventListener('keydown',event=>{
   if(event.key==='Escape'&&search.value){event.preventDefault();event.stopPropagation();search.value='';search.oninput()}
 })
 return state=>{
   let total=0
   for(const {count,items} of sections){
     let on=0
     for(const item of items){
       const checked=!!state[item.key]
       if(checked)on++
       if(item.input.checked!==checked)item.input.checked=checked
     }
     const status=on+' de '+items.length
     if(count.textContent!==status)count.textContent=status
     total+=on
   }
   const overall=panel.querySelector('#flagCount'),text=total+' de '+used.size+' activas'
   if(overall.textContent!==text)overall.textContent=text
 }
}
export function laboratory(boot,edit,show,look,canvas,reader=false){
 if(!boot.lab)return {update(){},frame(){},visible:()=>true}
 const $=id=>document.getElementById(id)
 const box=document.createElement('aside'),btn=$('labOpen')
 btn.hidden=false
 box.id='labPanel'; box.hidden=true
 document.querySelector('main').append(box)
 box.innerHTML=`
 <div class="line"><h2>Laboratorio</h2><button id="labExit">Cerrar</button></div>
 <small id="labDate"></small>
 <div class="grid"><select id="labLens" aria-label="Perspectiva"><option value="all">Investigador</option><option value="one">Individual</option></select>
 <select id="layer" aria-label="Capa">${Object.entries(layers).map(([k,v])=>'<option value="'+k+'">'+v[0]+'</option>').join('')}</select></div>
 <p id="labLegend"></p>
 <div class="line"><select id="who" aria-label="Persona"></select><button id="locate">Enfocar</button><button id="residence">Casa</button><a id="bioLink" style="color:inherit">Red de vida ↗</a></div>
 <p id="footStats"></p><p id="decision"></p><small id="memory"></small>
 <div id="research">
 <h3>Información</h3>
 <select id="labMode"><option value="A">A · Global</option><option value="B">B · Observación propia</option><option value="C">C · Observación y avisos</option></select>
 <p id="caseStats"></p><button id="inject">Señal incierta</button>
 <details id="learnPanel"><summary>Aprendizaje de metas</summary>
 <label>Tratamiento <select id="learningMode">
 <option value="A">A · Catálogo fijo</option><option value="P">P · Solo preferencias</option>
 <option value="B">B · Individual</option><option value="C">C · Social</option>
 <option value="D">D · Social y junta</option></select></label>
 <p id="learnNote"></p><a href="estudio.html?view=town">Metas, difusión y coste del motor</a></details>
 <details id="riskPanel"><summary>Incertidumbre y recuperación</summary>
 <p>Los cambios se aplican al pueblo en vivo. Cada día a las 05:00 se evalúa un posible incidente.</p>
 ${Object.entries(controls).map(([k,v])=>'<label style="display:block">'+v+' <output id="val-'+k+'"></output><input style="display:block;width:100%" type="range" min="0" max="100" id="risk-'+k+'"></label>').join('')}
 <p id="riskStatus"></p>
 <select id="riskKind" aria-label="Incidente">${Object.entries(incidents).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')}</select>
 <div class="grid"><label>Intensidad % <input type="number" id="riskPeak" min="1" max="100" value="50" style="width:5em"></label><label>Horas <input type="number" id="riskHours" min="1" max="72" value="12" style="width:5em"></label></div>
 <button id="riskStart">Provocar incidente</button>
 <a href="estudio.html?view=town">Ver evolución del pueblo</a></details>
 <details><summary>Población y territorio</summary><p id="lifeCounts"></p><button id="balance">Equilibrar residencias</button><button id="ages">Ajustar edades ECV</button><p>Solo en la copia inicial pausada. Cambios persistentes.</p></details>
 <details open id="scenario"><summary>Escenario <small id="flagCount"></small></summary>
 <input id="findFlag" type="search" placeholder="Buscar una opción" aria-label="Buscar en el escenario">
 <small id="flagResult" role="status"></small>
 <div id="labFlags"></div>
 <p id="climateNote">El clima local se actualiza a medianoche. El clima de la tesis añade temperatura y radiación. El anegamiento utiliza el drenaje de FAO-56.</p></details>
 <details><summary>Agua y junta</summary>
 <select id="allocation"><option value="turns">Turnos por tramo</option><option value="emergency">Emergencia</option><option value="current">Regla original</option></select>
 <p id="service"></p><button id="vote">Convocar junta · obra de 18 UM</button></details>
 <details><summary>Hogar y mercado</summary>
 <p id="finances"></p><button id="leasePlot"></button><button id="extendHome"></button></details>
 <p><a href="parametros.html">Panel de control: todos los parámetros ↗</a></p>
 <details open><summary>Bitácora</summary><a href="history/decisiones.csv" download>Decisiones ↓</a> · <a href="history/laboratorio.csv" download>Hogares ↓</a><div id="labLog"></div></details></div>`
 const updateScenario=scenario(box,reader)
 if(reader){
   const info=document.createElement('p')
   info.className='readNotice'; info.textContent='Solo lectura · Puedes explorar las opciones sin modificar el pueblo.'
   $('labDate').after(info)
   for(const el of $('research').querySelectorAll('select,button,input:not(#findFlag)'))el.disabled=true
 }
 const sheet=document.createElement('canvas')
 sheet.id='labMap';sheet.hidden=true
 canvas.after(sheet)
 const context=sheet.getContext('2d')
 let w,i,f,byId,keys='',individual=false
 const send=(key,value,extra={})=>edit({op:'lab',key,value,...extra})
 btn.onclick=$('labExit').onclick=()=>{
   if(box.hidden&&document.body.classList.contains('expanded'))$('expand').click()
   box.hidden=!box.hidden;sheet.hidden=box.hidden
   btn.setAttribute('aria-expanded',String(!box.hidden))
   document.querySelector('main').classList.toggle('studying',!box.hidden)
   show()
 }
 for(const id of ['labLens','layer','who'])$(id).onchange=show
 $('labMode').onchange=e=>send('mode',e.target.value)
 $('allocation').onchange=e=>send('policy',e.target.value)
 for(const key in controls){
   const slider=$('risk-'+key)
   slider.oninput=()=>txt('val-'+key,slider.value+' %')
   slider.onchange=()=>send(key,+slider.value)
 }
 $('learningMode').onchange=e=>send('learningMode',e.target.value)
 $('riskStart').onclick=()=>send('incident',$('riskKind').value,{peak:+$('riskPeak').value,hours:+$('riskHours').value})
 for(const key in flags)$('flag-'+key).onchange=e=>send(key,e.target.checked)
 for(const key of ['balance','ages'])$(key).onclick=()=>send(key,true)
 $('vote').onclick=()=>send('proposal',true)
 $('inject').onclick=()=>send('signal',i)
 $('locate').onclick=()=>look(f.x,f.y,8)
 $('residence').onclick=()=>look(f.homeX,f.homeY,9)
 $('leasePlot').onclick=()=>send('lease',f.id,{plot:i,owner:w.plots[i].owner})
 $('extendHome').onclick=()=>send('build',f.home)
 const txt=(key,s)=>{$(key).textContent=s}
 const visible=n=>!individual||w.lab.mode==='A'||w.lab.cases[n]?.source==='operador'||f?.reports?.includes(n)
 function update(world,selected){
   w=world;i=selected; individual=!box.hidden&&$('labLens').value==='one'
   if(box.hidden)return
   byId=new Map(w.farmers.map(a=>[a.id,a]))
   const ids=[...byId.keys()].join()
   if(keys!==ids){
     keys=ids
     const old=$('who').value
     $('who').replaceChildren(...w.farmers.map(a=>new Option('C'+a.id,a.id)))
     if(byId.has(+old))$('who').value=old
   }
   f=byId.get(+$('who').value)
   if(!f){individual=false;txt('decision','Sin agentes activos');$('research').hidden=true;return}
   $('bioLink').href='vida-red.html?id='+f.id+'&day='+w.day+'&minute='+w.minute
   const l=w.lab,p=l.people[f.id],h=w.homes[f.home-1],z=w.plots[i],b=l.board
   const flows=l.passages
   txt('footStats',flows&&l.flags.avoidance&&l.flags.roads?
    (individual?'':flows.outside+' en exterior · '+flows.running+' corriendo · '+flows.waiting+' esperando paso\n'+flows.detours+' desvíos · '+flows.waits+' esperas · '+flows.yields+' cesiones desde el paso '+flows.start)+
    (f.passage?'\nC'+f.id+' · '+f.passage+' ante '+f.yieldTo:''):'Evasión peatonal inactiva')
   txt('labDate',(l.calendar.name||'Inicio')+' · Semilla '+l.seed)
   txt('labLegend',layers[$('layer').value][1]+(individual?' · Solo avisos y contactos personales':''))
   for(const o of $('layer').options)o.disabled=individual&&!['news','contacts'].includes(o.value)
   if(individual&&$('layer').selectedOptions[0].disabled)$('layer').value='news'
   $('research').hidden=individual
   txt('decision','C'+f.id+' · H'+f.home+' · '+(f.emotion||'Inicio')+'\n'+(f.action||'En espera')+(f.focus>=0?' en P'+(f.focus+1):'')+' · '+(f.reason||'Sin tarea')+'\n'+(f.alternatives||0)+' parcelas posibles'+(f.runnerUp>=0?' · Otra opción P'+(f.runnerUp+1):'')+'\n'+p.travel+' min de viaje · '+p.hours+' min domésticos acumulados')
   txt('memory',(f.reports||[]).map(n=>{
     const m=l.cases[n]?.known[f.id]
     return 'P'+(n+1)+' · '+(m?.via?'vía C'+m.via+' desde C'+m.origin+' · '+Math.round(m.confidence*100)+'%':m?'observada':'aviso general')
   }).join('\n')||'Sin señales conocidas')
   if(individual)return
   const d=l.dynamics
   if(d){
    txt('lifeCounts',d.births+' nacimientos · '+d.deaths+' fallecimientos · '+d.weddings+' matrimonios · '+d.swaps.length+' intercambios de residencia · '+Object.keys(d.tensions).length+' conflictos')
    $('balance').disabled=reader||!w.paused||w.tick!==l.started||!!d.swaps.length
    $('ages').disabled=reader||!w.paused||w.tick!==l.started||d.calibrated
   }
   $('labMode').value=l.mode;$('allocation').value=l.policy
   $('learningMode').value=l.learningMode||'A'
   $('learningMode').disabled=reader||!l.flags.ebdi
   txt('learnNote',!l.flags.ebdi?'Activa Metas y emociones eBDI en Escenario.':'Cierre diario a las 18:00. El cambio afecta a todo el pueblo y conserva su memoria.'+(l.learningMode==='D'?' Para convocar una junta se requieren Liderazgo y Canales.':''))
   $('riskPanel').hidden=!l.risk
   if(l.risk){
     for(const [k,v] of Object.entries(l.risk.settings)){
       const slider=$('risk-'+k)
       if(slider&&!slider.matches(':active')){slider.value=v;txt('val-'+k,v+' %')}
     }
     txt('riskStatus',l.risk.active.map(e=>incidents[e.kind]+' · '+Math.round(100*e.level)+' % · '+(w.tick<e.until?(e.until-w.tick)+' min hasta recuperación':'en recuperación')).join('\n')||'Sin incidentes activos')
   }
   updateScenario(l.flags)
   txt('caseStats',Object.keys(l.cases).length+' abiertas · '+l.mail.length+' en tránsito · '+(l.counts.verificada||0)+' verificadas · '+(l.counts.falsa||0)+' falsas')
   txt('inject','Simular falsa señal en P'+(i+1))
   $('inject').disabled=reader||z.alert||z.pest||z.crop==='empty'
   txt('service',l.withoutWater+' hogares sin servicio\n'+l.segments.map((s,j)=>'T'+(j+1)+' · Estado '+Math.round(s.condition*100)+'% · '+s.served+' riegos').join('\n')+(b?'\nJunta D'+b.day+' · '+b.state+' · '+b.yes+' sí / '+b.no+' no':''))
   $('vote').disabled=reader||b?.state==='convocada'
   txt('finances','H'+h.id+' · '+h.channel+' · Reserva '+h.reserveDays+' días\nDeuda '+h.debt.toFixed(2)+' UM · Vencida '+h.overdue.toFixed(2)+' UM\nPor cobrar '+h.receivable.toFixed(2)+' UM\n'+l.buyers.map(x=>x.name+' · '+Math.round(x.cash)+' UM · '+x.days+' días').join('\n')+'\nP'+(i+1)+(z.tenant?' arrendada a C'+z.tenant:z.owner?' de C'+z.owner:' comunal'))
   txt('leasePlot','Arrendar P'+(i+1)+' a C'+f.id+' · 7 días · 6 UM')
   $('leasePlot').disabled=reader||!!z.tenant||!z.owner||z.owner===f.id||z.listed||f.cash<6
   txt('extendHome','Ampliar H'+h.id+' · 25 UM')
   $('extendHome').disabled=reader||h.level>1
   txt('labLog',l.events.slice(0,12).map(e=>'D'+e.day+' · '+Math.floor(e.minute/60)+'h'+String(e.minute%60).padStart(2,0)+' · '+e.text).join('\n'))
 }
 let last=-Infinity
 function frame(camera,agents){
   if(box.hidden||!f||performance.now()-last<55)return
   last=performance.now()
   const W=canvas.clientWidth,H=canvas.clientHeight
   if(sheet.width!==W||sheet.height!==H){sheet.width=W;sheet.height=H}
   const ctx=context
   ctx.clearRect(0,0,W,H)
   const project=a=>{
     const model=byId.get(a.id)===a?agents.get(a.id):null
     const p=model&&!model.indoor?model.root.position:a
     const q=new Vector3(p.x,p.y,.9).project(camera)
     return Math.abs(q.z)>1?null:[(1+q.x)*W/2,(1-q.y)*H/2]
   }
   const dot=(a,color,r=4)=>{
     const point=project(a);if(!point)return
     ctx.fillStyle=color;ctx.strokeStyle='#183b35';ctx.lineWidth=1.4
     ctx.beginPath();ctx.arc(...point,r,0,7);ctx.fill();ctx.stroke()
   }
   const gold='#ffdf60',blue='#57c9ff',green='#9ae488',red='#ff765a',cyan='#60ffe2'
   function link(a,b){
     if(!a||!b)return
     const x=project(a),y=project(b);if(!x||!y)return
     ctx.beginPath();ctx.moveTo(...x);ctx.lineTo(...y);ctx.strokeStyle='#153c31';ctx.lineWidth=3;ctx.stroke()
     ctx.strokeStyle=cyan;ctx.lineWidth=1.5;ctx.stroke();dot(b,cyan)
   }
   const layer=$('layer').value,l=w.lab
   if(layer==='news')for(const c of Object.values(l.cases)){
     if(!visible(c.plot))continue
     const z=w.plots[c.plot]
     dot(z,gold,7)
     for(const [id,m] of Object.entries(c.known)){
       if(m.until<w.tick||individual&&+id!==f.id)continue
       link(m.via?byId.get(m.via):z,byId.get(+id))
     }
   }
   if(layer==='contacts')for(const id of l.people[f.id].contacts)link(f,byId.get(id))
   if(layer==='land')for(const z of w.plots){
      if(!z.owner||z.owner===f.id||z.tenant===f.id)dot(z,z.tenant===f.id?blue:z.owner?gold:green)
   }
   for(const h of w.homes){
     if(layer==='care')dot(h,h.provided<h.target?'#ff9c46':green)
     if(layer==='water')dot(h,h.waterOK?blue:red)
   }
   for(const a of w.farmers){
     if(layer==='health')dot(a,l.people[a.id].ill>w.day?red:green)
     if(layer==='cash')dot(a,a.cash<10?'#ff9c46':blue)
     if(layer==='mood')dot(a,a.stress>54?red:a.joy>63?gold:green)
   }
   if(l.flags.closure)link({x:-5,y:28},{x:5,y:28})
   dot(f,'white',6)
 }
 return {update,frame,visible,get individual(){return individual}}
}
