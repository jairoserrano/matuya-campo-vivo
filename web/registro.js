// Actas, documentos, propiedades y libros de cuentas. Solo lee: /civil y /libros.
import {hora,saldo,agrupa,tipos,titulo} from './registro-datos.js'
const $=id=>document.getElementById(id)
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const q=new URLSearchParams(location.search)
let view=['actas','personas','propiedad','cuentas'].includes(q.get('vista'))?q.get('vista'):q.get('uid')?'personas':q.get('libro')?'cuentas':'actas'
let civil,cuentas,detalle,uid=q.get('uid'),acta=q.get('acta'),libro=q.get('libro')||'tienda',term='',kind=''

const who=u=>u?'<button class="link" data-uid="'+esc(u)+'">'+esc(u)+'</button>':'—'
const many=a=>a?.length?a.map(who).join(' '):'—'
const act=id=>'<button class="link" data-acta="'+esc(id)+'">'+esc(id)+'</button>'
const card=(k,v,text)=>'<section><small>'+esc(k)+'</small><strong>'+esc(v)+'</strong><span>'+esc(text)+'</span></section>'
const field=(k,v)=>v===undefined?'':'<dt>'+esc(k)+'</dt><dd>'+v+'</dd>'
const off=(name)=>'<section><h2>Todavía no se lleva</h2><p class="hint">La opción «'+esc(name)+'» está apagada en este pueblo.</p></section>'
const get=async url=>{const r=await fetch(url,{headers:{'Cache-Control':'no-store'}});if(!r.ok)throw Error((await r.json().catch(()=>({}))).error||'No se pudo consultar');return r.json()}

function folio(x){
  if(!x)return '<section><p class="hint">Escoge un acta para leerla.</p></section>'
  const late=x.registrada-x.dia
  return '<article class="folio"><aside><b>NOTAS AL MARGEN</b>'+(x.notas.map(n=>'<p>Día '+n.dia+'. '+esc(n.texto)+'</p>').join('')||'<p>Sin notas</p>')+'</aside><div>'+
    '<header><h2>'+esc(titulo(x.tipo))+'</h2><span class="serie">'+esc(x.acta)+'</span></header><dl>'+
    field(x.tipo==='matrimonio'||x.tipo==='separacion'?'Contrayentes':'Persona',many(x.personas))+
    (x.tipo==='nacimiento'?field('Sexo',x.sexo==='F'?'Femenino':x.sexo==='M'?'Masculino':'Sin dato')+field('Padres',many(x.padres)):'')+
    (x.tipo==='defuncion'?field('Edad',x.edad==null?'Sin dato':esc(x.edad)+' años')+field('Causa',esc(x.causa||'Sin dato')):'')+
    field('Casa','H'+esc(x.hogar))+field('Ocurrió','Día '+x.dia)+
    field('Se registró','Día '+x.registrada+(x.origen==='reconstruida'?' <span class="tag old">reconstruida</span>':x.tarde?' <span class="tag late">fuera de plazo · '+late+' días</span>':''))+
    field('Se probó con',esc(x.soporte)+(x.certifica?' ('+who(x.certifica)+')':''))+
    (x.testigos.length?field('Testigos',many(x.testigos)):'')+'</dl>'+
    (x.origen==='reconstruida'?'<p class="hint">Sale del historial del pueblo. Nadie anotó quién declaró ni quién firmó.</p>':
     '<footer><div><b>'+who(x.declara)+'</b>Declara</div><div><b>'+who(x.firma)+'</b>Administración</div></footer>')+'</div></article>'
}

function actas(){
  if(!civil.activo)return off('Registro civil')
  const rows=civil.actas.filter(x=>(!kind||x.tipo===kind)&&(!term||(x.acta+' '+x.personas.join(' ')+' H'+x.hogar).toLowerCase().includes(term)))
  const chosen=civil.actas.find(x=>x.acta===acta)||rows[0]
  const late=civil.pendientes.filter(p=>p.vencida).length
  return '<div class="stats">'+card('ACTAS',civil.actas.length,civil.actas.filter(x=>x.origen==='declarada').length+' declaradas en la alcaldía')+
    card('SIN REGISTRAR',civil.pendientes.length,late+' ya pasaron el plazo')+
    card('VIAJES PERDIDOS',civil.perdidos,'de '+civil.viajes+' diligencias')+
    card('ATIENDE',civil.funcionario||'Nadie',civil.atendiendo?'En su puesto ahora':'No está en su puesto ahora')+'</div>'+
    '<div class="cols"><section><div class="line"><h2>Libro de actas</h2></div><div class="line filters"><input id="term" type="search" placeholder="N-0001, C4, H12…" aria-label="Buscar acta" value="'+esc(term)+'"><select id="kind" aria-label="Clase de acta"><option value="">Todas</option>'+
    Object.entries(tipos).map(([k,v])=>'<option value="'+k+'"'+(k===kind?' selected':'')+'>'+v+'</option>').join('')+'</select></div>'+
    '<div class="rows">'+(rows.map(x=>'<button data-acta="'+esc(x.acta)+'" class="'+(x===chosen?'active':'')+'"><b>'+esc(x.acta)+'</b><span>'+esc(x.personas.join(' y '))+'</span><span>día '+x.dia+'</span></button>').join('')||'<p class="hint">No hay actas con ese filtro.</p>')+'</div></section>'+
    '<div>'+folio(chosen)+'<section style="margin-top:14px"><h2>Hechos sin acta</h2><p class="hint">Lo que ya pasó y nadie ha ido a registrar. La alcaldía no lo sabe.</p><div class="scroll"><table><tr><th>Hecho</th><th class="text">Quién</th><th>Casa</th><th>Desde</th><th>Viajes perdidos</th></tr>'+
    (civil.pendientes.map(p=>'<tr><td>'+esc(tipos[p.tipo]||'Documento')+(p.vencida?' <span class="tag late">vencido</span>':'')+'</td><td class="text">'+many(p.personas)+'</td><td>H'+esc(p.hogar)+'</td><td>día '+p.dia+'</td><td>'+p.viajes+'</td></tr>').join('')||'<tr><td colspan="5">Todo está al día.</td></tr>')+'</table></div></section></div></div>'
}

function ficha(p){
  if(!p)return '<section><p class="hint">Escoge una persona.</p></section>'
  const mine=civil.actas.filter(x=>x.personas.includes(p.uid)||(x.padres||[]).includes(p.uid)),own=civil.propiedad.filter(x=>x.titular===p.uid)
  return '<section><div class="line"><h2>'+esc(p.uid)+'</h2><a class="link" href="generaciones.html?uid='+encodeURIComponent(p.uid)+'">Historia personal ↗</a></div><dl style="margin-top:12px">'+
    field('Documento',p.numero?esc(p.numero)+' · '+esc(p.documento):'Sin documento')+field('Edad',p.edad+' años')+field('Estado civil',esc(p.estado))+
    field('Pareja',who(p.pareja))+field('Padres',many(p.padres))+field('Hijos',many(p.hijos))+field('Casa','H'+esc(p.hogar))+field('Cargo',esc(p.oficio||'—'))+
    field('Propiedades',own.map(x=>esc(x.ref)).join(', ')||'—')+field('Sin registrar',p.falta.map(k=>esc((tipos[k]||'Documento').toLowerCase())).join(', ')||'Nada')+'</dl>'+
    '<h3 style="margin:18px 0 6px">Actas</h3>'+(mine.map(x=>act(x.acta)+' '+esc(tipos[x.tipo].toLowerCase())+' · día '+x.dia).join('<br>')||'<p class="hint">Ninguna. Quien nació o se unió antes de que empezara el historial no tiene acta aquí.</p>')+
    '<h3 style="margin:18px 0 6px">Viven en la casa</h3>'+many(civil.personas.filter(x=>x.hogar===p.hogar&&x!==p).map(x=>x.uid))+'</section>'
}

function personas(){
  if(!civil.activo)return off('Registro civil')
  const rows=civil.personas.filter(p=>(!kind||p.estado===kind)&&(!term||(p.uid+' H'+p.hogar+' '+(p.numero||'')).toLowerCase().includes(term))).sort((a,b)=>a.hogar-b.hogar||b.edad-a.edad)
  const states=agrupa(civil.personas,p=>p.estado),chosen=civil.personas.find(p=>p.uid===uid)||rows[0]
  return '<div class="stats">'+Object.entries(states).sort((a,b)=>b[1].length-a[1].length).map(([k,v])=>card(k.toUpperCase(),v.length,Math.round(100*v.length/civil.personas.length)+' % del pueblo')).join('')+'</div>'+
    (civil.vigentes.length?'<p class="hint">Documentos vigentes de personas fallecidas, porque su muerte no se ha registrado: '+esc(civil.vigentes.join(', '))+'</p>':'')+
    '<div class="cols"><section><h2>Personas y casas</h2><div class="line filters"><input id="term" type="search" placeholder="C4, H12, MTY…" aria-label="Buscar persona" value="'+esc(term)+'"><select id="kind" aria-label="Estado civil"><option value="">Todos los estados</option>'+
    Object.keys(states).map(k=>'<option'+(k===kind?' selected':'')+'>'+esc(k)+'</option>').join('')+'</select></div><div class="rows">'+
    rows.map(p=>'<button data-uid="'+esc(p.uid)+'" class="'+(p===chosen?'active':'')+'"><b>H'+p.hogar+'</b><span>'+esc(p.uid)+' · '+p.edad+' años</span><span>'+esc(p.estado)+'</span></button>').join('')+'</div></section>'+ficha(chosen)+'</div>'
}

function propiedad(){
  if(!civil.activo)return off('Registro civil')
  const rows=civil.propiedad.filter(x=>(!kind||x.clase===kind)&&(!term||(x.ref+' '+(x.titular||'')).toLowerCase().includes(term)))
  const owners=Object.entries(agrupa(civil.propiedad.filter(x=>x.clase==='parcela'&&x.titular),x=>x.titular)).sort((a,b)=>b[1].length-a[1].length)
  const land=civil.propiedad.filter(x=>x.clase==='parcela')
  return '<div class="stats">'+card('CASAS',civil.propiedad.length-land.length,'con título')+card('PARCELAS',land.length,land.filter(x=>!x.titular).length+' sin titular')+card('CON TIERRA',owners.length,'personas con parcela propia')+
    card('MÁS TIERRA',owners[0]?owners[0][1].length:0,owned(owners[0]))+'</div><section style="margin-bottom:40px"><h2>Títulos</h2><div class="line filters"><input id="term" type="search" placeholder="H12, P40, C4…" aria-label="Buscar título" value="'+esc(term)+'"><select id="kind" aria-label="Clase de propiedad"><option value="">Casas y parcelas</option><option value="casa"'+(kind==='casa'?' selected':'')+'>Casas</option><option value="parcela"'+(kind==='parcela'?' selected':'')+'>Parcelas</option></select></div>'+
    '<div class="scroll" style="max-height:600px"><table><tr><th>Propiedad</th><th class="text">Titular</th><th>Desde</th><th>Valor al adquirirla (UM)</th><th class="text">Nota</th></tr>'+
    rows.map(x=>'<tr><td>'+esc(x.ref)+'</td><td class="text">'+(x.titular==='Municipio'?'Municipio':who(x.titular))+'</td><td>'+(x.desde?'día '+x.desde:'—')+'</td><td>'+(x.valor==null?'—':saldo(x.valor))+'</td><td class="text">'+esc(x.nota)+'</td></tr>').join('')+'</table></div></section>'
}
const owned=x=>x?'parcelas de '+x[0]:'nadie tiene parcela'

function libros(){
  if(!cuentas.activo)return off('Libros de cuentas')
  const groups=[['EL PUEBLO',['alcaldia','tienda','energia','fondo','vereda']],['COMERCIO',['barrio','negocio','comprador','garantia','anticipos','carrotanque','banco']],['OBRAS Y JUNTAS',['junta','obra']],['CASAS',['casa']]]
  const last=cuentas.cuadre.at(-1),d=detalle
  const list=groups.map(([name,kinds])=>{
    const rows=cuentas.libros.filter(b=>kinds.includes(b.tipo)&&(!term||(b.nombre+' '+(b.responsable||'')).toLowerCase().includes(term))).sort((a,b)=>b.saldo-a.saldo)
    return rows.length?'<h3>'+name+'</h3>'+rows.map(b=>'<button data-libro="'+esc(b.libro)+'" class="'+(b.libro===libro?'active':'')+'"><span>'+esc(b.nombre)+'</span><span>'+saldo(b.saldo)+'</span></button>').join(''):''
  }).join('')
  return '<div class="stats">'+(last?card('VINO DE FUERA',saldo(last.entra),'día '+last.day)+card('SE FUE',saldo(last.sale),'día '+last.day)+card('SIN EXPLICAR',saldo(last.diferencia),Math.abs(last.diferencia)<.05?'Las cuentas del pueblo cuadran':'Plata sin origen o destino conocido'):card('CUADRE','—','El primer cierre es a medianoche'))+
    card('LIBROS',cuentas.libros.length,'abiertos desde el día '+cuentas.desde)+'</div>'+
    '<div class="cols"><section><h2>Libros</h2><div class="line filters"><input id="term" type="search" placeholder="Tienda, H12, C4…" aria-label="Buscar libro" value="'+esc(term)+'"></div><div class="rows">'+(list||'<p class="hint">No hay libros con ese nombre.</p>')+'</div></section>'+
    '<div>'+(d?'<section><div class="line"><h2>'+esc(d.nombre)+'</h2><b>'+saldo(d.saldo)+' UM</b></div>'+(d.responsable?'<p class="hint">Responde '+(d.responsable==='Municipio'?'el municipio':who(d.responsable))+'</p>':'')+
    '<h3 style="margin-top:14px">Hoy</h3><div class="scroll"><table><tr><th>Concepto</th><th>Entró</th><th>Salió</th></tr>'+(d.hoy.map(x=>'<tr><td>'+esc(x.concepto)+'</td><td class="in">'+(x.entra?saldo(x.entra):'')+'</td><td class="out">'+(x.sale?saldo(x.sale):'')+'</td></tr>').join('')||'<tr><td colspan="3">Sin movimientos hoy.</td></tr>')+'</table></div>'+
    '<h3 style="margin-top:18px">Últimos renglones</h3><div class="scroll" style="max-height:420px"><table><tr><th>Cuándo</th><th class="text">Concepto</th><th>Entró</th><th>Salió</th><th>Saldo</th></tr>'+
    d.renglones.map(x=>'<tr><td>día '+x.day+' · '+hora(x.minute)+'</td><td class="text">'+esc(x.concepto)+'</td><td class="in">'+(x.monto>0?saldo(x.monto):'')+'</td><td class="out">'+(x.monto<0?saldo(-x.monto):'')+'</td><td>'+saldo(x.saldo)+'</td></tr>').join('')+'</table></div></section>':'')+
    '<section style="margin-top:14px"><h2>¿Cuadra el pueblo?</h2><p class="hint">Todo lo que cambió en las cajas del pueblo debe ser igual a lo que vino de fuera menos lo que se fue.</p><div class="scroll"><table><tr><th>Día</th><th>Vino de fuera</th><th>Se fue</th><th>Cambió en las cajas</th><th>Sin explicar</th></tr>'+
    (cuentas.cuadre.slice().reverse().map(x=>'<tr><td>'+x.day+'</td><td>'+saldo(x.entra)+'</td><td>'+saldo(x.sale)+'</td><td>'+saldo(x.neto)+(x.canje?'<br><small>y un canje de moneda de '+saldo(x.canje)+'</small>':'')+'</td><td>'+saldo(x.diferencia)+'</td></tr>').join('')||'<tr><td colspan="5">Todavía no hay un día cerrado.</td></tr>')+'</table></div></section></div></div>'
}

function draw(){
  const focus=document.activeElement?.id,at=document.activeElement?.selectionStart,scroll=document.querySelector('.rows')?.scrollTop
  for(const b of $('tabs').children){b.setAttribute('aria-selected',b.dataset.view===view);b.tabIndex=b.dataset.view===view?0:-1}
  const now=civil?.activo?civil:cuentas
  $('clock').textContent=now?.activo?'Día '+now.day+' · '+hora(now.minute):''
  $('view').innerHTML={actas,personas,propiedad,cuentas:libros}[view]()
  $('note').hidden=true
  if(focus==='term'||focus==='kind'){$(focus)?.focus();if(focus==='term')$('term')?.setSelectionRange(at,at)}
  if(scroll){const r=document.querySelector('.rows');if(r)r.scrollTop=scroll}
  const p=new URLSearchParams({vista:view})
  if(view==='personas'&&uid)p.set('uid',uid)
  if(view==='actas'&&acta)p.set('acta',acta)
  if(view==='cuentas')p.set('libro',libro)
  history.replaceState(null,'','registro.html?'+p)
}

async function openBook(){
  detalle=null
  if(!cuentas.activo)return
  if(!cuentas.libros.some(b=>b.libro===libro))libro=cuentas.libros.find(b=>b.libro==='tienda')?.libro||cuentas.libros[0]?.libro
  if(libro)detalle=await get('libros?libro='+encodeURIComponent(libro))
}

async function load(){
  try{
    [civil,cuentas]=await Promise.all([get('civil'),get('libros')])
    await openBook();draw()
  }catch(e){$('note').hidden=false;$('note').textContent=e.message}
}

$('now').onclick=load
$('tabs').onclick=e=>{const b=e.target.closest('[data-view]');if(!b||!civil)return;view=b.dataset.view;term=kind='';draw()}
$('tabs').onkeydown=e=>{
  const step={ArrowRight:1,ArrowLeft:-1}[e.key];if(!step)return
  const all=[...$('tabs').children],next=all[(all.findIndex(b=>b.dataset.view===view)+step+all.length)%all.length];next.click();next.focus()
}
$('view').oninput=e=>{if(e.target.id==='term'){term=e.target.value.trim().toLowerCase();draw()}}
$('view').onchange=e=>{if(e.target.id==='kind'){kind=e.target.value;draw()}}
$('view').onclick=async e=>{
  const b=e.target.closest('[data-uid],[data-acta],[data-libro]');if(!b)return
  if(b.dataset.libro){libro=b.dataset.libro;try{await openBook()}catch(x){$('note').hidden=false;$('note').textContent=x.message;return}}
  else if(b.dataset.acta){acta=b.dataset.acta;if(view!=='actas'){view='actas';term=kind=''}}
  else if(!civil.activo||!civil.personas.some(p=>p.uid===b.dataset.uid)){
    // Quien ya no vive en el pueblo se busca en las actas.
    if(!civil.activo)return
    view='actas';term=b.dataset.uid.toLowerCase();kind='';acta=null
  }else{uid=b.dataset.uid;if(view!=='personas'){view='personas';term=kind=''}}
  draw()
}
load()
