import {test} from 'node:test'
import assert from 'node:assert/strict'
import {ahead,steer,carriers,REACH} from '../../web/empuje.js'

const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
// Camina por una lista de puntos a velocidad constante, como lo hace advance().
function push(points,free=()=>true,speed=.2,dt=16.7,known=.8){
 const lengths=[0]
 for(let i=1;i<points.length;i++)lengths.push(lengths[i-1]+Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]))
 const state={},turns=[],angles=[]
 let segment=1,previous
 for(let s=0;s<lengths.at(-1);s+=speed*dt/1000){
   while(segment<points.length-1&&lengths[segment]<=s)segment++
   const a=points[segment-1],b=points[segment],t=(s-lengths[segment-1])/(lengths[segment]-lengths[segment-1])
   const x=a[0]+(b[0]-a[0])*t,y=a[1]+(b[1]-a[1])*t
   // Solo se conoce el camino hasta la última entrega.
   const path=points.filter((_,i)=>i<=segment||lengths[i]<s+known).map((p,i)=>[i,...p])
   const angle=steer(state,x,y,ahead({path,segment,root:{position:{x,y}}},REACH),free,dt)
   if(previous!=null)turns.push(wrap(angle-previous))
   previous=angle;angles.push({x,y,angle})
 }
 return {turns,angles}
}
const swings=turns=>turns.filter((t,i)=>i&&Math.abs(t)>.02&&Math.abs(turns[i-1])>.02&&t*turns[i-1]<0).length

test('en una esquina la carretilla gira de forma continua y no da tirones',()=>{
 const {turns,angles}=push([[0,0],[0,2],[2,2]])
 assert.ok(Math.max(...turns.map(Math.abs))<.09,'giro máximo por cuadro '+Math.max(...turns.map(Math.abs)))
 assert.equal(swings(turns),0)
 assert.ok(Math.abs(wrap(angles.at(-1).angle-Math.PI/2))<.05)
})

test('un camino en escalera no la hace cabecear en cada paso',()=>{
 const stairs=[[0,0]]
 for(let i=0;i<8;i++){const [x,y]=stairs.at(-1);stairs.push([x+.25,y],[x+.25,y+.25])}
 const {angles}=push(stairs)
 const middle=angles.slice(angles.length>>2,-(angles.length>>2)).map(p=>p.angle)
 assert.ok(Math.max(...middle)-Math.min(...middle)<.5,'cabeceo '+(Math.max(...middle)-Math.min(...middle)))
})

test('junto a un muro la rueda busca sitio sin alternar entre los dos lados',()=>{
 // Muro al norte: hay que girar a la derecha justo antes de tocarlo.
 const wall=2.2
 const free=(x,y,a)=>y-REACH*Math.cos(a)<wall
 for(const known of [.05,.8]){
   const {turns,angles}=push([[0,0],[0,2],[2,2]],free,.2,16.7,known)
   assert.ok(Math.max(...turns.map(Math.abs))<.09)
   assert.equal(swings(turns),0,'vaivén con '+known+' de camino conocido')
   // El barrido guarda 0,10 u entre la rueda y el muro. Nunca debe gastarlas.
   const depth=Math.max(...angles.map(p=>p.y-REACH*Math.cos(p.angle)-wall))
   assert.ok(depth<.08,'la rueda entra '+depth+' en el margen con '+known)
 }
})

test('quien se detiene no gira y quien vuelve a cargar empieza de frente al camino',()=>{
 const state={}
 const goal={x:1,y:0}
 const first=steer(state,0,0,goal,()=>true,16.7,2.9)
 assert.ok(Math.abs(first-Math.PI/2)<1e-9)
 for(let i=0;i<50;i++)assert.equal(steer(state,0,0,null,()=>true,16.7),first)
 assert.equal(steer(state,0,0,{x:0,y:1},()=>true,0),first,'con el reloj parado no gira')
})

test('el final del camino se prolonga en la misma dirección',()=>{
 const m={path:[[0,0,0],[1,0,1]],segment:1,root:{position:{x:0,y:.98}}}
 const p=ahead(m,REACH)
 assert.ok(Math.abs(p.x)<1e-9&&Math.abs(p.y-.98-REACH)<1e-9)
 assert.equal(ahead({path:null,interrupted:null,root:{position:{x:0,y:0}}},REACH),null)
})

test('entre obstáculos cualesquiera elige un lado y lo mantiene',()=>{
 let seed=7
 const rnd=()=>(seed=seed*16807%2147483647)/2147483647
 let worst=0,total=0,frames=0
 for(let trial=0;trial<300;trial++){
   const points=[[0,0]]
   for(let i=0;i<5;i++){
     const [x,y]=points.at(-1),k=Math.floor(rnd()*8)*Math.PI/4
     points.push([x+.5*Math.round(Math.cos(k)*1.2),y+.5*Math.round(Math.sin(k)*1.2)])
   }
   const path=points.filter((p,i)=>!i||p[0]!==points[i-1][0]||p[1]!==points[i-1][1])
   if(path.length<3)continue
   // Discos que no tocan el camino: la persona siempre cabe, la rueda no siempre.
   const discs=[]
   for(let i=0;i<60&&discs.length<9;i++){
     const x=rnd()*4-2,y=rnd()*4-2,r=.08+rnd()*.22
     const near=path.some((p,j)=>j&&[0,.25,.5,.75,1].some(u=>
       Math.hypot(path[j-1][0]+(p[0]-path[j-1][0])*u-x,path[j-1][1]+(p[1]-path[j-1][1])*u-y)<r+.1))
     if(!near)discs.push([x,y,r])
   }
   const free=(x,y,a)=>[.12,.24,.36,REACH].every(d=>
     discs.every(([u,v,r])=>Math.hypot(x+d*Math.sin(a)-u,y-d*Math.cos(a)-v)>r))
   const {turns}=push(path,free)
   assert.ok(Math.max(...turns.map(Math.abs))<.09)
   worst=Math.max(worst,swings(turns));total+=swings(turns);frames+=turns.length
 }
 assert.ok(worst<=2&&total/frames<.0002,'vaivén: peor recorrido '+worst+', total '+total+' en '+frames+' cuadros')
})

const errand='Llevando abono a la casa'
test('quien se detiene a almorzar sin entregar conserva la carretilla a su lado',()=>{
 const c=carriers(),at=(action,done,tick)=>{c.read('C1',action,done,tick);return c.state('C1',tick)}
 assert.equal(at(errand,false,10),'empuja')
 assert.equal(c.item('C1'),'abono')
 assert.equal(at('Almorzando',true,11),'parada')
 assert.equal(at('Descansando',true,12),'parada')
 assert.equal(at(errand,false,13),'empuja')
 // Al llegar la descarga: ya no hay nada que dejar parado.
 assert.equal(at(errand,true,14),'empuja')
 assert.equal(at('Descansando',true,15),null)
 // Otra ocupación, subirse a una moto, mucho tiempo o un salto atrás no inventan una carretilla.
 at(errand,false,20)
 assert.equal(at('Barriendo',true,21),null)
 at(errand,false,22)
 assert.equal(at(null,false,23),null)
 at(errand,false,30)
 assert.equal(at('Descansando',true,61),null)
 at(errand,false,70)
 assert.equal(at('Descansando',true,5),null)
 assert.equal(c.size,0)
})

test('la carretilla sigue el minuto que se dibuja y no el de la última entrega',()=>{
 const c=carriers()
 c.read('C1',errand,false,10)
 assert.equal(c.state('C1',8.4),null,'todavía va hacia la tienda')
 assert.equal(c.state('C1',10),'empuja')
 c.read('C1',errand,false,12)
 c.read('C1','Descansando',true,13)
 assert.equal(c.state('C1',11.2),'empuja','el cuerpo aún no llega a donde descansó')
 assert.equal(c.state('C1',12),'parada')
 c.read('C1',errand,true,14)
 c.read('C1','Conversando',true,15)
 assert.equal(c.state('C1',13.5),'empuja','no se borra a mitad de la calle')
 assert.equal(c.state('C1',14.1),null)
})
