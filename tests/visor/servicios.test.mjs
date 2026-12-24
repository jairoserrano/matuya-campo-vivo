import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {facade,network,lit,overhead,streetPower} from '../../web/red-electrica.js'
import {shape,status,rows,quota,burials,woodReport} from '../../web/contadores.js'
import {occupation} from '../../web/ocupaciones.js'

const streets=[{x:0,y:0,a:20,b:.5},{x:0,y:8,a:.5,b:8}]
const homes=Array.from({length:14},(_,i)=>({id:i+1,x:-18+2.7*i,y:i%2?1.6:-1.6}))
const plant={x:22,y:3,halfDepth:.5}

test('la red llega a todas las casas y no deja postes sueltos ni en la calle',()=>{
 const {poles,spans}=network(homes,plant,streets,(x,y)=>homes.some(h=>Math.abs(h.x-x)<.9&&Math.abs(h.y-y)<.6))
 assert.deepEqual(poles.flatMap(p=>p.homes).sort((a,b)=>a-b),homes.map(h=>h.id))
 const seen=new Set([0])
 for(let k=0;k<poles.length;k++)for(const [a,b] of spans)if(seen.has(a)||seen.has(b)){seen.add(a);seen.add(b)}
 assert.equal(seen.size,poles.length)
 assert.equal(spans.length,poles.length-1)
 for(const p of poles.slice(1))assert.ok(!streets.some(s=>Math.abs(s.x-p.x)<s.a&&Math.abs(s.y-p.y)<s.b),JSON.stringify(p))
 assert.deepEqual(network(homes,plant,streets),network([...homes].reverse(),plant,streets))
})

// Un barrio como el de Matuya: tres calles, dos avenidas y dos fincas sueltas.
const town=[-6.5,-3.5,0,3.5,6.5].map(y=>({x:0,y,a:28,b:y?.5:.82})).concat([-22,0,22].map(x=>({x,y:0,a:.5,b:28})),
 [-28,28,33.6].map(x=>({x,y:0,a:.45,b:56})),[-28,28,-33.6].map(y=>({x:0,y,a:56,b:.45})),[{x:42,y:11.2,a:14,b:.21}])
const village=[-5,-2,2,5].flatMap(y=>[-26,-23,-20,-17,-14,-11,11,14,17,20,23,26].map(x=>({x,y})))
 .concat([{x:30.8,y:-14},{x:-14,y:-30.8}]).map((h,i)=>({id:i+1,...h}))
const built=(x,y)=>village.some(h=>Math.abs(h.x-x)<.95&&Math.abs(h.y-y)<.7)

test('las líneas siguen las calles: sin diagonales y sin pasar sobre las casas',()=>{
 const {poles,spans}=network(village,{x:26.5,y:11.5,halfDepth:.5},town,built)
 for(const [a,b] of spans){
   const p=poles[a],q=poles[b],dx=Math.abs(p.x-q.x),dy=Math.abs(p.y-q.y)
   assert.ok(Math.min(dx,dy)<.05,'diagonal '+JSON.stringify([p,q]))
   assert.equal(overhead(p,q,village),0,'sobre una casa '+JSON.stringify([p,q]))
   assert.ok(dx+dy<15,'tramo largo '+(dx+dy))
   // Salvo la salida de la planta, cada tramo va pegado al borde de una calle.
   if(a&&b){
     const mid={x:(p.x+q.x)/2,y:(p.y+q.y)/2}
     assert.ok(town.some(s=>Math.abs(s.x-mid.x)<s.a+1&&Math.abs(s.y-mid.y)<s.b+1),'fuera de la calle '+JSON.stringify([p,q]))
   }
 }
})

test('donde la línea dobla hay un poste de esquina, y ninguno queda en la calle',()=>{
 const {poles,spans}=network(village,{x:26.5,y:11.5,halfDepth:.5},town,built)
 for(const p of poles.slice(1)){
   assert.ok(!town.some(s=>Math.abs(s.x-p.x)<s.a&&Math.abs(s.y-p.y)<s.b),'en la calle '+JSON.stringify(p))
   assert.ok(!built(p.x,p.y),'dentro de una casa '+JSON.stringify(p))
   assert.ok(Math.abs(p.x-26.5)>.62||Math.abs(p.y-11.5)>.5,'dentro de la planta '+JSON.stringify(p))
 }
 const turns=poles.map((p,i)=>{
   const ways=spans.filter(s=>s.includes(i)).map(s=>poles[s[0]===i?s[1]:s[0]])
   return ways.some(q=>Math.abs(q.x-p.x)<.05)&&ways.some(q=>Math.abs(q.y-p.y)<.05)?p:null
 }).filter(Boolean)
 assert.ok(turns.length>=3)
 // La salida de la planta se une a la calle a mitad de cuadra: es la excepción.
 const exit=spans.filter(s=>s.includes(0)).map(s=>poles[s[0]||s[1]])
 for(const p of turns.filter(p=>p!==poles[0]&&!exit.includes(p))){
   const beside=flat=>town.some(s=>(s.a>=s.b)===flat&&Math.abs(s.x-p.x)<s.a+1&&Math.abs(s.y-p.y)<s.b+1)
   assert.ok(beside(true)&&beside(false),'dobla lejos de una esquina '+JSON.stringify(p))
 }
})

test('cada casa recibe una acometida corta que no pasa sobre otra',()=>{
 const {poles}=network(village,{x:26.5,y:11.5,halfDepth:.5},town,built),byId=new Map(village.map(h=>[h.id,h]))
 assert.deepEqual(poles.flatMap(p=>p.homes).sort((a,b)=>a-b),village.map(h=>h.id))
 for(const p of poles)for(const id of p.homes){
   const h=byId.get(id),at=facade(h,p)
   assert.equal(overhead(p,at,village,id),0,'H'+id)
   assert.ok(Math.hypot(p.x-at.x,p.y-at.y)<3.6,'H'+id)
 }
})

test('sin plano de calles la red también llega a todas las casas',()=>{
 const {poles,spans}=network(homes,plant,[])
 assert.deepEqual(poles.flatMap(p=>p.homes).sort((a,b)=>a-b),homes.map(h=>h.id))
 for(const [a,b] of spans)assert.ok(Math.min(Math.abs(poles[a].x-poles[b].x),Math.abs(poles[a].y-poles[b].y))<.05)
})

test('una ventana solo se enciende si la casa tiene luz en este momento',()=>{
 const w={lab:{flags:{energia:true,infrastructure:true}},energia:{now:{encendida:false}}}
 assert.equal(lit(w,{luz:{prende:1},powerOK:false}),true)
 assert.equal(lit(w,{luz:{prende:0},powerOK:true}),false)
 assert.equal(streetPower(w),false)
 const old={lab:{flags:{infrastructure:true}}}
 assert.equal(lit(old,{powerOK:false}),false)
 assert.equal(lit(old,{}),true)
 assert.equal(streetPower(old),true)
})

test('el visor usa el mismo cupo que el motor',()=>{
 const source=readFileSync(new URL('../../campo/energia.py',import.meta.url),'utf8')
 const rule=[...source.match(/QUOTA = \((.+?)\)  #|QUOTA = (.+)/)[0].matchAll(/\((\d+), (\d+), ([\d.]+)\)/g)].map(m=>m.slice(1).map(Number))
 assert.equal(rule.length,3)
 for(const [top,hours,kwh] of rule)assert.deepEqual(quota(top),[hours,kwh])
})

test('los puestos del cementerio coinciden con los del motor',()=>{
 const py=readFileSync(new URL('../../campo/cementerio.py',import.meta.url),'utf8')
 const js=readFileSync(new URL('../../web/servicios.js',import.meta.url),'utf8')
 const numbers=(s,re)=>s.match(re)[1].split(',').map(Number)
 assert.deepEqual(numbers(py,/ROWS = \((.+)\)/),numbers(js,/ROWS=\[(.+?)\]/))
 assert.deepEqual(numbers(py,/COLUMNS = \((.+)\)/),numbers(js,/COLUMNS=\[(.+?)\]/))
})

test('los contadores explican por qué no hay luz',()=>{
 const base={homes:Array(164).fill({}),energia:{now:{minute:1200,servicio:true,encendida:false},today:{vendido:524.8}}}
 assert.match(status({...base,energia:{...base.energia,why:'cupo agotado'}}),/cupo/)
 assert.match(status({...base,energia:{...base.energia,why:'sin combustible'}}),/ACPM/)
 assert.match(status({...base,energia:{...base.energia,fault:{kind:'poste'}}}),/poste/)
 assert.equal(status({}),'Los contadores empiezan con la próxima lectura')
 const r=rows(base)
 assert.ok(Math.abs(r.day-524.8)<1e-9)
 assert.equal(r.used,524.8)
 const s=shape([[0,0,0,0,0],[15,40,2,30,5]])
 assert.equal(s.max,50)
 assert.ok(s.y(40)<s.y(2))
 assert.equal(shape([]).plant,'')
})

test('cementerio y madera se resumen solo con su opción activa',()=>{
 const w={day:5,lab:{flags:{cementerio:true,madera:true}},cementerio:{graves:[{}],funerals:[{uid:'C1',wake:5,bury:6}],ossuary:0},
   madera:{monte:12,ramas:2000,aserraderos:0,permisos:[{state:'trámite'}],leña:3,gas:4}}
 assert.match(burials(w),/velorio/);assert.match(woodReport(w),/permiso en trámite/)
 w.lab.flags={}
 assert.equal(burials(w)+woodReport(w),'')
})

test('las faenas nuevas tienen gesto o carga',()=>{
 for(const file of ['cementerio','madera','energia']){
   const source=readFileSync(new URL('../../campo/'+file+'.py',import.meta.url),'utf8')
   const actions=[...source.matchAll(/^[A-Z]+ = "([^"]+)"$/gm)].map(m=>m[1]).filter(a=>a.includes(' '))
   assert.ok(actions.length,file)
   for(const a of actions)assert.ok(occupation(a),a)
 }
 assert.ok(occupation('Aserrando madera'));assert.ok(occupation('Recogiendo tablas en el aserradero'))
})
