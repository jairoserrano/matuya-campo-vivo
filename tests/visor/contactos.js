// Barrido independiente del render. Se lee la geometría ya deformada del
// personaje en ambos niveles articulados. La referencia es su camisa real.
import {Vector3,Matrix4,Line3} from 'three'
import {character,appearance} from '../../web/personajes.js'
import {metresPerUnit} from '../../web/medidas.js'

const fixtures=Array.from({length:20},(_,i)=>({
 uid:'C'+(i+1),age:[21,36,67,52,78][i%5],sex:i%3?'F':'M'
}))
const portable=['Preparando terreno','Regando','Inspeccionando','Cosechando','Sembrando']
const children=['Comiendo','Bebiendo agua','En la escuela','Conversando','Descansando',
 'Pidiendo ayuda','Aseándose','Torneo de fútbol','Fiesta del pueblo','Desvelo',
 'Explorando','Corriendo','Caminando']
const adults=[...portable,'Barriendo','Ordeñando','Alimentando gallinas','Trabajando en la bloquera',
 'Horneando pan','Comprando pan','Vendiendo en la madrugada','Mercando temprano',
 'Atendiendo tienda','Atendiendo el café','Sirviendo comidas','Atendiendo accidente',
 'Llevando maíz','Recogiendo residuos','Llamando por ayuda','Escuchando música',
 'Coordinando clases','Atendiendo consulta','Asistiendo pacientes','Apoyando cuidados',
 'Administrando mercado','Abasteciendo tienda','Transportando mercancía','Construyendo',
 'Reparando vivienda','Reparando equipos','Manteniendo vía','Reparando red','Gestionando solicitudes',
 'Clasificando residuos','Organizando comunidad','Acompañando comunidad','Moto','Bicicleta',
 'Vigilando la plaza','Escuchando el clima','En consulta','Enseñando','Asesorando cultivos',
 'Transporte','En junta','Buscando compañía','Esperando al personal de salud',
 'Acompañando a un herido','Cargando a un herido al puesto','Trasladado al puesto de salud','Feria de semillas',
 'Taller','En taller vecinal','Prensando palma','Moliendo maíz','Haciendo queso',
 'Organizando la despensa','Comprando herramienta','Recogiendo compost en la compostera',
 'Pidiendo ayuda a un vecino','Convocando minga',...children]
const walking=new Set(['Corriendo','Caminando','Transportando mercancía','Recogiendo residuos','Llevando maíz',
 'Cargando a un herido al puesto','Trasladado al puesto de salud'])
const resting=new Set(['Descansando','Comiendo','En la escuela'])
const names=['azada','agua','lupa','cosecha','siembra']

export function shirtEnvelope(body){
 const panel=body.children.find(o=>o.name==='camisa'&&o.position.x>0)
 const {position:p,influence}=panel.geometry.attributes
 const rows=[]
 let cols=1
 while(cols<p.count&&p.getZ(cols)===p.getZ(0))cols++
 // Circunscribir cada anillo del torso incluyendo los pliegues. Las
 // mangas tienen su propio peso de articulación y quedan fuera del torso.
 for(let j=0;j<p.count&&!influence.getX(j);j+=cols){
   let rx=0,min=1,max=-1
   for(let i=j;i<j+cols;i++){
     const x=p.getX(i)+panel.position.x,y=p.getY(i)+panel.position.y
     rx=Math.max(rx,x);min=Math.min(min,y);max=Math.max(max,y)
   }
   const offset=(min+max)/2,ry=(max-min)/2
   let k=1
   for(let i=j;i<j+cols;i++){
     const x=p.getX(i)+panel.position.x,y=p.getY(i)+panel.position.y
     k=Math.max(k,Math.hypot(x/rx,(y-offset)/ry))
   }
   rows.push({z:p.getZ(j)+panel.position.z,x:rx*k,y:ry*k,offset})
 }
 if(rows.length<10||rows[0].z>.38||rows.at(-1).z<.7)throw Error('Referencia incompleta de la camisa')
 return ({x,y,z})=>{
   if(z<rows[0].z||z>rows.at(-1).z)return Infinity
   let r=1
   while(rows[r].z<z)r++
   const a=rows[r-1],b=rows[r],t=(z-a.z)/(b.z-a.z)
   const width=a.x+(b.x-a.x)*t,depth=a.y+(b.y-a.y)*t
   const delta=y-a.offset-(b.offset-a.offset)*t
   const u=x/width,v=delta/depth
   return (Math.sqrt(u*u+v*v)-1)*Math.min(width,depth)
 }
}

export function contacts(records=fixtures,samples=16){
 const mat=new Matrix4(),inv=new Matrix4(),line=new Line3()
 const v=new Vector3(),other=new Vector3()
 const result={poses:0,grip:0,arm:Infinity,hand:Infinity,tool:Infinity,handle:Infinity,head:Infinity}
 for(const medium of [false,true])for(const person of records){
   if(person.age<2)continue
   const {root,arms,body,animate}=character(person,true,true,false,medium)
   const {n}=appearance(person)
   const distance=shirtEnvelope(body)
   const size=metresPerUnit*Math.min(root.scale.x,root.scale.y,root.scale.z*.93)
   const head=root.getObjectByName('rostro').parent
   const wrists=['mano derecha','mano izquierda'].map(name=>root.getObjectByName(name))
   const forearms=arms.map(o=>o.getObjectByName('antebrazo'))
   const verify=(ok,part)=>{
     if(!ok)throw Error([person.uid,medium?'medio':'cerca',action,clock,part,JSON.stringify(result)].join(' · '))
   }
   function measure(o,key){
     mat.multiplyMatrices(inv,o.matrixWorld)
     const p=o.geometry.attributes.position
     for(let j=0;j<p.count;j++){
       v.fromBufferAttribute(p,j).applyMatrix4(mat)
       result[key]=Math.min(result[key],distance(v)*size)
     }
     verify(result[key]>=0,key)
   }
   function grip(i,mesh,x=0,y=0,z=0,offset=0){
     v.set(0,0,-.151).applyMatrix4(arms[i].children[0].matrixWorld)
     other.set(x,y,z).applyMatrix4(mesh.matrixWorld)
     const error=Math.abs(v.distanceTo(other)*metresPerUnit-offset)
     result.grip=Math.max(result.grip,error)
     verify(error<.001,'agarre '+i)
   }
   function shaft(prop,hoe,transfer){
     const length=hoe?.76:.844,radius=hoe?.018:.012
     grip(0,prop,0,0,hoe?.436:.68)
     if(!transfer)grip(1,prop,0,0,hoe?.672:.801)
     // Barrer el segmento completo, también entre anillos de la malla.
     mat.multiplyMatrices(inv,prop.matrixWorld)
     for(let j=0;j<=40;j++){
       v.set(0,0,j*length/40).applyMatrix4(mat)
       result.handle=Math.min(result.handle,(distance(v)-radius)*size)
     }
     verify(result.handle>0,'mango')
     line.start.set(0,0,0).applyMatrix4(prop.matrixWorld)
     line.end.set(0,0,length).applyMatrix4(prop.matrixWorld)
     const r=radius*Math.max(root.scale.x,root.scale.y,root.scale.z)
     head.traverseVisible(o=>{
       if(!o.isMesh)return
       const p=o.geometry.attributes.position
       for(let j=0;j<p.count;j++){
         v.fromBufferAttribute(p,j).applyMatrix4(o.matrixWorld)
         line.closestPointToPoint(v,true,other)
         result.head=Math.min(result.head,(v.distanceTo(other)-r)*metresPerUnit)
       }
     })
     verify(result.head>0,'cabeza o sombrero')
   }
   function tool(prop,transfer){
     prop.traverseVisible(o=>{
       if(o.isMesh)measure(o,'tool')
       if(o.userData.handIndex!=null)grip(o.userData.handIndex,o)
     })
     switch(prop.name){
       case 'azada':case 'escoba':shaft(prop,prop.name==='azada',transfer);break
       case 'agua':
         grip(0,prop.children[0],-.053,0,-.01855)
         if(!transfer)grip(1,prop.children[0],.053,0,-.01855)
         break
       case 'lupa':grip(0,prop);break
       case 'cosecha':case 'siembra':grip(0,prop.children[0]);break
       case 'carpintería':{
         const hammer=prop.getObjectByName('martillo')
         grip(0,hammer);grip(1,prop,.161,-.49,.873)
         v.set(0,-.233,-.065).applyMatrix4(hammer.matrixWorld)
         verify(v.z*metresPerUnit>=.851-1e-6,'martillo bajo el tablero')
         break
       }
       case 'mecánica':grip(0,prop.getObjectByName('llave'),-.18);grip(1,prop,.111,.042);break
       case 'electricidad':grip(0,prop.getObjectByName('destornillador'),-.172);grip(1,prop,.106);break
       case 'reciclaje':
         grip(0,prop)
         if(prop.getObjectByName('envase').visible)grip(1,prop.getObjectByName('envase'))
         break
       case 'teléfono':grip(0,prop,0,0,0,.018);break
     }
   }
   let clock,action
   for(const transfer of person.age<18?[false]:[false,true]){
     const count=transfer?60:samples
     for(action of transfer?portable:person.age<18?children:adults){
       const ordinal=portable.indexOf(action)
       const riding=action==='Moto'||action==='Bicicleta'?action:null
       let saved
       for(let i=0;i<count;i++){
         const u=i/count
         const cycle=(1+u-(n*.037)%1)%1
         clock=transfer?u*2000:ordinal>=0?cycle*(1580+47*(n%9)):u*4210
         const phase=u*2*Math.PI
         const packed=transfer&&u>=.23&&u<=.77
         const moving=walking.has(action)||transfer&&u>=.37&&u<=.65
         root.userData.service=counterPose(action,i)
         animate(clock,moving,action==='Corriendo',resting.has(action),i%2===0,
           riding,action,phase,moving?1:0,phase,null,packed,action==='Trasladado al puesto de salud'&&u>=.5)
         root.updateMatrixWorld()
         inv.copy(body.matrixWorld).invert()
         result.poses++
         for(let j=0;j<2;j++){
           measure(forearms[j],'arm')
           measure(wrists[j],'hand')
         }
         if(ordinal>=0){
           saved??=root.getObjectByName(names[ordinal])
           verify(saved?.visible&&saved.parent===root,'herramienta interrumpida')
         }
         if(action==='Comprando herramienta'||action==='Recogiendo compost en la compostera'){
           const kind=action==='Comprando herramienta'?'pedido':'retiro'
           verify(root.getObjectByName(kind)?.visible,'falta el documento de '+kind)
         }
         for(const o of root.children)if(o.visible&&o.name&&o.name!=='falda'&&o.name!=='apoyo')tool(o,transfer)
       }
     }
   }
 }
 return result
}

const jobs=new Map([['Horneando pan','horno'],['Comprando pan','pedido'],
 ['Vendiendo en la madrugada','venta'],['Mercando temprano','compra'],
 ['Administrando mercado','registro'],['Atendiendo tienda','mostrador'],
 ['Atendiendo el café','café'],['Sirviendo comidas','comidas']])
function counterPose(action,i){
 const job=jobs.get(action)
 return job?{job,variant:i%3,state:i%2?'ready':'empty',open:true}:null
}
