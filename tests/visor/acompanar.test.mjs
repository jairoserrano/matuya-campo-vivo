import {test} from 'node:test'
import assert from 'node:assert/strict'
import {companion} from '../../web/acompanar.js'

// Lo mínimo de un vector de Three para no cargar la biblioteca entera.
class V{
 constructor(x=0,y=0,z=0){this.set(x,y,z)}
 set(x,y,z){this.x=x;this.y=y;this.z=z;return this}
 clone(){return new V(this.x,this.y,this.z)}
 copy(v){return this.set(v.x,v.y,v.z)}
 add(v){return this.set(this.x+v.x,this.y+v.y,this.z+v.z)}
 sub(v){return this.set(this.x-v.x,this.y-v.y,this.z-v.z)}
 multiplyScalar(k){return this.set(this.x*k,this.y*k,this.z*k)}
 divideScalar(k){return this.multiplyScalar(1/k)}
 addScaledVector(v,k){return this.set(this.x+v.x*k,this.y+v.y*k,this.z+v.z*k)}
 length(){return Math.hypot(this.x,this.y,this.z)}
 setLength(n){return this.multiplyScalar(n/this.length())}
}
const gap=(a,b)=>a.clone().sub(b).length()
function scene(eye,at=new V()){
 const cam={position:eye},controls={target:at}
 return {cam,controls,chase:companion(controls,()=>cam)}
}
const someone=(x,y)=>({position:new V(x,y,0),scale:{z:.6}})

test('desde lejos llega sin tirones y se queda con quien camina',()=>{
 const {cam,controls,chase}=scene(new V(3,-40,60)),who=someone(12,7)
 chase.follow(who,{now:0,distant:true})
 let before=cam.position.clone(),first=null
 for(let now=16;now<=3000;now+=16){
   who.position.x+=.004
   chase.frame(now)
   const step=gap(cam.position,before)
   first??=step/gap(before,controls.target)
   assert.ok(step<4,'salto de '+step)
   before=cam.position.clone()
 }
 assert.ok(first<.01,'arranca de golpe: '+first)
 assert.ok(gap(controls.target,who.position)<.4)
 const d=gap(cam.position,controls.target)
 assert.ok(d>2&&d<4,'distancia '+d)
 assert.ok(cam.position.z>1&&cam.position.z<2.4)
})

test('si ya estaba cerca conserva el ángulo y la distancia',()=>{
 const {cam,controls,chase}=scene(new V(2,-2,1.5)),offset=cam.position.clone()
 chase.follow(someone(1,.5),{now:0})
 for(let now=0;now<=1000;now+=16)chase.frame(now)
 assert.ok(gap(cam.position.clone().sub(controls.target),offset)<1e-9)
})

test('girar con la mano durante el vuelo manda sobre el acercamiento',()=>{
 const {cam,controls,chase}=scene(new V(0,-30,20)),who=someone(4,4)
 chase.follow(who,{now:0,distant:true})
 chase.frame(300);chase.yield()
 cam.position.copy(controls.target).add(new V(5,0,3))
 for(let now=316;now<=1200;now+=16)chase.frame(now)
 assert.ok(gap(cam.position.clone().sub(controls.target),new V(5,0,3))<1e-9)
 assert.ok(gap(controls.target,new V(4,4,.336))<1e-9)
})

test('pasar de la persona al bus no da un salto, y soltar la deja quieta',()=>{
 const {cam,controls,chase}=scene(new V(2,-2,1.5)),who=someone(0,0),bus=someone(3,1)
 chase.follow(who,{now:0});for(let now=0;now<=900;now+=16)chase.frame(now)
 const at=controls.target.clone()
 chase.follow(bus,{now:900});chase.frame(916)
 assert.ok(gap(controls.target,at)<.05)
 for(let now=932;now<=2000;now+=16){bus.position.x+=.05;chase.frame(now)}
 assert.ok(Math.abs(controls.target.x-bus.position.x)<1e-9)
 chase.stop();const eye=cam.position.clone();bus.position.x+=9
 assert.equal(chase.frame(2016),false)
 assert.ok(gap(cam.position,eye)<1e-9)
})
