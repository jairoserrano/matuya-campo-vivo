import {test} from 'node:test'
import assert from 'node:assert/strict'
import {footing,trailSurface} from '../../web/suelo.js'

test('apoya los pies en el nivel más alto sin prolongar el suelo más allá del borde',()=>{
 const floor=footing()
 floor.tile(0,0,12,1,-.072,Math.PI/2)
 floor.tile(-1,0,4,3,.0545)
 floor.tile(-1,1,1,1,.19)
 assert.equal(floor.height(4,3),-.128)
 assert.ok(Math.abs(floor.height(0,4)+.07)<1e-9)
 assert.equal(floor.height(0,0),.0565)
 assert.equal(floor.height(-1,1),.192)
 floor.plot({min:{x:-2,y:-6},max:{x:2,y:-3}},(x,y)=>x+y> -5)
 assert.equal(floor.height(0,-4),.002)
 assert.ok(Math.abs(floor.height(0,-5.5)+.07)<1e-9)
 const {points,uv,triangles}=trailSurface([[-2,-4,2,-4,6]],floor.height)
 assert.ok(points.length&&uv.length===points.length*2/3)
 assert.ok(triangles.length&&triangles.every(i=>i>=0&&i<points.length/3))
 for(let i=0;i<points.length;i+=3){
   const z=floor.height(points[i],points[i+1])
   assert.ok(Math.abs(z-points[i+2]-.001)<1e-9)
 }
 assert.equal(floor.height(.5,-4),.002)
})

test('una pista elevada enlaza con la tierra en las caras y las esquinas, sin traza sobre el césped',()=>{
 const f=footing()
 f.tile(-13,-16,15,15,-.081)
 f.tile(-13,-16,5.75,3.25,-.035)
 f.ramp(-13,-16,5.75,3.25,-.035,.28)
 for(let i=0;i<=100;i++){
   const u=i/100,d=.28*u
   for(const [x,y] of [[-13+2.875+d,-16],[-13,-16-1.625-d],[-13-2.875-d,-16+1.625+d]]){
     assert.ok(Math.abs(f.height(x,y)-(-.033-.046*u))<1e-8)
   }
 }
 const paths=[[-19,-16,-7,-16,12],[-15,-20,-12,-12,20]]
 const {points,triangles}=trailSurface(paths,f.height,f.trailGaps)
 assert.ok(triangles.length>0)
 for(const n of triangles){
   assert.ok(Math.abs(points[n*3]+13)>=3.155||Math.abs(points[n*3+1]+16)>=1.905)
 }
 assert.equal(trailSurface([[-14,-16,-12,-16,4]],f.height,f.trailGaps).triangles.length,0)
})
