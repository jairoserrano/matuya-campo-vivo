// Fondo escénico exterior y restos de tala dentro del anillo accesible.
// Solo los claros activos aportan obstáculos de paso. Los vértices del primer anillo coinciden con el borde real.
// Alrededor del pueblo hay selva tropical densa; la única salida es la
// carretera del oeste (y = 0), la misma por la que entran los camiones.
import * as T from 'three'
import {random} from './plantas.js'
import {roads} from './medidas.js'
import {timberLayout} from './claros.js'
import {sectors} from './escala.js'
import {riverSection} from './ribera.js'
import {crown as canopy,palmCrown,forestStem,sawnLog,understory,forestFloor} from './arbolado.js'
const smooth=T.MathUtils.smoothstep
const C=hex=>new T.Color(hex)

export function horizon(scene,land,physics,floor){
 const {ground,channel}=land
 const {width,height,widthSegments:nx,heightSegments:ny}=ground.geometry.parameters
 const rx=width/2,ry=height/2,ring=land.edge??rx-6
 // El primer tramo prolonga exactamente la salida del oeste. La curva
 // empieza al otro lado del límite del mundo y queda fuera de toda ruta.
 function bend(x){
   const t=Math.max(0,-x-rx-3)
   return smooth(t,0,24)*(3.2*Math.sin(t*.091)+.11*t)
 }
 function lane(x,y){
   if(x>=0)return 0
   const d=Math.max(0,-x-rx)
   return 1-smooth(Math.abs(y-bend(x)),1.7+.032*d,8+.49*d)
 }
 const rng=random(1472),outer=new T.Group()
 scene.add(outer)
 const green=C(0x729047),ridge=C(0x346141),haze=C(0x598775)
 function stream(x){
   const u=Math.max(0,Math.abs(x)-rx)
   return channel(x)+smooth(u,0,22)*(3.6*Math.sin(x*.097)+2.5*Math.sin(x*.18))
 }
 function elevation(x,y){
   const d=Math.max(Math.abs(x)-rx,Math.abs(y)-ry,0)
   const rough=Math.sin(.38*x)+Math.cos(.47*y)+Math.sin(.2*(x+y))
   const wave=.5+.21*Math.cos(.033*x-.045*y)+.15*Math.sin(.09*y+.075*x)+.063*Math.cos(.26*x+.31*y)+.027*Math.sin(y*.93+x*.54)
   const slope=smooth(d,0,26)
   const mountain=smooth(d,30,164)
   const hill=(3.4+rough)*(.062+.19*slope)+wave*(2.75*slope+16*mountain)+mountain*2.8
   const bank=2.95+Math.min(22,d*.38)
   const valley=smooth(Math.abs(y-stream(x)),bank,bank+5+slope*3)
   return -.13+(.045+hill*(1-lane(x,y)))*valley
 }
 const vertices=[],shades=[],indices=[],uv=[]
 // Conservar el relieve de los bordes. El interior es una planicie.
 const fringe=Math.max(12,Math.ceil((rx-ring)*nx/width)+4)
 const samples=n=>Array.from({length:n+1},(_,i)=>i).filter(i=>i<fringe||i>n-fringe||i%4===0||Math.abs(i-n/2)<7)
 const xs=samples(nx),ys=samples(ny),cells=[]
 for(let j=1;j<ys.length;j++)for(let i=1;i<xs.length;i++){
   const a=ys[j-1]*(nx+1),b=ys[j]*(nx+1)
   const u=xs[i-1],v=xs[i]
   cells.push(a+u,b+u,a+v,b+u,b+v,a+v)
 }
 ground.geometry.setIndex(cells)
 const p=ground.geometry.attributes.position
 const edge=ground.geometry.attributes.color
 const rings=[0,1.1,2.6,4.4,6.5,9,12,16,21,28,37,49,65,85,112,150,220,320]
 const offsets=[]
 for(let side=0;side<4;side++){
   offsets.push(vertices.length/3)
   const samples=side<2?xs:ys
   const sign=side%2?1:-1
   let prev
   for(const d of rings){
     const start=vertices.length/3
     for(let j=0;j<samples.length;j++){
       const i=samples[j]
       const k=side<2?(sign>0?i:i+ny*(nx+1)):i*(nx+1)+(sign>0?nx:0)
       const x=p.getX(k)*(1+d/rx),y=p.getY(k)*(1+d/ry)
       const z=d?elevation(x,y):p.getZ(k)
       const tone=d?green.clone().lerp(ridge,smooth(d,1,25)).lerp(haze,smooth(d,28,105)):
         new T.Color().fromBufferAttribute(edge,k)
       if(d)tone.multiplyScalar(.86+rng()*.19+.06*Math.sin(x*.58)+.07*Math.cos(y*.54))
       vertices.push(x,y,z);shades.push(tone.r,tone.g,tone.b)
       // Compartir el césped y su luz a ambos lados del límite. Las
       // sombras de viviendas y parcelas quedan dentro de la vereda.
       const fold=Math.min(1.38,d)
       uv.push(.5+p.getX(k)*(1-fold/rx)/width,.5+p.getY(k)*(1-fold/ry)/height)
       if(!d||!i)continue
       const a=prev+j,b=start+j
       if(sign>0)indices.push(a-1,a,b,a-1,b,b-1)
       else indices.push(a-1,b,a,a-1,b-1,b)
     }
     prev=start
   }
 }
 const geometry=new T.BufferGeometry()
 geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
 geometry.setAttribute('color',new T.Float32BufferAttribute(shades,3))
 geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 geometry.setIndex(indices);geometry.computeVertexNormals()
 const hills=new T.Mesh(geometry,ground.material)
 hills.receiveShadow=true;outer.add(hills)
 // Continuación decorativa del río hasta el horizonte de la cámara.
 const water=land.paths?.[0]?.material||new T.MeshLambertMaterial({vertexColors:true})
 for(const start of [-rx-155,rx]){
   const channel=new T.Mesh(riverSection(stream,rx,start,start+155,168),water)
   channel.receiveShadow=true;outer.add(channel)
 }
 // Carretera de salida al oeste, sobre el corte llano, hasta el horizonte.
 const track=[],cut=[],dirt=[]
 const widthProfile=[-1,-.77,-.46,0,.46,.77,1]
 const tones=[0x998056,0xb99e73,0xd6b985,0xc0a273].map(C)
 for(let i=0;i<=170;i++){
   const x=-rx-i*2,w=roads.rural/2,y=bend(x),n=widthProfile.length
   for(let j=0;j<n;j++){
     const k=i*n+j,t=widthProfile[j]
     track.push(x,y+w*t,-.062+(i?.004:0))
     const c=tones[Math.min(j,n-1-j)]
     const s=.94+.08*Math.sin(i*1.62+j*.79)
     dirt.push(c.r*s,c.g*s,c.b*s)
     if(i&&j)cut.push(k-n-1,k-n,k-1,k-n,k,k-1)
   }
 }
 const road=new T.BufferGeometry()
 road.setAttribute('position',new T.Float32BufferAttribute(track,3))
 road.setAttribute('color',new T.Float32BufferAttribute(dirt,3))
 road.setIndex(cut);road.computeVertexNormals()
 const asphalt=new T.Mesh(road,new T.MeshStandardMaterial({vertexColors:true,roughness:.84}))
 asphalt.receiveShadow=true;outer.add(asphalt)
 // Compartir el acabado de tierra y lluvia con los caminos de la vereda.
 land.paths?.push(asphalt)

 // En las laderas lejanas la interpolación del terreno difiere del valor
 // continuo de elevation. Hallar el triángulo renderizado una sola vez al
 // colocar cada raíz exterior. El centro y el terreno jugable siguen igual.
 function hillZ(x,y){
   const dx=Math.abs(x)-rx,dy=Math.abs(y)-ry,d=Math.max(dx,dy)
   const side=dx>dy?(x<0?2:3):(y<0?0:1)
   const horizontal=side<2,axis=horizontal?rx:ry,arr=horizontal?xs:ys
   const u=horizontal?nx*.5*(1+x/(rx+d)):ny*.5*(1-y/(ry+d))
   const j=Math.max(1,arr.findIndex(k=>k>=Math.min(u,arr.at(-1))))
   const ring=rings.findIndex(r=>r>=d)
   const a=offsets[side]+(ring-1)*arr.length+j-1,b=a+arr.length
   const z=k=>vertices[3*k+2]
   const lo=rings[ring-1],hi=rings[ring]
   const t=(d-lo)/(hi-lo),s=(u-arr[j-1])*(axis+d)/(arr[j]-arr[j-1])
   // La diagonal une el vértice izquierdo del anillo interior con el
   // derecho del exterior. Cada anillo tiene su propia longitud de arista.
   const before=Math.max(0,s-t*(axis+hi))/(axis+lo)
   const after=Math.min(t,s/(axis+hi))
   return z(a)*(1-t-before)+z(a+1)*before+z(b)*(t-after)+z(b+1)*after
 }
 // Altura del suelo: dentro del terreno real se toma del vértice más cercano.
 function floorZ(x,y){
   if(Math.abs(x)>rx||Math.abs(y)>ry)return elevation(x,y)
   const i=Math.round((x+rx)/width*nx),j=Math.round((ry-y)/height*ny)
   return p.getZ(j*(nx+1)+i)
 }
 // Selva tropical: sotobosque, dosel cerrado, árboles emergentes y palmas.
 // Empieza justo después del último camino de fincas y no deja claros.
 const leaves=[],stems=[],palms=[],fronds=[],stands=[],behind=[]
 const palette=[0x335e37,0x45673d,0x537b42,0x708545,0x265338,0x679448,0x356a4b,0x4d692d]
 const matrix=new T.Matrix4(),scale=new T.Vector3()
 function crown(x,y,z,r,hex,depth){
   matrix.makeRotationZ(rng()*6.28).scale(scale.set(r,r*(.79+rng()*.3),r*depth*(.92+rng()*.4))).setPosition(x,y,z)
   leaves.push([matrix.clone(),C(hex).multiplyScalar(.7+.45*rng())])
 }
 function trunk(x,y,z,h,r,batch=stems){
   const base=Math.abs(x)>rx||Math.abs(y)>ry?hillZ(x,y)-.05:z
   const length=Math.max(.12,z+h-base)
   matrix.makeRotationX(Math.PI/2).scale(scale.set(r,length,r)).setPosition(x,y,base+length/2)
   batch.push(matrix.clone())
 }
 function palm(x,y,z){
   const h=3+rng()*1.8
   trunk(x,y,z,h,.11,palms)
   matrix.makeRotationZ(rng()*6.28).scale(scale.set(1.5+rng()*.4,1.5+rng()*.4,.34)).setPosition(x,y,z+h)
   fronds.push([matrix.clone(),C(0x679344).multiplyScalar(.75+.4*rng())])
 }
 const herbs=[],patches=[]
 const bed=(x,y)=>Math.abs(x)>rx||Math.abs(y)>ry?hillZ(x,y):floor?floor.height(x,y)-.002:floorZ(x,y)
 function patch(x,y,z,a,b,yaw){
   const c=Math.cos(yaw),s=Math.sin(yaw)
   const da=bed(x+c*a,y+s*a)-z,db=bed(x-s*b,y+c*b)-z
   // Evitar proyectar una mancha en el aire al borde de un desnivel.
   if(Math.abs(bed(x-c*a,y-s*a)-z+da)>.026||Math.abs(bed(x+s*b,y-c*b)-z+db)>.026)return
   patches.push(new T.Matrix4().set(
     c*a,-s*b,0,x, s*a,c*b,0,y, da,db,b,z+.002, 0,0,0,1))
 }
 function herbsAt(x,y,r,active){
   const shade=random(Math.round(x*8129)^Math.round(y*4096))
   const n=active?3:2+Math.floor(2.35*shade())
   for(let j=0;j<n;j++){
     const a=shade()*6.28,d=r+.047+shade()*(active?.14:1.27)
     const u=x+d*Math.cos(a),v=y+d*Math.sin(a)
     if(Math.max(Math.abs(u),Math.abs(v))<ring+1.1)continue
     if(u<0&&Math.abs(v-bend(u))<1.56||Math.abs(v-stream(u))<2.38)continue
     if(land.felled?.(u,v)||land.passage?.(u,v))continue
     if(!active&&land.lots?.some(l=>Math.abs(u-l.x)<3.58&&Math.abs(v-l.y)<3.58))continue
     const h=active?.09+.14*shade():.24+.57*shade()
     const span=h*(.91+.33*shade())
     matrix.makeRotationZ(a).scale(scale.set(span,span,h)).setPosition(u,v,bed(u,v)-h*.23)
     herbs.push([matrix.clone(),C(shade()<.23?0x89894c:0x537743).multiplyScalar(.53+shade()*.46)])
   }
 }
 const inner=ring+1.5-rx
 // Al crecer el borde hay más fondo y más largo que cubrir: el monte conserva su espesura.
 const count=Math.round(3400*(52-inner)/56.5*rx/(ring+6))
 for(let i=0;i<count;i++){
   const side=i%4,d=inner+Math.pow(rng(),1.45)*(52-inner),sign=i%2?1:-1
   const x=side<2?(rng()-.5)*(width+2*Math.max(d,0)):sign*(rx+d)
   const y=side<2?sign*(ry+d):(rng()-.5)*(height+2*Math.max(d,0))
   if(Math.max(Math.abs(x),Math.abs(y))<ring+1.5)continue
   if(Math.abs(y-stream(x))<3.1)continue
   const near=d<18,kind=rng()
   const size=(kind<.3?.8+rng()*.5:1.5+rng()**2*1.4)*(1+Math.max(d,0)*.03)
   const s=d<6?size*.72:size
   // Las copas no tapan la carretera: se deja libre su ancho más la copa.
   const reach=near&&kind<.12?1.9:near&&kind>.9?3.3:s*1.35
   if(x<-ring+1&&Math.abs(y-bend(x))<1.56+reach)continue
   if(land.felled?.(x,y)||land.passage?.(x,y))continue
   // Las copas vecinas no se meten sobre un lote ya tumbado.
   if((land.lots||[]).some(l=>l.cut>.99&&Math.abs(x-l.x)<2.8+s*.9&&Math.abs(y-l.y)<2.8+s*.9))continue
   const lot=Math.max(Math.abs(x),Math.abs(y))<=rx&&
     land.lots?.find(l=>Math.abs(x-l.x)<=2.8&&Math.abs(y-l.y)<=2.8)
   if(lot?.home&&lot.stage==='abierto')continue
   const base=floor&&Math.abs(x)<=rx&&Math.abs(y)<=ry?floor.height(x,y)-.002:floorZ(x,y)
   const radius=kind<.12?.11:kind>.9?.17:.082
   if(lot){
     stands.push({x,y,radius})
     if(lot.home)physics?.solid('Árbol',x,y,radius,radius,base,base+1.64,0,true)
   }
   if(d<5)patch(x,y,bed(x,y),radius*4.72,radius*3.73,x-y)
   if(d<10)herbsAt(x,y,radius,!!lot)
   if(near&&kind<.12){palm(x,y,base);continue}
   const z=base+s*(kind<.3?.63:1.15)+(lot?.home?.67:0)
   const color=palette[Math.floor(rng()*palette.length)]
   const depth=.83+.15*Math.sin(x*1.6-y*.87)
   crown(x,y,z,s,color,depth)
   if(near){
     if(kind<=.9)trunk(x,y,base-.09,z-base+.18,.082)
     crown(x+s*.48,y-s*.51,z-s*.24,s*.64,color,depth)
     crown(x-s*.2,y+s*.24,z+s*.76,s*.66,color,depth*.92)
     if(kind>.9){
       // Emergente: tronco alto y copa ancha por encima del dosel.
       const h=4.6+rng()*2.2
       trunk(x,y,base,h,.17)
       crown(x,y,base+h+.6,(lot?.home?1.48:2.4)+rng()*.8,palette[2],.61)
     }
   }else if(kind>=.3)trunk(x,y,base,z-base,s*.064,behind)
 }
 // Los cortes claros comparten material con la corteza. Las
 // orientaciones de las trozas y de los sólidos proceden del mismo registro.
 const logs=[]
 const occupied=(x,y)=>physics?.blocked(x,y)||stands.some(s=>Math.hypot(s.x-x,s.y-y)<s.radius+.16)
 for(const lot of land.lots||[]){
   for(const {x,y,yaw,radius,length,tx,ty,high,stump} of timberLayout(lot,channel,occupied)){
     const z=floor?floor.height(x,y)-.002:floorZ(x,y)
     const base=floor?floor.height(tx,ty)-.002:floorZ(tx,ty)
     matrix.makeRotationZ(yaw-Math.PI/2).scale(scale.set(radius,length,radius)).setPosition(x,y,z+radius)
     logs.push(matrix.clone())
     matrix.makeRotationX(Math.PI/2).scale(scale.set(stump,high,stump)).setPosition(tx,ty,base+high/2)
     logs.push(matrix.clone())
     patch(x,y,z,length*.74,radius*2.7,yaw)
     patch(tx,ty,base,stump*3.56,stump*3.27,tx+ty)
     if(lot.home){
       physics?.solid('Troza',x,y,length/2,radius,z,z+2*radius,yaw)
       physics?.solid('Tocón',tx,ty,stump,stump,base,base+high,0,true)
     }
   }
 }
 const bark=new T.MeshLambertMaterial({vertexColors:true})
 const greenwood=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true,alphaTest:.34})
 const soil=new T.MeshLambertMaterial({vertexColors:true,transparent:true,depthWrite:false,
   polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
 land.forest=[]
 land.grove={leaves:greenwood,bark}
 function batch(name,poses,shape,material,near=null,tinted=false){
   if(!poses.length)return
   const mesh=new T.InstancedMesh(shape,material,poses.length)
   poses.forEach((pose,i)=>{
     mesh.setMatrixAt(i,tinted?pose[0]:pose)
     if(tinted)mesh.setColorAt(i,pose[1])
   })
   mesh.name=name
   mesh.castShadow=material!==soil&&poses!==herbs
   mesh.receiveShadow=true
   mesh.userData.forest=true
   outer.add(mesh)
   const draw=sectors(mesh,near)
   if(poses!==patches&&poses!==herbs&&poses!==behind)land.forest.push(draw)
   else{
     // A escala regional las manchas y las matas bajo las copas ocupan
     // unos píxeles. Conservar las siluetas y la tala en cualquier zoom.
     let visible=false
     land.forest.push((frustum,x,y,moved,view)=>{
       draw(frustum,x,y,moved,view)
       visible=!!frustum||view.pixels()>(visible?8:10)
       if(!visible)mesh.visible=false
     })
   }
 }
 batch('Tala y secado',logs,sawnLog(),bark)
 batch('Dosel',leaves,canopy(0),greenwood,canopy(2),true)
 batch('Fustes',stems,forestStem(false),bark,forestStem(true))
 batch('Fondo del monte',behind,forestStem(false,false,true),bark)
 batch('Estípites',palms,forestStem(false,true),bark,forestStem(true,true))
 batch('Frondas',fronds,palmCrown(false),greenwood,palmCrown(true),true)
 batch('Sotobosque',herbs,understory(false),greenwood,understory(true),true)
 batch('Hojarasca',patches,forestFloor(false),soil,forestFloor(true))
 return outer
}
