import assert from 'node:assert/strict'
import {register} from 'node:module'
import test from 'node:test'
import {sightline} from '../../web/marchas.js'
import {units} from '../../web/medidas.js'

register('../../ops/agricultura/three.mjs',import.meta.url)
const T=await import('three')
const {flagCloth,flagSites}=await import('../../web/astas.js')
const masts=flagSites(4.225,.12,.005)

test('la driza permanece fija y los pliegues conservan el largo de cada hilera',()=>{
 const {mesh,frame}=flagCloth(masts)
 const {position,pattern,normal}=mesh.geometry.attributes
 const count=position.count/masts.length
 const a=new T.Vector3(),b=new T.Vector3()
 const initial=position.array.slice(),sweep=[0,0]
 for(let i=0;i<=180;i++){
   frame(i/15)
   for(const [k,m] of masts.entries()){
     const {space}=m
     for(let p=k*count;p<(k+1)*count;p++){
       a.fromBufferAttribute(position,p)
       assert.ok(a.x>m.x+m.radius&&a.z>m.base+units(5.5))
       assert.ok(Math.abs(a.x-space.x)<space.a&&Math.abs(a.y-space.y)<space.b&&a.z<space.top)
       assert.ok(Math.abs(b.fromBufferAttribute(normal,p).length()-1)<1e-5)
       const u=pattern.getX(p),v=pattern.getY(p)
       if(u===0){
         assert.ok(a.distanceTo(b.set(m.tie,m.y,m.high-m.drop*v))<1e-6)
       }else{
         const length=m.width*(u-pattern.getX(p-1))
         assert.ok(Math.abs(a.distanceTo(b.fromBufferAttribute(position,p-1))-length)<3e-6)
       }
       if(u===1)sweep[k]=Math.max(sweep[k],a.distanceTo(b.fromArray(initial,3*p)))
     }
   }
 }
 assert.ok(sweep.every(d=>d>.1),'El borde libre se quedó rígido')
})

test('el reloj detenido, la repetición y la cámara fuera de cuadro respetan el paño',()=>{
 const {mesh,frame}=flagCloth(masts)
 const p=mesh.geometry.attributes.position
 frame(7)
 const version=p.version,pose=p.array.slice()
 frame(7)
 assert.equal(p.version,version)
 const camera=new T.PerspectiveCamera(62,1,.01,100)
 camera.lookAt(0,-1,0)
 camera.updateMatrixWorld()
 frame(9,camera)
 assert.equal(p.version,version)
 assert.equal(mesh.visible,false)
 camera.position.set(4.5,5,2.7)
 camera.lookAt(4.8,8.84,2.7)
 camera.updateMatrixWorld()
 frame(7,camera)
 assert.equal(mesh.visible,true)
 assert.equal(mesh.geometry.drawRange.count,mesh.geometry.index.count/2)
 assert.equal(p.version,version)
 frame(9)
 assert.notDeepEqual(p.array,pose)
 frame(7)
 assert.deepEqual(p.array,pose)
})

test('el seguimiento conserva el tricolor, la insignia escolar y la luz por ambas caras',()=>{
 const {mesh}=flagCloth(masts)
 const scene=new T.Scene()
 scene.add(mesh)
 const material=mesh.material,pattern=mesh.geometry.attributes.pattern
 assert.equal(material.side,T.DoubleSide)
 assert.equal(pattern.getZ(0),1)
 assert.equal(pattern.getZ(pattern.count-1),0)
 const depth=sightline(scene)
 const shader={...T.ShaderLib.standard,uniforms:{}}
 material.onBeforeCompile(shader)
 assert.equal(shader.uniforms.personDepth,depth)
 assert.match(shader.vertexShader,/stitch=pattern/)
 assert.match(shader.fragmentShader,/directionalLights\[0\]/)
 assert.match(shader.fragmentShader,/personDepth/)
})
