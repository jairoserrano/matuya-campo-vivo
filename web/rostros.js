// Las plantillas de MakeHuman se leen sólo al entrar en una vista cercana.
// Un cambio de cámara, de casa o de actividad no cambia la identidad del actor.
import * as T from 'three'
import {loadModel} from './recursos.js'
import {cycleScale} from './medidas.js'

let reading,templates
const cache=new Map()
const names=['Rostro','RostroMedio','Mano','ManoMedia']
const morphs=['rasgos','parpadeo','sonrisa','habla']
const empty=new T.Vector4(0,0,0,0)

function extract(scene,name){
 const mesh=scene.getObjectByName(name)
 const geometry=mesh?.geometry
 const names=name.startsWith('Mano')?['agarre']:['femenino','masculino','infancia','escolar','madurez',...morphs]
 if(!geometry?.index||!geometry.attributes.color||!names.every(key=>key in (mesh.morphTargetDictionary||{}))){
   throw Error('Falta una superficie de la plantilla de habitantes')
 }
 // Separamos los datos de la plantilla compartida antes de liberarla.
 const attr=geometry.attributes
 const result={index:geometry.index.clone(),position:attr.position.clone(),color:attr.color.clone()}
 for(const key of names){
   result[key]=geometry.morphAttributes.position[mesh.morphTargetDictionary[key]].clone()
 }
 return result
}
export const anatomyReady=()=>!!templates
export function requestAnatomy(){
 if(!reading)reading=loadModel('personas/rostros').then(({scene,release})=>{
   try{
     templates=Object.fromEntries(names.map(name=>[name,extract(scene,name)]))
   }finally{release()}
   window.dispatchEvent(new Event('matuya-recursos'))
   return true
 }).catch(error=>{
   // Un corte de red, archivo ausente o hash inválido conserva la figura local.
   // La promesa se comparte entre el campo, los retratos y toda la multitud.
   console.warn('No se pudo cargar la plantilla de habitantes. Matuya usará rostros y manos simplificados.',error)
   return false
 })
 return reading
}

const years=[2,6,12,18,35,46,56,65,75,Infinity]
export const stage=age=>years.findIndex(limit=>age<limit)
const growth=[
 // Infancia, escolaridad, madurez y desarrollo facial. Se mezclan las
 // superficies de MPFB sin variar edad, sexo ni datos familiares del censo.
 [1,0,0,.04],[.35,.65,0,.09],[0,1,0,.23],[0,.41,0,.62],
 [0,.04,0,.92],[0,0,.14,.91],[0,0,.36,.87],[0,0,.6,.83],
 [0,0,.81,.82],[0,0,.98,.8]
]

function transformed(src,scale,offset=empty){
 const out=new T.Float32BufferAttribute(new Float32Array(3*src.count),3)
 for(let i=0;i<src.count;i++){
   // glTF Y arriba → calle Z arriba, con el frente hacia −Y.
   out.setXYZ(i,src.getX(i)*scale.x+offset.x,-src.getZ(i)*scale.y+offset.y,src.getY(i)*scale.z+offset.z)
 }
 return out
}
function addDelta(to,delta,amount){
 if(amount)for(let i=0;i<to.length;i++)to[i]+=delta[i]*amount
}

// La mano comparte con el antebrazo el contorno y la normal del carpo.
// Al acercar los dedos se desplazan los ejes de cada falange. Escalar toda
// la mano adelgaza las yemas y deja huecos entre los metacarpianos.
const smooth=T.MathUtils.smoothstep,mix=T.MathUtils.lerp
const fitX=.705,fitY=.706
function handSurface(source,points,k){
 const color=new T.Float32BufferAttribute(new Float32Array(points.count*3),3),wrap=points.clone()
 const raw=source.position
 for(let i=0;i<points.count;i++){
   const x=raw.getX(i),y=-raw.getZ(i),h=-raw.getY(i)
   const palm=smooth(h,0,.078),fingers=smooth(h,.082,.116),end=smooth(h,.114,.173)
   const wrist=1-smooth(h,.012,.049)
   // El pulgar acaba a la altura de la primera falange del índice. Hay
   // que aislar también su yema del estrechamiento de los otros cuatro.
   const thumb=(1-smooth(h,.101,.11))*(1-smooth(y,-.052,-.029))*smooth(-x,.013,.034)
   const digit=y<-.014?0:y<.015+.005*end?1:y<.041+.009*end?2:3
   const centre=[-.027-.006*end,.002+.005*end,.028+.011*end,.051+.005*end][digit]
   const arc=Math.atan2(y/.024,x/.018)
   const u=mix(points.getX(i)-k*.012*(1-palm),k*.0198*Math.cos(arc),wrist)
   const width=mix(points.getY(i)*(.988-.127*palm),.0235*Math.sin(arc),wrist)
   const finger=(digit-1.5)*.0142+.002+(y-centre)*.652
   const v=mix(mix(width,finger,fingers),(y+.055)*.73-.0305,thumb)
   points.setXY(i,u,v)
   // La coloración de la piel reaparece gradualmente hacia nudillos y uñas.
   const hue=smooth(h,.024,.087)
   const tip=smooth(h,[.147,.159,.146,.119][digit],[.166,.178,.166,.133][digit])
   const nail=.18*(tip*smooth(x+(.021+end*.013),.001,.006)+thumb*smooth(h,.077,.096)*smooth(x,-.055,-.046))
   color.setXYZ(i,mix(1,source.color.getX(i),hue)+nail,mix(1,source.color.getY(i),hue)+nail,mix(1,source.color.getZ(i),hue)+nail)
   // Agarre cilíndrico en las coordenadas del codo. Las falanges cierran
   // alrededor del eje +Y. El pulgar se opone a los cuatro dedos. La
   // transición de la muñeca y el giro real del mango se resuelven al posar.
   const centreX=-.004-.014*smooth(h,.049,.112)-.016*end
   const dorsum=smooth(x-centreX,-.012,.011)
   const radius=.01955+.013*dorsum
   const theta=(h-.077)*25.2+.49*end
   const thumbArc=-1.05-1.61*smooth(-x,.012,.066)
   const thumbR=.020+.011*smooth(-y,.047,.073)
   const radiusHere=mix(radius,thumbR,thumb),angle=mix(theta,thumbArc,thumb)
   wrap.setXYZ(i,k*radiusHere*Math.cos(angle)/fitX,mix(v,-.029+.32*(y+.059),thumb),-radiusHere*Math.sin(angle))
 }
 return {color,wrap}
}

function wristNormals(geo){
 const {position,normal}=geo.attributes
 const v=new T.Vector3(),radial=new T.Vector3()
 for(let i=0;i<position.count;i++){
   const z=position.getZ(i)
   if(z<.016)continue
   radial.set(position.getX(i)*1.408,position.getY(i),0)
   v.fromBufferAttribute(normal,i).lerp(radial.normalize(),smooth(z,.016,.033)).normalize()
   normal.setXYZ(i,v.x,v.y,v.z)
 }
}

// Las mejillas y la mandíbula ocupan triángulos mayores que los labios
// y los párpados. Promediar las normales adyacentes en las zonas amplias
// evita un corte de luz sin cambiar la silueta ni las formas de expresión.
function smoothJaw(geo){
 const {position:p,normal:n}=geo.attributes,index=geo.index.array
 const v=new T.Vector3(),near=new T.Vector3(),sum=new Float32Array(n.count*3)
 for(let j=0;j<index.length;j+=3)for(let s=0;s<3;s++){
   const i=index[j+s],k=index[j+(s+1)%3]
   v.fromBufferAttribute(n,i);near.fromBufferAttribute(n,k)
   if(v.dot(near)<.32)continue
   sum[3*i]+=near.x;sum[3*i+1]+=near.y;sum[3*i+2]+=near.z
   sum[3*k]+=v.x;sum[3*k+1]+=v.y;sum[3*k+2]+=v.z
 }
 for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
   const breadth=Math.max(smooth(Math.abs(x),.039,.077),smooth(y,-.14,-.053),smooth(-z,.132,.163))
   const amount=breadth*(1-.78*smooth(z,-.056,-.027)*(1-smooth(z,.025,.062)))
   v.fromBufferAttribute(n,i)
   near.fromArray(sum,i*3)
   if(near.lengthSq())v.lerp(near.normalize(),.54*amount).normalize()
   if(z<-.094){
     near.set(x/.092,(y-.049)/.1,0)
     const neck=smooth(-z,.094,.151)*(1-smooth(near.length(),.925,1.311))
     v.lerp(near.normalize(),neck).normalize()
   }
   n.setXYZ(i,v.x,v.y,v.z)
 }
}
function pigment(source,age,beard){
 const color=source.color.clone(),p=source.position
 for(let i=0;i<p.count;i++){
   const x=Math.abs(p.getX(i)),y=-p.getZ(i),z=p.getY(i)
   if(y>-.006){
     if(z<-.069)color.setXYZ(i,1,1,1)
     continue
   }
   const jaw=smooth(-z+.59*x,.068,.103)
   const chin=smooth(-z,.074,.096)
   const whiskers=smooth(-z,.048,.054)*(1-smooth(-z,.055,.063))*(1-smooth(x,.014,.025))
   const fuzz=.925+.075*Math.sin(x*1283+z*940)
   const patch=beard?Math.max(jaw,chin,whiskers*.79)*(.69-.33*age)*smooth(-y,.01,.057)*fuzz:0
   const fold=Math.exp(-(((x-.019+.32*(z+.056))/.0036)**2+((z+.057)/.023)**2))
   const bag=Math.exp(-(((x-.029)/.015)**2+((z+.012)/.0048)**2))
   const temple=Math.exp(-(((x-.045)/.008)**2+(z/.009)**2))
   const crease=temple*(.5+.5*Math.cos(1512*(z+.29*(x-.045))))
   const eyelid=Math.exp(-(((x-.029)/.014)**2+((z-.0051)/.0021)**2))
   const cheek=Math.exp(-(((x-.037)/.028)**2+((z+.031)/.021)**2))*smooth(-y,.029,.086)
   const tone=1-age*(.2*fold+.22*bag+.16*crease)-.22*eyelid
   color.setXYZ(i,color.getX(i)*tone*(1-patch),
     color.getY(i)*tone*(1-.82*patch)*(1-.121*cheek),
     color.getZ(i)*tone*(1-.72*patch)*(1-.093*cheek))
 }
 return color
}

function surfaces(key,name,scale,offset,weights,channels,beard=false){
 if(cache.has(key))return cache.get(key)
 const source=templates[name],geo=new T.BufferGeometry()
 const points=transformed(source.position,scale,offset)
 const hand=name.startsWith('Mano')&&handSurface(source,points,Math.sign(scale.x))
 for(const [target,amount] of Object.entries(weights)){
   if(amount)addDelta(points.array,transformed(source[target],scale).array,amount)
 }
 geo.setAttribute('position',points)
 geo.setAttribute('color',hand?hand.color:pigment(source,weights.madurez,beard))
 geo.setIndex(source.index)
 if(scale.x<0){
   // Las matrices de InstancedMesh requieren un determinante positivo.
   const index=geo.index=geo.index.clone(),a=index.array
   for(let i=0;i<a.length;i+=3)[a[i+1],a[i+2]]=[a[i+2],a[i+1]]
 }
 geo.computeVertexNormals()
 if(!hand)smoothJaw(geo)
 else{
   wristNormals(geo)
   const fist=new T.BufferGeometry()
   fist.setIndex(geo.index)
   fist.setAttribute('position',hand.wrap)
   fist.computeVertexNormals()
   geo.setAttribute('agarre',hand.wrap)
   geo.setAttribute('normalAgarre',fist.attributes.normal)
 }
 for(const [i,channel] of channels.entries()){
   const delta=transformed(source[channel],scale)
   if(hand)for(let j=0;j<delta.count;j++){
     const w=smooth(-source.position.getY(j),.021,.058)
     delta.setXYZ(j,w*delta.getX(j),w*delta.getY(j),w*delta.getZ(j))
   }
   geo.setAttribute('forma'+i,delta)
   if(i===0){
     const copy=new T.BufferGeometry()
     copy.setIndex(geo.index)
     const moved=points.clone()
     addDelta(moved.array,delta.array,1)
     copy.setAttribute('position',moved)
     copy.computeVertexNormals()
     if(hand)wristNormals(copy);else smoothJaw(copy)
     const normals=copy.attributes.normal
     addDelta(normals.array,geo.attributes.normal.array,-1)
     geo.setAttribute('normalForma',normals)
   }
 }
 geo.userData.pivot=0
 geo.userData.channels=channels.length
 cache.set(key,geo)
 return geo
}

// En campo, un vec4 por instancia transmite los pesos por el mismo búfer que
// articula las rodillas. La galería aplica idénticos desplazamientos en la CPU.
export function anatomyMaterial(base,hand=false){
 const material=base.clone(),previous=base.onBeforeCompile
 material.vertexColors=true
 material.roughness=.76
 material.customProgramCacheKey=()=>hand?'anatomia:mano':'anatomia:rostro'
 material.onBeforeCompile=(shader,renderer)=>{
   previous.call(material,shader,renderer)
   shader.vertexShader=`
     attribute vec4 jointRotation;
     attribute vec3 normalForma;
     attribute vec3 forma0;
     ${hand?'attribute vec3 agarre; attribute vec3 normalAgarre;':'attribute vec3 forma1; attribute vec3 forma2; attribute vec3 forma3;'}
   `+shader.vertexShader.replace('#include <beginnormal_vertex>',`
     #include <beginnormal_vertex>
     ${hand?`
     float contact=min(1.,jointRotation.w);
     float grip=contact>0.?mix(.16,.86,contact):jointRotation.x;
     float wrap=contact*(1.-smoothstep(.012,.029,position.z));
     mat3 palm;
     objectNormal=normalize(objectNormal+grip*normalForma);
     if(wrap>0.){
       vec3 tangent=jointRotation.xyz;
       vec3 side=normalize(vec3(tangent.y,-tangent.x,0.));
       palm=mat3(side,tangent,cross(side,tangent));
       vec3 fit=vec3(.705,.706,1.);
       objectNormal=normalize(mix(objectNormal,normalize(fit*(palm*(normalAgarre/fit))),wrap));
     }`:'objectNormal=normalize(objectNormal+jointRotation.x*normalForma);'}
   `).replace('#include <begin_vertex>',`
     #include <begin_vertex>
     ${hand?`
     transformed+=grip*forma0;
     if(wrap>0.){
       vec3 fit=vec3(.705,.706,1.);
       vec3 hold=fit*agarre;
       hold.xz*=1.-max(0.,jointRotation.w-1.)/max(.0195,length(hold.xz));
       transformed=mix(transformed,palm*hold/fit,wrap);
       // Al interpolar el carpo, la cuerda entre las dos superficies puede
       // atravesar el mango. Proyectarla radialmente conserva el contacto.
       if(wrap<.999){
         vec3 tangent=jointRotation.xyz;
         vec3 radial=fit*transformed;
         radial-=tangent*dot(radial,tangent);
         float radius=.01955*contact-max(0.,jointRotation.w-1.);
         transformed+=radial*max(0.,radius/max(.0001,length(radial))-1.)/fit;
       }
     }`:`
     transformed+=jointRotation.x*forma0+jointRotation.y*forma1+jointRotation.z*forma2+jointRotation.w*forma3;`}
   `)
 }
 return material
}
function deform(mesh,batched){
 const src=mesh.geometry,count=src.userData.channels
 const q=new T.Vector4(0,0,0,0)
 if(batched){
   mesh.userData.joint={quaternion:q}
   return (x,y=0,z=0,w=0)=>q.set(x,y,z,w)
 }
 const geo=mesh.geometry=new T.BufferGeometry()
 geo.userData.privatePose=true
 // La galería desecha cada retrato de forma independiente. Three libera
 // todos los búferes de una geometría al destruirla, también los compartidos.
 geo.setIndex(src.index.clone())
 geo.setAttribute('color',src.attributes.color.clone())
 for(const key of ['position','normal'])geo.setAttribute(key,src.attributes[key].clone())
 const p=geo.attributes.position,n=geo.attributes.normal
 return (x,y=0,z=0,w=0)=>{
   if(q.x===x&&q.y===y&&q.z===z&&q.w===w)return
   q.set(x,y,z,w)
   p.array.set(src.attributes.position.array)
   n.array.set(src.attributes.normal.array)
   const wrap=count===1&&w>0
   const grip=wrap?mix(.16,.86,Math.min(1,w)):x
   for(let i=0;i<count;i++)addDelta(p.array,src.attributes['forma'+i].array,i?q.getComponent(i):grip)
   addDelta(n.array,src.attributes.normalForma.array,grip)
   if(wrap){
     const tangent=new T.Vector3(x,y,z)
     const side=new T.Vector3(y,-x,0).normalize()
     const palm=new T.Matrix4().makeBasis(side,tangent,new T.Vector3().crossVectors(side,tangent))
     const a=new T.Vector3(),b=new T.Vector3(),fit=new T.Vector3(fitX,fitY,1)
     for(let i=0;i<p.count;i++){
       const amount=Math.min(1,w)*(1-smooth(src.attributes.position.getZ(i),.012,.029))
       if(!amount)continue
       b.fromBufferAttribute(src.attributes.agarre,i).multiply(fit)
       const compress=1-Math.max(0,w-1)/Math.max(.0195,Math.hypot(b.x,b.z))
       b.x*=compress;b.z*=compress
       b.applyMatrix4(palm).divide(fit)
       a.fromBufferAttribute(p,i).lerp(b,amount)
       if(amount<.999){
         b.copy(a).multiply(fit)
         b.addScaledVector(tangent,-b.dot(tangent))
         const radius=.01955*Math.min(1,w)-Math.max(0,w-1)
         const delta=Math.max(0,radius/Math.max(.0001,b.length())-1)
         a.addScaledVector(b.divide(fit),delta)
       }
       p.setXYZ(i,a.x,a.y,a.z)
       b.fromBufferAttribute(src.attributes.normalAgarre,i).divide(fit).applyMatrix4(palm).multiply(fit).normalize()
       a.fromBufferAttribute(n,i).normalize().lerp(b,amount).normalize()
       n.setXYZ(i,a.x,a.y,a.z)
     }
   }
   p.needsUpdate=n.needsUpdate=true
   geo.boundingSphere=null
 }
}

// Una superficie por ojo con pupila, iris, limbo y esclerótica. Los ojos
// rotan dentro de la órbita y los párpados se deforman junto al rostro.
function eye(medium){
 const points=[],colors=[],index=[],color=new T.Color()
 const sides=medium?9:20
 const rings=medium?[[.001,0x17120f],[.21,0x251613],[.34,0x5b3c2b],[.41,0x39261c],[.47,0xd6c3b2],[.99,0xcabca8],[1.63,0xab7861]]:
   [[.001,0x181617],[.128,0x11100e],[.18,0x201716],[.246,0x715036],[.32,0x5f4026],
    [.363,0x422d21],[.397,0x241914],[.444,0xe5d8c2],[.62,0xddcfbb],[.86,0xc5b8ab],
    [1.11,0xbd9a8b],[1.68,0xa18570]]
 for(const [row,[angle,tint]] of rings.entries()){
   for(let i=0;i<sides;i++){
     const a=2*Math.PI*i/sides
     const x=Math.cos(a)*Math.sin(angle),z=Math.sin(a)*Math.sin(angle)
     points.push(x,-Math.cos(angle),z)
     color.setHex(tint)
     if(row>=2&&row<=6&&!medium)color.multiplyScalar(.92+.23*Math.sin(7*a+angle*3))
     color.multiplyScalar(1-.29*smooth(z,.048,.47))
     if(!medium&&i===7&&(row===2||row===3))color.setHex(0xffedd6)
     colors.push(color.r,color.g,color.b)
     const k=row*sides+i,l=row*sides+(i+1)%sides
     if(row)index.push(k-sides,k,l-sides,l-sides,k,l)
   }
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 geo.setIndex(index)
 geo.computeVertexNormals()
 geo.userData.eye=true
 return geo
}
const wideEye=eye(false),smallEye=eye(true)

const headScale=new T.Vector3(1/.546,1/.645,.19/.106)
const eyeDepth=.07*headScale.y,eyeX=.029*headScale.x
const glasses=new T.TorusGeometry(.041,.0027,5,20).rotateX(Math.PI/2)
const bridge=new T.TubeGeometry(new T.QuadraticBezierCurve3(
 new T.Vector3(-.016,-.154,.007),new T.Vector3(0,-.17,.022),new T.Vector3(.016,-.154,.007)),5,.0029,5,false)

export function features(look,head,part,globe,box,batched,medium){
 const {age,baby,child,elder,skin,id,f,style,shape,eyes,beard}=look
 const group=medium?(baby?0:child?2:elder?8:4):stage(age),name=medium?'RostroMedio':'Rostro'
 const [infancia,escolar,madurez,growthSex]=growth[group]
 const weights={infancia,escolar,madurez,[f?'femenino':'masculino']:growthSex}
 const geo=surfaces(name+group+f+beard,name,headScale,empty,weights,morphs,beard)
 const face=part(head,geo,skin,0,0,0,1,1,1)
 face.name='rostro'
 const expression=deform(face,batched)
 const pair=[]
 for(const k of [-1,1]){
   pair.push(part(head,medium?smallEye:wideEye,eyes,k*eyeX,-eyeDepth,0,.0268,.0235,.025))
   if(f&&!baby)globe(head,0xdaae5b,k*.136,.001,-.079,.0063,.007,.011)
 }
 if((elder&&id%2===0)||style===5&&!child){
   for(const k of [-1,1]){
     part(head,glasses,0x47352b,k*.055,-.154,0,1,1,.78)
     part(head,box,0x47352b,k*.112,-.07,.01,.004,.174,.004).rotation.z=-k*.179
   }
   part(head,bridge,0x47352b,0,0,0,1,1,1)
 }
 return (blink,lookX,lookZ,smile,speech)=>{
   expression(shape,blink,smile,speech)
   for(const eye of pair){
     eye.visible=blink<.975
     eye.rotation.set(-lookZ*35,0,lookX*38)
   }
 }
}

export function handModel(look,elbow,part,k,batched,medium){
 const name=medium?'ManoMedia':'Mano'
 const scale=new T.Vector3(k/.985,.83/1.19,.96/1.604)
 const geo=surfaces(name+k,name,scale,new T.Vector3(k*.012,0,.046),{},['agarre'])
 const hand=part(elbow,geo,look.skin,0,0,-.151,1,1,1)
 hand.name=k<0?'mano derecha':'mano izquierda'
 return deform(hand,batched)
}

// El eje del mango se expresa en el espacio de cada codo. Se conserva el
// punto de agarre de la cinemática. La mano libre se abre al soltarlo.
const inverse=new T.Matrix4(),axis=new T.Vector3(),grasp=new T.Vector3()
function gripFrame(body,arm,elbow){
 body.updateMatrix();arm.updateMatrix();elbow.updateMatrix()
 inverse.copy(body.matrix).multiply(arm.matrix).multiply(elbow.matrix).invert()
}
function wrapHandle(hand,radius,contact=1){
 if(!contact){hand(.16);return}
 axis.transformDirection(inverse)
 if(Math.abs(axis.z)>.999){hand(.86);return}
 const closure=T.MathUtils.clamp(.0195-radius,0,.009)
 hand(axis.x,axis.y,axis.z,contact*(1+closure))
}
export function toolGrip(hand,tool,body,arm,elbow,i){
 gripFrame(body,arm,elbow)
 const k=i?1:-1
 let radius=.0195
 if(tool.name==='azada'){
   axis.set(0,0,1).applyQuaternion(tool.quaternion)
   grasp.copy(tool.position).addScaledVector(axis,i?.672:.436)
   // Pulgares enfrentados hacia el tramo entre ambas empuñaduras.
   if(!i)axis.negate()
 }else if(tool.name==='agua'){
   const can=tool.children[0]
   axis.set(k*.06645,0,-.053).applyQuaternion(can.quaternion)
   grasp.set(k*.053,0,-.01855).applyQuaternion(can.quaternion).add(can.position)
   radius=.009
 }else if(tool.name==='lupa'){
   if(i){hand(.16);return}
   axis.set(0,0,-1).applyQuaternion(tool.quaternion)
   grasp.copy(tool.position)
   radius=.014
 }else if(tool.name==='apoyo'){
   axis.set(0,1,0).applyQuaternion(tool.quaternion)
   grasp.set(0,0,.545).applyQuaternion(tool.quaternion).add(tool.position)
 }else{
   // El arco del canasto es tangente al eje X en su parte superior.
   // La otra mano suelta el grano cuando éste se separa de la palma.
   if(i){
     const grain=tool.children[1]
     grasp.copy(grain.position).applyMatrix4(inverse)
     grasp.z+=.151
     hand(grain.visible?mix(.39,.15,smooth(grasp.length(),0,.084)):.15)
     return
   }
   axis.set(-1,0,0)
   grasp.copy(tool.children[0].position)
   radius=.009
 }
 grasp.applyMatrix4(inverse)
 grasp.z+=.151
 wrapHandle(hand,radius,1-smooth(grasp.length(),.002,.032))
}

// El conductor sujeta un puño transversal y el pasajero un asidero
// longitudinal. El radio proviene del vehículo y es independiente de la talla.
// El cuarto canal de la mano guarda el contacto [0,1] y, sobre 1, el cierre
// adicional para un manillar más fino que el mango de la herramienta.
export function barGrip(hand,kind,root,body,arm,elbow,i,passenger){
 gripFrame(body,arm,elbow)
 if(passenger)axis.set(0,1,0)
 else axis.set(i?1:-1,0,0)
 const radius=(passenger?.014:.011)*cycleScale(kind)
 // El torso comprime Z antes de girar el codo. La mínima escala
 // transversal acota el radio incluso cuando la muñeca está inclinada.
 const unit=.938*Math.min(passenger?root.scale.x:root.scale.y,root.scale.z)
 wrapHandle(hand,radius/unit)
}
