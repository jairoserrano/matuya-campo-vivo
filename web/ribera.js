// El cauce procede del mapa. Solo el perfil de las orillas y los reflejos
// se obtienen aquí, sin introducir terreno transitable ni estados de agua.
import * as T from 'three'
import {random} from './plantas.js'

const {sin,cos,abs}=Math
const smooth=T.MathUtils.smoothstep
const profile=[-1.4,-1.1,-1,-.83,-.54,0,.54,.83,1,1.1,1.4]
const palette=[0x768947,0x8f7953,0x87966a,0x578a77,0x3a7a77,0x316c72].map(c=>new T.Color(c))

// Curso del arroyo que bordea el pueblo por el sur, al pie del monte.
export const course=(half,x)=>-half+3.1+.55*Math.cos(x*.31)+.36*Math.sin(x*.72)
export function bank(x,side,extent){
 const wave=sin(.81*x+side*1.4)*.084+sin(2.02*x-side*.6)*.059+cos(4*x+side)*.024
 const scale=1+.67*smooth(abs(x)-extent,0,37.5)
 const width=1.21+.085*cos(x*.35)+wave
 return {water:width*scale,edge:(1.57+.42*wave)*scale}
}

// La misma sección transversal se prolonga hasta el fondo en ambos
// extremos. Variar la anchura en Y mantiene ordenadas las curvas cerradas.
export function riverSection(channel,extent,from,to,steps){
 const xyz=[],uv=[],shades=[],ix=[]
 for(let i=0;i<=steps;i++){
   const x=from+(to-from)*i/steps,y=channel(x)
   const left=bank(x,-1,extent),right=bank(x,1,extent)
   for(let j=0;j<profile.length;j++){
     const offset=profile[j],u=abs(offset),{water,edge}=offset<0?left:right
     const d=u<=1?u*water:water+(u-1)*(edge-water)*2.5
     const z=u<=1?-.1:u<1.2?-.089:-.134
     const k=xyz.length/3
     xyz.push(x,y+Math.sign(offset)*d,z)
     uv.push(x,offset)
     const c=palette[Math.min(j,profile.length-j-1)]
     const value=.95+.11*sin(x*.42+offset)+.07*cos(x*1.95-offset*3)
     shades.push(value*c.r,value*c.g,value*c.b)
     if(i&&j){
       const a=k-profile.length
       ix.push(a-1,k-1,k,a-1,k,a)
     }
   }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
 g.setAttribute('color',new T.Float32BufferAttribute(shades,3))
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 g.setIndex(ix);g.computeVertexNormals()
 return g
}

// Aprovechar el reloj, el ruido y la iluminación de ambiente.js. Las
// coordenadas de las ondas siguen la curva, incluso al salir del mapa.
export function riverMaterial(){
 const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.49,side:T.DoubleSide})
 m.customProgramCacheKey=()=>'ribera'
 m.onBeforeCompile=shader=>{
   const uv='varying vec2 bankPoint;\n'
   shader.vertexShader=uv+shader.vertexShader.replace('#include <uv_vertex>',
     '#include <uv_vertex>\n bankPoint=uv;')
   shader.fragmentShader=uv+shader.fragmentShader.replace('#include <color_fragment>',`
     #include <color_fragment>
     vec2 p=bankPoint;
     float detail=1.-smoothstep(.025,.15,length(fwidth(p)));
     vec3 bed=texture2D(terrainNoise,localPlace.xy*.17).rgb;
     // La hierba asoma entre los granos. El lecho queda opaco hasta el
     // borde, sin ordenar una segunda superficie transparente sobre él.
     if(abs(p.y)>1.203+.153*(bed.r*.58+bed.g*.42))discard;
     float wet=1.-smoothstep(.97,1.035,abs(p.y)+.05*(bed.g-.5));
     vec2 uvFlow=mat2(.093,.051,-.29,.44)*p+vec2(-.016,.021)*waterTime;
     vec2 chop=mat2(.15,-.14,.57,.44)*p-vec2(.019,.025)*waterTime;
     vec2 wave=.56*texture2D(terrainNoise,uvFlow).rg+.44*texture2D(terrainNoise,chop).gr-.5;
     float crest=sin(p.y*47.+p.x*11.+wave.y*7.+1.7*sin(6.*p.x+waterTime)-waterTime*2.2);
     float peak=smoothstep(.74,1.,crest)*smoothstep(.04,.30,wave.y);
     float viewAngle=1.-abs(normalize(cameraPosition-localPlace).z);
     vec3 stream=mix(vColor.rgb,diffuseColor.rgb,.18)*(.93+.18*bed.g+.31*wave.y);
     stream+=vec3(.40,.55,.59)*(.13*viewAngle*viewAngle+detail*(.29*peak+.009*crest+.064*wave.x));
     vec3 sand=vColor.rgb*(.72+.39*bed.r+.16*bed.g+.08*bed.b);
     diffuseColor.rgb=mix(sand,stream,wet);
   `).replace('#include <roughnessmap_fragment>',`
     #include <roughnessmap_fragment>
     roughnessFactor=mix(.98,.54+.14*wave.x*detail,wet);
   `).replace('#include <normal_fragment_maps>',`
     #include <normal_fragment_maps>
     vec3 slope=(viewMatrix*vec4(wave.y,.14*crest+.66*wave.x,0.,0.)).xyz;
     normal=normalize(normal+.186*detail*wet*slope);
   `).replace('#include <lights_fragment_end>',`
     #include <lights_fragment_end>
     reflectedLight.directSpecular/=1.+reflectedLight.directSpecular*4.;
   `)
 }
 return m
}

// Hojas en cinta de los gramalotales y espigas de enea del bajo cauce.
export function rushes(spikes=false){
 const rng=random(spikes?485:6712)
 const pos=[],rgb=[],ix=[]
 function point(x,y,z,light,warm=1,blue=.76){
   pos.push(x,y,z);rgb.push(warm*light,light,blue*light)
   return pos.length/3-1
 }
 for(let i=0;i<(spikes?18:12);i++){
   const a=2.4*i+2*rng(),c=cos(a),s=sin(a),height=.47+.56*rng()
   const r=.10*rng(),width=(spikes?.012:.024)+rng()*.012
   const reach=(.13+.45*rng())*(spikes?.52:1)
   const hue=rng()<.17?1.83:.91+.33*rng()
   for(let j=0;j<3;j++){
     const v=j/2,d=r+reach*v*v,z=height*v-.2*reach*v*v
     const w=width*(1.1-.44*v)*(j===2?.05:1),lum=.38+.68*v
     const b=point(d*c-w*s,d*s+w*c,z,lum,hue)
     point(d*c+w*s,d*s-w*c,z,lum*1.18,hue)
     if(j)ix.push(b-2,b-1,b,b,b-1,b+1)
   }
 }
 if(spikes)for(let i=0;i<2;i++){
   const x=.062*i,y=-.037*i,z=.92+.154*i
   for(let j=0;j<4;j++){
     const v=[0,.81,.82,1][j],r=j>1?.017:.006
     const b=pos.length/3
     for(let k=0;k<4;k++){
       const a=k*Math.PI/2
       point(x+v*.08+r*cos(a),y+r*sin(a),z*v,j>1?.21:.67,j>1?3.6:1.32,.48)
       if(j){
         const u=b+k,t=b+(k+1)%4
         ix.push(u-4,t-4,u,u,t-4,t)
       }
     }
   }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
 g.setIndex(ix);g.computeVertexNormals()
 g.userData.foliage=g.userData.leaf=true
 return g
}
