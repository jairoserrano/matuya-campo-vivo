import test from 'node:test'
import assert from 'node:assert/strict'
import {register} from 'node:module'

register('../../ops/agricultura/three.mjs',import.meta.url)
const T=await import('three')
const {football,radius,ballMotion}=await import('../../web/balon.js')
const {metresPerUnit,flightTime,units}=await import('../../web/medidas.js')
const {practice}=await import('../../web/recreo.js')
const {interval,contactHeight,jugglingFoot}=await import('../../web/dominadas.js')
const {character,appearance}=await import('../../web/personajes.js')

function participant(uid,x,y,action='En la cancha'){
 const root=new T.Group()
 root.position.set(x,y,0)
 root.scale.setScalar(.5)
 return {root,person:{uid,action,age:18},look:{n:0}}
}

test('un balón por cancha, estable al girar y al cambiar el orden de las personas',()=>{
 const a=participant('C1',-13.25,-16),b=participant('C2',-12.75,-16)
 const child=participant('C3',-14,-16,'Juego compartido')
 const group={games:[b,a,child],occupied:()=>false},play=practice(group)
 assert.equal(play(100),a)
 assert.deepEqual([a.watch,b.watch,child.watch],[false,true,true])
 group.games.reverse()
 a.root.visible=false
 assert.equal(play(116),a)
 const heading=b.root.rotation.z
 assert.equal(play(116),a)
 assert.equal(b.root.rotation.z,heading)
 a.person.riding='Moto'
 assert.equal(play(132),b)
 b.moving=true
 assert.equal(play(148),b)
 assert.equal(b.watch,false)
 group.occupied=()=>true
 assert.equal(play(152),null)
 assert.equal(b.watch,true)
 group.games.length=0
 assert.equal(play(164),null)
})

test('no se patea fuera de las líneas ni si falta espacio, ni se vuela cometa bajo techo',()=>{
 const corner=participant('C9',-15.60,-17.43)
 const child=participant('C12',1,2,'Explorando')
 const group={games:[corner,child],occupied:()=>false}
 const play=practice(group,{blocked:()=>false,occluded:()=>true})
 assert.equal(play(100),corner)
 assert.ok(Math.sin(corner.ballAngle)>0&&Math.cos(corner.ballAngle)<0)
 assert.ok(child.watch)
 group.occupied=()=>true
 assert.equal(play(116),null)
 group.occupied=()=>false
 corner.root.position.x=-15.9
 assert.equal(play(132),null)
})

test('las 32 piezas comparten costuras y las caras apuntan hacia afuera',()=>{
 const g=football()
 assert.equal(football(),g)
 const circumference=2*Math.PI*metresPerUnit*radius
 assert.ok(circumference>=.68&&circumference<=.70)
 const p=g.attributes.position
 const edge=new Map()
 const key=i=>[p.getX(i),p.getY(i),p.getZ(i)].map(k=>k.toFixed(5)).join(',')
 let white=0,black=0,faces=0
 for(let i=0;i<p.count;i++){
   const r=new T.Vector3().fromBufferAttribute(p,i).length()
   assert.ok(r>=.98399&&r<=1.00001)
   if(r<.985)edge.set(key(i),(edge.get(key(i))||0)+1)
 }
 for(let i=0;i<g.index.count;i+=3){
   const [a,b,c]=[0,1,2].map(j=>new T.Vector3().fromBufferAttribute(p,g.index.array[i+j]))
   assert.ok(b.sub(a).cross(c.sub(a)).dot(a)>1e-8)
 }
 for(let i=0;i<p.count;){
   if(g.attributes.color.getX(i)>.5){white++;i+=55}
   else{black++;i+=46}
   faces++
 }
 assert.deepEqual([faces,white,black],[32,20,12])
 // Noventa costuras subdivididas en tres, más sesenta esquinas triples.
 assert.equal([...edge.values()].filter(n=>n===2).length,180)
 assert.equal([...edge.values()].filter(n=>n===3).length,60)
})

test('el tamaño y el vuelo se conservan al iniciar, frenar y reanudar la marcha',()=>{
 for(const h of [.24,.46,.53,.64]){
   const root=new T.Group(),props=new T.Group(),ball=new T.Mesh(football())
   root.scale.set(.82*h,.98*h,h)
   props.add(ball);root.add(props)
   const run=ballMotion(),floor={height:()=>.02}
   root.position.z=.02
   const duration=1000*flightTime(units(.35))
   let peak=0
   for(let i=0;i<=60;i++){
     run(props,root,null,duration*i/60,false,0,floor)
     const v=ball.getWorldScale(new T.Vector3())
     assert.ok(v.toArray().every(q=>Math.abs(q-radius)<1e-7))
     peak=Math.max(peak,props.position.z*h-radius-contactHeight*h)
   }
   assert.ok(Math.abs(peak-units(.35))<1e-7)
   for(let i=61;i<=420;i++){
     const t=i/60,moving=i<139||i>255
     if(moving)root.position.y-=units(.76)*duration/60000
     const before=ball.quaternion.clone()
     run(props,root,null,duration*t,moving,0,floor)
     const expected=4*(t%1)*(1-t%1)*units(.35)
     assert.ok(Math.abs(props.position.z*h-radius-contactHeight*h-expected)<1e-7)
     assert.ok(before.angleTo(ball.quaternion)<.066)
     const p=props.position.clone()
     run(props,root,null,duration*t,false,0,floor)
     assert.ok(props.position.equals(p),'la pausa movió la pelota')
   }
 }
})

test('en cada vuelo hay un apoyo y la suela plantada compensa el avance',()=>{
 for(const stride of [0,.02,.11,.174]){
   for(let i=0;i<1000;i++){
     const t=i/1000,u=(t+.5)%1
     const planted=[t,u].filter(v=>v>=.18&&v<=.72)
     assert.ok(planted.length)
     for(const v of planted){
       const {y,z,pitch}=jugglingFoot({},v,stride)
       assert.equal(z,.043)
       assert.equal(pitch,0)
       assert.ok(Math.abs(y-4*stride*(v-.45))<1e-8)
     }
   }
 }
})

// Medir los triángulos reales, incluidas las botas y la pierna. Comprobar
// sólo el centro del tobillo no detecta un cruce con la espinilla.
const tri=new T.Triangle(),near=new T.Vector3(),center=new T.Vector3()
function clearance(leg){
 let min=Infinity,ground=Infinity
 leg.traverseVisible(mesh=>{
   const g=mesh.geometry
   if(!g)return
   const p=g.attributes.position,idx=g.index
   const vertex=(v,i)=>v.fromBufferAttribute(p,idx?idx.getX(i):i).applyMatrix4(mesh.matrixWorld)
   for(let i=0;i<(idx||p).count;i+=3){
     vertex(tri.a,i);vertex(tri.b,i+1);vertex(tri.c,i+2)
     min=Math.min(min,tri.closestPointToPoint(center,near).distanceToSquared(center))
     ground=Math.min(ground,tri.a.z,tri.b.z,tri.c.z)
   }
 })
 return {gap:(Math.sqrt(min)-radius)*metresPerUnit,ground:ground*metresPerUnit}
}

test('dominadas con ambos pies en niños y adultos, con botas y zapatos, en detalle medio y alto',()=>{
 const floor={height:()=>0}
 for(const [age,uid] of [[5,'R62'],[7,'R6'],[13,'C1'],[39,'C4'],[28,'C12'],[69,'C7']]){
   const f={uid,age,sex:'M'},n=appearance(f).n,span=interval(n)
   for(const medium of [false,true])for(const speed of [0,.71,1.52]){
     const a=character(f,true,true,false,medium),count=32
     a.root.rotation.z=.49
     for(let i=-count;i<=count*2;i++){
       const seconds=(Math.ceil(n*.013)*2+8-n*.026+i/count)*span
       a.root.position.set(0,-units(speed*seconds),0).applyQuaternion(a.root.quaternion)
       a.animate(seconds*1000,!!speed,false,false,false,null,'Juego compartido',seconds*5,+!!speed,0,floor)
       if(i<0)continue
       a.root.updateMatrixWorld()
       a.root.getObjectByName('pelota').children[0].getWorldPosition(center)
       const feet=a.legs.map(clearance)
       const label=[uid,medium,speed,i].join('/')
       assert.ok(Math.abs(Math.min(...feet.map(k=>k.ground)))<.0005,'apoyo '+label)
       assert.ok(feet.every(k=>k.gap>-.001),'intersección '+label)
       if(i%count===0){
         const k=i/count%2
         assert.ok(feet[k].gap<.003,'contacto '+label)
         assert.ok(feet[1-k].gap>.025,'pie contrario '+label)
       }
     }
   }
 }
})
