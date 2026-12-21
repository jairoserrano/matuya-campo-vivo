// Mallas de calle. +X mira al frente y +Z hacia arriba. Las dimensiones
// se expresan en unidades del visor, con 3,2 m/u como en las colisiones.
// En el cuerpo articulado el origen X coincide con la base del cuello.
import * as T from 'three'
import {milking} from './medidas.js'

export const bovineNeck={x:.188,z:.335,reach:.178,rise:.011}
export const avianNeck={x:.029,z:.083,reach:.029,rise:.059}

const {sin,cos,PI}=Math
const hide=0xece3d7,plumes=0xefdfc4,beak=0xce8832,comb=0xaf2f25,iris=0x1a1310
// 0 color local, 1 capa de la vaca, 2 plumaje, 3 remeras, 4 pelo y 5 cara.
function build(name,joint){
 const pos=[],tints=[],types=[],weight=[],index=[]
 const color=new T.Color()
 function vertex(x,y,z,hex,lum,type,hinge){
   pos.push(x-(joint?.x||0),y,z)
   color.setHex(hex)
   tints.push(color.r*lum,color.g*lum,color.b*lum)
   types.push(type);weight.push(hinge)
   return types.length-1
 }
 // Centro xyz, radios de la sección perpendicular al eje, peso de giro.
 // En una caña vertical los radios están sobre X e Y. En un lomo, Y y Z.
 function sections(axis,rows,n,ink,type=0){
   let last
   for(const [x,y,z,u,v,w=0] of rows){
     const row=[]
     if(!u&&!v)row.push(...Array(n).fill(vertex(x,y,z,ink,.93,type,w)))
     else for(let j=0;j<n;j++){
       const a=j*2*PI/n,c=cos(a)*u,s=sin(a)*v
       const dx=axis===0?0:axis===1?s:c
       const dy=axis===1?0:axis===0?c:s
       const dz=axis===2?0:axis===0?s:c
       row.push(vertex(x+dx,y+dy,z+dz,ink,.92+(axis===2?.05*cos(a):.12*Math.sign(dz)),type,w))
     }
     if(last)for(let j=0;j<n;j++){
       const k=(j+1)%n
       if(last[j]!==last[k])index.push(last[j],last[k],row[j])
       if(row[j]!==row[k])index.push(last[k],row[k],row[j])
     }
     last=row
   }
   return types.length
 }
 const x=(rows,n,ink,type)=>sections(0,rows,n,ink,type)
 const y=(rows,n,ink,type)=>sections(1,rows,n,ink,type)
 const z=(rows,n,ink,type)=>sections(2,rows,n,ink,type)
 function detail(cx,cy,cz,rx,ry,rz,ink,n=7,type=0){
   x([[-1,0],[-.67,.74],[0,1],[.67,.74],[1,0]].map(([s,r])=>[cx+rx*s,cy,cz,ry*r,rz*r]),n,ink,type)
 }
 function finish(){
   const g=new T.BufferGeometry()
   g.name='agricultura/'+name
   g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
   g.setAttribute('color',new T.Float32BufferAttribute(tints,3))
   g.setAttribute('coat',new T.Float32BufferAttribute(types,1))
   if(joint){
     g.setAttribute('influence',new T.Float32BufferAttribute(weight,1))
     g.setAttribute('pivotZ',new T.Float32BufferAttribute(new Float32Array(weight.length).fill(joint.z),1))
     g.userData.pivot=joint.z
   }
   g.setIndex(index)
   g.computeVertexNormals()
   g.computeBoundingBox()
   return g
 }
 return {x,y,z,detail,finish}
}

// En la unión de las extremidades con el tronco, interpolar la luz del
// pelaje a partir de los vértices vecinos. Solo al construir la malla.
function blendLegs(g,trunk){
 const {position,normal,color,coat}=g.attributes
 const a=new T.Vector3(),b=new T.Vector3(),n=new T.Vector3(),c=new T.Vector3()
 const range=.062**2
 for(let i=trunk;i<position.count;i++){
   if(coat.getX(i)!==1||position.getZ(i)<.16)continue
   a.fromBufferAttribute(position,i)
   n.setScalar(0);c.setScalar(0)
   let total=0,min=range
   for(let j=0;j<trunk;j++){
     const d=a.distanceToSquared(b.fromBufferAttribute(position,j))
     if(d>=range)continue
     const w=(range-d)**2
     n.addScaledVector(b.fromBufferAttribute(normal,j),w)
     c.addScaledVector(b.fromBufferAttribute(color,j),w)
     total+=w;min=Math.min(min,d)
   }
   if(!total)continue
   const k=1-T.MathUtils.smoothstep(min,.024**2,range)
   b.fromBufferAttribute(normal,i).lerp(n.normalize(),k).normalize()
   normal.setXYZ(i,b.x,b.y,b.z)
   b.fromBufferAttribute(color,i).lerp(c.divideScalar(total),k)
   color.setXYZ(i,b.x,b.y,b.z)
 }
 return g
}

function cowBody(){
 const {x,z,detail,finish}=build('res/cuerpo',bovineNeck)
 // Grupa, lomo, barriga, cruz, papada y cuello forman una sola superficie.
 const trunk=x([
   [-.271,0,.345,0,0],[-.263,0,.325,.055,.069],[-.242,0,.306,.088,.111],
   [-.208,0,.303,.102,.125],[-.173,0,.299,.103,.129],[-.105,0,.289,.096,.127],
   [-.034,0,.28,.1,.134],[.034,0,.279,.108,.136],[.102,0,.284,.103,.134],
   [.154,0,.295,.098,.13],[.193,0,.3,.092,.13,.03],[.219,0,.304,.083,.114,.15],
   [.242,0,.307,.066,.094,.32],[.263,0,.315,.06,.081,.57],[.298,0,.327,.055,.072,.8],
   [.332,0,.341,.052,.063,1],[.355,0,.346,.043,.054,1],[.374,0,.346,0,0,1]
 ],18,hide,1)
 for(const side of [-1,1])for(const leg of [-1,1]){
   const rear=leg===-1
   const u=(rear?-.195:.183)+(rear?-.014:.018)*side
   const v=side*.067
   // El corvejón trasero queda detrás del menudillo. La caña de la mano
   // baja casi recta desde la rodilla y termina en dos pezuñas hendidas.
   const stifle=rear?.027:-.01,hock=rear?-.017:.003
   z([
     [u,v,.016,.014,.013],[u-.007,v,.035,.015,.014],
     [u-.009,v,.052,.018,.015],[u+hock,v,.096,.014,.013],
     [u+hock,v,.113,.019,.018],[u+hock,v,.121,.021,.019],
     [u+hock+.005,v,.143,.019,.017],
     [u+(hock+stifle)*.5,v,.167,rear?.031:.021,.019],
     [u+stifle,v,.193,rear?.04:.027,.023],
     [u+stifle*.52,v,.232,rear?.06:.04,.032],
     [u,v*.90,.269,rear?.063:.045,.038],
     [u+(rear?.004:-.011),v*.76,.317,rear?.053:.037,.031],
     [u+(rear?.012:-.021),v*.59,.352,.021,.016],[u,v*.42,.373,0,0]
   ],10,hide,1)
   for(const half of [-1,1]){
     const w=v+half*.009
     z([[u+.008,w,0,.024,.008],[u+.006,w,.01,.023,.009],
       [u-.003,w,.026,.016,.008],[u-.004,w,.032,0,0]],7,0x352a25)
   }
 }
 // Las referencias de la ubre son las mismas que usan las manos y el cubo.
 const h=milking.height-milking.ground
 detail(-milking.back,0,h+.049,.082,.079,.048,0xd0a38b,12)
 for(const side of [-1,1])for(const s of [-1,1]){
   const u=-milking.back+s*milking.halfGrip,v=side*milking.side
   z([[u,v,h-.019,0,0],[u,v,h-.015,.005,.005],[u,v,h+.004,.007,.007],
     [u,v,h+.019,.009,.009],[u,v,h+.028,.014,.014]],7,0xc68e74)
 }
 return blendLegs(finish(),trunk)
}

function cowHead(){
 const {x,y,detail,finish}=build('res/cabeza',{x:0,z:0})
 // Superficie continua de la nuca al morro. El pliegue del labio y las
 // fosas se perfilan sobre esta misma superficie en el material.
 x([
   [-.062,0,.014,0,0],[-.045,0,.006,.047,.049],[-.023,0,0,.062,.063],
   [.007,0,.004,.064,.065],[.029,0,0,.061,.064],[.053,0,-.004,.053,.055],
   [.083,0,-.006,.04,.045],[.109,0,-.003,.039,.039],
   [.123,0,-.006,.043,.036],[.135,0,-.004,.048,.034],
   [.147,0,-.003,.047,.031],[.158,0,-.002,.039,.024],
   [.163,0,-.002,.022,.014],[.164,0,0,0,0]
 ],20,hide,5)
 for(const side of [-1,1]){
   const ear=[[-.008,.037,.013,.016,.014],[-.011,.054,.016,.018,.015],
     [-.014,.072,.021,.023,.013],[-.019,.087,.022,.024,.009],
     [-.025,.101,.018,.014,.006],[-.032,.109,.011,0,0]]
   if(side<0)ear.reverse()
   y(ear.map(([u,v,h,w,d])=>[u,v*side,h,w,d]),10,hide,4)
   // El párpado sigue el contorno lateral. El iris queda enmarcado
   // entre ambas comisuras, casi a ras de la piel.
   x([[.011,.058*side,.024,0,0],[.021,.059*side,.024,.006,.009],
     [.030,.058*side,.023,.007,.012],[.039,.055*side,.021,.006,.009],
     [.048,.052*side,.017,0,0]],8,0x402a20)
   detail(.031,side*.061,.021,.012,.005,.008,iris,8)
   detail(.034,side*.065,.024,.0022,.0014,.0018,0xf6e9c8,5)
 }
 // La mandíbula gira junto a la base de la oreja. Conservar el hocico
 // cerrado y continuo, con más libertad bajo el labio que en las mejillas.
 const g=finish(),{position,coat,influence}=g.attributes
 const {smoothstep}=T.MathUtils
 for(let i=0;i<position.count;i++)if(coat.getX(i)===5){
   const u=position.getX(i),h=position.getZ(i)
   influence.setX(i,smoothstep(u,.013,.112)*(1-smoothstep(h,-.028,-.003)))
 }
 return g
}

function cowTail(){
 const {z,finish}=build('res/cola')
 for(let i=0;i<5;i++){
   const dx=.008*cos(i*2.4),dy=.008*sin(i*2.4)
   z([[-.039+dx,dy,-.287+.004*i,0,0],[-.036+dx,dy,-.253,.006,.006],
     [-.034+.7*dx,dy*.7,-.228,.007,.007],[-.032,0,-.194,.005,.005]],5,i%2?0x332824:0x47392e)
 }
 z([[-.032,0,-.206,.006,.006],[-.027,0,-.156,.006,.007],
   [-.025,0,-.066,.008,.008],[-.017,0,-.021,.011,.01],[0,0,0,.014,.013]],8,hide,4)
 return finish()
}

function henBody(){
 const {x,z,finish}=build('gallina/cuerpo',avianNeck)
 x([
   [-.069,0,.103,0,0],[-.055,0,.089,.026,.028],[-.036,0,.078,.037,.04],
   [-.013,0,.073,.04,.041],[.007,0,.072,.039,.04],[.029,0,.076,.035,.039],
   [.047,0,.081,.028,.034],[.059,0,.084,.019,.025],[.066,0,.09,0,0]
 ],12,plumes,2)
 // El cuello nace dentro del buche. La zona de transición gira menos
 // que la nuca, conservando el volumen de la pechuga al picotear.
 z([[.029,0,.072,.029,.032],[.03,0,.088,.031,.031,.23],
   [.036,0,.105,.026,.027,.58],[.044,0,.12,.02,.021,.86],
   [.056,0,.141,.016,.017,1],[.058,0,.147,0,0,1]],11,plumes,2)
 for(const side of [-1,1]){
   const v=side*.016,u=side*.006
   z([[u-.004,v,.023,.006,.005],[u,v,.038,.013,.011],
     [u+.007,v,.057,.017,.015],[u,v,.069,.016,.013]],7,plumes,2)
   // Rémiges superpuestas sobre el ala, en el orden de sus extremos.
   for(let j=0;j<5;j++){
     const h=.061+.008*j,d=(.036+.0014*j)*side
     x([[-.059-.004*j,d*.63,h+.003,0,0],[-.048,d*.83,h,.004,.006],[-.038,d,h,.005,.007],
       [.002,d,h+.002,.005,.008],[.022,d*.78,h+.012,0,0]],5,0xb5a894,3)
   }
   x([[-.054,.031*side,.094,0,0],[-.027,.036*side,.088,.009,.021],
     [.003,.036*side,.086,.011,.023],[.022,.032*side,.089,.008,.019],
     [.035,.026*side,.09,0,0]],8,plumes,2)
 }
 for(let i=-2;i<=2;i++){
   const side=i*.011
   x([[-.091+.004*Math.abs(i),side,.141-.009*Math.abs(i),0,0],
     [-.088+.004*Math.abs(i),side,.136-.009*Math.abs(i),.005,.006],
     [-.074,side*.93,.122-.007*Math.abs(i),.008,.011],
     [-.054,side*.78,.106,.008,.016],[-.032,side*.52,.09,0,0]],6,0x827562,3)
 }
 return finish()
}

// Una misma caña y sus cuatro dedos para ambos lados. El extremo superior
// queda dentro del plumaje del muslo incluso al rascar la tierra.
function henFoot(){
 const {x,z,finish}=build('gallina/pata')
 z([[0,0,.003,.0034,.003],[-.003,0,.019,.0027,.0025],
   [-.004,0,.024,.0037,.003],[.001,0,.036,.003,.0026]],6,beak)
 for(let toe=-1;toe<=1;toe++){
   const length=toe?.017:.023,dy=toe*.01
   x([[-.003,0,.003,.003,.0026],[.012,dy*.6,.002,.0018,.0018],
     [length,dy,.0007,0,0]],5,beak)
 }
 x([[-.011,0,.0007,0,0],[-.006,0,.002,.0016,.0016],[0,0,.003,.003,.002]],5,beak)
 return finish()
}

function henHead(){
 const {x,detail,finish}=build('gallina/cabeza')
 x([[-.022,0,.001,0,0],[-.016,0,.002,.015,.018],[-.005,0,.003,.02,.022],
   [.008,0,.001,.02,.021],[.015,0,.001,.016,.013],[.021,0,.001,0,0]],11,plumes,2)
 x([[.014,0,.001,.008,.008],[.026,0,.0002,.006,.005],[.036,0,-.003,0,0]],7,0xe5a13a)
 x([[-.02,0,.022,0,0],[-.014,0,.025,.004,.007],[-.008,0,.022,.004,.006],
   [-.004,0,.026,.004,.011],[.001,0,.024,.004,.006],[.007,0,.025,.003,.008],
   [.013,0,.022,.003,.006],[.016,0,.017,0,0]],6,comb)
 for(const side of [-1,1]){
   detail(.012,side*.004,-.016,.006,.003,.009,comb,6)
   detail(.009,side*.018,.006,.005,.002,.005,0xa85322,6)
   detail(.009,side*.019,.006,.0034,.002,.0033,iris,6)
   detail(.01,side*.0205,.007,.0009,.0007,.0009,0xfffbdf,4)
 }
 return finish()
}

function stableCow(close){
 const {x,z,finish}=build('res/'+(close?'media':'lejana'))
 x([[-.27,0,.34,0,0],[-.267,0,.321,.052,.082],[-.202,0,.298,.106,.131],
   [.04,0,.28,.106,.132],[.19,0,.296,.103,.126],
   [.286,0,.32,.051,.063],[.356,0,.344,.053,.051],
   [.446,0,.284,.036,.034],[.474,0,.263,0,0]],close?9:5,hide,1)
 if(close)x([[.422,0,.285,.035,.03],[.452,0,.264,.041,.029],[.483,0,.251,0,0]],7,0xbf9182)
 for(const s of [-1,1])for(const side of [-1,1]){
   const u=.191*s,v=.066*side
   z([[u,v,0,.019,.017],[u-.01,v,.117,.017,.016],[u,v,.234,.047,.03]],close?6:3,hide,1)
 }
 return finish()
}

function stableHen(close){
 const {x,z,finish}=build('gallina/'+(close?'media':'lejana'))
 x([[-.083,0,.134,0,0],[-.051,0,.093,.028,.031],
   [.008,0,.071,.041,.044],[.05,0,.089,.026,.034],
   [.051,0,.131,.017,.024],[.072,0,.14,0,0]],close?7:4,plumes,2)
 if(close){
   x([[.047,0,.158,.005,.008],[.063,0,.159,.005,.009],[.069,0,.15,0,0]],5,comb)
   x([[.058,0,.139,.008,.007],[.089,0,.135,0,0]],5,beak)
 }
 for(const s of [-1,1])z([[0,s*.015,0,.004,.004],[0,s*.015,.052,.005,.005]],3,beak)
 return finish()
}

let set
export function ruralAnatomy(){
 if(!set)set={
   cow:cowBody(),skull:cowHead(),tail:cowTail(),hen:henBody(),beak:henHead(),foot:henFoot(),
   cows:[stableCow(false),stableCow(true)],hens:[stableHen(false),stableHen(true)]
 }
 return set
}
