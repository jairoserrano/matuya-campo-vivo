import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {network,lit,streetPower} from '../../web/red-electrica.js'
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
