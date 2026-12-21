// Patronaje en el espacio del esqueleto. Cada prenda se apoya en el mismo
// perfil de hombro, pecho y cintura que la camisa, aun al inclinar el torso.
import * as T from 'three'
import {shape,fitLimb,legSkin,legMedium} from './cuerpo.js'

const cache=new Map()
const collar=shape([
 [.702,.082,.073,.002],[.707,.079,.072,.002],[.71,.077,.071,.002],
 [.714,.073,.07,.004],[.715,.062,.062,.005],[.709,.058,.059,.006]
],24,.012,true)
const round=shape([
 [.702,.091,.084],[.713,.085,.081],[.716,.078,.074],[.712,.059,.056]
],20,.018,true)

const beltRows=[
 [.364,.139,.109],[.362,.159,.12],[.364,.165,.124],[.367,.167,.125],
 [.382,.167,.125],[.386,.164,.123],[.387,.149,.109],[.386,.121,.08]
]
const band=shape(beltRows,24,.007,true)
const bandSmall=shape(beltRows.filter((_,i)=>i!==1&&i!==6),16,.007,true)
// En posición montada el muslo se flexiona sobre la pelvis y la cintura
// queda por encima de la articulación. El tejido sigue el asiento y vuelve
// hacia dentro bajo el cinturón sin interferir con la postura del ciclista.
const waistRows=[
 [.31,0,0,.022],[.31,.068,.064,.022],[.316,.116,.095,.021],[.334,.161,.116,.015],
 [.355,.18,.126,.009],[.379,.187,.138,.006],[.407,.188,.14,.003],
 [.428,.185,.14],[.446,.178,.136],[.458,.171,.134],[.459,.146,.11]
]
const waist=shape(waistRows,24,.014,true)
const waistSmall=shape(waistRows.filter((_,i)=>i!==5&&i!==7),16,.014,true)
// Empalmar la luz con el muslo donde las perneras se unen al canesú.
// La zona sigue el contorno de cada lado en vez de marcar una esfera.
for(const piece of [waist,waistSmall]){
 const {position:p,normal:n}=piece.attributes
 const radial=new T.Vector3(),actual=new T.Vector3()
 for(let i=0;i<p.count;i++){
   const z=p.getZ(i)
   const blend=T.MathUtils.smoothstep(z,.304,.315)*(1-T.MathUtils.smoothstep(z,.406,.458))
   if(!blend)continue
   const x=p.getX(i)
   radial.set(x-.096*Math.tanh(x*82),p.getY(i)*.806,.013).normalize()
   actual.fromBufferAttribute(n,i).lerp(radial,blend).normalize()
   n.setXYZ(i,actual.x,actual.y,actual.z)
 }
}
// La falda se recoge sobre cada muslo al montar. Los dos bajos conservan
// la tela y cubren el pantalón corto incluso al separar las rodillas.
const gatheredRows=[
 [-.195,.039,.043],[-.218,.049,.055],[-.221,.056,.062],
 [-.215,.057,.063],[-.21,.058,.064],[-.2,.057,.064],
 [-.154,.06,.066],[-.096,.068,.071],[-.046,.069,.075],
 [-.019,.066,.069],[.003,.056,.055],[.018,.04,.045],[.026,.012,.014]
]
const gathered=shape(gatheredRows,16,.028,true)
const gatheredSmall=shape(gatheredRows.filter((_,i)=>![0,3,5,7,9,11].includes(i)),10,.021,true)

// El pliegue superior se inclina sobre la cintura entre el asiento y la
// rodilla. Orientar sus normales en esa misma dirección suaviza el empalme
// en los dos niveles sin recalcular una malla en cada pedalada.
function seatFold(panel,hem){
 const {position:p,normal:n}=panel.attributes
 const radial=new T.Vector3(),actual=new T.Vector3()
 const smooth=T.MathUtils.smoothstep
 for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
   const seam=hem?.011+.58*Math.min(0,y)-.52*Math.max(0,-y-.04):-.037+.52*y
   const blend=smooth(z,seam-.051,seam+.003)*smooth(Math.abs(x),.005,.029)
   if(!blend)continue
   const angle=hem?10.9*y-.078-.36*smooth(-y,.037,.077):9.42*y-.459
   const side=hem?.2-.57*smooth(-y,.008,.078):-.156-.11*smooth(-y,0,.061)
   radial.set(Math.sign(x)*Math.cos(angle),side,Math.sin(angle)).normalize()
   actual.fromBufferAttribute(n,i).lerp(radial,blend).normalize()
   n.setXYZ(i,actual.x,actual.y,actual.z)
 }
 return panel
}
seatFold(gathered,true)
seatFold(gatheredSmall,true)
export const seatedLeg=seatFold(legSkin.clone(),false)
export const seatedLegSmall=seatFold(legMedium.clone(),false)

const sleeve=shape([
 [-.139,.055,.06],[-.132,.061,.067],[-.119,.059,.066],[-.115,.061,.068],
 [-.109,.058,.065],[-.075,.061,.071],[-.06,.062,.075],[-.042,.066,.079],
 [-.022,.069,.08],[.003,.064,.075],[.01,.059,.068],[.018,.044,.059],
 [.024,.024,.042],[.026,.001,.002]
],16,.035,true)
const shortSleeve=shape([
 [-.136,.06,.065],[-.102,.057,.068],[-.05,.066,.076],[-.02,.068,.078],
 [.01,.062,.07],[.024,.04,.054],[.031,.001,.003]
],10,.025,true)
const bag=shape([
 [-.09,.012,.015],[-.086,.064,.032,.006,.61],[-.069,.076,.042,.003,.52],
 [-.031,.087,.043,0,.58],[.039,.08,.044,0,.56],[.071,.072,.036,0,.57],
 [.083,.063,.024,0,.62],[.085,.001,.002]
],20,.024,true)
const bagTrim=shape([
 [.009,.078,.042,0,.58],[.013,.085,.048,0,.59],[.021,.085,.049,0,.59],
 [.059,.079,.043,0,.55],[.079,.072,.035,0,.56],[.084,.061,.024,0,.6],
 [.087,.001,.002]
],20,.023,true)

function profile(fit){
 const belly=fit==='ancho'?.016:fit==='entallado'?-.012:0
 const bust=fit==='entallado'?.014:0
 return [
   [.364,.141,.099],[.376,.149,.11],[.391,.156,.116],
   [.398,.163,.12+belly*.23,-.002],[.411,.159,.116+belly*.45,-.002],
   [.424,.163+belly*.5,.118+belly*.7,-.003],[.441,.159+belly,.115+belly,-.002],
   [.483,.149+belly,.108+belly,.001],[.528,.157+belly*.4,.11+belly*.6+bust*.48,.002],
   [.574,.176,.122+bust,-bust*.4],[.61,.185,.124+bust*.62,-bust*.32],
   [.645,.198,.113,.003],[.665,.205,.101,.004],[.68,.187,.093,.004],
   [.688,.158,.085,.004],[.698,.119,.08,.002],[.71,.078,.068,.003],[.713,.008,.012]
 ]
}
const wrinkle=(a,z)=>1+.019*Math.sin(6*a+z*9)+.012*Math.cos(10*a-z*8)

// Medio torso y manga forman una única superficie. El hueco de la sisa
// conecta las filas de la camisa con anillos cada vez más próximos al brazo.
// Su rotación parte de cero en el trapecio y llega al 100 % en el puño.
function shoulder(rows,k,medium){
 const width=medium?10:16,span=medium?2:3
 const center=width/2,lo=center-span,hi=center+span
 const bottom=9,top=14,cols=width+1
 const pts=[],uv=[],influence=[],idx=[]
 const vertex=(x,y,z,u,weight)=>{
   pts.push(k*(x-.18)*.705,y*.706,z-.654)
   uv.push(u,z);influence.push(weight)
 }
 const quad=(a,b,c,d)=>{
   if(k>0)idx.push(a,b,c,c,b,d)
   else idx.push(a,c,b,c,d,b)
 }
 for(const [j,[z,w,d,offset=0]] of rows.entries()){
   for(let i=0;i<=width;i++){
     const a=(i/width-.5)*Math.PI
     const fold=wrinkle(a,z)
     vertex(w*Math.cos(a)*fold,offset+d*Math.sin(a)*fold,z,(i/width-.5)*.5*k,0)
     if(!j||!i||j>bottom&&j<=top&&i>lo&&i<=hi)continue
     const v=j*cols+i
     quad(v-cols-1,v-cols,v-1,v)
   }
 }
 const ring=[]
 for(let i=lo;i<hi;i++)ring.push(bottom*cols+i)
 for(let j=bottom;j<top;j++)ring.push(j*cols+hi)
 for(let i=hi;i>lo;i--)ring.push(top*cols+i)
 for(let j=top;j>bottom;j--)ring.push(j*cols+lo)
 const transitions=[
   // x, z, radio X, radio Y, elevación de la costura, peso del brazo.
   [.162,.632,.031,.076,.047,.08],
   [.171,.625,.04,.077,.045,.22],
   [.178,.617,.049,.078,.038,.34],
   [.182,.607,.054,.078,.029,.52],
   [.183,.589,.062,.072,.013,.8],
   [.18,.565,.061,.069,.002,1],
   [.18,.549,.058,.067,0,1],
   [.18,.529,.061,.068,0,1],
   [.18,.517,.06,.066,0,1],
   [.18,.516,.054,.061,0,1],
   // El dobladillo regresa hacia el bíceps. Con el codo flexionado
   // también debe cerrar la cara interior de la manga.
   [.18,.519,.031,.032,0,1],
   [.18,.525,.027,.028,0,1]
 ]
 for(const [j,[x,z,w,d,r,weight]] of transitions.entries()){
   if(medium&&(j===0||j===2||j===5||j===6||j===9||j===11))continue
   const start=pts.length/3
   for(let i=0;i<ring.length;i++){
     const t=2*Math.PI*(i-span)/ring.length
     const pleat=1+.022*Math.sin(t*5+z*6)+.015*Math.cos(t*7-z*4)
     vertex(x-w*Math.cos(t)*pleat,d*Math.sin(t)*pleat,z-r*Math.cos(t),i/ring.length,weight)
     const next=(i+1)%ring.length
     quad(ring[i],ring[next],start+i,start+next)
   }
   for(let i=0;i<ring.length;i++)ring[i]=start+i
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pts,3))
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 g.setAttribute('influence',new T.Float32BufferAttribute(influence,1))
 g.setAttribute('pivotZ',new T.Float32BufferAttribute(new Float32Array(influence.length),1))
 g.setIndex(idx)
 g.computeVertexNormals()
 // Compartir la normal en la costura central de las dos mitades.
 for(let row=0;row<rows.length;row++){
   for(const i of [row*cols,row*cols+width])g.attributes.normal.setX(i,0)
 }
 g.userData.pivot=0
 g.userData.woven=true
 return g
}

function tailored(fit,medium){
 if(medium)fit='recto'
 const key=fit+medium
 if(cache.has(key))return cache.get(key)
 const rows=profile(fit)
 const shirt=shape(medium?rows.filter((_,i)=>![1,4,6,8,11,14].includes(i)):rows,medium?15:28,.025,true)
 const width=medium?10:16
 // Muestrear las aristas reales, incluidos sus pliegues. Una elipse
 // ideal dejaría tirantes y botones suspendidos al mirarlos de perfil.
 const seam=rows.map(([z,w,d,offset=0])=>Array.from({length:width+1},(_,i)=>{
   const a=(i/width-.5)*Math.PI,r=wrinkle(a,z)
   return [w*Math.cos(a)*r,offset+d*Math.sin(a)*r]
 }))
 // Cada cuadrilátero de la camisa está partido en la diagonal de abajo
 // a la derecha a arriba a la izquierda. El patrón conserva esa diagonal
 // al interpolar el perfil y nunca se prolonga dentro del hueco de la manga.
 const lerp=T.MathUtils.lerp
 function course(z,back=false,full=false){
   const row=Math.max(1,rows.findIndex(([a])=>a>=z))
   const limit=full?width:width/2-(z>=.574&&z<=.688?(medium?2:3):0)
   const t=T.MathUtils.clamp((z-rows[row-1][0])/(rows[row][0]-rows[row-1][0]),0,1)
   const section=[]
   for(let j=0;j<=limit;j++){
     const col=back?width-j:j
     const [x,y]=seam[row-1][col],[u,v]=seam[row][col]
     section.push([lerp(x,u,t),lerp(y,v,t)])
     if(j<limit&&t>0&&t<1){
       const [a,b]=seam[row-1][back?col:col+1],[c,d]=seam[row][back?col-1:col]
       section.push([lerp(a,c,t),lerp(b,d,t)])
     }
   }
   return section
 }
 function depth(section,x){
   for(let i=1;i<section.length;i++){
     const [left,y]=section[i-1],[right,end]=section[i]
     if(x<=right)return lerp(y,end,(x-left)/(right-left))
   }
   return section[section.length-1][1]
 }
 const front=(x,z)=>depth(course(z),Math.abs(x))
 // Sobre el trapecio el patrón pasa por la parte superior de la camisa
 // hasta la espalda. Se calcula una vez por talla y nivel de detalle.
 const top=[],ray=new T.Ray(new T.Vector3(),new T.Vector3(0,0,-1)),hit=new T.Vector3()
 const pt=(j,i)=>new T.Vector3(...seam[j][i],rows[j][0])
 for(let j=14;j<rows.length-1;j++)for(let i=0;i<width;i++){
   const a=pt(j,i),b=pt(j,i+1),c=pt(j+1,i),d=pt(j+1,i+1)
   top.push([a,b,c],[c,b,d])
 }
 function shoulderHeight(x,y,base){
   ray.origin.set(Math.abs(x),y,1)
   for(const [a,b,c] of top){
     if(ray.intersectTriangle(a,b,c,false,hit))return Math.max(base,hit.z)
   }
   return base
 }
 // Cada paño cruza las filas de la camisa, incluidos los pliegues de la
 // cintura. El borde vuelve hacia dentro, dando grosor a tapetas y bolsillos.
 function panel(strips,side,back=false,wrap=false){
   const grid=[]
   const add=(z,c,w,gap)=>{
     const section=course(z,back),maxX=section[section.length-1][0]-.001
     let low=Math.max(-maxX,c*side-w),high=Math.min(maxX,c*side+w)
     if(wrap&&z<=.574){
       // La costura lateral nace bajo la sisa y cierra el chaleco hasta
       // la cintura. Repartir aquí el ancho evita estirar la última cara.
       const edge=maxX*(z===.574?.975:.807)
       if(side<0)low=-edge
       else high=edge
     }
     grid.push(u=>{
       const x=lerp(low,high,u),ground=depth(section,Math.abs(x)),k=back?1:-1
       const y=ground+k*gap*((medium?.486:.352)+.069*Math.sin(Math.PI*u))
       return [x,y,z,ground-.00065*k,z,high-low]
     })
   }
   for(let j=0;j<strips.length;j++){
     const [z,center,w,gap=.003]=strips[j]
     if(j){
       const [prev,c,r,d=.003]=strips[j-1]
       for(const [level] of rows){
         if(level<=prev||level>=z)continue
         const t=(level-prev)/(z-prev)
         add(level,lerp(c,center,t),lerp(r,w,t),lerp(d,gap,t))
       }
     }
     add(z,center,w,gap)
   }
   return grid
 }
 function pattern(pieces,sides=[1],divisions=6,back,wrap=false){
   const positions=[],uv=[],indices=[]
   for(const side of sides)for(const strips of pieces){
     const grid=panel(strips,side,false,wrap)
     if(back){
       const rear=panel([...back,strips.at(-1)],side,true,wrap).reverse()
       const a=grid.at(-1),b=rear[0],steps=medium?4:8
       for(let i=1;i<steps;i++)grid.push(u=>{
         const [x,start,z,,,width]=a(u)
         const y=lerp(start,b(u)[1],i/steps)
         const h=shoulderHeight(x,y,z)
         return [x,y,h+(medium?.0047:.0036),y,h-.00065,width]
       })
       grid.push(...rear)
     }
     const edge=[],returnTo=[]
     const base=positions.length/3,cols=divisions+1
     for(let j=0;j<grid.length;j++){
       for(let i=0;i<cols;i++){
         const u=i/divisions
         const [x,y,z,underY,underZ,width]=grid[j](u)
         const k=positions.length/3
         positions.push(x,y,z)
         // Distancia de costura en el segundo canal UV, reservada al
         // patrón. Los cuerpos de manga y otras telas usan su v habitual.
         uv.push(Math.atan2(y,x)/(Math.PI*2),-2+width*Math.min(u,1-u))
         if(!medium)returnTo.push([underY,underZ])
         if(i&&j)indices.push(k-cols-1,k-cols,k-1,k-1,k-cols,k)
       }
     }
     const last=base+(grid.length-1)*cols
     if(wrap){
       const cuts=medium?5:9,offset=side>0?divisions:0
       let previous
       for(let j=0;j<grid.length;j++){
         const a=base+j*cols+offset,b=last-j*cols+offset
         const z=positions[a*3+2]
         if(z>.574)break
         const contour=course(z,false,true)
         const ids=[a]
         for(let i=1,k=1;i<cuts;i++){
           const t=i/cuts
           const y=lerp(positions[3*a+1],positions[3*b+1],t)
           while(k<contour.length-1&&contour[k][1]<y)k++
           const [x0,y0]=contour[k-1],[x1,y1]=contour[k]
           const x=lerp(x0,x1,(y-y0)/(y1-y0))+(medium?.0075:.0048)
           ids.push(positions.length/3)
           const arch=z===.574?.019*Math.sin(Math.PI*t):0
           positions.push(side*(x-.22*arch),y,z-arch)
           uv.push((side<0?.5:0)+side*Math.atan2(y,x)/(2*Math.PI),-2+.083*Math.min(t,1-t))
         }
         ids.push(b)
         if(previous)for(let i=0;i<cuts;i++){
           const l=previous[i],r=previous[i+1],u=ids[i],v=ids[i+1]
           if(side>0)indices.push(l,r,u,u,r,v)
           else indices.push(l,u,r,u,v,r)
         }
         previous=ids
       }
     }
     // Al pasar a detalle medio, la vuelta interior del dobladillo
     // ocupa menos de un píxel. El pespunte exterior sigue en la tela.
     if(medium)continue
     for(let i=0;i<divisions;i++)edge.push(base+i)
     for(let i=base+divisions;i<last+divisions;i+=cols)edge.push(i)
     for(let i=divisions;i>0;i--)edge.push(last+i)
     for(let i=last;i>base;i-=cols)edge.push(i)
     const inside=positions.length/3
     for(const [i,a] of edge.entries()){
       const next=(i+1)%edge.length,b=edge[next]
       positions.push(positions[3*a],...returnTo[a-base])
       uv.push(uv[2*a],-2)
       indices.push(a,inside+i,b,b,inside+i,inside+next)
     }
   }
   const geo=new T.BufferGeometry()
   geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
   geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
   geo.setIndex(indices);geo.computeVertexNormals();geo.userData.woven=true
   return geo
 }
 const both=[-1,1]
 const placket=pattern([rows.slice(2,16).map(([z])=>[z,0,.009])],[1],3)
 const flap=pattern([[
   [.656,.056,.001,.009],[.665,.052,.015,.011],
   [.683,.045,.034,.011],[.696,.05,.033,.014],[.706,.05,.022,.017]
 ]],both,medium?4:6)
 const pocket=pattern([[
   [.502,.078,.005,.009],[.516,.078,.043,.01],[.551,.078,.044,.009],
   [.582,.078,.045,.009],[.585,.078,.043,.006]
 ]])
 const bib=pattern([[
   [.383,0,.134,.003],[.389,0,.134,.015],[.398,0,.134,.019],
   [.411,0,.133,.016],[.424,0,.131,.015],[.441,0,.126,.013],
   [.483,0,.112,.012],[.528,0,.107,.014],[.574,0,.104,.014],
   [.61,0,.106,.013],[.62,0,.106,.013]
 ]],[1],medium?8:14)
 const straps=pattern([[
   [.59,.083,.014,.011],[.621,.082,.014,.016],[.653,.088,.015,.012],
   [.675,.096,.015,.013],[.693,.106,.014,.014]
 ]],both,medium?2:4,[
   [.383,.117,.014,.003],[.395,.117,.014,.014],[.527,.074,.015,.014],
   [.602,.082,.015,.014],[.665,.097,.015,.014]
 ])
 const apronPocket=pattern([[
   [.454,0,.05,.023],[.472,0,.077,.022],[.534,0,.077,.022],[.541,0,.075,.024]
 ]],[1],9)
 const vest=pattern([[
   [.405,.08,.049,.011],[.415,.076,.063,.012],[.441,.08,.066,.013],
   [.483,.08,.059,.015],[.528,.08,.063,.015],[.574,.08,.071,.013],
   [.6,.078,.061,.016],[.628,.091,.054,.016],[.655,.104,.047,.015],
   [.678,.108,.033,.017],[.692,.106,.023,.018]
 ]],both,medium?4:8,[
   [.405,.062,.062,.012],[.415,.071,.071,.013],[.441,.071,.071,.014],
   [.483,.065,.065,.014],[.528,.067,.067,.014],[.574,.071,.071,.015],
   [.628,.069,.069,.016],[.651,.069,.069,.015],[.667,.082,.052,.015],
   [.68,.098,.032,.015]
 ],true)
 const pockets=pattern([[
   [.424,.079,.035,.025],[.438,.08,.044,.026],[.479,.082,.046,.024],
   [.49,.082,.045,.026]
 ]],both)
 const sling=pattern([[
   [.398,.129,.011,.014],[.423,.109,.014,.023],[.442,.09,.015,.018],
   [.483,.052,.015,.017],[.528,.013,.015,.016],[.57,-.023,.016,.015],
   [.612,-.058,.015,.014],[.653,-.091,.015,.014],[.68,-.112,.015,.011],
   [.694,-.104,.012,.011]
 ]],[1],medium?2:4,[
   [.392,.145,.009,.012],[.405,.131,.016,.014],[.479,.079,.016,.016],
   [.572,-.022,.016,.016],[.655,-.094,.015,.014],[.68,-.107,.013,.012]
 ])
 const school=pattern([[
   [.448,.112,.008,.006],[.48,.101,.018,.006],[.53,.094,.018,.012],
   [.577,.09,.019,.011],[.627,.092,.019,.012],[.655,.099,.019,.015],
   [.68,.11,.018,.014],[.693,.106,.014,.011]
 ]],both,medium?2:4,[
   [.583,.091,.016,.008],[.647,.091,.018,.014],[.672,.106,.018,.013]
 ])
 const shoulders=[shoulder(rows,-1,medium),shoulder(rows,1,medium)]
 const result={shirt,shoulders,front,flap,placket,pocket,bib,straps,apronPocket,vest,pockets,sling,school}
 cache.set(key,result)
 return result
}

function fitFor({teen,build,f}){return teen?'recto':build>=6?'ancho':f?'entallado':'recto'}
export function outfit(look,body,part,globe,box,medium,field){
 const {id,shirt,trim,pants,style,f,skirt,teen,build}=look
 const cut=tailored(fitFor(look),medium)
 const apply=(geo,color)=>part(body,geo,color,0,0,0,1,1,1)
 const denim=0x35516b,linen=0xd9c79e
 const tee=teen||style===1||style===4
 const edging=tee?shirt:new T.Color(shirt).lerp(new T.Color(0xede1c1),.054).getHex()
 const jacket=!teen&&style===0
 const apron=!teen&&(style===3||style===6)
 const pouch=!teen&&style===4
 if(!field)apply(cut.shirt,shirt).name='camisa'
 apply(tee?round:collar,edging)
 if(!tee)apply(cut.flap,edging)
 const belt=apply(medium?bandSmall:band,skirt?trim:0x583d2d)
 belt.name='cinturón'
 const buckle=!skirt&&!medium&&part(body,box,0xb79461,0,-.126,.374,.035,.008,.018)
 const yoke=field&&apply(medium?waistSmall:waist,skirt?trim:pants)
 if(yoke)yoke.name='cintura'
 const pouchParts=[]
 if(apron){
   const color=style===3?denim:linen
   apply(cut.bib,color)
   apply(cut.straps,color).name='tirantes de delantal'
   if(!medium){
     apply(cut.apronPocket,style===3?0x406281:0xb4a47b)
     for(const k of [-1,1])globe(body,0xc6a765,k*.083,cut.front(.083,.609)-.0076,.609,.0056)
   }
 }else if(jacket){
   const color=build%2?0x48624e:denim
   apply(cut.vest,color).name='chaleco'
   if(!medium)apply(cut.pockets,build%2?0x566d54:0x405f7d)
 }else if(!tee&&!medium)apply(cut.pocket,shirt)
 if(!tee&&!apron&&!medium){
   apply(cut.placket,shirt)
   for(const z of [.425,.48,.532,.586,.638]){
     globe(body,0xdbcaa2,0,cut.front(0,z)-.0025,z,.0055,.003,.004)
   }
 }
 if(pouch||teen&&id%3!==1){
   const school=teen
   apply(school?cut.school:cut.sling,school?trim:0xd1b079).name=school?'tirantes escolares':'correa de bolso'
   for(const g of [bag,bagTrim]){
     const color=g===bag?(school?trim:0x855431):(school?pants:0x9d663a)
     const item=school?part(body,g,color,0,.145,.548,1.72,1.54,1.59):
       part(body,g,color,.145,-.084,.362,1,1,1)
     item.rotation.z=school?0:.66
     if(!medium&&g===bagTrim)globe(item,0xb99a62,0,school?.049:-.049,.02,.008,.004,.009)
     if(!school){
       item.name=g===bag?'bolso':'ribete del bolso'
       pouchParts.push(item)
     }
   }
 }
 if(!field)return
 let mounted=false
 const fit=medium?'recto':fitFor(look)
 const width=fit==='entallado'?.932:fit==='ancho'?1.051:.981
 const depth=fit==='entallado'?.906:fit==='ancho'?1.048:.973
 const panels=[]
 return (riding,legs)=>{
   // El bolso sigue la flexión visible de la cadera sin rozar el terreno.
   const low=1-T.MathUtils.smoothstep(legs[0].position.z,.067,.244)
   if(pouchParts.length){
     for(const item of pouchParts){
       if(riding)item.position.set(.018*.705,-.153*.706,.586)
       else item.position.set((.145+.07*low)*.705,(-.084+.123*low)*.706,.362+.08*low)
       item.rotation.z=riding?.24:.66+.97*low
     }
   }
   // La pretina cubre la unión con la pierna, también al agacharse.
   // Subirla dentro del torso evita desplazar la articulación de la cadera.
   const bend=riding?1:.73*T.MathUtils.smoothstep(body.rotation.x,.072,.73)
   const rise=skirt?.023+.061*bend:.016+.068*bend
   const x=T.MathUtils.lerp(.982,width,bend),y=T.MathUtils.lerp(.983,depth,bend)
   const lower=riding?.31:.323+.017*low
   const height=(.374+rise-lower)/.148
   yoke.position.z=lower-.31*height
   const over=T.MathUtils.lerp(.905,1,riding?1:skirt?0:bend)
   yoke.scale.set(.705*x*over,.706*y*over,height)
   belt.position.z=rise
   belt.scale.set(.705*1.083*x,.706*1.116*y,1)
   if(buckle)buckle.position.set(0,-.126*.706*1.116*y,.374+rise)
   if(!!riding===mounted)return
   mounted=!!riding
   // El pliegue sobre el asiento usa el contorno completo, incluso con
   // el cuerpo simplificado. El relieve del muslo cambia al pedalear.
   if(medium)yoke.geometry=mounted?waist:waistSmall
   if(mounted&&skirt&&!panels.length){
     for(const leg of legs){
       const drape=part(leg,medium?gatheredSmall:gathered,trim,0,0,0,1,1,1)
       drape.name='falda recogida'
       panels.push(drape)
     }
   }
   for(const panel of panels)panel.visible=mounted
 }
}

export function shirtSleeve(look,body,arm,k,part,medium,field,batched){
 if(field){
   const geo=tailored(fitFor(look),medium).shoulders[k>0?1:0]
   const shirt=part(body,geo,look.shirt,.18*k,0,.654,1,1,1)
   shirt.name='camisa'
   return fitLimb(shirt,arm,batched)
 }
 part(arm,medium?shortSleeve:sleeve,look.shirt,0,0,0,1,1,1)
}

// Medidas locales de sombreros y gorra. Tejido de paja y cintas de dos tonos,
// con el ala fina, una caída delantera y dos costados ligeramente levantados.
function hatPieces(medium){
 const key='sombreros'+medium
 if(cache.has(key))return cache.get(key)
 const n=medium?20:42
 const brim=shape([
   [.087,.139,.16],[.082,.213,.222],[.079,.282,.27],
   [.085,.317,.304],[.091,.318,.305],[.088,.284,.271],
   [.09,.212,.221],[.095,.137,.155]
 ],n,0,true)
 const p=brim.attributes.position
 for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i)
   p.setZ(i,p.getZ(i)+.36*x*x+.057*y-.067*y*y)
 }
 brim.computeVertexNormals()
 const crown=shape([
   [.086,.16,.177],[.116,.162,.178],[.151,.156,.174],
   [.183,.15,.168],[.211,.14,.158],[.228,.137,.153],
   [.242,.118,.14],[.237,.081,.104],[.233,0,0]
 ],n,.008,true)
 const ribbon=shape([
   [.093,.163,.18],[.102,.164,.182],[.126,.163,.18],[.132,.161,.178]
 ],n,.006,true)
 const accent=shape([
   [.147,.159,.176],[.154,.157,.175],[.154,.143,.162],
   [.167,.141,.161],[.167,.155,.173],[.172,.154,.172]
 ],n,.006,true)
 const cap=shape([
   [.076,.148,.169],[.085,.156,.174],[.105,.155,.173],
   [.143,.139,.161,.008],[.181,.112,.13,.009],[.208,.072,.09,.008],
   [.231,.0,.0,.008]
 ],n,.014,true)
 const points=[],uv=[],idx=[]
 for(let j=0;j<=4;j++){
   for(let i=0;i<=n;i++){
     const u=i/n,v=j/4,t=2*u-1
     const x=.147*t
     const y=-.105+.026*t*t-v*Math.sqrt(1-t*t)*.163
     const z=.098-.03*v-.033*t*t-.008*v*v
     points.push(x,y,z);uv.push(.27*u,z)
     const k=points.length/3
     if(i&&j){
       const a=k-n-3,b=k-n-2,c=k-2,d=k-1
       idx.push(a,c,b,c,d,b)
     }
   }
 }
 const peak=new T.BufferGeometry()
 peak.setAttribute('position',new T.Float32BufferAttribute(points,3))
 peak.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 peak.setIndex(idx);peak.computeVertexNormals();peak.userData.woven=true
 const underside=peak.clone()
 const index=underside.index.array
 for(let i=0;i<index.length;i+=3)[index[i],index[i+1]]=[index[i+1],index[i]]
 underside.computeVertexNormals()
 const result={brim,crown,ribbon,accent,cap,peak,underside}
 cache.set(key,result)
 return result
}

export function hatModel(look,head,part,globe,medium){
 const {hat,shirt,trim,id}=look
 if(!hat)return
 const h=hatPieces(medium)
 const bright=hat===1?[0xd8ae68,0xd7bd8b,0xc2945d][id%3]:0xead3a3
 const band=hat===1?(id%2?0x544432:0x593425):0x302a24
 const place=(g,color,z=0)=>part(head,g,color,0,.003,z,1,1,1)
 if(hat===2){
   place(h.cap,trim)
   place(h.peak,trim)
   place(h.underside,0x343c36,-.003)
   if(!medium)globe(head,shirt,0,.009,.23,.011,.01,.008)
 }else{
   const brim=place(h.brim,bright)
   const width=hat===3?1.08:id%2?.91:1.07
   brim.scale.set(width,width,1)
   brim.rotation.x=(id%3-1)*.044
   place(h.crown,bright)
   place(h.ribbon,band)
   if(!medium&&(hat===3||id%2===0))place(h.accent,band)
 }
}

// Casco abierto. La misma carcasa envuelve la nuca y los oídos. El borde
// de goma sigue la abertura y el barboquejo pasa por debajo del mentón.
function helmetParts(medium){
 const key='casco'+medium
 if(cache.has(key))return cache.get(key)
 const n=medium?18:32
 function shell(rows){
   const geo=shape(rows,n)
   const p=geo.attributes.position
   for(let i=0;i<p.count;i++){
     const y=Math.sin(2*Math.PI*i/n),z=p.getZ(i)
     const eye=T.MathUtils.smoothstep(-y,.23,.74)
     const neck=T.MathUtils.smoothstep(y,.33,.83)
     const drop=.165*(1-eye)-.041*neck
     p.setZ(i,z-drop*(1-T.MathUtils.smoothstep(z,.072,.19)))
   }
   geo.computeVertexNormals()
   return geo
 }
 const outer=shell([
   [.072,.182,.189,.008],[.084,.193,.199,.008],[.11,.195,.201,.008],
   [.157,.19,.196,.009],[.192,.169,.181,.009],[.227,.121,.142,.009],
   [.245,.077,.096,.009],[.252,.032,.041,.009],[.254,0,0,.009]
 ])
 const rim=shell([
   [.11,.091,.104,.008],[.095,.162,.169,.008],[.071,.17,.18,.008],[.064,.19,.197,.008],
   [.074,.195,.203,.008],[.084,.194,.203,.008],[.088,.19,.195,.008]
 ])
 const piping=shell([[.092,.195,.202,.008],[.101,.196,.203,.008]])
 const strap=new T.TubeGeometry(new T.CatmullRomCurve3([
   [-.164,-.03,-.064],[-.126,-.062,-.123],[-.091,-.086,-.17],
   [0,-.092,-.19],[.091,-.086,-.17],[.126,-.062,-.123],[.164,-.03,-.064]
 ].map(([x,y,z])=>new T.Vector3(x,y,z))),medium?12:20,.009,medium?4:6)
 strap.scale(1,1.10,1)
 const h=hatPieces(medium)
 const result={outer,rim,piping,strap,peak:h.peak,underside:h.underside}
 cache.set(key,result)
 return result
}

export function helmetModel(look,head,part,globe,medium){
 const helmet=new T.Group()
 helmet.name='casco'
 head.add(helmet)
 const h=helmetParts(medium),black=0x20272d
 const coat=look.n%2?0x214853:0x923c28
 for(const [geometry,color] of [[h.outer,coat],[h.rim,black],[h.piping,0xf7c055],[h.strap,black]]){
   part(helmet,geometry,color,0,0,0,1,1,1)
 }
 part(helmet,h.peak,black,0,-.011,.041,1.18,1.042,.73)
 part(helmet,h.underside,black,0,-.011,.038,1.18,1.042,.73)
 for(const k of [-1,1]){
   globe(helmet,black,k*.185,-.048,.016,.018,.036,.034)
   if(!medium)globe(helmet,0xbdbcac,k*.201,-.048,.017,.004,.015,.014)
 }
 return helmet
}

// El bebé reposa sobre un cojín con la cabeza apoyada. El tejido cubre el
// tronco y los pies sin recurrir a las proporciones o al andar del adulto.
const wrap=shape([
 [.105,.004,.002],[.112,.104,.092],[.154,.134,.104],[.205,.143,.106],
 [.318,.131,.104],[.415,.138,.102],[.484,.149,.114],[.534,.123,.095],
 [.564,.096,.078],[.573,.052,.06],[.574,.005,.006]
],22,.024,true)
const folds=shape([
 [.274,.135,.107],[.301,.138,.109],[.368,.142,.109],[.381,.139,.106]
],22,.026,true)
const cushion=shape([
 [-.071,.122,.269,0,.64],[-.064,.203,.353,0,.66],
 [-.039,.215,.365,0,.62],[.02,.204,.342,0,.65],
 [.057,.169,.311,0,.74],[.065,.12,.239,0,.79],[.066,.001,.001]
],24,.012,true)
export function swaddle(look,root,body,head,part){
 const scale=look.age===0?.86:1
 head.position.set(0,-.012,.622)
 head.scale.set(.622,.651,.585)
 body.scale.setScalar(scale)
 body.rotation.x=-1.17
 body.position.set(0,-.363*scale,.157)
 part(body,wrap,0xefe4ca,0,0,0,1,1,1)
 part(body,folds,look.shirt,0,0,0,1,1,1)
 const pad=part(root,cushion,look.trim,0,-.015,.112,scale,scale,1)
 pad.rotation.x=.203
}
