import {observer,takeoff,fall,visitorSpeed} from './medidas.js'
import {mapTouch,walkStick} from './tactil.js'
import {gamepad} from './mando.js'
import {chair} from './sentarse.js'
import * as T from 'three'
const $=id=>document.getElementById(id)
const v=(...p)=>new T.Vector3(...p)
const clamp=T.MathUtils.clamp

// Una referencia común en el suelo. El modo a pie separa la mirada del desplazamiento.
export function navigation(plan,controls,canvas,change,cancel,world,physics,floor){
 const lens=new T.PerspectiveCamera(56,1,.032,650)
 lens.up.copy(plan.up)
 const t=controls.target,held=new Map(),pointers=new Map()
 const ground=(x,y)=>floor?.height(x,y)??0
 const blocked=(x,y,z,from,subject)=>physics.hit(x,y,ground(x,y)+z,from,subject,stature())
 const pan=controls.panSpeed,turn=controls.rotateSpeed
 let travel=1,look=1
 for(const id of ['invertTravel','invertLook']){
   const box=$(id),key='campo.'+id
   try{box.checked=localStorage.getItem(key)!=='off'}catch{}
   function apply(){
     const sign=box.checked?-1:1
     if(id==='invertTravel'){travel=sign;controls.panSpeed=pan*sign}
     else{look=sign;controls.rotateSpeed=turn*sign}
   }
   box.onchange=()=>{apply();try{localStorage.setItem(key,box.checked?'on':'off')}catch{}}
   apply()
 }
 const resetMap=mapTouch(canvas,plan,controls,cancel,zoom)
 const stick=walkStick($('stick'),move)
 // Dejar el botón derecho a OrbitControls para rotar de forma explícita.
 controls.mouseButtons.LEFT=-1
 controls.touches.ONE=controls.touches.TWO=-1
 canvas.addEventListener('pointerdown',e=>{
   const touch=e.pointerType==='touch'
   controls.panSpeed=pan*(touch?1:travel)
   controls.rotateSpeed=turn*(touch?.65:look)
 },true)
 const seat=chair(()=>matchMedia('(prefers-reduced-motion: reduce)').matches)
 let grounded=true,until=0,walking=false
 const indicator=$('contact'),crouch=$('crouch')
 let height=0,vz=0,running=false,sprint=false,phase=0,moved=false
 const fast=()=>running||sprint
 let low=false,bend=0,base=null,bob=0
 const lowering=()=>observer.bend*bend*bend*(3-2*bend)
 const eye=()=>observer.eye-lowering()
 // Durante el descenso solo cabe la parte que ya bajó. Al incorporarse
 // se reserva el volumen completo para no entrar bajo un alero a mitad.
 const stature=()=>observer.body-(low?lowering():0)
 function posture(value,instant=false){
   if(instant)bend=value?1:0
   if(low===value)return true
   if(!instant&&!value&&physics.hit(t.x,t.y,ground(t.x,t.y)+height)){
     indicator.textContent='Sin espacio para levantarte'
     indicator.hidden=false;until=performance.now()+1100
     return false
   }
   low=value
   crouch.setAttribute('aria-pressed',String(low))
   crouch.textContent=low?'Levantarse · C':'Agacharse · C'
   indicator.hidden=true
   return true
 }
 function toggle(){
   if(seat.active){rise();return}
   if(mode==='walk'&&grounded)posture(!low)
 }
 function jump(){
   if(seat.active){rise();return}
   if(mode==='walk'&&grounded&&posture(false)){vz=takeoff;grounded=false}
 }
 function land(){height=vz=bob=phase=0;grounded=true;base=null;moved=false}
 function free(){
   land()
   if(world.town&&!physics.accessible(t.x,t.y)){
     const edge=world.town.half-6
     t.x=clamp(t.x,-edge,edge);t.y=clamp(t.y,-edge,edge)
   }
   if(!blocked(t.x,t.y,0))return
   for(let r=.25;r<=7;r+=.25)for(let i=0;i<16;i++){
     const x=t.x+Math.sin(i*Math.PI/8)*r,y=t.y-Math.cos(i*Math.PI/8)*r
     if(!blocked(x,y,0)){t.set(x,y,0);return}
   }
 }
 // El visitante queda registrado delante de la banca: ahí se pone de pie al levantarse.
 function sit(place,leave){
   if(mode!=='walk'||seat.active||!grounded)return false
   cancel()
   seat.sit(place,lens.position.toArray(),yaw,pitch,leave)
   t.set(place.x,place.y,0);posture(false,true);land()
   return true
 }
 function rise(){
   if(!seat.down)return
   seat.rise();free()
 }
 $('jump').onclick=jump
 crouch.onclick=toggle
 window.addEventListener('keydown',e=>{
   if(mode!=='walk'||e.ctrlKey||e.altKey||e.metaKey||document.querySelector('dialog[open]')||e.target.isContentEditable||e.target.matches('input,select,textarea'))return
   if(e.key==='Shift')running=true
   if(e.code==='KeyC'){e.preventDefault();if(!e.repeat)toggle()}
   if(e.code==='Space'){e.preventDefault();if(!e.repeat)jump()}
 })
 window.addEventListener('keyup',e=>{if(e.key==='Shift')running=false})
 window.addEventListener('blur',()=>running=false)
 canvas.addEventListener('click',e=>{
   if(mode==='walk'&&e.pointerType!=='touch'&&matchMedia('(pointer:fine)').matches&&!document.pointerLockElement){
     canvas.focus({preventScroll:true})
     try{canvas.requestPointerLock?.()?.catch(()=>{})}catch{}
   }
 })
 document.addEventListener('mousemove',e=>{
   if(mode==='walk'&&document.pointerLockElement===canvas)rotate(e.movementX*.0024,-e.movementY*.0024)
 })
 let mode='plan',yaw=0,pitch=-.09
 function resize(){
   lens.aspect=canvas.clientWidth/Math.max(1,canvas.clientHeight)
   lens.updateProjectionMatrix()
 }
 function walk(seconds=0){
   // Los pies se apoyan en el suelo real. La mirada absorbe el borde de
   // una acera sin saltar de cota en un solo cuadro ni oscilar en reposo.
   const floorZ=ground(t.x,t.y)
   const ease=1-Math.exp(-seconds*21)
   if(base===null||Math.abs(floorZ-base)<.0001)base=floorZ
   else base+=clamp((floorZ-base)*ease,-.8*seconds,.8*seconds)
   const target=moved&&grounded?(low?.0025:.006)*Math.sin(phase):0
   bob+=ease*(target-bob)
   if(!target&&Math.abs(bob)<.0001)bob=0
   lens.position.copy(t);lens.position.z=base+eye()+height+bob
   if(seat.active){
     const p=seat.step(seconds,lens.position.toArray())
     lens.position.fromArray(p.eye);yaw+=p.yaw;pitch+=p.pitch
   }
   canvas.dataset.seated=String(seat.down)
   canvas.dataset.walk=[t.x,t.y,height].map(x=>x.toFixed(3)).join(',')
   lens.lookAt(lens.position.clone().add(v(Math.sin(yaw),Math.cos(yaw),Math.tan(pitch))))
 }
 function set(next){
   if(next===mode)return
   seat.drop();cancel();held.clear();pointers.clear();resetMap();stick.reset()
   const old=controls.object
   const forward=old.getWorldDirection(v())
   yaw=Math.atan2(forward.x,forward.y)
   const span=mode==='plan'?32/plan.zoom:mode==='walk'?10:old.position.distanceTo(t)
   mode=next
   const strategic=mode==='plan',foot=mode==='walk'
   $('cameraMode').value=next
   $('foot').hidden=!foot
   document.body.classList.toggle('walking',foot)
   if(document.pointerLockElement===canvas)document.exitPointerLock()
   if(foot){
     canvas.focus({preventScroll:true})
   }
   running=false;land();posture(false,true)
   $('pad').hidden=!$('showPad').checked
   controls.enabled=!foot
   controls.object=strategic?plan:lens
   controls.minDistance=strategic?0:1.15
   controls.maxDistance=strategic?Infinity:230
   controls.maxPolarAngle=strategic?1.18:1.52
   controls.minPolarAngle=.02
   controls.mouseButtons.LEFT=strategic?-1:T.MOUSE.ROTATE
   controls.mouseButtons.RIGHT=strategic?T.MOUSE.ROTATE:T.MOUSE.PAN
   controls.touches.ONE=strategic?-1:T.TOUCH.ROTATE
   controls.touches.TWO=strategic?-1:T.TOUCH.DOLLY_PAN
   lens.zoom=1;lens.fov=foot?72:56;resize()
   if(foot){
     pitch=-.09
     t.addScaledVector(v(Math.sin(yaw),Math.cos(yaw),0),-2.4)
     free();walk()
   }else{
     const dir=v(-Math.sin(yaw),-Math.cos(yaw),strategic?1.92:.64)
     controls.object.position.copy(t).add(dir.setLength(strategic?300:clamp(span,6,48)))
     if(strategic)plan.zoom=clamp(32/span,controls.minZoom,controls.maxZoom)
     controls.object.updateProjectionMatrix();controls.update()
   }
   controls.object.updateMatrixWorld()
   change(controls.object)
 }
 $('cameraMode').onchange=e=>set(e.target.value)
 $('showPad').checked=false
 $('showPad').onchange=()=>{$('pad').hidden=!$('showPad').checked}
 $('showPad').onchange()
 function zoom(factor){
   if(mode==='walk'){
     lens.fov=clamp(lens.fov/factor,35,90);resize()
   }else if(mode==='orbit'){
     lens.position.sub(t).multiplyScalar(1/factor).add(t);controls.update()
   }else{
     plan.zoom=clamp(plan.zoom*factor,controls.minZoom,controls.maxZoom)
     plan.updateProjectionMatrix();controls.update()
   }
 }
 function face(x,y,z,subject){
   if(mode!=='walk')return false
   seat.drop();cancel();land()
   canvas.focus({preventScroll:true})
   // Preferir la vista frontal con línea de visión libre en calles estrechas.
   for(const distance of [1.14,.94,.75,1.35])for(const i of [0,1,-1,2,-2,3,-3,4,-4,5,-5,6]){
     const angle=i*Math.PI/6,s=Math.sin(angle),c=Math.cos(angle)
     let clear=true
     for(let d=distance;d>.18;d-=.09){
       const px=x-s*d,py=y-c*d
       if(blocked(px,py,0,null,subject)){clear=false;break}
     }
     if(clear){
       yaw=angle;pitch=Math.atan2(z-eye()-ground(x-s*distance,y-c*distance),distance)
       t.set(x-s*distance,y-c*distance,0)
       walk();return true
     }
   }
   return false
 }
 function locate(x,y,span){
   if(mode==='plan')return false
   seat.drop();cancel()
   t.set(x,y,0)
   if(mode==='walk'){
     canvas.focus({preventScroll:true});yaw=0;pitch=-.09;t.y-=Math.min(5,span/2);free();walk()
   }else{
     lens.position.copy(t).add(v(-Math.sin(yaw),-Math.cos(yaw),.75).setLength(clamp(span,4,210)))
     controls.update()
   }
   return true
 }
 function rotate(a,b,sign=look){
   a*=sign;b*=sign
   if(mode==='walk'){yaw+=a;pitch=clamp(pitch+b,-1.37,1.37);return}
   const cam=controls.object,off=cam.position.clone().sub(t),r=off.length()
   const angle=Math.atan2(off.y,off.x)-a
   const tilt=clamp(Math.acos(off.z/r)+b,controls.minPolarAngle,controls.maxPolarAngle)
   cam.position.set(Math.cos(angle)*Math.sin(tilt),Math.sin(angle)*Math.sin(tilt),Math.cos(tilt)).multiplyScalar(r).add(t)
 }
 function move(dx,dy,seconds,sign=mode==='walk'?1:travel){
   if(seat.active){walking||=!!(dx||dy);return}
   const cam=controls.object
   const f=cam.getWorldDirection(v());f.z=0;f.normalize()
   const speed=visitorSpeed(low,fast())
   const velocity=mode==='walk'?speed:mode==='orbit'?Math.max(4,cam.position.distanceTo(t)*.6):18/plan.zoom
   const delta=f.clone().cross(cam.up).multiplyScalar(dx).addScaledVector(f,dy).normalize().multiplyScalar(seconds*velocity*sign)
   if(mode==='walk'){
     const x=t.x,y=t.y
     const obstacle=physics.move(t,delta.x,delta.y,height,stature(),ground)
     if(obstacle){
       indicator.textContent='Paso bloqueado · '+obstacle
       indicator.hidden=false;until=performance.now()+600
     }
     if(t.x!==x||t.y!==y){
       // Pasos más cortos y frecuentes al acelerar agachado.
       // Al rozar un obstáculo solo cuenta la distancia que se pudo avanzar.
       const secondsMoved=Math.hypot(t.x-x,t.y-y)/velocity
       phase+=secondsMoved*(low?(fast()?2.55:1.65):fast()?3:2)*2*Math.PI
       moved=true
     }
   }else{t.add(delta);cam.position.add(delta)}
 }
 const directions={w:[0,1],s:[0,-1],a:[-1,0],d:[1,0]}
 function command(key,seconds){
   if(directions[key])move(...directions[key],seconds,1)
   else rotate((key==='right'?1:key==='left'?-1:0)*seconds*1.7,(key==='up'?1:key==='down'?-1:0)*seconds,1)
 }
 for(const button of $('pad').querySelectorAll('button')){
   button.onpointerdown=e=>{
     e.preventDefault();cancel();button.setPointerCapture(e.pointerId)
     held.set(e.pointerId,button.dataset.move);command(button.dataset.move,.055)
   }
   button.onpointerup=button.onpointercancel=button.onlostpointercapture=e=>held.delete(e.pointerId)
   button.onclick=e=>{if(e.detail===0)command(button.dataset.move,.12)}
 }
 // Mando de juego. Lo que toca a la selección o a la visita lo atiende campo.js con el
 // aviso 'mando'; quien lo cancela ya usó el botón.
 const signal=name=>canvas.dispatchEvent(new CustomEvent('mando',{detail:name,cancelable:true}))
 const card=$('gamepadHelp')
 let cardUntil=0
 function show(value,time=Infinity){card.hidden=!value;cardUntil=performance.now()+time}
 $('gamepadClose').onclick=()=>show(false)
 const joystick=gamepad({
   rotate:(a,b)=>rotate(a,b,1),zoom,
   move:(dx,dy,seconds)=>move(dx,dy,seconds,1),
   sprint:value=>{sprint=value},
   awake(){document.body.classList.add('gamepad')},
   travel(){cancel();signal('mover')},
   look(){signal('mirar');if(mode!=='walk')controls.dispatchEvent({type:'start'})},
   main(){if(mode==='walk')jump();else signal('elegir')},
   use(){if(mode==='walk')$('use').click();else signal('elegir')},
   camera(){
     const modes=['plan','orbit','walk'],box=$('cameraMode')
     box.value=modes[(modes.indexOf(mode)+1)%modes.length]
     box.dispatchEvent(new Event('change',{bubbles:true}))
   },
   home(){$('map').click()},
   back(){
     const box=document.querySelector('dialog[open]')
     if(box)box.close()
     else if(!signal('atras'))return
     else if(mode==='walk')toggle()
     else document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))
   },
   help(){show(card.hidden)},
   hello(){show(true,9000)},
   bye(){show(false);document.body.classList.remove('gamepad')}
 })
 for(const type of ['pointerdown','pointermove','wheel'])
   window.addEventListener(type,()=>document.body.classList.remove('gamepad'),{capture:true,passive:true})
 function releaseTouch(){held.clear();pointers.clear();resetMap();stick.reset()}
 window.addEventListener('blur',releaseTouch)
 document.addEventListener('visibilitychange',releaseTouch)
 canvas.addEventListener('pointerdown',e=>{
   if(mode!=='walk'||document.pointerLockElement===canvas)return
   canvas.focus({preventScroll:true})
   canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,[e.clientX,e.clientY])
 })
 canvas.addEventListener('pointermove',e=>{
   const prev=pointers.get(e.pointerId)
   if(!prev||mode!=='walk'||document.pointerLockElement===canvas)return
   const dx=e.clientX-prev[0],dy=e.clientY-prev[1]
   if(pointers.size===1){
     if(e.pointerType==='touch'){
       const sensitivity=2.6/Math.max(420,canvas.clientWidth)
       rotate(dx*sensitivity,-dy*sensitivity,1)
     }else rotate(-dx*.005,dy*.005)
   }
   else{
     const [,other]=[...pointers].find(([id])=>id!==e.pointerId)
     const distance=(x,y)=>Math.max(8,Math.hypot(x-other[0],y-other[1]))
     zoom(distance(e.clientX,e.clientY)/distance(...prev))
   }
   pointers.set(e.pointerId,[e.clientX,e.clientY])
 })
 for(const type of ['pointercancel','pointerup','lostpointercapture'])canvas.addEventListener(type,e=>pointers.delete(e.pointerId))
 canvas.addEventListener('wheel',e=>{if(mode==='walk'){e.preventDefault();zoom(Math.exp(-e.deltaY*.001))}},{passive:false})
 function recover(){
   if(mode==='walk'&&blocked(t.x,t.y,height).startsWith('Cerca'))free()
 }
 function snapshot(){
   const c=controls.object
   return {mode,target:t.toArray(),position:c.position.toArray(),zoom:c.zoom,yaw,pitch,fov:lens.fov,crouched:low}
 }
 function restore(s){
   if(!s||!['plan','orbit','walk'].includes(s.mode)||
      ![s.target,s.position].every(a=>Array.isArray(a)&&a.length===3&&a.every(Number.isFinite))||
      ![s.zoom,s.yaw,s.pitch,s.fov].every(Number.isFinite))return
   seat.drop();set(s.mode)
   t.fromArray(s.target)
   if(mode==='walk'){
     yaw=s.yaw;pitch=s.pitch;lens.fov=clamp(s.fov,35,90)
     posture(s.crouched===true,true)
     resize();free();walk()
   }else{
     const c=controls.object
     c.position.fromArray(s.position)
     if(mode==='plan')c.zoom=clamp(s.zoom,controls.minZoom,controls.maxZoom)
     c.updateProjectionMatrix();controls.update()
   }
   controls.object.updateMatrixWorld()
 }
 return {set,sit,rise,seated:()=>seat.down,zoom,face,locate,resize,move,recover,snapshot,restore,frame(dt){
   joystick.frame(Math.min(.1,dt*.001))
   if(!card.hidden&&performance.now()>cardUntil)show(false)
   for(const key of held.values())command(key,dt/1000)
   if(mode==='walk'){
     if(performance.now()>until)indicator.hidden=true
     const seconds=Math.min(.1,dt*.001)
     stick.frame(seconds)
     if(seat.wants(walking))rise()
     walking=false
     bend=clamp(bend+(low?1:-1)*seconds/.28,0,1)
     const jump=fall(height,vz,seconds,ground(t.x,t.y),t.x,t.y,physics.vertical,stature())
     height=jump.height
     grounded=jump.grounded
     vz=jump.vz
     walk(seconds);moved=false
   }
   else controls.update()
 }}
}
