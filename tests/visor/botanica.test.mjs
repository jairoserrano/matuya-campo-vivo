import assert from 'node:assert/strict'
import test from 'node:test'
import {register} from 'node:module'

register('../../ops/agricultura/three.mjs',import.meta.url)
const T=await import('three')
const {planting,foliage}=await import('../../web/plantas.js')
const species=['banana','corn','rice','beans','yam','cassava']
const square=[[-2,-2],[2,-2],[2,2],[-2,2]].map(p=>new T.Vector2(...p))

test('las mallas de las seis especies no contienen caras nulas ni normales vacías',()=>{
 const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3()
 for(const crop of species)for(let level=0;level<=3;level++)for(let stage=0;stage<4;stage++){
   const g=foliage(crop,level,stage)
   const {position,normal}=g.attributes,faces=g.index.array
   for(let j=0;j<faces.length;j+=3){
     a.fromBufferAttribute(position,faces[j])
     b.fromBufferAttribute(position,faces[j+1]).sub(a)
     c.fromBufferAttribute(position,faces[j+2]).sub(a)
     assert.ok(b.cross(c).lengthSq()>1e-20,g.name+' cara '+(j/3))
   }
   for(let i=0;i<normal.count;i++)assert.ok(a.fromBufferAttribute(normal,i).lengthSq()>.99,g.name)
 }
})

function checkPassage(field,front,name){
 const {matrix}=field
 // En esta parcela el portón está en (0,-2) y el puesto en (0,.5).
 for(let i=0;i<matrix.length;i+=16){
   const x=matrix[i+12],y=matrix[i+13]
   assert.ok(y>.5||Math.abs(x)>.21,'portón '+name)
   assert.ok(x*front<0||x*front>.94||Math.abs(y-.5)>.29,'frente '+name)
 }
}

test('el acceso desde el portón al taller permanece libre en ambas orientaciones',()=>{
 for(const crop of species)for(const front of [-1,1]){
   const b={x:-front,y:.5,halfWidth:.62,halfDepth:.5,workX:0,workY:.5}
   for(const sparse of [false,true]){
     const field=planting(crop,square,87,true,[b],sparse)
     assert.ok(field.count>0,crop)
     checkPassage(field,front,crop)
     if(field.verge)checkPassage(field.verge,front,crop)
     if(field.guides)checkPassage(field.guides,front,crop)
   }
 }
})

test('un taller fuera del predio conserva íntegra la siembra',()=>{
 const b={x:8,y:1,workX:7,workY:1}
 for(const crop of species){
   const ref=planting(crop,square,24,true)
   const next=planting(crop,square,24,true,[b])
   assert.deepEqual(next.matrix,ref.matrix)
   assert.deepEqual(next.verge.matrix,ref.verge.matrix)
 }
})

test('la mazorca alterna entre ambos lados del surco sin variar al repetir',()=>{
 const field=planting('corn',square,13,true)
 const angle=field.matrix.filter((_,i)=>i%16===0)
 assert.ok(angle.some(t=>t<0)&&angle.some(t=>t>0))
 assert.deepEqual(field.matrix,planting('corn',square,13,true).matrix)
})
