import test from 'node:test'
import assert from 'node:assert/strict'
import {chair,pointedSeats} from '../../web/sentarse.js'
import {parkBenches,schoolBenches,seats} from '../../web/asientos.js'
import {observer} from '../../web/medidas.js'

const free={blocked:()=>false,revision:1}
const space={point:(t,x,y)=>[t,x,y],append:(path,b)=>!!path.push(b)}
const town=(extra={})=>seats({streets:[],town:true,floor:{grass:()=>true,height:()=>.105},routes:free,space,...extra})
const place={x:0,y:1,sitX:0,sitY:1.4,z:.1,height:.146,look:Math.PI}
const stand=[0,1,observer.eye]
function run(c,seconds,step=.05,eye=stand){
 let last,yaw=0,pitch=0
 for(let t=0;t<seconds;t+=step){last=c.step(step,eye);yaw+=last.yaw;pitch+=last.pitch}
 return {eye:last.eye,yaw,pitch}
}

test('sentarse baja la mirada hasta el asiento y gira hacia el frente de la banca',()=>{
 const c=chair();c.sit(place,[0,.2,.5],3,-.5)
 const first=c.step(.05,stand)
 assert.ok(first.eye[2]>.45,'no salta de golpe')
 const end=run(c,2)
 assert.deepEqual(end.eye.slice(0,2),[0,1.4])
 assert.ok(Math.abs(end.eye[2]-(.1+.146+observer.seated))<1e-9)
 assert.ok(Math.abs(first.yaw+end.yaw-(Math.PI-3))<1e-9)
 assert.ok(c.down)
})
test('gira por el lado corto',()=>{
 const c=chair();c.sit({...place,look:0},[0,.2,.5],2*Math.PI-.2,0)
 assert.ok(Math.abs(run(c,2).yaw-.2)<1e-9)
})
test('al levantarse vuelve a la altura de pie y avisa una sola vez que dejó el puesto',()=>{
 let left=0
 const c=chair();c.sit(place,stand,0,0,()=>left++)
 run(c,2);c.rise();c.rise()
 assert.equal(left,1);assert.ok(c.active&&!c.down)
 assert.ok(run(c,2).eye.every((v,i)=>Math.abs(v-stand[i])<1e-9))
 assert.equal(c.active,false)
 c.drop();assert.equal(left,1)
})
test('seguir con la tecla de caminar pulsada no levanta a quien se acaba de sentar',()=>{
 const c=chair();c.sit(place,stand,0,0)
 assert.equal(c.wants(true),false)
 assert.equal(c.wants(false),false)
 assert.equal(c.wants(true),true)
})
test('sin animación llega en un solo cuadro',()=>{
 const c=chair(()=>true);c.sit(place,[0,.2,.5],0,0)
 assert.deepEqual(c.step(.01,stand).eye.slice(0,2),[0,1.4])
})
test('cada banca del pueblo ofrece sus puestos a quien está cerca y mira hacia fuera del respaldo',()=>{
 for(const b of [...parkBenches,...schoolBenches]){
   const list=town().open(b.x,b.y-b.side*.8)
   assert.ok(list.length>=(b.column===null?3:1))
   for(const p of list){
     assert.ok(Math.abs(p.sitY-b.y)<.05&&Math.abs(p.sitX-b.x)<=b.width/2)
     assert.ok(Math.sign(p.y-b.y)===-b.side,'se llega por delante')
     assert.ok(Math.abs(Math.cos(p.look)+b.side)<1e-9)
     assert.equal(p.z,.105)
   }
 }
 assert.deepEqual(town().open(0,30),[])
 assert.deepEqual(town({town:false}).open(-5,-1.2),[])
})
test('nadie se sienta en el puesto de quien visita, ni al revés',()=>{
 const s=town(),b=parkBenches[0],near={action:'Descansando',x:b.x,y:b.y-b.side*.9}
 const mine=s.open(near.x,near.y)[0]
 s.hold(mine);s.forget(new Set(['C1']))
 const other=s.find(near,'C1')
 assert.ok(Math.hypot(other.sitX-mine.sitX,other.sitY-mine.sitY)>=.52)
 s.hold(null)
 assert.ok(s.open(near.x,near.y).every(p=>Math.hypot(p.sitX-other.sitX,p.sitY-other.sitY)>=.52))
})
test('un puesto con el frente tapado no se ofrece',()=>{
 assert.deepEqual(town({routes:{blocked:()=>true,revision:1}}).open(-5,-1.2),[])
})
test('mirar cualquier parte de la banca elige el puesto libre más cercano a la mirada',()=>{
 const b=schoolBenches[1],eye={x:b.x-b.width/2+.1,y:b.y-1},list=town().open(eye.x,eye.y)
 const [first]=pointedSeats(eye,{x:0,y:.9,z:-.3},list)
 assert.ok(first.x>=b.x-b.width/2&&Math.abs(first.x-eye.x)<1e-9)
 const p=parkBenches[0],all=town().open(p.x,p.y-p.side)
 const from={x:p.x,y:p.y-p.side}
 for(const dx of [-.5,0,.5])assert.ok(Math.abs(pointedSeats(from,{x:dx,y:p.side,z:-.3},all)[0].place.sitX-(p.x+dx))<.04)
})
