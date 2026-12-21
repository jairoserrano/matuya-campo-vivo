import assert from 'node:assert/strict'
import test from 'node:test'
import {register} from 'node:module'
import {laneOptions} from '../../web/surcos.js'

register('../../ops/agricultura/three.mjs',import.meta.url)
const T=await import('three')
const {workRows,planting,inside}=await import('../../web/plantas.js')
const points=(xy,x=0,y=0)=>xy.map(([u,v])=>new T.Vector2(x+u,y+v))
const shape=[[-2,-1.85],[1.85,-1.85],[2,1.85],[-1.9,1.85]]
const kinds=['rice','corn','yam','beans','banana']

test('cada tramo coincide con la siembra densa y permanece en el radio del ancla',()=>{
 const pts=points(shape,-30.8,2.8)
 for(const crop of kinds){
   const bed=workRows(crop,pts,265)
   const field=planting(crop,pts,265,true)
   for(const [dx,dy] of [[0,0],[.43,-.4],[-.43,.4],[-.43,-.4],[.43,.4]]){
     const ax=-30.8+dx,ay=2.8+dy
     for(const r of [.55,.72,.85]){
       const lanes=laneOptions(bed,[],3,ax,ay,r,265)
       assert.ok(lanes.length>0&&lanes.length<=5,crop)
       let last=-1
       for(const {x,y,y0,y1,side,gap,phase} of lanes){
         assert.equal(y,ay)
         assert.equal(phase,3)
         assert.equal(Math.abs(side),1)
         assert.ok(y0<=y&&y<=y1&&y1-y0>=.18)
         assert.ok(Math.abs(x-ax)>=last)
         last=Math.abs(x-ax)
         assert.ok(gap>.06)
         for(const u of [y0,y,y1]){
           assert.ok(Math.hypot(x-ax,u-ay)<=r+1e-6)
           assert.ok(inside(x,u,bed.inner,.13))
         }
         let nearest=Infinity
         for(let i=0;i<field.matrix.length;i+=16){
           const d=field.matrix[i+12]-x
           assert.ok(Math.abs(d)>=gap-1e-6,crop+' pisa el tallo')
           if(Math.sign(d)===side)nearest=Math.min(nearest,Math.hypot(d,field.matrix[i+13]-y))
         }
         assert.ok(nearest<.6,crop+' mira fuera de la hilera')
       }
     }
   }
 }
})

test('la preparación de un arrozal ya ofrece tramos con el terreno desnudo',()=>{
 const bed=workRows('rice',points(shape),265)
 const steps=laneOptions(bed,[],-1,0,0,.72,265)
 assert.ok(steps.length>=3)
 assert.ok(steps.every(s=>s.phase===-1&&s.y0<-.5&&s.y1>.5))
 assert.deepEqual(steps.map(s=>s.x),laneOptions(bed,[],0,0,0,.72,265).map(s=>s.x))
})

test('los límites interiores, los talleres y sus puestos recortan también la aproximación',()=>{
 const pts=points(shape)
 const shop={x:1,y:-1,workX:0,workY:-1,halfWidth:.62,halfDepth:.50}
 const bed=workRows('corn',pts,7,[shop])
 assert.deepEqual(laneOptions(bed,[shop],3,1,-1,.72,7),[])
 assert.deepEqual(laneOptions(bed,[shop],3,0,-1,.72,7),[])
 const lanes=laneOptions(bed,[shop],3,0,0,.85,7)
 assert.ok(lanes.length)
 for(const s of lanes)for(let i=0;i<=24;i++){
   const y=s.y0+(s.y1-s.y0)*i/24
   for(const x of [0,s.x/2,s.x]){
     assert.ok(Math.abs(x-shop.x)>.75||Math.abs(y-shop.y)>.63)
     assert.ok(Math.abs(x-shop.workX)>.48||Math.abs(y-shop.workY)>.45)
   }
 }
})

test('una concavidad intermedia corta el recorrido aunque quepan sus dos extremos',()=>{
 const pts=points([[-2,-2],[2,-2],[2,.4],[-.8,.4],[-.8,.5],[2,.5],[2,2],[-2,2]])
 const bed=workRows('yam',pts,1)
 const steps=laneOptions(bed,[],3,0,0,.85,1)
 assert.ok(steps.length)
 for(const s of steps){
   assert.ok(s.y1<.4)
   for(let i=0;i<=24;i++)assert.ok(inside(s.x,s.y0+(s.y1-s.y0)*i/24,bed.inner,.13))
 }
})
