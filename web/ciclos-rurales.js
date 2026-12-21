// Bicicleta de trabajo y moto de calle. Frente en −Y y ejes en X. Los
// perfiles se construyen en las coordenadas locales de cycleSize.
import * as T from 'three'
import {cycleSize as dim} from './medidas.js'
import {cycleFinish,cycleTint,mold,parkedGeometry,trim} from './perfiles-ciclos.js'

const {rubber,satin,alloy,chrome,teal,red,wine}=trim
const black=0x151b1f
const ochre=0xf2ab39,cream=0xffdf93,amber=0xff8b19
const front=-.38,rear=.38,r=dim.wheel

function wheels(moto,near){
 const {lathe,tube,cast}=mold()
 const n=near?28:12,w=moto?.026:.014,d=moto?.15:.166
 // Sección cerrada de goma y rin. Los cuatro puntos cardinales caen
 // exactamente en el radio usado por wheelSupport y pace.
 const half=near?[[0,r,0x43464a,1],[w*.73,r-.004,rubber,1],[w,d+.005,black],
   [w*.77,d,alloy],[w*.68,d-.007,chrome],[0,d-.011,satin]]:
   [[0,r,rubber],[w,r-.007,rubber],[w*.76,d,rubber],[0,d-.009,alloy]]
 lathe(half.slice(1).reverse().map(([x,d,c,t])=>[-x,d,c,t]).concat(half),n)
 const hub=moto?.031:.009,span=moto?.032:.022
 lathe(near?[[-span,hub*.86,alloy],[-span+.004,hub,chrome],
    [span-.004,hub,alloy],[span,hub*.86,satin]]:
    [[-span,hub,satin],[span,hub,alloy]],near?10:6,true)
 // Los radios salen de los dos lados del buje. Cada par se cruza antes
 // de llegar al aro. El conjunto completo rueda como una sola pieza.
 const count=near?24:10
 for(let i=0;i<count;i++){
   const side=i%2?1:-1,a=i*2*Math.PI/count,b=a+(i%4<2?.54:-.54)
   tube(i%2?alloy:chrome,[side*(span-.005),hub*.8*Math.cos(b),hub*.8*Math.sin(b)],
     [0,(d-.007)*Math.cos(a),(d-.007)*Math.sin(a)],near?.00125:.0023,3)
 }
 return cast(moto?'Neumático con tambor':'Rin de bicicleta')
}

function controls(m,moto,near){
 const {tube,line,hull}=m,{handle:y,bar:z,grip}=dim
 const fork=moto?.05:.031,size=moto?.013:.008,paint=moto?satin:teal
 const crown=-.311
 tube(paint,[-fork,crown,.411],[fork,crown,.411],moto?.018:.013)
 tube(paint,[0,crown,.406],[0,-.267,.596],moto?.023:.015)
 line(chrome,.011,near?8:4,[0,-.27,.577],[0,-.273,z-.045],[0,-.297,z-.028])
 tube(alloy,[-.072,-.297,z-.028],[.072,-.297,z-.028],.009)
 for(const k of [-1,1]){
   const x=k*fork
   tube(paint,[x,front,r],[x,crown,.417],size,near?8:5)
   tube(alloy,[0,front,r],[x+k*.008,front,r],size*.77,6,size*.68,true)
   if(moto){
     tube(chrome,[x,-.338,.322],[x,-.275,.56],.011,near?8:5)
     tube(satin,[x,-.275,.56],[0,-.275,.56],.012)
   }
   tube(chrome,[k*.068,-.297,z-.028],[k*.12,y,z],.009)
   tube(rubber,[k*(grip-.049),y,z],[k*(grip+.049),y,z],.011,near?12:8,.011,true)
   if(!near)continue
   for(const dx of [-.047,.046])
     tube(satin,[k*(grip+dx-.003),y,z],[k*(grip+dx+.003),y,z],.013,8)
   // Las manetas quedan delante de las palmas. Un cable se dirige al
   // freno delantero. El opuesto vuelve al cuadro, por debajo del faro.
   const p=[k*.111,y-.008,z-.004],q=[k*.123,y-.041,z-.009]
   line(alloy,.004,5,p,q,[k*.19,y-.033,z-.018])
   line(rubber,.0019,4,q,[k*.074,-.341,.638],[k*.052,-.347,.586],[x,-.309,.427])
   if(moto){
     line(satin,.004,5,p,[k*.123,-.307,.691],[k*.163,-.336,.698])
     hull(k*.175,[[-.348,.698,.028,.017,black],[-.337,.698,.038,.021,rubber],
       [-.331,.698,.035,.018,alloy]],10,.79)
     // El cable alcanza la tapa fija del tambor por la cara delantera.
     if(k>0)line(black,.0027,4,[x,-.309,.427],[.056,-.368,.322],[.048,-.398,r])
   }else{
     // Zapatas a ambos lados del rin y puente de freno en la horquilla.
     line(satin,.004,5,[x,-.33,.349],[x,-.324,.397],[0,-.317,.405])
     tube(rubber,[x,-.33,.344],[k*.0147,-.33,.344],.005)
   }
 }
 // Casquillo de metal, bisel y cristal del faro. Es un único sólido
 // abombado unido a la dirección, sin plano flotante delante.
 if(moto)hull(0,[[-.419,.527,.022,.022,0xfff6d3,1.22],[-.414,.527,.046,.046,cream,.56],
   [-.411,.527,.047,.047,satin],[-.409,.527,.055,.055,chrome],[-.399,.527,.056,.056,alloy],[-.391,.527,.057,.057,rubber],
   [-.332,.527,.05,.05,rubber],[-.311,.527,.027,.027,satin]],near?16:7)
 else hull(0,[[-.386,.456,.014,.014,0xfff6d3,1.1],[-.382,.456,.024,.024,cream,.9],
   [-.377,.456,.026,.026,chrome],[-.344,.456,.023,.023,black],[-.293,.456,.006,.006,satin]],near?10:5)
 if(!near)return
 if(moto){
   tube(satin,[-.094,-.354,.529],[.094,-.354,.529],.006)
   for(const k of [-1,1])for(const [y,z] of [[-.354,.529],[.34,.466]]){
     const a=y<0?-1:1
     hull(k*.097,[[y-.02,z,.011,.01,a<0?amber:satin],
       [y,z,.019,.016,black],[y+.02,z,.011,.01,a>0?amber:satin]],8)
   }
 }
}

function fender(m,moto,near){
 const c=moto?red:alloy,w=moto?.036:.021,d=moto?.211:.204
 const section=near?[[-w,d-.014,satin],[-w,d-.004,c],[0,d,c],[w,d-.004,c],[w,d-.014,satin]]:
   [[-w,d-.009,c],[0,d,c],[w,d-.009,c]]
 for(const y of [front,rear])
   m.guard(y,r,y<0?-.97:-.91,y<0?.94:1.22,section,near?10:5)
 if(moto){
   m.tube(satin,[-.05,-.323,.389],[.05,-.323,.389],.007,5)
   m.tube(rubber,[0,.343,.396],[0,.338,.464],.017,5)
 }else m.tube(rubber,[0,.397,.391],[0,.397,.426],.006,4)
}

function seat(moto,near,taxi=false){
 const {hull,tube,cast}=mold()
 if(moto){
   const back=taxi?[[.129,-.003,.076,.021,black],[.144,-.004,.085,.021,satin],
     [.165,-.004,.098,.023,black],[.307,-.004,.099,.023,rubber],[.355,-.007,.084,.018,black]]:
     [[.155,.005,.082,.025,black],[.238,.006,.069,.02,rubber]]
   hull(0,[[-.14,-.006,.041,.017,rubber],[-.08,-.003,.067,.023,black],
     [.041,-.001,.078,.025,rubber],...back],near?12:6,.58)
 }else{
   hull(0,[[-.116,-.002,.015,.017,0x5b3020],[-.051,-.003,.021,.019,0x744332],
     [.017,0,.053,.022,0x8f5634],[.061,.004,.059,.023,0x674432],[.083,.003,.044,.018,0x502f26]],near?10:5,.76)
   tube(chrome,[0,.03,-.094],[0,.03,-.016],.011,near?8:5)
 }
 return cast(moto?'Asiento tapizado':'Sillín con tija')
}

function bicycle(m,near){
 const {line,tube,hull}=m,n=near?9:5
 const crank=[0,0,r],post=[0,.063,.456],head=[0,-.282,.527]
 tube(teal,crank,[0,-.309,.433],.012,n,.016)
 tube(teal,post,head,.011,n)
 tube(teal,crank,post,.015,n,.013)
 tube(alloy,[0,.063,.445],[0,.063,.46],.015,n)
 tube(alloy,[-.046,0,r],[.046,0,r],.017,n)
 for(const s of [-1,1]){
   const axle=[s*.032,rear,r]
   tube(teal,axle,[s*.028,0,r],.007,n,.009)
   // Cerrar el tirante hacia la tija después de salvar la cubierta.
   const lug=[s*.028,.207,.336]
   tube(teal,axle,lug,.006,n,.007)
   tube(teal,lug,post,.007,n,.008)
   tube(alloy,[0,rear,r],[s*.038,rear,r],.007,5,.006,true)
   line(satin,.004,near?5:3,axle,[s*.05,.478,.425],[s*.05,.202,.425],[0,.063,.443])
   if(!near)continue
   line(satin,.0035,4,axle,[s*.05,.279,.425])
   tube(satin,[s*.031,front,r],[s*.016,-.224,.311],.0027,4)
   tube(satin,axle,[s*.017,.549,.3],.0027,4)
   line(satin,.004,4,[s*.03,.255,.296],[s*.03,.244,.341],[0,.243,.344])
   tube(rubber,[s*.03,.255,.296],[s*.0147,.255,.296],.005)
 }
 for(const y of near?[.202,.276,.341,.409,.478]:[.202,.478])
   tube(satin,[-.052,y,.425],[.052,y,.425],.0037,4)
 hull(0,[[.46,.409,.022,.015,black],[.486,.409,.021,.011,0xd82b23,.56]],6,.52)
 // Relación 2,35 de pisada.js. Las ramas convergen en el piñón trasero.
 for(const side of [-1,1])
   tube(black,[-.046,0,r+side*.047],[-.046,rear,r+side*.02],.0038,4)
 tube(satin,[-.049,rear,r],[-.036,rear,r],.02,near?12:6,.02,true)
 if(near){
   tube(cream,[0,-.243,.382],[0,-.225,.368],.0155,n)
   tube(cream,[0,.0375,.349],[0,.0409,.363],.015,n)
   line(rubber,.0018,4,[.031,-.309,.427],[.018,-.28,.527],[.018,.065,.462],[0,.243,.344])
 }
}

function cranks(near){
 const {lathe,tube,cast}=mold()
 lathe([[-.05,.041,satin],[-.05,.048,alloy],[-.042,.048,satin],[-.042,.041,alloy],[-.05,.041,satin]],near?16:8)
 for(let j=0;j<4;j++){
   const a=j*Math.PI/2
   tube(alloy,[-.046,0,0],[-.046,.044*Math.cos(a),.044*Math.sin(a)],.004,4)
 }
 for(const k of [-1,1]){
   tube(alloy,[k*.054,0,0],[k*.054,0,k*dim.crank],.01,near?7:4,.006)
   tube(satin,[0,0,0],[k*.054,0,0],.007,5)
   tube(satin,[k*.05,0,k*dim.crank],[k*.09,0,k*dim.crank],.005,5)
 }
 return cast('Bielas y plato')
}

function pedal(){
 const {hull,cast}=mold()
 hull(0,[[-.5,0,.4,.36,ochre],[-.42,0,.5,.5,rubber],
    [.42,0,.5,.5,rubber],[.5,0,.4,.36,ochre]],8,.38)
 return cast('Pedal con reflectores')
}

function motorcycle(m,near){
 const {tube,line,hull,sheet}=m
 // Las secciones del depósito se estrechan bajo las rodillas. El costado
 // inferior deja el bloque y la culata visibles entre las dos cunas.
 hull(0,[[-.302,.478,.023,.034,wine],[-.265,.48,.061,.063,red],
   [-.203,.478,.078,.073,red],[-.148,.461,.075,.069,red],[-.08,.44,.049,.038,wine]],near?12:6,.76)
 hull(0,[[-.111,.432,.049,.035,wine],[.014,.408,.069,.069,red],
   [.122,.431,.075,.058,wine],[.234,.462,.069,.031,red],[.324,.469,.056,.023,wine]],near?10:6,.62)
 hull(0,[[.307,.474,.054,.022,black],[.36,.461,.063,.029,rubber],
   [.397,.457,.053,.021,0xf13726,.75]],near?10:5,.6)
 tube(satin,[-.102,.338,.466],[.102,.338,.466],.007)
 tube(satin,[0,-.25,.47],[0,-.276,.559],.023)
 tube(satin,[0,-.302,.53],[0,-.34,.53],.024)
 // Cárter, cilindro inclinado y escape único. La cadena va en el
 // costado contrario. Los dos estribos quedan bajo las suelas.
 hull(0,[[-.13,.219,.063,.046,satin],[-.071,.226,.088,.075,satin],
   [.038,.234,.084,.08,alloy],[.084,.231,.054,.05,satin]],near?10:6,.71)
 tube(satin,[0,-.05,.247],[0,-.112,.423],.064,near?8:5,.05)
 line(alloy,.015,near?8:4,[-.04,-.144,.358],[-.052,-.181,.299],
   [-.063,-.155,.142],[-.096,.025,.125],[-.109,.118,.147])
 tube(satin,[-.109,.113,.147],[-.109,.427,.221],.029,near?10:5,.037,true)
 tube(satin,[.06,.018,.206],[.053,rear,.19],.024,near?6:4,.021,true)
 tube(satin,[-.142,dim.pegY,.165],[.142,dim.pegY,.165],.012)
 tube(rubber,[.025,.049,.217],[.036,.09,.184],.013,5)
 hull(0,[[-.077,.475,.041,.022,black],[.094,.48,.064,.024,black],[.25,.489,.056,.018,rubber]],near?8:5,.66)
 for(const s of [-1,1]){
   const x=.064*s
   // Bastidor, basculante y suspensión a cada lado del buje.
   line(rubber,.012,near?6:4,[x,.32,.456],[x,-.062,.424],[0,-.278,.479])
   line(rubber,.011,near?6:4,[0,-.278,.486],[x,-.157,.193],[x,-.122,.144],
     [x,.035,.153],[x,.115,.437])
   tube(satin,[x,.004,.222],[x,rear,r],.016,near?6:4,.013)
   tube(alloy,[x*1.22,rear,r],[0,rear,r],.01,6,.01,true)
   const base=[s*.078,.347,.195],top=[s*.078,.188,.449]
   tube(chrome,base,top,.009,near?8:4)
   tube(wine,[s*.078,.286,.292],top,near?.010:.016,near?8:4)
   tube(alloy,[s*.066,-.029,.227],[s*.102,-.029,.227],.052,near?12:6,.047,true)
   tube(rubber,[s*.094,dim.pegY,dim.pegZ-.011],[s*.195,dim.pegY,dim.pegZ-.011],.011,near?8:4,.011,true)
   if(!near)continue
   // Incrustación de pintura y vinilo. Las franjas siguen los laterales
   // del depósito y se cierran antes del asiento.
   const stripe=[[.064,-.26,.486],[.079,-.203,.476],[.075,-.148,.459],[.061,-.114,.449]]
   for(let i=1;i<stripe.length;i++){
     const a=stripe[i-1],b=stripe[i]
     const at=([x,y,z],dz)=>[s*x,y,z+dz]
     const q=[at(a,0),at(b,0),at(b,.004),at(a,.011)]
     sheet(i===3?ochre:cream,s>0?q:q.reverse())
   }
   tube(satin,[s*.102,-.029,.227],[s*.105,-.029,.227],.029,12,.029,true)
   for(let j=0;j<5;j++){
     const a=j*2*Math.PI/5
     const y=-.029+.038*Math.cos(a),z=.227+.038*Math.sin(a)
     tube(chrome,[s*.098,y,z],[s*.105,y,z],.003,4,.003,true)
   }
   m.spring(s*.078,.281,.3,.201,.428)
   tube(satin,[s*.078,.29,.287],[s*.078,.278,.305],.019,8,.017,true)
   tube(satin,[s*.078,.203,.426],top,.017,8,.019,true)
   tube(chrome,[s*.043,.366,r+.008],[s*.059,.36,r+.017],.017,8,.015,true)
 }
 if(!near)return
 tube(satin,[0,-.187,.536],[0,-.187,.554],.022,12,.022,true)
 tube(chrome,[0,-.187,.552],[0,-.187,.556],.017,12,.017,true)
 for(let i=0;i<6;i++){
   const y=-.077-i*.006,z=.308+i*.016
   tube(i%2?chrome:alloy,[0,y,z],[0,y-.002,z+.006],.07,8,.072,true)
 }
 tube(chrome,[-.125,.166,.156],[-.125,.411,.215],.024,10,.031,true)
 tube(black,[-.109,.411,.217],[-.109,.449,.226],.021,10,.017,true)
 line(chrome,.007,6,[-.073,.174,.494],[-.103,.265,.496],[-.103,.393,.493],
   [.103,.393,.493],[.103,.265,.496],[.073,.174,.494])
}

// El lote móvil conserva las cotas locales de todos los puntos de
// contacto. Los apoyos fijos se dibujan dentro del cuadro y se consultan
// desde sus anclas independientes, sin subir una matriz por cada tornillo.
const samples=new Map(),standing=new Map()
let platform,stand,bench
function model(moto,near){
 const g=new T.Group()
 function at(geometry,name,x,y,z){
   const item=geometry?new T.Mesh(geometry,cycleFinish):new T.Object3D()
   item.name=name
   item.position.set(x,y,z)
   g.add(item)
   return item
 }
 const rim=wheels(moto,near)
 for(const y of [front,rear])
   at(rim,y<0?'Rueda delantera':'Rueda trasera',0,y,r).userData.spoke=0
 const frame=mold()
 controls(frame,moto,near)
 fender(frame,moto,near)
 if(moto)motorcycle(frame,near)
 else bicycle(frame,near)
 const name=moto?'Bastidor':'Cuadro'
 at(frame.cast(name),name,0,0,0)
 at(seat(moto,near),'Sillín',0,.033,.52).userData.seat=true
 for(const k of [-1,1]){
   at(null,'puño',k*dim.grip,dim.handle,dim.bar).scale.set(.098,.022,.022)
   if(moto)at(null,'estribo',.145*k,dim.pegY,dim.pegZ-.011).scale.set(.101,.075,.022)
   else{
     const pad=at(platform??=pedal(),'Pedal',k*dim.pedal,0,r+k*dim.crank)
     pad.scale.set(.063,.065,.017)
     pad.userData.pedal=k
   }
 }
 if(!moto)at(cranks(near),'Biela',0,0,r).userData.crank=true
 return g
}

const key=(kind,near)=>(kind==='Moto'?2:0)+(near?1:0)
export function cycle(kind,near=true,uid){
 const id=key(kind,near)
 if(!samples.has(id))samples.set(id,model(kind==='Moto',near))
 const g=samples.get(id).clone()
 g.getObjectByName(kind==='Moto'?'Bastidor':'Cuadro').userData.enamel=cycleTint(kind,uid)
 return g
}

export function taxiBench(){
 return bench??=seat(true,true,true)
}

// La punta coincide con el punto de comprobación de parkingError.
export const prop={x:.18,y:.088,h:.184}
export function parked(kind,near){
 const id=key(kind,near)
 if(!standing.has(id)){
   const shape=parkedGeometry(cycle(kind,near))
   shape.name=kind+' aparcada'
   standing.set(id,shape)
 }
 if(!stand){
   const {tube,hull,cast}=mold()
   const foot=[prop.x,0,-prop.h+.006]
   tube(satin,[.032,0,0],foot,.007,6,.005)
   hull(prop.x,[[-.019,-prop.h+.004,.011,.004,rubber],[.015,-prop.h+.004,.014,.004,rubber]],8,.45)
   stand=cast('Pata de apoyo')
 }
 const g=new T.Group(),leg=new T.Mesh(stand,cycleFinish)
 leg.position.set(0,prop.y,prop.h)
 leg.userData.prop=true
 const frame=new T.Mesh(standing.get(id),cycleFinish)
 frame.userData.enamel=true
 g.add(frame,leg)
 return g
}
