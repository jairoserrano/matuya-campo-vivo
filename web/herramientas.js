// Útiles portátiles de las actividades que ya figuran en el motor. Las
// cotas de los objetos son metros, independientes de la talla de su usuario.
import * as T from 'three'
import {units} from './medidas.js'
import {shape} from './cuerpo.js'
export {workAngle} from './frente.js'

const sack=shape([
 [-.59,.036,.027],[-.575,.121,.096],[-.523,.156,.113],[-.387,.161,.137],
 [-.289,.153,.124],[-.112,.085,.08],[-.051,.026,.029],[-.03,.029,.022],
 [.019,.018,.017],[.039,.037,.021],[.047,.003,.004]
],16,.091,true)
const bottle=shape([
 [-.092,.018,.019],[-.087,.032,.032],[-.051,.034,.034],[-.009,.031,.031],
 [.047,.033,.033],[.067,.014,.014],[.093,.013,.013]
],12,.021)
const handle=shape([
 [-.047,.006,.004],[-.041,.019,.016],[.016,.014,.012],
 [.091,.016,.014],[.185,.014,.011],[.243,.016,.014],[.25,.007,.005]
],10,.016)

const steel=0x899391,iron=0x404c50,brass=0xca9756
const top=.847,boardY=-.546,nailX=-.133,hit=top+.004
const tilt=T.MathUtils.smoothstep
export const tools=new Set(['carpintería','mecánica','electricidad','reciclaje','teléfono'])

export function workshop({root,body,head,legs,part,tube,box,n,stance,hand}){
 const scale=new T.Vector3().setScalar(units(1)).divide(root.scale)
 const target=new T.Vector3()
 function grip(i,x,y,z){
   const reached=hand(i,x*scale.x,y*scale.y,z*scale.z)
   return target.copy(reached).divide(scale)
 }
 function create(g){
   const block=(c,x,y,z,w,d,h)=>part(g,box,c,x,y,z,w,d,h)
   g.scale.copy(scale)
   if(g.name==='carpintería'){
     // Caballete plegable y pieza de madera. El tablero y la herramienta
     // se retiran juntos al concluir o interrumpir el trabajo.
     const wood=0xa86c38
     for(const side of [-1,1]){
       const x=side*.223
       for(const sign of [-1,1]){
         block(wood,x,boardY+sign*.061,(top-.087)/2,.052,.036,top-.087).rotation.x=sign*.106
       }
       block(0x92542e,x,boardY,top-.08,.056,.163,.053)
     }
     block(0x78401e,0,boardY,.466,.493,.053,.059)
     block(0xcd904b,0,boardY,top-.029,.602,.192,.058)
     for(const y of [-.072,-.016,.062])block(0xae7043,0,boardY+y,top+.0005,.569,.002,.001)
     part(g,tube,steel,nailX,boardY,top+.002,.009,.009,.004)
     const hammer=new T.Group()
     hammer.name='martillo'
     g.add(hammer)
     part(hammer,handle,0x95562e,0,0,0,1,1,1).rotation.x=Math.PI/2
     part(hammer,box,iron,0,-.233,.008,.039,.039,.062)
     part(hammer,tube,steel,0,-.233,-.04,.015,.015,.041)
     part(hammer,tube,iron,0,-.233,-.059,.023,.023,.012)
     for(const side of [-1,1])
       part(hammer,box,steel,side*.012,-.218,.047,.015,.058,.015).rotation.x=.35
   }else if(g.name==='mecánica'){
     // Ajuste de una unión metálica con llave de boca.
     const key=new T.Group()
     key.name='llave'
     g.add(key)
     part(g,tube,iron,.055,.042,0,.036,.036,.223).rotation.y=Math.PI/2
     for(const x of [-.048,.154])
       part(g,tube,steel,x,.042,0,.047,.047,.021).rotation.y=Math.PI/2
     part(g,tube,brass,0,.008,0,.021,.021,.065).rotation.x=Math.PI/2
     part(key,box,0xbbc7c8,-.119,0,0,.205,.013,.022)
     part(key,box,steel,-.019,0,0,.021,.014,.057)
     for(const side of [-1,1])
       part(key,box,steel,.001,0,.024*side,.043,.014,.011)
   }else if(g.name==='electricidad'){
     // Caja de conexión portátil con destornillador y dos bornes.
     const driver=new T.Group()
     driver.name='destornillador'
     g.add(driver)
     block(0x1f5958,.072,0,0,.138,.091,.116)
     block(0x2b3638,.073,-.048,0,.14,.008,.118)
     for(const x of [.04,.098])block(brass,x,-.058,.01,.028,.016,.04)
     part(g,tube,steel,.001,0,0,.011,.011,.013).rotation.y=Math.PI/2
     part(driver,tube,steel,-.063,0,0,.0045,.0045,.128).rotation.y=Math.PI/2
     part(driver,tube,0x236a73,-.172,0,0,.021,.021,.111).rotation.y=Math.PI/2
     part(driver,box,0xf2b245,-.172,-.019,0,.079,.005,.01)
   }else if(g.name==='reciclaje'){
     part(g,sack,0x5b7665,0,0,0,1,1,1)
     part(g,tube,0xdab879,0,0,-.039,.036,.032,.019)
     const container=new T.Group()
     container.name='envase'
     part(container,bottle,0x8fb9b2,0,0,0,1,1,1)
     part(container,tube,0xe3ddba,0,0,.012,.034,.034,.049)
     part(container,tube,0x316597,0,0,.092,.016,.016,.016)
     g.add(container)
   }else{
     block(0x292f32,0,0,0,.014,.068,.144)
     block(0x55777a,.008,0,0,.002,.058,.126)
     block(0x151b1e,-.008,.021,.052,.004,.016,.021)
   }
 }

 function animate(g,clock,action,lift){
   const h=legs[0].position.z/scale.z
   if(g.name==='carpintería'){
     const t=(clock*(.00078+.000052*(n%6))+n*.067)%1
     const rise=tilt(t,.065,.54)*(1-tilt(t,.59,.84))
     body.rotation.set(.295-.035*rise,0,0)
     const steady=.161,near=boardY+.056,z=top+.026
     const support=stance.reachHeight(1,steady*scale.x,near*scale.y,z*scale.z)
     stance.plant(Math.min(.487,1.295*scale.z-.248,support))
     const hammer=g.children[g.children.length-1]
     hammer.position.copy(grip(0,nailX,boardY+.233-.013*rise,hit+.065+.111*rise))
     hammer.rotation.x=-1.073*rise
     grip(1,steady,near,z)
     head.rotation.x=.207-.059*rise
     head.rotation.z=-.144
   }else if(g.name==='mecánica'){
     const key=g.children[0],angle=(lift-.5)*1.25
     g.position.set(-.04,-.385,h+.263).multiply(scale)
     key.rotation.y=angle
     grip(0,-.04-.18*Math.cos(angle),-.385,h+.263+.18*Math.sin(angle))
     grip(1,.071,-.343,h+.263)
     head.rotation.x=.284
     head.rotation.z=.09*(1-2*lift)
   }else if(g.name==='electricidad'){
     g.position.set(-.045,-.402,h+.275).multiply(scale)
     g.children[0].rotation.x=1.36*Math.sin(clock*.006+n)
     grip(0,-.217,-.402,h+.275)
     grip(1,.061,-.402,h+.275)
     head.rotation.x=.271+.046*lift
     head.rotation.z=-.092
   }else if(g.name==='reciclaje'){
     const sorting=action==='Clasificando residuos'
     const item=g.children[2]
     item.visible=sorting
     g.scale.copy(scale)
     const post=root.userData.cleanup
     if(!sorting&&post?.settled&&post.job==='Recolección'){
       // Pasar el nudo por encima del labio antes de traerlo hacia el
       // cuerpo. La mano lleva la bolsa y la cadera limita el alcance.
       const t=post.pull||0,raise=tilt(t,.24,.52),back=tilt(t,.53,.79),down=tilt(t,.79,1)
       const reach=tilt(t,0,.15)*(1-back)
       const {position:p}=root,bin=post.bin
       const level=(bin.bottom-p.z)/units(1)
       const distance=Math.hypot(bin.x-p.x,bin.y-p.y)/units(1)
       const x=-.19-.112*back
       const y=-.148-(Math.sqrt(distance*distance-.19*.19)-.32)*reach
       const z=level+1.107-.185*tilt(t,.15,.24)+.486*raise-.451*down
       body.rotation.set(.065+reach*(.392-.245*raise),0,.044*reach)
       head.rotation.set(.154+.231*reach,0,-.166)
       g.position.copy(grip(0,x,y,z)).multiply(scale)
       g.scale.multiplyScalar(.49)
       g.visible=post.open>.86&&t>=.24
       return
     }
     const bag=grip(0,-.301,-.197,h+.091+.044*lift)
     g.position.copy(bag).multiply(scale)
     if(sorting){
       item.position.copy(grip(1,.149-.121*lift,-.326,h+.194+.103*lift))
       item.position.sub(target.copy(g.position).divide(scale))
       item.rotation.y=lift*1.14-.54
     }
     head.rotation.x=.23
     head.rotation.z=sorting?.14-.26*lift:-.163
   }else{
     head.rotation.set(-.03,-.162,.087)
     head.updateMatrix();body.updateMatrix()
     const ear=target.set(-.218,-.014,-.068).applyMatrix4(head.matrix).applyMatrix4(body.matrix)
     g.position.copy(hand(0,ear.x,ear.y,ear.z))
     g.position.x+=.018*scale.x
     g.rotation.copy(head.rotation)
   }
 }
 return {create,animate}
}
