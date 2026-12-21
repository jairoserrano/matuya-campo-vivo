import assert from 'node:assert/strict'
import test from 'node:test'
import {register} from 'node:module'
import {collisionWorld} from '../../web/colisiones.js'
import {units} from '../../web/medidas.js'

register('../../ops/agricultura/three.mjs',import.meta.url)
const T=await import('three')
const {bouquet,flowerBed}=await import('../../web/jardines.js')
const {cutStone}=await import('../../web/cantera.js')
const {scaleDetail}=await import('../../web/escala.js')

test('las dos mallas conservan altura, silueta, tallos y caras válidas',()=>{
 const geometries=[bouquet(false),bouquet(true)]
 for(const g of geometries){
   const {position,normal,color}=g.attributes
   assert.equal(normal.count,position.count)
   assert.equal(color.count,position.count)
   g.computeBoundingBox()
   const {min,max}=g.boundingBox
   assert.ok(min.z<0&&max.z>.48&&max.z<.6)
   assert.ok(Math.max(...[min.x,min.y,max.x,max.y].map(Math.abs))<.53)
   for(let i=0;i<g.index.count;i+=3){
     const [a,b,c]=[0,1,2].map(j=>new T.Vector3().fromBufferAttribute(position,g.index.array[i+j]))
     assert.ok(b.sub(a).cross(c.sub(a)).length()>1e-8)
   }
   for(let i=0;i<normal.count;i++)assert.ok(Math.abs(new T.Vector3().fromBufferAttribute(normal,i).length()-1)<1e-6)
 }
 assert.ok(geometries[0].index.count/3<200&&geometries[1].index.count/3<1800)
})

test('ocho jardineras dejan libres caminos y bancos y conservan la secuencia del paisaje',()=>{
 const physics=collisionWorld(62),z=.105
 const beds=[],plants=[]
 let draws=0
 const craft={physics,fixture(){},shape(...args){plants.push(args)}}
 for(const x of [-5,5])for(const y of [-3.12,3.12]){
   for(const dx of [-1.71,1.71]){
     const u=x+dx,v=y+Math.sign(y)*.95
     beds.push(flowerBed(craft,()=>++draws/96,u,v,z,null))
     assert.equal(physics.hit(u,v,z),'Jardinera')
     assert.equal(physics.hit(u,v,z+units(.22)),'')
     assert.equal(physics.routes.crossing(u-1,v,u+1,v),'Jardinera')
     assert.equal(physics.routes.crossing(u,v-.5,u,v+.5),'Jardinera')
     for(const k of [-1,1]){
       assert.equal(physics.crossing(u+k*.75,v-.5,u+k*.75,v+.5),'')
       assert.equal(physics.crossing(u-.7,v+k*.35,u+.7,v+k*.35),'')
     }
   }
   assert.equal(physics.crossing(x,y,x,Math.sign(y)*4.95),'')
   assert.equal(physics.crossing(x-2.7,Math.sign(y)*4.95,x+2.7,Math.sign(y)*4.95),'')
 }
 assert.equal(draws,96)
 assert.equal(plants.length,48)
 // Cuatro paños por jardinera en el mismo lote de la fuente.
 for(const fine of [true,false]){
   const g=cutStone(fine,beds),bare=cutStone(fine)
   assert.equal(g.index.count-bare.index.count,beds.length*4*6)
   for(const attr of Object.values(g.attributes))assert.ok(attr.array.every(Number.isFinite))
 }
})

test('acercarse, regresar al plano y volver a pie no duplica las flores',()=>{
 const mesh=new T.InstancedMesh(bouquet(false),new T.MeshStandardMaterial(),1)
 mesh.nearGeometry=bouquet(true)
 mesh.setMatrixAt(0,new T.Matrix4().makeScale(.31,.31,.31))
 mesh.setColorAt(0,new T.Color(0xffffff))
 const scene=new T.Scene()
 scene.add(mesh)
 const sun=new T.DirectionalLight()
 sun.position.set(0,0,8)
 const show=scaleDetail({structures:[mesh],fronts:new Map(),closeups:[],land:{}},sun)
 const camera=new T.OrthographicCamera(-2,2,2,-2,.1,50)
 camera.position.z=4
 camera.updateMatrixWorld()
 for(const density of [8,25,125,8,150,25]){
   show({pixels:()=>density},camera)
   const active=scene.children.filter(o=>o.visible)
   assert.equal(active.length,1)
   assert.equal(active[0].geometry,density>40?mesh.nearGeometry:mesh.geometry)
 }
})
