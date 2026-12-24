// Panel de la finca: cuentas por cultivo, prueba de una inversión, animales, vecinos y bienestar.
const n=(v,d=0)=>Number(v||0).toLocaleString('es-CO',{maximumFractionDigits:d})
const NAME={yam:'Ñame',cassava:'Yuca',rice:'Arroz',banana:'Plátano',corn:'Maíz',beans:'Fríjol',ahuyama:'Ahuyama'}
const COP=12500

// Valor presente neto y años para recuperar una inversión por parcela.
// gain: UM adicionales por año; rate y subsidy: fracciones.
export function invest({cost,gain,years,rate=0,subsidy=0}){
 const own=cost*(1-subsidy)
 let npv=-own,left=own,back=null
 for(let t=1;t<=years;t++){
   npv+=gain/(1+rate)**t
   if(left>0&&gain>0){
     if(gain>=left)back=t-1+left/gain
     left-=gain
   }
 }
 return {own,npv,back:own<=0?0:back}
}
// Lo que suma al año una mejora del rendimiento, con los precios y costos medidos en el pueblo.
export function extra(row,percent){
 return row.valor*percent/100*365/Math.max(1,row.dias)
}

export function animals(w){
 const h=w.hato
 if(!w.lab?.flags?.hato||!h)return ''
 return n(h.vacas)+' vacas, '+n(h.ordeño)+' en ordeño y '+n(h.preñadas)+' preñadas · '+n(h.crias)+' crías · '+n(h.levante)+' de levante'+
   (h.enfermas?' · '+n(h.enfermas)+' enfermas':'')+'\n'+n(h.gallinas)+' gallinas y '+n(h.pollos)+' pollos\nDesde que se cuenta: '+
   n(h.total_partos)+' partos, '+n(h.total_muertes)+' reses muertas, '+n(h.total_ventas)+' vendidas'
}
export function neighbours(w){
 const s=w.linderos
 if(!w.lab?.flags?.linderos||!s)return ''
 const now=Object.values(s.inside||{})
 return (now.length?now.map(x=>x.n+' '+(x.kind==='ganado'?'reses':x.kind)+' dentro de una parcela').join('\n'):'Ningún animal ajeno en las parcelas')+
   '\n'+n(s.entries)+' entradas · '+n(s.lost)+' kg perdidos · '+n(s.paid,1)+' UM pagadas por las fincas\n'+
   n(s.open)+' parcelas junto a monte tumbado · '+n(s.fences)+' cercadas · '+n(s.palma)+' arrendadas para palma'
}
export function wellbeing(w){
 const t=w.tesis
 if(!w.lab?.flags?.bienestarAmplio||t?.W4==null)return ''
 return 'Educación '+n(100*t.educacion)+' de 100 · soberanía alimentaria '+n(100*t.soberania)+' de 100\n'+
   'Bienestar de la tesis '+n(t.W,2)+' · ampliado '+n(t.W4,2)+' (hogar del medio, de 0 a 1)'
}

export function farm(box){
 box.innerHTML='<b>Cuentas de la finca</b><small class="none">Todavía no hay cosechas. Aparecen con la próxima.</small>'+
   '<div class="scroll"><table><thead><tr><th>Cultivo</th><th title="Promedio por cosecha">kg</th><th>Vale</th><th>Cuesta</th><th>Queda</th></tr></thead><tbody></tbody></table></div>'+
   '<small class="hint">Promedio por parcela y cosecha, en UM. Incluye el trabajo de la familia al valor del jornal. Pulse un cultivo para probar una inversión.</small>'+
   '<small class="early" hidden></small><form hidden><b class="crop"></b>'+
   '<label>Cuesta por parcela (UM)<input name="cost" type="number" min="0" step="10" value="160"></label>'+
   '<label>Sube la cosecha (%)<input name="gain" type="number" min="0" max="500" step="5" value="30"></label>'+
   '<label>Subsidio (%)<input name="subsidy" type="number" min="0" max="100" step="5" value="0"></label>'+
   '<label>Interés anual (%)<input name="rate" type="number" min="0" max="100" step="1" value="12"></label>'+
   '<label>Años de uso<input name="years" type="number" min="1" max="30" step="1" value="5"></label>'+
   '<output aria-live="polite"></output></form>'
 const body=box.querySelector('tbody'),form=box.querySelector('form'),none=box.querySelector('.none')
 const note=box.querySelector('.early'),table=box.querySelector('.scroll'),hint=box.querySelector('.hint')
 let report={},chosen=null,drawn=''
 function result(){
   const row=report[chosen]?.n>0?report[chosen]:null
   form.hidden=!row
   if(!row)return
   const v=k=>Math.max(0,Number(form.elements[k].value)||0)
   const gain=extra(row,v('gain'))
   const r=invest({cost:v('cost'),gain,years:Math.min(30,v('years')),rate:v('rate')/100,subsidy:Math.min(1,v('subsidy')/100)})
   form.querySelector('.crop').textContent='Probar una inversión en '+(NAME[chosen]||chosen).toLowerCase()
   form.querySelector('output').textContent='La familia pone '+n(r.own)+' UM (unos $'+n(r.own*COP)+'). Gana '+n(gain,1)+' UM más al año. '+
     (r.back==null?'No recupera la plata en ese tiempo.':'La recupera en '+n(r.back,1)+' años.')+' Valor presente: '+n(r.npv)+' UM.'
 }
 form.addEventListener('input',result)
 form.addEventListener('submit',e=>e.preventDefault())
 body.addEventListener('click',e=>{
   const button=e.target.closest('button')
   if(!button)return
   chosen=chosen===button.value?null:button.value
   for(const b of body.querySelectorAll('button'))b.setAttribute('aria-pressed',b.value===chosen)
   result()
 })
 return w=>{
   box.hidden=!w.lab?.flags?.cuentasFinca
   if(box.hidden)return
   report=w.finca||{}
   const stamp=JSON.stringify(report)
   if(stamp===drawn)return
   drawn=stamp
   const list=Object.entries(report).sort((a,b)=>(b[1].porDia??-1e9)-(a[1].porDia??-1e9))
   const early=list.reduce((s,[,r])=>s+(r.parciales||0),0)
   note.hidden=!early;note.textContent=n(early)+(early===1?' cosecha ya estaba sembrada':' cosechas ya estaban sembradas')+' cuando empezaron las cuentas. Su costo no se conoce y por eso no se promedia.'
   none.hidden=!!list.length;table.hidden=hint.hidden=!list.length
   body.replaceChildren(...list.map(([k,r])=>{
     const tr=document.createElement('tr')
     const button=document.createElement('button')
     button.type='button';button.value=k;button.textContent=NAME[k]||k;button.setAttribute('aria-pressed',k===chosen)
     const known=r.n>0
     button.disabled=!known
     const cells=[button,n(r.kg),n(r.valor),known?n(r.costo):'—',known?n(r.margen):'—'].map(v=>{
       const td=document.createElement('td');td.append(v);return td
     })
     tr.title=!known?'Falta un ciclo completo para conocer el costo':r.n+' cosechas · '+n(r.jornales,1)+' jornales · se paga desde '+n(r.equilibrio,3)+' UM por kg'
     tr.append(...cells)
     return tr
   }))
   result()
 }
}
