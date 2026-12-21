import {civicFloor,warehouseFloor} from './accesos.js'
import {units} from './medidas.js'

// Elementos que comparten las dos veredas. Las placas solo identifican
// lugares existentes. Las piezas de acabado no modifican las reservas.
const cream=0xf6e1b8,timber=0x875132,mahogany=0x5f3928

// Perfiles de revolución. Cada hilera pertenece al mismo lote de paños
// que las placas y las celosías, incluso cuando la cámara está lejos.
function revolve(quad,x,y,profile){
 const point=(i,[r,z])=>[x+r*Math.cos(i*Math.PI/8),y+r*Math.sin(i*Math.PI/8),z]
 for(let i=0;i<16;i++)for(let j=1;j<profile.length;j++){
   const a=profile[j-1],b=profile[j]
   quad('plain',[point(i,a),point(i+1,a),point(i+1,b),point(i,b)],b[2])
 }
}

// Nicho del campanario dentro del mismo volumen reservado. El arco tiene
// espesor y la campana cuelga del yugo, con el badajo libre por debajo.
function tower({accent,pole},{quad,edge},x){
 const face=-17.365,rear=-16.235,back=-16.909
 const low=1.725,high=2.975,sill=2.299,spring=2.527,r=.279
 const stone=0xfff1dc
 function wall(a,b,z,h,y=face,color=stone){
   quad('plain',[[x+a,y,z],[x+b,y,z],[x+b,y,h],[x+a,y,h]],color)
 }
 function jamb(u,z,h,y0,y1,color){
   quad('plain',[[x+u,y0,z],[x+u,y1,z],[x+u,y1,h],[x+u,y0,h]],color)
 }
 wall(.5,-.5,low,high,rear)
 wall(-.5,-r,low,high);wall(r,.5,low,high);wall(-r,r,low,sill)
 wall(-r,r,sill,spring+r,back,0x714733)
 jamb(-.5,low,high,rear,face,stone);jamb(.5,low,high,face,rear,stone)
 jamb(-r,sill,spring,face,back,cream);jamb(r,sill,spring,back,face,cream)
 quad('plain',[[x-r,face,sill],[x+r,face,sill],[x+r,back,sill],[x-r,back,sill]],timber)
 const arc=(i,y,radius=r)=>[x-radius*Math.cos(i*Math.PI/12),y,spring+radius*Math.sin(i*Math.PI/12)]
 for(let i=0;i<12;i++){
   const a=arc(i,face),b=arc(i+1,face)
   quad('plain',[a,b,[b[0],face,high],[a[0],face,high]],stone)
   quad('plain',[a,arc(i,back),arc(i+1,back),b],0xdeb378)
   const ring=face-.006
   quad('plain',[arc(i,ring),arc(i+1,ring),arc(i+1,ring,r+.047),arc(i,ring,r+.047)],
     i%2?0xe7c07d:0xefcb91)
 }
 for(const k of [-1,1])edge(0xe7c07d,x+k*(r+.024),face,spring-.114,.047,.024,.233)
 edge(cream,x,face,sill-.029,.738,.112,.059)
 edge(mahogany,x,-17.132,2.678,.531,.081,.057)
 accent(pole,0x55412f,x,-17.132,2.409,.012,.012,.152)
 revolve(quad,x,-17.132,[
   [0,2.477],[.092,2.432,0x54371f],[.132,2.37,0x90622c],[.145,2.376,0xd49e49],
   [.147,2.397,0xffc974],[.119,2.422,0xc28033],[.083,2.533,0xb67936],
   [.081,2.562,0xeeb456],[.074,2.59,0xb37e35],[.027,2.625,0xca944a],[.027,2.666,0x925519]
 ])
}

// Un solo eje para el zócalo, el asta troncocónica y sus colisiones.
function flagpole({physics},{quad,beam},m){
 const {name,x,y,base,top,high,drop,tie,radius,foot}=m
 const brass=0xe1ac55,iron=0x325054,stone=0xd6bf97
 const plinth=base+units(.36),tip=units(.049)
 physics.solid(name,x,y,foot,foot,base,plinth,0,true)
 physics.solid(name,x,y,radius,radius,plinth,top,0,true)
 revolve(quad,x,y,[
   [foot,base],[foot,base+units(.10),stone],[foot*.83,base+units(.14),cream],
   [foot*.83,plinth-units(.05),stone],[foot*.73,plinth,cream],[radius,plinth,cream],
   [radius,plinth+units(.11),iron],[radius,plinth+units(.15),brass],
   [tip,top-units(.13),iron],[tip,top-units(.08),brass],[units(.081),top-.018,brass],
   [units(.081),top,brass],[units(.056),top+.018,brass],[0,top+.025,brass]
 ])
 const rope=tie-units(.012)
 beam(cream,[rope,y,high],[rope,y,high-drop],units(.013))
 for(const z of [high,high-drop]){
   beam(brass,[x,y,z],[tie,y,z],units(.033),units(.045))
 }
}

// El quiosco conserva la base, la altura y los ocho apoyos. Cada curso de
// palma vuela ligeramente sobre el anterior. Desde abajo se ven el intradós
// y la madera que conduce la carga al anillo de los postes.
function kiosk({accent,pole},{edge,quad,sign,beam},x,y){
 const point=(i,r,z)=>[x+r*Math.cos(i*Math.PI/4),y+r*Math.sin(i*Math.PI/4),z]
 for(let i=0;i<8;i++){
   const sector=(r0,z0,r1,z1)=>[point(i,r0,z0),point(i+1,r0,z0),point(i+1,r1,z1),point(i,r1,z1)]
   quad('weave',sector(2.42,1.56,.17,2.73).reverse(),0xe4cba3)
   quad('plain',sector(2.42,1.56,2.42,1.604),0x805230)
   for(let n=0;n<9;n++){
     const r=2.42-n*.25,z=1.59+n*1.18/9
     const corner=sector(r,z+.014,r-.255,z+.137)
     quad('thatch',corner,n%2?0xfff8e6:0xf2e3cc)
     if(n)quad('plain',sector(r,z-.006,r,z+.014),0x83512e)
   }
   const [px,py]=point(i,1.69,0)
   accent(pole,mahogany,px,py,1.758,.086,.086,.331)
   accent(pole,timber,px,py,1.525,.105,.105,.079)
   accent(pole,timber,px,py,civicFloor+.1,.103,.103,.213)
   beam(mahogany,point(i,1.69,1.687),point(i+1,1.69,1.687),.097,.108)
   beam(mahogany,point(i,2.42,1.56),point(i,.1,2.729),.071,.105)
   beam(timber,point(i,1.69,1.363),point(i,2.218,1.64),.05,.083)
   beam(timber,point(i,1.69,1.3),point(i,1.148,2.17),.052,.071)
 }
 accent(pole,timber,x,y,2.745,.185,.185,.101)
 accent(pole,mahogany,x,y,2.817,.093,.093,.073)
 sign('network',x,y-2.173,1.402,1.36,.195)
 for(const k of [-1,1])edge(mahogany,x+.506*k,y-2.173,1.527,.026,.036,.139)

 // Mostrador octogonal y armarios comunales, dentro de los cuerpos actuales.
 for(const z of [.021,.249,.303])accent(pole,z<.2?mahogany:timber,x,y,civicFloor+z,.766,.766,.036)
 for(let i=0;i<8;i++){
   const [cx,cy]=point(i,.755,0)
   edge(timber,cx,cy,civicFloor+.15,.044,.043,.294,i*Math.PI/4)
 }
 for(const k of [-1,1]){
   const sx=x+k*1.3
   edge(mahogany,sx,y,civicFloor+.301,.395,1.704,.036)
   for(let j=-1;j<=1;j++){
     edge(timber,sx-k*.195,y+j*.541,civicFloor+.15,.022,.504,.236)
     edge(mahogany,sx-k*.212,y+j*.541,civicFloor+.15,.022,.436,.19)
     edge(0xc28f57,sx-k*.23,y+j*.541,civicFloor+.183,.028,.093,.022)
   }
 }
}

export function civicBuildings(craft,carver,places,minute,masts){
 const {accent,pole}=craft
 const {edge,sign,beam,panel,closeRoof,dial,quad}=carver
 const site=id=>places.find(p=>p.id===id)

 const {x:hall}=site('government')
 closeRoof(hall,11.2,2.06,4.85,3.94,mahogany)
 closeRoof(hall,11.2,3.62,1.53,1.83,mahogany)
 edge(cream,hall,11.6,1.975,4.9,2.62,.079)
 edge(0xdbb97c,hall,9.378,2.078,5.14,.071,.092)
 panel('screen',hall,10.294,1.787,4.45,.132)
 for(let i=-2;i<=2;i++){
   const x=hall+i*.92
   accent(pole,cream,x,9.64,1.801,.164,.164,.092)
   accent(pole,0xe0c897,x,9.64,1.739,.148,.148,.042)
   accent(pole,cream,x,9.64,.635,.16,.16,.041)
 }
 for(const k of [-1,1]){
   panel('slats',hall+k*.772,11.2,3.143,.81,.38,k*Math.PI/2)
   panel('screen',hall+k*2.433,11.6,1.519,2.02,.218,k*Math.PI/2)
   for(const u of [.51,1.57])panel('window',hall+k*u,12.908,.987,.682,.792,Math.PI)
 }
 panel('screen',hall,12.909,1.621,4.48,.193,Math.PI)
 sign('government',hall,9.18,1.897,1.36,.202)
 for(const k of [-1,1])edge(mahogany,hall+.555*k,9.297,1.922,.044,.21,.047)
 for(const m of masts)flagpole(craft,carver,m)
 const clock=dial(hall,10.334,3.13,minute)

 const {x,y}=site('network')
 kiosk(craft,carver,x,y)
 sign('market',-6,9.614,1.521,1.529,.219)
 for(const k of [-1,1])beam(timber,[-6+2.48*k,10.38,1.243],[-6+2.48*k,9.74,1.555],.073)

 for(const {id,x,y,group} of places.filter(p=>p.group!=null)){
   const color=group?0x704584:0x246b62
   closeRoof(x-.42,y,1.68,3.2,2.78,mahogany)
   sign(id,x-.42,y-1.441,1.546,1.205,.172)
   panel('slats',x-.42,y+1.166,1.279,2.492,.298,Math.PI)
   edge(mahogany,x-.42,y-1.224,.708,.037,.02,1.461)
   for(const k of [-1,1]){
     const u=x-.42+k*1.127
     edge(mahogany,x-.42+k*.495,y-1.414,1.646,.031,.059,.158)
     panel('screen',u,y-1.166,1.282,.65,.234)
     edge(color,u,y-1.171,warehouseFloor+.116,.94,.033,.231)
     edge(mahogany,x-.42+k*.725,y-1.207,.721,.087,.074,1.49)
     edge(0xd8ac6b,x-.42+k*.074,y-1.238,warehouseFloor+.35,.042,.054,.115)
     for(const z of [.415,.997])edge(0x4b3930,x-.42+k*.622,y-1.239,z,.209,.052,.043)
   }
   panel('slats',x-2.027,y,1.338,1.824,.242,-Math.PI/2)
   for(let i=0;i<5;i++){
     const z=warehouseFloor+.155+.31*Math.floor(i/3),v=y-.57+i%3*.44
     for(const k of [-1,1])edge(timber,x-2.22,v,z+k*.105,.332,.375,.046)
     edge(mahogany,x-2.22,v-.184,z+.057,.118,.014,.041)
   }
   // Cubierta de chapa, collar de ventilación y escalera exterior del silo.
   revolve(quad,x+1.65,y,[
     [.684,2.068],[.72,2.096,color],[.72,2.14,color],[.105,2.506,color],[.105,2.53,mahogany]
   ])
   accent(pole,cream,x+1.65,y,2.493,.135,.135,.032)
   for(let i=0;i<8;i++){
     const dx=Math.cos(i*Math.PI/4),dy=Math.sin(i*Math.PI/4)
     beam(color,[x+1.65+dx*.719,y+dy*.719,2.143],[x+1.65+dx*.121,y+dy*.121,2.5],.018)
   }
   for(const s of [-1,1])edge(mahogany,x+1.65+s*.115,y-.678,.992,.029,.039,2.026)
   for(let j=1;j<=20;j++)edge(cream,x+1.65,y-.682,warehouseFloor+j*.099,.25,.035,.018)
 }

 for(const id of ['school','clinic']){
   const {x}=site(id),school=id==='school',color=school?0x316c62:0x2a766d
   for(const k of [-1,1]){
     panel('screen',x+k*1.329,9.842,1.519,1.527,.153)
     panel('screen',x+k*2.258,11,1.412,1.847,.227,k*Math.PI/2)
     panel('screen',x+k*1.085,12.158,1.4,1.898,.234,Math.PI)
     for(const v of [10.553,11.447])panel('shutters',x+k*2.258,v,.828,.591,.554,k*Math.PI/2)
     for(const u of [.94,1.7]){
       panel('slats',x+k*u,9.781,.535,.538,.213)
       edge(color,x+k*u,9.783,.409,.582,.062,.039)
     }
     for(const u of [.624,1.658])panel('window',x+k*u,12.158,.819,.716,.561,Math.PI)
   }
   if(school){
     closeRoof(x,11,1.68,4.5,2.86,mahogany)
     closeRoof(x,9.426,1.69,1.097,1.76,0xc3763d,Math.PI/2)
     edge(0xb2693c,x,9.218,1.628,1.678,.688,.127)
     sign('school',x,8.852,1.675,1.205,.187)
     panel('slats',x,8.87,1.878,.467,.106)
     for(const k of [-1,1]){
       edge(cream,x+.723*k,9.075,civicFloor+.141,.159,.158,.288)
       beam(mahogany,[x+.723*k,9.074,1.193],[x+.401*k,9.074,1.574],.065)
     }
   }else{
     sign('clinic',x,8.753,1.461,1.706,.186)
     for(const k of [-1,1]){
       accent(pole,color,x+.928*k,8.86,civicFloor+.103,.083,.083,.21)
       accent(pole,color,x+.928*k,8.86,1.387,.089,.089,.088)
     }
     panel('slats',x+1.31,10.694,2.134,.899,.285)
     panel('slats',x+1.851,11.1,2.134,.626,.285,Math.PI/2)
     edge(0x487f79,x+1.31,11.1,2.363,1.118,.857,.053)
   }
 }
 const {x:chapel}=site('faith')
 closeRoof(chapel,-16,1.86,3.2,3,timber)
 closeRoof(chapel,-16.8,2.93,1,1.37,timber)
 for(const k of [-1,1]){
   const x=chapel+.967*k
   panel('shutters',x,-17.307,1.074,.418,.812)
   edge(cream,x,-17.332,.638,.526,.099,.079)
   edge(cream,x,-17.332,1.515,.526,.099,.079)
   panel('screen',chapel+k*1.608,-16,1.594,1.992,.226,k*Math.PI/2)
 }
 panel('slats',chapel,-14.692,1.519,2.28,.235,Math.PI)
 tower(craft,carver,chapel)
 return clock
}
