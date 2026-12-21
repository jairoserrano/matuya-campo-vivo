// La cintura conserva su apoyo mientras el bajo sigue cada rodilla.
// La caída se evalúa con los mismos ángulos en el lote y en los retratos.
import * as T from 'three'
import {shape,clothSkirt,skirtSmall,legSkin,legMedium} from './cuerpo.js'

for(const g of [clothSkirt,skirtSmall]){
 g.userData.drape=true
 g.userData.pivot=0
}
const waist=shape([
 [-.063,.014,.012,.014],[-.056,.078,.065,.014],[-.04,.105,.079,.009],
 [-.015,.118,.089,.004],[.009,.114,.079],[.027,.102,.067],[.046,.09,.053],[.052,.03,.03]
],20,.01,true)

// Pantalón corto bajo la falda. La continuidad en la rodilla procede de
// la misma malla, con los mismos pesos, dividida únicamente por material.
function lining(leg){
 const {position}=leg.attributes
 const indices=leg.index.array
 const knee=indices.findIndex((id,i)=>i%3===0&&position.getZ(id)>-.24)
 return [indices.slice(0,knee),indices.slice(knee)].map((part,j)=>{
   const mesh=leg.clone()
   mesh.userData.woven=!!j
   mesh.setIndex(new T.BufferAttribute(part,1))
   return mesh
 })
}
const full=lining(legSkin),simple=lining(legMedium)
export const skirtLeg=medium=>medium?simple:full

export function skirtMaterial(base){
 const material=base.clone(),previous=base.onBeforeCompile
 material.side=T.DoubleSide
 material.customProgramCacheKey=()=>'cuerpo:falda'
 material.onBeforeCompile=(shader,renderer)=>{
   previous.call(material,shader,renderer)
   shader.vertexShader='attribute vec4 jointRotation;\n'+shader.vertexShader
     .replace('#include <beginnormal_vertex>',`
       #include <beginnormal_vertex>
       float fall=clamp(-position.z,0.,1.);
       float slope=mix(jointRotation.x,jointRotation.y,smoothstep(-.48,.48,position.x));
       float tilt=jointRotation.w-1.;
       float twist=mix(tilt,clamp(slope,-1.45,.6),smoothstep(.01,.49,fall));
       float c=cos(twist),s=sin(twist);
       objectNormal.yz=mat2(c,s,-s,c)*objectNormal.yz;
     `).replace('#include <begin_vertex>',`
       #include <begin_vertex>
       float fold=smoothstep(.2,1.07,abs(slope));
       float depth=(.146-.056*fold*smoothstep(.18,.86,fall))*position.y;
       float reach=.247*fall;
       float lip=.051*fall*fall*fall*smoothstep(.52,1.37,-slope);
       float hem=.036*fall*fall+.034*fold*smoothstep(.85,1.,fall);
       float back=smoothstep(.14,.34,jointRotation.z)*fold*max(0.,position.y)*fall*fall*fall;
       float knee=smoothstep(1.42,1.9,-slope)*smoothstep(.2,.75,fall)*max(0.,-position.y);
       float bend=knee*smoothstep(.81,1.,fall);
       float hip=smoothstep(.1,.94,-slope)*max(0.,position.y)*smoothstep(0.,.24,fall)*(1.-smoothstep(.39,.73,fall));
       float width=mix(.174,.185,smoothstep(.12,.77,fall));
       transformed.x=(width-.033*fold*fall)*position.x;
       transformed.y=reach*sin(slope)+depth*c-lip+.074*back-.087*bend+.092*hip;
       transformed.z=max(.003-jointRotation.z,.017*(1.-fall)-reach*cos(slope)+depth*s-hem+.119*back+.029*knee-.062*bend);
     `)
 }
 return material
}

export function fitSkirt(parent,part,color,medium,batched){
 const source=medium?skirtSmall:clothSkirt
 const mesh=part(parent,batched?source:source.clone(),color,0,0,0,1,1,1)
 const seat=part(parent,waist,color,0,0,0,1,1,1)
 mesh.name='falda'
 const pose=new T.Vector4()
 if(batched)mesh.userData.joint={quaternion:pose}
 else mesh.geometry.userData.privatePose=true
 return (legs,riding,body)=>{
   // En moto o bicicleta la prenda se reparte entre ambos muslos.
   mesh.visible=seat.visible=!riding
   if(riding)return
   const a=legs[0].rotation.x,b=legs[1].rotation.x,h=legs[0].position.z
   const tilt=body.rotation.x
   mesh.position.z=seat.position.z=h
   seat.rotation.x=.5*tilt
   seat.scale.y=.91-.18*T.MathUtils.smoothstep(tilt,.2,.75)
   seat.scale.z=Math.min(1,(h-.003)/.063)
   if(batched){pose.set(a,b,h,tilt+1);return}
   const p=source.attributes.position,out=mesh.geometry.attributes.position
   for(let i=0;i<p.count;i++){
     const x=p.getX(i),fall=-p.getZ(i)
     const slope=T.MathUtils.lerp(a,b,T.MathUtils.smoothstep(x,-.48,.48))
     const fold=T.MathUtils.smoothstep(Math.abs(slope),.2,1.07)
     const depth=(.146-.056*fold*T.MathUtils.smoothstep(fall,.18,.86))*p.getY(i)
     const twist=T.MathUtils.lerp(tilt,T.MathUtils.clamp(slope,-1.45,.6),T.MathUtils.smoothstep(fall,.01,.49))
     const lip=.051*fall**3*T.MathUtils.smoothstep(-slope,.52,1.37)
     const hem=.036*fall*fall+.034*fold*T.MathUtils.smoothstep(fall,.85,1)
     const back=T.MathUtils.smoothstep(h,.14,.34)*fold*Math.max(0,p.getY(i))*fall**3
     const knee=T.MathUtils.smoothstep(-slope,1.42,1.9)*T.MathUtils.smoothstep(fall,.2,.75)*Math.max(0,-p.getY(i))
     const bend=knee*T.MathUtils.smoothstep(fall,.81,1)
     const hip=T.MathUtils.smoothstep(-slope,.1,.94)*Math.max(0,p.getY(i))*T.MathUtils.smoothstep(fall,0,.24)*(1-T.MathUtils.smoothstep(fall,.39,.73))
     const width=T.MathUtils.lerp(.174,.185,T.MathUtils.smoothstep(fall,.12,.77))
     const y=.247*fall*Math.sin(slope)+depth*Math.cos(twist)-lip+.074*back-.087*bend+.092*hip
     const z=.017*(1-fall)-.247*fall*Math.cos(slope)+depth*Math.sin(twist)-hem+.119*back+.029*knee-.062*bend
     out.setXYZ(i,(width-.033*fold*fall)*x,y,Math.max(.003-h,z))
   }
   out.needsUpdate=true
   mesh.geometry.computeVertexNormals()
   mesh.geometry.boundingSphere=null
 }
}
