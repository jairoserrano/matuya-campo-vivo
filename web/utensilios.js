// Utensilios portátiles ilustrativos. Las medidas de fabricación están
// en metros aun si cambia la talla del trabajador. No representan stock,
// resultados de producción, recetas, instrucciones médicas ni pagos.
import * as T from 'three'
import {units} from './medidas.js'
import {shape} from './cuerpo.js'

export const implementsFor=new Set(['planilla','docencia','despacho','consulta','cultivos',
 'radio','aseo','vigilancia','bloquera','prensa','quesera','molino','lijado','semillas','despensa','pedido','retiro'])
const forms=new Set(['planilla','docencia','despacho','consulta','cultivos'])
const gold=0xe2a341,steel=0x9aaeb0,iron=0x293c3f,wood=0xc48642
const globe=new T.SphereGeometry(1,8,5)
const bowl=shape([
 [-.112,.002,.002],[-.11,.072,.072],[-.099,.082,.082],[-.044,.105,.105],
 [0,.119,.119],[.004,.114,.114],[-.096,.071,.071],[-.097,0,0]
],18)
const cloth=shape([
 [-.15,.071,.011,0,.61],[-.138,.069,.012,0,.63],[-.088,.073,.014,.013,.68],
 [-.038,.08,.015,.007,.51],[.012,.079,.015,0,.54],[.025,.062,.011,-.006,.49],
 [.028,.009,.002,-.003]
],16,.112,true)
const torch=shape([
 [.048,.019,.019],[.057,.024,.024],[.073,.026,.026],[.091,.036,.036],
 [.122,.037,.037],[.125,.033,.033],[.123,.028,.028]
],12)

export function utensils({root,part,tube,box,n,stance,hand,head,legs,body,arms,elbows}){
 const scale=new T.Vector3().setScalar(units(1)).divide(root.scale)
 const point=new T.Vector3(),q=new T.Quaternion()
 const parts=new Map()
 const wrists=elbows.map(elbow=>elbow.children.find(o=>o.name?.startsWith('mano ')))
 function reset(){
   for(const wrist of wrists)if(wrist)wrist.rotation.z=0
 }
 // Pronosupinación alrededor del eje del antebrazo, sin desplazar el
 // carpo ni modificar el pivote del agarre que ya resolvió la cadena IK.
 function dorsum(i,x,y,z){
   if(!wrists[i])return
   q.copy(body.quaternion).multiply(arms[i].quaternion).multiply(elbows[i].quaternion).invert()
   point.set(x,y,z).multiplyScalar(i?1:-1).applyQuaternion(q)
   wrists[i].rotation.z=T.MathUtils.clamp(Math.atan2(point.y,point.x),-1.73,1.73)
 }
 function create(g){
   const name=g.name,model=new T.Group()
   g.scale.copy(scale)
   g.add(model)
   const grips=[],state={grips}
   parts.set(g,state)
   const board=(color,x,y,z,w,d,h,parent=model)=>part(parent,box,color,x,y,z,w,d,h)
   const cylinder=(color,x,y,z,r,h)=>part(model,tube,color,x,y,z,r,r,h)
   if(name==='vigilancia'){
     grips[0]=cylinder(iron,0,0,0,.021,.15)
     part(model,torch,0x354643,0,0,0,1,1,1)
     cylinder(gold,0,0,.093,.037,.013)
     cylinder(0xffebb1,0,0,.123,.03,.006)
     for(const z of [-.068,.042])cylinder(0x506061,0,0,z,.023,.012)
     board(0xdf6436,0,-.022,.045,.013,.005,.015)
   }else if(name==='radio'){
     grips[0]=board(iron,0,0,0,.077,.046,.112)
     board(0x7c8a81,0,-.024,.022,.061,.005,.039)
     for(let i=0;i<5;i++)board(iron,0,-.027,.008+.007*i,.053,.003,.003)
     board(gold,0,-.024,-.014,.059,.006,.011)
     cylinder(steel,-.027,0,.091,.003,.087)
     cylinder(iron,.021,0,.062,.009,.016)
   }else if(name==='aseo'){
     part(model,cloth,0xe7ece1,0,0,0,1,1,1)
     for(let j=0;j<2;j++){
       grips[j]=board(0xedead9,j?.071:-.071,0,0,.034,.023,.031)
       board(0x4499a2,0,-.012,-.124-j*.014,.129,.004,.007)
     }
   }else if(name==='retiro'){
     // Resguardo de 18 × 10 cm presentado por ambos extremos.
     board(0xffefc3,0,0,0,.18,.10,.002)
     board(0x287264,0,-.033,.002,.146,.015,.001)
     for(let i=0;i<3;i++)board(iron,-.007,i*.015-.008,.002,.11-i*.016,.002,.001)
     for(const k of [-1,1])grips[k>0?1:0]=board(0xe8d19d,k*.082,0,0,.016,.056,.003)
   }else if(forms.has(name)||name==='pedido'){
     // Carpeta, hoja y lápiz. La punta recorre la cara superior del papel.
     board(name==='consulta'?0x19645e:0x814d2b,0,0,-.009,.239,.285,.013)
     board(0xf7f1d7,0,0,0,.219,.261,.005)
     board(steel,0,-.13,.005,.075,.019,.011)
     grips[1]=board(0x5d4a39,.109,0,-.006,.021,.066,.014)
     if(name==='cultivos'){
       board(0x437537,.022,-.006,.006,.004,.174,.003).rotation.z=.472
       for(const k of [-1,1])part(model,globe,0x6b9133,.027*k,-.028*k,.008,.048,.017,.005).rotation.z=.54*k
     }else{
       const clinic=name==='consulta'
       if(clinic)for(const k of [0,1])board(0x277366,.063,-.081,.005,k?.041:.013,k?.013:.041,.004)
       else board(name==='docencia'?0x497060:name==='pedido'?0xb56926:0x62696f,0,-.085,.005,.15,.026,.003)
       for(let j=0;j<5;j++)board(0xafad94,-.004+.005*j,-.033+.029*j,.005,.173-.012*j,.003,.002)
     }
     const marker=new T.Group()
     model.add(marker)
     // La contera descansa sobre la hoja. El centro del lápiz es la palma.
     const pencil=part(marker,tube,gold,0,0,.077,.006,.006,.154)
     marker.rotation.y=-.562
     part(marker,tube,0x2b3935,0,0,.005,.005,.005,.009)
     grips[0]=pencil
     state.marker=marker
   }else if(name==='lijado'){
     board(wood,0,0,0,.297,.113,.052)
     for(const y of [-.041,-.011,.027])board(0x995f2c,0,y,.026,.283,.002,.001)
     grips[1]=board(0xb4773c,.131,0,0,.05,.117,.054)
     const pad=state.pad=new T.Group()
     model.add(pad)
     board(0x754733,0,0,.03,.084,.084,.006,pad)
     board(0xbb9355,0,0,.047,.079,.082,.028,pad)
     grips[0]=board(0x6e4d33,0,0,.069,.066,.047,.024,pad)
   }else if(name==='bloquera'){
     // Bloque de 40 × 15 × 20 cm, como el de la carretilla del taller.
     for(const k of [-1,1]){
       board(0xada490,0,k*.0625,0,.4,.025,.2)
       board(0x9d978a,k*.1875,0,0,.025,.1,.2)
       const grip=new T.Group()
       grip.position.set(k*.184,.021,.111)
       model.add(grip)
       grips[k===1?1:0]=grip
     }
     board(0x9d978a,0,0,0,.025,.1,.2)
   }else if(name==='quesera'||name==='prensa'){
     part(model,bowl,steel,0,0,0,1,1,1)
     grips[1]=board(iron,.131,0,-.024,.068,.038,.031)
     if(name==='quesera'){
       cylinder(0xf3e4bb,0,0,-.046,.096,.034)
       grips[0]=cylinder(wood,0,0,.034,.013,.231)
       state.spoon=part(model,globe,0xb27838,0,0,-.059,.026,.019,.035)
     }else{
       // Émbolo cautivo, sin flujo, volumen o producción inferidos.
       const press=state.press=new T.Group()
       model.add(press)
       part(press,tube,0x646d64,0,0,-.142,.081,.081,.018)
       part(press,tube,iron,0,0,-.071,.017,.017,.143)
       grips[0]=part(press,tube,wood,-.053,0,0,.021,.021,.19)
       grips[0].rotation.y=Math.PI/2
     }
   }else{
     const mill=name==='molino',seed=name==='semillas'
     const rim=mill?0x815b32:seed?0xd0a058:0x498789
     cylinder(rim,0,0,-.024,.134,.077)
     for(const z of [-.05,.008])cylinder(mill||seed?0xe7b56b:0x236364,0,0,z,.137,.012)
     cylinder(mill?0xe6d1a3:seed?0x886235:0x8aac90,0,0,.015,.125,.004)
     for(let j=0;j<2;j++)grips[j]=board(rim,j?.145:-.145,0,0,.057,.041,.028)
     if(mill)for(let i=-3;i<=3;i++){
       const w=2*Math.sqrt(.124**2-(.032*i)**2)
       board(0xbc9c60,0,i*.032,.018,w,.002,.002)
       board(0xbc9c60,i*.032,0,.018,.002,w,.002)
     }
     if(seed)for(let i=0;i<15;i++){
       const r=.022+.035*(i%3)
       part(model,globe,i%2?0xdbc26b:0xc08c4c,r*Math.cos(i*2.4),r*Math.sin(i*2.4),.024,.013,.009,.009)
     }
     if(!mill&&!seed)board(iron,0,0,.028,.062,.024,.026)
   }
   grips.forEach((grip,i)=>{grip.userData.handIndex=i})
 }

 // Todas las bisagras y pivotes del útil son hijos del mismo modelo. El
 // agarre usa su centro real después del giro, incluido el lápiz inclinado.
 function grip(g,i){
   const mesh=parts.get(g).grips[i]
   point.set(0,0,0)
   for(let p=mesh;p!==g;p=p.parent){
     p.updateMatrix()
     point.applyMatrix4(p.matrix)
   }
   point.multiply(g.scale).add(g.position)
   // Cuanto más se acerca el puño a la línea media, más debe rodear
   // el codo la caja torácica. Brazos en los costados al sujetar una caja.
   const cross=T.MathUtils.clamp(1-(i?1:-1)*point.x/.122,0,1.25)
   stance.grasp(i,point.x,point.y,point.z,.66+.256*cross,-.023-.23*cross,-.953+.15*cross)
   if(g.name==='aseo'||i&&forms.has(g.name))dorsum(i,i?1:-1,-.3,.13)
   else dorsum(i,i?.29:-.29,0,1)
 }
 function animate(g,clock,lift){
   const model=g.children[0],name=g.name
   const state=parts.get(g)
   const t=clock*.001+n,beat=Math.sin(t*(3.48+.116*(n%5)))
   const h=legs[0].position.z
   if(name==='vigilancia'){
     const sweep=.72*Math.sin(t*(.71+.026*(n%7)))
     g.position.copy(hand(0,-.16+.066*sweep,-.226,h+.123+.036*lift))
     dorsum(0,-.23,0,1)
     model.rotation.set(1.94-.17*lift,0,sweep,'ZXY')
     head.rotation.z=sweep*.84
     head.rotation.x=.143-.094*lift
     return
   }
   if(name==='radio'){
     g.position.copy(hand(0,-.139,-.127,h+.265+.063*lift))
     dorsum(0,-.68,-.51,0)
     model.rotation.set(.116,.187,.25)
     head.rotation.set(.064,-.107,-.212-.082*lift)
     return
   }
   head.rotation.x=.245+.045*beat
   if(name==='aseo'){
     g.position.set(.037*beat,-.205,h+.162+.031*lift)
     model.rotation.set(-.087,-.207*beat,.268*Math.cos(t*4.35))
   }else if(name==='retiro'){
     // Comprobar el vale y acercarlo al proveedor. No anticipar el bulto
     // ni suponer que se alzan 50 kg con las manos.
     g.position.set(0,-.196-.084*lift,h+.135+.034*lift)
     model.rotation.x=-.66+.55*lift
     head.rotation.x=.307-.264*lift
   }else if(name==='pedido'){
     // Alternar la mirada y presentar la lista señalando un renglón.
     const show=lift*lift*(3-2*lift)
     g.position.set(0,-.213-.036*show,h+.149+.014*show)
     model.rotation.x=-.51+.412*show
     state.marker.position.set(-.06+.047*show,.025+.029*beat*(1-show),.009)
     head.rotation.x=.278-.263*show
     head.rotation.z=.126*beat*(1-show)
   }else if(forms.has(name)){
     const explain=name==='docencia'||name==='cultivos'
     const stroke=t*(.64+.023*(n%5)),u=stroke%1,row=Math.floor(stroke)%5
     const back=T.MathUtils.smoothstep(u,.744,1)
     const line=row+((row+1)%5-row)*back
     const x=explain?-.033+.045*beat:-.077+.082*T.MathUtils.smoothstep(u,0,.744)*(1-back)
     const y=explain?.032*Math.sin(t*2.4):-.058+.026*line+.004*Math.sin(t*23)
     g.position.set(.006,-.228,h+.157+.016*lift)
     model.rotation.x=explain?-.693:-.438
     state.marker.position.set(x,y,explain?.009:.009+.091*back*(1-back))
     head.rotation.x=explain?.274-.279*lift:.264
     head.rotation.z=name==='despacho'?.551*lift:explain?.39*lift:.358*x
   }else if(name==='lijado'){
     g.position.set(0,-.215,h+.162)
     state.pad.position.x=-.053+.049*beat
     head.rotation.z=.052*beat
   }else if(name==='bloquera'){
     g.position.set(0,-.222,h+.012+.093*lift)
     head.rotation.x=.301-.169*lift
   }else if(name==='prensa'||name==='quesera'){
     g.position.set(-.044,-.234,h+.138)
     if(name==='prensa')state.press.position.z=.097+.063*lift
     else{
       const shaft=state.grips[0]
       const x=.048*Math.cos(t*3),y=.045*Math.sin(t*3)
       shaft.position.set(x,y,.032)
       state.spoon.position.set(x,y,-.059)
     }
   }else{
     const mill=name==='molino'
     g.position.set(mill?.038*beat:0,-.222,h+.132+.032*lift)
     model.rotation.z=mill?.094*beat:.149*beat
   }
   grip(g,0)
   grip(g,1)
 }
 return {create,animate,reset}
}
