// Moldes para piezas de ciclos. Todas las operaciones se ejecutan una
// vez al pedir cada modelo. El giro de las ruedas sólo cambia la matriz.
import * as T from 'three'
import {reflections} from './chapa.js'

const tau=2*Math.PI
const rubber=0x23272b,satin=0x434b52,alloy=0x9aa6ab,chrome=0xd6dedc
const teal=0x128997,red=0xbc3327,wine=0x6b1c19
export const trim={rubber,satin,alloy,chrome,teal,red,wine}

// El mismo identificador conserva su esmalte en la calle y al aparcar.
// Es un rasgo de representación. No indica estado de uso ni propiedad.
const palette=values=>values.map(value=>new T.Color(value))
const enamels={
 Moto:palette([red,0x394563,0xab2d1f,0x742432,0x17626c,0x404444,0x234f78]),
 Bicicleta:palette([teal,0x985537,0x207468,0x265797,0x476240,0xb07e22,0x087e95])
}
export function cycleTint(kind,uid){
 const colors=enamels[kind]??enamels.Bicicleta
 let key=0
 for(const c of String(uid??''))key=(Math.imul(key,31)+c.charCodeAt(0))>>>0
 return colors[key%colors.length]
}

// Color y acabado de cada vértice en el mismo lote. En vehículos en uso
// sólo emiten la lente delantera y la luz de posición trasera. No se crean
// luces puntuales, texturas ni pases de transparencia por vehículo.
export const cycleFinish=new T.MeshStandardMaterial({vertexColors:true})
cycleFinish.onBeforeCompile=shader=>{
 shader.uniforms.cycleReflections=reflections
 const varyings='varying vec4 cycleCoat; varying float axle;\n'
 shader.vertexShader='attribute vec4 polish;\n'+varyings+shader.vertexShader
   .replace('#include <begin_vertex>','#include <begin_vertex>\n cycleCoat=polish; axle=position.x;')
   .replace('#include <color_vertex>',`
     #include <color_vertex>
     // La cuarta componente del color de vértice limita la pintura a
     // los tubos y la chapa. El metal, las ópticas y la goma son opacos.
     #ifdef USE_INSTANCING_COLOR
       vColor.rgb=color.a>0.?instanceColor*color.a:color.rgb;
     #endif
     vColor.a=1.;
   `)
 shader.fragmentShader='uniform float cycleReflections;\n'+varyings+shader.fragmentShader
   .replace('#include <color_fragment>',`
     #include <color_fragment>
     // Los surcos se mueven con la goma. Al ocupar menos de dos píxeles
     // se funden en la banda para evitar el parpadeo de una trama fina.
     if(dot(cycleCoat.zw,cycleCoat.zw)>.62){
       float a=atan(cycleCoat.w,cycleCoat.z);
       float tread=10.185916*a+abs(axle)*31.;
       float contrast=1.-smoothstep(.2,.53,fwidth(tread));
       float seam=1.-smoothstep(.06,.13,abs(fract(tread)-.5));
       diffuseColor.rgb*=1.+contrast*(.05-seam*.57);
     }
   `)
   .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor=cycleCoat.x;')
   .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\n metalnessFactor=.48*step(cycleCoat.x,.43);')
   .replace('#include <emissivemap_fragment>',`
     #include <emissivemap_fragment>
     if(cycleCoat.y>0.){
       float axial=max(0.,dot(normal,normalize(vViewPosition)));
       totalEmissiveRadiance+=diffuseColor.rgb*cycleCoat.y*(.68+pow(axial,6.));
     }
   `)
   .replace('#include <lights_fragment_end>',`
     #include <lights_fragment_end>
     // Una sola lectura del reflejo aproximado del horizonte, con la
     // misma opción de calidad que la chapa de los vehículos grandes.
     if(cycleReflections>0. && cycleCoat.x<.43){
       vec3 ray=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
       vec3 ambient=mix(vec3(.21,.31,.26),vec3(.72,.94,1.1),smoothstep(-.16,.16,ray.z));
       reflectedLight.indirectSpecular+=cycleReflections*(.88-cycleCoat.x)*ambient*sqrt(reflectedLight.indirectDiffuse);
     }
   `)
}

const finish=new Map([[rubber,.91],[satin,.59],[alloy,.42],[chrome,.24]])
export function mold(){
 const position=[],colors=[],polish=[],indices=[],tint=new T.Color()
 function point([x,y,z],color,light=0,shade=1,u=0,v=0){
   tint.setHex(color)
   position.push(x,y,z)
   const enamel=color===red||color===teal?shade:color===wine?.42*shade:0
   colors.push(tint.r*shade,tint.g*shade,tint.b*shade,enamel)
   polish.push(finish.get(color)??.47,light,u,v)
   return position.length/3-1
 }
 // Las secciones consecutivas tienen el mismo número de puntos y orden.
 function band(a,b,closed=true){
   for(let i=0;i<a.length-(closed?0:1);i++){
     const j=(i+1)%a.length
     indices.push(a[i],a[j],b[i],b[i],a[j],b[j])
   }
 }
 function cap(ids){
   for(let i=2;i<ids.length;i++)indices.push(ids[0],ids[i-1],ids[i])
 }
 function shell(rows,n,coord,capped=false){
   let before
   for(const row of rows){
     const ring=[]
     for(let j=0;j<n;j++){
       const a=tau*j/n
       ring.push(point(...coord(row,Math.cos(a),Math.sin(a),j)))
     }
     if(before)band(before,ring)
     else if(capped)cap(ring.slice().reverse())
     before=ring
   }
   if(capped)cap(before)
 }
 // Perfil de revolución en el eje de los bujes.
 function lathe(rows,n,capped=false){
   shell(rows,n,([x,r,c,tread],co,si)=>[[x,r*co,r*si],c,0,1,tread?co:0,tread?si:0],capped)
 }
 // Secciones transversales sobre el eje longitudinal del vehículo.
 function hull(x,rows,n,power=1){
   const curve=t=>Math.sign(t)*Math.abs(t)**power
   shell(rows,n,([y,z,w,h,c,l],co,si)=>
     [[x+curve(co)*w,y,z-curve(si)*h],c,l,1-.16*si],true)
 }
 function tube(c,a,b,r,n=6,end=r,caps=false){
   const axis=new T.Vector3().subVectors(new T.Vector3(...b),new T.Vector3(...a)).normalize()
   const u=Math.abs(axis.x)<.8?new T.Vector3(1,0,0):new T.Vector3(0,1,0)
   u.addScaledVector(axis,-axis.dot(u)).normalize()
   const v=new T.Vector3().crossVectors(axis,u)
   shell([[a,r],[b,end]],n,([[x,y,z],size],co,si)=>[
     [x+size*(u.x*co+v.x*si),y+size*(u.y*co+v.y*si),z+size*(u.z*co+v.z*si)],c],caps)
 }
 function line(c,r,n,...path){
   for(let j=1;j<path.length;j++)tube(c,path[j-1],path[j],r,n)
 }
 // Guardabarros curvo. La sección envuelve la banda de rodadura sin
 // cerrar el espacio del neumático entre las dos barras de la horquilla.
 function guard(y,z,start,end,section,n){
   let prev
   for(let j=0;j<=n;j++){
     const a=start+(end-start)*j/n
     const next=section.map(([x,r,color])=>point([x,y+r*Math.sin(a),z+r*Math.cos(a)],color))
     if(prev)band(prev,next,false)
     prev=next
   }
 }
 function sheet(color,corners,light=0){
   cap(corners.map(v=>point(v,color,light)))
 }
 // El fleje sigue una hélice alrededor del amortiguador. Cada vuelta
 // enlaza con la siguiente sin tener que superponer cilindros.
 function spring(x,y,z,v,h){
   const dy=v-y,dz=h-z,length=Math.hypot(dy,dz)
   let prev
   for(let j=0;j<=48;j++){
     const t=j/48,a=t*tau*6,c=Math.cos(a),s=Math.sin(a)
     const section=(r,offset,color)=>point([
       x+c*r,y+dy*t+(dz*s*r+dy*offset)/length,z+dz*t+(dz*offset-dy*s*r)/length
     ],color)
     const next=[section(.012,.004,alloy),section(.018,0,chrome),section(.012,-.004,satin)]
     if(prev)band(prev,next,false)
     prev=next
   }
 }
 function cast(name){
   const g=new T.BufferGeometry()
   for(const [key,values,size] of [['position',position,3],['color',colors,4],['polish',polish,4]])
     g.setAttribute(key,new T.Float32BufferAttribute(values,size))
   g.setIndex(indices)
   g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere()
   g.name=name
   g.userData.cycle=true
   return g
 }
 return {tube,line,lathe,hull,guard,sheet,spring,cast}
}

// En el estacionamiento no se articulan ruedas, bielas ni sillín. Una
// sola malla conserva sus colores y deja las ópticas apagadas.
export function parkedGeometry(group){
 const g=new T.BufferGeometry(),points=[],normals=[],colors=[],coat=[],indices=[]
 const p=new T.Vector3(),n=new T.Matrix3()
 group.updateMatrixWorld()
 for(const part of group.children){
   if(!part.isMesh)continue
   const {attributes:a,index}=part.geometry,offset=points.length/3
   n.getNormalMatrix(part.matrixWorld)
   for(let i=0;i<a.position.count;i++){
     p.fromBufferAttribute(a.position,i).applyMatrix4(part.matrixWorld)
     points.push(p.x,p.y,p.z)
     p.fromBufferAttribute(a.normal,i).applyNormalMatrix(n)
     normals.push(p.x,p.y,p.z)
     colors.push(a.color.getX(i),a.color.getY(i),a.color.getZ(i),a.color.getW(i))
     coat.push(a.polish.getX(i),0,a.polish.getZ(i),a.polish.getW(i))
   }
   for(const i of index.array)indices.push(offset+i)
 }
 for(const [name,values,size] of [['position',points,3],['normal',normals,3],['color',colors,4],['polish',coat,4]])
   g.setAttribute(name,new T.Float32BufferAttribute(values,size))
 g.setIndex(indices)
 g.computeBoundingBox();g.computeBoundingSphere()
 g.userData.cycle=true
 return g
}
