import {units,flightTime,arcHeight} from './medidas.js'
import {radius,football,ballMotion} from './balon.js'
import * as T from 'three'
import {routine,speaking,usesHands as occupied} from './oficios.js'

// Coordenadas locales del personaje. El frente es −Y y el suelo Z=0.
const hoop=new T.TorusGeometry(.085,.012,6,20)
const handle=new T.TorusGeometry(.138,.009,6,16,Math.PI)
const up=new T.Vector3(0,0,1)
const kinds=new Map([
 ['Regando','agua'],['Inspeccionando','lupa'],['Revisando','lupa'],
 ['Preparando terreno','azada'],['Volteando compost','azada'],['Tumbando monte','azada'],['Manteniendo vía','azada'],
 ['Cavando la tumba','azada'],['Sacando troncos del monte','azada'],['Sacando madera para la casa','azada'],
 ['Cercando la parcela','azada'],['Espantando ganado ajeno','azada'],
 ['Cosechando','cosecha'],['Recogiendo leña','cosecha'],['En la huerta','azada'],['Sembrando','siembra'],
 ['Juego compartido','pelota'],['En la cancha','pelota'],['Explorando','salto']
])
export const usesHands=action=>kinds.has(action)||occupied(action)
const portable=new Set(['azada','agua','lupa','cosecha','siembra'])
export const carried=action=>portable.has(kinds.get(action))
const games=new Set(['Juego compartido','En la cancha','Explorando'])
export const holding=action=>usesHands(action)&&!speaking(action)&&!games.has(action)
export function gestures({root,body,head,legs,knees,arms,elbows,part,globe,tube,box,n,age,stance}){
 let props,kind,items,packedAt,reach=1
 let play
 const occupation=stance?routine({root,body,head,legs,arms,elbows,part,globe,tube,box,n,stance}):null
 const palm=new T.Vector3(),tip=new T.Vector3(),end=new T.Vector3()
 const transverse=new T.Vector3(),blade=new T.Vector3(),basis=new T.Matrix4()
 function setup(name){
   props?.removeFromParent()
   props=new T.Group()
   props.name=name
   root.add(props)
   kind=name
   items=[]
   if(kind==='cometa'){
     const kite=new T.Group()
     props.add(kite)
     const colors=[0xe44c3b,0xf7cd41,0x3276af,0x39a586]
     for(let j=0;j<4;j++){
       part(kite,box,colors[j],(j%2?1:-1)*.102,0,(j<2?1:-1)*.102,.203,.016,.203)
     }
     kite.rotation.y=.785
     items.push(part(props,tube,0xe6e5cc,0,0,0,.005,.005,1))
     for(let j=0;j<7;j++)items.push(part(props,box,colors[j%4],0,0,0,.067,.02,.042))
   }else if(kind==='agua'){
     const can=new T.Group()
     props.add(can)
     part(can,tube,0x26897c,0,0,-.119,.093,.093,.148)
     part(can,hoop,0x82c6b1,0,0,-.085,1,1,1).rotation.x=Math.PI/2
     part(can,tube,0x55ada6,0,-.158,-.096,.017,.017,.232).rotation.x=1.12
     globe(can,0xb6d7d1,0,-.26,-.043,.038,.022,.038)
     for(let i=0;i<13;i++)items.push(globe(props,0x8edbff,0,0,0,.009,.01,.019))
   }else if(kind==='lupa'){
     part(props,tube,0x704426,0,0,.055,.014,.014,.13)
     part(props,hoop,0xd3a33d,0,0,.2,1,1,1).rotation.x=Math.PI/2
     globe(props,0x88cfda,0,0,.2,.068,.009,.068)
   }else if(kind==='pelota'){
     props.scale.setScalar(radius).divide(root.scale)
     const shell=part(props,football(),0xffffff,0,0,0,1,1,1)
     shell.userData.ball=true
     play=ballMotion()
   }else if(kind==='azada'){
     part(props,tube,0x9e622e,0,0,.38,.015,.015,.76)
     for(const z of [.03,.436,.672])part(props,tube,0x65371f,0,0,z,.018,.018,.061)
     part(props,box,0x45565a,0,-.027,0,.141,.095,.023)
     part(props,box,0xaab1ad,0,-.071,0,.144,.012,.022)
   }else if(kind==='cosecha'||kind==='siembra'){
     const basket=new T.Group()
     props.add(basket)
     part(basket,tube,0xa26430,0,0,-.192,.139,.139,.158)
     for(let j=0;j<5;j++)part(basket,hoop,j%2?0xcc904a:0xe4b873,0,0,-.12-.033*j,1.64,1.64,.87)
     part(basket,handle,0xa56832,0,0,-.118,1,.855,1).rotation.x=Math.PI/2
     for(let i=0;i<6;i++)globe(basket,0xe8ac35,.079*Math.cos(i),.079*Math.sin(i),-.128,.035,.035,.046)
     items.push(globe(props,0xffce48,0,0,0,.038,.037,.068))
   }
 }
 function hand(i=0){
   elbows[i].updateMatrix();arms[i].updateMatrix();body.updateMatrix()
   return palm.set(0,0,-.151).applyMatrix4(elbows[i].matrix).applyMatrix4(arms[i].matrix).applyMatrix4(body.matrix)
 }
 return (clock,moving,action,packed=false,floor)=>{
   const name=age<5&&action==='Juego compartido'?'salto':
     action==='Explorando'&&age>=5?['cometa','pelota','salto'][n%3]:kinds.get(action)
   if(!stance)head.rotation.x=0
   if(props)props.visible=false
   occupation?.(clock,moving,age>=2?action:null,floor)
   if(!name||age<2||moving&&!packed&&name!=='pelota'&&name!=='salto'&&name!=='cometa'){
     packedAt=undefined
     return
   }
   const dt=clock-packedAt
   packedAt=clock
   if(kind!==name||!(dt>=0&&dt<=180))reach=packed?0:1
   else reach=T.MathUtils.clamp(reach+(packed?-1:1)*dt/160,0,1)
   const spread=reach*reach*(3-2*reach),rest=1-spread
   if(name!==kind)setup(name)
   props.visible=true
   const period=1580+47*(n%9)
   const cycle=(clock/period+n*.037)%1,phase=cycle*2*Math.PI
   const bend=(1-Math.cos(phase))*.5
   if(kind==='cometa'){
     arms[0].rotation.x=-1.74-.12*Math.sin(phase)
     elbows[0].rotation.x=-.49
     hand()
     const kite=props.children[0]
     kite.position.set(-.85+.28*Math.sin(phase),-.64,2.04+.18*bend)
     kite.rotation.z=.3*Math.sin(phase)
     tip.copy(kite.position).sub(palm)
     const line=items[0]
     line.position.copy(palm).addScaledVector(tip,.5)
     line.scale.z=tip.length()
     line.quaternion.setFromUnitVectors(up,tip.normalize())
     for(let j=1;j<items.length;j++){
       items[j].position.copy(kite.position).add(end.set(-j*.041,.02*j,-.27-.067*j+.04*Math.sin(phase-j*.56)))
       items[j].rotation.y=.56*Math.sin(phase-j*.5)
     }
     return
   }
   if(kind==='pelota'){
     const cycle=play(props,root,stance,clock,moving,n,floor)*2*Math.PI
     head.rotation.set(.37+.058*Math.cos(2*cycle),0,-.093*Math.cos(cycle))
     return
   }
   if(kind==='salto'){
     if(!moving){
       const peak=units(.198),duration=flightTime(peak)
       const u=Math.max(0,1-(1-cycle)*period*.001/duration)
       const jump=arcHeight(u,1),dz=peak*jump/root.scale.z
       body.position.z+=dz
       for(let i=0;i<2;i++){
         legs[i].position.z+=dz
         knees[i].rotation.x+=.47*jump
         legs[i].rotation.x-=.235*jump
         arms[i].rotation.x=-.25-1.18*jump
       }
     }
     return
   }
   // Recoger el útil al cambiar de surco. Se conserva el mismo objeto,
   // se libera la mano auxiliar y las rodillas vuelven al ciclo de marcha.
   const squat=kind==='agua'?.04:kind==='lupa'?.18:.33*bend
   if(spread&&!moving){
     body.rotation.x=rest*body.rotation.x+spread*(.18+squat+.26*bend)
     head.rotation.x=rest*head.rotation.x+spread*.13*bend
     body.rotation.z=spread*.09*Math.sin(phase)
     if(stance)stance.plant(.503-spread*squat*.4)
     else{
       body.position.z=-squat*.4
       for(let i=0;i<2;i++){
         legs[i].position.z-=squat*.4
         legs[i].rotation.x=-2.5*squat
         knees[i].rotation.x=5*squat
         arms[i].rotation.x=kind==='agua'?-.74:kind==='lupa'?-1.23:-.98+.56*bend
         elbows[i].rotation.x=kind==='lupa'?-.64:-.43+.31*bend
       }
     }
   }
   const hip=legs[0].position.z
   if(spread<1){
     arms[1].rotation.x=-.19
     elbows[1].rotation.x=-.57
   }
   if(kind==='agua'){
     const can=props.children[0]
     stance?.grasp(0,-.083-.199*rest,-.118-rest*.017-spread*(.156+.111*bend),
       hip+rest*.061+spread*(.108+.035*bend))
     can.rotation.x=spread*(.22+bend*.535)
     can.position.set(.053,0,.01855).applyQuaternion(can.quaternion).add(hand())
     if(spread>.68){
       end.set(palm.x+.106,palm.y,palm.z)
       end.lerp(hand(1),1-T.MathUtils.smoothstep(spread,.68,1))
       stance?.grasp(1,end.x,end.y,end.z)
     }
     tip.set(0,-.26,-.043).applyQuaternion(can.quaternion).add(can.position)
     items.forEach((drop,i)=>{
       const u=(cycle*4+i/13)%1
       drop.visible=spread===1&&bend>.21
       drop.position.set(tip.x+.042*u*Math.sin(i*3),tip.y-.26*u,tip.z*(1-u*u)+.014)
     })
   }else if(kind==='azada'){
     // El mango conserva su largo y ambas manos lo acompañan durante
     // el golpe. El extremo metálico llega a la tierra al final del arco.
     tip.set(.583-.016*bend,.239+.106*bend,0)
     tip.z=Math.sqrt(1-tip.lengthSq())
     const arc=4*rest*spread
     tip.lerp(end.set(-.109,.038,.9933),rest)
     // El extremo alto debe librar también el ala del sombrero cuando
     // se recoge el mango desde el punto superior de la trayectoria.
     tip.y-=arc*(.08+.24*T.MathUtils.smoothstep(spread,.3,.62)+.26*T.MathUtils.smoothstep(spread,.68,.92))
     tip.normalize()
     // Mantener el filo horizontal y a la altura de la tierra en el
     // impacto. La empuñadura pasa delante del torso durante todo el giro.
     transverse.set(-tip.y,tip.x,0).normalize()
     blade.crossVectors(tip,transverse)
     props.quaternion.setFromRotationMatrix(basis.makeBasis(transverse,blade,tip))
     const cut=.077*blade.z+.011*tip.z
     props.position.set(-.297+.091*bend,-.424-.1*bend,cut+.247*(1-bend))
     props.position.lerp(end.set(-.168,-.119,hip-.336),rest)
     // Al pasar del costado al frente el extremo superior rodea la
     // cabeza. Acotar el arco por la extensión real de la mano portante.
     props.position.y-=.118*arc
     for(let i=0;i<2;i++){
       if(i&&spread<=.65)break
       end.copy(props.position).addScaledVector(tip,i?.672:.436)
       if(i&&spread<1)end.lerp(hand(1),1-T.MathUtils.smoothstep(spread,.65,1))
       stance?.grasp(i,end.x,end.y,end.z)
       if(!i&&spread<1)props.position.add(hand().sub(end))
     }
   }else if(kind==='lupa'){
     stance?.grasp(0,-.113-.1*rest,-.272+.125*rest,.602*spread+(hip+.058)*rest)
     props.position.copy(hand());props.rotation.x=.385+.187*Math.sin(phase)+.235*rest
   }else{
     const grain=items[0],basket=props.children[0]
     stance?.grasp(0,-.276,-.137-.126*spread-.019*bend*spread,hip+.087)
     basket.position.copy(hand())
     grain.visible=spread===1
     if(!spread)return
     end.set(.105,-.276-.13*bend,hip+.082-.146*bend)
     end.lerp(hand(1),rest)
     stance?.grasp(1,end.x,end.y,end.z)
     grain.position.copy(hand(1))
     if(kind==='siembra'){
       const u=cycle*3%1
       grain.scale.setScalar(.018)
       grain.position.z*=1-u*u
       grain.position.y-=.18*u
     }else if(cycle>.5){
       const u=(cycle-.5)*2
       grain.position.lerp(end.copy(basket.position).add(tip.set(0,0,-.117)),u)
       grain.position.z+=.148*Math.sin(Math.PI*u)
       grain.position.y-=.068*Math.sin(Math.PI*u)
     }else grain.visible=false
   }
 }
}
