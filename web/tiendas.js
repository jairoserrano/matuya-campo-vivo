// Una tienda es parte de la vivienda. Se sustituye el vano de la ventana
// derecha por un mostrador hacia el interior. No ocupa ni reserva el patio.
import * as T from 'three'
import {finishId} from './materiales.js'
import {texture} from './superficies.js'
import {staffedStores} from './turno-tienda.js'

const products={
 oil:{row:0,name:'ACEITE',ink:'#23513a',trim:0x41652e},
 milk:{row:1,name:'LECHE',ink:'#205077',trim:0x3179a4},
 eggs:{row:2,name:'HUEVOS',ink:'#91451e',trim:0xc26424}
}
// El toldo y el interior usan la misma gama, también al cambiar el producto.
export const shopTrim=good=>products[good]?.trim
function signs(){
 return texture(512,512,ctx=>{
   ctx.fillStyle='#fff';ctx.fillRect(0,0,512,512)
   for(const {row,name,ink} of Object.values(products)){
     ctx.save();ctx.translate(0,row*128)
     ctx.fillStyle=ink;ctx.fillRect(0,0,512,128)
     ctx.strokeStyle='#ffdb8b';ctx.lineWidth=4
     ctx.beginPath();ctx.roundRect(12,11,488,106,16);ctx.stroke()
     ctx.font='bold 78px Georgia,serif'
     ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff0c7'
     ctx.fillText(name,256,69,380)
     for(const x of [39,473]){
       ctx.beginPath();ctx.arc(x,64,7,0,Math.PI*2);ctx.fill()
     }
     ctx.restore()
   }
 })
}

// Una geometría para todos los locales, sus rótulos y la mercancía.
// Solo se reconstruye al cambiar de producto o abrir o cerrar una tienda.
function batch(){
 const box=new T.BoxGeometry().toNonIndexed()
 const egg=new T.SphereGeometry(.5,8,5).toNonIndexed()
 const bottle=new T.CylinderGeometry(.5,.5,1,8).rotateX(Math.PI/2).toNonIndexed()
 const shoulder=new T.CylinderGeometry(.27,.5,1,8,1,true).rotateX(Math.PI/2).toNonIndexed()
 const panel=new T.PlaneGeometry().rotateX(Math.PI/2).toNonIndexed()
 const position=[],color=[],uv=[],finish=[],details=[],tint=new T.Color()
 function add(geo,c,x,y,z,w,d,h,row,pattern=0,light=0,origin){
   tint.set(c)
   const p=geo.attributes.position,t=geo.attributes.uv,n=geo.attributes.normal
   for(let i=0;i<p.count;i++){
     const a=x+w*p.getX(i),v=y+d*p.getY(i),u=z+h*p.getZ(i)
     position.push(a,v,u)
     // Mantener la fase de las juntas en cada cara del muro recortado.
     let j=Math.abs(n.getX(i))>.5?v-(origin?.[13]??y):a-(origin?.[12]??x)
     let k=Math.abs(n.getZ(i))>.5?v-(origin?.[13]??y):u-(origin?.[14]??z)
     if(pattern===finishId.brick){j*=.81;k*=1.04}
     else if(pattern===finishId.wood&&(origin?.[0]??w)>(origin?.[10]??h))[j,k]=[k,j]
     else if(pattern===finishId.plank){j*=1.25;k*=.71}
     finish.push(j,k,pattern-1,light)
     color.push(tint.r,tint.g,tint.b)
     if(row==null)uv.push(.5,.125)
     else uv.push(t.getX(i),(3-row+t.getY(i))/4)
   }
 }
 function build(){
   // Los objetos pequeños van al final del mismo buffer. Desde el mapa
   // se dibuja el mueble sin procesar cada botella o cada huevo.
   const g=new T.BufferGeometry()
   g.userData.distant=position.length/3
   const spans=details.map(({draw,sphere,furniture})=>{
     const start=position.length/3
     const shutter=draw()
     return {start,shutter,end:position.length/3,sphere,furniture,visible:false,powered:true,closed:false}
   })
   g.setAttribute('position',new T.Float32BufferAttribute(position,3))
   g.setAttribute('color',new T.Float32BufferAttribute(color,3))
   const surface=new T.Float32BufferAttribute(finish,4)
   g.setAttribute('cutFinish',surface)
   g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
   g.computeVertexNormals()
   const total=position.length/3
   const ids=total>=65535?new Uint32Array(total):new Uint16Array(total)
   for(let i=0;i<g.userData.distant;i++)ids[i]=i
   const index=new T.BufferAttribute(ids,1).setUsage(T.DynamicDrawUsage)
   g.setIndex(index)
   g.setDrawRange(0,g.userData.distant)
   // El postigo va al final de cada tramo, después de las muestras.
   // Cambiar de turno equivale a incluir o excluir sus índices.
   function compact(){
     let n=g.userData.distant
     for(const {start,shutter,end,visible,closed} of spans)if(visible){
       const stop=closed?end:shutter
       for(let i=start;i<stop;i++)ids[n++]=i
     }
     g.setDrawRange(0,n)
     index.clearUpdateRanges()
     if(n>g.userData.distant)index.addUpdateRange(g.userData.distant,n-g.userData.distant)
     index.needsUpdate=true
   }
   // La alimentación de la lámpara y el turno de quien atiende son
   // independientes. Los envases se conservan en los dos casos.
   let pickup
   g.userData.update=(homes,staff)=>{
     let dirty=false
     for(let i=0;i<homes.length;i++){
       const span=spans[i],on=homes[i].powerOK!==false
       const closed=staff!==null&&!staff.has(homes[i].id)
       if(closed!==span.closed){
         span.closed=closed
         if(span.visible)dirty=true
       }
       if(on===span.powered)continue
       span.powered=on
       pickup??=Float32Array.from({length:surface.count},(_,j)=>surface.getW(j))
       for(const {start,end} of [span.furniture,span])
         for(let j=start;j<end;j++)surface.setW(j,on?pickup[j]:0)
       surface.needsUpdate=true
     }
     if(dirty)compact()
   }
   g.userData.clip=(frustum,view)=>{
     let dirty=false
     for(const span of spans){
       const active=!!frustum&&frustum.intersectsSphere(span.sphere)&&view.pixels(span.sphere.center)>26
       if(active!==span.visible){span.visible=active;dirty=true}
     }
     if(dirty)compact()
   }
   return g
 }
 return {add,build,box,bottle,shoulder,egg,panel,details,cursor:()=>position.length/3}
}

function openBay(f,b,undo){
 const {left,right,back,top,base=0}=f
 const color=new T.Color()
 let pattern,origin
 // Conservar los paños laterales, el fondo y el piso de arriba. Nunca
 // se recorta la puerta. El original se restaura al cerrar el negocio.
 function piece(x,u,y,v,z,w){
   if(u-x>.0001&&v-y>.0001&&w-z>.0001)
     b.add(b.box,color,(x+u)/2,(y+v)/2,(z+w)/2,u-x,v-y,w-z,null,pattern,0,origin)
 }
 for(const {mesh,i,remove} of f.parts){
   const m=new T.Matrix4()
   mesh.getMatrixAt(i,m);mesh.getColorAt(i,color)
   // La contraventana sale entera, incluso si rebasa el vano unos centímetros.
   if(!remove){
     pattern=mesh.geometry.attributes.finishId?.getX(i)??0
     origin=m.elements
     const e=m.elements,x=e[12]-e[0]/2,u=x+e[0],y=e[13]-e[5]/2,v=y+e[5],z=e[14]-e[10]/2,w=z+e[10]
     const l=Math.max(x,left),r=Math.min(u,right)
     piece(x,l,y,v,z,w)
     piece(r,u,y,v,z,w)
     piece(l,r,back,v,z,w)
     piece(l,r,y,Math.min(v,back),z,base)
     piece(l,r,y,Math.min(v,back),top,w)
   }
   undo.push({mesh,i,m})
   mesh.setMatrixAt(i,new T.Matrix4().makeScale(.0001,.0001,.0001).setPosition(f.x,f.y,0))
   mesh.instanceMatrix.needsUpdate=true
 }
}

function furniture(f,b,good){
 const start=b.cursor()
 const {s,left,right,face,back,base=0}=f
 const x=(left+right)/2,w=right-left,d=back-face
 const {trim,row}=products[good]
 // Las alturas de trabajo y los envases se miden en la calle. La
 // fachada decide el ancho del mueble, no el tamaño de una botella.
 const dark=0x56301f,oak=0xa75c2b,honey=0xefb363
 const top=.296,ceiling=.827*s-base
 function part(c,u,v,z,a,l,h,geo=b.box,label){
   const grain=geo===b.box&&h>.014?finishId.wood:0
   const glow=c===0xffd584?2:label!=null?.62:.18+.42*(1-Math.abs(u))*(1-v*.77)
   b.add(geo,c,x+u*w,face+v*d,base+z,a*w,l*d,h,label,grain,glow)
 }
 part(0x412b24,0,.975,ceiling/2,1,.048,ceiling)
 for(const side of [-1,1]){
   part(dark,side*.47,.5,ceiling/2,.06,1,ceiling)
   part(honey,side*.47,.027,ceiling/2,.019,.046,ceiling)
 }
 part(oak,0,base?.54:.50,ceiling,.91,base?.92:1,.048)
 part(dark,0,.29,.127,.91,.45,.286)
 for(let i=-4;i<=4;i++)part(i%2?0xb86b36:0xc68345,i*.099,.057,.135,.095,.046,.229)
 part(dark,0,.055,.023,.94,.088,.041)
 part(trim,0,.055,.235,.93,.097,.033)
 part(honey,0,.032,.218,.92,.054,.008)
 part(0xd8994b,0,.326,top-.019,.88,.59,.038)
 part(0xffc374,0,.027,top-.019,.89,.054,.032)
 part(dark,0,.039,top-.04,.89,.045,.012)
 const sign=Math.min(w*.788,.62)
 if(base){
   // Sobre el corredor, el rótulo queda por encima del pasamanos.
   part(dark,0,.031,ceiling-.018,.99,.044,sign*.225+.023)
   part(0xffffff,0,.004,ceiling-.018,sign/w,1,sign*.225,b.panel,row)
 }else part(0xffffff,0,.026,.133,sign/w,1,sign*.225,b.panel,row)
 // Las piezas distinguen el producto. No representan cantidades de inventario.
 b.details.push({furniture:{start,end:b.cursor()},sphere:new T.Sphere(new T.Vector3(f.x,f.y,.52),1.55),draw(){
   for(const z of [.306,.481]){
     part(oak,0,.817,z,.91,.34,.029)
     part(honey,0,.645,z+.002,.91,.034,.019)
     const count=Math.floor(w*11)
     for(let i=0;i<count;i++){
       const u=(i+.5)/count*.8-.4,h=i%3?.088:.109
       const jar=(i+(z>.4?1:0))%3
       part([trim,0xd7ab67,0xaf6741][jar],u,.813,z+.015+h/2,.056/w,.056/d,h,b.bottle)
       part(0xffe7a5,u,.813,z+.02+h,.06/w,.06/d,.012,b.bottle)
       part(jar?0xffecd0:0xeda64d,u,.813,z+.061,.057/w,.057/d,.027,b.bottle)
     }
   }
   const lamps=ceiling-(base?sign*.1125+.048:.031)
   part(trim,0,.056,lamps,.9,.099,.039)
   part(honey,0,.042,lamps-.023,.89,.062,.01)
   for(let i=-3;i<=3;i++)part(0xffd584,i*.124,.006,lamps,.015,.012,.008,b.egg)
   // El borde queda libre para que el cliente apoye una compra.
   if(good==='eggs'){
     for(const u of [-.206,.206]){
       part(0xa97539,u,.34,top+.014,.35,.375,.028)
       for(const k of [-1,1])part(0xf7bd70,u,.34+k*.179,top+.029,.35,.026,.016)
       for(let i=-3;i<=3;i++)for(let j=-1;j<=1;j++){
         const a=u+i*.046
         part((i+j)%3?0xffebc2:0xe4a563,a,.34+j*.092,top+.039,.017/w,.017/d,.023,b.egg)
       }
     }
   }else{
     const oil=good==='oil',body=oil?0xe5a227:0xfffae4
     const count=Math.round(w*6.5)
     for(let i=0;i<count;i++)for(let j=0;j<2;j++){
       const u=(i+.5)/count*.81-.405+(j?.017:-.017),v=.284+j*.178
       function jar(c,z,r,h,g=b.bottle){part(c,u,v,top+z,r/w,r/d,h,g)}
       jar(0x885428,.001,.04,.002)
       jar(body,.031,.032,.062)
       jar(body,.071,.032,.018,b.shoulder)
       jar(trim,.035,.033,.027)
       jar(0xffdea3,.028,.0335,.003)
       jar(body,.086,.017,.014)
       jar(oil?0x4b702e:0x3573ac,.097,.02,.011)
     }
   }
   // Postigo calado de dos hojas, retirado del pasamanos y alojado
   // entre las jambas. Los huecos inferiores dejan visibles las muestras.
   const shutter=b.cursor(),low=top+.014,mid=top+.145,high=lamps-.041
   const rows=Math.max(2,Math.round((high-mid)/.044)),pitch=(high-mid)/rows
   for(let i=0;i<rows;i++)part(0xc28a54,0,.089,mid+(i+.5)*pitch,.85,.034,.69*pitch)
   for(const side of [-1,1]){
     part(trim,.424*side,.059,(low+high)/2,.031,.055,high-low)
     part(dark,.017*side,.059,(low+high)/2,.026,.054,high-low)
     for(let i=1;i<=2;i++)part(oak,i*.144*side,.083,(low+mid)/2,.012/w,.012/d,mid-low,b.bottle)
   }
   for(const z of [low,mid,high])part(trim,0,.057,z,.876,.061,.022)
   for(const s of [-1,1])part(0xc59e5d,s*.051,.019,mid,.024,.026,.029)
   part(0x3c3122,0,.009,mid,.173,.016,.011)
   return shutter
 }})
}

export function shopfronts(scene,grid){
 const mesh=new T.Mesh(new T.BufferGeometry(),new T.MeshStandardMaterial({vertexColors:true,roughness:.84}))
 mesh.userData.detail=true;mesh.receiveShadow=true;mesh.visible=false
 grid.counters=mesh
 scene.add(mesh)
 let last=''
 const undo=[]
 return w=>{
   grid.market?.(w)
   const homes=w.lab?.flags?.infrastructure&&w.village?w.homes.filter(h=>h.store&&shopTrim(h.store.good)&&grid.fronts.has(h.id)):[]
   const key=homes.map(h=>h.id+h.store.good).join(',')
   if(key===last){mesh.geometry.userData.update?.(homes,staffedStores(w));return}
   last=key
   for(const {mesh,i,m} of undo){mesh.setMatrixAt(i,m);mesh.instanceMatrix.needsUpdate=true}
   undo.length=0
   for(const pane of grid.panes)pane.shop=false
   mesh.visible=!!homes.length
   mesh.geometry.dispose()
   if(!mesh.visible){mesh.geometry=new T.BufferGeometry();return}
   const b=batch()
   for(const {id,store,x} of homes){
     const f=grid.fronts.get(id)
     const pane=grid.panes.find(p=>p.id===id&&p.x>=x&&p.z<.9)
     if(pane)pane.shop=true
     openBay(f,b,undo)
     furniture(f,b,store.good)
   }
   mesh.material.map??=signs()
   mesh.geometry=b.build()
   mesh.geometry.userData.update(homes,staffedStores(w))
 }
}
