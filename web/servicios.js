// Red eléctrica, cementerio y madera del monte. Solo lee /live: lo que se ve
// son los postes, medidores, tumbas y troncos que ya están en el estado.
import * as T from 'three'
import {instances} from './instancias.js'
import {drawing,ruralMaterials,block,plaster,timber,rod,ball,tip,rough,halfTurn} from './piezas-rurales.js'
import {label} from './escenas.js'
import {facade,network} from './red-electrica.js'
import {course} from './ribera.js'

const POLE=2.5
const n=(v,d=0)=>Number(v||0).toLocaleString('es-CO',{maximumFractionDigits:d})
// El mismo reparto de puestos que campo/cementerio.py.
const ROWS=[1.2,.4,-.4,-1.2],COLUMNS=[-1.55,-1.15,-.75,-.35,.35,.75,1.15,1.55]
export const graveAt=(site,i)=>({x:site.x+COLUMNS[i%8],y:site.y+ROWS[Math.floor(i/8)]})
const BURYING='Acompañando el entierro'
const bloom=[0xf4d03b,0xe85a71,0xfff4ec,0xb86bd1,0xf08a3c]
const logsIn=wood=>wood>.4?Math.min(10,Math.ceil(wood/4)):0

function grave(p,g,x,y,day,revision){
 if(g.coffin==null&&!g.past){}
 const old=g.past||day-g.buried>120,k=(g.spot*7)%3
 if(old){
   p(plaster,[0xf3efe2,0xe4ece9,0xf1e3cf][k],x,y,.05,.24,.52,.1)
   p(block,0xffffff,x,y+.02,.104,.2,.44,.012)
 }else p(rough,0x7a5634,x,y,.03,.27,.55,.15)
 const c=old?0xfafaf4:0x6d4526
 p(timber,c,x,y+.24,.2,.028,.028,.34)
 p(timber,c,x,y+.24,.27,.15,.026,.028)
 if(g.flowers>day)for(let i=0;i<6;i++){
   const a=i*2.4
   p(ball,bloom[(i+g.spot)%5],x+.07*Math.cos(a),y+.1+.06*Math.sin(a),.12+.02*(i%2),.05,.05,.05)
 }
}
function cemetery(p,site,st,day){
 const {x,y}=site,w=1.91,h=1.85,wall=0xf4efe0,cap=0x7f9a94
 // Camino de piedra desde el portón hasta el osario.
 for(let i=0;i<11;i++)p(plaster,i%2?0xd9cba9:0xcdbd98,x+.02*Math.sin(i*2.1),y-h+.16+.315*i,.014,.34+.05*Math.sin(i*3.7),.27,.022)
 for(const s of [-1,1]){
   p(plaster,wall,x+s*w,y,.17,.07,2*h,.34);p(block,cap,x+s*w,y,.35,.1,2*h+.05,.03)
   p(plaster,wall,x+s*(w+.36)/2,y-h,.17,w-.36,.07,.34);p(block,cap,x+s*(w+.36)/2,y-h,.35,w-.36,.1,.03)
   p(plaster,wall,x+s*.4,y-h,.42,.15,.15,.84);p(block,cap,x+s*.4,y-h,.85,.19,.19,.03)
   // Hojas del portón, abiertas hacia adentro.
   for(let i=0;i<4;i++)p(rod,0x2f4a45,x+s*.31,y-h+.08+i*.075,.24,.014,.014,.44)
   for(const z of [.08,.4])p(block,0x2f4a45,x+s*.31,y-h+.19,z,.014,.29,.018)
 }
 p(plaster,wall,x,y+h,.17,2*w,.07,.34);p(block,cap,x,y+h,.35,2*w,.1,.03)
 p(plaster,wall,x,y-h,.91,.95,.12,.14)
 p(timber,0xfafaf4,x,y-h,1.12,.035,.035,.3);p(timber,0xfafaf4,x,y-h,1.17,.17,.034,.035)
 // Osario al fondo.
 p(plaster,0xe9dfc9,x,y+h-.17,.24,.62,.22,.48);p(block,cap,x,y+h-.17,.49,.7,.28,.03)
 for(let i=0;i<Math.min(6,st.ossuary||0);i++)p(block,0xffffff,x-.2+.2*(i%3),y+h-.285,.16+.17*Math.floor(i/3),.15,.01,.13)
 for(const g of st.graves||[]){const at=graveAt(site,g.spot);grave(p,g,at.x,at.y,day)}
 for(const f of st.funerals||[])if(f.spot!=null&&f.dug>0){
   const at=graveAt(site,f.spot),part=Math.min(1,f.dug/180)
   p(block,0x2e2016,at.x,at.y,.012,.24,.54,.008)
   p(rough,0x8a6239,at.x+.02,at.y+.36,.05*part,.3,.16,.26*part)
 }
}
function pole(p,x,y,z,meters,flat,tilt=0){
 if(tilt){
   p(rod,0x8b6a47,x+1.1,y,z+.09,.06,.06,POLE,0,halfTurn*.97)
   p(rod,0x8b6a47,x,y,z+.16,.07,.07,.32,0,.2);return
 }
 p(rod,0x8b6a47,x,y,z+POLE/2,.062,.062,POLE)
 // La cruceta va atravesada a la línea.
 p(timber,0x6f5236,x,y,z+POLE-.16,flat?.045:.46,flat?.46:.045,.05)
 for(const s of [-1,0,1])p(rod,0xdfe6e2,x+(flat?0:s*.19),y+(flat?s*.19:0),z+POLE-.1,.035,.035,.07)
 // Los medidores de las casas van en el poste, como en buena parte de la región.
 for(let i=0;i<Math.min(6,meters.length);i++)
   p(block,meters[i]?0x4c5a58:0xb8412f,x+(i%2?.055:-.055),y-.045,z+1.02+.13*Math.floor(i/2),.08,.045,.1)
}
function panel(p,h,z){
 const x=h.x-1.02,y=h.y+.92
 for(const s of [-1,1])p(rod,0xaab6b6,x+s*.2,y,z+.27,.022,.022,.54)
 p(block,0xdce3e4,x,y,z+.55,.62,.42,.02,0,0,.26)
 p(block,0x17335c,x,y-.004,z+.563,.59,.39,.012,0,0,.26)
 for(const k of [-.1,.1])p(block,0x7d9bc0,x+k*1.0,y-.005,z+.57,.006,.39,.006,0,0,.26)
}
function logs(p,l,z,k){
 const count=logsIn(l.wood)
 for(let i=0;i<count;i++){
   const row=i<4?0:i<7?1:i<9?2:3,at=i-[0,4,7,9][row]
   p(rod,[0x8f7454,0x7d6447,0x9c8262][(i+k)%3],l.x,l.y+(at-(3-row)/2)*.19,z+.09+row*.165,.18,.18,1.15,0,halfTurn)
 }
 if(l.branches>60)for(let i=0;i<7;i++)p(rod,0x6c5a42,l.x-1.05+.05*i,l.y+.06*(i%3),z+.04+.02*i,.028,.028,.7,i*.7,halfTurn*.95)
}

export function utilities(scene,floor,{physics,land,coating}){
 const root=new T.Group();root.name='Energía, cementerio y madera';scene.add(root)
 const materials=ruralMaterials(coating),plain=new T.MeshStandardMaterial({roughness:.9}),color=new T.Color()
 const batch=instances(root)
 const {origin,part}=drawing((g,m,c)=>batch.add(g,m,color.setHex(c),materials.get(g)||plain))
 // Coordenadas del mundo: cada pieza recibe su posición completa.
 const p=(geo,c,x,y,z,a,b,h,turn=0,pitch=0,roll=0)=>part(geo,c,x,y,z,a,b,h,turn,pitch,roll)
 origin(0,0,0,0)
 const wires=new T.LineSegments(new T.BufferGeometry(),new T.LineBasicMaterial({color:0x2b3230,transparent:true,opacity:.62}))
 wires.name='Líneas de energía';wires.frustumCulled=false;root.add(wires)
 const sign=label('Cementerio','#39504a');sign.visible=false;root.add(sign)
 const coffin=new T.Group();coffin.visible=false;root.add(coffin)
 {
   const wood=new T.MeshStandardMaterial({color:0x6b4024,roughness:.7}),brass=new T.MeshStandardMaterial({color:0xd8b35a,roughness:.5})
   const add=(m,x,y,z,a,b,h)=>{const o=new T.Mesh(block,m);o.position.set(x,y,z);o.scale.set(a,b,h);o.castShadow=true;coffin.add(o)}
   add(wood,0,0,0,.62,.2,.13);add(wood,0,0,.075,.58,.15,.03);add(brass,0,0,.094,.2,.02,.006);add(brass,.03,0,.094,.02,.09,.006)
 }
 let grid=null,gridKey='',stamp='',spots=[]
 function wire(points,a,b,sag=.16){
   let last=a
   for(let i=1;i<=5;i++){
     const t=i/5,next=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t-sag*4*t*(1-t)]
     points.push(...last,...next);last=next
   }
 }
 const heaps=new Map()
 // Los troncos quedan junto al lote, fuera del agua y del camino de ronda.
 function dry(l){
   const key=l.x+','+l.y
   if(!heaps.has(key)){
     const wet=(x,y)=>Math.max(0,1.85-Math.abs(y-course(physics.half||62,x)))
     const road=(x,y)=>Math.max(0,.95-Math.abs(Math.max(Math.abs(x),Math.abs(y))-56))
     let best=null
     for(const [u,v] of [[.75,.55],[-.6,.55],[.75,-.7],[-.6,-.7],[.2,1.3],[.2,-1.3],[.2,1.8],[.2,-2.3],[.2,-3]]){
       const x=l.x+u,y=l.y+v,bad=wet(x,y)+road(x,y)+(physics.blocked(x,y)?5:0)
       if(!best||bad<best.bad-.02)best={x,y,bad}
     }
     best.z=Math.min(floor.height(best.x-.5,best.y),floor.height(best.x+.5,best.y),floor.height(best.x,best.y))
     heaps.set(key,best)
   }
   return heaps.get(key)
 }
 function update(w){
   const f=w.lab?.flags||{},plant=f.energia&&w.energia?.plant?.workX!=null?w.energia.plant:null
   const site=f.cementerio?w.cementerio?.site:null
   const piles=f.madera?Object.values(w.selva?.lots||{}).filter(l=>logsIn(l.wood)||l.branches>60):[]
   const homes=w.homes||[]
   const fallen=w.energia?.fault?.kind==='poste'?w.energia.fault.since:0
   const next=JSON.stringify([
     plant&&[plant.x,plant.y,fallen,homes.map(h=>[h.x,h.y,h.luz?.corte?1:0,h.luz?.panel?1:0].join())],
     site&&[site.x,w.cementerio.ossuary,w.cementerio.graves.map(g=>[g.spot,g.flowers>w.day,g.past||w.day-g.buried>120]),
       w.cementerio.funerals.map(u=>[u.spot,Math.ceil(u.dug/45)])],
     piles.map(l=>[l.x,l.y,logsIn(l.wood),l.branches>60])])
   if(next===stamp)return false
   stamp=next;spots=[];batch.begin()
   const points=[]
   if(plant){
     const key=JSON.stringify([plant.x,plant.y,homes.map(h=>[h.id,h.x,h.y])])
     if(key!==gridKey){
       gridKey=key
       grid=network(homes,plant,land?.streets||[],(x,y)=>physics.blocked(x,y))
       for(const q of grid.poles)q.z=floor.height(q.x,q.y)
     }
     const byId=new Map(homes.map(h=>[h.id,h])),down=fallen?1+fallen%(grid.poles.length-1):-1
     grid.poles.forEach((q,i)=>{
       pole(p,q.x,q.y,q.z,q.homes.map(id=>!byId.get(id)?.luz?.corte),q.flat,i===down)
       spots.push({kind:'pole',x:q.x,y:q.y,r:.3,homes:q.homes,down:i===down})
     })
     const top=q=>[q.x,q.y,q.z+POLE-.05]
     for(const [a,b] of grid.spans)if(a!==down&&b!==down)wire(points,top(grid.poles[a]),top(grid.poles[b]),.2)
     grid.poles.forEach((q,i)=>{
       if(i!==down)for(const id of q.homes){
         const h=byId.get(id)
         if(!h||h.luz?.corte)continue
         // La acometida llega a la fachada, bajo el alero.
         const at=facade(h,q)
         wire(points,[q.x,q.y,q.z+POLE-.35],[at.x,at.y,floor.height(h.x,h.y)+.98],.1)
       }
     })
     for(const h of homes)if(h.luz?.panel)panel(p,h,floor.height(h.x-1.02,h.y+.92))
   }
   wires.geometry.dispose();wires.geometry=new T.BufferGeometry()
   wires.geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
   wires.visible=points.length>0
   sign.visible=!!site
   if(site){
     const z=floor.height(site.x,site.y)
     origin(0,0,z,0);cemetery(p,site,w.cementerio,w.day);origin(0,0,0,0)
     sign.position.set(site.x,site.y-1.85,z+1.62)
   }
   piles.forEach((l,k)=>{
     const at=dry(l)
     logs(p,{...l,...at},at.z,k)
     spots.push({kind:'logs',x:at.x-.2,y:at.y,r:.95,lot:l})
   })
   batch.finish()
   return true
 }
 // El ataúd va sobre los hombros de quienes caminan juntos en el entierro.
 let march=null
 function follow(w){
   march=w.lab?.flags?.cementerio&&(w.cementerio?.funerals||[]).find(f=>f.coffin&&f.bury===w.day&&w.minute>=780)||null
   if(march)march={mass:w.minute<840,site:w.cementerio.site,spot:march.spot,cloth:march.coffin==='sábana',
     ids:new Set(w.farmers.filter(a=>(a.assignment===BURYING||a.action===BURYING)&&!a.indoors).map(a=>a.uid||'C'+a.id))}
 }
 function frame(roots){
   coffin.visible=false
   if(!march)return
   if(march.mass){coffin.position.set(-6,-13.95,floor.height(-6,-13.95)+.3);coffin.rotation.z=halfTurn;coffin.visible=true;return}
   const group=roots.filter(r=>march.ids.has(r.userData.uid)&&r.visible)
   if(!group.length)return
   const lead=group[0].position,close=group.filter(r=>r.position.distanceTo(lead)<1.6).slice(0,4)
   let x=0,y=0,z=0
   for(const r of close){x+=r.position.x;y+=r.position.y;z+=r.position.z}
   coffin.position.set(x/close.length,y/close.length,z/close.length+.47)
   coffin.rotation.z=close[0].rotation.z-halfTurn;coffin.visible=true
 }
 function describe(w,x,y){
   const site=w.lab?.flags?.cementerio&&w.cementerio?.site
   if(site&&Math.abs(x-site.x)<2&&Math.abs(y-site.y)<2){
     let best=null,d=.32
     for(const g of w.cementerio.graves){const at=graveAt(site,g.spot),r=Math.hypot(at.x-x,at.y-y);if(r<d){d=r;best=g}}
     if(best){
       const home=w.homes[best.home-1]?.name
       return 'Tumba de '+best.uid+(best.age?' · '+best.age+' años':'')+(home?'\n'+home:'')+'\nMurió el día '+best.day+
         (best.past?' · antes de que hubiera cementerio':best.coffin==='del pueblo'?' · ataúd hecho en el aserradero':best.coffin==='sábana'?' · sin ataúd':'')+
         (best.visited?'\nÚltima visita: día '+best.visited:'')
     }
     const f=w.cementerio.funerals.find(f=>f.dug>0&&f.spot!=null)
     return 'Cementerio\n'+w.cementerio.graves.length+' tumbas'+(w.cementerio.ossuary?' · '+w.cementerio.ossuary+' en el osario':'')+(f?'\nCavan la tumba de '+f.uid:'')
   }
   const s=spots.find(s=>Math.hypot(x-s.x,y-s.y)<s.r)
   if(!s)return ''
   if(s.kind==='logs')return 'Madera tumbada\n'+n(s.lot.wood,1)+' m³ de troncos · '+n(s.lot.branches)+' kg de ramas\nSe pudre si nadie la saca'
   const now=s.homes.reduce((sum,id)=>sum+(w.homes.find(h=>h.id===id)?.luz?.kw||0),0)
   return s.down?'Poste caído\nEl pueblo queda sin luz hasta que lo cambien':'Poste de energía'+(s.homes.length?'\n'+s.homes.length+' medidores · '+n(now,2)+' kW ahora':'')
 }
 function house(w,h){
   const out=[],m=h.luz,c=h.cocina
   if(w.lab?.flags?.energia&&m){
     out.push('Medidor: '+n(m.hoy,1)+' kWh hoy · '+n(m.mes)+' kWh en este recibo'+(m.prende?'':' · sin luz ahora'))
     if(m.corte)out.push('Luz suspendida · debe '+n(m.deuda,1)+' UM')
     else if(m.ultima!=null)out.push('Último recibo: '+n(m.ultima)+' kWh por '+n(m.valor,1)+' UM'+(m.deuda>0?' · debe '+n(m.deuda,1):''))
     if(m.panel)out.push('Panel solar · batería con '+n(m.bat,1)+' kWh')
   }
   if(w.lab?.flags?.madera&&c?.using)out.push('Cocinan con '+c.using+(c.using==='leña'?' · '+n(c.kg)+' kg guardados':' · cilindro para '+c.gas+' días'))
   return out.length?'\n'+out.join('\n'):''
 }
 return {update:w=>{follow(w);return update(w)},frame,describe,house}
}
