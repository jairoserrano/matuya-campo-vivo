import {stature,cycleScale,cycleSize,hipOnBike,walkCycle} from './medidas.js'
import {pace,ankleAt,bendLeg,pelvisHeight,atRest} from './pisada.js'
// El ancla conserva escala, orientación, selección y colisiones aunque cambie
// la representación. Solo se articulan en detalle las personas cercanas.
import * as T from 'three'
import {appearance,character,signature} from './personajes.js'
import {anatomyReady,anatomyMaterial} from './rostros.js'
import {mount,wheelSupport} from './movilidad.js'
import {cycleFinish,cycleTint} from './perfiles-ciclos.js'
import {wheelShadows} from './rodaje.js'
import {advance,playback} from './marchas.js'
import {texture} from './superficies.js'
import {instances} from './instancias.js'
import {jointMaterial,threads,legSmall,tunicSmall} from './cuerpo.js'
import {skirtMaterial} from './faldas.js'
import {workSpace} from './frente.js'
import {rowStep} from './faena.js'
import {approach,atCounter} from './filas.js'
import {settle} from './asientos.js'
import {cross} from './umbral.js'
import {rescue,carriedPatient} from './rescate.js'
import {practice,recreation,hasBall} from './recreo.js'
import {ballStep,radius as ballRadius} from './balon.js'
import {jugglingFoot} from './dominadas.js'

export function anchor(person){
 const root=new T.Group(),look=appearance(person)
 root.scale.copy(stature(look.scale))
 root.userData.uid=person.uid
 return {root,look,signature:signature(person)}
}

export function step(m,now,space,dt,floor,stopped){
 if(m.leaving){
   m.root.userData.absent=false
   m.root.userData.bike=null
   if(cross(m,m.leaving,now,dt,floor,stopped))pace(m,dt,false)
   else{m.leaving=null;m.indoor=m.root.userData.indoors=true}
   return
 }
 if(m.arriving){
   if(cross(m,m.arriving,now,dt,floor,stopped)){
     m.root.userData.absent=false
     pace(m,dt,false)
     return
   }
   m.arriving=null
 }
 const pos=m.root.position
 pos.x=m.baseX;pos.y=m.baseY
 if(m.transfer?.projected){
   m.moving=m.transfer.moving
   m.transfer.projected=false
 }else m.moving=!stopped&&advance(m,playback(m.packet,now))
 m.root.userData.absent=m.absent
 if(m.absent){m.rowOffset=null;return}
 if(m.row||m.rowOffset||m.rowStep||m.rowAngle!=null)rowStep(m,dt,stopped,space)
 if(m.service?.seat||m.cleanup||m.rest||m.approach)approach(m,dt,stopped)
 space.place(m,stopped?0:dt,floor)
 m.root.userData.bike=m.bike
 pos.z=m.bike?
   wheelSupport(floor,pos.x,pos.y,m.root.rotation.z,m.person.riding,m.bike).height:
   floor.height(pos.x,pos.y)
 if(!m.indoor&&!m.unplaced){
   // Al recuperar el paso tras ceder, la ruta puede haber terminado
   // antes de que los pies lleguen a su destino.
   if(!stopped&&(Math.abs(m.vx)>.001||Math.abs(m.vy)>.001))m.moving=true
   pace(m,dt,stopped)
 }
 if(m.service)atCounter(m)
 if(m.rest)settle(m,dt,stopped)
 if(m.cleanup)m.cleanup.settled=!m.moving&&Math.hypot(pos.x-m.cleanup.x,pos.y-m.cleanup.y)<.081
}

// Un lote por geometría. No se duplica la geometría de los retratos, ni se
// mantienen en el árbol de Three los esqueletos de toda la población.
function batches(scene,lights){
 const cloth=new T.MeshStandardMaterial({roughness:.92})
 const weave=threads(new T.MeshStandardMaterial({roughness:.98}))
 const hair=threads(new T.MeshStandardMaterial({roughness:.67}),true)
 // Sumamos la luz tenue de las guirnaldas solo en los personajes. Se
 // calcula por vértice y se reutilizan los lotes tanto de día como de noche.
 if(lights)for(const m of [cloth,weave,hair]){
   const before=m.onBeforeCompile
   m.customProgramCacheKey=()=>m===weave?'calle:tejido':m===hair?'calle:flequillo':'calle:base'
   m.onBeforeCompile=(shader,renderer)=>{
     before.call(m,shader,renderer)
     shader.uniforms.booths=lights
     shader.vertexShader='uniform vec3 booths[4];varying float glow;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
       #include <begin_vertex>
       glow=0.;
       if(booths[0].z>0.){
         vec3 point=(instanceMatrix*vec4(position,1.)).xyz;
         for(int j=0;j<4;j++){
           vec3 d=abs(vec3(booths[j].xy,.81)-point);
           d.x=max(0.,d.x-.89);
           glow+=booths[j].z*(1.-smoothstep(.16,1.47,length(d)));
         }
       }
     `)
     shader.fragmentShader='varying float glow;\n'+shader.fragmentShader.replace('#include <lights_fragment_end>',
       '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(.68,.32,.102)*glow;')
   }
 }
 const {add,begin,finish}=instances(scene)
 const eye=new T.MeshStandardMaterial({roughness:.39,vertexColors:true})
 const leather=new T.MeshStandardMaterial({roughness:.67,vertexColors:true})
 const skin=jointMaterial(cloth),head=anatomyMaterial(cloth),hand=anatomyMaterial(cloth,true)
 const shirt=jointMaterial(weave)
 const skirt=skirtMaterial(weave)
 shirt.customProgramCacheKey=()=>'cuerpo:camisa'
 // También se usan colores RGB por vértice para ojos, balones y panes.
 // Según la hora puede no haber ninguno visible desde el plano general.
 const closeups=[weave,hair,skin,shirt,skirt,hand,eye,leather].map(material=>({material}))
 closeups.push({material:head,alpha:true},{material:cycleFinish,alpha:true})
 return {begin,finish,closeups,add(geo,matrix,color,material=geo.userData.woven?weave:geo.userData.hair?hair:cloth,joint){
   const surface=geo.userData.eye?eye:geo.userData.drape?skirt:geo.userData.channels===4?head:geo.userData.channels===1?hand:joint?(geo.userData.woven?shirt:skin):material
   add(geo,matrix,color,geo.userData.ball||geo.userData.crust?leather:surface,joint)
 }}
}

// Cupos independientes para la pose completa y la malla facial más fina.
// Cada nivel limita trabajo del visor y mantiene las mismas anclas y rutas.
const levels=[
 {bodies:8,faces:1,bodyPx:72,facePx:245},
 {bodies:18,faces:4,bodyPx:54,facePx:192},
 {bodies:32,faces:12,bodyPx:44,facePx:154},
 {bodies:40,faces:16,bodyPx:37,facePx:128}
]
export function crowd(scene,sun,floor,lights,physics,passers){
 const tools=workSpace(physics,floor,passers)
 const relief=rescue(floor,physics)
 const sports=practice(passers,physics,floor)
 let profile=levels[2],selected=null,reach=1
 function quality(q=1,distance=1){
   profile=levels[q<.27?0:q<.78?1:q<1.16?2:3]
   reach=distance
 }
 function select(uid=null){selected=uid}
 const {add,begin,finish,closeups}=batches(scene,lights)
 const globe=new T.SphereGeometry(1,8,5).rotateX(Math.PI/2)
 const coat=new T.CylinderGeometry(.91,1,1,8).rotateX(Math.PI/2)
 const low=new T.IcosahedronGeometry(1)
 const pixel=new T.OctahedronGeometry(1)
 const circle=new T.CircleGeometry(1,12)
 const falloff=texture(64,64,ctx=>{
   const gradient=ctx.createRadialGradient(32,32,0,32,32,32)
   gradient.addColorStop(0,'#fff')
   gradient.addColorStop(.34,'#ffffffc0')
   gradient.addColorStop(1,'#ffffff00')
   ctx.fillStyle=gradient;ctx.fillRect(0,0,64,64)
 })
 const shade=new T.MeshBasicMaterial({color:0x151910,map:falloff,transparent:true,opacity:.49,depthWrite:false})
 const direction=new T.Vector3()
 const contact=new T.Vector3()
 const part=new T.Object3D(),matrix=new T.Matrix4(),tint=new T.Color()
 const full=new Set(),candidates=[]
 let base
 function piece(geometry,color,x,y,z,w,d,h,angle=0,joint){
   part.position.set(x,y,z);part.scale.set(w,d,h);part.rotation.x=angle
   part.updateMatrix()
   matrix.multiplyMatrices(base,part.matrix)
   if(geometry===circle)add(circle,matrix,null,shade)
   else add(geometry,matrix,tint.setHex(color),undefined,joint)
 }
 const leg=new T.Object3D(),knee=new T.Object3D(),foot=new T.Object3D()
 const target={y:0,z:0,pitch:0}
 function silhouette(m,clock){
   const {n,skin,hair,shirt,trim,hat,pants,baby,skirt,elder,age}=m.look
   const {strength=0,seated,size}=m
   const near=size*reach>=13
   const riding=m.person.riding,scale=m.root.scale
   const running=m.person.gait==='Corriendo'
   const stride=seated?0:walkCycle*(running?1.27:elder?.76:1)*.25*strength
   const phase=n+(m.phase||0),cycle=phase/(2*Math.PI)%1
   const ratio=riding?cycleScale(riding):0
   // Cuando se libera la cara y el esqueleto, conservar el mismo vuelo
   // y la misma zancada. A unos píxeles de diámetro basta la esfera del lote.
   const play=near&&hasBall(m)?ballStep(m.juggle??={},m.root,clock,m.moving,n,floor):null
   const hip=play?.485:riding?ratio*hipOnBike(riding,scale.z)/scale.z:seated?m.bench+.057:pelvisHeight(cycle,stride,running)
   const lift=hip-.503
   // Mantener la zancada y los brazos en la banda extendida, sin enviar
   // 64 caras por cada segmento que ocupa uno o dos píxeles.
   const ball=near&&size>=13?globe:low
   if(play)piece(ball,0xf3f1e5,play.x,play.y,play.z,ballRadius/scale.x,ballRadius/scale.y,ballRadius/scale.z)
   if(baby){
     const s=age===0?.86:1
     // Misma posición y tamaño de la manta reclinada de vestuario.js.
     piece(ball,trim,0,-.015,.112,.215*s,.365*s,.07,.203)
     piece(ball,0xefe4ca,0,-.05*s,.157+.133*s,.148*s,.107*s,.246*s,-1.17)
     piece(ball,skin,0,.205*s,.157+.232*s,.101*s,.099*s,.121*s,-1.17)
     piece(ball,hair,0,.24*s,.157+.206*s,.097*s,.102*s,.08*s,-1.17)
     return
   }
   if(riding){
     // Las ruedas y el cuadro comparten los lotes del resto de la multitud.
     // También se distingue al conductor cuando el mapa usa siluetas.
     const y=ratio/m.root.scale.y,z=ratio/m.root.scale.z
     for(const sign of [-1,1])piece(ball,0x252e34,0,sign*.38*y,.19*z,.065,.19*y,.19*z)
     if(m.enamelKind!==riding){
       m.enamelKind=riding
       m.enamel=cycleTint(riding,m.root.userData.uid).getHex()
     }
     piece(low,m.enamel,0,0,.315*z,.12,.385*y,.145*z)
   }
   if(size*reach<8){
     // Silueta de dos piezas. Solo bajo seis píxeles se refuerza el color
     // del torso para que las personas sigan siendo localizables en el mapa.
     const w=size<6?.27:.21
     piece(low,shirt,0,0,.43+lift*.5,w,.17,.45+lift*.5)
     piece(pixel,hat===1?0xffdb80:hat===2?trim:hat===3?0xe9dbab:hair,0,0,.918+lift,w*.92,.19,.18)
     return
   }
   const lean=riding?.46:seated?.19:elder?.092:.015+strength*(running?.15:.046)
   const sy=-.262*Math.sin(lean),sz=hip+.262*Math.cos(lean)
   const swing=seated?0:strength*Math.cos(phase)
   if(!near)piece(low,pants,0,0,.26+lift*.5,.126,.109,.261+lift*.5)
   else for(const side of [-1,1]){
     const x=(riding?.09:.061)*side
     if(riding){
       const bike=riding==='Bicicleta'
       const turn=m.crank||0
       target.y=(bike?-side*cycleSize.crank*Math.sin(turn):cycleSize.pegY)*ratio/scale.y+.026
       target.z=(bike?cycleSize.wheel+side*cycleSize.crank*Math.cos(turn)+.0085:cycleSize.pegZ)*ratio/scale.z+.043
       target.pitch=0
     }else if(play){
       jugglingFoot(target,side<0?play.turn:(play.turn+.5)%1,play.stride)
     }else if(seated){
       target.y=m.bench?-.235:-.371;target.z=.043;target.pitch=0
     }else ankleAt(target,side<0?cycle:(cycle+.5)%1,stride,strength,running)
     bendLeg(leg,knee,foot,hip,target.y,target.z,target.pitch)
     piece(legSmall,skirt?skin:pants,x,0,hip,1,1,1,leg.rotation.x,knee)
     piece(ball,0x423327,x,target.y-.032,target.z,.049,.088,.043,target.pitch)
     const angle=seated?-.8:-.02-side*swing*(running?.77:.53)
     const ey=sy+.155*Math.sin(angle),ez=sz-.155*Math.cos(angle)
     const bend=angle-(seated?.43:.13+strength*(running?.98:.32))
     piece(ball,shirt,.137*side,(sy+ey)*.5,(sz+ez)*.5,.047,.055,.11,angle)
     piece(ball,skin,.15*side,ey+.078*Math.sin(bend),ez-.078*Math.cos(bend),.032,.038,.11,bend)
   }
   if(skirt)piece(coat,trim,0,seated?-.102:0,seated?hip:hip-.095,.16,seated?.064:.133+.24*stride,.22,seated?-1.44:0)
   if(near)piece(tunicSmall,shirt,0,0,hip,1,1,1,lean)
   else piece(coat,shirt,0,0,.646+lift,.165,.107,.328)
   const y=-.419*Math.sin(lean)-.018,z=hip+.416*Math.cos(lean)
   piece(ball,skin,0,y,z,.074,.078,.086)
   piece(ball,hair,0,y+.019,z+.041,.077,.074,.053)
   if(riding==='Moto')piece(ball,0x2b4c58,0,y,z+.06,.103,.114,.082)
   else if(hat){
     const c=hat===2?shirt:hat===1?0xf5c374:0xe9dbab
     piece(coat,c,0,y-(hat===2?.043:0),z+.063,hat===2?.081:.149,.135,.018)
     piece(coat,hat===3?0x5a402b:c,0,y,z+.091,.079,.079,.063)
   }
 }
 function shadeAt(x,y,w,d,angle=0){
   const z=floor.height(x,y)
   matrix.makeRotationZ(angle).scale(part.scale.set(w,d,1)).setPosition(x,y,z+.003)
   add(circle,matrix,null,shade)
 }
 function copyPart(o){
   if(!o.isMesh||o.material.transparent)return
   if(o.geometry.userData.cycle)
     return add(o.geometry,o.matrixWorld,o.userData.enamel??o.material.color,cycleFinish)
   add(o.geometry,o.matrixWorld,o.material.color,undefined,o.userData.joint)
   if(!floor||!(o.userData.sole||o.userData.ball))return
   const {x,y,z}=contact.setFromMatrixPosition(o.matrixWorld)
   const ball=!!o.userData.ball
   const h=z-floor.height(x,y)
   if(h>(ball?.22:.062))return
   const v=o.matrixWorld.elements
   shadeAt(x,y,ball?.048+.12*h:.044,ball?.048+.12*h:.071,Math.atan2(v[1],v[0]))
 }
 function detailed(m,clock,medium){
   if(!m.rig||m.rig.anatomy!==anatomyReady()||m.rig.medium!==medium){
     m.rig=character({...m.person,uid:m.root.userData.uid},true,true,true,medium)
     full.add(m)
   }
   const rig=m.rig
   rig.root.userData.juggle=hasBall(m)?m.juggle??={}:null
   rig.root.userData.service=m.service
   rig.root.userData.cleanup=m.cleanup
   rig.root.userData.bench=m.bench||0
   rig.root.position.copy(m.root.position)
   rig.root.quaternion.copy(m.root.quaternion)
   if(m.bike?.pitch)rig.root.rotateX(m.bike.pitch)
   const p=m.person
   const riding=p.riding
   if(rig.vehicle&&riding&&riding!==rig.kind){
     rig.vehicle.removeFromParent()
     rig.vehicle=null
   }
   if(riding)rig.kind=riding
   mount(rig,riding,m.roll||0,m.crank||0)
   if(relief.defer(m))return
   const carry=p.action==='En camino'&&p.assignment?.startsWith('Llevando ')&&!riding
   // El efecto de cosechar no confirma que la próxima siembra ya haya empezado.
   const watching=m.watch&&recreation(p.action)
   const hauling=m.root.userData.hauling
   const action=hauling?'Llevando '+hauling:hauling===null&&(carry||p.action?.startsWith('Llevando '))?'En camino':carry?p.assignment:watching?(p.action==='En la cancha'&&!m.moving?'Torneo de fútbol':null):p.action
   const approaching=m.cleanup&&!m.cleanup.settled
   rig.animate(clock,m.moving,p.gait==='Corriendo',m.seated,m.working,riding,
     approaching?null:action,m.phase||0,m.strength,m.crank||0,floor,m.confined)
   rig.root.updateMatrixWorld()
   rig.root.traverseVisible(copyPart)
 }
 function collect(m,size,tracked){
   size*=m.root.scale.z
   m.size=size
   m.seated=!!m.person.riding||m.person.action===carriedPatient||!m.moving&&(m.rest?m.rest.settled:!m.standing&&(m.resting||atRest(m.person.action)))
   m.bench=m.seated&&m.rest?.height?m.rest.height*m.rest.blend/m.root.scale.z:0
   m.focused=m===tracked||!!selected&&m.root.userData.uid===selected
   const weight=(m.person.riding?1.55:1)*(m.rig?(m.rig.medium?1.03:1.065):1)
   m.priority=m===tracked?Infinity:m.focused?Number.MAX_VALUE:size*weight
   candidates.push(m)
 }
 function draw(clock,budget=profile.bodies,threshold=profile.bodyPx/reach){
   begin()
   tools.begin()
   const player=sports(clock)
   if(player&&player.size>=22)player.priority=Math.max(player.priority,Number.MAX_VALUE/2)
   for(const item of full)item.close=false
   candidates.sort((a,b)=>b.priority-a.priority)
   const limit=Math.min(candidates.length,budget)
   // El detalle facial compite sólo entre los esqueletos cercanos. En una
   // aglomeración, reservar el mayor coste a los que ocupan más pantalla.
   const portraits=Math.max(1,Math.min(profile.faces,Math.ceil(budget*profile.faces/profile.bodies)))
   direction.subVectors(sun.target.position,sun.position)
   const length=Math.min(1.32,Math.hypot(direction.x,direction.y)/Math.max(1,-direction.z))
   const angle=Math.atan2(direction.y,direction.x)
   const dx=.38*length*Math.cos(angle),dy=.38*length*Math.sin(angle)
   let count=0,faces=0
   for(const m of candidates){
     const root=m.root
     const close=count<limit&&(m.priority>=(m.rig?threshold*.88:threshold)||m.person.riding&&m.size*reach>=24)
     if(close)tools.align(m,clock)
     root.updateMatrix()
     base=root.matrix
     piece(circle,null,0,0,.006,.36,.27,1)
     if(floor&&m.bike&&m.size>14){
       const {x,y}=root.position
       wheelShadows(x,y,root.rotation.z,close?m.bike.pitch:0,m.person.riding,shadeAt)
     }
     if(m.size>=11&&sun.intensity>.9){
       // Proyección suave sobre el suelo, sin volver a generar el mapa
       // de sombras del pueblo cada vez que un habitante da un paso.
       const s=root.scale.z,p=root.position
       matrix.makeRotationZ(angle).scale(part.scale.set(s*(.24+.43*length),s*.22,1))
       matrix.setPosition(p.x+dx*s,p.y+dy*s,p.z+.005)
       add(circle,matrix,null,shade)
     }
     if(close){
       count++
       const fullFace=faces<portraits&&(m.focused||m.size*reach>=profile.facePx*(m.rig&&!m.rig.medium?.80:1))
       if(fullFace)faces++
       detailed(m,clock,!fullFace)
       m.close=true
     }else{
       m.close=false
       silhouette(m,clock)
     }
   }
   // También soltar referencias cuando desaparece una familia de la vista.
   for(const m of full){
     if(!m.close||!m.root.parent||!m.root.visible){
       m.rig=null
       full.delete(m)
     }
   }
   relief.draw(clock,copyPart)
   candidates.length=0
   finish()
 }
 return {collect,draw,quality,select,episodes:relief.update,closeups}
}

// Prueba de selección contra el cuerpo, independiente del nivel de detalle.
export function hitPerson(ray,roots,view,physics,tracked){
 const a=new T.Vector3(),b=new T.Vector3(),point=new T.Vector3()
 let best=Infinity,uid
 for(const root of roots){
   if(!root.visible||view.pixels(root.position)<6)continue
   a.copy(root.position);b.copy(a)
   const radius=Math.max(root.scale.x*.24,3.5/Math.max(1,view.pixels(root.position)))
   a.z+=.17*root.scale.z;b.z+=.94*root.scale.z
   if(ray.distanceSqToSegment(a,b,point)>radius*radius)continue
   const distance=point.distanceToSquared(ray.origin)
   if(distance>=best||root!==tracked?.root&&physics.occluded(ray.origin,point))continue
   best=distance;uid=root.userData.uid
 }
 return uid
}
