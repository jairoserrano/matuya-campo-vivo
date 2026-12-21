// Existencias de la plaza. Los negocios familiares tienen otra caja y otro
// inventario (campo/empresas.py). Nunca se les asignan estos productos.
import * as T from 'three'
import {random} from './plantas.js'
import {texture} from './superficies.js'
import {crops,supply} from './existencias.js'
import {serves} from './paso-libre.js'

export {crops}
const goods=Object.keys(crops)

// Disponibilidad para ilustrar una ración en los turnos de comidas según
// campo/ritmos.py. No implica que alguien haya comprado ni descuenta nada.
export function ingredients(w){
 return supply(w)==='ready'
}

// Cada índice visible es una muestra de exposición. Una caja por cada
// tramo de 5 kg, hasta llenar el espacio disponible. El panel de mercado
// conserva el peso exacto y es el que debe usarse para hacer cuentas.
function level(stock,k){
 const kg=stock?.[k]
 if(!Number.isFinite(kg))return -1
 return kg>.00001?Math.ceil(kg/5):0
}

// Un solo atlas, con el lado largo de la mazorca orientado en la V.
// El relieve de los granos se insinúa sobre la superficie del saco.
function skins(){
 const rng=random(1557)
 return texture(512,256,g=>{
   g.fillStyle='#fffbf3';g.fillRect(0,0,512,256)
   function patch(i,paint){
     g.save();g.translate((i%4)*128,Math.floor(i/4)*128)
     g.beginPath();g.rect(0,0,128,128);g.clip()
     paint()
     g.restore()
   }
   for(const rice of [false,true])patch(rice?1:0,()=>{
     g.fillStyle='#976853';g.fillRect(0,0,128,128)
     const pitch=rice?2.4:4
     for(let x=0;x<=130;x+=pitch)for(let y=0;y<=130;y+=pitch){
       const w=rice?2.8:4.3,h=rice?1.1:2.3
       g.save()
       g.translate(x+pitch*(rng()-.5),y+pitch*(rng()-.5));g.rotate(rng()*Math.PI)
       g.fillStyle=rng()<.32?'#f3d2b6':'#fff8eb'
       g.beginPath();g.ellipse(0,0,w,h,0,0,Math.PI*2);g.fill()
       g.fillStyle='#bd9073';g.fillRect(-w*.55,h*.41,w,h*.4)
       g.restore()
     }
   })
   patch(2,()=>{
     for(let i=0;i<128;i+=3){
       g.fillStyle='#8e714734';g.fillRect(i,0,1,128);g.fillRect(0,i,128,1)
     }
     g.fillStyle='#346356b5'
     for(const y of [31,41])g.fillRect(0,y,128,5)
   })
   patch(3,()=>{
     g.fillStyle='#b9793e';g.fillRect(0,0,128,128)
     for(let y=-1;y<128;y+=6)for(let x=-3;x<128;x+=15){
       g.fillStyle=rng()<.32?'#ffdf88':'#fff6cd'
       g.beginPath();g.roundRect(x,y,14,5,2);g.fill()
       g.fillStyle='#fffeee';g.fillRect(x+2,y+.75,7,1.25)
     }
   })
   for(const yam of [false,true])patch(yam?5:4,()=>{
     g.fillStyle=yam?'#76533568':'#6e56365e'
     for(let j=0;j<(yam?800:140);j++)g.fillRect(128*rng(),128*rng(),1+(yam?6:2)*rng(),1.5*rng())
   })
 })
}

// La posición y el color de cada vértice se generan una vez. Al cambiar
// el surtido solo se vuelven a subir los índices de las cajas expuestas.
export function display(trays,crates){
 const points=[],colors=[],faces=[],uv=[]
 const rng=random(65321),ink=new T.Color()
 function vertex(x,y,z,tint,shade,skin,u,v){
   points.push(x,y,z)
   ink.set(tint).multiplyScalar(shade*1.26)
   colors.push(ink.r,ink.g,ink.b)
   uv.push((skin%4+.025+.95*u)/4,1-(Math.floor(skin/4)+.025+.95*v)/2)
 }
 // Anillos unidos por caras. Eje Y para frutos y eje Z para granos.
 function rings(count,sides,vertical,draw){
   let base=points.length/3
   for(let i=0;i<count;i++){
     for(let j=0;j<sides;j++){
       const a=2*Math.PI*j/sides,k=base+j,l=base+(j+1)%sides
       draw(i,Math.cos(a),Math.sin(a))
       if(!i)continue
       if(vertical)faces.push(k-sides,l-sides,k,l-sides,l,k)
       else faces.push(k-sides,k,l-sides,l-sides,k,l)
     }
     base+=sides
   }
 }
 function grain({x,y,z,key}){
   // Saco abierto, borde vuelto y superficie de grano con relieve propio.
   const rice=key==='rice'
   const profile=[[.065,0],[.083,.021],[.081,.067],[.085,.071],[.081,.077],[.071,.073]]
   rings(profile.length,12,true,(i,c,s)=>{
     const [r,h]=profile[i],fold=.002*rng()
     vertex(x+(r+fold)*c,y+1.27*r*s,z+h+fold,i===2?0x936545:0xd6ae74,.82+.24*rng(),2,.5+c*.5,h/.077)
   })
   rings(6,19,true,(i,c,s)=>{
     const r=.074*(1-i/5)
     const color=rice?(rng()<.38?0xecc78b:0xffefbc):(rng()<.7?0x822d26:0xb25031)
     vertex(x+r*c,y+1.27*r*s,z+.068+.03*Math.sin(.3*i)+.003*rng(),color,1.09,
       rice?1:0,.5+c*r/.15,.5+s*r/.15)
   })
 }
 function fruit({x,y,z,key}){
   const yam=key==='yam',corn=key==='corn'
   const columns=yam?3:6,width=.162/columns
   for(let row=0;row<2;row++)for(let j=0;j<columns;j++){
     const u=x-.081+(j+.5)*width,v=y+(row-.5)*.107
     const length=(yam?.098:corn?.082:.1)*(.91+.085*rng())
     const radius=(yam?.022:.011)*(.89+.08*rng())
     const skin=yam?0x9f643e:corn?0xf1b635:rng()<.32?0xddbd3a:0x819833
     const bend=yam?.003:corn?.001:.013
     const shade=.82+.21*rng()
     for(let tier=0;tier<(yam?1:2);tier++){
       if(tier&&j===columns-1)continue
       const center=u+tier*width/2,base=z+radius*(.92+tier*1.4)
       rings(6,5,false,(i,c,s)=>{
         const h=i/5,r=radius*(i===0||i===5?0:1)*(1-h*.23)*(yam?.8+.31*rng():1)
         const color=yam?(i===5?0xe0ba87:skin):corn?(i<=1?0x91a642:skin):(i===5?0x5a4c16:skin)
         vertex(center+r*c,v+(h-.5)*length,base+r*s+bend*(2*h-1)**2,
           color,shade*(corn?(.82+.32*rng()):1),yam?5:corn?3:4,.5+.5*c,h)
       })
     }
   }
 }
 function cover({x,y,z}){
   // Los archivos sin inventario muestran un lienzo en vez de sugerir
   // una venta disponible o el agotamiento de un alimento desconocido.
   const base=points.length/3
   for(let i=0;i<=8;i++){
     for(const k of [-1,1])vertex(x+(i-4)*.022,y+k*.124,z+.018+(i%2)*.004,
       i===1||i===7?0x518071:0xe0c797,1,2,i/8,(k+1)*.5)
     const a=base+i*2
     if(i)faces.push(a-2,a,a+1,a-2,a+1,a-1)
   }
 }
 const ranks={}
 const slices=trays.map(tray=>{
   const {key}=tray
   const rank=ranks[key]=(ranks[key]||0)+1
   const start=faces.length
   if(key==='rice'||key==='beans')grain(tray)
   else fruit(tray)
   const end=faces.length
   cover(tray)
   return {key,rank,start,end,cover:faces.length,first:tray.first}
 })
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 geo.setIndex(faces)
 geo.computeVertexNormals()
 points.length=colors.length=faces.length=uv.length=0
 const original=geo.index.array.slice()
 const index=geo.index.setUsage(T.DynamicDrawUsage)
 const mesh=new T.InstancedMesh(geo,new T.MeshStandardMaterial({map:skins(),vertexColors:true,roughness:.89}),1)
 mesh.name='Surtido del mercado'
 mesh.setColorAt(0,new T.Color(0xffffff))
 mesh.computeBoundingSphere()
 mesh.userData.detail=true
 // Se mantiene dentro del recorte de detalles de escala.js. Los productos
 // y los lienzos de las tres casetas comparten una sola llamada de dibujo.
 const levels={}
 let baking=false
 function update(w){
   const stock=w.lab?.flags?.commerce?w.shop?.stock:null
   const active=!!w.night?.places?.some(p=>p.key==='horno'&&serves(p))
   let changed=baking!==active
   if(changed){
     baking=active
     crates.setDrawRange(0,baking?0:crates.index.count)
   }
   for(const k of goods){
     const value=Math.min(ranks[k],level(stock,k))
     if(levels[k]===value)continue
     levels[k]=value;changed=true
   }
   if(!changed)return
   let cursor=0
   for(const part of slices){
     // Retirar también los lienzos de los archivos sin cantidades.
     if(baking&&part.first)continue
     const count=levels[part.key]
     if(count>=0&&count<part.rank)continue
     const start=count<0?part.end:part.start,end=count<0?part.cover:part.end
     index.array.set(original.subarray(start,end),cursor)
     cursor+=end-start
   }
   geo.setDrawRange(0,cursor)
   index.clearUpdateRanges()
   if(cursor){
     index.addUpdateRange(0,cursor)
     index.needsUpdate=true
   }
 }
 mesh.userData.updateMarket=update
 // En el paseo corto no hay turno ni inventario. No superponer los frutos
 // y sus lienzos durante el primer cuadro ni en un archivo incompleto.
 update({})
 return {mesh,update}
}
