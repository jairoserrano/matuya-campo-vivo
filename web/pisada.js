import {units,cycleScale,walkCycle,cycleSize as dim,passengerSeat as rear,hipOnBike} from './medidas.js'
import {jugglingFoot} from './dominadas.js'

const TAU=2*Math.PI
const thigh=.238,calf=.227,ankle=.043
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const resting=new Set(['Descansando','Recuperándose','Recuperándose de una caída','Descanso voluntario',
 'Pausa fisiológica','Siesta','Durmiendo','En reposo','Esperando auxilio','Esperando traslado','Inconsciente',
 'Trasladado al puesto de salud'])
export const atRest=action=>resting.has(action)

// Una vuelta representa dos apoyos. Se mide el avance en el suelo después
// de ceder el paso. A velocidades aceleradas se limita la cadencia visual.
export function pace(m,dt,paused){
 if(paused){m.strength??=0;return}
 const riding=m.person.riding
 const d=Math.hypot(m.vx||0,m.vy||0)
 const moving=dt>0&&d>.00004&&d<(riding&&m.packet?.fast?2.122:1.56)
 const length=walkCycle*m.root.scale.y*(m.person.gait==='Corriendo'?1.27:m.look?.elder?.76:1)
 const amount=moving?Math.min(1,1450*d/(dt*length)):0
 const weight=m.strength||0
 m.strength=weight+(amount-weight)*(1-Math.exp(-dt/(moving?48:88)))
 if(!moving)return
 if(riding){
   const roll=d/(dim.wheel*cycleScale(riding))
   m.roll=((m.roll||0)+roll)%TAU
   if(riding==='Bicicleta')m.crank=((m.crank||0)+Math.min(roll/2.35,dt*.016))%TAU
 }else{
   // Al andar despacio también se acorta el paso. Si se dividiera el
   // avance entre una zancada completa, la suela resbalaría sobre el piso.
   m.phase=((m.phase||0)+Math.min(d*TAU/(length*amount),dt*.014))%TAU
 }
}

// Cinemática inversa en el plano de la marcha. El tobillo es el objetivo de
// dos segmentos rígidos. La suela se mantiene horizontal durante el apoyo.
export function bendLeg(leg,knee,foot,hip,y,z,pitch=0){
 const h=hip-z
 const bend=Math.acos(clamp((h*h+y*y-thigh*thigh-calf*calf)/(2*thigh*calf),-1,1))
 const angle=Math.atan2(y,h)-Math.atan2(calf*Math.sin(bend),thigh+calf*Math.cos(bend))
 leg.position.z=hip
 leg.rotation.set(angle,0,0)
 knee.rotation.set(bend,0,0)
 foot.rotation.set(pitch-angle-bend,0,0)
}

// El mismo ciclo se usa en las figuras cercanas y en las del otro lado
// de la plaza. Cambiar de detalle no reinicia ni invierte la pisada.
export function ankleAt(out,t,stride,strength,running){
 if(t<.5||!strength){
   out.y=stride*(4*t-1)
   out.z=ankle
   out.pitch=0
   return out
 }
 // Al caminar, la transferencia del peso ocupa dos breves intervalos.
 // Se apoya la punta al despegar y el talón al aterrizar. Corregir la
 // altura por la forma de la suela evita enterrar la puntera al girar.
 const u=2*t-1,roll=running?0:.09
 const v=clamp((u-roll)/(1-2*roll),0,1)
 const pitch=strength*Math.sin(u*Math.PI)*(.18+.69*Math.cos(u*Math.PI))
 const c=Math.cos(pitch),s=Math.sin(pitch)
 const surface=s<0?ankle*c-.036*s:Math.max(ankle*c+.074*s,.042*c+.095*s,.038*c+.106*s)
 out.y=stride*(1+2*u-4*v*v*(3-2*v))+(s<0?.036:-.074)*(1-c)-ankle*s
 out.z=surface+(running?.132:.058)*strength*Math.sin(Math.PI*v)**2
 out.pitch=pitch
 return out
}

export function pelvisHeight(cycle,stride,running=false){
 // La pelvis baja justo antes del cambio de apoyo y sube al pasar sobre
 // el pie que soporta la carga, con velocidad continua en ambas cumbres.
 const turn=Math.cos(TAU*(cycle+(running?.018:.042)))
 const reach=running?.37+.77*turn*turn:.45+.99*turn*turn
 return ankle+Math.sqrt(.4643**2-reach*stride*stride)
}

// El pivote de los gestos es la pelvis. Mantenerla en el mismo punto al
// inclinar el torso impide que el pecho se separe de las piernas.
function pelvis(body,z){
 body.position.set(0,0,-.375*body.scale.z).applyQuaternion(body.quaternion)
 body.position.z+=z
}

// Triángulo de dos segmentos rígidos en 3D. El polo indica de qué lado
// se flexiona la articulación. Rodillas hacia delante, codos hacia abajo.
// Se reutilizan los vectores mientras esté activo el esqueleto cercano.
function joints(root){
 const vec=()=>root.position.clone()
 const axis=vec(),bend=vec(),end=vec(),down=vec().set(0,0,-1)
 const q=root.quaternion.clone()
 return (a,b,length,width,target,x,y,z)=>{
   const d=clamp(target.length(),Math.abs(length-width)+.0001,length+width)
   if(target.lengthSq()<1e-14)axis.copy(down)
   else axis.copy(target).normalize()
   bend.set(x,y,z)
   bend.addScaledVector(axis,-bend.dot(axis))
   if(bend.lengthSq()<1e-12){
     if(Math.abs(axis.z)<.8)bend.set(-axis.y,axis.x,0)
     else bend.set(0,-axis.z,axis.y)
   }
   bend.normalize()
   const along=(length*length-width*width+d*d)/(2*d)
   bend.multiplyScalar(Math.sqrt(Math.max(0,length*length-along*along))).addScaledVector(axis,along)
   end.copy(axis).multiplyScalar(d).sub(bend)
   a.quaternion.setFromUnitVectors(down,bend.normalize())
   q.setFromUnitVectors(down,end.normalize())
   b.quaternion.copy(a.quaternion).invert().multiply(q)
   return q
 }
}

// Las mezclas actúan sólo sobre articulaciones libres. Pies, herramientas,
// pasamanos y bastón conservan el contacto que resolvió la cinemática inversa.
function transition(head,arms,elbows,cane){
 const bones=[head,arms[0],arms[1],elbows[0],elbows[1]]
 const last=bones.map(b=>b.quaternion.clone())
 const from=last.map(q=>q.clone())
 let time,mode,start
 return (clock,current,holding)=>{
   const changed=mode!==current
   if(!clock||time==null||clock<time||clock-time>180||changed&&time===clock){
     start=null
   }else if(changed){
     start=time
     for(let i=0;i<bones.length;i++)from[i].copy(last[i])
   }
   if(start!=null&&clock-start>=220)start=null
   const u=start==null?1:(clock-start)/220
   const weight=1-u*u*(3-2*u)
   for(let i=0;i<bones.length;i++){
     const q=bones[i].quaternion
     if(weight&&(!i||!holding&&(i%2||!cane?.visible)))q.slerp(from[i],weight)
     last[i].copy(q)
   }
   mode=current
   time=clock
 }
}

export function fieldPose({root,body,head,legs,knees,feet,arms,elbows,elder,child,id,n,caneStick,usesHands}){
 const from=elder?.76:1
 const finish=transition(head,arms,elbows,caneStick)
 const restStep=.023*Math.sin(.9*n),restLean=.018*Math.cos(1.3*n)
 const breath=(elder?.00152:.00174)+.00015*(n%5)
 let previous,sitting=0
 const reach=joints(root),goal=root.position.clone(),inverse=root.quaternion.clone()
 function grasp(i,x,y,z,out=.86,back=-.205,down=-.77,forearm=.151){
   const arm=arms[i]
   goal.set(x,y,z).sub(body.position).applyQuaternion(inverse.copy(body.quaternion).invert())
   goal.divide(body.scale).sub(arm.position)
   // Llevar el codo por fuera de la caja torácica incluso si la mano
   // cruza la línea media. El polo también adelanta el antebrazo.
   reach(arm,elbows[i],.166,forearm,goal,i?out:-out,back,down)
 }
 // Cota máxima de la cadera que deja la mano al alcance de su apoyo.
 // Es la intersección entre la vertical y la esfera de alcance del hombro.
 function reachHeight(i,x,y,z){
   goal.copy(arms[i].position)
   goal.z-=.375
   goal.multiply(body.scale).applyQuaternion(body.quaternion)
   const radius=.315*Math.min(body.scale.x,body.scale.y,body.scale.z)
   const rise=Math.sqrt(Math.max(0,radius*radius-(x-goal.x)**2-(y-goal.y)**2))
   return z-goal.z+rise
 }
 function ride(i,hip,kind,crank,factor,passenger){
   const k=i?1:-1,pedals=kind==='Bicicleta'
   const x=pedals?dim.pedal:passenger?rear.peg:dim.peg
   const y=pedals?-k*dim.crank*Math.sin(crank):passenger?rear.pegY-rear.y:dim.pegY
   const z=pedals?dim.wheel+k*dim.crank*Math.cos(crank)+.0085:passenger?rear.pegZ:dim.pegZ
   const leg=legs[i]
   leg.position.set(k*(pedals?.064:.08),0,hip)
   goal.set(k*x,y,z).multiplyScalar(factor).divide(root.scale)
   goal.y+=.026;goal.z+=ankle
   goal.sub(leg.position)
   const q=reach(leg,knees[i],thigh,calf,goal,k*(pedals?.17:.44),-1,0)
   feet[i].quaternion.copy(q).invert()
   // En los dos puestos el codo cae atrás del puño. Adelantarlo, como
   // al tomar una herramienta, abre los brazos contra el marco del toldo.
   if(passenger)grasp(i,k*rear.grip*factor/root.scale.x,
     (rear.handY-rear.y)*factor/root.scale.y,rear.handZ*factor/root.scale.z,.41,.44,-.82)
   else grasp(i,k*dim.grip*factor/root.scale.x,dim.handle*factor/root.scale.y,dim.bar*factor/root.scale.z,.4,.6,-.89)
 }
 // La altura de la raíz describe el centro de la persona. En un bordillo
 // el suelo puede ser distinto bajo cada suela. Consultar únicamente para
 // los esqueletos cercanos. Nunca mover la raíz que interviene en colisiones.
 const ankleTargets=feet.map(foot=>({
   sole:foot.children.find(o=>o.userData.sole)?.geometry.attributes.position,
   y:0,z:0,pitch:0,step:0,roll:0,slope:0,speed:0
 }))
 const point=root.position.clone()
 let ground=null,elapsed=0,priorX,priorY,hipGround,priorHip
 function surface(x,y){
   if(!ground)return 0
   point.set(x*root.scale.x,y*root.scale.y,0).applyQuaternion(root.quaternion).add(root.position)
   return (ground.height(point.x,point.y)-root.position.z)/root.scale.z
 }
 function contact(target,x,y,z,pitch){
   // Toda la huella de la suela, también al entrar de costado o girar
   // sobre una esquina. El centro distingue una rampa de un único escalón.
   const s=Math.sin(pitch),c=Math.cos(pitch)
   const a=y+Math.min(-.112*c,.041*c)+Math.min(.027*s,.043*s)
   const b=y+Math.max(-.112*c,.041*c)+Math.max(.027*s,.043*s)
   const left=surface(x-.04,a),right=surface(x+.04,a)
   const heelL=surface(x-.04,b),heelR=surface(x+.04,b)
   const centre=surface(x,(a+b)/2)
   if(left===right&&left===heelL&&left===heelR&&left===centre)return centre
   // En un plano continuo orientar la suela con la normal y conservar
   // su distancia perpendicular al piso al levantar la punta o el talón.
   const dx=(right-left+heelR-heelL)/.16
   const dy=(heelL+heelR-left-right)/(2*(b-a))
   if(Math.abs(pitch)<1&&dx*dx+dy*dy<.16&&
      Math.abs(centre-(left+right+heelL+heelR)*.25)<1e-6&&Math.abs(right-left-heelR+heelL)<1e-6){
     target.roll=-Math.atan(dx)
     target.slope=Math.atan(dy*Math.cos(target.roll))
     return centre+(y-(a+b)/2)*dy+z*(Math.sqrt(1+dx*dx+dy*dy)-1)
   }
   // Sólo el borde mixto necesita la suela real. Elevar todo el zapato
   // por la esquina vacía de su caja dejaría el pie suspendido.
   const p=target.sole
   if(!p)return Math.max(centre,left,right,heelL,heelR)
   let lift=Math.min(centre,left,right,heelL,heelR)
   for(let j=0;j<p.count;j++){
     const py=p.getY(j),pz=p.getZ(j)
     lift=Math.max(lift,surface(x+p.getX(j),y+py*c-pz*s)-py*s-pz*c-z)
   }
   return lift
 }
 // Si la punta pisa la contrahuella al detenerse, intentar apoyar la
 // planta entera en el peldaño bajo la pelvis. Solo retrocede el tobillo.
 // El alcance sigue limitado por el largo de las piernas en stand().
 function settle(target,x,y,z){
   const level=surface(0,0)
   if(Math.abs(target.step-level)<.021||target.slope||target.roll)return y
   const front=surface(x,y-.106),heel=surface(x,y+.036)
   if(front===heel)return y
   const sign=Math.abs(front-level)>Math.abs(heel-level)?1:-1
   for(let i=1;i<=8;i++){
     const t=y+sign*.012*i
     if(Math.abs(t)>.1)break
     if(surface(x,t-.106)!==level||surface(x,t+.036)!==level)continue
     const lift=contact(target,x,t,z,0)
     if(Math.abs(lift-level)<.002){
       target.step=lift
       return t
     }
     target.roll=target.slope=0
   }
   return y
 }
 function support(i,y,z,pitch=0,phase=0,stride=0,standing=false){
   const target=ankleTargets[i]
   const x=i?.061:-.061
   target.roll=target.slope=target.speed=0
   let planned=-Infinity
   if(ground&&phase>=.5&&stride>.028){
     // El talón aterriza un paso por delante de la raíz futura. En el
     // vuelo levantar la rodilla antes de que la punta alcance el bordillo.
     const reach=-stride*(1+4*(1-phase))
     const landing=contact(target,x,reach,ankle,0)
     target.roll=target.slope=0
     const startY=stride*(4*phase-1)
     const startZ=surface(x,startY-.026),rise=landing-startZ
     if(rise>.034&&Math.abs(surface(x,(reach+startY-.026)/2)-startZ-rise*.5)>.014){
       // Al iniciar el vuelo, subir la punta antes de adelantar el
       // zapato. De lo contrario el primer milímetro de avance bastaría
       // para chocar con el escalón y elevarlo en un solo fotograma.
       const u=clamp((phase-.5)/.156,0,1),v=clamp((phase-.575)/.146,0,1)
       const forward=v*v*(3-2*v)
       y=startY+forward*(y-startY)
       pitch*=forward
       planned=startZ+rise*u*u*(3-2*u)
     }
   }
   target.step=ground?Math.max(planned,contact(target,x,y,z,pitch)):0
   target.y=ground&&standing?settle(target,x,y,z):y
   // El ancla cambia de cota en cuanto cruza el borde. Guardar en
   // coordenadas mundiales el último apoyo y bajar cada pie por separado.
   // Acelerar y frenar en el descenso. Al subir primero se flexiona la
   // rodilla, pues interpolar también la subida enterraría la suela.
   const level=root.position.z+target.step*root.scale.z
   const fall=target.prior-level
   target.level=level
   if(fall>.012||target.previousSpeed&&fall>.00008){
     const acceleration=phase>.5?.000015:.000006
     target.speed=Math.min(phase>.5?.00131:.00092,target.previousSpeed+elapsed*acceleration,
       Math.sqrt(2*acceleration*fall))
     const drop=(target.previousSpeed+target.speed)*elapsed*.5
     if(drop<fall){
       target.level=target.prior-drop
       target.step=(target.level-root.position.z)/root.scale.z
     }else target.speed=0
   }
   target.z=z+target.step
   target.pitch=pitch
 }
 function stand(height,adjust){
   // Si un pie baja del andén, flexionar la rodilla que queda arriba.
   // Limitar la altura de la pelvis a la longitud de la pierna extendida.
   if(adjust){
     const reference=height
     hipGround=root.position.z+(ankleTargets[0].step+ankleTargets[1].step)*.5*root.scale.z
     if(priorHip!=null)hipGround=Math.min(hipGround,priorHip+.00066*elapsed)
     height+=(hipGround-root.position.z)/root.scale.z
     // Si el talón pierde el último apoyo mientras la otra pierna está
     // aún en el aire, bajar la pelvis sin estirar ninguno de los huesos.
     for(const foot of ankleTargets){
       foot.length=Math.sqrt((thigh+calf-.0005)**2-foot.y*foot.y)
       height=Math.min(height,foot.z+foot.length)
     }
     if(priorHip!=null&&Math.min(ankleTargets[0].level,ankleTargets[1].level)<priorHip-.001){
       height=Math.max(height,reference+(priorHip-root.position.z-.00082*elapsed)/root.scale.z)
       for(const foot of ankleTargets)foot.z=Math.max(foot.z,height-foot.length)
     }
     hipGround=root.position.z+(height-reference)*root.scale.z
   }
   pelvis(body,height)
   for(let i=0;i<2;i++){
     const {y,z,pitch,roll,slope}=ankleTargets[i]
     bendLeg(legs[i],knees[i],feet[i],height,y,z,pitch)
     if(roll||slope){
       feet[i].rotation.set(-legs[i].rotation.x-knees[i].rotation.x,roll,0)
       feet[i].rotateX(slope+pitch)
     }
   }
 }
 function plant(height,kneeling=false){
   // En cuclillas el pie trasero se acerca hasta dejar la rodilla justo
   // por encima del piso. No alargar el muslo ni atravesar el pavimento.
   const back=height>=thigh+.05?.048:Math.min(.048,
     Math.sqrt(calf**2-(.05-ankle)**2)-Math.sqrt(thigh**2-(height-.05)**2))
   support(0,kneeling?back:-.048,ankle,kneeling?2.595:0)
   support(1,back,ankle,kneeling?2.595:0)
   stand(height,true)
 }
 function pose(clock,running,seated,work,riding,action,phase,strength,crank,floor,assisted){
   elapsed=clock-previous
   const stable=floor&&floor===ground&&clock>0&&elapsed>=0&&elapsed<=180&&!riding&&
     (root.position.x-priorX)**2+(root.position.y-priorY)**2<.36
   priorX=root.position.x;priorY=root.position.y
   priorHip=stable?hipGround:null
   hipGround=undefined
   for(const target of ankleTargets){
     target.prior=stable?target.level:undefined
     target.previousSpeed=stable?target.speed:0
     target.level=undefined
   }
   ground=floor
   if(assisted){
     // La pelvis se eleva dentro del esqueleto, sin tocar la raíz BESA.
     // Ambos pies cuelgan en la misma pose durante todo el traslado.
     const hip=units(.9)/root.scale.z
     sitting=1
     previous=clock
     if(caneStick)caneStick.visible=false
     body.scale.z=.938
     body.rotation.set(-.421,0,0)
     pelvis(body,hip)
     head.rotation.set(.286,.064,0)
     for(let i=0;i<2;i++){
       const k=i?1:-1
       legs[i].position.x=k*.061
       bendLeg(legs[i],knees[i],feet[i],hip,-.282-k*.015,hip-.207+k*.012,.247)
       grasp(i,k*.136,-.045,hip+.077)
     }
     return
   }
   const cycle=((phase+n)%TAU)/TAU
   const stride=walkCycle*(running?1.27:from)*.25*strength
   const calm=Math.sin(clock*breath+n)
   const crouch=(action==='Atendiendo accidente'||action==='Dando primeros auxilios'||action==='Ayudando a un herido')&&strength<.1
   const pushing=action?.startsWith('Llevando ')
   const sleep=action==='Siesta'||action==='Durmiendo'||action==='Inconsciente'
   const dt=elapsed
   const target=seated&&!riding?1:0
   if(!clock||!(dt>=0&&dt<=180)||riding||crouch||work||!seated&&(strength>.03||usesHands(action)))sitting=target
   else sitting=clamp(sitting+clamp(target-sitting,-dt/520,dt/620),0,1)
   previous=clock
   const sit=sitting*sitting*(3-2*sitting)
   const factor=riding?cycleScale(riding):0
   const passenger=riding==='Moto'&&action==='Pasajero'
   const seat=riding?factor*hipOnBike(riding,root.scale.z)/root.scale.z:crouch?.307:0
   // En una banca la cadera queda sobre los listones y las rodillas se doblan.
   const bench=seat?0:(root.userData.bench||0)
   const hip=seat||((.057+bench)*sit+(1-sit)*pelvisHeight(cycle,stride,running))
   const swing=Math.cos(cycle*TAU)*strength
   const idle=seat||work||pushing?0:(1-strength)*(1-sit)
   body.scale.z=.938+(!riding&&!work&&!crouch?.006*calm*(1-strength):0)
   const upright=elder?.092:.015+strength*(running?.15:.046)
   body.rotation.x=passenger?.17:riding?Math.min(.736,.51*factor/root.scale.y):crouch?.43:pushing?.209:work?(usesHands(action)?.09:.28):
     upright*(1-sit)+(sleep?.31:bench?.045:.19)*sit+.65*sit*(1-sit)
   body.rotation.z=seat?0:(pushing?.038:.102)*swing
   body.rotation.y=seat?0:.024*Math.sin(cycle*TAU)*strength+(.006*calm+restLean)*idle
   if(riding)pelvis(body,hip)
   const scan=clock*.00087+n
   head.rotation.z=clock&&!sleep?.083*Math.sin(scan)+.143*idle*Math.tanh(2.6*Math.sin(scan*.71+.62*Math.cos(scan*2)))-.56*body.rotation.z:0
   head.rotation.x=sleep?.19:-(passenger?.117:riding?.24:seated?.14:.55*body.rotation.x)+.012*calm
   head.rotation.y=sleep?.125*Math.cos(n):-.7*body.rotation.y
   for(let i=0;i<2;i++){
     const t=(cycle+i*.5)%1,k=i?1:-1,arm=arms[i],elbow=elbows[i]
     const cane=elder&&id%3!==0&&i===1
     arm.rotation.set(0,-k*(.215+.119*sit),0)
     elbow.rotation.set(0,0,0)
     legs[i].position.x=k*.061
     let y,z,pitch=0
     if(riding){
       ride(i,hip,riding,crank,factor,passenger)
       continue
     }else if(sit){
       y=(bench?-.235:child?-.316:-.371)*sit+k*restStep*idle;z=ankle
     }else if(crouch){
       y=i?-.297:.23;z=ankle
     }else{
       const target=ankleAt(ankleTargets[i],t,stride,strength,running)
       y=target.y+k*restStep*idle;z=target.z;pitch=target.pitch
     }
     support(i,y,z,pitch,t,sit||crouch?0:stride,!sit&&!crouch&&strength<.001)
     arm.rotation.x=crouch?-1.16:cane&&!sit?-.075:
       (-.016-k*swing*(running?.77:.49)+.023*calm+k*restStep*idle)*(1-sit)-.62*sit
     elbow.rotation.x=crouch?-.3:cane&&!sit?-.13:
       (-.14-strength*(running?.98:.28)-.061*Math.abs(swing))*(1-sit)-.79*sit
   }
   if(!riding)stand(hip,!crouch)
   if(sit&&!usesHands(action)){
     // Al relajarse, los antebrazos descansan a los lados de las rodillas.
     for(let i=0;i<2;i++){
       const k=i?1:-1
       grasp(i,k*(bench?.1:.145),-.086-(bench?.07:.143)*sit,hip+.018+(bench?.052:.122)*sit)
     }
   }
   if(caneStick){
     caneStick.visible=!riding&&!sit&&!seated&&!crouch&&!work&&!usesHands(action)
     if(caneStick.visible){
       const lift=Math.max(0,-Math.sin(cycle*TAU))*strength
       const u=.18,v=-.097-.052*swing,lean=.107*swing
       const y=v+.545*Math.sin(lean),z=surface(u,y)+.04*lift
       grasp(1,u,v,z+.545*Math.cos(lean))
       caneStick.position.set(u,y,z)
       caneStick.rotation.x=lean
     }
   }
 }
 function kick(u,stride=0){
   if(caneStick)caneStick.visible=false
   const wave=Math.cos(TAU*u)
   body.rotation.set(.109+.029*wave*wave,.057*wave,-.086*wave)
   for(let i=0;i<2;i++){
     const t=(u+i*.5)%1
     const {y,z,pitch}=jugglingFoot(ankleTargets[i],t,stride)
     support(i,y,z,pitch,t)
     const swing=Math.cos(TAU*t-.24)
     arms[i].rotation.set(.29*swing,(i?-1:1)*(.42-.10*swing),0)
     elbows[i].rotation.x=-.54+.15*swing
   }
   stand(.492+.009*wave*wave,true)
 }
 // Flexión bajo carga. Conservar posición, inclinación y fase de cada pie.
 function brace(height){stand(Math.min(height,legs[0].position.z),false)}
 return {pose,plant,grasp,kick,finish,surface,reachHeight,brace}
}
