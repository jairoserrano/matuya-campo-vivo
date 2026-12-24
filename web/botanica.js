// Anatomía local en metros. Cada especie comparte una malla indexada por
// etapa y distancia, generada la primera vez que entra en el encuadre.
// La coordenada Z está hacia arriba tanto en el modelo como en el visor.
import * as T from 'three'
import {units,metresPerUnit} from './medidas.js'

const {sin,cos,PI}=Math
const vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
const at=(p,a,r,h)=>vec(p.x+cos(a)*r,p.y+sin(a)*r,p.z+h)
const up=vec(0,0,1),axis=vec(1,0,0)
const golden=2.39996

function meshBuilder(distant=false){
 const xyz=[],colors=[],leaf=[],faces=[],tint=new T.Color()
 // leaf.xy describe la lámina, z distingue nervadura y tallo, w cuantifica
 // la flexión adicional de las puntas. Los tutores son rígidos.
 function point(p,hex,shade,s=0,t=0,kind=0,flex=0){
   const i=xyz.length/3
   xyz.push(units(p.x),units(p.y),units(p.z))
   tint.setHex(hex)
   colors.push(tint.r*shade,tint.g*shade,tint.b*shade)
   leaf.push(s,t,kind,flex)
   return i
 }
 function bridge(a,b,c,d){
   if(a!==b)faces.push(a,c,b)
   if(c!==d)faces.push(b,c,d)
 }
 // Perfil suavizado alrededor de una directriz. Un radio nulo cierra el
 // extremo en un punto común. El eje de referencia evita giros en los codos.
 function tube(path,radii,hex,n=5,kind=0){
   const normal=path.at(-1).clone().sub(path[0]).normalize()
   const axis0=Math.abs(normal.z)<.84?up:axis
   let row
   for(let i=0;i<path.length;i++){
     const p=path[i],r=radii[i],t=i/(path.length-1),next=[]
     if(!r)next.push(...Array(n).fill(point(p,hex,1,0,t,kind)))
     else{
       const dir=path[Math.min(path.length-1,i+1)].clone().sub(path[Math.max(0,i-1)]).normalize()
       const u=vec().crossVectors(axis0,dir).normalize(),v=vec().crossVectors(dir,u)
       for(let j=0;j<n;j++){
         const a=j*2*PI/n,q=p.clone().addScaledVector(u,r*cos(a)).addScaledVector(v,r*sin(a))
         if(!i&&p.z===0)q.z=0
         next.push(point(q,hex,(.77+.22*t)*(.93+.11*cos(3*a+i*.11)),j/n,t,kind))
       }
     }
     if(row)for(let j=0;j<n;j++){
       const k=(j+1)%n
       bridge(row[k],row[j],next[k],next[j])
     }
     row=next
   }
 }
 // Cañas delgadas, pedicelos y nervios que apenas ocupan unos píxeles.
 function strand(a,b,r,hex,az=0,end=r*.48){
   const l=point(at(a,az,-r,0),hex,.72),h=point(at(a,az,r,0),hex,.8)
   const m=point(at(b,az,-end,0),hex,1.05),n=end?point(at(b,az,end,0),hex,.91):m
   bridge(l,h,m,n)
 }
 // Una lámina con nervio central, plegado asimétrico y curvatura de la
 // punta. 1 gramínea, 2 musácea, 3 cordiforme de ñame, 4 folíolo de fríjol.
 function blade(p,a,length,width,rise,arch,hex,n,kind=1,tilt=0,torn=false){
   // La nervadura ya no ocupa un píxel. Conservar el pecíolo, la punta y
   // el arco propios de cada hoja con dos triángulos que comparten arista.
   if(distant){
     const m=at(p,a,length*.5,rise*.5+arch),w=width*(kind===1?1:1.15)
     const corner=s=>point(at(m,a+PI/2,s*w,s*w*tilt*.31),hex,.85+s*.06,s,.5,kind,.25)
     const start=point(p,hex,.66,0,0,kind,0),left=corner(-1),right=corner(1)
     const end=point(at(p,a,length,rise),hex,1.04,0,1,kind,1)
     faces.push(start,left,right,right,left,end)
     return
   }
   const side=vec(-sin(a),cos(a)),heart=kind===3,thin=kind===1&&width<.021
   let last
   for(let i=0;i<=n;i++){
     const t=i/n,curve=4*t*(1-t),end=i===n
     const mid=at(p,a,length*t,rise*t+arch*curve)
     const wave=sin(t*PI),bend=tilt*(t-.21)+.15*sin(5*t+a)
     const widthAt=kind===2?wave**.36:kind===1?(.24+.85*wave**.75)*(1-.32*t):
       heart?wave**.54*(1.38-.92*t):wave**.68*(1.2-.47*t)
     const w=width*widthAt,lum=.62+.47*t
     const center=thin&&!end?0:point(mid,hex,lum*1.11,0,t,kind,t*t)
     const edge=(sign,tear=0)=>{
       if(end||(!i&&kind!==1))return center
       const dir=sign*w*(1+.041*sin(14*t+a*3.1+sign))
       const q=mid.clone().addScaledVector(side,dir)
       const back=heart?w*(1.02-t*.7):0
       q.x+=(tear-back)*cos(a);q.y+=(tear-back)*sin(a)
       q.z+=w*((kind===1?.31:-.22)+sign*bend)-Math.abs(tear)*1.65
       return point(q,hex,lum*(.94-sign*.07),sign,t,kind,t*t)
     }
     const row=[edge(-1),center,edge(1)]
     if(last){
       if(thin)bridge(last[0],last[2],row[0],row[2])
       else for(let j=0;j<2;j++)bridge(last[j],last[j+1],row[j],row[j+1])
     }
     if(torn&&i>3&&i<n-1&&(i+Math.floor(a))%4===0){
       // Desgarros desde el margen hacia la vena en hojas adultas.
       const right=cos(a*7+i)>.03
       row[right?2:0]=edge(right?1:-1,.054)
     }
     last=row
   }
 }
 function finish(name){
   const g=new T.BufferGeometry()
   g.name=name
   g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
   g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
   g.setAttribute('leaf',new T.Float32BufferAttribute(leaf,4))
   g.setIndex(faces)
   g.computeVertexNormals()
   g.computeBoundingBox()
   return g
 }
 return {tube,blade,strand,finish}
}

// La corona se abre en espiral alrededor de un pseudotallo formado por
// vainas. Las manos nacen sobre un mismo raquis arqueado y péndulo.
function plantain({tube,blade,strand},phase,level){
 const near=level===3,far=level===1,sprout=phase===0
 const leaves=[0x466528,0x598934,0x286233,0x40762d,0x679834,0x347635]
 const count=sprout?4:far?7:10
 const stem=sprout?2:2.44
 const base=vec(),neck=vec(0,0,stem)
 tube([base,vec(0,0,.29),vec(0,0,stem*.68),neck],[.17,.154,.11,.081],0x9c9b4c,far?4:near?11:7,5)
 if(near&&!sprout)for(let i=0;i<6;i++){
   const a=i*PI/3
   blade(at(base,a,.139,.13),a,-.021,.085,1.58+.34*sin(4*a),.107,i%2?0x8a6535:0xb39956,7,5,.12)
 }
 for(let i=0;i<count;i++){
   const f=i/(count-1),a=i*golden
   const root=vec(0,0,stem*(.69+.30*f))
   const base=at(root,a,.34-.19*f,.18+.29*f)
   const ink=leaves[(i+(phase===0?4:0))%leaves.length]
   const gripped=near&&i<6
   if(far)strand(root,base,.045,0x9ba44c,a+PI/2)
   else tube([root,base],[.035,.021],0x9fa54a,near?5:3)
   blade(base,a,1.68-.77*f*f,.295+.044*sin(a*3),-.64+1.86*f,
     .61-.38*f,ink,far?3:near?18:6,2,.57*sin(1.94*a),gripped)
 }
 if(sprout||far)return
 // Vela central y dos vainas secas plegadas en el arranque del penacho.
 tube([neck,at(neck,2,.08,.73),at(neck,2,.19,1.21)],[.042,.035,0],0x99b747,4)
 if(near)for(let i=0;i<3;i++){
   const a=i*2.17
   blade(at(neck,a,.092,-.69),a,.21+.12*cos(i),.071+.032*sin(i),-1.03-.19*cos(i),.19,
     i%2?0xa07944:0x84552d,13,2,.69,true)
   // Hojarasca seca junto al pie de la planta.
   blade(at(base,a,.12,.001),a,.52+.21*cos(a),.054,0,.034,
     i%2?0x785234:0x936940,6,2,.03)
 }
 if(phase<2)return
 const a=4.06,hook=at(neck,a,.57,-.35)
 tube([neck,at(neck,a,.28,-.012),at(neck,a,.494,-.14),hook,at(hook,a,.04,-.92)],
   [.034,.036,.035,.032,.016],0x68762d,near?7:4)
 const fruit=phase===3?1:.61
 for(let h=0;h<(near?6:4);h++){
   const p=at(hook,a,h*.006,-.11*h)
   if(!near){
     tube([p,at(p,a,0,-.12)],[.15*fruit,.09*fruit],0x92a139,6)
     continue
   }
   for(let j=0;j<8;j++){
     const angle=h*.55+j*PI/4
     const p0=at(p,angle,.013,0),p1=at(p,angle,.086*fruit,-.026)
     const p2=at(p,angle,.152*fruit,.008),p3=at(p,angle,.18*fruit,.058)
     const p4=at(p,angle,.188*fruit,.093+.018*cos(j+h*4))
     const r=.032*fruit
     tube([p0,p1,p2,p3,p4],[r*.48,r,r*1.06,r*.91,.003],(j+h)%3?0x809730:0x9eac3e,6)
   }
 }
 const tip=at(hook,a,.04,-.92)
 tube([tip,at(tip,a,0,-.04),at(tip,a,0,-.1),at(tip,a,0,-.18),at(tip,a,0,-.27)],
   [.024,.062,.072,.051,0],0x772331,near?10:5)
 if(near)for(let i=0;i<4;i++){
   blade(tip,i*1.57,.133,.067,.106,.028,0xa33543,7,4)
   for(let j=0;j<4;j++){
     const az=i*1.57+.09*j
     strand(at(tip,az,.028,-.019),at(tip,az,.093,-.038-.018*sin(j)),.006,0xe7b867,az+PI*.5)
   }
 }
}

// Maíz con hojas en dos filas, espiga terminal y mazorca protegida por
// brácteas. Las sedas salen del extremo de la envoltura, sin granos al aire.
function maize({tube,blade,strand},phase,level){
 const near=level===3,far=level===1,sprout=phase===0
 const green=[0x537026,0x698327,0x42802b,0x79a42f]
 const n=sprout?3:far?6:near?11:8
 const top=vec(0,0,sprout?.78:1.56)
 if(far)strand(vec(),top,.025,0x849332,1.57)
 else tube([vec(),top],[.018,.009],0x829137,near?6:3)
 for(let i=0;i<n;i++){
   const a=(i%2)*PI+.22*sin(i*1.56),f=i/(n-1)
   const p=vec(0,0,(sprout?.38:1.31)*f+.086)
   const yellow=phase===3&&i<2
   blade(p,a,.72-.32*f,.048+.009*sin(3*i),-.074+.514*f,.31-.13*f,
     yellow?0x948143:green[i%4],far?2:near?6:3,1,.6*cos(i*5))
 }
 if(phase<2)return
 const length=phase===3?.23:.19
 if(!far){
   const p=vec(0,0,.89),tip=at(p,3.14,.082,length)
   tube([p,at(p,3.14,.043,length*.46),tip],[.018,.037,.011],phase===3?0xb6a358:0x93a544,near?6:4)
   if(near)for(let i=0;i<4;i++){
     const a=i*1.57
     blade(p,PI+i*.14,.095,.029,length+.045,.031,phase===3?0xab984f:0x899b3d,3)
     strand(tip,at(tip,a,.034,.051+i*.005),.004,phase===3?0x7f4527:0xe8c56d,a)
   }
 }
 const tip=vec(0,0,1.84)
 strand(top,tip,.009,0xb29b4c,1.57)
 for(let i=0;i<(near?8:4);i++){
   const a=i*golden
   const start=at(top,a,0,.01*i),end=at(top,a,.121,.16+.062*sin(a*4))
   strand(start,end,.007,phase===3?0xc8aa61:0xbaba68,a+PI/2,.002)
   if(near)for(let j=1;j<4;j++){
     const p=start.clone().lerp(end,j/4)
     strand(p,at(p,a+.88,.015,.023),.004,0xd9bd6a,a+1.57,0)
   }
 }
}

// Varios macollos por mata. El cuello de cada panícula coincide con la
// punta de la caña que la soporta, incluidas las variantes simplificadas.
function rice({blade,strand},phase,level){
 const near=level===3,far=level===1,ripe=phase===3
 const n=phase===0?3:far?6:near?14:8
 const greens=[0x72912b,0x91a438,0x40712a]
 for(let i=0;i<n;i++){
   const a=i*golden,r=.026+.055*(.5+.5*cos(4.5*a))
   const foot=at(vec(),a,r,0),h=.81+.165*sin(a*3)
   const neck=at(foot,a,.086,h)
   const tint=ripe&&i%3===0?0xb5a147:greens[i%3]
   const fruit=phase>=2&&i<(near?4:2)
   const flare=far?.035:near?.011:.016
   if(fruit){
     strand(foot,neck,near?.005:.009,tint,a+PI/2)
     if(!far){
       const flag=foot.clone().lerp(neck,.66)
       blade(flag,a+.62,.096,flare,.267,.062,tint,near?3:2)
     }
     const rachis=at(neck,a,.104,.082),tip=at(rachis,a,.117,ripe?-.084:.024)
     const grain=ripe?0xd9b866:0xb6b854
     strand(neck,rachis,near?.005:.015,grain,a+PI/2)
     strand(rachis,tip,near?.005:.015,grain,a+PI/2)
     if(near)for(let j=1;j<=7;j++){
       const p=j<4?neck.clone().lerp(rachis,j/4):rachis.clone().lerp(tip,(j-4)/4)
       const angle=a+(j%2?.73:-.73)
       strand(p,at(p,angle,.042,ripe?-.048:-.021),.009,j%3?grain:0xcda355,angle+PI/2,.003)
     }
   }
   blade(foot,a,.09+.12*r/.08,flare,.46+.26*cos(i*8),.19,tint,far?2:near?4:3)
 }
}

function yam({blade,strand,tube},phase,level){
 const near=level===3,far=level===1
 const n=phase===0?4:far?6:near?(phase===1?11:16):10
 const vine=[]
 for(let i=0;i<=n;i++){
   const a=i*1.31,p=at(vec(),a,.017,1.61*i/n)
   vine.push(p)
   if(!i)continue
   const az=a+(i%2?PI:0)
   const tip=at(p,az,.132,.043)
   strand(p,tip,near?.004:.01,0x698138,az+1.57)
   const color=phase===3&&i%3===0?0xaa9441:i%2?0x397034:0x5e8a39
   blade(tip,az,.206,far?.133:.09,-.114,.031,color,far?3:near?6:4,3,.33*cos(i))
   if(near&&phase>=2&&i>7&&i%3===0){
     const other=at(p,az+PI,.112,.06)
     strand(p,other,.004,0x617c32,az+1.57)
     blade(other,az+PI,.178,.079,-.086,.044,0x427a33,5,3,.38*sin(i))
   }
 }
 if(near)tube(vine,vine.map(()=>.005),0x627026,3)
 else strand(vec(),vec(0,0,1.61),.013,0x796d37)
 // El tubérculo se desarrolla bajo el suelo y no se dibuja en la enredadera.
}

// Yuca. El porte cambia con el crecimiento de la parcela. Desde lejos
// reducimos los lóbulos y el número de hojas, sin añadir mallas por hoja.
function cassava({blade,strand,tube},phase,level){
 const near=level===3,far=level===1
 const crown=vec(.04,0,1.94)
 tube([vec(),vec(.024,-.02,1.02),crown],[.032,.022,.012],0x8a6a45,near?7:4)
 const n=phase===0?4:far?5:near?12:8
 for(let i=0;i<n;i++){
   const a=i*golden,h=i/n,p=vec(.024+.016*h,-.02*(1-h),1.02+.92*h)
   const end=at(p,a,.27-.12*h,.065+.11*h)
   strand(p,end,far?.012:.006,0xa0453a,a+1.57)
   const count=far?1:near?3:2
   const tint=phase===3&&i<2?0x9f963f:i%2?0x3f7d3c:0x5f9a3e
   for(let j=-count;j<=count;j++){
     const angle=a+j*1.36/count
     blade(end,angle,.238-.085*Math.abs(j)/count,far?.082:.032,-.074+.057*h,.052,tint,near?5:3,1,.12*j)
   }
 }
}

function beans({blade,strand,tube},phase,level){
 const near=level===3,far=level===1,sprout=phase===0
 const n=sprout?2:far?3:near?7:5
 const top=vec(0,0,.54)
 if(near)tube([vec(),top],[.006,.003],0x58732e,4)
 else strand(vec(),top,.009,0x668639)
 for(let i=0;i<n;i++){
   const a=i*golden,p=vec(0,0,.14+.39*i/(n-1))
   const joint=at(p,a,.123,.067)
   strand(p,joint,.005,0x5f8435,a+1.57)
   // Las dos primeras hojas simples preceden a las compuestas.
   const pair=sprout||i<2
   for(let side=pair?0:-1;side<=(pair?0:1);side++){
     const color=phase===3&&i%4===0?0xac9e4e:[0x42813e,0x6c9c3a,0x548729][i%3]
     blade(joint,a+side*1.18,side?.105:.139,far?.075:.052,-.029,.037,color,
       near?5:far?2:3,4,.49*sin(3*a))
   }
   if(phase<2||far||i%2===0)continue
   const axil=p.clone().lerp(joint,.82)
   if(phase===2&&near){
     const blossom=at(axil,a,.023,.049)
     strand(axil,blossom,.004,0x507630,a+1.57)
     for(let j=0;j<3;j++)blade(blossom,a+j*2.1,.018,.013,.009,.008,j===1?0xc289ae:0xf5dbde,3,4)
   }
   for(let j=0;j<2;j++){
     const angle=a+j*.88
     const length=phase===3?.143:.093
     const end=at(axil,angle,.062,-length)
     if(near)tube([axil,at(axil,angle,.043,-length*.39),at(axil,angle,.062,-length*.86),end],
       [.002,.008,.007,0],phase===3?0xc2a35a:0x79992c,4)
     else strand(axil,end,.008,0x9b9637,angle)
   }
 }
}

// Cobertura baja del borde agrícola. No constituye un cultivo ni una
// población modelada. La máscara de parcela y accesos decide dónde cabe.
function verge({blade}){
 for(let i=0;i<9;i++){
   const a=i*golden
   blade(at(vec(),a,.032,0),a,.067+.047*sin(a*2),.008,.13+.077*cos(a*2.13),.041,
     i%3?0x708137:0x8c9141,3,1,sin(a))
 }
 for(let i=0;i<3;i++)blade(vec(),i*2.12,.092,.032,.067,.023,0x63833a,3,4)
}
function stake({tube}){
 // El transformador de instancia da longitud, sección y orientación.
 tube([vec(),vec(0,0,metresPerUnit)],[metresPerUnit,metresPerUnit],0xf2ecc9,6,-1)
}

// Ahuyama. Bejuco rastrero de hojas anchas; los frutos descansan en el suelo.
function squash({blade,strand,tube},phase,level){
 const near=level===3,far=level===1,arms=phase===0?2:4,steps=phase===0?1:far?2:4
 for(let i=0;i<arms;i++){
   const a=i*2*PI/arms+.4
   let last=vec(0,0,.02)
   for(let j=1;j<=steps;j++){
     const p=at(vec(),a+.16*j*(i%2?1:-1),.24*j,.03)
     strand(last,p,near?.009:.014,0x7d9440,a+PI/2)
     const stem=at(p,a+j*2.1,.09,.2+.05*sin(i+j))
     strand(p,stem,.008,0x86a04b,a)
     blade(stem,a+j*2.1,.27,.13,.02,.05,(i+j)%3?0x4f8437:0x6d9a43,far?2:near?6:4,3,.2*sin(j*3+i))
     if(phase===2&&near&&j===2)for(let k=0;k<4;k++)blade(at(p,a,.05,.06),k*PI/2,.07,.03,.05,.01,0xf0b32c,3,4)
     last=p
   }
   if(phase>=2&&i%2===0){
     const r=phase===3?.13:.075,p=at(vec(),a+.7,.42,0)
     tube([at(p,0,0,.01),at(p,0,0,r*.45),at(p,0,0,r),at(p,0,0,r*1.35)],[r*.6,r,r*.85,.02],phase===3?0xc9803a:0x8b9c4a,near?9:5)
   }
 }
}

// Palma de aceite joven: estípite corto y corona de hojas largas y arqueadas.
function oilPalm({blade,tube},phase,level){
 const near=level===3,far=level===1,trunk=[.25,.6,1.25,1.7][phase]
 tube([vec(),vec(0,0,trunk*.5),vec(0,0,trunk)],[.3,.27,.23],0x5d4a33,far?4:near?9:6)
 const fronds=far?9:near?22:14
 for(let i=0;i<fronds;i++){
   const f=i/(fronds-1),a=i*golden,foot=at(vec(),a,.13,trunk-.1)
   blade(foot,a,2.75-.9*f,.24,-.45+2.1*f,.72-.3*f,[0x2f5f2c,0x477a34,0x5b8c3c][i%3],far?3:near?9:5,1,.3*sin(i))
 }
 if(phase>=2&&!far)for(let i=0;i<3;i++){
   const p=at(vec(),i*2.1,.27,trunk-.16)
   tube([p,at(p,i*2.1,.05,.1),at(p,i*2.1,.02,.22)],[.05,.1,.02],0x8c2f1c,near?7:4)
 }
}

const recipes={banana:plantain,corn:maize,rice,yam,cassava,beans,ahuyama:squash,palma:oilPalm,verge,stake}
const cache=new Map()
export function botanicalMesh(kind,phase,level){
 const name='agricultura/'+kind+'/'+phase+'/'+level
 let g=cache.get(name)
 if(!g){
   const builder=meshBuilder(level===0)
   recipes[kind](builder,phase,level||1)
   g=builder.finish(name)
   cache.set(name,g)
 }
 return g
}
