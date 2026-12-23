import {busPilot} from './paraderos.js'
import {chassis,glass,trim,wipers} from './chapa.js'
import {cycleScale,cycleSize as dim,hipOnBike} from './medidas.js'
import {roadMotion} from './ruta-vial.js'
import {cycle} from './ciclos-rurales.js'

const steel=0x99a5a7
export function vehiculo(kind,compact=false,uid){
 return cycle(kind,!compact,uid)
}
export function spin(model,roll,crank=0){
 for(const part of model.children){
   const {spoke,pedal,crank:hub}=part.userData
   if(spoke!=null)part.rotation.x=spoke+roll
   if(hub)part.rotation.x=crank
   if(pedal){
     part.position.y=-dim.crank*pedal*Math.sin(crank)
     part.position.z=dim.wheel+dim.crank*pedal*Math.cos(crank)
   }
 }
}
export function mount(agent,kind,roll=0,crank=0){
 if(kind&&!agent.vehicle){
   agent.vehicle=vehiculo(kind,agent.medium,agent.root.userData.uid)
   // El vehículo se hereda del esqueleto para dibujarlo con el mismo giro,
   // pero su tamaño es independiente del tamaño de la persona que conduce.
   agent.vehicle.scale.setScalar(cycleScale(kind)).divide(agent.root.scale)
   const seat=agent.vehicle.children.find(p=>p.userData.seat)
   seat.position.z+=hipOnBike(kind,agent.root.scale.z)-dim.seat
   agent.root.add(agent.vehicle)
 }
 if(agent.vehicle)agent.vehicle.visible=!!kind
 if(kind)spin(agent.vehicle,roll,crank)
}
// Apoyar cada rueda en su cota cuando el cuadro está a caballo entre
// calzada y andén. El punto de anclaje XY sigue siendo el del recorrido.
export function wheelSupport(floor,x,y,angle,kind,out){
 const span=.38*cycleScale(kind)
 const dx=-span*Math.sin(angle),dy=span*Math.cos(angle)
 const rear=floor?.height(x+dx,y+dy)??0,front=floor?.height(x-dx,y-dy)??0
 out.pitch=Math.asin(Math.max(-.42,Math.min(.42,(rear-front)/(2*span))))
 out.height=(front+rear)/2+cycleScale(kind)*dim.wheel*(1-Math.cos(out.pitch))
 return out
}
export function colectivo(scene,floor,name='Colectivo escolar',yellow=0xf4b22b){
 const g=chassis(name+yellow,{axles:[-.85,.89],side:.429,radius:.214,stretch:.70/.88,depth:.70/.66},({panel:p,strip})=>{
   const cream=0xfff3db,red=0xc82c21,amber=0xf7ad2f
   p(trim,.014,0,.303,2.614,.696,.146)
   p(yellow,0,0,.604,2.607,1.009,.408,.055)
   p(yellow,.015,0,.354,1.376,1.003,.163)
   p(yellow,-1.178,0,.393,.259,.966,.17)
   p(yellow,1.182,0,.416,.171,.984,.181)
   p(yellow,-.005,0,.899,2.58,.99,.903,.071,.092)
   p(glass,.006,0,1.025,2.607,1,.534,.056,.076)
   p(cream,-.038,0,1.329,2.596,1.033,.143,.068)
   for(let i=-2;i<=2;i++)p(0xe6d7c7,-.112,i*.134,1.40,2.24,.024,.016)
   p(yellow,1.296,0,.603,.266,.99,.32,.057)
   p(steel,1.382,0,.338,.174,1.018,.137,.039)
   p(trim,1.464,0,.333,.02,.997,.035)
   p(trim,1.427,0,.55,.04,.527,.212,.019)
   p(yellow,1.245,0,1.224,.07,.773,.084)
   p(cream,1.276,0,1.223,.017,.598,.042)
   for(let j=0;j<5;j++)p(steel,1.449,0,.475+j*.039,.009,.485,.014)
   p(trim,-1.281,0,.34,.108,1.009,.146,.031)
   p(cream,-1.316,0,.536,.016,.224,.096)
   p(cream,1.476,0,.363,.016,.224,.096)
   for(const x of [-1.30,1.258])p(trim,x,0,1.026,.026,.021,.464)
   wipers(strip,1.318,.804,.909)
   for(const s of [-1,1]){
     p(cream,1.416,s*.376,.586,.054,.197,.092,.021)
     p(amber,1.39,s*.473,.589,.061,.039,.085)
     p(trim,-1.306,s*.403,.544,.036,.128,.237)
     for(let i=0;i<3;i++)p([red,cream,amber][i],-1.328,s*.403,.469+.079*i,.019,.099,.066)
     for(const x of [-1.214,1.126])p(amber,x,s*.5,1.316,.085,.027,.041)
     p(trim,0,s*.506,.627,2.597,.024,.077)
     p(cream,0,s*.505,.742,2.592,.027,.038)
     p(cream,.021,s*.503,.365,1.365,.018,.024)
     p(trim,.072,s*.502,1.124,2.345,.015,.013)
     for(let i=0;i<6;i++){
       const x=i*.476-1.221
       p(yellow,x,s*.496,1.037,.046,.027,.54)
       p(trim,x+.031,s*.502,1.037,.014,.021,.53)
     }
     strip(yellow,[1.279,s*.486,.779],[1.20,s*.486,1.306],.039,.051)
     strip(trim,[1.092,s*.486,1.169],[1.313,s*.517,1.104],.026)
     p(trim,1.313,s*.514,1.058,.052,.085,.149,.022)
     p(steel,1.286,s*.514,1.06,.012,.061,.115)
     for(const x of [.238,.663])p(trim,x,s*.519,.753,.014,.011,1.02)
     p(steel,.451,s*.519,.261,.435,.068,.051)
     p(trim,.304,s*.52,.697,.084,.026,.021)
     for(let i=0;i<4;i++)p(trim,-1.193,s*.51,.47+i*.03,.135,.018,.014)
   }
 })
 g.scale.set(.88,.66,.70)
 const motion=roadMotion()
 g.name=name;g.visible=false;g.userData.precompile=true;scene.add(g)
 const pilot=busPilot()
 let trip,ending=false
 return {
   get at(){return g.visible?g.position:null},
   // Con `row` el motor dice dónde está estacionado. Sin ella solo existe durante el viaje,
   // pero termina de llegar a su paradero antes de ocultarse.
   update(w,row){
     const old=trip
     trip=w.bus
     if(row){
       const {points,angle,reset}=pilot(w,trip,row,motion.pose)
       if(points.length)motion.set(w,points,angle,!!reset)
       ending=false;g.visible=true
       return
     }
     if(trip)motion.set(w,[[trip.x,trip.y]],trip.back?Math.PI:0,!old||old.back!==trip.back||old.start!==trip.start)
     ending=!trip&&g.visible&&!w.paused&&w.jumpTo==null&&(ending||!motion.idle)
     g.visible=!!trip||ending
   },
   frame(dt,positions){
     if(!g.visible)return
     if(ending&&motion.idle){ending=g.visible=false;return}
     const p=motion.frame(dt)
     const contacts=g.userData.place(p,motion,floor)
     positions.push({...p,name:g.name,a:1.31,b:.37,top:1.01+g.position.z,contacts})
   }
 }
}
