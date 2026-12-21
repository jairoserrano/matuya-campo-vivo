// Carrocerías con el frente en +X. Un solo lote de chapa, vidrio, faros
// y molduras por modelo. El otro lote mueve las cuatro ruedas en bloque.
import * as T from 'three'

const cube=new T.BoxGeometry()
const curved=new T.BoxGeometry(1,1,1,5,5,5)
const arch=new T.TorusGeometry(1,.057,5,16,Math.PI)
const disk=new T.CylinderGeometry(1,1,1,24)
const nut=new T.CylinderGeometry(1,1,1,6)
const tyre=new T.LatheGeometry([
 [.58,-.31],[.78,-.345],[.925,-.31],[.995,-.23],[1,-.08],
 [.985,-.065],[.985,.065],[1,.08],[.995,.23],[.925,.31],[.78,.345],[.58,.31]
].map(([r,y])=>new T.Vector2(r,y)),24)
const rubber=0x26292c,steel=0xb6bfc0
export const glass=0x345360,trim=0x253036
const signal={value:0},models=new Map()
export const reflections={value:1}
const paint=new T.MeshStandardMaterial({vertexColors:true,roughness:1})
paint.onBeforeCompile=shader=>{
 shader.uniforms.signal=signal
 shader.uniforms.reflectGlass=reflections
 shader.vertexShader='attribute vec2 coating; varying vec2 surface;\n'+shader.vertexShader
   .replace('#include <begin_vertex>','#include <begin_vertex>\n surface=coating;')
 shader.fragmentShader='uniform float signal, reflectGlass; varying vec2 surface;\n'+shader.fragmentShader
   .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor=surface.x;')
   .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n totalEmissiveRadiance+=diffuseColor.rgb*abs(surface.y)*(.55+signal*surface.y);')
   .replace('#include <lights_fragment_end>',`
     #include <lights_fragment_end>
     // Reflejo del horizonte sobre vidrio polarizado. Depende de la
     // dirección de la mirada y recibe solo la luz ambiental disponible.
     if(surface.x<.2 && reflectGlass>0.){
       vec3 sight=normalize(vViewPosition);
       vec3 ray=inverseTransformDirection(reflect(-sight,normal),viewMatrix);
       float grazing=pow(1.-clamp(dot(normal,sight),0.,1.),3.);
       float sky=smoothstep(-.07,.12,ray.z);
       vec3 tint=mix(vec3(.23,.42,.24),vec3(.68,1.,1.24),sky);
       reflectedLight.indirectSpecular+=reflectGlass*tint*(.38+.93*grazing)*sqrt(reflectedLight.indirectDiffuse);
     }
   `)
}

function stamping(){
 const position=[],normal=[],color=[],coating=[],indices=[]
 const tint=new T.Color(),p=new T.Vector3(),n=new T.Vector3(),r=new T.Euler()
 function piece(geo,c,x,y,z,w,d,h,rad=0,lean=0,rx=0,ry=0,rz=0,light=0){
   const at=position.length/3
   const v=geo.attributes.position
   tint.setHex(c)
   r.set(rx,ry,rz,'ZYX')
   const radius=Math.min(rad,.49*Math.min(w,d,h))
   // Biseles en unidades locales, independientes de la anchura del panel.
   for(let i=0;i<v.count;i++){
     p.fromBufferAttribute(v,i)
     if(radius){
       n.set(corner(p.x),corner(p.y),corner(p.z)).normalize()
       p.set(Math.sign(p.x)*(w/2-radius),Math.sign(p.y)*(d/2-radius),Math.sign(p.z)*(h/2-radius))
       p.addScaledVector(n,radius)
     }else{
       p.set(p.x*w,p.y*d,p.z*h)
       n.fromBufferAttribute(geo.attributes.normal,i)
       n.set(n.x/w,n.y/d,n.z/h)
     }
     if(lean){
       // Inclinar solo el parabrisas. La parte trasera queda a plomo.
       const dx=lean*(p.z/h+.5),slope=lean*(p.x/w+.5)/h
       p.x-=dx*(p.x/w+.5)
       n.x/=1-dx/w
       n.z+=slope*n.x
     }
     p.applyEuler(r);n.applyEuler(r).normalize()
     position.push(x+p.x,y+p.y,z+p.z)
     normal.push(n.x,n.y,n.z)
     const strength=c===glass?.71+.27*n.z+.26*p.z/h:1
     color.push(tint.r*strength,tint.g*strength,tint.b*strength)
     coating.push(c===glass?.18:c===rubber||c===trim?.82:c===steel?.32:.48,light)
   }
   for(const j of geo.index.array)indices.push(j+at)
 }
 function corner(a){return Math.abs(a)<.15?0:Math.sign(a)*(Math.abs(a)>.4?1:.5)}
 function panel(c,x,y,z,w,d,h,rad=0,...angles){
   piece(rad?curved:cube,c,x,y,z,w,d,h,rad,...angles)
 }
 function strip(c,a,b,width,height=width){
   const [x,y,z]=a,dx=b[0]-x,dy=b[1]-y,dz=b[2]-z
   panel(c,x+dx/2,y+dy/2,z+dz/2,Math.hypot(dx,dy,dz),width,height,
     0,0,0,-Math.atan2(dz,Math.hypot(dx,dy)),Math.atan2(dy,dx))
 }
 function geometry(){
   const geo=new T.BufferGeometry()
   for(const [key,arr,size] of [['position',position,3],['normal',normal,3],['color',color,3],['coating',coating,2]])
     geo.setAttribute(key,new T.Float32BufferAttribute(arr,size))
   geo.setIndex(indices)
   geo.computeBoundingBox();geo.computeBoundingSphere()
   return geo
 }
 return {piece,panel,strip,geometry}
}

// Un solo molde para las cajas retornables. El contenido queda cubierto.
export function crateGeometry(){
 if(models.has('caja'))return models.get('caja')
 const {panel:p,geometry}=stamping()
 p(0x808681,0,0,0,.93,.93,.94)
 for(const s of [-1,1]){
   for(const z of [-.45,.29,.45]){
     p(0xf0efe8,0,s*.48,z,1,.04,.088)
     p(0xf0efe8,s*.48,0,z,.04,.954,.088)
   }
   for(let k=-3;k<=3;k++){
     p(0xc3cbcc,k*.154,s*.476,-.06,.024,.036,.68)
     p(0xc3cbcc,s*.476,k*.154,-.06,.036,.024,.68)
   }
   p(0x363a37,0,s*.473,.371,.27,.023,.073)
 }
 for(let i=-2;i<=2;i++)p(0xc2beb4,i*.183,0,.485,.028,.918,.03)
 const geo=geometry()
 models.set('caja',geo)
 return geo
}

// Perfil de neumático, llanta embutida, orificios y tuercas.
function wheel(){
 const {piece,geometry}=stamping()
 piece(tyre,rubber,0,0,0,1,1,1)
 piece(disk,0x424b4d,0,0,0,.594,.64,.594)
 piece(disk,steel,0,.313,0,.565,.04,.565)
 piece(disk,0x777f82,0,.338,0,.225,.05,.225)
 for(let i=0;i<6;i++){
   const a=i*Math.PI/3
   piece(nut,trim,.426*Math.cos(a),.336,.426*Math.sin(a),.092,.014,.092)
   piece(nut,steel,.234*Math.cos(a+.5),.351,.234*Math.sin(a+.5),.045,.048,.045)
 }
 piece(nut,trim,0,.362,0,.128,.062,.128)
 return geometry()
}

export function chassis(key,{axles,side,radius,stretch=1,depth=1,beacon=false},stamp){
 if(!models.has(key)){
   const batch=stamping()
   stamp(batch)
   for(const x of axles)for(const s of [-1,1])
     batch.piece(arch,trim,x,s*(side+.235*radius*depth),radius,1.09*radius*stretch,1.09*radius,.105,0,0,Math.PI/2)
   models.set(key,batch.geometry())
 }
 if(!models.has('rueda'))models.set('rueda',wheel())
 const body=new T.Group()
 const shell=new T.Mesh(models.get(key),paint)
 const wheels=new T.InstancedMesh(models.get('rueda'),paint,4)
 wheels.instanceMatrix.setUsage(T.DynamicDrawUsage)
 shell.name='Carrocería';wheels.name='Ruedas'
 shell.receiveShadow=wheels.receiveShadow=true
 body.add(shell,wheels)
 const contacts=[]
 for(const x of axles)for(const s of [-1,1])contacts.push({dx:x,dy:s*side,s})
 body.userData.contacts=contacts
 let rot=0,elapsed=0,last=NaN
 const matrix=new T.Matrix4(),rotation=new T.Matrix4()
 const scale=new T.Vector3(radius*stretch,radius*depth,radius)
 body.userData.roll=(distance,worldRadius,seconds=0,steer=0,adjust=false)=>{
   if(beacon){
     elapsed+=seconds
     signal.value=seconds?.5*Math.sin(elapsed*4.87):0
   }
   if(!distance&&last===steer&&!adjust)return
   rot=(rot+distance/worldRadius)%(2*Math.PI)
   last=steer
   let i=0
   for(const {dx,dy,s,dz=0} of contacts){
     matrix.makeRotationZ((s<0?Math.PI:0)+(dx>0?steer:0))
     matrix.scale(scale).multiply(rotation.makeRotationY(s*rot))
     wheels.setMatrixAt(i++,matrix.setPosition(dx,dy,radius+dz))
   }
   wheels.instanceMatrix.needsUpdate=true
 }
 body.userData.roll(0,radius)
 // Cotas conservadoras para incluir también las ruedas directrices giradas.
 const reach=Math.max(...axles.map(Math.abs))+radius*1.08*stretch
 const width=side+radius*(.394*depth+.17*stretch)
 wheels.boundingBox=new T.Box3(new T.Vector3(-reach,-width,-.03),new T.Vector3(reach,width,2*radius+.03))
 wheels.boundingSphere=wheels.boundingBox.getBoundingSphere(new T.Sphere())
 body.userData.place=(pose,motion,floor,seconds=0)=>{
   const {x,y,angle}=pose,z=floor?.height(x,y)??0
   const c=Math.cos(angle),s=Math.sin(angle)
   let adjust=false
   body.position.set(x,y,z)
   body.rotation.z=angle
   // La junta entre pavimentos puede cambiar unos centímetros de altura.
   // Comprimir la suspensión de cada rueda sin desplazar el centro de BESA.
   for(const wheel of contacts){
     const u=wheel.dx*body.scale.x,v=wheel.dy*body.scale.y
     wheel.x=x+u*c-v*s;wheel.y=y+u*s+v*c
     wheel.z=floor?.height(wheel.x,wheel.y)??0
     const dz=T.MathUtils.clamp((wheel.z-z)/body.scale.z,-.03,.03)
     if(wheel.dz!==dz)adjust=true
     wheel.dz=dz
   }
   body.userData.roll(motion.distance,radius*body.scale.z,seconds,motion.steer,adjust)
   return contacts
 }
 return body
}

// Limpias y juntas sobre el cristal, por debajo de la línea de visión.
export function wipers(strip,x,z,w){
 for(const s of [-1,1]){
   const y=s*w*.235
   strip(trim,[x,y-.085,z],[x-.019,y+.02,z+.033],.012)
   strip(trim,[x-.012,y-.14,z+.021],[x-.027,y+.14,z+.048],.012)
 }
}
