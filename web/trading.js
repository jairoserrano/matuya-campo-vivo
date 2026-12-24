const $=id=>document.getElementById(id)
const fmt=n=>(Math.abs(n)<.005?0:n).toLocaleString('es-CO',{maximumFractionDigits:2})
const products={corn:'Maíz',rice:'Arroz',beans:'Fríjol',yam:'Ñame',cassava:'Yuca',ahuyama:'Ahuyama',banana:'Plátano',eggs:'Huevos',milk:'Leche',oil:'Aceite'}
const sum=(rows,key)=>rows.reduce((n,row)=>n+row[key],0)
const list=items=>Object.entries(items).filter(([,v])=>v>.00001).map(([k,v])=>products[k]+' '+fmt(v)+' kg').join(' · ')||'Sin existencias'

export function receipt(home){
 const box=$('shopping')
 box.hidden=!home.pantry
 if(!home.pantry)return
 const r=home.receipt
 $('pantryStock').textContent='Despensa · '+list(home.pantry)
 $('receiptLines').textContent=r?[
   'Ventas · '+fmt(r.sold)+' kg por '+fmt(r.earned)+' UM',
   'Compras · '+fmt(r.purchased)+' kg por '+fmt(r.spent)+' UM',
   ...(r.purchased?[list(r.items)]:[]),
   ...(r.stores||[]).map(x=>'Tienda T'+x.firm+' · '+products[x.good]+' · '+fmt(x.qty)+' kg por '+fmt(x.amount)+' UM'),
   'Faltó por escasez · '+fmt(r.unavailable)+' kg',
   'Faltó por presupuesto · '+fmt(r.unaffordable)+' kg'
 ].join('\n'):'Primer cierre pendiente'
}
export function marketPanel(boot,edit,look){
 const section=$('shop')
 section.hidden=!boot.shop
 if(!boot.shop)return ()=>{}
 for(const setting of ['reserve','markup','truck']){
   $('shop-'+setting).onchange=e=>edit({op:'shop',setting,value:Number(e.target.value)})
 }
 let closed=-1
 return w=>{
   if($('socialPanel').hidden)return
   const s=w.shop
   for(const setting of ['reserve','markup','truck'])$('shop-'+setting).value=s[setting]
   $('shopCash').textContent=fmt(s.cash)+' UM'
   $('shopDay').textContent=s.day?'Cierre del día '+s.day:'Primer cierre a las 17:00'
   $('shopStock').textContent=fmt(Object.values(s.stock).reduce((a,b)=>a+b,0))+' kg en bodega'
   const fleet=$('fleet')
   fleet.replaceChildren(...(s.fleet||[]).map(v=>{
     const btn=document.createElement('button')
     btn.textContent='Ver camión '+v.id+' · '+v.status+' · '+(w.minute>=1020?'Entrega '+fmt(v.kg):'Cupo '+fmt(v.capacity))+' kg · Estado '+fmt(v.condition)+' %'
     btn.onclick=()=>look(v.x,v.y,6)
     return btn
   }))
   const panel=$('passengers')
   const modes=['Moto','Bicicleta']
   const vehicles=modes.map(kind=>w.farmers.find(f=>f.riding===kind&&!f.indoors)).filter(Boolean)
   const links=[...(w.traffic?.alerts||[]).map(r=>({...r,label:'Emergencia · '+r.uid})),
     ...(w.traffic?.cars||[]).map(c=>({...c,label:c.kind+' · '+c.driver+(c.empty?' · vacío':' · '+c.passengers.length+' pasajeros')})),
     ...(w.bus?[{label:'Colectivo escolar · '+(w.bus.back?'Regreso':'Ida')+(w.bus.empty?' · vacío':' · '+w.bus.children.length+' escolares'),...w.bus}]:[]),
     ...vehicles.map(a=>({label:a.riding+' · '+a.uid,x:a.x,y:a.y}))]
   while(panel.children.length>links.length)panel.lastChild.remove()
   links.forEach(({label,x,y},i)=>{
     const btn=panel.children[i]||panel.appendChild(document.createElement('button'))
     btn.textContent='Ver '+label;btn.onclick=()=>look(x,y,6)
   })
   panel.hidden=!links.length
   panel.previousElementSibling.hidden=!links.length
   if(closed===s.day)return
   closed=s.day
   $('shopBalance').hidden=!s.day
   if(!s.day)return
   const f=Object.values(s.flows),q=s.summary
   const rows=[
     ['De familias',sum(f,'family'),-q.family],
     ['De veredas',sum(f,'village'),-q.village],
     ['Del exterior',sum(f,'imports'),-q.imports],
     ['A familias',sum(f,'retail'),q.retail],
     ['Al exterior',sum(f,'exports'),q.exports],
     ['Merma',sum(f,'loss'),0]
   ]
   const table=(id,data)=>$(id).replaceChildren(...data.map(row=>{
     const tr=document.createElement('tr')
     for(const x of row){
       const td=document.createElement('td')
       td.textContent=typeof x==='number'?fmt(x):x
       tr.append(td)
     }
     return tr
   }))
   table('cashFlow',rows)
   const net=q.closing-q.opening
   $('netFlow').textContent='Variación de caja · '+(net>0?'+':'')+fmt(net)+' UM'
   table('stockFlow',Object.entries(s.flows).map(([k,v])=>[products[k],v.closing,v.price]))
   const receipts=w.homes.map(h=>h.receipt).filter(Boolean)
   $('gaps').textContent='Faltantes de las familias · '+fmt(sum(receipts,'unavailable'))+' kg por escasez y '+fmt(sum(receipts,'unaffordable'))+' kg por presupuesto.'
 }
}
