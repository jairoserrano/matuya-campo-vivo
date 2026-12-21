import * as T from 'three'
import {loadAtlas} from './recursos.js'
import {metresPerUnit} from './medidas.js'

// Las superficies mantienen su color, sus coordenadas y su selección
// también mientras llega el atlas o si falla el descodificador del navegador.
export function landscape(renderer){
 const neutral=new T.DataArrayTexture(new Uint8Array(4*13),1,1,13)
 neutral.needsUpdate=true
 const uniforms={localPBR:{value:neutral},pbrMix:{value:0},wetGround:{value:0},aoStrength:{value:1}}
 let token,active,size=0,wanted=0,began=0,released=false,failed=false
 const wake=()=>window.dispatchEvent(new Event('matuya-recursos'))
 async function quality(side){
   if(released||!failed&&wanted===side)return
   wanted=side;failed=false
   token?.abort()
   if(!side){
     active?.release()
     active=null;size=0
     uniforms.localPBR.value=neutral
     uniforms.pbrMix.value=0
     wake()
     return
   }
   if(size===side)return
   token=new AbortController()
   const {signal}=token
   const start=performance.now()
   try{
     const next=await loadAtlas('terreno/suelo-'+side,renderer,{signal})
     if(signal.aborted){next.release();return}
     const texture=next.texture
     if(!texture.isCompressedArrayTexture||texture.image.depth!==13||
        texture.image.width!==side||texture.image.height!==side){
       next.release()
       throw Error('La textura no coincide con el catálogo del terreno')
     }
     active?.release()
     active=next
     size=side
     uniforms.localPBR.value=texture
     began=performance.now()
     if(matchMedia('(prefers-reduced-motion: reduce)').matches)uniforms.pbrMix.value=1
     performance.measure('Matuya · carga del terreno '+side,{start,end:began})
     wake()
   }catch(error){
     if(!signal.aborted&&error.name!=='AbortError'){
       failed=true
       console.warn('Matuya · se mantienen los materiales disponibles',error)
       wake()
     }
   }
 }
 function weather(w,via){
   // Los milímetros corresponden al día, no a este minuto. Es un aspecto
   // húmedo ilustrativo, sin generar chubascos ni inferir inundaciones.
   const rain=Math.max(0,w?.rain||0)
   const earlier=via?.rain||[]
   const retained=(earlier.at(-2)||0)*.19+(earlier.at(-3)||0)*.07
   uniforms.wetGround.value=T.MathUtils.smoothstep(rain+retained,0,34)
 }
 function frame(){
   if(active&&uniforms.pbrMix.value<1){
     uniforms.pbrMix.value=Math.min(1,(performance.now()-began)/340)
     if(uniforms.pbrMix.value<1)wake()
   }
 }
 function dispose(){
   released=true;token?.abort();active?.release();neutral.dispose()
 }
 return {uniforms,quality,weather,dispose,frame,get size(){return size},get wanted(){return wanted},get failed(){return failed}}
}

const header=`
 uniform highp sampler2DArray localPBR;
 uniform float pbrMix,wetGround,aoStrength;
 const float metres=${metresPerUnit};
 vec2 pbrNormal=vec2(0.);
 vec2 grainCoord=vec2(0.);
 float localRough=1.,grainMix=0.,pool=0.,grainAO=1.;
 // Albedo de los suelos (sRGB sin conversión en el contenedor lineal).
 vec3 groundColor(float layer,vec2 uv){
   vec3 s=texture(localPBR,vec3(uv,layer+8.)).rgb;
   return mix(s/12.92,pow((s+.055)/1.055,vec3(2.4)),step(.04045,s));
 }
 vec3 sampleLand(vec3 base,float layer,vec2 uv,float wet,float blend,float detail){
   grainCoord=uv;
   vec4 p=texture(localPBR,vec3(uv,layer));
   localRough=clamp(p.a,.34,1.);
   pbrNormal=(p.rg*2.-1.)*vec2(1.,-1.);
   grainMix=detail;
   grainAO=1.-.28*max(0.,.52-p.b)*detail*aoStrength;
   vec3 result=base*clamp(1.+(p.b-.5)*1.42,.38,1.64);
   if(layer<4.5)result=mix(result,groundColor(layer,uv),blend);
   // Oscurecimiento y brillo de la película superficial. Evitar mojar
   // por igual los huecos del material y las crestas de las piedras.
   pool=wet*(1.-smoothstep(.19,.71,p.b));
   localRough=mix(localRough,.25,pool*.87);
   if(layer==2.)localRough=max(.84,localRough);
   return mix(base,result*(1.-.22*wet-.16*pool),detail);
 }
`

const lawn=`
 float patchiness=smoothstep(.28,.69,stains+.22*(fine.g-.5));
 vec2 meadowUV=metres*localPlace.xy/1.4+.13*vec2(fine.g,stains);
 vec3 turf=sampleLand(diffuseColor.rgb,2.,meadowUV,.36*wetGround,.23,grain);
 // Parches de tierra bajo la hierba, con fase distinta a la de las hojas.
 vec2 earthUV=mat2(.8,.6,-.6,.8)*localPlace.xy*(metres/2.1);
 vec3 earth=groundColor(1.,earthUV);
 diffuseColor.rgb=mix(turf,earth,.27*grain*(1.-patchiness));
`
const dirt=`
 vec2 footpath=metres*localPlace.xy+.15*fine.rg;
 diffuseColor.rgb=sampleLand(diffuseColor.rgb,0.,footpath,wetGround,.41,grain);
`
const built=`
 float layer=surfaceUv.z;
 if(layer>4.5&&layer<6.5){
   vec2 roadUV=localPlace.xy*metres;
   float edge=abs(surfaceUv.x-.5);
   float rut=1.-smoothstep(.05,.12,abs(edge-.24));
   float track=smoothstep(.19,.85,fine.g+.15*rut);
   // Desgaste a escala de la vía. El borde conserva su anchura funcional.
   float shoulder=smoothstep(.355,.515,edge+.055*(fine.g-.5)+.024*(fine.r-.5));
   float narrow=step(5.5,layer);
   float wet=wetGround*mix(.34,.97,track);
   vec2 uv=roadUV/mix(2.1,1.,narrow)+.065*vec2(fine.g,fine.g);
   vec3 path=sampleLand(diffuseColor.rgb,mix(4.,0.,narrow),uv,wet,.35,grain);
   localRough=max(.71-.26*pool,localRough);
   vec3 sand=groundColor(3.,mat2(.8,.6,-.6,.8)*roadUV/3.5);
   path=mix(path,sand,.15*grain*(1.-track));
   vec3 verge=groundColor(1.,roadUV/2.1);
   diffuseColor.rgb=mix(path,verge,.57*grain*shoulder);
 }else if(abs(layer-7.)<.5){
   diffuseColor.rgb=sampleLand(diffuseColor.rgb,2.,localPlace.xy*(metres/1.4),wetGround*.26,.2,grain);
 }else if(layer>=0.&&layer<8.5){
   bool wood=abs(layer-4.)<.5||layer>7.5;
   bool brick=abs(layer-2.)<.5;
   float swatch=brick?6.:wood?7.:5.;
   vec2 uv=surfaceUv.xy*metres;
   if(wood)uv=uv.yx/.8;
   if(brick)uv/=vec2(.81,1.04)*1.25;
   float damp=wetGround*(layer==1.||layer==3.?.56:.08);
   diffuseColor.rgb=sampleLand(diffuseColor.rgb,swatch,uv,damp,0.,grain);
   if(layer==3.)localRough=.37-.16*damp;
 }
`

// Base ortonormal en la orientación real de la cara, también con la
// transformación de instancia y sobre las caras inclinadas del techo.
const perturb=`
 vec3 dpdx=dFdx(-vViewPosition),dpdy=dFdy(-vViewPosition);
 vec2 gradX=dFdx(grainCoord),gradY=dFdy(grainCoord);
 if(grainMix>.001){
   vec3 s=cross(dpdy,normal),t=cross(normal,dpdx);
   vec3 du=s*gradX.x+t*gradY.x,dv=s*gradX.y+t*gradY.y;
   float scale=inversesqrt(max(max(dot(du,du),dot(dv,dv)),1.e-14));
   normal=normalize(normal+(du*pbrNormal.x+dv*pbrNormal.y)*scale*grainMix*(.67-.38*pool));
   roughnessFactor=mix(roughnessFactor,localRough,grainMix);
 }
`

export function coat(shader,key,uniforms){
 const code=key==='grass'?lawn:key==='dirt'?dirt:key==='buildings'||key==='counter'?built:''
 if(!code)return
 Object.assign(shader.uniforms,uniforms)
 shader.fragmentShader=header+shader.fragmentShader
   .replace('#include <roughnessmap_fragment>',`
     float grain=pbrMix*(1.-smoothstep(.027,.103,length(fwidth(localPlace))));
     if(grain>.001){${code}}
     #include <roughnessmap_fragment>`)
   .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+perturb)
   .replace('#include <aomap_fragment>','#include <aomap_fragment>\nreflectedLight.indirectDiffuse*=grainAO;')
}

// Mantener intacta la capa de crecimiento, el color de inspección, las
// señales de estrés y los bordes de selección. Solo se detalla la tierra.
export function coatSoil(shader,uniforms){
 Object.assign(shader.uniforms,uniforms)
 shader.fragmentShader=header+shader.fragmentShader
   .replace('// Detalle PBR de tierra',`
     float amount=pbrMix*(1.-smoothstep(.025,.11,length(fwidth(field))));
     if(amount>.001){
       soilColor=sampleLand(soilColor,1.,field*(metres/2.1)+.12*loam,
           moisture*.5,.18,amount);
       soilColor*=grainAO;
     }`)
   .replace('roughnessFactor-=.26*wetBed;',`
     grainMix*=1.-smoothstep(.16,.88,bed.y)*(1.-bed.w);
     roughnessFactor-=.26*wetBed;`)
   .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+perturb)
}
