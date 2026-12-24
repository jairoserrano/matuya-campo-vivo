// Lo que se ve de los seis cambios de realismo: puestos de la plaza, letreros de tiendas de barrio,
// tienda cerrada, carrotanque, obra comunitaria y fila del puesto de salud. Solo lee /live.
import * as T from 'three'

const COLORS=['#d9583b','#e5a53b','#3f8f6b','#4a78b8','#b65a92','#8b6f3e','#5d9ca8','#c9743a']
const FOOD={yam:'#8a6642',rice:'#efe5c4',banana:'#d8c13b',corn:'#efb92f',beans:'#8d2f2f',cassava:'#6d4b30',ahuyama:'#c9803a'}
const box=new T.BoxGeometry(),tube=new T.CylinderGeometry(.5,.5,1,14)
const paint=new Map()
const color=c=>{if(!paint.has(c))paint.set(c,new T.MeshStandardMaterial({color:c,roughness:.85}));return paint.get(c)}
const n=(v,d=0)=>Number(v||0).toLocaleString('es-CO',{maximumFractionDigits:d})
function piece(root,geo,c,x,y,z,a,b,h){
 const m=new T.Mesh(geo,color(c));m.position.set(x,y,z);m.scale.set(a,b,h);m.castShadow=m.receiveShadow=true
 root.add(m);return m
}
const labels=new Map()
export function label(text,tone='#193a30'){
 const key=text+tone
 if(!labels.has(key)){
   const c=document.createElement('canvas');c.width=512;c.height=96
   const g=c.getContext('2d')
   g.fillStyle=tone;g.beginPath();g.roundRect(4,6,504,84,18);g.fill()
   g.fillStyle='#fff9e8';g.font='600 42px Georgia,serif';g.textAlign='center';g.textBaseline='middle';g.fillText(text,256,49,480)
   const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace
   labels.set(key,new T.SpriteMaterial({map,depthWrite:false,transparent:true}))
 }
 const s=new T.Sprite(labels.get(key));s.scale.set(1.5,.28,1);s.renderOrder=5
 return s
}
function stall(s,i){
 const g=new T.Group()
 for(const x of [-.36,.36])for(const y of [-.22,.22])piece(g,box,'#6b4a2f',x,y,.3,.03,.03,.6)
 piece(g,box,'#8a633f',0,.05,.24,.76,.34,.03)
 for(let k=0;k<6;k++)piece(g,box,k%2?'#f6efdc':COLORS[i%COLORS.length],-.34+k*.136,0,.62,.136,.6,.02)
 const goods=Object.entries(s.stock||{}).filter(([,q])=>q>.2).sort((a,b)=>b[1]-a[1]).slice(0,4)
 // La altura de cada montón sigue los kilos que quedan: el puesto se va vaciando.
 goods.forEach(([k,q],j)=>{const h=.04+.12*Math.min(1,q/40);piece(g,box,FOOD[k]||'#999999',-.27+j*.18,.05,.255+h/2,.14,.24,h)})
 return g
}
function truck(){
 const g=new T.Group()
 const tank=piece(g,tube,'#dfe7ea',-.15,0,.5,.5,1.2,.5);tank.rotation.z=Math.PI/2
 piece(g,box,'#2f6fa8',.68,0,.4,.36,.52,.5);piece(g,box,'#333b40',.05,0,.2,1.7,.46,.08)
 for(const x of [-.55,.1,.65])for(const y of [-.25,.25])piece(g,tube,'#22262a',x,y,.13,.26,.08,.26)
 return g
}
function works(p){
 const g=new T.Group(),part=Math.min(1,p.done/p.work)
 for(let i=0;i<6;i++)piece(g,box,i%2?'#e8b532':'#2b2b2b',-.75+i*.3,-1.9,.22,.3,.05,.1)
 for(const x of [-.8,.8])piece(g,box,'#6b4a2f',x,-1.9,.14,.04,.04,.28)
 const left=Math.ceil(12*(1-part))
 for(let i=0;i<left;i++)piece(g,box,'#9b9c98',.95+(i%3)*.17,-1.5,.05+.1*Math.floor(i/3),.15,.2,.09)
 return g
}
export function scenes(scene,floor){
 const root=new T.Group();root.name='Plaza, obras y servicios';scene.add(root)
 let stamp='',spots=[]
 function put(g,x,y,text,tone,z=1){
   const h=floor.height(x,y);g.position.set(x,y,h);root.add(g)
   if(text){const s=label(text,tone);s.position.set(0,0,z);g.add(s)}
 }
 function update(w){
   const plaza=w.plaza,shop=w.tendero,resp=w.respuesta,f=w.lab?.flags||{}
   const stalls=f.plaza?(plaza?.stalls||[]).filter(s=>s.leg==='vende'):[]
   const stores=f.tendero?shop?.stores||[]:[],closed=f.tendero&&shop?.closed
   const tank=f.respuesta&&resp?.tank?.day===w.day&&w.minute>=480&&w.minute<720?resp.tank:null
   const jobs=f.respuesta?(resp?.promises||[]).filter(p=>p.state==='en obra'):[]
   const next=JSON.stringify([stalls.map(s=>[s.x,s.y,s.home,Object.entries(s.stock).map(([k,q])=>k+Math.round(q/4))]),
     stores.map(s=>[s.home,Object.values(s.stock).reduce((a,b)=>a+b,0)>1]),closed,!!tank,jobs.map(p=>[p.id,Math.round(12*p.done/p.work)])])
   if(next===stamp)return false
   stamp=next;root.clear();spots=[]
   stalls.forEach((s,i)=>{put(stall(s,i),s.x,s.y);spots.push({x:s.x,y:s.y,r:.6,kind:'stall',id:s.home})})
   for(const s of stores){
     const h=w.homes[s.home-1],stock=Object.values(s.stock).reduce((a,b)=>a+b,0)
     put(new T.Group(),h.x,h.y,stock>1?'Tienda de barrio':'Tienda · sin surtido',stock>1?'#1e5c43':'#7a4a2a',1.75)
   }
   if(closed)put(new T.Group(),-5,7.6,'Tienda cerrada','#8c2f27',1.6)
   if(tank){put(truck(),tank.x,tank.y,'Agua','#2f6fa8',1.15);spots.push({x:tank.x,y:tank.y,r:.9,kind:'tank'})}
   for(const p of jobs){
     const a=w.village?.assets?.[p.asset];if(!a)continue
     put(works(p),a.x,a.y,(p.source==='convite'?'Convite · ':'Obra · ')+Math.round(100*Math.min(1,p.done/p.work))+' %','#7b5a15',2.7)
     spots.push({x:a.x,y:a.y-1.7,r:1,kind:'work',id:p.id})
   }
   return true
 }
 // Texto para el rótulo del cursor.
 function describe(w,x,y){
   const s=spots.find(s=>Math.hypot(x-s.x,y-s.y)<s.r)
   if(!s)return ''
   if(s.kind==='tank'){const t=w.respuesta?.tank;return t?'Carrotanque\n'+t.served+' hogares ya recogieron agua · faltan '+Object.keys(t.homes).length:''}
   if(s.kind==='work'){
     const p=w.respuesta?.promises.find(p=>p.id===s.id)
     return p?'Obra: '+p.asset+'\n'+({convite:'Convite de '+Object.keys(p.given).length+' hogares',presupuesto:'Con presupuesto',junta:'Mantenimiento de la junta',gobernación:'Proyecto de la gobernación'}[p.source]||'')+'\nAvance '+n(100*p.done/p.work)+' %'+(p.broken?' · pasó la fecha prometida':''):''
   }
   const t=w.plaza?.stalls.find(t=>t.home===s.id)
   const names={yam:'ñame',rice:'arroz',banana:'plátano',corn:'maíz',beans:'fríjol',cassava:'yuca',ahuyama:'ahuyama'}
   return t?'Puesto de '+(w.homes[t.home-1]?.name||'H'+t.home)+(t.who?' · atiende C'+t.who:'')+'\n'+(Object.entries(t.stock).filter(([,q])=>q>.1).map(([k,q])=>n(q)+' kg de '+names[k]).join(', ')||'Se acabó todo')+'\nVendió '+n(t.sold)+' kg por '+n(t.earned,1)+' UM':''
 }
 // Lo que se agrega al rótulo de una casa.
 function house(w,h){
   const out=[],f=w.lab?.flags||{}
   const store=f.tendero&&w.tendero?.stores.find(s=>s.home===h.id)
   if(store)out.push('Tienda de barrio de '+store.owner+' · '+n(Object.values(store.stock).reduce((a,b)=>a+b,0))+' kg · caja '+n(store.cash)+' UM')
   if(f.saludReal){
     const ill=Object.entries(w.saludReal?.cases||{}).filter(([,c])=>c.home===h.id)
     if(ill.length)out.push('Enfermos: '+ill.map(([u,c])=>u+' ('+c.kind+(c.severity>=.75?', grave':'')+(c.treated?', en tratamiento':'')+')').join(', '))
     if(h.boils>w.day)out.push('Hierven el agua')
   }
   if(h.waterOK===false)out.push('Sin agua hace '+(h.quejas?.agua||1)+' días')
   else if(h.tanked)out.push('Con agua de carrotanque')
   return out.length?'\n'+out.join('\n'):''
 }
 return {update,describe,house}
}
