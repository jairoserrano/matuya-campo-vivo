import {Vector3} from 'three'
import {character} from '../../web/personajes.js'
import {metresPerUnit} from '../../web/medidas.js'

// No hay marcha propia cuando el herido avanza con los auxiliares.
// En la repetición sin datos suficientes no debe quedar suspendido.
export function transferTest(){
 const action='Trasladado al puesto de salud'
 let poses=0,low=Infinity,high=0
 const joint=new Vector3()
 for(let j=1;j<=16;j++)for(const medium of [false,true]){
   const person={uid:'C'+j,age:[22,39,61,75][j%4],sex:j%3?'F':'M'}
   const {root,feet,legs,animate}=character(person,true,true,false,medium)
   const anchor=new Vector3(5.5,-6.1,.07)
   root.position.copy(anchor)
   for(const assisted of [false,true,false]){
     const first=feet.map(()=>null)
     for(let i=0;i<24;i++){
       const phase=i*Math.PI/12
       animate(2300+i*23,true,true,false,true,false,action,phase,1,0,null,false,assisted)
       root.updateMatrixWorld()
       if(!root.position.equals(anchor))throw Error('La animación trasladó la raíz')
       const hip=metresPerUnit*root.scale.z*legs[0].position.z
       if(assisted&&Math.abs(hip-.9)>.0001)throw Error('Cadera fuera del nivel de carga')
       if(!assisted&&hip>.142)throw Error('Paciente suspendido sin auxiliares')
       if(root.getObjectByName('apoyo')?.visible)throw Error('Bastón durante el traslado')
       for(const [k,foot] of feet.entries()){
         joint.set(0,-.026,-.043).applyMatrix4(foot.matrixWorld)
         first[k]??=joint.clone()
         if(first[k].distanceTo(joint)>1e-6)throw Error('Zancada propia del paciente')
         const gap=metresPerUnit*(joint.z-anchor.z)
         if(assisted){
           low=Math.min(low,gap);high=Math.max(high,gap)
           if(gap<.15)throw Error('Zapato arrastrado durante el traslado')
         }else if(Math.abs(gap)>.001)throw Error('Falta apoyo del herido al esperar')
       }
       poses++
     }
   }
 }
 return {poses,low,high}
}
