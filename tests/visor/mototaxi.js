// Contactos sobre las matrices asentadas en el cuadro de tamaño fijo.
// El pasajero no puede heredar el manillar y los pedales del conductor.
import {Vector3,Line3,Matrix4,Box3,Raycaster} from 'three'
import {taxiFrame,taxiOccupant,taxi,disposeTaxi} from '../../web/mototaxi.js'
import {metresPerUnit,cycleScale,passengerSeat} from '../../web/medidas.js'
import {shirtEnvelope} from './contactos.js'

const assert=(ok,msg)=>{if(!ok)throw Error(msg)}
const position=(obj,x=0,y=0,z=0)=>new Vector3(x,y,z).applyMatrix4(obj.matrixWorld)
const scale=metresPerUnit*cycleScale('Moto')
const person=i=>({uid:'C'+i,age:[18,32,57,74][i%4],sex:i%3?'F':'M'})
function vertices(obj,visit){
 const v=new Vector3()
 obj.traverseVisible(mesh=>{
   if(!mesh.isMesh||mesh.material.transparent)return
   const p=mesh.geometry.attributes.position
   for(let j=0;j<p.count;j++)visit(v.fromBufferAttribute(p,j).applyMatrix4(mesh.matrixWorld))
 })
}

export function taxiTest(){
 const frame=taxiFrame()
 frame.updateMatrixWorld()
 const named=name=>frame.children.filter(o=>o.name===name)
 const rods=[...named('montante'),...named('montante delantero')].map(o=>
   new Line3(position(o,0,0,-.5),position(o,0,0,.5)))
 const stats={poses:0,grip:0,foot:0,post:Infinity,roof:Infinity,shirt:Infinity}
 const v=new Vector3(),inv=new Matrix4()
 const bounds=new Box3().setFromObject(frame)
 for(const p of [bounds.min,bounds.max])
   assert(Math.abs(p.x)*scale<=.17*metresPerUnit&&Math.abs(p.y)*scale<=.34*metresPerUnit&&
     p.z*scale<=.74*metresPerUnit&&p.z>=-.00001,'El techo o algún apoyo rebasa la mototaxi')
 const cover=frame.children.find(o=>o.geometry?.name==='Lona y respaldo de mototaxi')
 const ray=new Raycaster(new Vector3(),new Vector3(0,0,1))
 let roofError=0
 for(let j=-5;j<=5;j++)for(let k=-4;k<=4;k++){
   const x=.054*j,y=.035+.104*k
   ray.ray.origin.set(x,y,.81)
   const hit=ray.intersectObject(cover)[0]
   const expected=1.284-.52*x*x-.032*(y-.035)**2
   assert(hit,'Hueco en la lona de la mototaxi')
   roofError=Math.max(roofError,scale*Math.abs(hit.point.z-expected))
 }
 assert(roofError<.003,'La lona no respeta la altura interior')
 ray.ray.direction.z=-1
 for(const y of [0,passengerSeat.y]){
   ray.ray.origin.set(0,y,.65)
   const hit=ray.intersectObject(frame.getObjectByName('Sillín'))[0]
   assert(hit&&hit.point.z>.53&&hit.point.z<.556,'Falta tapizado en el asiento')
 }
 for(const passenger of [false,true]){
   const grips=named(passenger?'asidero':'puño'),pegs=named(passenger?'estribo trasero':'estribo')
   assert(grips.length===2&&pegs.length===2&&rods.length===4,'Faltan apoyos de mototaxi')
   for(let j=1;j<=72;j++){
     const {root,feet,arms,body}=taxiOccupant(person(j),passenger)
     const helmet=root.getObjectByName('casco')
     assert(helmet.visible,'Falta el casco en la mototaxi')
     root.updateMatrixWorld()
     const distance=shirtEnvelope(body)
     inv.copy(body.matrixWorld).invert()
     for(let i=0;i<2;i++){
       const sole=position(feet[i],0,-.026,-.043)
       const hand=position(arms[i].children[0],0,0,-.151)
       const peg=position(pegs[i],passenger?0:(i?1:-1)*.021/.101,0,.5)
       stats.foot=Math.max(stats.foot,scale*sole.distanceTo(peg))
       stats.grip=Math.max(stats.grip,scale*hand.distanceTo(position(grips[i])))
       vertices(arms[i],p=>{
         for(const rod of rods){
           rod.closestPointToPoint(p,true,v)
           stats.post=Math.min(stats.post,scale*(v.distanceTo(p)-.012))
         }
         stats.shirt=Math.min(stats.shirt,scale*distance(p.applyMatrix4(inv)))
       })
     }
     vertices(helmet,p=>{
       const height=1.284-.52*p.x*p.x-.032*(p.y-.035)**2
       stats.roof=Math.min(stats.roof,scale*(height-p.z))
     })
     stats.poses++
     disposeTaxi(root)
   }
 }
 stats.roof-=roofError
 assert(stats.grip<.001&&stats.foot<.001&&stats.shirt>0&&stats.post>.01&&stats.roof>.03,
   'Intersección o apoyo fuera de lugar '+JSON.stringify(stats))
 const g=taxi([person(2),person(4)])
 const count=()=>{
   let n=0
   g.traverseVisible(part=>{if(part.isMesh)n++})
   return n
 }
 assert(count()===1,'El taxi lejano debe usar un único lote')
 const size=g.userData.distance
 size(55)
 const crew=g.children.find(o=>o.geometry?.userData.privatePose)
 assert(crew?.visible&&count()<12,'Los dos ocupantes deben compartir un único lote estático')
 const tris=g.children.reduce((n,o)=>n+(o.visible&&o.isInstancedMesh?o.geometry.index.count*o.count/3:0),0)
 assert(tris>0&&tris<=7500,'Presupuesto de mototaxi sin ocupantes excedido')
 size(40);assert(crew.visible,'Parpadeo en el cambio de detalle')
 size(26);assert(!crew.visible&&count()===1,'Quedaron ocupantes duplicados')
 size(130);assert(crew.visible,'Se reconstruye la geometría al acercarse')
 let disposed=0
 crew.geometry.addEventListener('dispose',()=>disposed++)
 disposeTaxi(g)
 assert(disposed===1,'Geometría retenida al terminar el viaje')
 return stats
}
