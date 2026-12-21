// Comprueba las superficies que cubren las anclas del esqueleto. Una mano
// puede estar centrada en el puño y aun así dejar los dedos en su interior.
import {Box3,Matrix3,Matrix4,Raycaster,Vector3} from 'three'
import {character} from '../../web/personajes.js'
import {shoe,shoeSmall,sole,soleSmall} from '../../web/cuerpo.js'
import {cycleScale,cycleSize} from '../../web/medidas.js'

const check=(ok,message)=>{if(!ok)throw Error(message)}
const names=['mano derecha','mano izquierda']
const mesh=(root,name)=>{
 const o=root.getObjectByName(name)
 check(o,'Falta '+name)
 return o
}

function clearance(hand,frame,center,axis,radius){
 const points=hand.geometry.attributes.position
 const m=new Matrix4().multiplyMatrices(frame,hand.matrixWorld)
 const v=new Vector3().applyMatrix4(m)
 check(v.distanceTo(center)<.0001,'Se desplazó la mano')
 let min=Infinity,near=0
 for(let j=0;j<points.count;j++){
   v.fromBufferAttribute(points,j).applyMatrix4(m).sub(center)
   const d=axis==='z'?Math.hypot(v.x,v.y):Math.hypot(v.y,v.z)
   min=Math.min(min,d)
   if(d<radius+.004)near++
 }
 check(min>=radius-.00001,'Dedos dentro del mango de radio '+radius+' a '+min)
 check(near>points.count*.12,'Los dedos no ciñen el mango')
 return min
}

function hoe(medium){
 let poses=0,min=Infinity
 for(const [uid,age,sex] of [['C2',33,'M'],['C6',33,'F'],['C22',72,'M'],['C19',33,'M']]){
   const actor=character({uid,age,sex},true,true,false,medium)
   const {root}=actor
   const batch=character({uid,age,sex},true,true,true,medium)
   const frame=new Matrix4()
   for(let t=0;t<1900;t+=50){
     for(const a of [actor,batch])a.animate(t,false,false,false,true,false,'Preparando terreno')
     root.updateMatrixWorld()
     frame.copy(mesh(root,'azada').matrixWorld).invert()
     for(const [i,name] of names.entries()){
       const hand=mesh(root,name)
       const q=mesh(batch.root,name).userData.joint.quaternion
       check(q.w===1&&Math.abs(Math.hypot(q.x,q.y,q.z)-1)<.0001,'Eje incorrecto en el lote')
       const center=new Vector3(0,0,i?.672:.436)
       min=Math.min(min,clearance(hand,frame,center,'z',.018))
       poses++
     }
   }
   const grips=names.map(n=>mesh(batch.root,n).userData.joint.quaternion)
   batch.animate(2400,true,false,false,false,false,'Preparando terreno',.3,1,0,null,true)
   check(grips[0].w===1&&!grips[1].w,'Al recoger la azada se suelta la segunda mano')
   batch.animate(2750,false)
   const cane=batch.root.getObjectByName('apoyo')
   const relaxed=q=>!q.w&&q.x<.24
   check(relaxed(grips[0]),'La mano derecha no soltó la azada')
   check(cane?.visible?grips[1].w>0:relaxed(grips[1]),'Contacto incorrecto al recuperar la postura')
 }
 return {poses,min}
}

function garments(medium){
 let poses=0,min=Infinity,maximum=0
 for(const [uid,age,sex,layer] of [
   ['C2',14,'M','tirantes escolares'],['C5',34,'F','chaleco'],
   ['C6',34,'F','tirantes de delantal'],['C11',34,'F','correa de bolso'],
   ['C75',72,'F','correa de bolso'],['C12',34,'F','chaleco']
 ]){
   const {root,animate}=character({uid,age,sex},true,true,false,medium)
   animate(0,false)
   root.updateMatrixWorld()
   const cloth=mesh(root,layer)
   const bounds=new Box3().setFromBufferAttribute(cloth.geometry.attributes.position)
   check(bounds.min.y<-.09&&bounds.max.y>.09&&bounds.max.z>.7,layer+' sin espalda u hombro')
   const hair=mesh(root,'cabello')
   const trail=uid==='C5'?mesh(root,'trenza'):uid==='C12'?mesh(root,'moño'):null
   if(trail){
     check(hair.geometry!==trail.geometry,'Peinado y complemento comparten geometría por error')
     const ends=new Box3().setFromBufferAttribute(trail.geometry.attributes.position)
     check(ends.min.z<(uid==='C5'?-.37:-.052),'Falta volumen en '+trail.name)
   }
   if(age<18)continue
   const bag=root.getObjectByName('bolso')
   const space=bag&&new Box3().setFromBufferAttribute(bag.geometry.attributes.position)
   const skirt=mesh(root,'falda')
   const v=new Vector3(),frame=new Matrix4()
   for(const kind of ['Moto','Bicicleta']){
     const scale=1/cycleScale(kind)
     const cycle=new Matrix4().makeScale(scale,scale,scale)
     for(let j=0;j<24;j++){
       animate(500+j*40,false,false,true,false,kind,null,null,0,j*Math.PI/12)
       root.updateMatrixWorld()
       const panels=root.getObjectsByProperty('name','falda recogida')
       check(!skirt.visible&&panels.length===2&&panels.every(o=>o.visible),'Falta el pliegue de la falda')
       check(mesh(root,'casco').visible===(kind==='Moto'),'Casco incompatible')
       check(hair.visible===(kind!=='Moto')&&(!trail||trail.visible===hair.visible),'El peinado atraviesa el casco')
       if(!j){
         let triangles=0
         root.traverseVisible(o=>{if(o.isMesh)triangles+=(o.geometry.index||o.geometry.attributes.position).count/3})
         maximum=Math.max(maximum,triangles)
         check(triangles<(medium?9200:25000),'Presupuesto del conductor excedido')
       }
       for(const [i,name] of names.entries()){
         const center=v.set((i?1:-1)*cycleSize.grip,cycleSize.handle,cycleSize.bar)
         min=Math.min(min,clearance(mesh(root,name),cycle,center,'x',.011))
         poses++
       }
       if(bag)for(const panel of panels){
         frame.copy(bag.matrixWorld).invert().multiply(panel.matrixWorld)
         const p=panel.geometry.attributes.position
         for(let k=0;k<p.count;k++){
           v.fromBufferAttribute(p,k).applyMatrix4(frame)
           check(!space.containsPoint(v),'El bolso invade la tela del muslo')
         }
       }
     }
   }
   animate(3000,false,false,true,false,false,'Descansando')
   root.updateMatrixWorld()
   check(skirt.visible&&hair.visible&&!mesh(root,'casco').visible,'Prendas sin restaurar')
   check(root.getObjectsByProperty('name','falda recogida').every(o=>!o.visible),'Persisten los pliegues al bajar')
   for(const o of [mesh(root,'cintura'),bag])if(o){
     const box=new Box3().setFromObject(o,true)
     check(box.min.z>-.0001,o.name+' atraviesa el piso al descansar')
   }
   check(root.position.lengthSq()===0,'Se movió el origen del esqueleto')
 }
 return {poses,min,maximum}
}

// Seis planos verticales de prueba cortan cintura y muslo desde el
// costado. Buscar el encuentro de las dos superficies y comparar la
// dirección de la luz allí, también con la malla reducida.
function seams(medium){
 const ray=new Raycaster(),normal=new Matrix3()
 ray.ray.direction.set(-1,0,0)
 let closest=1,worst=0
 for(const [uid,sex,kind] of [['C12','M','Bicicleta'],['C11','F','Moto']]){
   const data={uid,sex,age:34}
   const {root,animate,legs}=character(data,true,true,false,medium)
   const batched=character(data,true,true,true,medium)
   const leg=mesh(batched.root,'pierna'),standing=leg.geometry
   for(const step of [animate,batched.animate])step(1480,false,false,true,false,kind)
   if(sex==='M')check(leg.geometry!==standing,'Falta la transición a la cintura al montar')
   root.updateMatrixWorld()
   const waist=mesh(root,'cintura')
   const thigh=mesh(legs[1],sex==='F'?'falda recogida':'pierna')
   for(const y of [-.04,-.03,-.02,-.01,0,.01]){
     let gap=Infinity,light=-1
     for(let j=0;j<95;j++){
       ray.ray.origin.set(1,y,.09-.0015*j+legs[1].position.z).applyMatrix4(root.matrixWorld)
       const a=ray.intersectObject(waist,false)[0],b=ray.intersectObject(thigh,false)[0]
       if(!a||!b)continue
       const depth=Math.abs(a.distance-b.distance)
       if(depth>=gap)continue
       gap=depth
       a.normal.applyNormalMatrix(normal.getNormalMatrix(waist.matrixWorld))
       b.normal.applyNormalMatrix(normal.getNormalMatrix(thigh.matrixWorld))
       light=a.normal.dot(b.normal)
     }
     check(gap<.0014&&light>.93,'Discontinuidad junto a la cadera en '+kind)
     closest=Math.min(closest,light)
     worst=Math.max(worst,gap)
   }
   batched.animate(2100,false)
   check(leg.geometry===standing,'La pernera retuvo el pliegue al bajar')
 }
 return {minDot:closest,depth:worst}
}

// Cada arista del zapato y de su suela pertenece a dos caras de
// orientación opuesta, incluido el último anillo de la puntera y el talón.
function closedShoe(mesh){
 const index=mesh.index.array,edges=new Map()
 for(let i=0;i<index.length;i+=3)for(let j=0;j<3;j++){
   const a=index[i+j],b=index[i+(j+1)%3]
   const key=Math.min(a,b)*mesh.attributes.position.count+Math.max(a,b)
   const state=edges.get(key)||[0,0]
   state[0]++;state[1]+=Math.sign(a-b)
   edges.set(key,state)
 }
 for(const [count,direction] of edges.values())check(count===2&&!direction,'El calzado tiene caras abiertas o invertidas')
}

export function finishCheck(){
 for(const geometry of [shoe,shoeSmall,sole,soleSmall])closedShoe(geometry)
 return [false,true].map(medium=>({medium,hoe:hoe(medium),garments:garments(medium),seams:seams(medium)}))
}
