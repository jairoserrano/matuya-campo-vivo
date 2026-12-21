// Gestos decorativos de acciones que ya constan en la muestra. No se
// generan trabajos, insumos, encuentros ni cantidades en la simulación.
import * as T from 'three'
import {wheelbarrow,milking} from './medidas.js'
import {workshop,tools} from './herramientas.js'
import {utensils,implementsFor} from './utensilios.js'
import {gesticulate,emptyGestures} from './actitudes.js'
import {activity} from './ocupaciones.js'
import {serveHands,serviceProp} from './mostrador.js'
export {occupation,openHands,speaking,usesHands} from './ocupaciones.js'

export function routine({root,body,head,legs,arms,elbows,part,globe,tube,box,n,stance}){
 const props=new Map()
 const cane=root.getObjectByName('apoyo')
 const axis=new T.Vector3(0,0,1),goal=new T.Vector3(),tip=new T.Vector3()
 let showing,kit,wares,stall
 function create(name){
   const g=new T.Group()
   g.name=name
   const small=(c,x,y,z,w,d,h)=>part(g,box,c,x,y,z,w,d,h)
   if(tools.has(name)){
     kit??=workshop({root,body,head,legs,part,tube,box,n,stance,hand})
     kit.create(g)
   }else if(implementsFor.has(name)){
     wares??=utensils({root,part,tube,box,n,stance,hand,head,legs,body,arms,elbows})
     wares.create(g)
   }else if(name==='ordeño'||name==='corral'){
     part(g,tube,0x7595a0,0,0,.069,.081,.081,.134)
     for(const z of [.013,.131])part(g,tube,0xc4d1d0,0,0,z,.087,.087,.013)
     part(g,tube,name==='ordeño'?0x2f494c:0xdea93c,0,0,.139,.076,.076,.006)
     if(name==='corral'){
       for(let i=0;i<7;i++)globe(g,0xffcf57,0,0,0,.009,.006,.006)
     }
   }else if(name==='mesa'){
     globe(g,0x397979,0,0,.024,.103,.098,.044)
     part(g,tube,0xffecd0,0,0,.047,.103,.099,.014)
     globe(g,0xf1b458,0,0,.061,.086,.088,.014)
     const spoon=new T.Group()
     part(spoon,tube,0xb8bbbb,0,0,.064,.007,.007,.127)
     globe(spoon,0xe3e3da,0,0,.128,.022,.016,.036)
     g.add(spoon)
   }else if(name==='vaso'){
     part(g,tube,0x57b6c0,0,0,0,.047,.047,.115)
     part(g,tube,0xb9e3da,0,0,.05,.049,.049,.018)
   }else if(name==='clase'){
     for(const s of [-1,1]){
       small(0x345c6f,s*.068,0,-.013,.139,.162,.021).rotation.y=-s*.13
       small(0xffefd2,s*.068,0,.001,.131,.151,.016).rotation.y=-s*.13
       for(let i=-2;i<=2;i++)small(0x887958,s*.069,i*.022,.011,.086,.004,.003).rotation.y=-s*.13
     }
   }else if(name==='escoba'){
     part(g,tube,0xbd7c3a,0,0,.451,.012,.012,.786)
     const brush=new T.Group()
     brush.position.z=.069
     part(brush,box,0x7f4b2d,0,0,0,.246,.052,.042)
     for(let i=-4;i<=4;i++)part(brush,box,i%2?0xe6be6d:0xd2964c,i*.028,0,-.043,.024,.048,.052)
     g.add(brush)
   }else if(name==='caja'){
     small(0x935b35,0,0,0,.31,.204,.186)
     for(const z of [-.061,0,.061])small(0xd09a59,0,-.104,z,.32,.015,.052)
     for(const s of [-1,1])small(0xa66c3d,s*.129,-.116,0,.026,.021,.181)
   }else if(name==='café'){
     // Las asas son el origen local de la jarra y de la taza.
     const pot=new T.Group(),mug=new T.Group()
     part(pot,tube,0x88452d,.085,0,-.008,.061,.061,.139)
     part(pot,tube,0xffcd7c,.085,0,.047,.063,.063,.014)
     part(pot,tube,0x36322c,.085,0,.066,.063,.063,.018)
     part(pot,tube,0x372f25,.085,0,.083,.019,.019,.022)
     part(pot,box,0x362d24,0,0,0,.019,.019,.104)
     for(const k of [-1,1])part(pot,box,0x372f25,.019,0,.049*k,.052,.02,.018)
     part(pot,tube,0xac6940,.156,0,.034,.017,.017,.101).rotation.y=.809
     part(mug,tube,0xffefd6,-.051,0,0,.033,.033,.065)
     part(mug,tube,0x583429,-.051,0,.031,.029,.029,.005)
     part(mug,box,0xe0aa55,0,0,0,.013,.011,.045)
     for(const k of [-1,1])part(mug,box,0xe0aa55,-.013,0,k*.021,.031,.012,.01)
     g.add(pot,mug)
     part(g,tube,0x643720,0,0,0,.005,.005,.1)
   }else if(name==='bandeja'||name==='pocillos'){
     small(0x774427,0,0,0,.34,.175,.018)
     for(const k of [-1,1]){
       small(0xb57c43,0,k*.083,.01,.34,.01,.023)
       const x=k*.082
       part(g,tube,0xfff1cb,x,0,.023,.072,.071,.02)
       if(name==='pocillos'){
         // Dos pocillos sujetos a la bandeja, sin duplicar la jarra.
         part(g,tube,k>0?0xf3e3cd:0xd86a31,x,0,.067,.033,.033,.065)
         part(g,tube,0x583429,x,0,.099,.029,.029,.005)
         small(0xefa143,x+k*.037,0,.065,.021,.014,.03)
         continue
       }
       globe(g,0xe7a52b,x,0,.034,.053,.053,.018)
       globe(g,0xa23c20,x-.012,0,.047,.031,.027,.019)
       globe(g,0x74933c,x+.024,.011,.046,.022,.02,.016)
     }
   }else if(name==='ayuda'){
     for(const s of [-1,1]){
       const band=new T.Group()
       part(band,tube,0x237981,s*.011,0,-.109,.035,.051,.049)
       for(const k of [0,1])part(band,box,0xfff7d4,s*.045,0,-.109,.006,k?.039:.01,k?.01:.039)
       g.add(band)
     }
     const kit=new T.Group()
     part(kit,box,0x16645f,0,0,-.115,.193,.106,.127)
     part(kit,box,0x24867e,0,0,-.063,.197,.11,.041)
     part(kit,box,0x32372e,0,0,-.005,.116,.019,.015)
     for(const k of [-1,1]){
       part(kit,box,0x35382c,k*.05,0,-.025,.015,.018,.047)
       part(kit,box,0xd9a956,k*.068,-.056,-.085,.023,.009,.027)
     }
     for(const k of [0,1])part(kit,box,0xfff6dc,0,-.055,-.119,k?.067:.021,.007,k?.021:.067)
     g.add(kit)
     const roll=new T.Group()
     part(roll,tube,0xffeed2,0,0,0,.028,.028,.099)
     for(const k of [-1,1])part(roll,tube,0xe2b568,0,0,k*.038,.029,.029,.008)
     g.add(roll)
   }
   root.add(g)
   props.set(name,g)
   return g
 }
 // Transformar la posición de la palma al marco del esqueleto. Incluso
 // si el agarre llega al límite del brazo, la taza no se queda flotando.
 function hand(i,x,y,z){
   stance.grasp(i,x,y,z)
   elbows[i].updateMatrix();arms[i].updateMatrix();body.updateMatrix()
   return goal.set(0,0,-.151).applyMatrix4(elbows[i].matrix).applyMatrix4(arms[i].matrix).applyMatrix4(body.matrix)
 }
 return (clock,moving,action,floor)=>{
   stall?.reset()
   if(showing){
     showing.visible=false
     if(implementsFor.has(showing.name))wares.reset()
     showing=null
   }
   if(action?.startsWith('Llevando ')){
     for(let i=0;i<2;i++)stance.grasp(i,(i?1:-1)*wheelbarrow.halfGrip/root.scale.x,
       -wheelbarrow.gripReach,wheelbarrow.gripHeight)
     head.rotation.x=.033
     return
   }
   const job=activity(action)
   const context=root.userData.service
   if(context&&(moving||context.seat&&!context.settled))return
   if(context&&action){
     const prop=serviceProp(context)
     if(prop){
       stall??=serveHands({root,part,box,tube,head,body,arms,elbows,legs,n,stance})
       stall.animate(prop,clock,context)
       return
     }
   }
   const task=context?.seat?.task
   const name=job==='venta'&&context&&task?task==='caja'?'caja':'planilla':job==='venta'&&context?
     context.job==='venta'&&context.variant===2?'caja':'planilla':
     job==='café'&&n%4>1?'pocillos':job
   if(!name||moving&&name!=='caja'&&action!=='Recogiendo residuos'&&name!=='porte')return
   const g=showing=props.get(name)||create(name)
   g.visible=true
   const h=legs[0].position.z,t=clock*.001+n
   const service=job==='café'||job==='bandeja'
   const tempo=1.99+.077*(n%7)
   const lift=(1-Math.cos(t*(service?1.59+.137*(n%5):tempo)))*.5
   if(tools.has(name))kit.animate(g,clock,action,lift)
   else if(implementsFor.has(name))wares.animate(g,clock,lift)
   else if(emptyGestures.has(name))gesticulate(name,stance,head,body,h,clock,n,lift)
   else if(name==='ordeño'){
     const {distance,side,halfGrip,height}=milking
     const y=(side-distance)/root.scale.y
     body.rotation.set(Math.asin(.177/root.scale.y),0,0)
     stance.plant(.089/root.scale.z,true)
     // El cuello vuelve sobre los hombros para despejar el flanco.
     head.rotation.x=-body.rotation.x+.165
     g.position.set(0,y,milking.ground/root.scale.z)
     for(let i=0;i<2;i++){
       const lift=.008*Math.sin(t*4+i*Math.PI)
       stance.grasp(i,(i?1:-1)*halfGrip/root.scale.x,y,(height+lift)/root.scale.z)
     }
   }else if(name==='corral'){
     const scatter=(t*.58%1+1)%1
     const toss=Math.sin(Math.PI*scatter)
     g.position.copy(hand(0,-.137,-.157,h+.078));g.position.z-=.132
     const palm=hand(1,.011+.185*toss,-.167-.104*toss,h+.103+.118*toss)
     for(let j=0;j<7;j++){
       const seed=g.children[4+j],u=(scatter-.28-j*.026)*1.9
       seed.visible=u>0&&u<1
       if(!seed.visible)continue
       seed.position.copy(palm)
       seed.position.x+=(j-3)*.079*u
       seed.position.y-=(.343+(j%4)*.117)*u
       // La altura de los pies puede ser distinta de la del patio,
       // especialmente si el cuidador está en un andén o en la rampa.
       let ground=0
       if(floor){
         tip.set(seed.position.x*root.scale.x,seed.position.y*root.scale.y,0)
           .applyQuaternion(root.quaternion).add(root.position)
         ground=(floor.height(tip.x,tip.y)-root.position.z)/root.scale.z
       }
       seed.position.z=Math.max(ground+.007,
         seed.position.z*(1-u*u)+.19*u*(1-u)+(ground+.007)*u*u)
       seed.position.sub(g.position)
     }
     head.rotation.x=.165+.098*toss
     head.rotation.z=.21*toss
   }else if(name==='mesa'){
     const u=lift*lift*(3-2*lift)
     g.position.copy(hand(0,-.099,-.246,h+.123))
     const spoon=g.children[3]
     spoon.position.copy(hand(1,.109,-.191,h+.206+.142*u))
     const target=tip.set(0,-.109,h+.373)
     target.lerp(goal.copy(g.position).addScaledVector(axis,.068),1-u)
     tip.sub(spoon.position)
     spoon.position.sub(g.position)
     spoon.quaternion.setFromUnitVectors(axis,tip.normalize())
     head.rotation.x=.174-.126*u
   }else if(name==='vaso'){
     g.position.copy(hand(0,-.113+.091*lift,-.244+.094*lift,h+.172+.201*lift))
     g.rotation.x=-.92*lift;head.rotation.x=-.15*lift
   }else if(name==='clase'||name==='caja'){
     const book=name==='clase'
     const y=book?-.215:-.198,z=h+(book?.172+.032*lift:.156)
     for(let i=0;i<2;i++)stance.grasp(i,(i?1:-1)*(book?.134:.157),y,z)
     g.position.set(0,y,z);g.rotation.x=book?-.524:0
     head.rotation.x=book?.312:.08
     head.rotation.z=book?.098*Math.sin(t*2.3):0
   }else if(name==='escoba'){
     const swing=Math.sin(t*2.67)
     body.rotation.set(.137+.026*swing,0,0)
     stance.plant(.487)
     tip.set(.269-.197*swing,.107,0)
     tip.z=Math.sqrt(1-tip.lengthSq())
     g.position.set(-.2+.159*swing,-.344,.069*(1-tip.z))
     g.quaternion.setFromUnitVectors(axis,tip)
     g.children[1].quaternion.copy(g.quaternion).invert()
     for(let i=0;i<2;i++){
       goal.copy(g.position).addScaledVector(tip,i?.801:.68)
       stance.grasp(i,goal.x,goal.y,goal.z)
     }
     head.rotation.z=.253*swing;head.rotation.x=.245
   }else if(name==='café'){
     const [pot,mug,stream]=g.children
     const tilt=lift*lift*(3-2*lift)
     pot.position.copy(hand(0,-.164+.024*tilt,-.193,h+.208+.125*tilt))
     pot.rotation.y=.61*tilt
     // El pico y el interior de la taza definen los dos extremos del
     // chorro. Interrumpirlo antes de retirar la taza del mostrador.
     const spout=tip.set(.193,0,.069).applyQuaternion(pot.quaternion).add(pot.position)
     mug.position.copy(hand(1,spout.x+.051+.068*Math.max(0,1-2*tilt),-.193,h+.168))
     goal.copy(mug.position);goal.x-=.051;goal.z+=.032
     stream.visible=tilt>.59&&goal.z<spout.z
     stream.scale.z=spout.distanceTo(goal)
     stream.position.lerpVectors(spout,goal,.5)
     stream.quaternion.setFromUnitVectors(axis,spout.sub(goal).normalize())
     head.rotation.x=.166+.106*tilt
     head.rotation.z=.119*Math.sin(t*1.115)
   }else if(name==='bandeja'||name==='pocillos'){
     const y=-.223-.039*lift,z=h+.192+.019*lift
     for(let i=0;i<2;i++)stance.grasp(i,i?.169:-.169,y,z)
     g.position.set(0,y,z)
     head.rotation.x=.16-.11*lift
     head.rotation.z=.145*Math.sin(t*1.115)
   }else if(name==='ayuda'){
     const [,,kit,roll]=g.children
     kit.position.copy(hand(0,-.181,-.242,h+.058))
     roll.position.copy(hand(1,.092+.051*lift,-.218-.082*lift,h+.101+.046*lift))
     roll.rotation.x=.35*lift
     head.rotation.x=.274-.13*lift
     head.rotation.z=-.21+.29*lift
     for(let i=0;i<2;i++){
       const band=g.children[i]
       arms[i].updateMatrix();body.updateMatrix()
       band.matrixAutoUpdate=false
       band.matrix.multiplyMatrices(body.matrix,arms[i].matrix)
       band.matrixWorldNeedsUpdate=true
     }
   }else if(name==='ritmo'){
     head.rotation.x=.059*Math.sin(t*6)
     head.rotation.y=.108*Math.sin(t*3)
     arms[0].rotation.x=-.13+.14*Math.sin(t*3)
     if(!cane?.visible)arms[1].rotation.x=-.13-.14*Math.sin(t*3)
   }else{
     const selling=name==='venta'
     const i=n%2
     const phase=Math.sin(t*tempo*.6)
     const emphasis=lift*(.45+.55*Math.sin(t*.77)**2)
     stance.grasp(i,(i?.16:-.16)+.063*phase,-.135-.094*lift,h+.11+.145*emphasis)
     if(selling)stance.grasp(1-i,i?-.142:.142,-.19,h+.128)
     head.rotation.x=.069*Math.sin(t*tempo*1.45)*emphasis-.042*phase
     head.rotation.z=.171*phase+.056*Math.sin(t*.41)
   }
 }
}
