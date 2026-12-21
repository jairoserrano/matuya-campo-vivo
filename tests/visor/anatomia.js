// Las matrices de la malla real se comprueban después de articular el
// personaje. No basta con verificar la fórmula que produce los ángulos.
import {DirectionalLight,Scene,Vector3} from 'three'
import {anchor,crowd} from '../../web/multitud.js'
import {character} from '../../web/personajes.js'
import {mount,wheelSupport} from '../../web/movilidad.js'
import {metresPerUnit,cycleScale,cycleSize,wheelbarrow,doorSize,milking} from '../../web/medidas.js'
import {barrow} from '../../web/talleres.js'

const local=(mesh,x=0,y=0,z=0)=>new Vector3(x,y,z).applyMatrix4(mesh.matrixWorld)
const check=(ok,text)=>{if(!ok)throw Error(text)}
const error={pedal:0,grip:0,step:0,hoe:0,peg:0,broom:0,cane:0,cup:0,spoon:0,book:0,crate:0,wheel:0,curb:0,tip:0,shoe:0,tray:0,coffee:0,kit:0,stream:0}
let poses=0
Object.assign(error,{barrow:0,bucket:0,milk:0})
const heights=[]
for(let n=1;n<=72;n++){
 const age=[18,32,57,73][n%4]
 const actor=character({uid:'C'+n,age,sex:n%3?'F':'M'},true,true)
 const {root,arms,feet}=actor
 const sole=i=>local(feet[i],0,-.026,-.043)
 const palm=i=>local(arms[i].children[0],0,0,-.151)
 const stride=(a,b)=>metresPerUnit*a.distanceTo(b)
 // Medir del suelo a la coronilla real, sin peinados ni sombreros.
 actor.animate(0,false);root.updateMatrixWorld()
 const top=local(root.getObjectByName('rostro'),0,0,.19).z
 heights.push(top*metresPerUnit)
 check(top<doorSize.height&&top*metresPerUnit>1.4,'Altura adulta inesperada')
 function animate(t,motion,kind,action){
   actor.animate(t*285,motion>0,motion===2,!!kind,!!action&&Math.round(t*18/Math.PI)%2===0,kind,action,t,motion?1:0,t)
   root.updateMatrixWorld()
   poses++
 }
 for(const kind of ['Moto','Bicicleta']){
   mount(actor,kind)
   const pedals=actor.vehicle.children.filter(o=>o.userData.pedal!=null)
   const grips=actor.vehicle.children.filter(o=>o.name==='puño')
   const pegs=actor.vehicle.children.filter(o=>o.name==='estribo')
   check(grips.length===2&&pedals.length===(kind==='Moto'?0:2),'Faltan apoyos del vehículo')
   for(let j=0;j<24;j++){
     const a=j*Math.PI/12
     mount(actor,kind,2.35*a,a)
     // Ambas ruedas, con el cuadro rígido, en dos niveles contiguos.
     const floor={height:(x,y)=>y>0?.093:-.012}
     const support=wheelSupport(floor,0,0,0,kind,{})
     root.position.z=support.height
     root.rotation.x=support.pitch
     animate(a,0,kind)
     check(root.getObjectByName('casco').visible===(kind==='Moto'),'La protección no corresponde al vehículo')
     for(let i=0;i<2;i++){
       const wheel=local(actor.vehicle,0,i?.38:-.38,cycleSize.wheel)
       const bottom=wheel.z-cycleSize.wheel*cycleScale(kind)
       error.wheel=Math.max(error.wheel,metresPerUnit*Math.abs(bottom-floor.height(wheel.x,wheel.y)))
       if(pegs.length)error.peg=Math.max(error.peg,stride(sole(i),local(pegs[i],(i?1:-1)*.021/.101,0,.5)))
       if(pedals.length)error.pedal=Math.max(error.pedal,stride(sole(i),local(pedals[i],0,0,.5)))
       error.grip=Math.max(error.grip,stride(palm(i),local(grips[i])))
     }
   }
   actor.vehicle.removeFromParent();actor.vehicle=null
   root.position.z=0;root.rotation.x=0
 }
 // La altura en el centro del cuerpo es insuficiente al salvar un bordillo.
 // Girar el actor junto con el escalón y revisar ambos pies en cada fase.
 for(const angle of [0,.812,2.63]){
   const dx=Math.cos(angle),dy=Math.sin(angle)
   root.rotation.z=angle
   const floor={height:(x,y)=>x*dx+y*dy>.003?.015:-.007}
   root.position.z=floor.height(0,0)
   for(let j=0;j<36;j++){
     const t=j*Math.PI/18
     actor.animate(t*285,true,false,false,false,null,null,t,1,0,floor)
     root.updateMatrixWorld();poses++
     let contact=Infinity
     for(let i=0;i<2;i++){
       const p=sole(i)
       const d=(p.z-floor.height(p.x,p.y))*metresPerUnit
       contact=Math.min(contact,d)
     }
     error.curb=Math.max(error.curb,Math.abs(contact))
     // Comprobar también el apoyo de la contera en la fase de carga.
     const cane=root.getObjectByName('apoyo')
     if(cane?.visible){
       const a=local(cane)
       const rise=metresPerUnit*(a.z-floor.height(a.x,a.y))
       error.tip=Math.max(error.tip,-rise,stride(palm(1),local(cane,0,0,.545)))
     }
   }
   actor.animate(0,false,false,false,false,null,null,0,0,0,floor)
   root.updateMatrixWorld();poses++
   for(let i=0;i<2;i++){
     const p=sole(i)
     error.shoe=Math.max(error.shoe,Math.abs(p.z-floor.height(p.x,p.y))*metresPerUnit)
   }
   root.rotation.z=0;root.position.z=0
 }
 for(let j=0;j<36;j++){
   const t=j*Math.PI/18
   for(const gait of [1,2]){
     animate(t,gait,null)
     const a=sole(0).z,b=sole(1).z
     const cane=root.getObjectByName('apoyo')
     if(cane?.visible)error.cane=Math.max(error.cane,stride(palm(1),local(cane,0,0,.545)))
     error.step=Math.max(error.step,Math.abs(Math.min(a,b))*metresPerUnit)
   }
   animate(t,0,null,'En la huerta')
   const shaft=root.getObjectByName('azada')
   for(let i=0;i<2;i++)error.hoe=Math.max(error.hoe,stride(palm(i),local(shaft,0,0,i?.672:.436)))
   animate(t,0,null,'Barriendo')
   const broom=root.getObjectByName('escoba')
   check(broom.visible&&!shaft.visible,'La azada sigue presente al cambiar de trabajo')
   for(let i=0;i<2;i++)error.broom=Math.max(error.broom,stride(palm(i),local(broom,0,0,i?.801:.68)))
   animate(t,0,null,'Bebiendo agua')
   const cup=root.getObjectByName('vaso')
   error.cup=Math.max(error.cup,stride(palm(0),local(cup)))
   animate(t,0,null,'Comiendo')
   const meal=root.getObjectByName('mesa')
   error.spoon=Math.max(error.spoon,stride(palm(1),local(meal.children[3])))
   animate(t,0,null,'Estudios')
   const book=root.getObjectByName('clase')
   for(let i=0;i<2;i++)error.book=Math.max(error.book,stride(palm(i),local(book,i?.134:-.134)))
   animate(t,1,null,'Transportando mercancía')
   const crate=root.getObjectByName('caja')
   for(let i=0;i<2;i++)error.crate=Math.max(error.crate,stride(palm(i),local(crate,i?.157:-.157)))
   animate(t,1,null,'Llevando harina a la tienda')
   const scale=root.scale
   const grips=[]
   barrow((mesh,color,x,y,z,w,d,h)=>{
     if(Math.abs(w-.068)<1e-5&&Math.abs(d-.022)<1e-5)
       grips.push(new Vector3(y,-x,z))
   },'harina',t,wheelbarrow.gripReach*scale.y,wheelbarrow.gripHeight*scale.z,true)
   check(grips.length===2,'Faltan asas de la carretilla')
   for(let i=0;i<2;i++)error.barrow=Math.max(error.barrow,stride(palm(i),grips[i]))
   animate(t,0,null,'Alimentando gallinas')
   const bucket=root.getObjectByName('corral')
   error.bucket=Math.max(error.bucket,stride(palm(0),local(bucket,0,0,.132)))
   animate(t,0,null,'Ordeñando')
   const milk=root.getObjectByName('ordeño')
   check(milk.visible&&!bucket.visible,'El balde anterior sigue en pantalla')
   for(let i=0;i<2;i++){
     const p=palm(i)
     const target=new Vector3((i?1:-1)*milking.halfGrip,milking.side-milking.distance,
       milking.height+.008*Math.sin(t*1.14+n*148+i*Math.PI))
     error.milk=Math.max(error.milk,stride(p,target))
     check(p.z>local(milk,0,0,.14).z&&Math.abs(p.y-local(milk).y)*metresPerUnit<.03,'La mano debe permanecer sobre el balde')
   }
   animate(t,0,null,'Sirviendo comidas')
   const tray=root.getObjectByName('bandeja')
   for(let i=0;i<2;i++)error.tray=Math.max(error.tray,stride(palm(i),local(tray,i?.169:-.169)))
   animate(t,0,null,'Atendiendo el café')
   const coffee=root.getObjectByName('café')||root.getObjectByName('pocillos')
   if(coffee.name==='café'){
     const [pot,mug,stream]=coffee.children
     error.coffee=Math.max(error.coffee,stride(palm(0),local(pot)),stride(palm(1),local(mug)))
     if(stream.visible){
       const from=local(pot,.193,0,.069),to=local(mug,-.051,0,.032)
       error.stream=Math.max(error.stream,stride(from,local(stream,0,0,.5)),stride(to,local(stream,0,0,-.5)))
       check(from.z>to.z,'El café debe caer hacia la taza')
     }
   }else for(let i=0;i<2;i++)error.tray=Math.max(error.tray,stride(palm(i),local(coffee,i?.169:-.169)))
   animate(t,0,null,'Atendiendo accidente')
   const help=root.getObjectByName('ayuda')
   for(let i=0;i<2;i++)error.kit=Math.max(error.kit,stride(palm(i),local(help.children[i+2])))
   animate(t,0,null,null)
   check([shaft,broom,cup,meal,book,crate,tray,coffee,help,milk,bucket].every(o=>!o.visible),'Objeto sin tarea visible')
 }
}
// En el último paso, BESA reinicia el progreso y registra el resultado.
// Verificar la malla que llega del lote completo, incluida esa transición.
const scene=new Scene(),people=crowd(scene,new DirectionalLight())
const person={uid:'C74',age:36,sex:'M'}
const m={...anchor(person),person}
scene.add(m.root)
for(const [action,effect,expected] of [
 ['Cosechando','','cosecha'],['Cosechando','harvest','cosecha'],
 ['Revisando','harvest','lupa'],['Sembrando','','siembra']
]){
 Object.assign(person,{action,effect})
 m.working=!effect
 people.collect(m,95,m)
 people.draw(1000)
 check(m.rig.root.getObjectByName(expected)?.visible,'Acción incorrecta al terminar '+action)
}
window.anatomy={poses,error,adultHeight:[Math.min(...heights),Math.max(...heights)]}
