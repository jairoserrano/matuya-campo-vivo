import {cycleScale,observer} from '../../web/medidas.js'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {collisionWorld,parkingError} from '../../web/colisiones.js'
import {walkingSpace,outdoorFurniture,availableCounters,counter,serves} from '../../web/paso-libre.js'
import {separation} from '../../web/separacion.js'
import {sample,trace,advance} from '../../web/marchas.js'

function check(world,path){
 for(let i=1;i<path.length;i++){
   const [a,x,y]=path[i-1],[b,u,v]=path[i]
   assert.ok(a<b)
   assert.equal(world.crossing(x,y,u,v),'')
   for(let j=0;j<=100;j++)assert.equal(world.blocked(x+(u-x)*j/100,y+(v-y)*j/100),'')
 }
}
function actor(uid,x,y){
 const position={x,y,set(x,y){this.x=x;this.y=y}}
 return {person:{uid},root:{position,rotation:{z:0},scale:{x:1,z:1}}}
}
// Tras un bloqueo, cada cuadro pendiente debe alcanzar al menos un vértice
// seguro. Llegar directamente al final podría ocultar un cruce de pared.
function finishLate(w,m,now){
 const limit=m.path.length-1
 const {position:p}=m.root
 for(let i=0;m.path&&i<limit;i++){
   const {x,y}=p
   advance(m,now+16*i)
   assert.equal(w.crossing(x,y,p.x,p.y),'')
   assert.equal(w.blocked(p.x,p.y),'')
 }
 assert.equal(m.path,null)
}

test('el barrido comprueba postes finos, esquinas y paredes giradas',()=>{
 const w=collisionWorld()
 w.piece('Farol',.03,-.3,.032,.032,0,2.1,0,true)
 w.piece('Banco',1,1.5,.87,.15,0,.63,Math.PI/4)
 w.piece('Toldo',-1,1,1,1,1.5,1.62)
 assert.equal(w.crossing(-2,-.3,2,-.3),'Farol')
 assert.equal(w.crossing(-2,1.5,2,1.5),'Banco')
 assert.equal(w.crossing(-1,0,-1,1.2),'')
 assert.equal(w.crossing(1.68,2,2.1,2),'Banco')
 assert.equal(w.crossing(3,-1,3,2),'')
})
test('bordea un árbol sin mover las muestras válidas ni el reloj',()=>{
 const w=collisionWorld(),space=walkingSpace(w)
 w.piece('Árbol',0,0,.12,.12,0,1.6,0,true)
 const path=[[12,-.5,0]]
 assert.ok(space.append(path,[13,.5,0]))
 assert.ok(path.length>2)
 assert.deepEqual(path[0],[12,-.5,0])
 assert.deepEqual(path.at(-1),[13,.5,0])
 check(w,path)
})
test('las bahías reservadas conservan sus centros y los vehículos en marcha no las borran',()=>{
 const w=collisionWorld(),space=walkingSpace(w),revision=w.revision
 const rows=[{kind:'Moto',x:0,y:0,bay:0},{kind:'Bicicleta',x:3,y:1,bay:null},
   {kind:'Moto',x:7,y:4}]
 const original=structuredClone(rows)
 const [fixed,free]=w.parking(rows)
 assert.deepEqual(rows,original)
 assert.deepEqual([fixed.x,fixed.y],[0,0])
 assert.equal(w.vehicleAt(3,1),'')
 assert.ok(Math.hypot(free.x-3,free.y-1)<=.431)
 assert.equal(w.vehicleAt(free.x,free.y),'Bicicleta estacionada')
 w.vehicles([{x:5,y:5,angle:0,name:'Bus'}])
 assert.equal(w.vehicleAt(5,5),'Bus')
 w.vehicles([])
 assert.equal(w.vehicleAt(5,5),'')
 assert.equal(w.vehicleAt(0,0),'Moto estacionada')
 assert.equal(w.vehicleAt(7,4),'Moto estacionada')
 assert.equal(w.revision,revision)
 const path=[[1,-1,0]]
 assert.ok(space.append(path,[2,1,0]))
 assert.ok(path.length>2)
 check(w.routes,path)
 w.parking([])
 assert.equal(w.vehicleAt(0,0),'')
 const direct=[[2,1,0]]
 assert.ok(space.append(direct,[3,-1,0]))
 assert.deepEqual(direct,[[2,1,0],[3,-1,0]])
})
test('estacionar evita incrustar una rueda o el apoyo en los escalones',()=>{
 for(const kind of ['Bicicleta','Moto'])for(const turn of [false,true]){
   const p={kind,x:0,y:0,bay:0},before=structuredClone(p)
   const curb={height:(x,y)=>(turn?y:x)>.006?.048:0}
   const steps={height:(x,y)=>Math.min(.16,Math.max(0,.04*Math.ceil((turn?x:y)/.106)))}
   for(const floor of [curb,steps]){
     assert.ok(parkingError(floor,0,0,turn,kind)>.01)
     const w=collisionWorld(null,[],floor),[bike]=w.parking([p])
     assert.ok(Math.hypot(bike.x,bike.y)<=1.3)
     assert.equal(parkingError(floor,bike.x,bike.y,bike.turn,kind),0)
     assert.equal(w.vehicleAt(bike.x,bike.y),kind+' estacionada')
     assert.deepEqual(p,before)
   }
 }
})
test('una pendiente continua permite estacionar sin perder la plaza',()=>{
 const floor={height:(x,y)=>.06*y}
 const w=collisionWorld(null,[],floor),[bike]=w.parking([{kind:'Moto',x:0,y:0,bay:0}])
 assert.deepEqual([bike.x,bike.y,bike.turn],[0,0,false])
})
test('un vehículo sin plaza no cierra el único paso entre dos fachadas',()=>{
 const w=collisionWorld()
 for(const sign of [-1,1])w.piece('Pared',sign*1.35,0,.95,.69,0,2)
 const [bike]=w.parking([{kind:'Moto',x:0,y:0,bay:null}])
 assert.ok(Math.hypot(bike.x,bike.y)<=1.3)
 assert.equal(w.vehicleAt(bike.x,bike.y),'Moto estacionada')
 assert.equal(w.routes.crossing(0,-1.5,0,1.5),'')
})
test('una posición antigua desplazada por el bus conserva la esquina de la casa',()=>{
 const w=collisionWorld(),space=walkingSpace(w),m=actor('R1',-1,0)
 w.piece('Casa',0,0,.22,.42,0,2)
 sample({tick:0},0,space)
 trace(m,m.person,-1,0)
 const steps=Array.from({length:20},(_,i)=>[i+1,{R1:[1,0]}])
 sample({tick:20,steps},840,space)
 trace(m,m.person,1,0)
 assert.ok(m.path)
 check(w,m.path)
 finishLate(w,m,1800)
 assert.deepEqual([m.root.position.x,m.root.position.y],[1,0])
})
test('una persona que cede el paso continúa desde el punto visible',()=>{
 const w=collisionWorld(),nav=walkingSpace(w),m=actor('R1',0,0)
 sample({tick:100},0,nav)
 trace(m,m.person,0,0)
 m.drawX=m.shiftX=-.7
 m.drawY=m.shiftY=.4
 sample({tick:101,steps:[[101,{R1:[.5,0]}]]},300,nav)
 trace(m,m.person,.5,0)
 assert.deepEqual(m.path[0],[100,-.7,.4])
 assert.deepEqual([m.shiftX,m.shiftY],[0,0])
 advance(m,630)
 assert.deepEqual([m.root.position.x,m.root.position.y],[.5,0])
})
test('cercas, obras y puestos actualizan el espacio libre incluso al ocultarse',()=>{
 const w=collisionWorld(),nav=walkingSpace(w)
 const fence={count:1,userData:{},instanceMatrix:{array:[2,0,0,0,0,.06,0,0,0,0,.8,0,0,0,.4,1]}}
 for(const enabled of [true,false,true,false]){
   w.fence(0,fence,enabled)
   assert.equal(!!w.crossing(0,-1,0,1),enabled)
   assert.equal(nav.point(2,0,0)[2]===0,!enabled)
 }
 w.sites([{x:0,y:0}])
 assert.equal(w.blocked(0,0),'Vivienda libre')
 const point=nav.point(1,0,0)
 assert.equal(w.blocked(point[1],point[2]),'')
 w.sites([])
 w.displays([{x:0,y:.1,name:'Tienda',a:.82,b:.32,top:1}])
 assert.equal(w.blocked(0,0),'Tienda')
 w.displays([])
 assert.deepEqual(nav.point(3,0,0),[3,0,0])
})
test('no abre un atajo por una pared que exceda la búsqueda local',()=>{
 const w=collisionWorld()
 w.piece('Muro',0,0,.08,10,0,1)
 const path=[[5,-1,0]]
 assert.equal(walkingSpace(w).append(path,[6,1,0]),false)
 assert.deepEqual(path,[[5,-1,0]])
})
test('la búsqueda fina pasa por un callejón sin tocar las fachadas',()=>{
 const w=collisionWorld()
 w.piece('Pared oeste',-.84,0,.50,1.5,0,1.2)
 w.piece('Pared este',.89,0,.50,1.5,0,1.2)
 w.piece('Tronco',-.25,.41,.095,.095,0,2,0,true)
 const nav=walkingSpace(w),path=[[1,0,0]]
 assert.ok(nav.append(path,nav.point(2,0,.5)))
 check(w,path)
})
test('un lote con un punto dentro de una casa conserva los datos originales',()=>{
 const w=collisionWorld(),nav=walkingSpace(w)
 w.piece('Casa',0,0,.31,.25,0,1.25)
 const m=actor('C1',-1,0)
 sample({tick:0},0,nav)
 trace(m,m.person,-1,0)
 const steps=[[1,{C1:[0,0]}],[2,{C1:[1,0]}]]
 const original=structuredClone(steps)
 sample({tick:2,steps},500,nav)
 trace(m,m.person,1,0)
 assert.ok(m.path)
 check(w,m.path)
 for(let t=500;t<=1100;t+=10){
   advance(m,t)
   const {x,y}=m.root.position
   assert.equal(w.blocked(x,y),'')
 }
 assert.deepEqual(steps,original)
 assert.equal(m.root.position.x,1)
 assert.equal(m.root.position.y,0)
})
test('separa dos peatones y un vehículo sin tocar sus coordenadas de origen',()=>{
 const w=collisionWorld(),s=separation(w)
 const a=actor('C1',0,0),b=actor('R3',0,.01),c=actor('C7',3,0)
 w.vehicles([{name:'Bus',x:3,y:0,angle:.4,a:1.48,b:.56}])
 s.begin()
 for(const m of [a,b,c])s.place(m,16)
 const q=b.root.position,p=c.root.position
 assert.ok(Math.hypot(q.x,q.y)>=.42)
 assert.equal(w.vehicleAt(p.x,p.y),'')
 assert.deepEqual(a.person,{uid:'C1'})
 assert.deepEqual(c.person,{uid:'C7'})
})
test('una fila de puestos mantiene al visitante del lado desde el que llegó',()=>{
 const w=collisionWorld(),nav=walkingSpace(w)
 w.piece('Mostrador',0,0,3.6,.48,0,.8)
 const left=[0,-.48,.8]
 const end=nav.point(1,0,-.03,left)
 assert.ok(end[2]>.48+observer.radius)
 assert.equal(w.crossing(left[1],left[2],end[1],end[2]),'')
 const lower=nav.point(1,0,-.03,[0,-.4,-.8])
 assert.ok(lower[2]< -(.48+observer.radius))
 assert.deepEqual(nav.point(1,0,-1,left),[1,0,-1])
})

test('instalar un puesto conserva la marcha donde queda paso y revisa los giros pendientes',()=>{
 const w=collisionWorld(),nav=walkingSpace(w)
 const m=actor('C4',0,0)
 sample({tick:0},0,nav)
 trace(m,m.person,0,0)
 sample({tick:2,steps:[[1,{C4:[.5,0]}]]},400,nav)
 trace(m,m.person,1,0)
 advance(m,510)
 w.displays([{name:'Mesa',x:.5,y:-.18,a:.05,b:.05,top:.87}])
 sample({tick:3},560,nav)
 trace(m,m.person,1.5,0)
 assert.ok(m.path)
 assert.ok(Math.abs(m.path[0][1]-.25)<1e-9)
 check(w,m.path)
 finishLate(w,m,2000)
 assert.equal(m.root.position.x,1.5)
 assert.equal(m.root.position.y,0)
})

test('el patio exterior enlaza con una salida cercana de la misma casa, sin atravesarla',()=>{
 const w=collisionWorld(),space=walkingSpace(w)
 w.piece('Vivienda',0,0,.88,.98,0,1.7)
 const outside={uid:'C1',home:1,action:'Caminando'}
 const garden={...outside,action:'En la huerta',indoors:true}
 const m=actor('C1',.54,-1.16)
 sample({tick:72},0,space)
 trace(m,garden,.54,-1.16,true)
 const steps=[[73,{}],[74,{}],[75,{}],[76,{C1:[-1.5,-1]}]]
 sample({tick:76,steps},450,space)
 trace(m,outside,-1.5,-1)
 assert.ok(m.path)
 check(w,m.path)
 finishLate(w,m,1000)
 assert.equal(m.root.position.x,-1.5)
 assert.equal(m.root.position.y,-1)
 sample({tick:78,steps:[[77,{}],[78,{}]]},1100,space)
 trace(m,garden,.54,-1.16,true)
 check(w,m.path)
 sample({tick:81,steps:[[79,{}],[80,{}]]},1600,space)
 trace(m,{...outside,home:2},.7,-1.4)
 assert.equal(m.path,null)
})

test('en un cambio de cuadro se conserva la esquina que protege al peatón',()=>{
 const w=collisionWorld(),space=walkingSpace(w)
 w.piece('Banco',0,0,.16,.24,0,.9)
 const m=actor('R1',-.6,0)
 sample({tick:0},0,space)
 trace(m,m.person,-.6,0)
 sample({tick:1},200,space)
 trace(m,m.person,.6,0)
 assert.ok(m.path)
 let x=-.6,y=0
 for(let now=200;now<600;now+=41){
   advance(m,now)
   const p=m.root.position
   assert.equal(w.crossing(x,y,p.x,p.y),'')
   x=p.x;y=p.y
 }
 assert.equal(x,.6)
 assert.equal(y,0)
})

test('R88 bordea la carga de La Vega tras perder un cuadro de 226 ms',()=>{
 // Semilla 678, paso 1192. Con el radio actual ya cabe entre la
 // caja y la recta original. Repetir a escala la misma esquina bloqueada.
 const original=collisionWorld()
 original.piece('La Vega',13.34,.24,.16,.18,.125,.435)
 assert.equal(original.crossing(13.33643,-.491785,12.963045,.015307),'')
 const ratio=observer.radius/.215
 const point=(x,y)=>[13.34+(x-13.34)*ratio,.24+(y-.24)*ratio]
 const start=point(13.33643,-.491785),end=point(12.963045,.015307)
 for(const delay of [226,480,1200]){
   const w=collisionWorld(),space=walkingSpace(w)
   w.piece('La Vega',13.34,.24,.16*ratio,.18*ratio,.125,.435)
   assert.equal(w.crossing(...start,...end),'La Vega')
   assert.equal(w.blocked(...start),'')
   assert.equal(w.blocked(...end),'')
   const m=actor('R88',...start)
   sample({tick:1191},0,space)
   trace(m,m.person,...start)
   sample({tick:1192},200,space)
   trace(m,m.person,...end)
   advance(m,200)
   finishLate(w,m,200+delay)
   assert.deepEqual([m.root.position.x,m.root.position.y],end)
 }
})

test('la apertura de una tienda familiar no desplaza al familiar de su patio',()=>{
 const w=collisionWorld()
 const state={homes:[{id:31,x:-2,y:-19}],village:{tasks:{}},lab:{flags:{infrastructure:true}}}
 w.displays(outdoorFurniture(state))
 const revision=w.revision
 assert.equal(w.blocked(-2.5,-20),'')
 state.homes[0].store={id:4,good:'oil'}
 w.displays(outdoorFurniture(state))
 assert.equal(w.revision,revision)
 assert.equal(w.blocked(-2.5,-20),'')
 state.homes[0].buildPlan={minutes:2,target:10}
 w.displays(outdoorFurniture(state))
 assert.equal(w.blocked(-.86,-19),'Andamio')
})

test('tras apartarse de otra persona, un cuadro lento conserva el lado accesible del muro',()=>{
 const w=collisionWorld(),s=separation(w)
 w.piece('Mercado',0,0,.75,.16,0,.9)
 const m=actor('C1',1.35,-.4)
 m.drawX=-1.3;m.drawY=.26
 m.shiftX=-.17;m.shiftY=.66
 const first=[m.drawX,m.drawY]
 assert.equal(w.crossing(...first,1.35,-.4),'Mercado')
 for(let i=0;i<28;i++){
   s.begin()
   const from=[m.drawX,m.drawY]
   m.root.position.set(1.35,-.4)
   s.place(m,66)
   assert.equal(w.crossing(...from,m.drawX,m.drawY),'')
   assert.equal(w.blocked(m.drawX,m.drawY),'')
 }
 assert.equal(m.drawX,1.35)
 assert.equal(m.drawY,-.4)
})

test('una persona que cedió el paso recupera un giro lejano sin atravesar el muro',()=>{
 const w=collisionWorld(),s=separation(w)
 w.piece('Pared',0,0,.12,2.3,0,1)
 const m=actor('C1',1.7,0)
 m.packet={space:walkingSpace(w)}
 m.drawX=-1.15;m.drawY=0;m.shiftX=-.2;m.shiftY=0
 for(let i=0;i<100;i++){
   const from=[m.drawX,m.drawY]
   m.root.position.set(1.7,0)
   s.begin();s.place(m,16)
   assert.equal(w.crossing(...from,m.drawX,m.drawY),'')
   assert.ok(Math.hypot(m.drawX-from[0],m.drawY-from[1])<=.481)
 }
 assert.equal(m.drawX,1.7)
 assert.equal(m.drawY,0)
})

test('ante una barrera sin salida, espera y reintenta solo al cambiar el entorno',()=>{
 const w=collisionWorld(),s=separation(w),space=walkingSpace(w)
 const wall={name:'Muro',x:0,y:0,a:.12,b:30,top:1}
 w.displays([wall])
 const m=actor('C1',1.7,0)
 let searches=0
 m.packet={space:{append(...args){searches++;return space.append(...args)}}}
 m.drawX=-1.15;m.drawY=0;m.shiftX=-.2;m.shiftY=0
 function step(){
   m.root.position.set(1.7,0)
   s.begin();s.place(m,16)
 }
 for(let i=0;i<10;i++)step()
 assert.equal(searches,1)
 assert.equal(m.drawX,-1.15)
 assert.equal(m.drawY,0)
 w.displays([{...wall,b:2.3}])
 for(let i=0;i<100;i++)step()
 assert.ok(searches>1)
 assert.equal(m.drawX,1.7)
 assert.equal(m.drawY,0)
})

test('un vehículo se aparta y el peatón vuelve a su posición sin invadir la pared',()=>{
 const w=collisionWorld(),s=separation(w)
 w.piece('Fachada',0,1.3,3,.3,0,2)
 const m=actor('R4',0,0)
 for(let i=-25;i<60;i++){
   const old=[m.drawX??0,m.drawY??0]
   w.vehicles([{name:'Camión',x:i*.11,y:.05,a:.94,b:.44,angle:0}])
   m.root.position.set(0,0)
   s.begin()
   s.place(m,16)
   assert.equal(w.vehicleAt(m.drawX,m.drawY),'')
   assert.equal(w.crossing(...old,m.drawX,m.drawY),'')
 }
 assert.equal(m.drawX,0)
 assert.equal(m.drawY,0)
})

test('una persona detrás de la tienda H2 no debe capturar la mirada',()=>{
 const w=collisionWorld()
 w.piece('Vivienda H2',-23,-2,.89,.60,0,1.73)
 const eye={x:-22.479,y:-3.66,z:1.03}
 const target={x:-22.5,y:0,z:.63}
 assert.equal(w.occluded(eye,target),true)
 assert.equal(w.occluded(target,eye),true)
 assert.equal(w.occluded(eye,{x:-23,y:-2,z:.65},'Vivienda H2'),false)
 assert.equal(w.occluded(eye,{x:-22.5,y:-3,z:.63}),false)
 assert.equal(w.occluded({x:-22,y:-3,z:1},{x:-22,y:0,z:1}),false)
})

test('la mirada pasa sobre un banco y bajo el alero, y comprueba la altura al saltar',()=>{
 const w=collisionWorld()
 w.piece('Banco',0,0,1,.2,0,.64,Math.PI/4)
 w.piece('Techo',0,0,1,.6,1.25,1.45)
 w.piece('Poste',.86,.33,.06,.06,0,2,0,true)
 const view=(x,z)=>w.occluded({x,y:-3,z},{x,y:3,z})
 assert.equal(view(0,.52),true)
 assert.equal(view(0,1.03),false)
 assert.equal(view(0,1.35),true)
 assert.equal(view(.86,1),true)
 assert.equal(view(.94,1),false)
 assert.equal(w.occluded({x:0,y:0,z:100},{x:0,y:0,z:.91}),true)
 assert.equal(w.occluded({x:0,y:-1.5,z:1.76},{x:0,y:1,z:.80}),true)
 assert.equal(w.occluded({x:0,y:-1.5,z:5},{x:0,y:2,z:.80}),false)
 w.vehicles([{name:'Camión',x:0,y:1.2,angle:.18}])
 assert.equal(view(0,1.03),true)
 w.vehicles([])
 assert.equal(view(0,1.03),false)
})

test('un paquete completo aún en curso conserva el origen, los 32 pasos y el giro',()=>{
 const w=collisionWorld(),nav=walkingSpace(w)
 w.piece('Templo',0,0,1,1,0,2)
 const m=actor('C1',-4,-4)
 sample({tick:0,paused:true},0,nav)
 trace(m,m.person,-4,-4)
 sample({tick:0},1,nav)
 trace(m,m.person,-4,-4)
 const steps=Array.from({length:32},(_,i)=>[i+1,{C1:[Math.min(4,(i+1)/2-4),Math.max(-4,(i-15)/2-4)]}])
 sample({tick:32,steps},1300,nav)
 trace(m,m.person,4,4)
 assert.equal(m.path.length,33)
 // Otra lectura llega antes de que se haya consumido el primer tramo.
 sample({tick:36,steps:[[33,{C1:[4,4]}],[34,{C1:[4,4]}],[35,{C1:[4,4]}]]},1450,nav)
 trace(m,m.person,4,4)
 assert.equal(m.path.length,37)
 assert.deepEqual(m.path[0],[0,-4,-4])
 check(w,m.path)
 finishLate(w,m,4200)
 assert.equal(m.root.position.x,4)
 assert.equal(m.root.position.y,4)
})

test('una salida al otro lado del mismo patio admite el rodeo de la fachada',()=>{
 const w=collisionWorld(),nav=walkingSpace(w),m=actor('C1',-10.46,14.84)
 w.piece('Vivienda',-11.5,15,.86,.52,0,2)
 const person={uid:'C1',home:5}
 sample({tick:0},0,nav)
 trace(m,{...person,action:'En la huerta',indoors:true},-10.46,14.84,true)
 sample({tick:2,steps:[[1,{}],[2,{C1:[-13,14.5]}]]},600,nav)
 trace(m,person,-13,14.5)
 assert.ok(m.path)
 check(w,m.path)
 finishLate(w,m,2000)
 assert.equal(m.root.position.x,-13)
})

test('la llegada a un accidente conserva la esquina anterior y la espera en la calle',()=>{
 const w=collisionWorld(),space=walkingSpace(w)
 w.piece('Pared',.73,.63,.16,.16,0,1.7)
 const m=actor('C2',0,0)
 sample({tick:5},0,space)
 trace(m,m.person,0,0)
 const person={uid:'C2',action:'Esperando auxilio',waitingSince:7}
 const steps=[[6,{C2:[0,.5]}],[7,{C2:[1.5,2]}],[8,{}],[9,{}]]
 sample({tick:9,steps},470,space)
 trace(m,person,1.5,2)
 assert.ok(m.path)
 assert.equal(m.absent,false)
 check(w,m.path)
 finishLate(w,m,1800)
 assert.equal(m.root.position.y,2)
})

test('una parada descentrada a la entrada del callejón deja paso por un lateral',()=>{
 const w=collisionWorld()
 w.piece('Fachada oeste',-1.165,2,1,2,0,1.5)
 w.piece('Fachada este',2,2,1,2,0,1.5)
 const row={x:0,y:-.15,kind:'Bicicleta',bay:null}
 assert.equal(w.blocked(row.x,row.y),'')
 const [bike]=w.parking([row])
 assert.ok(Math.hypot(bike.x-row.x,bike.y-row.y)<=1.3)
 assert.equal(w.vehicleAt(bike.x,bike.y),'Bicicleta estacionada')
 assert.equal(w.routes.crossing(.67,-1,.67,2),'')
})

test('el manillar puede girar en un paso estrecho sin que la bicicleta salte a la salida',()=>{
 const w=collisionWorld(),s=separation(w)
 const bike=cycleScale('Bicicleta')
 for(const sign of [-1,1])w.piece('Pared',0,sign*(1+.57*bike),1.03,1,0,2)
 const m=actor('C1',1.4,0)
 m.person.riding='Bicicleta'
 m.root.scale.y=1
 m.lastX=m.drawX=m.lastY=m.drawY=0
 m.bearing=Math.PI/4
 assert.ok(w.ridingSpace(0,0,Math.SQRT1_2,Math.SQRT1_2,bike))
 assert.ok(!w.ridingSpace(.98,0,1,0,bike))
 s.begin()
 s.place(m,16)
 assert.ok(m.drawX>0&&Math.hypot(m.drawX,m.drawY)<1)
 assert.equal(m.bearing,m.root.rotation.z)
 assert.equal(m.bike.cos,Math.cos(m.bearing))
 assert.equal(m.bike.sin,Math.sin(m.bearing))
 assert.ok(w.ridingSpace(m.drawX,m.drawY,m.bike.cos,m.bike.sin,bike))
 assert.equal(w.crossing(0,0,m.drawX,m.drawY),'')
})

test('al llenarse un paso dos peatones se acomodan sin saltar ni mover a quien espera auxilio',()=>{
 for(const waiting of [false,true]){
   const w=collisionWorld(),s=separation(w),floor={height:(x,y)=>x*.02+y*.01}
   for(const sign of [-1,1])w.piece('Grada',1,sign*.72,2,.5,0,1)
   w.piece('Fondo',-.07,0,.5,1,0,1)
   const first=actor('C1',.9,0),second=actor('C2',1.57,0),last=actor('R3',2.1,0)
   if(waiting)first.person.waitingSince=0
   first.drawX=first.lastX=1.08
   first.drawY=first.lastY=0
   last.drawX=last.lastX=.65
   last.drawY=last.lastY=0
   const data=structuredClone([first.person,second.person,last.person])
   s.begin()
   for(const m of [first,second,last])s.place(m,16,floor)
   if(waiting)assert.equal(first.drawX,.9)
   else{
     assert.ok(Math.hypot(last.drawX-.65,last.drawY)<1)
     assert.ok(first.drawX>1&&first.drawX-.9<=.24)
     assert.equal(first.shiftX,first.drawX-.9)
     assert.equal(first.root.position.z,floor.height(first.drawX,first.drawY))
     assert.equal(first.root.position.x,first.drawX)
     assert.equal(w.crossing(1.08,0,first.drawX,first.drawY),'')
   }
   for(const [i,m] of [first,second,last].entries()){
     assert.equal(w.blocked(m.drawX,m.drawY),'')
     assert.deepEqual(m.person,data[i])
     for(const n of [first,second,last])if(n!==m)
       assert.ok(Math.hypot(m.drawX-n.drawX,m.drawY-n.drawY)>=.42)
   }
 }
})

test('el café espera a que el pasillo esté libre y aparece delante de los cuatro turnos',()=>{
 const place={key:'cafe',x:-5,y:0,staff:1}
 const w={night:{places:[place]}},shape=counter(place)
 const roots=[{userData:{},position:{...shape}}]
 const waiting=availableCounters(w,roots)
 assert.equal(outdoorFurniture(w,waiting).length,0)
 roots[0].position.y=-.5
 const visitor=availableCounters(w,roots,shape,waiting)
 assert.equal(outdoorFurniture(w,visitor).length,0)
 const ready=availableCounters(w,roots,null,visitor)
 const world=collisionWorld()
 world.displays(outdoorFurniture(w,ready))
 for(let i=0;i<4;i++){
   const x=place.x-2+.5*i
   assert.equal(world.blocked(x,-.5),'')
   assert.equal(world.blocked(x,shape.y),'Puesto nocturno')
   assert.equal(world.blocked(x,-1.16),'')
 }
 place.staff=0
 const closed=availableCounters(w,roots,null,ready)
 assert.equal(outdoorFurniture(w,closed).length,0)
})

test('la bici de la esquina no cierra el eje de la calle de H16 y H18',()=>{
 const w=collisionWorld(62)
 w.piece('Vivienda H16',-17,-19,1.045,.65,0,1.25)
 w.piece('Vivienda H18',-14,-19,.972,.65,0,1.25)
 const [b]=w.parking([{kind:'Bicicleta',x:-16,y:-20,bay:null}])
 assert.ok(b&&Math.hypot(b.x+16,b.y+20)<=1.3)
 assert.equal(w.routes.crossing(-15.5,-20,-15.5,-18.5),'')
})
test('en línea recta la moto no acumula demora a 15 Hz',()=>{
 const s=separation(collisionWorld())
 const m=actor('C214',0,0)
 m.person.riding='Moto'
 m.packet={frameMs:1000/15,lag:0}
 for(let i=0;i<=7;i++){
   s.begin()
   const start=m.root.position.y
   m.root.position.y=-1.22*i
   s.place(m,1000/15)
   assert.ok(Math.abs(m.root.position.y-start)<=1.55)
   assert.ok(Math.abs(m.root.position.y+1.22*i)<.001)
 }
})

test('el personal de ronda nunca crea un puesto en la plaza ni en el archivo',()=>{
 for(const key of ['ronda','relevo']){
   assert.equal(serves({key,staff:3}),false)
   assert.equal(serves({key,staff:3},new Set(['plaza'])),false)
 }
 assert.ok(serves({key:'cafe',staff:2}))
 assert.ok(serves({key:'mercado',staff:1},new Set()))
})

test('dos entregas consecutivas de 32 minutos conservan el rodeo de la escuela',()=>{
 const w=collisionWorld(),nav=walkingSpace(w),m=actor('R11',-8,-8)
 w.piece('Escuela',0,0,2,2,0,2)
 sample({tick:0,paused:true},0,nav)
 trace(m,m.person,-8,-8)
 sample({tick:0},1,nav)
 trace(m,m.person,-8,-8)
 for(const first of [0,32]){
   const steps=Array.from({length:32},(_,i)=>{
     const t=first+i+1
     return [t,{R11:[Math.min(8,t*.5-8),Math.max(-8,(t-32)*.5-8)]}]
   })
   sample({tick:first+32,speed:48,steps},first?1290:650,nav)
   trace(m,m.person,...steps.at(-1)[1].R11)
 }
 assert.equal(m.path.length,65)
 assert.deepEqual(m.path[32],[32,8,-8])
 check(w,m.path)
 finishLate(w,m,4000)
 assert.equal(m.root.position.x,8)
 assert.equal(m.root.position.y,8)
})

test('cuando una parcela cercada tapa el destino lejano, retoma la marcha sin saltar la cerca',()=>{
 const w=collisionWorld(),nav=walkingSpace(w),space=separation(w)
 // Una esquina que exige alejarse primero del destino.
 w.piece('Lado',0,1.8,2,.04,0,1)
 w.piece('Extremo',1.96,1,.04,.82,0,1)
 const m=actor('C268',0,0),p=m.root.position
 m.packet={space:nav,fast:true}
 m.drawX=0;m.drawY=0;m.lastX=0;m.lastY=41
 m.shiftX=0;m.shiftY=-41
 for(let i=0;i<190;i++){
   const x=m.drawX,y=m.drawY
   p.set(0,41)
   space.begin()
   space.place(m,16.7)
   assert.equal(w.crossing(x,y,p.x,p.y),'')
   assert.ok(Math.hypot(x-p.x,y-p.y)<=1)
 }
 assert.ok(Math.hypot(p.x,p.y-41)<.05)
})
