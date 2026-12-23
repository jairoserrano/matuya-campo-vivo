// Contactos sobre las matrices asentadas en el cuadro de tamaño fijo.
// El pasajero no puede heredar el manillar y los pedales del conductor.
import {Vector3,Matrix4,Box3,Raycaster} from 'three'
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
 const stats={poses:0,grip:0,foot:0,crew:0,frame:0,shirt:Infinity}
 const inv=new Matrix4()
 const bounds=new Box3().setFromObject(frame)
 for(const p of [bounds.min,bounds.max])
   assert(Math.abs(p.x)*scale<=.17*metresPerUnit&&Math.abs(p.y)*scale<=.34*metresPerUnit&&
     p.z>=-.00001,'Algún apoyo rebasa la mototaxi')
 // Sin techo: ninguna pieza llega al hombro de quienes van sentados.
 stats.frame=bounds.max.z
 assert(stats.frame<.80,'La mototaxi no lleva techo ni postes: '+stats.frame)
 const ray=new Raycaster(new Vector3(),new Vector3(0,0,-1))
 for(const y of [0,passengerSeat.y]){
   ray.ray.origin.set(0,y,.65)
   const hit=ray.intersectObject(frame.getObjectByName('Sillín'))[0]
   assert(hit&&hit.point.z>.53&&hit.point.z<.556,'Falta tapizado en el asiento')
 }
 for(const passenger of [false,true]){
   const grips=named(passenger?'asidero':'puño'),pegs=named(passenger?'estribo trasero':'estribo')
   assert(grips.length===2&&pegs.length===2&&!named('montante').length,'Faltan apoyos de mototaxi')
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
         stats.shirt=Math.min(stats.shirt,scale*distance(p.applyMatrix4(inv)))
       })
     }
     vertices(helmet,p=>{stats.crew=Math.max(stats.crew,p.z*cycleScale('Moto'))})
     stats.poses++
     disposeTaxi(root)
   }
 }
 // El choque con el visitante llega hasta los cascos (transito.js), no hasta una lona.
 assert(stats.grip<.001&&stats.foot<.001&&stats.shirt>0&&stats.crew>.6&&stats.crew<=.63,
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
