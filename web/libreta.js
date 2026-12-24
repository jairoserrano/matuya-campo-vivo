// Los libros del pueblo en el menú lateral. Solo lee: /libros y /civil.
import {cierre,estante,hora,saldo,tipos} from './registro-datos.js'
const $=id=>document.getElementById(id)
const PAUSE=10000 // ms entre consultas mientras la sección está a la vista
const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e}
const row=(...cells)=>{const r=node('tr');r.append(...cells);return r}
const get=async url=>{
 const r=await fetch(url,{headers:{'Cache-Control':'no-store'},signal:AbortSignal.timeout?.(15000)})
 if(!r.ok)throw Error('No se pudieron consultar los libros')
 return r.json()
}
export function libreta(cut){
 const tab=$('booksTab'),panel=$('booksPanel'),pick=$('book')
 // Un corte histórico no guarda los libros: los de hoy no serían los de ese día.
 if(cut)return ()=>{}
 let chosen='tienda',read=-Infinity,turn=0
 function shelf(books){
   const groups=estante(books),names=groups.flatMap(([,own])=>own.map(b=>b.libro+b.nombre)).sort().join()
   if(!books.some(b=>b.libro===chosen))chosen=groups[0]?.[1][0].libro
   if(pick.dataset.names!==names){
     pick.dataset.names=names
     pick.replaceChildren(...groups.map(([name,own])=>{
       const g=node('optgroup');g.label=name
       g.append(...own.toSorted((a,b)=>a.nombre.localeCompare(b.nombre,'es',{numeric:true})).map(b=>new Option(b.nombre,b.libro)))
       return g
     }))
   }
   pick.value=chosen
 }
 function book(d){
   $('bookCash').textContent=saldo(d.saldo)+' UM'
   $('bookOwner').textContent=d.responsable?'Responde '+(d.responsable==='Municipio'?'el municipio':d.responsable):'Lo que hay ahora en la caja'
   $('bookToday').replaceChildren(...d.hoy.slice(0,8).map(x=>row(node('td',x.concepto),node('td',x.entra?saldo(x.entra):'','in'),node('td',x.sale?saldo(x.sale):'','out'))))
   $('bookEmpty').hidden=d.hoy.length>0
   $('bookLines').replaceChildren(...d.renglones.slice(0,12).map(x=>row(node('td','Día '+x.day+' · '+hora(x.minute)+' · '+x.concepto),node('td',saldo(x.monto),x.monto<0?'out':'in'))))
   $('bookLink').href='registro.html?vista=cuentas&libro='+encodeURIComponent(d.libro)
 }
 function acts(c){
   $('actsCount').textContent=c.actas+' actas · '+c.declaradas+' declaradas en la alcaldía · '+(c.pendientes?c.pendientes+' hechos sin registrar'+(c.vencidas?', '+c.vencidas+' fuera de plazo':''):'todo registrado')
   $('actsDesk').textContent='Atiende '+(c.funcionario||'nadie')+(c.atendiendo?' · En su puesto':' · Ahora no está en su puesto')+(c.viajes?' · '+c.perdidos+' de '+c.viajes+' viajes perdidos':'')
   $('actsLast').replaceChildren(...c.ultimas.map(x=>{
     const a=node('a',x.acta+' · '+tipos[x.tipo]+' · '+x.personas.join(' y ')+' · día '+x.dia)
     a.href='registro.html?vista=actas&acta='+encodeURIComponent(x.acta)
     return a
   }))
 }
 async function load(){
   const mine=++turn;read=performance.now()
   try{
     const [ledgers,civil]=await Promise.all([get('libros'),get('civil?breve=1')])
     if(mine!==turn)return
     $('booksLedger').hidden=!ledgers.activo;$('booksActs').hidden=!civil.activo
     const now=ledgers.activo?ledgers:civil
     $('booksDay').textContent=now.activo?'Día '+now.day+' · '+hora(now.minute):'Los libros están apagados en este pueblo.'
     if(civil.activo)acts(civil)
     if(!ledgers.activo)return
     const last=ledgers.cuadre.at(-1)
     $('booksBalance').textContent=cierre(last)
     $('booksFlow').textContent=last?'Vino de fuera '+saldo(last.entra)+' UM · Se fue '+saldo(last.sale)+' UM':''
     shelf(ledgers.libros)
     if(!chosen)return
     const d=await get('libros?libro='+encodeURIComponent(chosen))
     if(mine===turn)book(d)
   }catch(e){if(mine===turn)$('booksDay').textContent=e.name==='TimeoutError'?'Los libros tardan en responder.':e.message}
 }
 pick.onchange=()=>{chosen=pick.value;load()}
 tab.addEventListener('click',()=>{read=-Infinity},true)
 return w=>{
   const on=!!(w.lab?.flags?.libros||w.lab?.flags?.registroCivil)
   tab.hidden=!on
   if(panel.hidden)return
   if(!on){$('farmTab').click();return}
   if(!document.body.classList.contains('expanded')&&performance.now()-read>PAUSE)load()
 }
}
