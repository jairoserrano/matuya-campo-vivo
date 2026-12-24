import * as T from 'three'
import {ball,block,rod,tip,wheel,rough,profile,halfTurn,contact,plaster,clay,timber} from './piezas-rurales.js'
import {random} from './plantas.js'
import {texture} from './superficies.js'
import {doorSize,wheelbarrow} from './medidas.js'

export const workshops={
 bloquera:{name:'Bloquera',wall:0xdbccb0,roof:0x4c6564,trim:0x9e4b2e},
 compostera:{name:'Compostera',wall:0xb68451,roof:0x496448,trim:0x464c31},
 quesera:{name:'Quesera',wall:0xfff3d5,roof:0x407693,trim:0x1b5169},
 molino:{name:'Molino',wall:0xf5d092,roof:0xb44c28,trim:0x7a3926},
 trapiche:{name:'Trapiche',wall:0xe4b055,roof:0x7a3e2f,trim:0x336a58},
 aserradero:{name:'Aserradero',wall:0xc99a62,roof:0x5b6f4c,trim:0x6b3f22},
 planta:{name:'Planta de energía',wall:0xdfe3da,roof:0x59666a,trim:0xc98a1c}
}
const wood=0x784325,iron=0x354343,steel=0xb2c5c6,linen=0xf4e5ba

// El taller y la carretilla reutilizan el mismo bloque hueco de 40 × 15
// × 20 cm. Su base se mide desde el plano de apoyo, no desde el centro.
function cinder(p,color,x,y,z){
 for(const k of [-1,1])p(plaster,color,x,y+k*.0195,z+.03125,.125,.008,.0625)
 for(const k of [-1,0,1])p(plaster,color,x+k*.0585,y,z+.03125,.008,.031,.0625)
}

// Perfiles compartidos entre todos los lotes. Los amarres comprimen las
// puntas del costal y el compost se ensancha en la base de la cajonera.
const sack=profile([
 [-.5,0,0],[-.459,.344,.263],[-.31,.492,.458],[-.03,.435,.505],
 [.237,.49,.467],[.397,.31,.273],[.424,.071,.083],[.478,.16,.194],[.5,0,0]
],10)
const compost=profile([
 [0,0,0],[0,.091,.068],[.081,.099,.073],[.162,.082,.065],
 [.198,.05,.045],[.22,0,0]
],8)

// Las dos mitades del mapa comparten material. La trama se vuelve sobre
// sí misma en la costura para que no cruce la cara frontal del costal.
function seam(g,n,start,length,offset){
 const p=g.attributes.position,uv=[]
 for(let i=0;i<p.count;i++){
   const v=Math.acos(Math.cos((i%n)*2*Math.PI/n))/Math.PI
   uv.push(.02+.96*(p.getX(i)-start)/length,offset+.018+.464*v)
 }
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
}
seam(sack,10,-.5,1,0)
seam(compost,8,0,.22,.5)

workshop.materials=materials=>{
 const rng=random(1952)
 const map=texture(256,256,g=>{
   g.fillStyle='#fff9e7';g.fillRect(0,128,256,128)
   for(let i=0;i<256;i+=3){
     g.fillStyle='#86562439';g.fillRect(i,128,1,128);g.fillRect(0,i+128,256,1)
   }
   g.fillStyle='#175448ba'
   for(const x of [62,71,189,198])g.fillRect(x,128,5,128)
   g.fillStyle='#bd925d'
   for(let j=0;j<256;j+=7)g.fillRect(j,131,5,2)
   g.fillStyle='#debf99';g.fillRect(0,0,256,128)
   for(let j=0;j<4600;j++){
     g.fillStyle=j%2?'#72402580':'#ffecbb88'
     g.fillRect(rng()*256,rng()*117,1+rng()*6,.7+rng()*3)
   }
 })
 const cloth=new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:.0007,roughness:.97})
 materials.set(sack,cloth);materials.set(compost,cloth)
}

// La cantidad exacta se consulta en el rótulo. La pila es una muestra
// logarítmica que siempre cabe en la losa lateral, fuera del vano.
export function stockLevel(stock){
 return Number.isFinite(stock)&&stock>0?Math.min(4,Math.max(1,Math.ceil(Math.log2(1+stock)/2))):0
}
function spares(p,kind,trim,top,stock){
 if(kind==='bloquera'){
   for(let i=0;i<stock;i++)for(let j=0;j<Math.min(3,stock-i);j++)
     cinder(p,i===1?0xbaab94:0xa19a8a,.507,-.32+(j-(Math.min(3,stock-i)-1)/2)*.061,.076+i*.0625)
 }else if(kind==='compostera'){
   for(const s of [-1,1]){
     const y=s*.318
     if(stock){
       p(compost,0x573827,.503,y,.076,stock/4,1,1,0,-halfTurn)
       for(let i=0;i<5;i++)p(rough,i%2?0x785635:0x957047,.503+.029*Math.sin(i*3.8),y+(i-2)*.027,
         .076+(.219-.01*(2-i)**2)*stock/4,.035,.047,.027,i*.9)
     }
     for(let i=0;i<3;i++){
       const z=.101+.059*i
       p(timber,wood,.59,y,z,.021,.224,.048)
       for(const j of [-1,1])p(timber,wood,.508,y+j*.106,z,.145,.014,.048)
     }
     for(const j of [-1,1])p(timber,trim,.604,y+j*.095,.186,.028,.025,.22)
   }
 }else if(kind==='quesera'){
   // Cantinas de leche sobre la losa. Unos 38 cm de diámetro y 75 de alto.
   for(let i=0;i<stock;i++){
     const z=.103+i*.054
     p(rod,0xf8d995,.518,-.32,z,.139,.139,.054)
     p(rod,0xe9b75f,.518,-.32,z-.009,.141,.141,.009)
   }
   {
     const x=.524,y=.32
     p(rod,steel,x,y,.156,.119,.119,.16)
     p(rod,iron,x,y,.091,.124,.124,.014)
     p(rod,trim,x,y,.186,.122,.122,.013)
     p(ball,steel,x,y,.232,.121,.121,.066)
     p(rod,steel,x,y,.266,.079,.079,.058)
     p(rod,trim,x,y,.294,.094,.094,.013)
     p(wheel,steel,x,y,.304,.052,.059,.057,0,halfTurn)
     for(const k of [-1,1]){
       p(block,iron,x,y+k*.07,.205,.054,.011,.011)
       for(const l of [-1,1])p(block,iron,x+l*.021,y+k*.058,.208,.01,.025,.01)
     }
   }
 }else if(kind==='molino'){
   for(let i=0;i<stock;i++){
     const z=.115+i*.073,a=.48+.104*(i-1)
     p(sack,i===1?0xd5ab65:linen,.512,-.322,z,.186,.159,.078,a)
     p(rod,wood,.512+.079*Math.cos(a),-.322+.079*Math.sin(a),z,.031,.022,.009,a,halfTurn)
   }
   for(const k of [-1,1])p(block,iron,.525,.317+k*.048,.122,.077,.024,.092)
   p(rod,steel,.515,.317,.28,.13,.13,.266)
   p(rod,iron,.515,.317,.415,.082,.082,.057)
   for(const z of [.155,.382])p(rod,trim,.515,.317,z,.147,.147,.024)
   p(tip,iron,.515,.317,.475,.191,.191,.218,0,Math.PI)
   p(rod,steel,.515,.317,.583,.195,.195,.012)
   p(rod,0x373b36,.515,.317,.59,.173,.173,.006)
   p(block,iron,.579,.317,.211,.07,.081,.049,0,.21)
 }else if(kind==='aserradero'){
   // Tablas arrumadas con separadores y el banco con su disco.
   for(let i=0;i<stock;i++)for(let j=0;j<3;j++)p(timber,[0xd9a866,0xcb9552,0xe2b679][(i+j)%3],.507,-.4+j*.083,.091+i*.041,.19,.076,.024)
   p(timber,wood,.517,.3,.24,.2,.3,.03)
   for(const a of [-1,1])for(const b of [-1,1])p(timber,wood,.517+a*.08,.3+b*.12,.155,.026,.026,.16)
   p(rod,steel,.517,.3,.27,.17,.17,.008,0,0,halfTurn)
   p(block,iron,.517,.3,.17,.09,.12,.08)
 }else if(kind==='planta'){
   // Tanque de ACPM con su nivel, y el escape del motor.
   p(rod,0xe8ebe6,.507,-.3,.27,.2,.2,.38);p(rod,trim,.507,-.3,.12,.206,.206,.03);p(rod,trim,.507,-.3,.43,.206,.206,.03)
   p(block,iron,.609,-.3,.27,.008,.03,.3)
   if(stock)p(block,0xe04f2c,.615,-.3,.13+.034*stock,.005,.018,.068*stock)
   p(block,0x3d6b58,.52,.31,.19,.2,.26,.22);p(block,0xf0c23c,.622,.31,.22,.006,.09,.09)
   for(const s of [-1,1])p(rod,steel,.52,.31+s*.07,.33,.03,.03,.07)
   p(rod,iron,-.35,.3,top+.38,.07,.07,.5)
 }else if(kind==='trapiche'){
   // En Matuya se procesa fruto de palma. Volante, eje, prensa y bidón.
   p(rod,steel,-.396,.273,top+.6,.148,.148,.045)
   const y=-.317,z=.355
   p(block,iron,.487,y,.098,.126,.176,.044)
   for(const s of [-1,1])p(block,trim,.474,y+.048*s,.235,.049,.027,.269,0,0,s*.376)
   p(wheel,trim,.53,y,z,.21,.21,.21,0,halfTurn)
   p(rod,iron,.507,y,z,.056,.056,.16,0,halfTurn)
   for(let i=0;i<3;i++)p(block,wood,.532,y,z,.02,.018,.187,0,0,i*Math.PI/3)
   p(rod,steel,.594,y,z,.027,.027,.022,0,halfTurn)
   p(rod,0x9f6126,.514,.317,.217,.162,.162,.282)
   // Mirilla del depósito de aceite, mirando hacia el portón.
   p(block,iron,.596,.317,.22,.009,.029,.22)
   if(stock)p(block,0xffbe3b,.602,.317,.12+.025*stock,.005,.017,.05*stock)
   for(const h of [.107,.191,.298,.353])p(rod,iron,.514,.317,h,.165,.165,.014)
   p(rod,steel,.514,.317,.369,.057,.057,.021)
   p(block,iron,.475,.316,.507,.049,.176,.028)
   for(const s of [-1,1])p(block,iron,.464,.316+s*.083,.286,.023,.017,.419)
   p(rod,steel,.475,.316,.437,.025,.025,.154)
 }
}

// El plano de la fachada está a 0,62 del centro. El eje local +X de la
// construcción se orienta hacia workX. El alero queda por encima del paso.
export function workshop(p,kind,detail,stock=0){
 const {wall,roof,trim}=workshops[kind]||workshops.bloquera
 const base=.076,h=doorSize.height,w=doorSize.workWidth,center=base+h/2,top=base+h+.11
 p(block,0x968168,0,0,.038,1.24,1,.076)
 p(plaster,wall,-.105,0,(top+base)/2,1.03,1,top-base)
 p(block,trim,-.105,0,.137,1.04,1.01,.135)
 p(block,0x382b1b,.413,0,center,.016,w+.03,h)
 for(const s of [-1,1]){
   p(timber,wood,.581,s*.459,(top+base)/2,.069,.069,top-base)
   p(clay,roof,0,s*.273,top+.088,1.355,.594,.054,0,0,-s*.337)
 }
 if(kind==='trapiche')p(rod,iron,-.396,.273,top+.278,.128,.128,.665)
 if(!detail){
   if(stock){
     const color={bloquera:0xa8a39a,compostera:0x553a24,quesera:0xf6d982,molino:linen,trapiche:0xd99429,aserradero:0xd9a866,planta:0xe8ebe6}
     p(block,color[kind]||iron,.511,-.32,.076+.035*stock,.16,.17,.07*stock)
   }
   return
 }
 p(contact,0xffffff,.075,0,.014,2.32,1.74,1)
 p(plaster,0xcdaf87,.926,0,.011,.604,.545,.018)
 p(block,0xad9071,.699,0,.036,.16,.506,.049)
 for(let j=0;j<6;j++)p(timber,wall,-.104,0,top+.01+j*.029,1.024,1-j*.157,.031)
 p(block,trim,0,0,top+.196,1.39,.097,.05)
 p(block,trim,.58,0,top-.05,.063,.97,.10)
 p(block,0x543821,.423,0,center,.023,w,h)
 for(let j=-3;j<=3;j++)p(timber,wood,.44,j*w/7,center,.018,w/7-.004,h)
 p(timber,wood,.454,0,base+.044,.016,w,.066)
 p(block,iron,.451,.122,base+doorSize.handle,.012,.036,.064)
 for(const z of [base+.129,base+h-.129])p(block,iron,.454,-.137,z,.013,.104,.021)
 p(ball,0xecaf49,.457,.122,base+doorSize.handle,.03,.03,.03)
 for(let i=0;i<3;i++)p(block,iron,.414,0,top+.027+i*.034,.014,.548-i*.092,.015)
 p(block,trim,-.626,0,.479,.029,.646,.253)
 p(block,0x293936,-.641,0,.479,.022,.588,.204)
 for(let i=-2;i<=2;i++)p(timber,wood,-.651,0,.48+i*.041,.022,.588,.018,0,-.34)
 for(const side of [-1,1]){
   // Correas del techo, tablas de fachada y ventanas con dintel y alféizar.
   p(block,wood,0,side*.481,top-.025,1.28,.043,.076)
   p(block,trim,.419,side*(w/2+.027),center,.071,.054,h)
   // El perfilado del zinc ya está en el material. Solo se modelan
   // remates, tornapuntas y el canal con su salida hacia atrás.
   for(const k of [-1,1])p(block,roof,k*.671,side*.273,top+.085,.032,.596,.071,0,0,-side*.337)
   p(timber,wood,.581,side*.361,top-.162,.045,.046,.26,0,0,side*.778)
   p(rod,steel,0,side*.549,top-.017,.031,.031,1.36,0,halfTurn)
   p(rod,steel,-.549,side*.534,top-.057,.028,.028,.089,0,0,-side*.354)
   p(rod,steel,-.549,side*.519,top*.454,.028,.028,top*.856)
   for(const h of [.212,.589])p(block,iron,-.549,side*.515,h,.035,.041,.008)
   p(block,trim,.409,side*.463,(top+base)/2,.042,.073,top-base)
   p(block,trim,-.597,side*.48,(top+base)/2,.055,.066,top-base)
   p(block,trim,-.11,side*.507,.459,.494,.032,.352)
   p(block,0x294746,-.11,side*.528,.46,.436,.021,.285)
   p(block,linen,-.11,side*.545,.46,.021,.021,.29)
   p(block,linen,-.11,side*.545,.462,.433,.021,.025)
   p(block,wood,-.11,side*.54,.27,.544,.085,.044)
 }
 spares(p,kind,trim,top,stock)
}

const loads={bloques:0x969082,compost:0x553a24,harina:linen,aceite:0xe69e22,abono:0x676335,herramientas:0xba522c,tablas:0xd9a866,troncos:0x7a5233}
export const tyreRadius=wheelbarrow.radius
// Desplazamiento desde los pies del porteador. El centro del eje y el
// ángulo de la rueda se calculan a partir del avance real de la persona.
export function barrow(p,item,angle,grip,height,detail,standing=false){
 const color=loads[item]||0x97836c
 p(contact,0xffffff,.31,0,.004,.54,.32,1)
 p(block,iron,.32,0,.177,.241,.173,.031)
 p(wheel,0x2a2621,.463,0,tyreRadius,tyreRadius*2,tyreRadius*2,.17,0,0,halfTurn)
 p(rod,steel,.463,0,tyreRadius,.044,.044,.065,0,0,halfTurn)
 p(block,0x527d82,.312,0,.211,.263,.186,.063)
 if(!detail){p(block,color,.312,0,.252,.214,.164,.048);return}
 for(let i=0;i<4;i++)p(block,steel,.463,0,tyreRadius,.092,.008,.007,0,angle+i*Math.PI/4)
 for(const s of [-1,1]){
   if(standing)p(block,iron,.22,s*.068,.083,.016,.014,.166)
   const reach=.39-grip
   p(block,wood,.39-reach*.5,s*wheelbarrow.halfGrip,(height+.169)/2,Math.hypot(reach,height-.169),.019,.022,0,Math.atan2(height-.169,reach))
   p(block,iron,grip,s*wheelbarrow.halfGrip,height,.068,.022,.021,0,.14)
   const rise=.163-tyreRadius
   p(block,iron,.423,s*.032,tyreRadius+rise/2,Math.hypot(.08,rise),.013,.016,0,Math.atan2(rise,.08))
   p(rod,iron,.463,s*.035,tyreRadius,.025,.025,.018,0,0,halfTurn)
   p(block,0x366672,.326,s*.094,.231,.292,.018,.082,0,0,-s*.22)
   p(block,steel,.326,s*.103,.272,.301,.016,.014)
   p(block,0x427578,.325+s*.134,0,.236,.018,.188,.085,0,s*.314)
 }
 if(item==='bloques'){
   for(const s of [-1,0,1])cinder(p,color,.317,s*.052,.243)
 }else if(item==='herramientas'){
   // Caja de 51 × 26 × 23 cm apoyada en la cubeta. Asa y dos cierres.
   p(block,color,.314,0,.273,.16,.082,.06)
   p(block,iron,.314,0,.309,.16,.082,.012)
   for(const s of [-1,1]){
     p(block,steel,.314+s*.049,-.042,.302,.014,.004,.019)
     p(block,iron,.314+s*.023,0,.325,.006,.009,.02)
   }
   p(block,iron,.314,0,.336,.052,.009,.006)
 }else if(item==='aceite'){
   for(const s of [-1,1]){
     p(rod,color,.321+s*.051,0,.289,.098,.098,.101)
     p(rod,iron,.321+s*.051,0,.347,.049,.049,.026)
   }
 }else if(item==='harina'||item==='abono'||item==='compost')p(sack,color,.314,0,.276,.218,.159,.079)
 else p(ball,color,.314,0,.255,.25,.176,.114)
}
