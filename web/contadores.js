// Contadores de energía y agua del pueblo, con la curva de las últimas 24 horas.
const n=(v,d=0)=>Number(v||0).toLocaleString('es-CO',{maximumFractionDigits:d})
const hm=t=>String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0')
const PLANT='#b56d0c',SUN='#2a78b8'
const W=300,H=92,LEFT=26,BOTTOM=16,TOP=6

const top=v=>{const k=10**Math.floor(Math.log10(Math.max(1,v)));return [1,2,5,10].map(m=>m*k).find(m=>m>=v)||10*k}
// Líneas de la curva: [minuto, diésel, solar, casas, resto] cada cuarto de hora.
export function shape(curve){
 const max=top(Math.max(1,...curve.map(r=>Math.max(r[1],r[2]))))
 const x=i=>LEFT+(W-LEFT-4)*(curve.length>1?i/(curve.length-1):0)
 const y=v=>TOP+(H-TOP-BOTTOM)*(1-v/max)
 const line=k=>curve.map((r,i)=>(i?'L':'M')+x(i).toFixed(1)+' '+y(r[k]).toFixed(1)).join('')
 return {max,x,y,plant:line(1),sun:line(2),area:curve.length?line(1)+'L'+x(curve.length-1).toFixed(1)+' '+y(0)+'L'+x(0)+' '+y(0)+'Z':''}
}

export function status(w){
 const e=w.energia,now=e?.now
 if(!now||now.minute==null)return 'Los contadores empiezan con la próxima lectura'
 if(e.fault)return e.fault.kind==='poste'?'Sin luz · hay un poste caído':'Sin luz · la planta está dañada'
 if(now.encendida)return 'Planta encendida · '+n(now.diesel,1)+' kW'
 if(!now.servicio)return 'Planta apagada · fuera de las horas de servicio'
 return 'Planta apagada · '+(e.why==='cupo agotado'?'se gastó el cupo del día':e.why==='sin combustible'?'no hay ACPM':'nadie la ha encendido')
}

// El caudal en cero tiene causa: la tubería dañada o el embalse vacío (campo/commons.py).
export function piped(w,now){
 const c=w.village?.assets?.['Acueducto']?.condition
 if(now.conAgua>0)return c==null?'en servicio':'en servicio · estado '+n(c)+' %'
 if(c!=null&&c<6)return 'dañado, no reparte'
 return now.embalse===0?'sin agua en el embalse':'no reparte hoy'
}

// Los textos del panel. El cupo del día se calcula con la misma norma que el motor.
export function quota(homes){return homes<=50?[6,50]:homes<=150?[8,72]:homes<=300?[10,96]:[24,800]}
export function rows(w){
 const e=w.energia||{},now=e.now||{},t=e.today||{},last=e.days?.at(-1),count=w.homes?.length||0
 const [hours,month]=quota(count),day=month*count/30
 return {
   day,used:t.vendido||0,
   lines:[
     ['Cupo de hoy',n(t.vendido)+' de '+n(day)+' kWh'],
     ['Servicio',n((t.servicio||0)/60,1)+' de '+hours+' horas'],
     ['Ahora',n(now.casas,1)+' kW casas · '+n(now.publico,1)+' públicos · '+n(now.talleres,1)+' talleres · '+n(now.perdidas,1)+' pérdidas'],
     ['Casas con luz',n(now.conLuz)+' de '+n(count)],
     ['Combustible',n(e.fuel)+' galones'+(e.truck?' · viene un camión con '+n(e.truck.gallons):'')],
     ['Caja de la empresa',n(e.cash)+' UM'+(e.owed>0?' · la alcaldía debe '+n(e.owed,1):'')],
     ['Paneles solares',n(e.panels)+' casas · '+n(t.solar,1)+' kWh hoy'],
     ...(last?[['Ayer',n(last.diesel)+' kWh generados · '+n(last.galones)+' galones · '+n(last.sinLuz)+' casas sin servicio']]:[])
   ],
   water:[
     ['Acueducto',piped(w,now)],
     ['Caudal del acueducto',n(now.caudal,2)+' litros por segundo'],
     ['Agua entregada hoy',n(t.agua,1)+' m³'],
     ['Casas con agua por tubería',n(now.conAgua)+' de '+n(count)],
     ...(now.embalse!=null?[['Embalse',n(now.embalse)+' %']]:[])
   ]
 }
}

const NS='http://www.w3.org/2000/svg'
export function counters(box){
 box.innerHTML='<b>Energía del pueblo</b><small class="state"></small><progress max="1" aria-label="Cupo de energía usado hoy"></progress>'+
   '<dl class="power"></dl><figure><figcaption><small>Potencia en las últimas 24 horas (kW)</small></figcaption>'+
   '<div class="key"><small><i style="background:'+PLANT+'"></i>Planta diésel</small><small><i style="background:'+SUN+'"></i>Paneles</small></div>'+
   '<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Curva de potencia de las últimas 24 horas"></svg><small class="read" aria-live="off"></small></figure>'+
   '<b>Agua del acueducto</b><dl class="water"></dl>'
 const svg=box.querySelector('svg'),read=box.querySelector('.read')
 let curve=[],drawn=null
 const fill=(node,items)=>{
   const text=JSON.stringify(items)
   if(node.dataset.text===text)return
   node.dataset.text=text
   node.replaceChildren(...items.flatMap(([k,v])=>{
     const a=document.createElement('dt'),b=document.createElement('dd');a.textContent=k;b.textContent=v;return [a,b]
   }))
 }
 const put=(name,attrs,text)=>{
   const o=document.createElementNS(NS,name)
   for(const k in attrs)o.setAttribute(k,attrs[k])
   if(text!=null)o.textContent=text
   svg.append(o);return o
 }
 function draw(){
   const s=drawn=shape(curve);svg.replaceChildren()
   for(const v of [0,s.max/2,s.max]){
     put('line',{x1:LEFT,x2:W-4,y1:s.y(v),y2:s.y(v),stroke:'#b9c4ac','stroke-width':v?.6:1})
     put('text',{x:LEFT-5,y:s.y(v)+3,'text-anchor':'end','font-size':9,fill:'#4b5c50'},n(v,1))
   }
   curve.forEach((r,i)=>{if(r[0]%360===0)put('text',{x:s.x(i),y:H-3,'text-anchor':'middle','font-size':9,fill:'#4b5c50'},hm(r[0]))})
   if(!curve.length)return
   put('path',{d:s.area,fill:PLANT,opacity:.16})
   put('path',{d:s.plant,fill:'none',stroke:PLANT,'stroke-width':2,'stroke-linejoin':'round'})
   put('path',{d:s.sun,fill:'none',stroke:SUN,'stroke-width':2,'stroke-linejoin':'round'})
   s.mark=put('line',{y1:TOP,y2:H-BOTTOM,stroke:'#17392e','stroke-width':1,visibility:'hidden'})
 }
 svg.addEventListener('pointermove',e=>{
   if(!curve.length)return
   const r=svg.getBoundingClientRect(),u=(e.clientX-r.left)*W/r.width
   const i=Math.max(0,Math.min(curve.length-1,Math.round((u-LEFT)/(W-LEFT-4)*(curve.length-1)))),c=curve[i]
   drawn.mark.setAttribute('x1',drawn.x(i));drawn.mark.setAttribute('x2',drawn.x(i));drawn.mark.setAttribute('visibility','visible')
   read.textContent=hm(c[0])+' · planta '+n(c[1],1)+' kW · paneles '+n(c[2],1)+' kW · casas '+n(c[3],1)+' kW'
 })
 svg.addEventListener('pointerleave',()=>{drawn?.mark?.setAttribute('visibility','hidden');read.textContent=''})
 return w=>{
   box.hidden=!w.lab?.flags?.energia
   if(box.hidden)return
   const r=rows(w)
   box.querySelector('.state').textContent=status(w)
   box.querySelector('progress').value=r.day?Math.min(1,r.used/r.day):0
   fill(box.querySelector('.power'),r.lines);fill(box.querySelector('.water'),r.water)
   const next=w.energia?.curve||[]
   if(next.length!==curve.length||next.at(-1)?.[0]!==curve.at(-1)?.[0]){curve=next;draw()}
 }
}
export function burials(w){
 const c=w.cementerio
 if(!w.lab?.flags?.cementerio||!c)return ''
 const f=c.funerals.map(f=>f.uid+(w.day<f.bury?' · velorio la noche del día '+f.wake:' · entierro hoy'))
 return c.graves.length+' tumbas'+(c.ossuary?' · '+c.ossuary+' en el osario':'')+(f.length?'\nDespedidas: '+f.join('; '):'')
}
export function woodReport(w){
 const m=w.madera
 if(!w.lab?.flags?.madera||!m||m.monte==null)return ''
 const permits=(m.permisos||[]).filter(p=>p.state==='trámite').length
 return n(m.monte)+' m³ de troncos en el monte · '+n(m.ramas/1000,1)+' t de ramas\n'+
   (m.aserraderos?m.aserraderos+' aserradero · '+n(m.patio,1)+' m³ en patio · '+n(m.tablas,1)+' unidades de tabla':'Sin aserradero'+(permits?' · permiso en trámite':''))+
   (m.usos?.arreglos_unidades?'\nEn 30 días se usaron '+n(m.usos.arreglos_unidades)+' unidades de material en arreglar casas':'')+
   '\nCocinan con leña '+n(m.leña)+' casas · con gas '+n(m.gas)
}
