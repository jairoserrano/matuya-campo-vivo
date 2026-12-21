import {threads,face,neck,neckSmall,shoe,shoeSmall,sole,soleSmall,shoeCollar,lace,clothSkirt,armSkin,legSkin,armMedium,legMedium,boot,bootBand,fitLimb} from './cuerpo.js'
import {fitSkirt,skirtLeg} from './faldas.js'
import {anatomyReady,requestAnatomy,stage,features,handModel,toolGrip,barGrip} from './rostros.js'
import {outfit,shirtSleeve,hatModel,helmetModel,seatedLeg,seatedLegSmall,swaddle} from './vestuario.js'
import {hairModel} from './peinados.js'
import {stature} from './medidas.js'
import {fieldPose} from './pisada.js'
import {gestures,usesHands,holding,carried} from './gestos.js'
import {speaking,openHands} from './oficios.js'
import * as T from 'three'

// Geometrías compartidas. El uid mantiene la paleta al cambiar de hogar u ocupación.
const ball=new T.SphereGeometry(1,16,12),box=new T.BoxGeometry()
const bead=new T.SphereGeometry(1,9,5)
const curve=(points,segments=16)=>new T.LatheGeometry(points.map(([x,z])=>new T.Vector2(x,z)),segments).rotateX(Math.PI/2)
const tube=curve([[0,-.5],[.92,-.5],[1,-.44],[1,.44],[.92,.5],[0,.5]])
const smile=new T.TubeGeometry(new T.QuadraticBezierCurve3(
 new T.Vector3(-.043,-.148,-.075),new T.Vector3(0,-.161,-.091),new T.Vector3(.043,-.148,-.075)),10,.0047,5,false)
const shade=new T.MeshBasicMaterial({color:0x28201b,transparent:true,opacity:.19,depthWrite:false})
const circle=new T.CircleGeometry(1,22)
const glasses=new T.TorusGeometry(.048,.005,6,24).rotateX(Math.PI/2)
const materials=new Map()
const grips=new Set(['azada','agua','lupa','cosecha','siembra'])
const portable=o=>o.visible&&grips.has(o.name)
const shirts=[0xa44835,0x32656d,0xce903c,0x416689,0x845764,0x547a5d,0xb36165,0xe6ddc6]
export const signature=r=>[r.uid,r.sex,r.age<18?r.age:stage(r.age??35),r.age>=60].join('/')

// Las variaciones de nariz, mandíbula e iris proceden de canales independientes.
// Se conserva la paleta histórica de C y R incluso si cambian de oficio.
function noise(seed){
 let n=seed|0
 n=Math.imul(n^(n>>>16),0x7feb352d)
 n=Math.imul(n^(n>>>15),0x846ca68b)
 return ((n^(n>>>16))>>>0)/4294967296
}
function number(uid){
 const n=Number(uid.slice(1))
 if(Number.isSafeInteger(n)&&n>=0)return n
 let seed=1
 for(const c of uid)seed=(Math.imul(seed,31)+c.charCodeAt(0))>>>0
 return seed
}
export function appearance(r){
 const id=number(r.uid||'C0')
 const n=id*37+(r.uid?.startsWith('R')?7:0)
 const shape=noise(n+89)*2-.99
 const eyes=[0xd6dadc,0xf5ebcb,0xd5ebee,0xf1ffef,0xe1d7d4,0xffffff][Math.floor(noise(n+123)*6)]
 const age=r.age??35,baby=age<2,child=age<12,teen=age<18,elder=age>=60,f=r.sex==='F'
 const skin=[0xa15d3b,0xc28052,0xdf9f70,0x874d34,0xc9875d][n%5]
 const dark=[0x27201d,0x493227,0x382720,0x493129,0x3d332d][Math.floor(noise(n+84)*5)]
 const gray=[0,0,0,0,0,.08,.22,.42,.63,.87][stage(age)]*(.71+.13*Math.floor(noise(n+55)*4))
 const hair=gray?new T.Color(dark).lerp(new T.Color(0xe0d6c5),gray*gray).getHex():dark
 const shirt=shirts[n%8],trim=shirts[(n+3)%7],pants=[0x25425c,0x394336,0x433749][n%3]
 const style=(id+Math.floor(n/19)+(r.uid?.startsWith('R')?1:0))%7
 const build=(n*13+Math.floor(id/5))%9
 const hat=baby?0:child?(id%4===0?2:0):[0,1,2,0,3,0,1][style]
 const curls=(style===0||style===5)&&!baby
 const width=.87+.036*build
 const weave=0xefe1bc
 const skirt=f&&!baby&&n%3!==1
 const beard=!f&&!teen&&noise(n+59)>.51
 const scale=new T.Vector3()
 scale.setScalar(baby?.56:age<6?.46+.036*age:child?.63+.017*(age-6):teen?.82+.022*(age-12):elder?.92:f?.966:1.02)
 if(!baby){
   scale.x*=width
   scale.y*=.92+.022*build
   scale.z*=.94+.021*((n+1)%7)
 }
 return {n,id,age,baby,child,teen,elder,f,skin,hair,shirt,trim,pants,style,hat,curls,build,weave,skirt,scale,shape,eyes,beard}
}
export function character(r,portrait=false,field=false,batched=false,medium=false){
 const look=appearance(r)
 const anatomy=field&&anatomyReady()
 if(field&&!anatomy&&typeof window!=='undefined')requestAnatomy()
 const flex=[],hands=[],trouserFit=[]
 const {n,id,age,baby,child,teen,elder,f,skin,hair,shirt,trim,pants,style,build,skirt,scale}=look
 const root=new T.Group(),body=new T.Group(),legs=[],arms=[],knees=[],elbows=[],feet=[]
 const shadow=new T.Mesh(circle,shade)
 shadow.scale.set(.285,.162,1);shadow.position.z=.006;root.add(shadow)
 root.add(body);root.userData.uid=r.uid
 const part=(parent,g,c,x,y,z,w,d,h)=>{
   const key=c+(g.userData.drape?0x5000000:g.userData.woven?0x1000000:g.userData.hair?0x2000000:g.userData.eye?0x4000000:g.attributes.color?0x3000000:0)
   if(!materials.has(key)){
     const m=new T.MeshStandardMaterial({color:c,vertexColors:!!g.attributes.color,roughness:g.userData.hair?.67:g.userData.eye?.39:g.attributes.color?.76:.9})
     if(g.userData.drape)m.side=T.DoubleSide
     if(g.userData.woven||g.userData.hair)threads(m,!!g.userData.hair)
     materials.set(key,m)
   }
   const o=new T.Mesh(g,materials.get(key))
   o.position.set(x,y,z);o.scale.set(w,d,h);parent.add(o);return o
 }
 const globe=(parent,c,x,y,z,s,w=s,h=s)=>part(parent,field&&s<=.079?bead:ball,c,x,y,z,s,w,h)
 let caneStick,helmet
 let hem,throat,dress
 const head=new T.Group()
 head.position.set(0,-.013,.873)
 head.scale.setScalar(baby?1.46:age<6?1.19:child?1.04:teen?.93:.885)
 body.add(head)
 const expression=anatomy?features(look,head,part,globe,box,batched,medium):null
 if(!anatomy)part(head,face,skin,0,0,0,1,1,1).name='rostro'
 const hairStart=head.children.length
 const arrangeHair=hairModel(look,head,part,medium)
 const hairdo=head.children.slice(hairStart)
 let eyes,iris
 if(!anatomy){
   eyes=new T.Group();iris=new T.Group()
   eyes.add(iris)
   head.add(eyes)
   for(const k of [-1,1]){
     globe(head,skin,k*.145,.001,-.012,.024,.031,.044)
     if(portrait)globe(head,0x974b36,k*.159,-.014,-.011,.009,.014,.028)
     globe(eyes,0xfff0df,k*.059,-.135,.002,.031,.011,.016)
     globe(iris,0x37221b,k*.059,-.145,.002,.013,.006,.015)
     globe(iris,0xfffaf6,k*.059-.004,-.151,.008,.004)
     if(f&&!baby)globe(head,0xecbb5e,k*.167,-.022,-.045,.012,.013,.021)
     if(portrait){
       globe(head,hair,k*.06,-.143,.042,.038,.011,.0075).rotation.y=k*.11
       if(elder){
         for(const z of [.072,.085])globe(head,0x885536,k*.041,-.137,z,.044,.003,.002)
       }
     }
   }
   if(portrait){
     globe(head,skin,0,-.151,-.006,.017,.016,.045).rotation.x=-.16
     globe(head,skin,0,-.165,-.034,.022,.025,.019)
     globe(head,skin,0,-.146,-.092,.028,.008,.007)
     part(head,smile,0x753b2d,0,0,0,1,1,1)
     if(elder&&!f)globe(head,hair,0,-.153,-.054,.07,.014,.015)
   }
   if(!teen&&!f&&style%3===0){
     globe(head,elder?0xb1a99e:hair,0,-.052,-.119,.125,.106,.077)
     globe(head,skin,0,-.132,-.067,.072,.022,.036)
   }
   if((elder&&id%2===0)||style===5&&!child){
     for(const k of [-1,1]){
       part(head,glasses,0x3a2822,k*.062,-.165,0,1,1,.84)
     }
     part(head,box,0x433a30,0,-.16,.013,.044,.019,.012)
   }
 }
 const hatStart=head.children.length
 hatModel(look,head,part,globe,medium)
 const hats=head.children.slice(hatStart)
 function protection(riding){
   const on=riding==='Moto'
   if(!on&&!helmet)return
   if(!helmet)helmet=helmetModel(look,head,part,globe,medium)
   helmet.visible=on
   for(const h of hats)h.visible=!on
   for(const h of hairdo)h.visible=!on
 }
 if(baby){
   swaddle(look,root,body,head,part)
 }else{
   throat=part(body,medium?neckSmall:neck,skin,0,0,0,1,1,1)
   dress=outfit(look,body,part,globe,box,medium,field)
   if(skirt){
     if(field)hem=fitSkirt(root,part,trim,medium,batched)
     else part(body,clothSkirt,trim,0,0,.387,.269,.183,.236)
   }
   for(const k of [-1,1]){
     const leg=new T.Group(),arm=new T.Group()
     leg.position.set(k*(field?.061:.087),0,field?.5:.39);root.add(leg);legs.push(leg)
     const knee=new T.Group(),elbow=new T.Group()
     knee.position.z=field?-.238:-.175;leg.add(knee);knees.push(knee)
     elbow.position.z=-.166;arm.add(elbow);elbows.push(elbow)
     const cloth=skirt?skin:pants,boots=!child&&[3,1,4].includes(style)
     if(field){
       const foot=new T.Group()
       foot.position.z=-.227;knee.add(foot);feet.push(foot)
       const lining=skirt?skirtLeg(medium):null
       const trousers=part(leg,lining?lining[0]:medium?legMedium:legSkin,cloth,0,0,0,1,1,1)
       trousers.name='pierna'
       if(lining){
         const shorts=part(leg,lining[1],trim,0,0,0,.912,1,1)
         shorts.name='pantalón corto'
         trousers.scale.x=.912
         flex.push(fitLimb(shorts,knee,batched))
       }
       if(lining)flex.push(fitLimb(trousers,knee,batched))
       else trouserFit.push(fitLimb(trousers,knee,batched,medium?seatedLegSmall:seatedLeg))
       if(boots){
         part(knee,boot,0x364b3e,0,0,0,1,1,1)
         if(!medium)part(knee,bootBand,0x696548,0,0,0,1,1,1)
       }else if(skirt)part(knee,shoeCollar,0x654733,0,0,0,1,1,1)
       part(foot,medium?shoeSmall:shoe,boots?0x394b3a:0x654733,0,0,0,1,1,1)
       part(foot,medium?soleSmall:sole,0x29231f,0,0,0,1,1,1).userData.sole=true
       if(!boots&&!medium)for(let j=0;j<3;j++)
         part(foot,lace,0xb19a77,0,-.051+j*.011,.0065+j*.0083,1,1,1)
     }else{
       globe(leg,cloth,0,0,-.078,.071,.072,.129)
       globe(knee,cloth,0,0,0,.058,.064,.061)
       globe(knee,boots?0x324638:cloth,0,.004,-.077,.058,.061,.116)
       if(boots)part(knee,tube,0xac8c53,0,0,-.025,.066,.069,.026)
       globe(knee,0x503427,0,-.031,-.155,.071,.111,.056)
       globe(knee,0x2c201b,0,-.031,-.196,.072,.112,.018)
     }
     arm.position.set(k*.18,0,.654);body.add(arm);arms.push(arm)
     arm.rotation.y=-k*.105
     const sleeve=shirtSleeve(look,body,arm,k,part,medium,field,batched)
     if(sleeve)flex.push(sleeve)
     if(field){
       const armSurface=part(arm,medium?armMedium:armSkin,skin,0,0,0,1,1,1)
       armSurface.name='antebrazo'
       flex.push(fitLimb(armSurface,elbow,batched))
       if(anatomy)hands.push(handModel(look,elbow,part,k,batched,medium))
       else{
         globe(elbow,skin,0,0,-.139,.033,.048,.042)
         for(let j=0;j<4;j++){
           const y=(j-1.5)*.021
           globe(elbow,skin,-k*.007,y,-.174,.022,.014,.034-.004*Math.abs(j-1.2)).rotation.y=k*.36
         }
         globe(elbow,skin,-k*.029,-.033,-.141,.019,.018,.033).rotation.y=k*.42
       }
     }else{
       globe(elbow,skin,0,0,-.053,.043,.047,.105)
       globe(elbow,skin,0,-.006,-.151,.047,.052,.061)
       globe(elbow,skin,-k*.033,-.034,-.14,.02,.019,.031)
     }
     elbow.rotation.x=-.18
     if(elder&&id%3!==0&&k===1&&field){
       caneStick=new T.Group();caneStick.name="apoyo";root.add(caneStick)
       part(caneStick,tube,0x734427,0,0,.286,.014,.014,.525)
       part(caneStick,tube,0x2d3026,0,0,.017,.019,.019,.034)
       globe(caneStick,0x85512b,0,0,.545,.026,.077,.02)
     }else if(elder&&id%3!==0&&k===1){
       part(elbow,tube,0x6e4228,0,-.011,-.328,.014,.014,.356).rotation.x=.18
       globe(elbow,0x755132,0,-.025,-.156,.023,.082,.022)
     }
   }
 }
 if(field&&!baby){
   body.scale.set(1,1,.938)
   head.position.set(0,-.025,.811)
   const size=age<6?1.42:child?1.19:teen?1.07:1
   head.scale.set(.574*size,.604*size,.415*size)
   // El ancho de la camisa se aplica a la tela y a las inserciones de
   // los hombros. No debe acortar los brazos al extenderlos al frente.
   const fit=new T.Vector3(.705,.706,1)
   for(const o of body.children){
     o.position.multiply(fit)
     if(arms.includes(o)){
       for(const child of elbows[arms.indexOf(o)].children){
         child.position.multiply(fit);child.scale.multiply(fit)
       }
     }else if(o.name!=='camisa')o.scale.multiply(fit)
   }
 }
 root.scale.copy(field?stature(scale):scale)
 if(!baby){
   head.scale.x*=1.04-.015*build+.042*look.shape
   head.scale.y*=.969+.06*noise(n+11)
   head.scale.z*=.96+.011*build
 }
 // A escala intermedia se dibuja una silueta de dos piezas.
 const miniature=new T.Group()
 part(miniature,tube,shirt,0,0,.37,.19,.17,.72)
 globe(miniature,hair,0,0,.87,.18)
 root.add(miniature);miniature.visible=false
 const stance=field&&!baby?fieldPose({root,body,head,legs,knees,feet,arms,elbows,elder,child,id,n,caneStick,usesHands}):null
 let pose,releaseGrip
 function detail(size){
   const close=size>=24||baby
   if(!close&&pose)pose(0,false,null)
   shadow.visible=close;body.visible=close
   for(const leg of legs)leg.visible=close
   miniature.visible=!close
 }
 function animate(clock,moving,running=false,seated=false,working=false,riding=false,action=null,step=null,strength=moving?1:0,crank=0,floor=null,confined=false,assisted=false){
   if(releaseGrip){releaseGrip();releaseGrip=null}
   // En este caso la velocidad pertenece a los auxiliares. Si faltan
   // puntos de apoyo confirmados, conservar al herido sentado en tierra.
   const patient=action==='Trasladado al puesto de salud'&&!riding
   if(patient){moving=running=working=false;seated=true;strength=0}
   if(anatomy||stance){
     const t=(clock+n*191)%(3150+id%7*237)
     const look=clock*.00089+n
     const x=clock?.0027*Math.tanh(2.2*Math.sin(look*1.48+.46*Math.sin(look*3.8)))*(riding?.38:1):0
     const z=working?-.0019:clock?.00092*Math.sin(look):0
     const asleep=action==='Durmiendo'||action==='Siesta'||action==='Inconsciente'
     const blink=asleep?1:clock&&t<156?Math.sin(t*Math.PI/156)**2:0
     if(expression){
       const talking=!moving&&speaking(action)
       const smile=asleep?0:talking?.53+.23*Math.sin(look):.24+.11*Math.sin(look)
       const phrase=talking?T.MathUtils.smoothstep(Math.sin(look*2.41+.32*Math.sin(look*1.24)),-.71,.073):0
       const voice=phrase*(.47+.26*Math.sin(look*25)+.18*Math.cos(look*41))
       expression(blink,x,z,smile,voice)
     }else{
       iris.position.x=x;iris.position.z=z
       eyes.scale.z=1-.92*blink
     }
   }
   if(baby){
     head.rotation.z=.07*Math.sin(clock*.00096+n)
     head.rotation.y=.052*Math.cos(clock*.00148+n)
     return
   }
   if(stance){
     protection(riding)
     const lean=action==='Ordeñando'&&!moving&&!riding?-.31:0
     throat.rotation.x=lean
     throat.scale.y=lean?.62:.706
     throat.position.set(0,.705*Math.sin(lean),.705*(1-Math.cos(lean)))
     head.position.y=-.025*.706-.126*Math.sin(lean)
     stance.pose(clock,running,seated,working&&!confined&&!carried(action),riding,action,step??0,strength,crank,floor,patient&&assisted)
   }
   else{
     const phase=(step??clock*(running?.016:elder?.0055:.009))+n
     const stride=strength*Math.sin(phase)*(running?.85:elder?.26:.5)
     const bounce=strength*Math.abs(Math.sin(phase))*(running?.053:.017)
     body.position.z=riding?.12:seated?-.23:bounce
     body.rotation.x=riding?.23:working?.38:seated?.1:running&&moving?.14:elder?.071:.012
     body.rotation.z=stride*.15
     head.rotation.z=clock?Math.sin(clock*.0014+n)*.13:0
     for(let i=0;i<2;i++){
       const cane=elder&&id%3!==0&&i===1
       const f=i===0?stride:-stride
       const lift=strength*Math.max(0,Math.cos(phase)*(i===0?1:-1))
       legs[i].position.z=riding?.51:seated?.16:.39+bounce
       legs[i].rotation.x=riding?-.99+(riding==="Bicicleta"?Math.sin(phase)*(i?1:-1)*.32:0):seated?-1.36:f-lift*(running?.48:.24)
       knees[i].rotation.x=seated?1.38:lift*(running?1.29:.61)
       arms[i].rotation.x=riding?-.95:cane?-.08:seated?-.66:-f*.82
       elbows[i].rotation.x=cane?-.12:running&&moving?-1.15:-.18-Math.abs(f)*.34
     }
   }
   if(action&&!pose)pose=gestures({root,body,head,legs,knees,arms,elbows,part,globe,tube,box,n,age,stance})
   const packed=confined&&!riding&&carried(action)
   const waiting=confined&&!packed&&!moving&&!riding&&usesHands(action)
   pose?.(clock,moving,riding||waiting?null:action,packed,floor)
   if(waiting){
     head.rotation.x=.158
     for(let i=0;i<2;i++){
       arms[i].rotation.x=-.287
       elbows[i].rotation.x=-.823
     }
   }
   if(assisted?.support&&stance)releaseGrip=assisted.support(stance,body,head,legs,arms)
   const carry=riding||!!assisted?.support||!waiting&&holding(action)
   stance?.finish(clock,waiting?'wait':riding||action||(moving?running?'run':'walk':seated?'sit':'idle'),carry)
   if(hands.length){
     const shaft=carry&&!riding&&carried(action)&&root.children.find(portable)
     for(let i=0;i<2;i++){
       const grip=carry&&!assisted?.support&&!openHands(action)
       if(riding)barGrip(hands[i],riding,root,body,arms[i],elbows[i],i,action==='Pasajero')
       else if(grip&&shaft)toolGrip(hands[i],shaft,body,arms[i],elbows[i],i)
       else if(i&&caneStick?.visible)toolGrip(hands[i],caneStick,body,arms[i],elbows[i],i)
       else hands[i](grip?.86:running?.46:.12+.055*Math.sin(clock*.0014+n+i))
     }
   }
   for(const fit of trouserFit)fit(riding)
   dress?.(riding,legs)
   arrangeHair?.()
   hem?.(legs,riding,body)
   if(!batched)for(const update of flex)update()
 }
 return {root,body,legs,arms,feet,detail,animate,signature:signature(r),anatomy,medium}
}
