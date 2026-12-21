import {counter} from './paso-libre.js'
import {supply} from './existencias.js'
import {units} from './medidas.js'

// Las manos y las miradas consultan los mismos anclajes que la geometría.
// El eje local Y crece hacia el fondo del primer toldo.
const stand=counter({key:'horno'})
// Coordenadas del suelo de la cámara, en el plano del umbral. La pala
// dispone de 85,76 cm antes del primer tizón, incluso con el horno frío.
export const bakeryMouth=Object.freeze({x:-7.998,y:8.944,z:.470,depth:.268,halfWidth:.115})
const mouth={x:bakeryMouth.x-stand.x,y:bakeryMouth.y-stand.y},edge={x:.29,y:.12,z:.552}
export const bakeryTargets={
 oven:{x:bakeryMouth.x,y:bakeryMouth.y,z:.568},
 trays:{x:stand.x+edge.x,y:stand.y+edge.y,z:edge.z},
 // Tablas en el costado occidental del mismo mueble, sobre la tapa
 // z=.399. El borde queda dentro de la huella sólida del puesto.
 board:{x:-8.428,y:9.182,z:.405,depth:.208,width:.295},
 rack:{x:-8.428,y:9.567,z:.405,depth:.208,width:.295}
}
const embers=mouth.y+bakeryMouth.depth
const trays=[edge.x-.132,edge.x+.132],slope=.136
function tray(x,y,h=0){
 return [x,edge.y+y*Math.cos(slope)-h*Math.sin(slope),edge.z+y*Math.sin(slope)+h*Math.cos(slope)]
}

// Ocho paños de 128 px. La cara de la bóveda tiene dovelas individuales.
// Las juntas del cañón, que se ven de lado, se resuelven en el atlas.
function surfaces(texture){
 return texture(512,256,g=>{
   let n=6331
   function rand(){return (n=Math.imul(n,1664525)+1013904223>>>0)/4294967296}
   function patch(i,base,draw){
     g.save();g.translate(i%4*128,i<4?0:128)
     g.beginPath();g.rect(0,0,128,128);g.clip()
     g.fillStyle=base;g.fillRect(0,0,128,128)
     draw?.()
     for(let j=0;j<(i===6?0:1700);j++){
       g.fillStyle=j%2?'#60230628':'#fffad925'
       g.fillRect(rand()*128,rand()*128,1.5+rand(),1.3)
     }
     g.restore()
   }
   patch(0,'#e6a271',()=>{
     g.lineWidth=6
     g.strokeStyle='#ffcf98';g.strokeRect(2,2,124,124)
     g.strokeStyle='#b36245';g.strokeRect(0,0,133,133)
   })
   function bricks(cols,rows,palette){
     const w=128/cols,h=128/rows
     for(let j=0;j<rows;j++)for(let i=-1;i<cols;i++){
       g.fillStyle=palette[Math.floor(rand()*palette.length)]
       g.fillRect(i*w+(j%2)*w*.5,h*j,w-1.1,h-1.15)
     }
   }
   patch(1,'#c79b80',()=>bricks(5,12,['#ad563c','#bb6544','#c37351','#a95438','#c56a48']))
   patch(2,'#fff5d8',()=>{
     g.strokeStyle='#c9ad83';g.lineWidth=5;g.strokeRect(1,1,126,126)
     g.translate(64,64)
     for(let j=0;j<4;j++){
       g.fillStyle='#11615c';g.beginPath();g.arc(-64,-64,41,0,Math.PI/2);g.lineTo(-64,-64);g.fill()
       g.fillStyle='#22716a';g.beginPath();g.ellipse(0,-33,12,24,0,0,Math.PI*2);g.fill()
       g.fillStyle='#ce8343';g.beginPath();g.ellipse(28,-28,7,13,.785,0,Math.PI*2);g.fill()
       g.rotate(Math.PI/2)
     }
     g.fillRect(-7,-7,14,14)
     g.translate(-64,-64)
   })
   patch(3,'#fff5db',()=>{g.lineWidth=6;g.strokeStyle='#ccb897';g.strokeRect(2,2,124,124)})
   patch(4,'#2b1e1d',()=>bricks(3,8,['#4a3431','#513733','#46302b','#523b37']))
   patch(5,'#bd8147',()=>{
     for(let i=0;i<42;i++){
       g.fillStyle=i%2?'#dda05a':'#98633c'
       g.fillRect(rand()*128,rand()*128,1.5,23+rand()*70)
     }
   })
   patch(6,'#110d10',()=>{
     const glow=g.createRadialGradient(64,118,9,64,118,92)
     glow.addColorStop(0,'#ff8b29');glow.addColorStop(.54,'#aa2913');glow.addColorStop(1,'#130d10')
     g.fillStyle=glow;g.fillRect(0,0,128,128)
     for(let i=0;i<144;i++){
       g.fillStyle=['#f05418','#ffbd32','#320f01','#612619'][i%4]
       g.beginPath();g.ellipse(rand()*128,109+rand()*20,3+5*rand(),2+2*rand(),rand()-.5,0,Math.PI*2);g.fill()
     }
   })
   patch(7,'#727775',()=>{
     for(let i=0;i<128;i++){
       g.fillStyle=rand()<.5?'#f0eeec77':'#d6d0cb77';g.fillRect(0,i,128,1)
     }
     g.strokeStyle='#454644';g.lineWidth=9;g.strokeRect(2,2,124,124)
   })
 })
}

function oven(T,map,material){
 const pos=[],colors=[],uv=[],faces=[],color=new T.Color()
 function quad(tile,tint,a,b,c,d,project){
   const start=pos.length/3
   pos.push(...a,...b,...c)
   if(d)pos.push(...d)
   color.set(tint)
   const u=tile%4,v=tile<4?1:0
   for(let i=0;i<(d?4:3);i++){
     colors.push(color.r,color.g,color.b)
     const [s,t]=project?project([a,b,c,d][i],i):[i===1||i===2?1:0,i>=2?1:0]
     uv.push((u+.015+.97*s)/4,(v+.015+.97*t)/2)
   }
   faces.push(start,start+1,start+2)
   if(d)faces.push(start,start+2,start+3)
 }
 function wall(tile,tint,x,y,z,w,h){
   quad(tile,tint,[x,y,z],[x+w,y,z],[x+w,y,z+h],[x,y,z+h])
 }
 const {x,y}=mouth,front=y,depth=embers+.003,base=.399,hearth=bakeryMouth.z
 const rise=.551,inner=bakeryMouth.halfWidth,r=.197,ivory=0xffffff
 const back=depth+(r-inner)
 // Una misma hilada cruza el muro y el semicírculo de la trasera.
 // Las dos vertientes se despliegan sobre el cañón en vez de repetir
 // la pared entera en cada segmento de ladrillo.
 const span=(v,end)=>(v-front+.009)/(end-front+.009)
 const rear=([u,,h])=>[(x+r-u)/(2*r),(h-base)/(rise+r-base)]
 const flank=([,v,h])=>[span(v,back),(h-base)/(rise+r-base)]
 const liner=([,v,h])=>[span(v,depth),(h-hearth)/(rise-hearth)*.25]
 // La solera, las jambas y la bóveda llegan hasta el fondo de mampostería.
 // La profundidad útil se mide desde el borde de la solera hasta las brasas.
 for(let i=0;i<6;i++)wall(3,ivory,x-r+i*r/3,front,base,r/3,hearth-base)
 quad(4,ivory,[x-inner,front,hearth],[x+inner,front,hearth],
   [x+inner,depth,hearth],[x-inner,depth,hearth])
 for(const s of [-1,1]){
   const a=x+s*inner,b=x+s*r
   wall(3,0x897258,Math.min(a,b),front+.002,hearth,r-inner,rise-hearth)
   for(let i=0;i<3;i++)
     wall(0,i===1?0xffceab:0xd79775,Math.min(a,b),front,hearth+i*.027,r-inner,.026)
   const y0=s>0?front:back,y1=s>0?back:front
   quad(1,ivory,[b,y0,base],[b,y1,base],[b,y1,rise],[b,y0,rise],flank)
   const v0=s>0?depth:front,v1=s>0?front:depth
   quad(4,ivory,[a,v0,hearth],[a,v1,hearth],[a,v1,rise],[a,v0,rise],liner)
 }
 quad(1,ivory,[x+r,back,base],[x-r,back,base],[x-r,back,rise],[x+r,back,rise],rear)
 const polar=(a,r,y)=>[x+r*Math.cos(a),y,rise+r*Math.sin(a)]
 for(let i=0;i<15;i++){
   const a=i*Math.PI/15,b=(i+1)*Math.PI/15
   const ring=(v,w,ra,rb,tile,c)=>quad(tile,c,polar(v,ra,front),polar(v,rb,front),
     polar(w,rb,front),polar(w,ra,front))
   ring(a,b,inner,r,3,0xb09b80)
   const p=a+.009,q=b-.009,y0=i===7?front-.009:front-.004
   const tint=[0xf7ae89,0xe9a285,0xffd2b5,0xe7b49e][i%4]
   quad(0,tint,polar(p,inner,y0),polar(p,r,y0),polar(q,r,y0),polar(q,inner,y0))
   for(const side of [p,q]){
     const r0=side===p?inner:r,r1=side===p?r:inner
     quad(0,tint,polar(side,r0,front),polar(side,r0,y0),polar(side,r1,y0),polar(side,r1,front))
   }
   quad(1,ivory,polar(a,r,y0),polar(a,r,back),polar(b,r,back),polar(b,r,y0),
     ([,v],j)=>[span(v,back),(i%8+(j>=2?1:0))/(i<8?8:7)])
   quad(4,0x947062,polar(a,inner,y0),polar(b,inner,y0),polar(b,inner,depth),polar(a,inner,depth),
     ([,v],j)=>[span(v,depth),(i+(j===1||j===2?1:0))/15])
   quad(1,ivory,polar(b,r,back),polar(a,r,back),[x,back,rise],null,rear)
 }
 // Terminar el frente y las bandejas en la misma malla que la bóveda.
 // El guardapolvo cubre los dos rótulos de fruta durante el turno.
 for(let i=0;i<14;i++){
   const u=-.546+i*.078
   for(let k=0;k<3;k++)wall(k===1?2:3,ivory,u,.077,.126+k*.078,.078,.078)
 }
 for(let k=0;k<2;k++){
   const z=.399+k*.073
   for(let j=0;j<7;j++){
     wall(k?3:2,ivory,.009+j*.08,.103,z,.08,.073)
     wall(3,ivory,.569-j*.08,.409,z,-.08,.073)
   }
   for(let j=0;j<4;j++)for(const side of [-1,1]){
     const u=.289+side*.28,a=.256+side*(j-2)*.0765,b=a+side*.0765
     quad(3,ivory,[u,a,z],[u,b,z],[u,b,z+.073],[u,a,z+.073])
   }
 }
 // Bandejas metálicas con borde doblado e inclinación de 7,8 grados.
 for(const u of trays){
   const corners=[[u-.118,0],[u+.118,0],[u+.118,.202],[u-.118,.202]]
   const ring=(inset,h)=>corners.map(([x,y])=>tray(x+Math.sign(u-x)*inset,y+(y?-inset:inset),h))
   const outside=ring(0,-.004),rim=ring(0,.011),lip=ring(.004,.011),base=ring(.004,0)
   quad(7,ivory,...base)
   quad(7,0x5e584b,...outside.slice().reverse())
   for(let i=0;i<4;i++){
     const j=(i+1)%4
     for(const [a,b,c] of [[outside,rim,0xcaccc6],[rim,lip,ivory],[lip,base,0xc2bfb4]])
       quad(7,c,a[i],a[j],b[j],b[i])
   }
 }
 // Rodillo torneado. Los mangos comparten eje con el cilindro.
 const pin=[[-.188,.003],[-.183,.009],[-.117,.009],[-.107,.019],
   [.107,.019],[.117,.009],[.183,.009],[.188,.003]]
 function point([u,r],i){
   const a=i*Math.PI/6
   return [.29+u,.37+r*Math.cos(a),.5675+r*Math.sin(a)]
 }
 for(let i=0;i<12;i++)for(let j=1;j<pin.length;j++){
   const a=pin[j-1],b=pin[j]
   quad(5,j===4?0xffffe4:0xb78868,point(a,i),point(a,i+1),point(b,i+1),point(b,i))
 }
 for(const cap of [pin[0],pin[pin.length-1]])for(let i=0;i<12;i++){
   const a=cap[0]<0?i+1:i,b=cap[0]<0?i:i+1
   quad(5,0x986549,point([cap[0],0],0),point(cap,a),point(cap,b))
 }
 // Pala de madera con el hombro estrecho junto al mango.
 const blade=[[-.043,.474],[-.048,.482],[-.048,.57],[-.015,.597],[.015,.597],
   [.048,.57],[.048,.482],[.043,.474]].map(([u,z])=>[-.491+u,.071,z])
 const reverse=blade.map(([x,,z])=>[x,.083,z])
 for(const [shape,back] of [[blade,false],[reverse,true]])for(let j=0;j<3;j++){
   const corners=[shape[j],shape[7-j],shape[6-j],shape[j+1]]
   quad(5,ivory,...(back?corners.reverse():corners))
 }
 for(let i=0;i<8;i++){
   const j=(i+1)%8
   quad(5,0xba906e,blade[i],blade[j],reverse[j],reverse[i])
 }
 const g=new T.BufferGeometry()
 for(const [name,data,size] of [['position',pos,3],['color',colors,3],['uv',uv,2]])
   g.setAttribute(name,new T.Float32BufferAttribute(data,size))
 g.setIndex(faces);g.computeVertexNormals()
 material.map=map;material.vertexColors=true
 const kiln=new T.InstancedMesh(g,material,1)
 kiln.name='Horno y bandejas'
 return kiln
}

// El calor se representa con brasas en el fondo del horno, sin luces
// puntuales ni partículas. El estado procede de la misma señal que el pan.
function coals(T,map){
 const g=new T.PlaneGeometry(.23,.198)
 const uv=g.attributes.uv
 for(let i=0;i<4;i++)uv.setXY(i,(2.02+.96*uv.getX(i))/4,(.02+.96*uv.getY(i))/2)
 const mesh=new T.Mesh(g,new T.MeshBasicMaterial({map}))
 mesh.name='Brasas'
 mesh.rotation.x=Math.PI/2;mesh.position.set(mouth.x,embers,bakeryMouth.z+.099)
 return mesh
}

// Las incisiones cortan la corteza superior. El fondo plano se apoya
// sobre el estante. Se construye una sola malla al abrir la panadería.
let loaf
export function loafGeometry(T,profile){
 if(loaf)return loaf
 const rows=[],sides=8
 for(let j=-8;j<=8;j++){
   const x=j/8,r=Math.pow(1-Math.abs(x)**2.8,.48)
   rows.push([x,r,r])
 }
 const bread=profile(rows,sides),p=bread.attributes.position
 const colors=[],color=new T.Color()
 for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
   const score=z>.1&&Math.abs(x)<.6&&x%.5===0
   p.setXYZ(i,x+.092*y,y,Math.max(-.48,z*(score?.77:1)))
   color.set(score?0xffdf96:z>.4?0xbd5723:z>0?0xe69846:0xbb6d36)
   colors.push(color.r,color.g,color.b)
 }
 // Cada extremo del perfil termina en un solo punto. Conservar solo el
 // triángulo abierto de cada cara de cierre, sin repetir caras de área cero.
 const indices=[]
 for(let i=0;i<bread.index.count;i+=3){
   if(i<sides*6&&i%6===0||i>=bread.index.count-sides*6&&i%6===3)continue
   indices.push(bread.index.getX(i),bread.index.getX(i+1),bread.index.getX(i+2))
 }
 bread.setIndex(indices)
 bread.computeVertexNormals()
 bread.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 loaf=bread
 return loaf
}
function loaves({T,profile,warm}){
 const bread=loafGeometry(T,profile)
 const material=warm()
 material.vertexColors=true
 function rack(name,capacity,finish=material){
   const mesh=new T.InstancedMesh(bread,finish,capacity)
   mesh.name=name
   return mesh
 }
 // Las muestras grandes pertenecen a cortes sin recuento de horno.
 const sample=rack('Muestra de pan',8)
 const m=new T.Matrix4(),rotation=new T.Matrix4(),size=new T.Vector3(.046,.026,.026)
 for(let i=0;i<8;i++){
   const x=trays[i>>2]+(i%2?.055:-.055),y=i%4<2?.055:.146
   m.makeRotationX(slope).multiply(rotation.makeRotationZ(.084*Math.cos(i*2))).scale(size)
   sample.setMatrixAt(i,m.setPosition(...tray(x,y,.48*size.z)))
   sample.setColorAt(i,new T.Color(i%3?0xfff5e1:0xdeba9a))
 }
 // La misma pieza de 13,8 por 8,2 cm viaja en la pala y reposa después
 // en las bandejas. Se ordenan desde el centro hacia los lados.
 size.set(units(.069),units(.041),units(.041))
 const ready=rack('Pan disponible',15)
 for(let i=0;i<ready.count;i++){
   const side=i%2,slot=i>>1
   const x=trays[side]+(side?1:-1)*(slot%4-1.5)*.054,y=slot<4?.05:.126
   m.makeRotationX(slope).multiply(rotation.makeRotationZ(.052*Math.sin(i*3.4))).scale(size)
   ready.setMatrixAt(i,m.setPosition(...tray(x,y,.48*size.z)))
   ready.setColorAt(i,new T.Color(i%3?0xfff1d7:0xf3d8b9))
 }
 // Al descargar sobre la solera, la fila del fondo queda más abierta
 // para separar las piezas. El umbral se conserva libre para la pala.
 const crust=warm()
 crust.vertexColors=true
 const inside=rack('Tanda en el horno',4,crust)
 for(let i=0;i<inside.count;i++){
   const side=i%2?1:-1,u=i<2?.079:.251,v=i<2?.118:.168
   m.makeRotationZ(-side*.058).scale(size)
   inside.setMatrixAt(i,m.setPosition(mouth.x+side*units(u),mouth.y+v,bakeryMouth.z+.48*size.z))
 }
 // Un primer turno con una unidad no debe recortar las siguientes.
 ready.computeBoundingSphere()
 inside.computeBoundingSphere()
 return {sample,ready,inside}
}

const phases=new Set(['empty','preparing','baking','cooling','ready'])
const between=(n,max)=>Number.isInteger(n)&&n>=0&&n<=max

export function bakery(group,box,{T,texture,profile,lettering,warm}){
 const {sample,ready,inside}=loaves({T,profile,warm})
 const light=new T.Color(0xffefd0),toasted=new T.Color(0xe89859)
 const map=surfaces(texture),kiln=oven(T,map,warm()),fire=coals(T,map)
 group.add(kiln,fire,sample,ready,inside)
 box(0x160f0d,mouth.x,embers+.0075,.57,.236,.009,.2)
 box(0x514843,mouth.x,mouth.y-.008,bakeryMouth.z-.003,.396,.016,.006)
 for(const z of [.122,.364])box(0x98572f,0,.091,z,1.097,.035,.016)
 for(const s of [-1,1])box(0x98572f,.546*s,.092,.243,.014,.034,.229)
 box(0xeee4bf,.289,.253,.543,.571,.315,.011)
 for(const x of trays)box(0x594639,x,.311,.5615,.208,.014,.026)
 const {board,rack}=bakeryTargets
 for(const surf of [board,rack]){
   const u=surf.x-stand.x+surf.depth/2,v=surf.y-stand.y
   box(surf===board?0xe9be83:0xb8ada4,u,v,surf.z-.003,surf.depth,surf.width,.006)
   for(const s of [-1,1])box(0x8c552e,u,v+s*surf.width*.5,surf.z-.002,surf.depth,.005,.008)
 }
 // Pala suspendida junto al ladrillo.
 box(0x684738,-.491,.128,.574,.032,.026,.35)
 box(0x58351f,-.478,.102,.736,.173,.031,.027)
 box(0xbf8152,-.491,.079,.666,.017,.015,.158)
 box(0x413330,-.491,.078,.736,.011,.033,.011)
 // La placa cuelga del travesaño. La guirnalda pasa por encima.
 for(const s of [-1,1])box(0x422918,s*.286,.068,.961,.014,.112,.128)
 box(0x603821,0,.029,.832,.729,.034,.17)
 const sign=lettering('Panadería','#562d20')
 sign.name='Panadería'
 sign.position.set(0,.011,.832);sign.scale.setScalar(.947)
 group.add(sign)
 function notice(text){
   const plate=lettering(text,'#165048')
   plate.name=text;plate.scale.setScalar(.565)
   plate.position.set(.29,.101,.469)
   group.add(plate)
   return plate
 }
 const empty=notice('Sin insumos'),unknown=notice('Sin datos')
 group.userData.serve=(available,w)=>{
   const batch=w.night?.places?.find(site=>site.key==='horno')?.service?.oven
   // Los cortes antiguos solo conocen la disponibilidad de una ración.
   // Una vez recibido un recuento, ni los demás cultivos ni el stock
   // de harina sustituyen el saldo de pan frío después de las ventas.
   const legacy=batch==null
   const valid=!legacy&&phases.has(batch.phase)&&between(batch.ready,15)&&
     between(batch.count,4)&&between(batch.elapsed,20)
   const baking=valid&&batch.phase==='baking'&&batch.count>0
   sample.visible=legacy&&available
   ready.count=valid?batch.ready:0
   ready.visible=ready.count>0
   fire.visible=sample.visible||baking
   inside.count=baking&&batch.elapsed>=6&&batch.elapsed<=15?batch.count:0
   inside.visible=inside.count>0
   if(inside.visible)inside.material.color.lerpColors(light,toasted,(batch.elapsed-6)/9)
   const state=legacy&&!available?supply(w):null
   empty.visible=legacy?state==='empty':valid&&batch.phase==='empty'&&!batch.ready&&!batch.count&&batch.flour===0
   unknown.visible=legacy?state==='unknown':!valid
 }
}
