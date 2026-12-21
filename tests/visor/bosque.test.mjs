import test from 'node:test'
import assert from 'node:assert/strict'
import {register} from 'node:module'

register('../../ops/agricultura/three.mjs',import.meta.url)
const T=await import('three')
const {bank,riverSection,rushes}=await import('../../web/ribera.js')
const {palmCrown,forestStem,sawnLog,understory,forestFloor,crown}=await import('../../web/arbolado.js')
const {horizon}=await import('../../web/horizonte.js')

function check(g,budget){
 const {position,normal}=g.attributes
 assert.ok(g.index.count/3<=budget)
 for(const attr of Object.values(g.attributes)){
   assert.equal(attr.count,position.count)
   assert.ok(attr.array.every(Number.isFinite))
 }
 const points=[new T.Vector3(),new T.Vector3(),new T.Vector3()]
 for(let i=0;i<g.index.count;i+=3){
   const [a,b,c]=points.map((p,j)=>p.fromBufferAttribute(position,g.index.getX(i+j)))
   assert.ok(b.sub(a).cross(c.sub(a)).length()>1e-9)
 }
 for(let i=0;i<normal.count;i++)assert.ok(Math.abs(points[0].fromBufferAttribute(normal,i).length()-1)<1e-5)
}

const extent=62
const channel=x=>-extent+3.1+.55*Math.cos(x*.31)+.36*Math.sin(x*.72)
test('las orillas mantienen el eje, se unen en los cuatro tramos y continúan fuera del campo',()=>{
 for(let x=-extent;x<=extent;x+=.025)for(const side of [-1,1]){
   const {edge,water}=bank(x,side,extent)
   assert.ok(.93<water&&water+.06<edge&&edge<1.65)
 }
 const ends=[-217,-62,-31,0,31,62,217]
 let last
 for(let k=1;k<ends.length;k++){
   const steps=k===1||k===6?168:78
   const g=riverSection(channel,extent,ends[k-1],ends[k],steps)
   check(g,20*steps)
   const {position:p,uv}=g.attributes
   const width=p.count/(steps+1)
   if(last)for(const name of ['position','uv','color']){
     const attr=g.attributes[name],count=width*attr.itemSize
     assert.deepEqual(attr.array.slice(0,count),last.attributes[name].array.slice(-count))
   }
   for(let i=0;i<p.count;i++){
     assert.equal(uv.getX(i),p.getX(i))
     if(i%width)assert.ok(p.getY(i)>p.getY(i-1))
     if(!uv.getY(i))assert.ok(Math.abs(channel(p.getX(i))-p.getY(i))<1e-5)
     if(Math.abs(uv.getY(i))<=1)assert.ok(Math.abs(p.getZ(i)+.1)<1e-6)
   }
   last=g
 }
 for(const spikes of [true,false])check(rushes(spikes),120)
})

test('las doce frondas se arquean en la misma dirección con las dos geometrías',()=>{
 const far=palmCrown(false),near=palmCrown(true)
 check(far,48)
 check(near,288)
 for(const g of [near,far]){
   const {position:p,uv}=g.attributes
   for(let i=0;i<p.count;i++){
     assert.ok(Math.hypot(p.getX(i),p.getY(i))<1)
     assert.ok(uv.getX(i)>.5&&uv.getY(i)>.5)
   }
 }
 for(let i=0;i<12;i++)for(let j=0;j<3;j++)for(let k=0;k<2;k++){
   const a=i*6+j*2+k,b=i*21+j*9+k*2
   for(const key of ['position','normal','color','uv']){
     const u=far.attributes[key],v=near.attributes[key]
     assert.deepEqual(u.array.slice(a*u.itemSize,(a+1)*u.itemSize),v.array.slice(b*v.itemSize,(b+1)*v.itemSize))
   }
 }
 for(const level of [0,1,2]){
   const {uv}=crown(level).attributes
   for(let k=0;k<uv.count;k++)assert.ok(uv.getX(k)<.5||uv.getY(k)<.5)
 }
})

test('la corteza, las cicatrices de palma y las testas usan espacios independientes',()=>{
 const log=sawnLog()
 check(log,40)
 for(const fine of [true,false]){
   const tree=forestStem(fine),palm=forestStem(fine,true)
   check(tree,fine?96:10)
   check(palm,fine?70:10)
   check(understory(fine),fine?36:6)
   check(forestFloor(fine),fine?62:12)
   for(const g of [log,tree,palm]){
     const {uv,normal}=g.attributes
     for(let k=0;k<uv.count;k++){
       const u=uv.getX(k)
       if(g===palm)assert.ok(.5<u&&u<.75)
       else if(g===log&&Math.abs(normal.getY(k))>.9)assert.ok(.75<u&&u<1)
       else assert.ok(0<u&&u<.5)
     }
   }
 }
})

test('las raíces exteriores apoyan sobre la triangulación y una parcela abierta queda libre',()=>{
 const geometry=new T.PlaneGeometry(124,124,160,160)
 const count=geometry.attributes.position.count
 geometry.setAttribute('color',new T.Float32BufferAttribute(new Float32Array(count*3).fill(.6),3))
 const ground=new T.Mesh(geometry,new T.MeshStandardMaterial({vertexColors:true}))
 const lot={x:58.8,y:30.8,home:12,cut:1,stage:'abierto'}
 const felled=(x,y)=>Math.abs(x-lot.x)<=2.8&&Math.abs(y-lot.y)<=2.8
 const land={ground,channel,edge:56,lots:[lot],felled}
 const solids=[]
 const group=horizon(new T.Scene(),land,{solid:(...v)=>solids.push(v)})
 assert.deepEqual(solids,[])
 assert.equal(group.getObjectByName('Tala y secado'),undefined)
 const hills=group.children[0]
 const cast=new T.Raycaster(new T.Vector3(),new T.Vector3(0,0,-1))
 const pose=new T.Matrix4()
 let checked=0
 for(const name of ['Fustes','Estípites','Fondo del monte','Sotobosque']){
   const mesh=group.getObjectByName(name)
   assert.ok(mesh.count)
   for(let i=0;i<mesh.count;i++){
     mesh.getMatrixAt(i,pose)
     const [x,y,z]=new T.Vector3().setFromMatrixPosition(pose).toArray()
     assert.ok(!felled(x,y))
     if(i%31||Math.max(Math.abs(x),Math.abs(y))<=extent)continue
     cast.ray.origin.set(x,y,42)
     const hit=cast.intersectObject(hills)[0]
     assert.ok(hit)
     const size=new T.Vector3().setFromMatrixScale(pose)
     const root=name==='Sotobosque'?z+.23*size.z:z-size.y/2+.05
     assert.ok(Math.abs(root-hit.point.z)<.00002)
     checked++
   }
 }
 assert.ok(checked>75)
})
