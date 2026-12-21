import * as T from 'three'
import {shape} from './cuerpo.js'
import {profile} from './piezas-rurales.js'
import {loafGeometry,bakeryMouth,bakeryTargets} from './panaderia.js'
import {units,metresPerUnit} from './medidas.js'

// Medidas en metros. El puesto y la bandeja comparten la misma pieza de pan.
// La bolsa y la lista se traen de casa. Solo el recibo permite mostrar el pan.
const bag=shape([
 [-.408,.012,.007],[-.402,.126,.061,0,.43],[-.381,.144,.063,0,.42],
 [-.308,.158,.07,0,.42],[-.171,.153,.063,0,.38],[-.138,.15,.06,0,.43],
 [-.131,.153,.06,0,.42],[-.131,.146,.054,0,.42],[-.171,.144,.053,0,.38],
 [-.35,.14,.06,0,.46],[-.392,0,0]
],16,.052,true)
const rag=shape([
 [-.053,.005,.004],[-.051,.062,.038,.006,.66],[-.03,.068,.043,0,.5],
 [-.005,.052,.031,0,.51],[.007,.027,.026],[.014,.002,.002]
],12,.14,true)
const glove=shape([
 [-.043,0,0],[-.04,.046,.049,0,.77],[-.01,.061,.069,-.004,.75],
 [.021,.053,.064,0,.78],[.042,.039,.041],[.044,0,0]
],12,.022,true)
// Una porción sobre la tabla, en metros. La base permanece en z=0.
const dough=shape([[0,0,0],[0,.051,.066],[.003,.056,.072],
 [.009,.052,.066],[.011,.044,.061],[.011,0,0]],18,.012)
const foil=0x918b84,lip=0xc7c6bc,cream=0xffecba,cloth=0xe4e1c7
const steel=0x404c4c
// Paquete de papel doblado, con base rectangular y pliegue superior. Para
// transportar una porción de la plaza aunque ya no haya grano en el cajón.
const kraft=shape([[0,0,0],[.002,.059,.036,0,.42],[.022,.063,.039,0,.39],
 [.099,.059,.036,0,.38],[.133,.064,.008,.009,.35],[.138,.064,.006,.01,.33],
 [.143,.06,.003,.008,.33],[.143,0,0]],12,.033)

// Algunos gestos siguen en oficios.js. Cuando no hay ingredientes
// las manos se ocupan de la vajilla, sin servir café o comida inexistentes.
export function serviceProp(s){
 if(!s)return
 const task=s.settled&&s.seat?.task
 if(s.serving&&s.settled&&s.job==='venta')return 'entrega'
 if(task==='pala'&&s.open)return 'pala'
 if(task==='despacho')return 'lata'
 if(task==='rodillo'||task==='lata')return task
 if(task==='balanza')return 'romana'
 if(task==='registro'||task==='caja')return
 switch(s.job){
 case 'horno':return s.variant===1?'rodillo':'lata'
 case 'compra':case 'pedido':return 'bolsa'
 case 'venta':return s.variant===1?'romana':undefined
 case 'café':case 'comidas':if(s.state!=='ready'||!s.open)return 'vajilla'
 }
}

export function serveHands({root,part,box,tube,head,body,arms,elbows,legs,n,stance}){
 const scale=new T.Vector3().setScalar(units(1)).divide(root.scale)
 const tools=new Map(),position=new T.Vector3(),aim=new T.Vector3(),q=new T.Quaternion()
 const wrists=elbows.map(elbow=>elbow.children.find(o=>o.name?.startsWith('mano ')))
 let visible=null,previousPeel,stroke=0
 function place(i,x,y,z,up=false,rolling=false){
   // El codo se abre al cruzar la mano hacia el otro lado de la bandeja.
   const cross=T.MathUtils.clamp(1-(i?1:-1)*x/.122,0,1.25)
   if(rolling)stance.grasp(i,x,y,z,.95,.61,-.12)
   else stance.grasp(i,x,y,z,.66+.256*cross,-.023-.23*cross,-.953+.15*cross)
   elbows[i].updateMatrix();arms[i].updateMatrix();body.updateMatrix()
   if(wrists[i]){
     q.copy(body.quaternion).multiply(arms[i].quaternion).multiply(elbows[i].quaternion).invert()
     aim.set(i?.27:-.27,0,up?-1:1).multiplyScalar(i?1:-1).applyQuaternion(q)
     wrists[i].rotation.z=T.MathUtils.clamp(Math.atan2(aim.y,aim.x),-1.74,1.74)
   }
   return position.set(0,0,-.151).applyMatrix4(elbows[i].matrix).applyMatrix4(arms[i].matrix)
     .applyMatrix4(body.matrix).divide(scale)
 }
 function build(kind){
   const g=new T.Group(),left=new T.Group(),right=new T.Group()
   g.name=kind
   g.scale.copy(scale)
   g.add(left,right)
   left.userData.handIndex=0
   right.userData.handIndex=1
   root.add(g)
   const cube=(group,color,x,y,z,w,d,h)=>part(group,box,color,x,y,z,w,d,h)
   const rod=(group,color,x,y,z,r,h)=>part(group,tube,color,x,y,z,r,r,h)
   const t={g,left,right}
   tools.set(kind,t)
   function parcel(parent,bread){
     const pack=new T.Group()
     parent.add(pack)
     pack.name=bread?'Pan comprado':'Paquete del mercado'
     if(bread){
       const loaf=loafGeometry(T,profile)
       loaf.userData.crust=true
       part(pack,loaf,0xffedcc,0,0,.023,.074,.041,.041)
       cube(pack,0xf3cd94,0,0,0,.157,.091,.005)
       for(const side of [-1,1])
         cube(pack,0xe2b67a,0,side*.042,.013,.154,.006,.028).rotation.x=-.23*side
     }else{
       part(pack,kraft,0xdeaf71,0,0,0,1,1,1)
       cube(pack,0xac6c3e,0,.002,.135,.132,.014,.014)
       for(const side of [-1,1]){
         cube(pack,cream,0,side*.038,.064,.064,.004,.049)
         cube(pack,0x28654b,0,side*.041,.068,.053,.003,.015)
       }
     }
     return pack
   }
   if(kind==='pala'){
     // Pala corta de mango transversal. Centrar la pieza en el eje que
     // une las dos palmas evita que la tabla se deslice entre los dedos.
     const plate=new T.Group(),buns=new T.Group()
     plate.name='Pala de horno'
     buns.name='Pan en la pala'
     plate.add(buns);g.add(plate)
     t.plate=plate;t.buns=buns
     rod(plate,0x8d4623,0,0,0,.02,.351).rotation.y=Math.PI/2
     rod(plate,0xa56130,0,-.197,0,.018,.394).rotation.x=Math.PI/2
     rod(plate,steel,0,-.336,0,.02,.139).rotation.x=Math.PI/2
     const board=cube(plate,foil,0,-.500,-.003,.346,.272,.012)
     board.name='Hoja de la pala'
     cube(plate,lip,0,-.633,-.002,.34,.008,.011)
     for(const [i,paw] of [left,right].entries()){
       part(paw,glove,0x995b36,0,0,0,1,1,1)
       rod(plate,0x6b311e,(i?1:-1)*.166,0,0,.022,.012).rotation.y=Math.PI/2
     }
     const loaf=loafGeometry(T,profile)
     loaf.userData.crust=true
     for(const x of [-.079,.079])for(const y of [-.055,.055])
       part(buns,loaf,0xfff1d7,x,-.500+y,.003+.48*.041,.069,.041,.041).rotation.z=x*.74
   }else if(kind==='lata'||kind==='entrega'){
     // Bandeja estampada con reborde y cobertores térmicos en ambas asas.
     const plate=new T.Group(),buns=new T.Group()
     plate.name=kind==='lata'?'Bandeja del horno':'Bandeja de despacho'
     buns.name='Pan en bandeja'
     plate.add(buns);g.add(plate)
     t.plate=plate;t.buns=buns
     cube(plate,foil,0,0,-.023,.416,.266,.006)
     for(const d of [-1,1]){
       cube(plate,lip,d*.205,0,-.009,.006,.266,.028)
       cube(plate,lip,0,d*.13,-.009,.404,.006,.028)
       if(kind==='entrega')continue
       const paw=d<0?left:right
       part(paw,glove,0x9b4027,0,0,0,1,1,1)
       cube(paw,0xeeb160,0,-.065,0,.073,.009,.015)
     }
     t.offer=parcel(plate,kind==='lata')
     t.offer.position.set(-.061,-.103,-.017)
     if(kind==='entrega')return t
     const loaf=loafGeometry(T,profile)
     loaf.userData.crust=true
     for(const x of [-.089,.089])for(const y of [-.055,.055]){
       part(buns,loaf,0xfff4dc,x,y,-.02+.48*.041,.075,.041,.041).rotation.z=x*.65
     }
   }else if(kind==='rodillo'){
     // Retirar restos del rodillo con un paño. El cilindro nace en
     // el mango y gira en la muñeca. No se representa masa si falta grano.
     const handle=(x,r,length,color)=>rod(left,color,x,0,0,r,length).rotation.y=Math.PI/2
     handle(.157,.018,.417,0x8e4725)
     handle(.157,.046,.265,0xd49a59)
     for(const z of [.032,.282])handle(z,.047,.011,0xc08347)
     for(const z of [-.043,.357])handle(z,.022,.014,0x713b22)
     t.rag=part(right,rag,cloth,0,0,0,1,1,1)
     t.dough=part(g,dough,0xffdda0,0,0,0,1,1,1)
     t.dough.name='Masa en la tabla'
     left.name='Rodillo de madera'
   }else if(kind==='bolsa'){
     part(left,bag,n%2?0x478b85:0xdab875,0,0,0,1,1,1)
     for(const j of [-1,1]){
       const end=cube(left,cream,j*.039,0,-.067,.026,.021,.173)
       end.rotation.y=-.48*j
       cube(left,cream,j*.077,-.061,-.177,.022,.01,.063)
       cube(left,0x944125,0,-.073,-.32+.026*j,.274,.009,.012)
     }
     const list=t.list=new T.Group()
     right.add(list)
     const paper=cube(list,0xfff6dd,.045,0,.064,.105,.004,.149)
     paper.name='Lista'
     for(let i=0;i<5;i++){
       cube(list,i===0?0x31584a:0x817150,.041,.003,.115-i*.02,i===0?.068:.052,.003,.004)
     }
     t.parcel=parcel(right,true)
     t.package=parcel(right,false)
     t.parcel.position.set(-.035,-.025,.016)
     t.package.position.copy(t.parcel.position)
   }else if(kind==='romana'){
     // Balanza portátil vacía. Revisar la aguja no registra una venta.
     const dial=new T.Group()
     left.add(dial);dial.position.z=-.138
     for(const side of [-1,1])rod(left,steel,side*.038,0,-.035,.006,.08)
     rod(left,steel,0,0,0,.012,.091).rotation.y=Math.PI/2
     rod(dial,0x235251,0,0,0,.09,.044).rotation.x=Math.PI/2
     rod(dial,cream,0,-.023,0,.077,.005).rotation.x=Math.PI/2
     for(let i=-5;i<=5;i++){
       const a=i*.45
       cube(dial,0x263332,.063*Math.sin(a),-.027,.063*Math.cos(a),.003,.003,.013).rotation.y=a
     }
     cube(dial,0xae3625,0,-.029,.023,.006,.003,.057)
     rod(dial,steel,0,-.032,0,.009,.007).rotation.x=Math.PI/2
     for(const d of [-1,1])rod(dial,steel,d*.068,0,-.174,.004,.249).rotation.y=-d*.37
     rod(dial,foil,0,0,-.286,.136,.012)
     rod(dial,lip,0,0,-.274,.141,.016)
   }else{
     // Plato vacío sujeto por el borde y paño en la otra mano.
     rod(left,0xe0ae7d,.089,0,0,.105,.016)
     rod(left,0xfff3de,.089,0,.009,.093,.009)
     part(right,rag,cloth,0,0,0,1,1,1)
   }
   return t
 }
 function reset(){
   if(!visible)return
   visible.visible=false;visible=null
   for(const w of wrists)if(w){
     w.rotation.z=0
     w.visible=true
   }
 }
 function animate(kind,clock,s){
   const {g,left,right,plate,buns,list,parcel,package:goods,offer:purchase,dough,rag}=tools.get(kind)||build(kind)
   visible=g;g.visible=true
   // El mitón ya contiene la forma de los dedos. Ocultar solo la piel
   // bajo la protección térmica y descubrirla al cambiar de utensilio.
   if(kind==='lata'||kind==='pala')for(const w of wrists)if(w)w.visible=false
   const time=clock*.001+n*.717
   const wave=Math.sin(time*(1.23+.067*(n%7))),lift=.5+.5*wave
   const hip=legs[0].position.z
   const deal=s.exchange
   // Una sola pieza viaja del dependiente al cliente. Los dos usan el mismo
   // reloj, incluso si la cámara invierte su orden de dibujo.
   const passed=deal?.atDesk?Math.max(0,clock-(deal.start??=clock)):0
   const picked=!!deal?.atDesk&&(passed>=360||!clock)
   const take=!clock&&picked?1:T.MathUtils.smoothstep(passed,360,985)
   const meet=T.MathUtils.smoothstep(passed,0,345)*(1-take)
   if(deal){
     // Acercar el hombro con una flexión de cadera. Un brazo extendido
     // desde la postura de reposo se quedaba corto hasta 22 cm.
     body.rotation.set((s.serving?.16:.265)*meet,0,0)
     body.position.set(0,0,-.375*body.scale.z).applyQuaternion(body.quaternion)
     body.position.z+=hip
   }
   if(kind==='pala'){
     const oven=s.oven
     const inOven=oven?.phase==='baking'
     const loaded=oven?inOven&&(oven.elapsed<6||oven.elapsed>=16):s.state==='ready'&&s.open
     buns.visible=loaded
     if(loaded)for(let i=0;i<buns.children.length;i++)buns.children[i].visible=i<(oven?.count??4)
     // Empujar, comprobar la cocción, retirar y examinar. Sin insumos se
     // limpia la solera vacía. La puerta es fija incluso si cambia la talla.
     const phase=(time/(loaded?7.6:9.8))%1
     const aim=oven?(inOven&&loaded?(oven.elapsed===5||oven.elapsed===16?.988:.47):
       .029+.019*wave):
       T.MathUtils.smoothstep(phase,.06,.32)-T.MathUtils.smoothstep(phase,.62,.88)
     // El minuto de la tanda determina el sentido, no la velocidad del brazo.
     // Entre lecturas conservar el recorrido y detenerlo al pausar.
     const dt=clock-previousPeel
     stroke=oven&&dt>=0&&dt<=250?stroke+T.MathUtils.clamp(aim-stroke,-dt*.0021,dt*.0021):aim
     previousPeel=clock
     const push=stroke
     const check=Math.sin(Math.PI*push)
     const dist=.179+.291*push
     const z=(bakeryMouth.z-root.position.z)*metresPerUnit+.033+.023*(1-push)+.011*check
     body.rotation.set(.022+.144*push,0,0)
     body.position.set(0,0,-.375*body.scale.z).applyQuaternion(body.quaternion)
     body.position.z+=hip
     for(const [i,paw] of [left,right].entries()){
       paw.position.copy(place(i,(i?1:-1)*.119*scale.x,-dist*scale.y,z*scale.z,true))
     }
     plate.position.lerpVectors(left.position,right.position,.5)
     head.rotation.set(.155+.081*(1-push)-body.rotation.x,.042*check,.051*wave)
   }else if(kind==='lata'||kind==='entrega'){
     const cashier=s.seat?.task==='despacho'||kind==='entrega'
     const ready=s.state==='ready'&&s.open
     const cooling=s.settled&&s.seat?.task==='lata'&&s.oven?.phase==='cooling'&&s.oven.count>0
     purchase.visible=!!(cashier&&s.serving&&!picked)
     buns.visible=!!cooling||ready&&!s.oven&&kind==='lata'&&!s.serving
     if(buns.visible)for(let i=0;i<buns.children.length;i++)buns.children[i].visible=i<(s.oven?.count??4)
     const attend=cashier&&s.customers&&(ready||s.serving)
     const offer=attend?(deal?meet:
       T.MathUtils.smoothstep(Math.sin(clock*.00118-.63),-.32,.87)):0
     const rack=s.settled&&s.seat?.task==='lata'
     const height=rack?((bakeryTargets.rack.z-root.position.z)*metresPerUnit+.086+.035*lift)*scale.z:
       T.MathUtils.lerp(hip+.124+(ready?.065:.044)*lift,1.127*scale.z,offer)
     const y=rack?-(.365+.048*lift)*scale.y:T.MathUtils.lerp(-.201+.024*(1-lift),-.437*scale.y,offer)
     const roll=ready||cooling||s.serving?.008*wave*(1-meet):.057*Math.sin(time*1.89)
     const half=.211*scale.x
     left.position.copy(place(0,-half,y,height+roll*half,true))
     right.position.copy(place(1,half,y,height-roll*half,true))
     plate.position.lerpVectors(left.position,right.position,.5)
     plate.quaternion.setFromUnitVectors(aim.set(1,0,0),position.subVectors(right.position,left.position).normalize())
     plate.rotateX(ready||attend||rack?.017*wave*(1-meet):-.28+.18*wave)
     head.rotation.x=attend?.092-.071*offer:.225-.149*lift
     head.rotation.z=.092*Math.sin(time*.91)
   }else if(kind==='rodillo'){
     const rolling=s.settled&&s.seat?.task==='rodillo'&&s.oven?.phase==='preparing'&&s.oven.count>0
     dough.visible=!!rolling;rag.visible=!rolling
     if(rolling){
       // Amasar sobre el costado del mostrador. La tabla queda quieta
       // aunque la talla del operario o la velocidad del reloj varíen.
       const board=bakeryTargets.board
       const travel=.047*Math.sin(time*3.87)
       const x=(board.y-root.position.y)*metresPerUnit
       const y=-(board.x-root.position.x)*metresPerUnit-.102
       const z=(board.z-root.position.z)*metresPerUnit
       const depth=1+.08*Math.cos(time*3.87)**2
       dough.position.set(x,y,z)
       dough.scale.set(1,depth,1/depth)
       body.rotation.set(.335-.91*travel,0,0)
       body.position.set(0,0,-.375*body.scale.z).applyQuaternion(body.quaternion)
       body.position.z+=hip
       const h=z+.011/depth+.046
       left.position.copy(place(0,(x-.157)*scale.x,(y+travel)*scale.y,h*scale.z,true,true))
       right.position.copy(place(1,(x+.157)*scale.x,(y+travel)*scale.y,h*scale.z,true,true))
       left.rotation.x=-travel/.046
       head.rotation.set(.21-.4*travel,0,.022*wave)
       return
     }
     left.position.copy(place(0,-.151*scale.x,-.217,hip+.127,true))
     left.rotation.x=wave*.91
     const anchor=left.position
     right.position.copy(place(1,(anchor.x+.193+.067*Math.sin(time*4.9))*scale.x,
       anchor.y*scale.y,(anchor.z+.088)*scale.z))
     head.rotation.x=.235+.037*wave
     head.rotation.z=.097*Math.sin(time*4.9)
   }else if(kind==='bolsa'){
     left.position.copy(place(0,-.196,-.105-.035*lift,hip+.046+.032*lift))
     left.rotation.z=.82+.07*wave
     const received=s.order==='collected'||s.order==='served'&&(picked||!deal)
     parcel.visible=received&&s.job==='pedido'
     goods.visible=received&&s.job==='compra'
     list.visible=!received&&!deal
     if(received||deal){
       const back=s.order==='collected'?1:take
       const reach=received?1:T.MathUtils.smoothstep(passed,0,345)
       // Desde el pecho opuesto hasta la palma a través de la bandeja.
       // La distancia cambia entre las dos cajas y el horno sin ayudante.
       const depth=deal&&s.seat?.span?s.seat.span*metresPerUnit-(.437+.103+.072):.282
       const hold=reach*(1-back)
       parcel.position.y=goods.position.y=-.025-.047*hold
       right.position.copy(place(1,(.096+.102*back+.046*(1-reach))*scale.x,
         T.MathUtils.lerp(-.282,-depth,hold)*scale.y,(1.094+.112*Math.sin(back*Math.PI)-.068*back)*scale.z,true))
       right.rotation.set(.08*back,.015*wave,-.51*back)
       head.rotation.x=.135+.145*back
       head.rotation.z=.162*back
       return
     }
     const task=s.seat?.task
     const order=task==='pedir'&&s.attended
     const ask=order?T.MathUtils.smoothstep(Math.sin(clock*.00118),-.37,.92):0
     const read=order?1-ask:T.MathUtils.smoothstep(Math.sin(time*.79),.44,.89)
     // Esperar con el brazo abajo, consultar la lista y darle la vuelta
     // para enseñarla. La presencia de un cliente no garantiza un pago.
     right.position.copy(place(1,.109+.046*(1-read)-.073*ask,
       -.137-.079*read-.13*ask,hip+.074+.127*read+.157*ask))
     right.rotation.set(-.45-.36*(1-read)+.56*ask,.075*wave,-.38+.37*ask)
     head.rotation.x=.206*read+.028*Math.sin(time*4)*ask
     head.rotation.z=.27*read+.067*wave
   }else if(kind==='romana'){
     const y=-.215-.012*wave,z=hip+.256+.022*lift
     left.position.copy(place(0,-.04,y,z))
     right.position.copy(place(1,.057,y,z-.138*scale.z-.059*lift))
     head.rotation.x=.203+.08*lift
     head.rotation.z=-.13+.115*wave
   }else{
     left.position.copy(place(0,-.076*scale.x,-.211,hip+.115+.01*lift,true))
     const target=left.position
     const x=target.x+.105+.039*Math.sin(time*5.4),y=target.y+.035*Math.cos(time*5.4)
     right.position.copy(place(1,x*scale.x,y*scale.y,(target.z+.064)*scale.z))
     head.rotation.x=.258
     head.rotation.z=-.162+.041*wave
   }
 }
 return {reset,animate}
}
