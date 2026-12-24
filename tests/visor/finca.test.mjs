import test from 'node:test'
import assert from 'node:assert/strict'
import {invest,extra,animals,neighbours,wellbeing} from '../../web/finca.js'
import {piped} from '../../web/contadores.js'
import {herds,strays,BUFFALO} from '../../web/ganado.js'
import {phaseOf,seen} from '../../web/fenologia.js'

test('la inversión descuenta los años y el subsidio baja lo que pone la familia',()=>{
 const flat=invest({cost:100,gain:50,years:3})
 assert.equal(flat.npv,50);assert.equal(flat.back,2)
 const r=invest({cost:100,gain:50,years:3,rate:.1,subsidy:.7})
 assert.equal(Math.round(r.own),30);assert.ok(r.back<1);assert.ok(r.npv<120&&r.npv>90)
 assert.equal(invest({cost:100,gain:10,years:3}).back,null)
 assert.equal(extra({valor:100,dias:73},20),100)
})
test('los textos solo aparecen con su opción encendida',()=>{
 const w={lab:{flags:{}},hato:{vacas:1},linderos:{},tesis:{W4:.5}}
 assert.deepEqual([animals(w),neighbours(w),wellbeing(w)],['','',''])
 w.lab.flags={hato:true,linderos:true,bienestarAmplio:true}
 w.linderos={inside:{4:{n:3,kind:'búfalos'}}}
 assert.match(animals(w),/1 vacas/)
 assert.match(neighbours(w),/3 búfalos dentro de una parcela/)
 assert.match(wellbeing(w),/ampliado 0,5/)
})
test('las crías se dibujan junto a la vaca y más pequeñas; los intrusos no son del hogar',()=>{
 const w={day:400,lab:{flags:{sinMagia:true}},plots:[{x:0,y:0,use:'potrero'}],
   homes:[{id:1,pasture:0,animals:{vacas:1},herd:[{n:1,born:-900},{n:2,born:390}]}]}
 const [cow,calf]=herds(w).get(0)
 assert.equal(cow.size,1);assert.ok(calf.size<.5);assert.equal(calf.bounds.name,'Ternero')
 const b=strays({x:5,y:5},{n:4,kind:'búfalos'})
 assert.equal(b.length,4);assert.ok(b.every(a=>a.id>=BUFFALO&&Math.hypot(a.x-5,a.y-5)<1.9))
})
test('la palma arrendada se dibuja por su edad sin volverse un cultivo del pueblo',()=>{
 const z={use:'palma',crop:'empty',cycle:0,growth:0,palmSince:100}
 assert.equal(phaseOf(z),-1)
 assert.equal(phaseOf(seen(z,100)),1);assert.equal(phaseOf(seen(z,1000)),2)
 const y={crop:'corn',cycle:120,growth:40}
 assert.equal(seen(y,5),y)
})
test('el caudal en cero dice por qué',()=>{
 const w=c=>({village:{assets:{Acueducto:{condition:c}}}})
 assert.match(piped(w(93),{conAgua:120,embalse:50}),/en servicio · estado 93/)
 assert.equal(piped(w(93),{conAgua:0,embalse:0}),'sin agua en el embalse')
 assert.equal(piped(w(0),{conAgua:0,embalse:100}),'dañado, no reparte')
})
