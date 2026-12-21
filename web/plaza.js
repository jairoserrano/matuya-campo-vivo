// El mobiliario se fabrica con los lotes del terreno. Las piezas pequeñas
// solo se envían al dibujar sectores cercanos. Las bases fijan el paso.
import * as T from 'three'
import {finishId as surface} from './materiales.js'
import {display} from './bodega.js'
import {border} from './accesos.js'

const oak=0x975631,walnut=0x683d26,cream=0xffedcd,iron=0x274849

// Una sola geometría para todos los patios. Los limbos exteriores caen
// y los nuevos se repliegan hacia arriba. La arista central da el nervio.
function leaves(){
 const points=[],indices=[]
 for(let i=0;i<7;i++){
   const angle=i*2.4,c=Math.cos(angle),s=Math.sin(angle)
   const size=1-.091*i,high=.66+.095*i
   let last
   for(const [r,b,h] of [[0,.025,0],[.42,.215,.71],[.68,.271,1],[.89,.177,1.025],[1,.017,.806]]){
     const p=points.length/3
     for(const k of [-1,0,1]){
       const u=r*size,v=k*b*(.5+.5*size)+.063*r*r
       points.push(c*u-s*v,s*u+c*v,h*high+(k?.37*b:0))
     }
     if(last!=null)for(const k of [0,1]){
       const j=last+k
       indices.push(j,j+3,j+4,j,j+4,j+1)
     }
     last=p
   }
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
 geo.setIndex(indices);geo.computeVertexNormals()
 return geo
}
const herbs=leaves(),greens=[0x5e8939,0x62822d,0x81a43e,0x466428,0x639239]

export function ruralYard({box,clad,fixture,accent,physics},{id,x,y}){
 // Dos tramos de cerca. Los tres horcones de cada uno atraviesan el
 // terreno, incluso donde el patio desciende hacia la calle. Los tablones
 // se apoyan en sus caras y conservan libre el vano central de la finca.
 const v=y-1.84
 for(const side of [-1,1]){
   const cx=x+side*1.43
   physics.piece('Vivienda H'+id,cx,v,.76,.04,.085,.295)
   for(const z of [.114,.237])
     fixture(surface.wood,z<.15?0x975d37:0xab7146,cx,v-.031,z,1.52,.018,.058)
   for(const dx of [-.71,0,.71]){
     const u=cx+dx
     fixture(surface.wood,walnut,u,v+.005,.168,.054,.055,.252)
     fixture(surface.lime,0x736557,u,v+.005,-.051,.076,.068,.199)
     accent(box,0x43352b,u,v+.005,.294,.061,.062,.007)
     for(const z of [.114,.237])accent(box,iron,u,v-.041,z,.012,.005,.012)
   }
 }
 // Los cinco canteros suben 11,5 cm sobre el patio. Las hojas rastreras
 // son cobertura ambiental. El motor registra jornales de huerta, sin
 // identificar especie, siembra ni madurez de cada cama.
 const cy=y+1.62
 for(let i=-2;i<=2;i++){
   const u=x+i*.32
   clad(surface.path,0x745237,u,cy,-.03,.19,.67,.082)
   for(const k of [-1,1]){
     fixture(surface.wood,oak,u+k*.092,cy,-.01,.008,.67,.051)
     fixture(surface.wood,walnut,u,cy+k*.332,-.01,.177,.008,.051)
   }
   for(let j=-2;j<=2;j++){
     const a=id*7+i*1.297+j*2.28,w=.067+.009*Math.sin(a)
     const p=u+.011*Math.cos(a),q=cy+j*.122+.009*Math.sin(a)
     accent(herbs,greens[(id+i+2*j+10)%5],p,q,.009,w,w,w*.577,a)
   }
 }
}

export function parkBench({box,accent,physics,clad,fixture},x,y,side,z,width=1.6,column=null){
 const at=(c,u,v,h,w,d,t,r=0)=>accent(box,c,x+u,y+v*side,z+h,w,d,t,0,r*side)
 const l=width*.397
 // Cortar el asiento y el respaldo a ambos lados del pilar de la escuela.
 // La base del pilar ocupa el hueco del banco dentro del contorno original.
 const full=[[-width/2,width/2]]
 const spans=column===null?full:[[-width/2,column-.09],[column+.09,width/2]]
 const center=column===null?0:-column*.43
 for(const dx of [-l,center,l]){
   // Plinto embebido, placa y montante de acero con dos anclajes.
   fixture(surface.lime,0x756c56,x+dx,y,z-.005,.108,.184,.029)
   fixture(0,iron,x+dx,y,z+.075,.045,.15,.134)
   for(const s of [-1,1])at(0x97846b,dx+s*.034,0,.027,.012,.016,.012)
   at(iron,dx,.09,.202,.034,.025,.193,-.12)
   at(iron,dx,-.02,.112,.034,.184,.022)
   if(dx!==center){
     at(iron,dx,-.02,.201,.03,.197,.019)
     at(iron,dx,-.079,.165,.024,.028,.073)
   }
   at(iron,dx,0,.015,.09,.166,.017)
 }
 if(column!==null)for(const k of [-1,1])at(iron,column+.125*k,.085,.201,.028,.026,.194,-.12)
 for(const k of [-1,0,1]){
   const wood=k?oak:0xb6753c
   for(const [a,b] of spans)clad(surface.wood,wood,x+(a+b)/2,y+side*k*.056,z+.135,b-a,.05,.021)
   for(const [a,b] of spans)clad(surface.wood,wood,x+(a+b)/2,y+side*(.086+.006*k),z+.234+.049*k,b-a,.025,.044,-.124*side)
 }
 // Un único contorno de paso cubre también los espacios entre listones.
 physics.piece('Banco',x,y,width/2,.106,z,z+.303)
}

// El vidrio comparte lote con la base y el remate. Solo la luz interior
// requiere un color sin sombrear al anochecer.
export function lamppost({box,pole,post,accent},x,y,high){
 const c=high?iron:0x564336,z=high?1.73:1.294,r=high?.1:.077
 const h=1.12*r
 post(c,x,y,(z-h-.1)*.5,high?.039:.033,z-h+.1)
 post(c,x,y,.06,high?.093:.073,.394)
 post(0xae7945,x,y,.232,high?.095:.075,.03)
 post(0xae7945,x,y,z-h-.137,r*.55,.039)
 post(c,x,y,z-h-.03,r*1.13,.065)
 post(0xffdf9b,x,y,z,r,h*2)
 post(c,x,y,z+h+.016,1.29*r,.041)
 post(c,x,y,z+h+.052,.73*r,.042)
 accent(pole,0xd29851,x,y,z+h+.092,.018,.018,.055)
 for(const s of [-1,1])for(const t of [-1,1])
   accent(box,c,x+.74*r*s,y+.74*r*t,z,.016,.016,h*2)
 return {z,r,h}
}

export function marketStalls({box,pole,block,clad,post,roof,accent,lump},{panel,sign},{terrace}){
 const trays=[]
 // Un lote independiente permite retirar las 18 cajas del primer puesto
 // al montar la panadería. El mueble que fija el paso sigue en su sitio.
 const first=box.clone()
 first.name='Cajones del primer toldo'
 terrace(-6,10,6.4,4.9,.096,0xc9a172)
 for(const y of [10.38,12]){
   // Apoyar ambas vertientes de la galera sobre las vigas de carga.
   const soffit=1.57+2.65*.115+(.6625-Math.abs(y-11))*Math.tan(.44)-.053/Math.cos(.44)
   accent(box,walnut,-6,y,soffit-.046,5.42,.118,.112)
   for(const x of [-8.48,-6,-3.52]){
     post(walnut,x,y,.83,.064,1.56)
     accent(box,walnut,x,y,1.595+(soffit-1.595)/2,.127,.125,soffit-1.595)
   }
 }
 roof(-6,11,1.57,5.65,2.65,0xc4572e)
 for(let i=0;i<3;i++){
   const x=-7.8+1.8*i,c=[0xc64126,0x187965,0xe69b25][i]
   // Dejar paso real entre cajones. Los antiguos 0,232 apenas
   // permitían caminar y atrapaban a dos vecinos al cruzarse.
   const sx=.812,sy=.82,depth=y=>8.95+(y-8.95)*sy
   const trim=(color,u,y,z,w,d,h,part=box)=>accent(part,color,x+u*sx,depth(y),z,w*sx,d*sy,h)
   const crate=(...args)=>trim(...args,i?box:first)
   clad(surface.plank,oak,x,depth(9.53),.228,1.52*sx,1.12*sy,.268)
   clad(surface.wood,0xd79b5c,x,depth(9.525),.38,1.568*sx,1.16*sy,.038)
   for(const z of [.155,.312])trim(walnut,0,8.961,z,1.53,.031,.023)
   for(const side of [-1,1]){
     const u=side*.717
     post(walnut,x+u*sx,8.948,.573,.025,.956)
     trim(0xffd595,u,8.948,.36,.059,.06,.044)
     // El soporte llega a la cara inferior de la lona. El tirante comparte
     // el eje del pie derecho y termina en la correa, sin volar en el aire.
     const rear=depth(9.965),top=1.155+(rear-9.43)*Math.tan(.21)
     accent(box,walnut,x+u*sx,rear,(.399+top)/2,.041,.041,top-.399)
     accent(box,walnut,x+u*sx,9.43,1.125,.04,1.219,.036,0,.21)
     accent(box,oak,x+u*sx,9.069,.93,.037,.04,.36,0,-.761)
   }
   // Lona inclinada con cenefa festoneada, listón y dos soportes.
   block(walnut,x,8.936,1.023,1.7,.048,.05)
   for(let j=0;j<10;j++){
     const tone=j%2?cream:c,u=(j-4.5)*.18
     block(tone,x+u,9.43,1.155,.18,1.25,.031,.21)
     accent(box,tone,x+u,8.825,.998,.18,.03,.092)
     accent(pole,tone,x+u,8.824,.956,.09,.038,.03,0,Math.PI/2)
   }
   // La báscula ocupa un hueco del propio puesto central, sin salir al paso.
   if(i===1){
     trim(iron,0,9.349,.428,.398,.586,.058)
     trim(0x40685f,0,9.311,.526,.267,.328,.145)
     trim(iron,0,9.084,.549,.251,.122,.204)
     panel('scale',x,depth(9.019),.55,.192,.192)
     accent(pole,iron,x,depth(9.297),.643,.051,.051,.096)
     trim(0x9aaba7,0,9.283,.694,.411,.422,.026)
     for(const k of [-1,1])trim(0xb4c3b7,k*.203,9.283,.714,.025,.422,.025)
   }
   const labels=i===0?['banana','corn']:i===1?['yam']:['beans','rice']
   labels.forEach((key,j)=>sign(key,x+(labels.length===1?0:j?.298:-.298),8.946,.236,.391,.116))
   for(let j=0;j<6;j++){
     const u=(j-2.5)*.244,key=labels[j<3?0:1]||labels[0]
     for(const k of [0,1,2]){
       const y=9.16+k*.317,height=.415+k*.051
       // Un remache por cajón conserva el consumo del generador del
       // territorio. Los detalles del producto tienen su propia semilla.
       if(i===1&&(j===2||j===3)){
         lump(0x959d86,x+u*sx*1.26,depth(9.158+.181*k),.458,.006,.006,.005)
         continue
       }
       // Los remaches del puesto móvil pertenecen al canto del tablero
       // fijo. Quedan bajo la solera tanto con cajas como con horno.
       if(i)lump(0x674330,x+u*sx,depth(y-.16),height+.012,.006,.005,.006)
       else{
         const a=k===2?.784*Math.sign(u):u,b=k===2?(j%3-1)*.373:(k?1:-1)*.58
         lump(0x674330,x+a*sx,depth(9.525+b),.38,.006,.005,.006)
       }
       crate(0x854e2b,u,y,(height+.399)/2,.221,.293,height-.395)
       for(const r of [-1,0,1])crate(r?0xac7548:0xbe8651,u+.069*r,y,height+.009,.064,.292,.019)
       for(const sign of [-1,1]){
         crate(0xc18548,u+sign*.111,y,height+.018,.014,.307,.055)
         crate(0xe0a259,u,y+sign*.151,height+.012,.236,.014,.044)
       }
       trays.push({key,x:x+u*sx,y:depth(y),z:height+.018,rank:k,first:i===0})
     }
   }
 }
 return display(trays.sort((a,b)=>a.rank-b.rank),first)
}

// Sección continua desde la losa al terreno, también en diagonal.
// El mismo rectángulo define el apoyo de los pies y el recorte de senderos.
export function sportsGround({box,pole,block,clad,post,accent,physics},{quad},floor,base){
 const x=-13,y=-16,z=-.035,w=5.75,d=3.25,slope=.28
 const white=0xfff9e6,red=0xbf4a34,edge=0x215e54,area=0x277565
 clad(surface.lime,0x43987c,x,y,z-.06,w,d,.12)
 floor?.ramp?.(x,y,w,d,z,slope,base)
 // Un único punto del atlas blanco evita que las líneas delgadas tomen
 // color de la celda vecina cuando se reduce el plano general.
 const paint=(color,points)=>quad('paint',points,color)
 const joint=.024,dz=(base-z)/slope
 border(quad,x,y,w,d,z,joint*dz,joint,0x958967)
 border(quad,x,y,w+joint*2,d+joint*2,z+joint*dz,base-z-joint*dz,slope-joint,0xcebfa3)
 const point=(u,v,h=.002)=>[x+u,y+v,z+h]
 function stripe(u,v,a,b,color=white,h=.002){
   paint(color,[point(u-a,v-b,h),point(u+a,v-b,h),point(u+a,v+b,h),point(u-a,v+b,h)])
 }
 // Pintura plana. El círculo, las áreas y las bandas jamás son peldaños.
 for(const k of [-1,1]){
   stripe(0,k*1.5375,w/2,.0875,edge,.001)
   stripe(k*2.7475,0,.1275,1.45,edge,.001)
 }
 border(quad,x,y,5.216,2.876,z+.002,0,.024,white)
 stripe(0,0,.012,1.438)
 function arc(u,v,r,start,angle,n,filled){
   const at=(i,a,h)=>point(u+a*Math.cos(start+angle*i/n),v+a*Math.sin(start+angle*i/n),h)
   for(let i=0;i<n;i++){
     if(filled)paint(area,[point(u,v,.001),at(i,r,.001),at(i+.5,r,.001),at(i+1,r,.001)])
     paint(white,[at(i,r+.012),at(i+1,r+.012),at(i+1,r-.012),at(i,r-.012)])
   }
 }
 arc(0,0,.493,0,2*Math.PI,48,true)
 for(const k of [-1,1]){
   arc(k*2.62,0,.827,k*Math.PI/2,Math.PI,36,true)
   stripe(k*1.986,0,.028,.014)
   for(const s of [-1,1]){
     const start=k===1?(s===1?Math.PI:Math.PI/2):(s===1?-Math.PI/2:0)
     arc(k*2.62,s*1.45,.163,start,Math.PI/2,8,false)
   }
 }
 // La luz bajo el travesaño mide dos metros. Postes, fondo, laterales y
 // cuerda superior comparten la cota del piso. Se conserva el paso en XY.
 const top=z+.625
 for(const k of [-1,1]){
   const front=x+k*2.62,rear=x+k*2.82
   for(const s of [-1,1]){
     const v=y+s*.501
     post(white,front,v,z+.3125,.018,.625)
     for(let n=0;n<4;n++)accent(pole,red,front,v,z+(n+.75)*.15625,.0185,.0185,.078)
     for(const h of [z+.008,top])accent(box,white,rear-k*.1,v,h,.205,.012,.012)
     accent(box,white,rear,v,z+.3125,.012,.012,.625)
     for(let i=1;i<4;i++)accent(box,cream,rear-k*.05*i,v,z+.3125,.003,.003,.625)
     physics.piece('Red',rear-k*.1,y+s*.5,.1,.004,z,top)
   }
   block(white,front,y,top+.0205,.04,1.04,.041)
   for(let n=-2;n<=2;n++)accent(box,red,front,y+.2*n,top+.0205,.041,.098,.042)
   for(let i=-9;i<=9;i++){
     const v=y+i*.05
     accent(box,cream,rear,v,z+.3125,.003,.003,.625)
     accent(box,cream,rear-k*.1,v,top,.2,.003,.003)
   }
   for(let i=0;i<=12;i++){
     const h=z+.625*i/12
     accent(box,cream,rear,y,h,.003,1,.003)
     if(i&&i<12)for(const s of [-1,1])accent(box,cream,rear-k*.1,y+s*.501,h,.2,.003,.003)
   }
   physics.piece('Red',rear,y,.004,.502,z,top)
 }
 // El único balón se asigna al grupo presente en recreo.js.
}
