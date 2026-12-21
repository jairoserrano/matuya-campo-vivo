// Centro preferente del contenedor y lado de acceso de los dos operarios.
// El frente queda hacia -Y en el modelo local. El radio incluye el labio.
import {court,units} from './medidas.js'
import {bays,inLane} from './ruta-vial.js'

export const binRadius=units(.382)
export const binHeight=units(1.13)
const places={
 Plaza:[1.01,-.281,0],Colegio:[.927,.383,Math.PI],
 Mercado:[-.59,-.294,Math.PI],Cancha:[-.931,.153,Math.PI],
 Alcaldía:[2.574,.55,-Math.PI/2]
}

export function clearOfCourt(x,y,r=0){
 return Math.abs(x-court.x)>court.a+.54+r||Math.abs(y-court.y)>court.b+.465+r
}

function level(floor,x,y,r,z){
 return Math.abs(z-floor.height(x+r,y))<=.012&&Math.abs(z-floor.height(x-r,y))<=.012&&
        Math.abs(z-floor.height(x,y+r))<=.012&&Math.abs(z-floor.height(x,y-r))<=.012
}

export function safeSpot(floor,occupied,x,y,r){
 if(!clearOfCourt(x,y,r)||inLane(x,y,r+.09,r+.09)||occupied(x,y))return false
 if(bays.some(p=>Math.abs(x-p.x)<.43&&Math.abs(y-p.y)<.44))return false
 return level(floor,x,y,r,floor.height(x,y))
}

const roles=[
 ['Barrido','Barriendo',.437,-1],
 ['Recolección','Recogiendo residuos',.255,1]
]

function access(bin,role,floor,occupied,other,queue){
 const [job,action,r,sign]=role
 const {x,y,yaw,zone,bottom}=bin
 // Buscar dos costados accesibles. Dejar libre la zona de giro de la tapa.
 for(const offset of [1.21,1.57,.86,.54,.25,1.84,0,-.4,-.83,-1.25,-1.57]){
   if(job==='Recolección'&&offset>1.57)continue
   const face=yaw+sign*offset
   const dx=Math.sin(face),dy=-Math.cos(face)
   const u=x+r*dx,v=y+r*dy
   if(!safeSpot(floor,occupied,u,v,.097)||queue?.(u,v,.097))continue
   const z=floor.height(u,v)
   if(Math.abs(z-bottom)>.039||other&&Math.hypot(u-other.x,v-other.y)<.414)continue
   const reach=job==='Barrido'?.185:.016
   const tipX=u-reach*dx,tipY=v-reach*dy
   if(occupied(tipX,tipY)||Math.abs(floor.height(tipX,tipY)-z)>.023)continue
   // Alinear el hombro derecho del operario con la boca del contenedor.
   const angle=face+Math.PI+(job==='Barrido'?0:Math.asin(units(.19)/r))
   return {zone,job,action,x:u,y:v,yaw:angle,bin,tipX,tipY}
 }
}

// El acopio permanece en su sitio aun vacío. El contenido cambia sin
// desplazar a la gente ni recalcular el aparcamiento en cada recogida.
export function wasteSites(zones,floor,occupied=()=>false,queue=()=>false){
 const items=[]
 for(const [zone,{x,y}] of Object.entries(zones||{})){
   const [du,dv,rotation]=places[zone]||[1,0,0]
   const a=binRadius
   let best=null
   for(let i=0;i<96;i++){
     const angle=i*2.39996,r=.112*Math.sqrt(i)
     const u=x+du+r*Math.cos(angle),v=y+dv+r*Math.sin(angle)
     if(Math.hypot(u-x,v-y)<.64||!safeSpot(floor,occupied,u,v,a)||queue(u,v,a))continue
     if(items.some(p=>Math.hypot(u-p.x,v-p.y)<p.a+a+.5))continue
     const bottom=floor.height(u,v)
     const bin={name:'Residuos',zone,x:u,y:v,a,b:a,bottom,top:bottom+binHeight,round:true,yaw:rotation}
     for(const spin of [0,Math.PI/2,-Math.PI/2,Math.PI]){
       bin.yaw=rotation+spin
       const sweep=access(bin,roles[0],floor,occupied,null,queue)
       if(!sweep)continue
       const pickup=access(bin,roles[1],floor,occupied,sweep,queue)
       if(!pickup)continue
       // Primera muestra delante de las cerdas, en el mismo suelo del acceso.
       const c=Math.cos(sweep.yaw),s=Math.sin(sweep.yaw)
       bin.brush={x:sweep.x-.09*c+.18*s,y:sweep.y-.09*s-.18*c}
       best=bin
       break
     }
     if(best)break
   }
   if(best)items.push(best)
 }
 return items
}

// Solo hay gesto de trabajo con una confirmación municipal. Un vehículo
// estacionado puede obligar a utilizar el otro costado de la misma boca.
export function cleanupPosts(state,items,physics,floor,queue){
 const posts=new Map()
 if(!state?.working)return posts
 for(const bin of items){
   let other
   for(const role of roles){
     const uid=state.working[role[0]]
     if(!uid||state.routes?.[uid]!==bin.zone)continue
     const post=access(bin,role,floor,physics.routes.blocked,other,queue)
     if(!post||physics.routes.crossing(post.x,post.y,post.tipX,post.tipY))continue
     post.uid=uid
     posts.set(uid,post)
     other=post
   }
 }
 return posts
}
// Los recortes y las hojas son una muestra del saldo, no un recuento.
// Los puntos ocultos por mobiliario no absorben cupos de otras zonas.
export function scraps(zones,floor,occupied,items){
 const result=[]
 for(const [zone,{x,y,loose}] of Object.entries(zones||{})){
   const n=Math.min(32,loose)
   const first=items.find(p=>p.zone===zone)?.brush
   for(let i=0,index=0;i<110&&index<n&&result.length<160;i++){
     const angle=i*2.39996,r=.179+.16*Math.sqrt(i)
     const u=i===0&&first?first.x:x+r*Math.cos(angle),v=i===0&&first?first.y:y+.78*r*Math.sin(angle)
     if(!safeSpot(floor,occupied,u,v,.043))continue
     if(items.some(b=>Math.hypot(u-b.x,v-b.y)<b.a+.036))continue
     result.push({zone,index,kind:"?",x:u,y:v,z:floor.height(u,v)+.002,angle})
     index++
   }
 }
 return result
}
