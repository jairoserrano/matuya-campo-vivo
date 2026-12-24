import {fountainSpace} from './surtidores.js'
import {buildNow} from './arranque.js'
import {finishId as surface} from './materiales.js'
import {lamppost,marketStalls,parkBench,sportsGround,ruralYard} from './plaza.js'
import {parkBenches,schoolBenches} from './asientos.js'
import {bouquet,flowerBed} from './jardines.js'
import {carpentry,dwellingStyle} from './carpinteria.js'
import {civicBuildings} from './equipamientos.js'
import {flagSites,flagCloth} from './astas.js'
import {paving,civicFloor,warehouseFloor} from './accesos.js'
import {roads,doorSize} from './medidas.js'
import {collisionWorld} from './colisiones.js'
import * as T from 'three'
import {random} from './plantas.js'
import {trunk,crown,spray} from './arbolado.js'
import {bank,course,riverSection,riverMaterial,rushes} from './ribera.js'

// Coordenadas visuales locales. La posición de las parcelas sigue viniendo de Matuya.
export const places=[
 {id:'market',name:'Mercado',x:-6,y:10.9,z:2.5,color:'#f2ad52'},
 {id:'government',name:'Alcaldía',x:1.5,y:11.4,z:3.3,color:'#a4c8fa'},
 {id:'network',name:'Casa comunal',x:9.3,y:10.5,z:2.4,color:'#c5db80'},
 {id:'loma',name:'La Loma',x:-15.4,y:1.9,z:2.4,color:'#5bddd7',group:0},
 {id:'vega',name:'La Vega',x:15.3,y:1.9,z:2.4,color:'#e7a4f6',group:1},
 {id:'clinic',name:'Puesto de salud',x:-16,y:11,z:2.5,color:'#77e5ce',life:true},
 {id:'school',name:'Escuela',x:17,y:11,z:2.6,color:'#f7cd64',life:true},
 {id:'sport',name:'Cancha',x:-13,y:-16,z:.8,color:'#abdb68',life:true},
 {id:'faith',name:'Templo',x:-6,y:-16,z:3.1,color:'#e7d8ff',life:true}
]
const river=x=>-10.5+1.3*Math.sin(x*.26)+.62*Math.sin(x*.58)
const v=(...args)=>new T.Vector3(...args)
const soil=0xb79155, sand=0xe1c389, wood=0x75422a, white=0xffefd2, blue=0x2c5b62
const roofs=[0xbc5132,0x99412d,0xde693e]
export function territory(scene,world,floor=null){
 return buildNow(territorySteps(scene,world,floor))
}
export function* territorySteps(scene,world,floor=null){
 const town=world.town
 // El borde crece con la tala (campo/selva.py). half sitúa el arroyo y no cambia.
 const reach=town?.borde??town?.half,cells=town?2*Math.round(80*reach/town.half):0
 const rng=random(329)
 const box=new T.BoxGeometry(),rock=new T.DodecahedronGeometry(1),pole=new T.CylinderGeometry(1,1,1,8)
 pole.rotateX(Math.PI/2)
 const lamps=[],panes=[],trees=[],paths=[],structures=[],streets=[]
 const beds=[],flowers=town?bouquet(false):null
 const stem=trunk(),leafMass=crown(),twig=spray()
 const batches=new Map(),nearby=new Map()
 const physics=collisionWorld(town?.half,Object.values(world.selva?.lots||{}),floor)
 // Conservar solo los índices de la fachada comercial. El volumen que
 // recibe physics siempre es el de la vivienda, esté o no abierta la tienda.
 const fronts=new Map()
 let front=null,windowTrim=false
 function install(mesh,items){
   items.forEach(([m,c,home,,remove],i)=>{
     mesh.setMatrixAt(i,m);mesh.setColorAt(i,c)
     if(!home)return
     const e=m.elements
     // Solo la carpintería y el muro. El piso y el pasamanos del corredor
     // se mantienen al abrir la tienda, igual que en la geometría de paso.
     if(e[12]+e[0]/2>home.left&&e[12]-e[0]/2<home.right&&
        e[13]-e[5]/2<home.back&&e[13]+e[5]/2>home.face-.15*home.s&&
        e[14]-e[10]/2<home.top&&e[14]+e[10]/2>home.base+1e-6)
       home.parts.push({mesh,i,remove})
   })
 }
 let solid='Construcción'
 // Detalle por sectores. El mapa lejano conserva solamente los volúmenes base.
 function accent(geo,c,x,y,z,w,d,h,angle=0,tilt=0){
   const key=[Math.floor(x/9),Math.floor(y/9),geo.id].join('/')
   if(!nearby.has(key))nearby.set(key,{geo,items:[]})
   const m=new T.Matrix4().makeRotationZ(angle)
   if(tilt)m.multiply(new T.Matrix4().makeRotationX(tilt))
   m.scale(v(w,d,h)).setPosition(x,y,z)
   nearby.get(key).items.push([m,new T.Color(c),geo===box&&!angle&&!tilt?front:null,0,windowTrim])
 }
 function windowFrame(x,y,z,w,h){
   for(const k of [-1,0,1]){
     accent(box,white,x+k*w*.5,y,z,.027,.044,h)
     accent(box,white,x,y,z+k*h*.5,w+.04,.043,.025)
   }
   accent(box,wood,x,y-.018,z-h*.5-.035,w+.11,.105,.05)
 }
 function door(x,y,w,h,base=0){
   // Los vanos altos de la alcaldía, el templo y la escuela son de doble
   // hoja. El espacio sobre las hojas es una ventana con travesaños.
   const leaves=w>.6?2:1,leaf=w/leaves,high=Math.min(h-base,doorSize.height)
   for(let side=0;side<leaves;side++){
     const mid=x+(side-(leaves-1)/2)*leaf
     for(let i=-2;i<=2;i++)accent(box,i%2?0x854326:0x995935,mid+i*leaf*.195,y,base+high/2,leaf*.19,.02,high)
     for(const k of [-1,1])accent(box,wood,mid+k*leaf*.5,y,base+high/2,.021,.044,high)
     accent(rock,0xe8bc70,mid+leaf*(side?-.33:.33),y-.026,base+doorSize.handle,.013,.015,.013)
   }
   const top=base+high
   accent(box,wood,x,y,top+.017,w+.05,.065,.034)
   if(h>top+.10){
     accent(box,blue,x,y,(h+top)/2,w,.024,h-top-.04)
     for(let i=-2;i<=2;i++)accent(box,wood,x+w*i/4,y-.009,(h+top)/2,.024,.039,h-top)
     accent(box,wood,x,y,h,w+.06,.055,.037)
   }
 }
 function shape(geo,c,x,y,z,w,d,h,rx=0,ry=0,rz=0,skin=0){
   // Extender hasta la tierra las bases que antes quedaban suspendidas.
   // Nunca se altera la cota del pavimento ni se rellena un hueco elevado.
   if(geo===box&&!rx&&!ry&&z-h/2<0&&z-h/2>-.13&&z+h/2<=.205&&w>.13&&d>.13){
     const top=z+h/2
     h=top+.132;z=top-h/2
   }
   const m=new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz,'ZXY'))
   m.scale(v(w,d,h)).setPosition(x,y,z)
   if(floor&&geo===box&&!rx&&!ry&&w>.13&&d>.13&&z+h/2<=.205){
     floor.tile(x,y,w,d,z+h/2,rz)
   }
   if(geo===box||geo===pole){
     const e=m.elements
     const extent=i=>(Math.abs(e[i])+Math.abs(e[i+4])+Math.abs(e[i+8]))*.5
     if(geo===pole&&rx===0&&ry===0)physics.piece(solid,x,y,w,w,z-h/2,z+h/2,0,true)
     else if(rx===0&&ry===0)physics.piece(solid,x,y,w/2,d/2,z-h/2,z+h/2,rz)
     else physics.piece(solid,x,y,extent(0),extent(1),z-extent(2),z+extent(2))
   }
   if(!batches.has(geo))batches.set(geo,[])
   if(geo===box&&c===wood&&!skin)skin=surface.wood
   batches.get(geo).push([m,new T.Color(c),geo===box&&!rx&&!ry&&!rz?front:null,skin,windowTrim])
 }
 const block=(...args)=>shape(box,...args)
 const clad=(material,c,x,y,z,w,d,h,rx=0,ry=0,rz=0)=>shape(box,c,x,y,z,w,d,h,rx,ry,rz,material)
 // Piezas de un mueble con un único contorno de paso. Los apoyos viajan
 // con los tablones en el lote persistente, también a media distancia.
 function fixture(material,c,x,y,z,w,d,h){
   const m=new T.Matrix4().makeScale(w,d,h).setPosition(x,y,z)
   if(!batches.has(box))batches.set(box,[])
   batches.get(box).push([m,new T.Color(c),null,material,false])
 }
 function post(c,x,y,z,r,h){shape(pole,c,x,y,z,r,r,h)}
 function lump(c,x,y,z,w,d,h){shape(rock,c,x,y,z,w,d,h,0,0,rng()*6)}
 // Monte en tala o ya abierto (campo/selva.py). cut: fracción tumbada, 0 a 1.
 const lots=Object.values(world.selva?.lots||{}).filter(l=>l.home||l.work>0||l.stage!=='tala')
   .map(l=>({...l,cut:l.stage==='tala'?Math.min(1,l.work/(l.need||9600)):1}))
 const clearing=(x,y)=>lots.find(l=>Math.abs(x-l.x)<=2.8&&Math.abs(y-l.y)<=2.8)
 const passage=(x,y)=>lots.some(l=>l.home&&Math.abs(x-l.x)<3.06&&Math.abs(y-l.y)<3.06&&
    Math.min(Math.abs(x-l.x),Math.abs(y-l.y))<.57)
 const felled=(x,y)=>{const l=clearing(x,y);if(!l)return false
   const h=Math.abs(Math.sin(x*12.9898+y*78.233)*43758.5453)%1;return h<l.cut}
 const base=town?new T.PlaneGeometry(reach*2,reach*2,cells,cells):new T.PlaneGeometry(130,110,180,150)
 const channel=x=>town?course(town.half,x):river(x)
 const vertex=base.attributes.position,colors=[]
 for(let i=0;i<vertex.count;i++){
   const x=vertex.getX(i),y=vertex.getY(i)
   const edge=town?T.MathUtils.smoothstep(Math.max(Math.abs(x),Math.abs(y)),town.pitch*town.rings+1.52,town.half):T.MathUtils.smoothstep(Math.max(Math.abs(x)/46,Math.abs(y)/18),1,2)
   const wave=Math.sin(x*.38)+Math.cos(y*.47)+Math.sin((x+y)*.2)
   // Abrir un valle en los bordes para que el cauce no desaparezca en la ladera.
   const valley=T.MathUtils.smoothstep(Math.abs(y-channel(x)),2.75,7.5)
   // La carretera del oeste sale entre la selva por un corte llano.
   const lane=town&&x<0?1-T.MathUtils.smoothstep(Math.abs(y),1.7,8):0
   // Un claro no puede acabar en un muro vertical. Dentro del anillo
   // transitable, el relieve de borde se limita a lomos suaves.
   const height=edge*(3.4+wave)*valley*(1-lane)*(clearing(x,y)?0:town?.062:1)
   vertex.setZ(i,-.13+height+(town ? .049*valley : 0))
   const col=new T.Color(0x91ad56).lerp(new T.Color(0x4c844e),edge*.85)
   col.multiplyScalar(.95+.042*wave+rng()*.09)
   // Monte tumbado: hojarasca seca mientras se tumba y se seca.
   const lot=clearing(x,y)
   if(lot&&lot.stage!=='abierto')col.lerp(new T.Color(0x8a6f45),.25+.55*lot.cut)
   colors.push(col.r,col.g,col.b)
 }
 floor?.terrain(base,town)
 base.setAttribute('color',new T.Float32BufferAttribute(colors,3));base.computeVertexNormals()
 const ground=new T.Mesh(base,new T.MeshStandardMaterial({vertexColors:true,flatShading:true}))
 ground.receiveShadow=true;scene.add(ground)
 // Las vías se trazan como bandas continuas de anchura constante.
 function ribbon(samples,w,z,color){
   const coords=[],ix=[]
   samples.forEach(([x,y],i)=>{
     const a=samples[Math.max(0,i-1)],b=samples[Math.min(i+1,samples.length-1)]
     const theta=Math.atan2(b[1]-a[1],b[0]-a[0])
     const dx=Math.sin(theta)*w/2,dy=Math.cos(theta)*w/2
     if(floor&&i&&!town){
       const [u,v]=samples[i-1]
       floor.tile((u+x)/2,(v+y)/2,Math.hypot(x-u,y-v)+.018,w,z,Math.atan2(y-v,x-u))
     }
     coords.push(x+dx,y-dy,z,x-dx,y+dy,z)
     if(i){const j=2*i;ix.push(j-2,j,j-1,j-1,j,j+1)}
   })
   const g=new T.BufferGeometry()
   g.setAttribute('position',new T.Float32BufferAttribute(coords,3));g.setIndex(ix);g.computeVertexNormals()
   const path=new T.Mesh(g,new T.MeshStandardMaterial({color,side:T.DoubleSide}))
   path.receiveShadow=true;scene.add(path);paths.push(path)
 }
 const extent=reach||65
 // Conservar el suelo de las repeticiones sin trazado urbano. La nueva
 // superficie visible no decide por dónde se puede caminar.
 if(floor&&!town)for(const [width,height] of [[3.3,-.12],[2.76,-.111],[2.2,-.1],[1.15,-.09]]){
   for(let j=1;j<=extent*5;j++){
     const u=(j-1)*.4-extent,x=j*.4-extent,v=channel(u),y=channel(x)
     floor.tile((u+x)/2,(v+y)/2,Math.hypot(x-u,y-v)+.018,width,height,Math.atan2(y-v,x-u))
   }
 }
 // Los cuatro tramos comparten perfil, así se pueden descartar por
 // separado sin dibujar cuatro capas superpuestas en todo el río.
 for(let i=0;i<4;i++){
   const start=extent*(i*.5-1),end=start+extent*.5
   const g=riverSection(channel,extent,start,end,Math.ceil((end-start)/.4))
   const reach=new T.Mesh(g,riverMaterial())
   reach.receiveShadow=true;scene.add(reach);paths.push(reach)
 }
 const reeds=rushes(true),grass=rushes(),fringe=random(722)
 for(let i=0;i<260;i++){
   // Tres muestras por elemento, igual que en el mapa de origen.
   const x=(rng()-.5)*(town?extent*2:70),spread=rng(),turn=rng()*6,side=i%2?1:-1
   const {water,edge}=bank(x,side,extent)
   if(i%3===0){
     const d=water-.04+(edge-water)*spread,r=.053+.098*fringe()
     shape(rock,i%2?0x94846b:0xab9879,x,channel(x)+side*d,-.094,r,r*.78,r*.54,.23,.12,turn)
     for(let j=0;j<3;j++){
       const u=x+(j-1)*.22-.05*fringe(),h=.025+.043*fringe()
       accent(rock,j?0x8f8974:0x847052,u,channel(u)+side*(d+.14*fringe()-.04),
         -.095,h,h*.79,h*.58,turn+j)
     }
   }
   if(!town&&Math.abs(x+1)<1.38)continue
   const tall=side<0&&spread<.69
   const count=2+Math.floor((.5+.5*Math.sin(.73*x+side))*4.2)
   for(let j=0;j<count;j++){
     const u=x+.62*(fringe()-.5),y=channel(u)+side*(bank(u,side,extent).water+.055+.15*fringe())
     if(felled(u,y)||passage(u,y))continue
     const h=tall?.29+.22*fringe():.12+.145*fringe()
     accent(tall?reeds:grass,j?0x8d9e3d:0x5e9036,u,y,-.112,h,h,h,turn+2.4*j)
   }
 }
 function road(pts,w=.94){
   const samples=new T.CatmullRomCurve3(pts.map(([x,y])=>v(x,y,0))).getPoints(pts.length*10).map(p=>[p.x,p.y])
   ribbon(samples,w+.18,-.083,soil);ribbon(samples,w,-.078,sand)
 }
 if(!town){
 road([[-22.5,5.7],[-16,7.7],[-9,7.6],[0,7.5],[10,7.4],[17,6.1],[22.5,7.5]],1.14)
 road([[-23,-3],[-15,-2],[-11.6,-.4],[-11.3,4],[-11,7.7]])
 road([[22.5,-4],[19,-2.9],[15,-1.7],[11.6,.4],[11.45,4.3],[12.1,7.25]])
 road([[-11.6,0],[-11.8,-4],[-10,-6.4],[-1,-6.7],[9,-6.8],[11.4,-4],[11.6,.4]])
 road([[-1,-6.65],[-1,-8],[-1,-14.2],[-5,-14.3],[-14,-13.95]],.86)
 road([[-1,-14.2],[7,-15],[16,-13.9],[22,-15.3]],.84)
 for(const x of [-6,1.5,9.3])road([[x,7.5],[x,9.8]])
 for(const x of [-15.4,15.3])road([[x,1.7],[x,-2.1]],.72)
 const by=river(-1)
 for(let i=-10;i<=10;i++)block(i%2?0x935d38:0xb5804e,-1,by+i*.185,.045,1.32,.178,.15)
 for(const x of [-1.57,-.43]){
   for(let i=-2;i<=2;i++)post(wood,x,by+i*.92,.2,.065,.75)
   block(0xa06c44,x,by,.51,.085,3.94,.09)
 }
 }
 yield 'Trazando las calles…'
 const saplings=[]
 function tree(x,y,s){
   // Consumir siempre los cuatro valores aquí. Al descartar un adorno no
   // cambian los techos, colores o posiciones generados a continuación.
   saplings.push([x,y,s,rng(),rng()*6,rng()*6,rng()*6])
 }
 function plant(sites,x,y,s,tint,r1,r2,r3){
   const room=physics.treeClearance(x,y,s,sites)
   if(room<0)return
   const base=floor?.height(x,y)??-.08
   const k=new T.Color([0x58834a,0x739546,0x3b7748,0x698940,0x477544][Math.floor(tint*5)])
   const a=x*2.617+y*5.32,lift=Math.max(base+.76,base+.66*s,room)
   trees.push({x,y,s,lift})
   const top=lift+(.77+.116*Math.sin(a))*s
   // Una copa podada para despejar aleros puede conservar brotes más
   // bajos junto al fuste si hay sitio. Comprobar antes de poner el tronco.
   const roomBelow=lift-base>.66+.77*s?physics.treeClearance(x,y,s*.60,sites):-1
   shape(stem,0xa27958,x,y,(base+lift)/2,s*.081,s*.081,lift-base+.082)
   physics.piece('Árbol',x,y,.092*s,.092*s,base-.04,lift+.14*s,0,true)
   const color=l=>k.clone().multiplyScalar(l)
   const dx=Math.cos(a)*.27*s,dy=Math.sin(a)*.27*s
   shape(leafMass,k,x+dx,y+dy,lift+.43*s,.568*s,.494*s,.45*s,0,0,r1)
   shape(leafMass,color(.85),x-dx,y-dy,lift+.386*s,.578*s,.528*s,.4*s,0,0,r2)
   shape(leafMass,color(1.34),x+dy*.49,y-dx*.49,top,.533*s,.495*s,.428*s,0,0,r3)
   for(let i=0;i<4;i++){
     const t=i*1.57+a+.32*Math.cos(i+x)
     const u=Math.cos(t),v=Math.sin(t)
     const z=lift+s*(.023+.052*Math.sin(t))
     accent(stem,i%2?0x926340:0xa4744e,x+.157*s*u,y+.157*s*v,z,
       s*.054,s*.054,s*.55,t+Math.PI/2,.68)
     const b=t+(i%2?.81:-.81)
     accent(stem,0x936443,x+s*(.154*u+.14*Math.cos(b)),y+s*(.154*v+.14*Math.sin(b)),
       z+.08*s,s*.029,s*.029,.34*s,b+Math.PI/2,1.03)
     accent(stem,0x825336,x+.078*s*u,y+.078*s*v,base+.053*s,
       s*.043,s*.043,.255*s,t+Math.PI/2,-.34)
   }
   if(roomBelow>=0&&roomBelow<lift-.77*s){
     const t=a+.75
     const u=Math.cos(t)*s,v=Math.sin(t)*s
     accent(stem,0x90643d,x+.104*u,y+.104*v,lift-.47*s,s*.036,s*.036,.38*s,t+Math.PI/2,.68)
     shape(leafMass,color(.86),x+.17*u,y+.17*v,lift-.31*s,.252*s,.247*s,.29*s,0,0,t)
     accent(twig,color(1.15),x+.345*u,y+.345*v,lift-.284*s,.208*s,.18*s,.216*s,t,.13)
   }
   for(let i=0;i<11;i++){
     const t=i*2.4+a,rad=i<7?.536:.344
     const z=i<7?lift+(.29+.105*Math.sin(t*3))*s:top+.115*s
     const c=i<7?.89+.19*Math.cos(t):1.3+.27*Math.sin(t)
     accent(twig,color(c),x+Math.cos(t)*rad*s,y+Math.sin(t)*rad*s,z,.315*s,.285*s,.31*s,t,.21*Math.cos(t))
   }

 }
 if(!town){
 for(let i=0;i<72;i++){
   const x=rng()*65-32,y=rng()*44-22
   if(Math.abs(x)<45&&y<16&&y>-18 || Math.abs(y-river(x))<3||Math.abs(y-6)<2)continue
   const scale=.9+1.8*rng()
   lump(0x668744,x,y,.03,scale*1.45,scale,scale*.76)
   if(i%3===0)lump(0x93917a,x,y,scale*.63,scale*.96,scale*.65,scale*.65)
 }
 for(let i=0;i<460;i++){
   const x=rng()*60-30,y=rng()*42-21
   if((Math.abs(x)<45&&y>-7.8&&y<14.4)||Math.abs(y-river(x))<1.95||
     Math.abs(y-6)<2||(x< -3&&x> -17&&y< -13)||Math.abs(y+15)<1.7||Math.abs(x+1)<1.3)continue
   tree(x,y,.48+rng()*.82)
 }
 for(let i=0;i<125;i++){
   const x=26*rng()+10,side=i%2?1:-1
   const y=river(side*x)+(i%3?-1:1)*(1.95+rng()*.8)
   if(y< -6.9 && (Math.abs(x)>17 || i%3===0))tree(side*x,y,.36+rng()*.62)
 }
 for(let i=0;i<1300;i++){
   const x=rng()*48-24,y=rng()*34-17
   if((Math.abs(x)<10.7&&Math.abs(y)<6.3)||Math.abs(y-river(x))<1.7)continue
   lump(i%2?0x75973a:0xacc360,x,y,-.128,.12,.1,.11)
 }
 }
 function roof(x,y,z,w,d,c){
   for(const k of [-1,1]){
     clad(roofs.includes(c)||c===0xc4572e?surface.tile:surface.metal,c,x,y+k*d*.25,z+d*.115,w,d*.567,.106,-k*.44)
     // El relieve del paño ya figura en el material. Mantener los dos
     // remates laterales evita duplicar cada junta en todas las distancias.
     if(w>3)for(const n of [-1,1])accent(box,c,x+n*(w*.5-.032),y+k*d*.25,z+d*.115+.058,.056,d*.559,.036,0,-k*.44)
     // La lámina cubre el canto de la correa. Las dos testas nunca
     // comparten el plano vertical que ve el peatón desde el callejón.
     block(wood,x,y+k*d*.5,z,w-.032,.08,.14)
   }
   block(c,x,y,z+d*.235,w+.04,.14,.14)
 }
 function house(x,y,c,s=1,wall=0xffdda0){
   door(x,y-.682*s,doorSize.width,doorSize.height)
   for(const k of [-1,1]){
     windowFrame(x+k*.59*s,y-.687*s,.56*s,.34*s,.35*s)
     accent(box,wood,x+k*.895*s,y-.65*s,.47*s,.065,.068,.94*s)
     if(!front){
       accent(box,blue,x+k*.55*s,y+.634*s,.53*s,.37,.045,.33)
       windowFrame(x+k*.55*s,y+.673*s,.53*s,.37,.33)
     }
   }
   accent(box,0x936948,x,y,.077,1.96*s,1.34*s,.13)
   for(let i=-3;i<=3;i++)accent(box,wood,x+i*.306*s,y,.923*s,.041,1.57*s,.043)
   clad(surface.lime,wall,x,y,.42*s,1.9*s,1.26*s,1.02*s)
   roof(x,y,.95*s,2.16*s,1.6*s,c)
   if(!front)carver.closeRoof(x,y,.95*s,1.9*s,1.6*s,wood)
   block(wood,x,y-.64*s,doorSize.height/2,doorSize.width,.06,doorSize.height)
   for(const k of [-1,1])clad(surface.glass,blue,x+k*.59*s,y-.64*s,.56*s,.34*s,.07,.35*s)
 }
 // Tipologías sintéticas. La planta de la casa permanece dentro de su lote.
 function dwelling(h,s,palette){
   const {x,y,id}=h
   const {style,wall,paint,roof:c}=palette
   front={id,x,y,s,style,parts:[],base:style===1?.013*s:0,left:x+s*(style===3?-.17:.225),
     right:x+s*[.86,.785,.87,.814,.789][style],back:y-.155*s,
     face:y-s*[.63,.488,.63,.647,.615][style],top:s*(style===2?.843:.877)}
   fronts.set(id,front)
   carver.home(h,front,palette)
   if(style!==1){
     // El umbral coincide con el borde inferior de la hoja. El pequeño
     // descanso queda entre las jambas y fuera de la abertura comercial.
     const doorY=[.682,0,.688,.697,.716][style]
     const level=(style===2?.016:style===4?.012:0)*s
     clad(surface.lime,0xc4a478,x-(style===3?.51*s:0),y-doorY*s-.046,
       (level-.132)/2,Math.min(.395,.43*s),.151,level+.132)
   }
   const b=(color,u,v,z,w,d,t,rx=0,ry=0,skin=0)=>
     clad(skin,color,x+s*u,y+s*v,z*s,w*s,d*s,t*s,rx,ry)
   const pane=(u,z,w=.31,hh=.38,wallY=-.644)=>{
     windowTrim=u>0&&z<.9
     panes.push({id,x:x+s*u,y:y+s*(wallY-.031),z:s*z,width:w*s,height:hh*s,base:front.base})
     b(blue,u,wallY,z,w,.044,hh,0,0,surface.glass)
     windowFrame(x+u*s,y+(wallY-.035)*s,z*s,w*s,hh*s)
     for(const k of [-1,1]){
       const dx=u+k*(w/2+.055)
       b(paint,dx,wallY-.028,z,.093,.051,hh+.027,0,0,surface.wood)
       // Los cantos paralelos a la fachada se recortan junto con el vano.
       // Una lama girada quedaba suspendida sobre la mercancía de la tienda.
       for(let i=-2;i<=2;i++)accent(box,new T.Color(paint).multiplyScalar(1.27),
         x+s*dx,y+s*(wallY-.056),s*(z+i*hh*.178),.082*s,.013*s,.018*s)
     }
     windowTrim=false
   }
   // Molduras sobre las puertas lisas. El vano comercial permanece libre.
   function joinery(u,v,z,w,h,paint){
     const f=(c,dx,zz,width,height)=>accent(box,c,x+(u+dx)*s,y+v*s,z*s+zz*s,width*s,.019*s,height*s)
     f(wood,0,h,w+.046,.04)
     for(const side of [-1,1]){
       f(wood,side*(w/2+.007),h/2,.022,h)
       for(const l of [.274,.728])f(new T.Color(paint).multiplyScalar(1.21),
         side*w*.212,h*l,w*.34,h*.363)
     }
     accent(rock,0xdfaa53,x+(u+w*.33)*s,y+(v-.032)*s,z*s+doorSize.handle,.014,.02,.016)
   }
   function railing(z,color){
     b(color,0,-.902,z+.3,1.92,.055,.045)
     for(let j=-7;j<=7;j++)b(color,j*.13,-.9,z+.15,.028,.035,.301)
   }
   if(style===0){
     house(x,y,c,s,wall)
     for(const k of [-1,1])panes.push({id,x:x+k*.59*s,y:y-.64*s-.042,z:.56*s,width:.34*s,height:.35*s})
     b(paint,0,-.65,.129,1.91,.044,.211)
     b(wall,.62,.18,1.255,.247,.237,.53,0,0,surface.lime)
     b(c,.62,.18,1.54,.31,.31,.071,0,0,surface.metal)
     for(const z of [1.411,1.461])accent(box,0x45372b,x+.62*s,y+.18*s,z*s,.254*s,.244*s,.028*s)
     return
   }
   if(style===1){
     // Corredor de finca, postes y tejado profundo.
     b(wall,0,.072,.487,1.82,1.12,1.047,0,0,surface.lime)
     b(paint,0,-.50,.153,1.82,.055,.275)
     b(wood,0,-.52,.013+doorSize.height/(2*s),doorSize.width/s,.064,doorSize.height/s)
     door(x,y-.56*s,doorSize.width,front.base+doorSize.height,front.base)
     for(const k of [-1,1]){
       pane(.56*k,.587,.311,.374,-.517)
       b(paint,k*.84,-.865,.52,.078,.077,1.018,0,0,surface.wood)
       b(wood,k*.735,-.862,.825,.062,.062,.345,0,-k*.72)
       b(paint,k*.62,-.865,.291,.50,.055,.056,0,0,surface.wood)
     }
     b(wood,0,-.867,.994,1.98,.086,.102)
     // El borde termina en la parte plana del patio. Puerta, baranda y
     // mueble de tienda se miden desde la cara superior del mismo escalón.
     b(0xb17351,0,-.636,-.045,2.02,.566,.116)
     roof(x,y-.103*s,1.03*s,2.24*s,1.98*s,c)
   }else if(style===2){
     // Casa de dos niveles, balcón de madera y contraventanas.
     b(wall,0,0,.89,1.87,1.26,1.86,0,0,surface.lime)
     b(paint,0,0,.12,1.9,1.28,.201)
     for(const k of [-1,1]){
       pane(k*.551,.53);pane(k*.55,1.424,.311,.451)
       b(paint,k*.876,-.867,1.395,.075,.068,.922)
     }
     for(const z of [.016,.972]){
       b(wood,0,-.654,z+doorSize.height/(2*s),doorSize.width/s,.061,doorSize.height/s)
       joinery(0,-.688,z,doorSize.width/s,doorSize.height/s,wood)
     }
     b(paint,0,-.775,.917,1.968,.361,.11,0,0,surface.wood)
     railing(.95,paint)
     roof(x,y,1.868*s,2.22*s,1.62*s,c)
   }else if(style===3){
     // Fachada de ladrillo con azotea, tanque y escalera lateral.
     b(0xb96444,0,0,.554,1.85,1.294,1.161,0,0,surface.brick)
     b(0xe6c4a2,0,0,1.153,1.99,1.418,.123)
     b(0x85412d,0,-.661,1.309,1.913,.092,.213)
     for(const k of [-1,1])b(0x85412d,k*.887,0,1.315,.10,1.281,.214)
     post(0x324d58,x+.451*s,y+.119*s,1.446*s,.258*s,.491*s)
     post(0x202e37,x+.451*s,y+.119*s,1.71*s,.277*s,.061*s)
     b(0x294442,-.51,-.663,doorSize.height/(2*s),doorSize.width/s,.061,doorSize.height/s,0,0,surface.wood)
     pane(.32,.602,.61,.493,-.672)
     joinery(-.51,-.697,0,doorSize.width/s,doorSize.height/s,0x294442)
     for(const k of [-1,1])b(wood,.964,.164*k,.773,.041,.041,1.55)
     for(let j=0;j<8;j++)b(wood,.967,0,.136+j*.174,.035,.358,.041)
   }else{
     // Tablas verticales, caballete perpendicular a la calle y buhardilla.
     b(wall,0,0,.497,1.687,1.23,1.054,0,0,surface.plank)
     const light=new T.Color(wall).multiplyScalar(1.055)
     for(let j=-8;j<=8;j++){
       const top=1.544-Math.abs(j)*.064
       b(j%2?light:wall,j*.098,-.626,top/2,.096,.072,top,0,0,surface.wood)
     }
     for(const k of [-1,1]){
       b(c,k*.494,0,1.257,1.213,1.568,.095,0,k*.578,surface.metal)
       b(white,k*.494,-.797,1.257,1.217,.061,.078,0,k*.578)
       pane(k*.497,.552,.257,.363,-.694)
     }
     b(paint,0,-.68,.012+doorSize.height/(2*s),doorSize.width/s,.063,doorSize.height/s,0,0,surface.wood)
     joinery(0,-.716,.012,doorSize.width/s,doorSize.height/s,paint)
     b(0x30464b,0,-.667,1.173,.262,.061,.21,0,0,surface.glass)
     windowFrame(x,y-.71*s,1.173*s,.26*s,.21*s)
   }
 }
 const craft={physics,box,rock,pole,accent,block,clad,fixture,post,lump,roof,shape}
 const carver=carpentry(craft)
 const baseLevel=town?-.081:-.13
 const pavingBlocks=paving(craft,carver,floor,baseLevel)
 function lamp(x,y,high){
   const previous=solid
   solid='Farol'
   const glass=lamppost(craft,x,y,high)
   const light=new T.PointLight(high?0xffc98b:0xffbd68,0,high?8:5.2)
   light.position.set(x,y,glass.z)
   light.userData.glass=glass
   scene.add(light)
   lamps.push(light)
   solid=previous
 }
 if(town){
   const {pitch,core,rings}=town,edge=pitch*rings,c=pitch*core
   function avenue(skin,color,x,y,z,w,d,h){
     // El gálibo incluye capota y retrovisores en todo el ancho de la
     // calzada, incluso en el tramo entre las parcelas y la bodega.
     streets.push({x,y,a:w/2,b:d/2,top:skin===surface.road?1.12:.78,skin})
     clad(skin,color,x,y,z,w,d,h)
   }
   // Vías de acceso y caminos entre las fincas.
   for(let n=-rings;n<=rings;n++){
     const k=n*pitch, w=n===0?roads.rural:n%core===0?roads.farm:roads.path
     const spans=Math.abs(n)>=core?[[-edge,edge]]:[[-edge,-c],[c,edge]]
     for(const [a,b] of spans){
       avenue(n%core?surface.path:surface.road,sand,k,(a+b)/2,-.09,w,b-a,.036)
       avenue(n%core?surface.path:surface.road,sand,(a+b)/2,k,-.08,b-a,w,.036)
     }
   }
   // Única salida del pueblo: la carretera sigue al oeste hasta el borde del terreno.
   avenue(surface.road,sand,-(edge+reach)/2,0,-.08,reach-edge+.2,roads.rural,.036)
   for(const y of [-23.5,-20.5,-13,-9,-6.5,-3.5,0,3.5,6.5,14.5,17.5,20.5]){
     const end=Math.abs(y)<7?c:22
     avenue(surface.road,y===0?soil:sand,0,y,-.07,2*end,y===0?roads.main:roads.street,.035)
   }
   for(const x of [-22,-9.5,0,9.5,22]){
     const ranges=Math.abs(x)===9.5?[[-13,7]]:[[-c,c]]
     for(const [a,b] of ranges)avenue(surface.road,sand,x,(a+b)/2,-.06,x===0?roads.main:roads.street,b-a,.04)
   }
   for(const h of world.homes){
     const {x,y,rural}=h
     solid='Vivienda H'+h.id
     // La transición está dentro de la plataforma anterior. Los bordes
     // exteriores conservan el ancho de las calles y los callejones.
     const bevel=rural?.229:.104
     pavingBlocks.apron(x,y,(rural?4.4:2.55)-2*bevel,(rural?4.4:2.1)-2*bevel,
       -.025,bevel,0xbfa66b,0xa98f63,surface.path)
     const palette=dwellingStyle(h,roofs[Math.floor(rng()*3)])
     dwelling(h,rural?1.12:.87+rng()*.16,palette)
     if(h.level>=2){
       clad(surface.lime,palette.wall,x+.72,y,.31,.65,.9,.66)
       // En la casa de corredor, el zinc interior atravesaba el vidrio
       // derecho. Conservar el alero exterior y terminar en la medianera.
       const start=palette.style===1?.91*front.s-.006:.325
       clad(surface.metal,0x56746e,x+(start+1.115)/2,y,.69,1.115-start,1.08,.12)
       block(wood,x+.78,y-.46,.24,.25,.05,.5)
     }
     front=null
     if(rural){
       tree(x+1.55,y+1.25,1.34);tree(x-1.58,y+.59,.98)
       ruralYard(craft,h)
     }else if(h.id%3===0){
       // El patio deja libre el eje del callejón entre casas separadas 3 u.
       const lane=Math.abs(Math.abs(x+1.1)-9.5)<.5||Math.abs(Math.abs(x+1.1)-22)<.5
       tree(x+(lane?-1.1:1.1),y+.86,.56)
     }
   }
   solid='Mobiliario'
   for(let i=0;i<410;i++){
     const x=(rng()-.5)*(2*edge+5), y=(rng()-.5)*(2*edge+5)
     if(Math.abs(y-channel(x))<1.62)continue
     // El corte de la carretera del oeste queda libre: el árbol se corre al lado.
     if(Math.max(Math.abs(x),Math.abs(y))>edge&&!felled(x,y)){
       const ty=x<0&&Math.abs(y)<4.5?y+(y<0?-5:5):y,s=.85+rng()*1.25
       if(!passage(x,ty))tree(x,ty,s)
       else for(let j=0;j<4;j++)rng()
     }
     else if(Math.max(Math.abs(x),Math.abs(y))<c-1&&Math.abs(x)>23&&Math.abs(y)>8){
       // En la ampliación lateral hay lotes a x = ±25. Conservar la arboleda
       // en el borde exterior, lejos de las fachadas actuales y futuras.
       const flank=Math.abs(y)>13?Math.sign(x)*(c-1.5+.08*(Math.abs(x)-23)):x
       tree(flank,y,.62+rng()*1.1)
     }
   }
   for(const z of world.plots){
     if(rng()<.32){
       const x=z.x+2.35
       tree(Math.abs(Math.abs(x)-22)<.6?x-.8:x,z.y+2.35,.45+rng()*.48)
     }
   }
   for(const sign of [-1,1]){
     for(let i=0;i<15;i++){
       // Dejar libres las dos hileras de viviendas de la periferia (y = ±25),
       // sus patios y la calzada de acceso. Solo cambia la vegetación del visor.
       const x=sign*(2.3+1.35*i)
       tree(x,21.75+rng()*.78,.7+rng()*.88)
       tree(x,-c+1.04+rng()*.28,.64+rng()*.78)
     }
     for(const y of [-11.8,-9.6,8,10.4,12.4])tree(sign*20.54,y,.74+rng()*.74)
     for(const x of [13,15.2,17.4,19.6])tree(sign*x,-10.7,.74+rng()*.78)
     for(const y of [-4.7,4.7]){
       const x=sign*8.05
       lamp(x,y,true)
     }
   }
   // Plaza porticada con jardines, bancas y fuente de piedra.
   const pavingTop=.0545,garden=.105
   pavingBlocks.terrace(0,0,17.1,11.6,pavingTop,0xe7c99a)
   for(const x of [-5,5])for(const y of [-3.12,3.12]){
     pavingBlocks.apron(x,y,5.26,3.14,garden,.16,0x74a04b,0xf7deae,surface.grass,pavingTop)
     for(const dx of [-1.71,1.71]){
       tree(x+dx,y,1.34+rng()*.27)
       beds.push(flowerBed(craft,rng,x+dx,y+Math.sign(y)*.95,garden,flowers))
     }
   }
   // Bancos dentro del jardín, lejos del puesto del café.
   for(const b of parkBenches)parkBench(craft,b.x,b.y,b.side,garden,b.width)
   fountainSpace(physics)
 }else{
 for(const sign of [-1,1]){
   for(let k=0;k<4;k++){
     house(sign*(25+5*k),14.8,roofs[k%3],.95)
     tree(sign*(26.6+5*k),14.5,1.16)
     road([[sign*(22.5+k*5),-6],[sign*(22.5+k*5),13.5]],.48)
   }
   for(const y of [-1.5,3.5,8.5,13.5])road([[sign*22.5,y],[sign*42.5,y]],.52)
   for(let i=0;i<3;i++)house(sign*(13.6+2.55*i),4.84,roofs[i%3],.89)
   house(sign*18.9,.4,roofs[0],.82)
   house(sign*14.5,-4,roofs[2],.9)
   house(sign*17.1,-4.7,roofs[1],.88)
   for(const [x,y] of [[12.6,2.3],[17.96,2.8],[19.9,-1.2],[13,-5.1],[16,-6],[20.2,4.5]])tree(x*sign,y,1.13)
 }
 for(let i=0;i<5;i++)house(5+i*2.4,-13.34,roofs[i%3],.86)
 for(const x of [-10,-2.25,5.6,13.4])tree(x,9.7,1.25)
 }
 solid='Mercado'
 // Mercado cubierto, puestos de frutas y toldos.
 yield 'Montando la plaza…'
 const market=marketStalls(craft,carver,pavingBlocks)
 market.update(world)
 scene.add(market.mesh)
 // Alcaldía porticada con reloj, asta y bandera.
 solid='Alcaldía'
 const cx=1.5,hallRoof=5.45,hallFloor=.12
 pavingBlocks.terrace(cx,10.65,6.4,5.3,hallFloor,0xdbcead)
 // Seis peldaños hasta el pórtico. Las contrahuellas altas comparten
 // el contorno sólido de la escalinata, la de arranque es transitable.
 for(let j=-1;j<5;j++){
   const z=.12+(j+2)*(.428-.12)/6,trim=j>0&&j%2 ? .095 : 0
   block(0xf2e0bb,cx,9+j*.095-trim/2,z-.08,4.4-j*.145,1.31-trim,.16)
 }
 carver.edge(0xf2e0bb,cx,10.167,.264,3.82,.27,.328)
 clad(surface.lime,white,cx,11.6,1,4.85,2.6,1.94)
 for(const dx of [-2,-1,1,2])windowFrame(cx+dx*.96,10.21,1.17,.54,.91)
 door(cx,10.21,.95,1.65,.428)
 door(-6,-17.37,.91,1.4,.09)
 block(blue,cx,10.27,.92,.95,.08,1.49)
 for(let i=-2;i<=2;i++){
   if(i) block(blue,cx+i*.96,10.27,1.17,.54,.08,.91)
   const x=cx+i*.92
   post(white,x,9.64,1.17,.135,1.63);post(0xe0c897,x,9.64,.49,.19,.25)
 }
 block(0xf7e6c5,cx,9.58,1.98,5.1,.36,.28)
 roof(cx,11.2,2.06,hallRoof,3.94,0x385969)
 clad(surface.lime,white,cx,11.2,2.78,1.53,1.47,1.67)
 roof(cx,11.2,3.62,1.86,1.83,0x385969)
 shape(pole,blue,cx,10.43,3.13,.36,.36,.09,Math.PI/2)
 shape(pole,white,cx,10.37,3.13,.3,.3,.055,Math.PI/2)
 solid='Casa comunal'
 // Casa comunal abierta y graneros cooperativos.
 pavingBlocks.apron(9.3,10.3,5.1,4.5,civicFloor,.74,0xd3bc8b,0xc8b18a)
 for(let i=0;i<8;i++)post(wood,9.3+1.69*Math.cos(i*Math.PI/4),10.5+1.69*Math.sin(i*Math.PI/4),.841,.08,1.788)
 post(wood,9.3,10.5,civicFloor+.149,.76,.298)
 for(const x of [8,10.6])clad(surface.wood,0x905732,x,10.5,civicFloor+.146,.39,1.7,.292)
 for(const site of places.slice(3,5)){
   const {x,y,group}=site,c=group?0x794990:0x247e76
   solid=site.name
   // La plataforma termina en la puerta. La calzada de y=0 y la de
   // y=3.5 conservan su rasante al pasar frente a la cooperativa.
   pavingBlocks.apron(x,y-.05,5,2.44,warehouseFloor,.272,0xcdb17a,0xcca574)
   clad(surface.lime,0xf0cb89,x-.42,y,.78,3.2,2.32,1.82)
   roof(x-.42,y,1.68,3.62,2.78,c)
   clad(surface.plank,c,x-.42,y-1.17,.71,1.34,.09,1.49)
   for(const k of [-1,1])block(white,x-.42,y-1.24,.71,1.72,.05,.067,0,k*.77)
   post(0xe6d5ae,x+1.65,y,1.031,.65,2.138)
   for(let j=0;j<4;j++)post(c,x+1.65,y,.38+.47*j,.68,.1)
   lump(c,x+1.65,y,2.532,.131,.131,.058)
   for(let i=0;i<5;i++)clad(surface.plank,0xaf6a32,x-2.22,y-.57+(i%3)*.44,
     warehouseFloor+.155+.31*Math.floor(i/3),.32,.36,.31)
 }
 // Equipamientos de las dos veredas.
 for(const x of [-16,17]){
   road([[x,6.3],[x,10]],.75)
   // La antigua cuña de acceso al consultorio sobresalía del límite
   // transitable y se registraba como pared. El bisel salva 27,52 cm
   // en 3,46 m desde la calle y deja un descansillo a ras de la puerta.
   pavingBlocks.apron(x,10.5,5.6,4.6,civicFloor,1.08,0xd4b78b,0xcbb68e)
   solid=x<0?'Puesto de salud':'Escuela'
   clad(surface.lime,x<0?0xe4f7ee:0xffcc6e,x,11,.765,4.5,2.3,1.77)
   if(x<0){
     // Puesto de salud con marquesina y terraza técnica.
     block(0x29867f,x,11,1.718,4.87,2.68,.192)
     block(white,x,11,1.87,4.6,2.47,.16)
     block(0x268887,x,9.36,1.49,2.04,1.17,.136)
     for(const k of [-1,1])post(white,x+k*.928,8.86,.743,.064,1.543)
     block(0x306764,x+1.31,11.1,2.138,1.06,.79,.412)
   }else{
     // Escuela con hastial de entrada, alero y pilares.
     roof(x,11,1.68,4.98,2.86,0x9c4330)
     for(const k of [-1,1]){
       block(0xc66735,x+k*.43,9.426,1.866,1.02,1.097,.108,0,k*.489)
       block(0x99482f,x+k*.723,9.075,.811,.113,.118,1.681)
       block(0x257478,x+k*1.52,9.837,.18,1.44,.086,.38)
     }
   }
   door(x,9.773,.75,1.28,civicFloor)
   for(const dx of [-1.7,-.94,.94,1.7])windowFrame(x+dx,9.761,1.06,.54,.68)
   block(wood,x,9.83,.64,.75,.08,1.29)
   for(const dx of [-1.7,-.94,.94,1.7])clad(surface.glass,blue,x+dx,9.82,1.06,.54,.09,.68)
 }
 block(white,-16,9.73,1.87,1.13,.12,1.08)
 for(const k of [0,1])block(0x217f74,-16,9.64,1.87,k?.24:.78,.08,k?.78:.24)
 const masts=flagSites(cx+hallRoof/2,hallFloor,civicFloor)
 for(const b of schoolBenches)parkBench(craft,b.x,b.y,b.side,civicFloor,b.width,b.column)
 solid='Cancha'
 sportsGround(craft,carver,floor,baseLevel)
 solid='Templo'
 pavingBlocks.terrace(-6,-17.47,1.58,.45,.09,0xd6b38c)
 clad(surface.lime,0xf7e6cb,-6,-16,.87,3.2,2.6,2.02)
 roof(-6,-16,1.86,3.62,3,0x654e70)
 block(wood,-6,-17.31,.72,.91,.09,1.4)
 // El hueco alto del campanario se modela en equipamientos.js. Mantener
 // el mismo sólido del visor que tenía la torre antes de abrir el arco.
 physics.piece(solid,-6,-16.8,.5,.565,1.725,2.975)
 roof(-6,-16.8,2.93,1.3,1.37,0x654e70)
 lump(0x915324,-6,-17.132,2.35,.035,.035,.037)
 solid='Farol'
 for(const p of places){
   const x=p.x-2.25,y=p.y-(p.group!=null?1.26:2.17)
   lamp(x,y,false)
 }
 // Los talleres se dibujan después de la arquitectura fija. Reservar de
 // antemano su alero, chimenea y lugar de trabajo, incluso en el archivo.
 const reserved=streets.slice()
 for(const mast of masts)reserved.push(mast.space)
 for(const p of Object.values(world.fabricas?.plants||{})){
   if(p.x==null)continue
   reserved.push({x:p.x,y:p.y,a:.69,b:.59,top:p.kind==='trapiche'?1.57:1.22})
   if(p.workX!=null)reserved.push({x:p.workX,y:p.workY,a:.27,b:.27,top:.63})
 }
 const burial=world.lab?.flags?.cementerio&&world.cementerio?.site,power=world.lab?.flags?.energia&&world.energia?.plant
 if(burial)reserved.push({x:burial.x,y:burial.y,a:2.15,b:2.3,top:1.4})
 if(power?.workX!=null){
   reserved.push({x:power.x,y:power.y,a:.69,b:.59,top:1.5})
   reserved.push({x:power.workX,y:power.workY,a:.27,b:.27,top:.63})
 }
 for(const p of world.village?.vacant||[])reserved.push({x:p.x,y:p.y,a:1.12,b:.98,top:1.92})
 for(const row of saplings)plant(reserved,...row)
 const bark=new T.MeshStandardMaterial({roughness:1})
 const leaves=new T.MeshStandardMaterial({vertexColors:true,roughness:.94})
 const fineLeaves=new T.MeshStandardMaterial({vertexColors:true,roughness:.92,side:T.DoubleSide})
 const clock=civicBuildings(craft,carver,places,world.minute,masts)
 const flags=flagCloth(masts)
 scene.add(flags.mesh)
 yield 'Preparando los edificios…'
 carver.install(scene)
 for(const [geo,items] of batches){
   const material=geo===stem?bark:geo===leafMass?leaves:geo===flowers?fineLeaves:new T.MeshStandardMaterial({flatShading:true})
   const obj=new T.InstancedMesh(geo,material,items.length)
   if(geo===flowers)obj.nearGeometry=bouquet(true)
   if(geo===box){
     // El lote principal se ordena por tamaño. El acabado viaja con cada
     // pieza. Las mallas de detalles comparten la caja original sin datos extra.
     obj.geometry=geo.clone()
     obj.geometry.setAttribute('finishId',new T.InstancedBufferAttribute(
       Uint8Array.from(items,item=>item[3]),1))
   }
   install(obj,items)
   obj.castShadow=obj.receiveShadow=true
   obj.userData.detail=true;structures.push(obj);scene.add(obj)
 }
 const lines=[]
 const limit=town?.half||45
 for(let j=-limit;j<=limit;j++)for(let i=-limit;i<=limit;i++){
   const x=(i+.5*(j&1))*Math.sqrt(3)*1.18,y=j*1.77
   if(Math.abs(x)>limit||Math.abs(y)>(town?limit:18))continue
   for(let k=0;k<3;k++)for(let end=0;end<2;end++){
     const a=(k+end+.5)*Math.PI/3
     lines.push(x+1.18*Math.cos(a),y+1.18*Math.sin(a),.075)
   }
 }
 const gridGeo=new T.BufferGeometry()
 gridGeo.setAttribute('position',new T.Float32BufferAttribute(lines,3))
 const grid=new T.LineSegments(gridGeo,new T.LineBasicMaterial({color:0xfff6cf,opacity:.42,transparent:true,depthWrite:false}))
 grid.visible=false;scene.add(grid)
 grid.beds=beds
 grid.physics=physics
 grid.floor=floor
 grid.market=market.update
 grid.closeups=[market.mesh]
 const finish=new T.MeshStandardMaterial({flatShading:true})
 for(const {geo,items} of nearby.values()){
   const o=new T.InstancedMesh(geo,geo===stem?bark:geo.userData.leaf?fineLeaves:finish,items.length)
   install(o,items)
   o.computeBoundingSphere();o.userData.detail=true
   grid.closeups.push(o);scene.add(o)
 }
 grid.land={ground,trees,streets,paths,channel,edge:town?town.pitch*town.rings:null,lots,felled,passage}
 // Una instalación aplazada puede recibir solar al comenzar otra jornada
 // sin cambiar townRevision. Solo hace falta rehacer el arbolado si se
 // confirma una ubicación nueva y hay un árbol en ese sitio.
 grid.treeConflict=w=>{
   const sites={...w.fabricas?.plants},before={...world.fabricas?.plants}
   if(w.lab?.flags?.energia&&w.energia?.plant)sites.energia=w.energia.plant
   if(world.lab?.flags?.energia&&world.energia?.plant)before.energia=world.energia.plant
   for(const key in sites){
     const p=sites[key],old=before[key]
     if(p.x==null||p.x===old?.x&&p.y===old?.y&&p.workX===old?.workX)continue
     if(trees.some(t=>Math.abs(t.x-p.x)<1.32+1.02*t.s&&Math.abs(t.y-p.y)<.62+1.02*t.s))return true
   }
   return false
 }
 grid.structures=structures
 grid.lamps=lamps
 grid.panes=panes
 grid.clock=clock
 grid.flags=flags
 grid.fronts=fronts
 return grid
}
