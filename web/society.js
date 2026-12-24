// Las transacciones ocurren en Python. El panel solo lee saldos y envía políticas.
const $=id=>document.getElementById(id)
export const borders=[0x44dbdf,0xf0abff]
const fmt=n=>n.toLocaleString('es-CO',{maximumFractionDigits:2})
const sum=stock=>Object.values(stock).reduce((x,y)=>x+y,0)
let previous='',roster=''
export function initSociety(edit,draw){
 const tabs=['farm','social','rural','life','books']
 function select(id){
   if(!tabs.some(name=>name+'Tab'===id))return
   for(const name of tabs){
     const active=name+'Tab'===id
     $(name+'Panel').hidden=!active
     $(name+'Tab').setAttribute('aria-pressed',String(active))
   }
   document.querySelector('aside').scrollTop=0
 }
 for(const key of tabs){
   $(key+'Tab').onclick=()=>{select(key+'Tab');draw()}
 }
 for(const op of ['public','mutual','demand']){
   $(op).onchange=e=>edit({op,value:op==='demand'?Number(e.target.value):e.target.checked})
 }
 $('residents').onchange=e=>edit({op:'join',id:Number(e.target.dataset.member),value:Number(e.target.value)})
 return select
}
function graph(s){
 const nodes=new Map()
 s.groups.forEach((g,index)=>{
   g.members.forEach((id,i)=>{
     nodes.set(id,{x:index?219:41,y:(i+1)*100/(g.members.length+1),index})
   })
 })
 if(nodes.size>10){
   const edges=s.links.filter(e=>nodes.get(e.a).index!==nodes.get(e.b).index)
   const trust=edges.length?Math.round(100*edges.reduce((sum,e)=>sum+e.trust,0)/edges.length)+'%':'—'
   const svg=$('ties')
   svg.style.display='block'
   svg.setAttribute('viewBox','0 0 260 78')
   svg.innerHTML=`<path d="M42 39H218" stroke="#297259" stroke-width="4"/>
     <rect x="100" y="25" width="60" height="28" rx="7" fill="white"/>
     <text x="130" y="43">${trust}</text>
     <circle cx="42" cy="39" r="22" fill="#a3e6e5"/><text x="42" y="43">${s.groups[0].members.length}</text>
     <circle cx="218" cy="39" r="22" fill="#f2d1fa"/><text x="218" y="43">${s.groups[1].members.length}</text>`
   return
 }
 const height=Math.max(78,Math.max(...s.groups.map(g=>g.members.length))*34+16)
 const xy=id=>[nodes.get(id).x,nodes.get(id).y*height/100]
 const parts=[]
 for(const edge of s.links){
   const [x,y]=xy(edge.a),[u,v]=xy(edge.b)
   if(x===u)continue
   const width=1+edge.trust*5
   parts.push('<line x1="'+x+'" y1="'+y+'" x2="'+u+'" y2="'+v+'" stroke="#297259" opacity="'+edge.trust+'" stroke-width="'+width+'"><title>C'+edge.a+' ↔ C'+edge.b+' · '+Math.round(edge.trust*100)+'%</title></line>')
   if(nodes.size===2)parts.push('<rect x="104" y="'+(height/2-12)+'" width="52" height="24" rx="12" fill="#e4eddf"/><text x="130" y="'+(height/2+4)+'">'+Math.round(edge.trust*100)+'%</text>')
 }
 for(const [id,node] of nodes){
   const [x,y]=xy(id)
   parts.push('<circle cx="'+x+'" cy="'+y+'" r="15" fill="'+(node.index?'#f2d1fa':'#a3e6e5')+'"/><text x="'+x+'" y="'+(y+4)+'">C'+id+'</text>')
 }
 $('ties').setAttribute('viewBox','0 0 260 '+height)
 $('ties').innerHTML=parts.join('')
 $('ties').style.display=nodes.size?'block':'none'
}
export function renderSociety(s,names){
 if(!s || $('socialPanel').hidden)return
 const serial=JSON.stringify(s)
 if(previous===serial)return
 previous=serial
 const gov=s.state,m=s.market
 $('public').checked=gov.enabled
 $('mutual').checked=s.mutual
 $('demand').value=m.demand
 $('period').textContent=s.closed?'Último cierre · Día '+s.closed+' a las 17:00':'Primer cierre a las 17:00'
 $('groups').innerHTML=s.groups.map(g=>'<div><b>'+g.name+'</b><small>'+g.members.length+(g.members.length===1?' integrante':' integrantes')+'<br>'+fmt(sum(g.stock))+' kg en reserva<br>'+fmt(g.cash)+' UM<br>Déficit total '+fmt(g.shortfall)+' kg</small></div>').join('')
 $('market').textContent=fmt(m.sold)+' kg vendidos al sector privado · '+fmt(m.paid)+' UM brutas'
 $('prices').innerHTML=Object.entries(m.prices).map(([k,v])=>'<div class="line"><span>'+names[k]+'</span><b>'+fmt(v)+' UM/kg</b></div>').join('')
 $('government').textContent=fmt(gov.budget)+' UM disponibles · '+fmt(gov.tax)+' UM recaudadas · '+fmt(gov.spent)+' UM gastadas'
 $('reserve').textContent=fmt(gov.bought)+' kg comprados · '+fmt(gov.aid)+' kg entregados · '+fmt(sum(gov.stock))+' kg en reserva'
 $('cooperation').textContent=fmt(s.shared)+' kg compartidos · '+s.jobs+(s.jobs===1?' tarea de ayuda':' tareas de ayuda')
 graph(s)
 const members=JSON.stringify(s.groups.map(g=>g.members))
 if(members!==roster){
   roster=members
   $('residents').innerHTML=s.groups.map((g,i)=>g.members.map(id=>'<label class="line">C'+id+'<select aria-label="Comunidad de C'+id+'" data-member="'+id+'">'+s.groups.map((h,j)=>'<option value="'+j+'" '+(i===j?'selected':'')+'>'+h.name+'</option>').join('')+'</select></label>').join('')).join('')
 }
 const left=new Set(s.groups[0].members)
 const links=s.links.filter(e=>left.has(e.a)!==left.has(e.b))
 $('exchanges').textContent=links.length?(links.length>100?'100 de '+links.length+' vínculos · actividad reciente\n':'')+links.slice().sort((a,b)=>b.last-a.last).slice(0,100).map(e=>'C'+e.a+' ↔ C'+e.b+' · '+Math.round(e.trust*100)+'% · '+e.ab+' ida / '+e.ba+' vuelta').join('\n'):'Incorpora campesinos en ambas comunidades para crear vínculos.'
 $('history').textContent=s.events.slice(0,8).map(e=>'D'+e.day+' · '+e.text).join('\n')||'Aún no hay movimientos.'
}
