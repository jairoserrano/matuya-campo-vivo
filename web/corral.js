// El inventario y la ubicación son los del hogar. Los gestos son locales
// y nunca generan una entrega de leche, un huevo ni un desplazamiento.
import * as T from 'three'
import {jointMaterial} from './cuerpo.js'
import {contact} from './piezas-rurales.js'
import {ruralAnatomy,bovineNeck,avianNeck} from './anatomia-rural.js'
import {random} from './plantas.js'
import {BUFFALO} from './ganado.js'

const cows=[0x885439,0xf4ecdc,0xc3784b,0x52483d,0xe1b178]
const hens=[0xeeddb8,0xc07343,0xfff7e4,0x795135,0xe6c798,0xb05836,0x655650]
const {sin,cos}=Math
const neck={quaternion:new T.Quaternion()}
const jaw={quaternion:new T.Quaternion()},chew=new T.Euler()
const side=new T.Vector3(0,1,0)

// Una sola textura lineal para la dirección y la variación fina del pelo.
// El filtrado mip suprime el detalle antes de que produzca centelleo.
function fleece(){
 const n=128,rng=random(3707),bytes=new Uint8Array(n*n*4)
 for(let i=0;i<bytes.length;i+=4){
   bytes[i]=rng()*256;bytes[i+1]=rng()*256;bytes[i+2]=127;bytes[i+3]=255
 }
 const map=new T.DataTexture(bytes,n,n)
 map.wrapS=map.wrapT=T.RepeatWrapping
 map.magFilter=T.LinearFilter
 map.minFilter=T.LinearMipmapLinearFilter
 map.generateMipmaps=true;map.needsUpdate=true
 return map
}

// Piel y pluma comparten material. Las marcas se calculan en la pose de
// reposo antes del giro, de modo que ni la cabeza ni la cámara las deslizan.
export function coats(materials){
 const base=new T.MeshStandardMaterial({vertexColors:true,roughness:.92})
 const fibre=fleece()
 base.onBeforeCompile=shader=>{
   shader.uniforms.fibre={value:fibre}
   const v='varying vec3 coatPoint; varying float coatType; varying vec3 accent; varying float patternOffset;\n'
   shader.vertexShader='attribute float coat;\n'+v+shader.vertexShader
     .replace('#include <color_vertex>',`
       #include <color_vertex>
       if (coat<.5) vColor.xyz=color.xyz;
       coatType=coat;
       accent=instanceColor;
       patternOffset=dot(instanceMatrix[3].xy,vec2(1.37,2.03));
       coatPoint=position;
     `)
   shader.fragmentShader='uniform sampler2D fibre;\n'+v+shader.fragmentShader.replace('#include <color_fragment>',`
     #include <color_fragment>
     vec3 p=coatPoint;
     vec2 coatUV=vec2(p.x+.75*p.y,p.z+.62*p.y+.28*p.x);
     vec2 speckle=texture2D(fibre,coatUV*vec2(2.1,10.)).rg-.5;
     vec3 scatter=texture2D(fibre,coatUV*.39).rgb-.5;
     // Un búfalo no tiene manchas: su color llega más oscuro que el de cualquier vaca.
     if (coatType>.5 && coatType<1.5 && accent.r>.055) {
       vec3 q=p*vec3(13.,13.,17.)+accent*2.7+patternOffset;
       float hide=sin(q.x+.9*sin(1.5*q.z+q.y))+.72*cos(1.63*q.z+2.*q.y)
         +.25*sin(3.*q.x+4.*q.y+2.*q.z)+.11*cos(6.*q.z+3.*q.x)
         +.095*scatter.x+.065*speckle.r;
       float limit=mix(.56,1.4,step(.14,accent.r-accent.b));
       vec3 tint=accent.g>.62?vec3(.055,.037,.026):vec3(.81,.71,.55);
       float mane=1.-smoothstep(.064,.15,p.x);
       diffuseColor.rgb=mix(diffuseColor.rgb,tint,mane*smoothstep(limit,limit+.12,hide));
     }
     if (coatType>4.5 && accent.g<.26) {
       float stripe=abs(p.y+.004*sin(107.*p.x))+.005*scatter.y+.002*speckle.g;
       float white=(1.-smoothstep(.011,.016,stripe+abs(.056-p.z)*.54))*smoothstep(.023,.042,p.z);
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.81,.71,.55),white);
     }
     if (coatType>3.5 && coatType<4.5 && abs(p.y)>.037) {
       // Pabellón de la oreja. El pigmento sigue la cara interior del
       // pliegue y se desvanece antes de los bordes cubiertos de pelo.
       float v=abs(p.y);
       float fold=smoothstep(.002,.008,p.x-.004+.25*v);
       fold*=smoothstep(.048,.066,v)*(1.-smoothstep(.085,.105,v));
       fold*=1.-smoothstep(.012,.020,abs(p.z-.020));
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.31,.115,.072),fold*.87);
     }
     if (coatType>1.5 && coatType<3.5) {
       // Velo de pequeñas cobertoras escalonadas sobre las remeras largas.
       vec2 feather=vec2(p.x+.36*p.y,p.z+.22*p.x+.003*sin(126.*p.y))*vec2(86.,160.);
       feather.x+=.5*floor(feather.y);
       float barb=fract(feather.y)-.51*pow(abs(fract(feather.x)-.5),1.3);
       float fade=1.-smoothstep(.1,.55,fwidth(p.z*160.));
       diffuseColor.rgb*=1.+fade*(.115*smoothstep(.65,.9,barb)-.06);
     }
     if (coatType>.5) diffuseColor.rgb*=1.+.22*speckle.x+.10*scatter.y;
     if (coatType>4.5) {
       float sideNose=abs(p.y)-.024;
       vec2 nasal=vec2(sideNose,(p.x-.148+.37*sideNose)*1.92);
       float r=length(nasal);
       float opening=(1.-smoothstep(.006,.011,r))*smoothstep(.005,.014,p.z);
       // El pelaje se va afinando en el hocico y cede a la piel húmeda.
       float skin=smoothstep(.117,.134,p.x+.14*p.z+.004*scatter.y);
       float line=abs(p.z+.016+.21*(p.x-.149));
       float lip=(1.-smoothstep(.0009,.0034,line))*smoothstep(.103,.125,p.x);
       vec3 nose=mix(vec3(.072,.043,.034),vec3(.35,.16,.124),smoothstep(.07,.38,accent.g));
       nose*=1.+.46*speckle.x+.11*scatter.g+.21*smoothstep(.005,.024,p.z);
       diffuseColor.rgb=mix(diffuseColor.rgb,nose,skin)*(1.-lip*.87);
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.008,.004,.003),opening);
     }
   `).replace('#include <roughnessmap_fragment>',`
     #include <roughnessmap_fragment>
     if (coatType<.5) roughnessFactor=.64;
     if (coatType>4.5) roughnessFactor-=.42*smoothstep(.117,.134,coatPoint.x);
   `)
 }
 const bending=jointMaterial(base)
 base.addEventListener('dispose',()=>fibre.dispose())
 bending.customProgramCacheKey=()=>'granja-articulada'
 const g=ruralAnatomy()
 for(const geometry of [g.cow,g.skull,g.hen])materials.set(geometry,bending)
 for(const geometry of [g.tail,g.beak,g.foot,...g.cows,...g.hens])materials.set(geometry,base)
}

export function cow(part,id,level,time,care=0,dark=0){
 const shapes=ruralAnatomy(),skin=id>=BUFFALO?0x37302d:cows[id%cows.length]
 if(level<2){
   part(shapes.cows[level],skin,0,0,0,1,1,1)
   if(level===1)part(contact,0xffffff,0,0,.001,.84,.34,1)
   return
 }
 const rhythm=id*2.399+time*(.71+(id%5)*.052)
 const phase=rhythm+.39*sin(.71*rhythm)
 const low=(.5+.5*sin(phase))**1.6
 const graze=low*(1-.63*care)*(1-.54*dark)
 const pitch=-.09+1.25*graze,nod=.64+.705*graze+.024*sin(phase*5)
 const {x,z,reach,rise}=bovineNeck
 const u=x+reach*cos(pitch)+rise*sin(pitch),h=z-reach*sin(pitch)+rise*cos(pitch)
 part(contact,0xffffff,0,0,.001,.84,.34,1)
 for(const flank of [-1,1])for(const leg of [-1,1]){
   const u=(leg<0?-.195:.183)+(leg<0?-.014:.018)*flank
   part(contact,0xffffff,u,flank*.067,.0015,.106,.084,1)
 }
 neck.quaternion.setFromAxisAngle(side,pitch)
 part(shapes.cow,skin,x,0,0,1,1,1,0,0,0,neck)
 const glance=.073*sin(phase*.74)*(1-graze)
 // Al levantar la cabeza la mandíbula abre, cruza y cierra. Durante
 // el pastoreo se acorta el arco para mantener el morro sobre el pasto.
 const bite=time*(5.72+.19*(id%7))+id+.22*sin(phase)
 const weight=(1-.88*graze)*(.9+.1*cos(.93*phase))
 jaw.quaternion.setFromEuler(chew.set(0,.023*(1-cos(bite))*weight,.031*sin(bite)*weight))
 part(shapes.skull,skin,u,0,h,1,1,1,glance,nod,.026*sin(phase*1.84),jaw)
 const flick=Math.max(0,cos(phase*.84))**4
 const swing=(.067*sin(phase*2.1)+.249*flick*sin(rhythm*7))*(1-.55*dark)
 part(shapes.tail,skin,-.245,0,.377,1,1,1,0,0,swing)
}

export function hen(part,id,level,time,care=0,dark=0){
 const shapes=ruralAnatomy(),plumage=hens[id%hens.length]
 if(level<2){
   part(shapes.hens[level],plumage,0,0,0,1,1,1)
   return
 }
 const rhythm=id*2.399+time*(2.29+(id%5)*.159)
 const phase=rhythm+.35*sin(.48*rhythm)+.19*sin(.29*rhythm)
 const pulse=Math.max(0,sin(phase))**4
 const extra=Math.max(0,sin(phase*2+.9))**5
 const peck=Math.max(pulse,extra*care)*(1-.91*dark)
 const look=(1-peck)*(1-.82*dark)
 const pitch=.067*sin(phase*2.3)*look+2.056*peck
 const {x,z,reach,rise}=avianNeck
 const u=x+reach*cos(pitch)+rise*sin(pitch),h=z-reach*sin(pitch)+rise*cos(pitch)
 const glance=.22*Math.tanh(2*sin(phase*.8))*look
 part(contact,0xffffff,0,0,.001,.12,.104,1)
 neck.quaternion.setFromAxisAngle(side,pitch)
 part(shapes.hen,plumage,x,0,0,1,1,1,0,0,0,neck)
 part(shapes.beak,plumage,u,0,h,1,1,1,glance,.08+.69*peck)
 // Una pata permanece en tierra. La otra adelanta los dedos y rasca
 // hacia atrás antes de un picotazo. No hay desplazamiento del animal.
 const step=phase*.5+2.35,leg=sin(step)
 let shift=0,lift=0,tilt=0
 if(Math.abs(leg)>.9&&dark<1){
   const u=.5-.5*cos(step)*Math.sign(leg)/Math.sqrt(1-.9*.9)
   const k=(1-dark)*(1-peck),forward=u<.32
   // Subir la pata para adelantarla, apoyar los dedos durante el
   // barrido y levantarlos de nuevo al devolver la pata al centro.
   const arc=forward?u/.32:u>.76?(1-u)/.24:0
   const air=k*sin(Math.PI*arc)**2
   const slide=arc?(forward?1:-1)*T.MathUtils.smoothstep(arc,0,1):
     1-2*T.MathUtils.smoothstep(u,.32,.76)
   shift=.0085*slide*k
   lift=.009*air
   tilt=(forward?-.18:.23)*air
 }
 for(let s=-1;s<=1;s+=2){
   const moving=s*leg>0
   part(shapes.foot,plumage,s*.006+(moving?shift:0),s*.016,moving?lift:0,1,1,1,0,moving?tilt:0)
 }
}
