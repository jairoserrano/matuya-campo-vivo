import test from 'node:test'
import assert from 'node:assert/strict'
import {seats,settle,parkBenches} from '../../web/asientos.js'

const free={blocked:()=>false,revision:1}
const space={point:(t,x,y)=>[t,x,y],append:(path,b)=>!!path.push(b)}
const street={x:0,y:20,a:30,b:1}
const place=(extra={})=>seats({streets:[street],town:true,floor:{grass:(x,y)=>Math.abs(y-20)>1&&!(Math.abs(x)<8.75&&Math.abs(y)<6)},routes:free,space,...extra})
const rest=(x,y,more)=>({action:'Descansando',x,y,...more})
const inStreet=p=>Math.abs(p.sitY-20)<=street.b

test('quien descansa junto al parque usa una banca, de frente a la plaza',()=>{
 const s=place().find(rest(-5,-1.2),'C1')
 assert.ok(s.height>0)
 assert.ok(parkBenches.some(b=>Math.hypot(b.x-s.sitX,b.y-s.sitY)<.6))
 assert.equal(s.yaw,Math.PI)
})
test('dos personas no comparten puesto y al llenarse la banca se usa la orilla',()=>{
 const p=place(),all=[]
 for(let i=0;i<7;i++)all.push(p.find(rest(-5+i*.1,-1.2),'C'+i))
 const sat=all.filter(s=>s&&s!=='pie')
 assert.equal(sat.filter(s=>s.height).length,3)
 assert.ok(sat.some(s=>!s.height))
 for(const a of sat)for(const b of sat)if(a!==b)assert.ok(Math.hypot(a.sitX-b.sitX,a.sitY-b.sitY)>=.52)
})
test('nadie se sienta en la calzada',()=>{
 for(let x=-20;x<=20;x+=2)for(const y of [19.2,20,20.8]){
   const s=place().find(rest(x,y),'C1')
   assert.ok(s&&s!=='pie'&&!inStreet(s))
 }
 assert.equal(place({floor:{grass:()=>false}}).find(rest(3,20),'C1'),'pie')
})
test('quien está herido o en su patio no se mueve',()=>{
 const p=place()
 assert.equal(p.find(rest(3,20,{action:'Esperando auxilio'}),'C1'),null)
 assert.equal(p.find(rest(3,20,{waitingSince:4}),'C2'),null)
 assert.equal(p.find(rest(12,30),'C3'),null)
 assert.equal(p.find({action:'Labrando',x:-5,y:-1.2},'C4'),null)
})
test('el puesto queda libre cuando la persona sigue su camino',()=>{
 const p=place(),first=p.find(rest(-5,-1.2),'C1')
 p.find({action:'Caminando',x:-5,y:-1.2},'C1')
 assert.deepEqual(p.find(rest(-5,-1.2),'C2'),first)
 p.forget(new Set())
 assert.deepEqual(p.find(rest(-5,-1.2),'C3'),first)
})
test('al llegar se acomoda poco a poco en el asiento',()=>{
 const r=place().find(rest(-5,-1.2),'C1')
 const m={rest:r,moving:false,root:{position:{x:r.x,y:r.y},rotation:{z:0}}}
 settle(m,100,false)
 assert.ok(r.blend>0&&r.blend<1)
 for(let i=0;i<20;i++){m.root.position.x=r.x;m.root.position.y=r.y;settle(m,100,false)}
 assert.ok(Math.hypot(m.root.position.x-r.sitX,m.root.position.y-r.sitY)<.001)
 assert.ok(Math.abs(Math.abs(m.root.rotation.z)-Math.PI)<.01)
})
