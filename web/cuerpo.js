// Superficies de sección variable en el espacio del esqueleto. El frente
// apunta a −Y. La silueta, el volumen y los pliegues comparten vértices.
import * as T from 'three'

export function shape(rows,sides=16,fold=0,cloth=false){
 const pos=[],uv=[],index=[]
 for(let i=0;i<rows.length;i++){
   const [z,w,d,y=0,power=1]=rows[i]
   for(let j=0;j<sides;j++){
     const a=2*Math.PI*j/sides
     const r=1+fold*(.61*Math.sin(a*5+z*5)+.41*Math.cos(8*a-z*7))
     const axis=v=>Math.sign(v)*Math.abs(v)**power
     pos.push(w*r*axis(Math.cos(a)),y+d*r*axis(Math.sin(a)),z)
     uv.push(j/sides,z)
     const k=i*sides+j,l=i*sides+(j+1)%sides
     if(i)index.push(k-sides,l-sides,k,l-sides,l,k)
   }
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 geo.setIndex(index);geo.computeVertexNormals()
 geo.userData.woven=cloth
 return geo
}

export const face=shape([
 [-.184,.005,.007,-.059],[-.176,.049,.064,-.052],[-.151,.091,.101,-.033,.82],
 [-.111,.124,.131,-.015,.86],[-.077,.14,.144,-.008,.89],[-.041,.151,.152,-.001],
 [-.011,.15,.151,.004],[.022,.146,.153,.007],[.048,.148,.161,.006],
 [.096,.145,.155,.014],[.143,.115,.127,.017],[.176,.065,.076,.02],[.19,.001,.002,.023]
],24)
export const neck=shape([
 [.676,.099,.074],[.693,.089,.07],[.704,.074,.064,.001],
 [.719,.058,.057,.002],[.734,.053,.054,.003],[.753,.052,.055,.004],
 [.769,.054,.059,.005],[.793,.056,.061,.005],[.798,.006,.006]
],20)
export const neckSmall=shape([
 [.68,.098,.076],[.715,.061,.061,.002],[.756,.052,.056,.004],[.788,.055,.059,.004]
],10)
// Horma por secciones desde la puntera al talón. La base se conserva en
// z=−.043, la misma cota que usa la cinemática de apoyo, estribo y pedal.
function last(rows,n=16){
 const pos=[],idx=[]
 for(let j=0;j<rows.length;j++){
   const [y,w,bottom,top]=rows[j]
   for(let i=0;i<n;i++){
     const a=i*Math.PI*2/n
     const v=Math.sin(a),t=Math.sign(v)*Math.abs(v)**.72
     pos.push(w*Math.cos(a),y,(bottom+top-(top-bottom)*t)/2)
     if(j){
       const k=j*n+i,l=j*n+(i+1)%n
       idx.push(k-n,l-n,k,l-n,l,k)
     }
   }
 }
 // Cerrar las dos secciones extremas con sentidos opuestos. En la
 // silueta intermedia, la puntera y el talón son más anchos y dejaban
 // pasar el fondo a través del zapato y de la propia suela.
 const heel=(rows.length-1)*n
 for(let j=1;j<n-1;j++)idx.push(0,j+1,j,heel,heel+j,heel+j+1)
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 g.setIndex(idx);g.computeVertexNormals()
 return g
}
export const shoe=last([
 [-.109,.003,-.034,-.023],[-.103,.023,-.035,-.013],[-.092,.034,-.034,-.006],
 [-.071,.038,-.034,-.003],[-.056,.037,-.034,.002],[-.041,.035,-.034,.012],
 [-.028,.034,-.034,.023],[-.012,.033,-.034,.034],
 [.009,.033,-.034,.037],[.024,.03,-.034,.033],[.035,.022,-.034,.028],[.039,.004,-.035,.013]
])
export const sole=last([
 [-.112,.001,-.033,-.032],[-.106,.023,-.038,-.027],[-.095,.035,-.042,-.028],
 [-.074,.04,-.043,-.028],[-.039,.038,-.043,-.03],[-.019,.034,-.043,-.031],
 [.009,.035,-.043,-.031],[.026,.032,-.043,-.031],[.036,.023,-.043,-.03],[.041,.001,-.037,-.031]
])
export const shoeSmall=last([
 [-.108,.012,-.035,-.018],[-.093,.032,-.034,-.007],[-.077,.039,-.034,-.002],
 [-.047,.036,-.034,.008],[-.014,.033,-.034,.036],[.027,.029,-.034,.032],
 [.039,.006,-.035,.012]
],8)
export const soleSmall=last([
 [-.112,.006,-.033,-.031],[-.106,.024,-.038,-.027],[-.095,.035,-.042,-.028],
 [-.074,.04,-.043,-.029],[-.03,.036,-.043,-.03],[.036,.025,-.043,-.03],[.041,.006,-.037,-.032]
],8)
// El borde acolchado sigue a la pierna al inclinar la puntera. Con ello
// el tobillo entra en la abertura sin asomar entre los triángulos del cuero.
export const shoeCollar=shape([
 [-.222,.029,.033],[-.208,.034,.038],[-.193,.035,.041],
 [-.188,.035,.041],[-.186,.033,.039],[-.188,.027,.032]
],10)

export const lace=new T.TubeGeometry(new T.QuadraticBezierCurve3(
 new T.Vector3(-.018,0,-.004),new T.Vector3(0,0,.006),new T.Vector3(.018,0,-.004)),5,.0019,4,false)
export const clothSkirt=shape([
 [-.71,.62,.63],[-.86,.914,.92],[-.975,.981,.982],[-.997,.989,.99],
 [-1,.997,.997],[-.986,1,1],[-.97,.999,.996],[-.951,1,.998],
 [-.86,.976,.975],[-.75,.939,.943],[-.68,.918,.912],[-.576,.895,.884],
 [-.48,.872,.861],[-.403,.847,.825],[-.33,.818,.792],[-.237,.79,.755],
 [-.17,.768,.726],[-.125,.742,.716],[-.08,.726,.705],[-.04,.73,.708],[-.01,.7,.69],[0,.06,.07]
],36,.032,true)

export const skirtSmall=shape([
 [-.87,.918,.916],[-1,.997,.997],[-.937,.992,.992],
 [-.73,.939,.943],[-.58,.892,.878],[-.33,.818,.792],[-.17,.768,.726],[-.01,.7,.69],[0,.06,.07]
],16,.026,true)

// Las filas que atraviesan una articulación reciben un peso continuo.
// La rotación interpolada conserva el grosor en lugar de encoger el codo.
function limb(rows,z,radius,sides=12){
 const geo=shape(rows,sides)
 const pos=geo.attributes.position,weight=new Float32Array(pos.count)
 for(let i=0;i<pos.count;i++)weight[i]=T.MathUtils.smoothstep(z-pos.getZ(i),-radius,radius)
 geo.setAttribute('influence',new T.BufferAttribute(weight,1))
 geo.setAttribute('pivotZ',new T.BufferAttribute(new Float32Array(pos.count).fill(z),1))
 geo.userData.pivot=z
 return geo
}
// Ajustar la sección del antebrazo antes de girar el codo. Una escala de
// malla posterior al giro desplazaría la muñeca respecto a la palma.
function wrist(arm){
 const {position:p,normal:n}=arm.attributes
 const radial=new T.Vector3(),v=new T.Vector3()
 for(let i=0;i<p.count;i++){
   const influence=T.MathUtils.smoothstep(-p.getZ(i),.246,.266)
   if(!influence)continue
   radial.set(p.getX(i)*1.41,p.getY(i),0).normalize()
   v.fromBufferAttribute(n,i).lerp(radial,influence).normalize()
   n.setXYZ(i,v.x,v.y,v.z)
 }
 return arm
}
export const armSkin=wrist(limb([
 [-.29,.016,.019],[-.28,.0198,.0235],[-.274,.0202,.024],[-.25,.026,.03],
 [-.223,.039,.044,.003],[-.205,.042,.045,.003],[-.185,.041,.043,.002],
 [-.166,.039,.042,.003],[-.15,.042,.043,.003],[-.134,.045,.044],
 [-.126,.04,.041]
],-.166,.05).scale(.705,.706,1))
export const legSkin=limb([
 [-.46,.029,.033],[-.431,.031,.036],[-.396,.032,.036,.004],
 [-.371,.036,.041,.009],[-.338,.042,.046,.011],[-.311,.044,.048,.009],
 [-.287,.042,.044,.006],[-.263,.041,.043,.002],[-.238,.043,.049,-.003],
 [-.217,.044,.048,-.003],[-.193,.046,.05,-.002],[-.154,.049,.058],
 [-.107,.057,.064,.002],[-.062,.062,.069,.003],[-.024,.061,.065,.004],
 [-.002,.055,.056,.002],[.012,.043,.042,.002],[.02,.023,.024],[.023,.001,.001]
],-.238,.065)
export const legMedium=limb([
 [-.46,.029,.033],[-.397,.032,.036,.004],[-.318,.044,.048,.009],
 [-.273,.04,.045],[-.238,.043,.049,-.003],[-.195,.046,.052],
 [-.108,.057,.064,.002],[-.048,.062,.068,.004],[-.017,.06,.063,.003],
 [.007,.047,.05,.002],[.022,.001,.001]
],-.238,.065,8)
// Las dos piernas completas llevan pantalones. La falda independiza la
// sección inferior para que la piel conserve su propia superficie.
legSkin.userData.woven=legMedium.userData.woven=true
export const armMedium=wrist(limb([
 [-.291,.016,.019],[-.28,.0198,.0235],[-.273,.0205,.024],[-.223,.039,.044,.003],
 [-.196,.042,.045,.003],[-.166,.039,.042,.003],[-.138,.045,.045],[-.126,.04,.041]
],-.166,.05,8).scale(.705,.706,1))
// Siluetas intermedias. La rodilla continúa flexionando sobre el mismo
// eje con 72 triángulos en vez de las 408 caras de la pierna cercana.
export const legSmall=limb([
 [-.46,.033,.037],[-.333,.043,.047,.01],[-.27,.042,.043],
 [-.238,.044,.048,-.003],[-.20,.045,.05],[-.064,.065,.071],
 [.024,.045,.044]
],-.238,.065,6)
export const tunicSmall=shape([
 [-.024,.115,.088],[.058,.109,.076],[.173,.112,.084],
 [.272,.143,.081],[.31,.068,.066],[.34,.041,.046]
],8)
export const boot=shape([
 [-.223,.028,.031],[-.21,.034,.039],[-.197,.037,.041],[-.167,.038,.042,.004],
 [-.11,.046,.051,.008],[-.076,.049,.052,.007],[-.058,.048,.05,.005],
 [-.054,.051,.053,.005],[-.05,.051,.053,.005],[-.049,.039,.041,.005]
],16)
export const bootBand=shape([
 [-.09,.047,.052,.007],[-.089,.05,.054,.007],
 [-.082,.051,.054,.007],[-.081,.047,.051,.007]
],16)

// Igualar el brillo del empeine y el borde del tobillo en el contorno
// que comparten. Los cordones y la puntera conservan su relieve.
for(const g of [shoe,shoeSmall,shoeCollar,boot]){
 const cuff=g===boot||g===shoeCollar
 const {position:p,normal:n}=g.attributes
 const radial=new T.Vector3(),current=new T.Vector3()
 const smooth=T.MathUtils.smoothstep
 for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
   const strength=cuff?1-smooth(z,-.199,-.187):smooth(z,.001,.019)*smooth(y,-.047,-.029)
   if(!strength)continue
   radial.set(x*1.2,y,.002).normalize()
   current.fromBufferAttribute(n,i).lerp(radial,strength).normalize()
   n.setXYZ(i,current.x,current.y,current.z)
 }
}

export function jointMaterial(base){
 const material=base.clone()
 const previous=base.onBeforeCompile
 material.customProgramCacheKey=()=>'cuerpo:articulado'
 material.onBeforeCompile=(shader,renderer)=>{
   previous.call(material,shader,renderer)
   shader.vertexShader=`
     attribute float influence;
     attribute vec4 jointRotation;
     attribute float pivotZ;
     vec3 rotateJoint(vec4 q,vec3 p){return p+2.*cross(q.xyz,cross(q.xyz,p)+q.w*p);}
   `+shader.vertexShader.replace('#include <beginnormal_vertex>',`
     #include <beginnormal_vertex>
     vec4 hinge=normalize(mix(vec4(0.,0.,0.,1.),jointRotation,influence));
     objectNormal=rotateJoint(hinge,objectNormal);
   `).replace('#include <begin_vertex>',`
     #include <begin_vertex>
     vec3 center=vec3(0.,0.,pivotZ);
     transformed=center+rotateJoint(hinge,transformed-center);
   `)
 }
 return material
}

// Los retratos y pasajeros estáticos no usan el lote articulado del mapa.
// Fijar su única pose con la misma interpolación, antes de agrupar el vehículo.
export function fitLimb(mesh,hinge,live,fold=null){
 const src=mesh.geometry
 if(live){
   mesh.userData.joint=hinge
   if(fold)return seated=>{mesh.geometry=seated?fold:src}
   return
 }
 const geo=mesh.geometry=src.clone()
 const {position,normal,influence}=src.attributes,z=src.userData.pivot
 const q=new T.Quaternion(),v=new T.Vector3()
 geo.userData.privatePose=true
 return seated=>{
   const normals=seated&&fold?fold.attributes.normal:normal
   const r=hinge.quaternion,s=r.w<0?-1:1
   for(let i=0;i<position.count;i++){
     const a=influence.getX(i)
     q.set(s*a*r.x,s*a*r.y,s*a*r.z,1-a+s*a*r.w).normalize()
     v.fromBufferAttribute(position,i);v.z-=z;v.applyQuaternion(q)
     geo.attributes.position.setXYZ(i,v.x,v.y,v.z+z)
     v.fromBufferAttribute(normals,i).applyQuaternion(q)
     geo.attributes.normal.setXYZ(i,v.x,v.y,v.z)
   }
   geo.attributes.position.needsUpdate=geo.attributes.normal.needsUpdate=true
   geo.boundingSphere=null
 }
}

export function threads(material,hair=false){
 material.customProgramCacheKey=()=>hair?'cabello':'tejido'
 material.onBeforeCompile=shader=>{
   const thread=hair?'vec2(uv.x*138.+.29*sin(uv.y*7.+uv.x*32.),uv.y)':'vec2(uv.x*147.,position.z*172.+uv.x*34.)'
   shader.vertexShader='varying vec2 thread; varying float piping;\n'+shader.vertexShader.replace('#include <begin_vertex>',
     '#include <begin_vertex>\n thread='+thread+'; piping=uv.y< -1.?uv.y+2.:1.;')
   const finish=hair?`
     float strands=cos(thread.x*6.283185);
     float locks=cos(thread.x*.637+1.18*sin(thread.y*6.+thread.x*.235));
     float fade=1.-smoothstep(.54,4.5,area.x);
     float glint=sin(thread.y*3.14159);
     diffuseColor.rgb*=.81+.16*thread.y+.18*glint+fade*.13*locks+show*.22*strands;
   `:`
     // Sarga diagonal y trama de algodón, filtradas según la huella del
     // píxel. El dobladillo se calcula en el espacio del patrón.
     vec2 line=cos(thread*6.283185);
     float twill=cos((thread.x-thread.y)*2.094395);
     diffuseColor.rgb*=1.+show*(.027*line.x+.019*line.y+.021*twill);
     float fade=1.-smoothstep(.32,1.8,max(area.x,area.y));
     float slub=sin(thread.y*.97+.58*line.y)*sin(thread.x*.13+thread.y*.57);
     diffuseColor.rgb*=1.+fade*.021*slub;
     float edge=1.-smoothstep(.0006,.0035,piping);
     float seam=1.-smoothstep(.0002,.0015,abs(piping-.0047));
     float stitch=1.-smoothstep(.002,.013,fwidth(piping));
     diffuseColor.rgb*=1.+stitch*(.073*seam-.142*edge);
   `
   shader.fragmentShader='varying vec2 thread; varying float piping;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
     #include <color_fragment>
     vec2 area=fwidth(thread);
     float show=1.-smoothstep(.29,.73,max(area.x,area.y));
     ${finish}
   `)
 }
 return material
}
