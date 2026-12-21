// Un mismo habitante cambia de oficio sin conservar la utilería anterior.
import {character} from '../../web/personajes.js'
import {shifts} from '../../web/turnos.js'
import {speaking} from '../../web/ocupaciones.js'

export function serviceGestures(steps){
 const options=[
   ['Horneando pan','lata','lata'],['Comprando pan','bolsa','bolsa'],
   ['Vendiendo en la madrugada','planilla','planilla'],['Mercando temprano','bolsa','bolsa'],
   ['Atendiendo el café','vajilla','café|pocillos'],['Sirviendo comidas','vajilla','bandeja'],
   ['Administrando mercado','planilla','planilla'],['Atendiendo tienda','planilla','planilla']
 ]
 let checks=0
 for(const medium of [true,false])for(const uid of ['C237','C169','C296']){
   const person={uid,sex:uid==='C237'?'F':'M',age:uid==='C296'?68:42}
   const {root,animate}=character(person,true,true,false,medium)
   const names=()=>root.children.filter(o=>o.visible&&o.name&&o.name!=='apoyo'&&o.name!=='falda').map(o=>o.name)
   let clock=16
   for(const w of steps){
     const lookup=shifts(w)
     for(const [action,pre,full] of options){
       const state=root.userData.service=lookup({...person,action})
       if(speaking(action))throw Error('Diálogo incorrecto en '+action)
       const stocked=state.open&&state.state==='ready'
       let name=stocked?full:pre
       if(name==='lata'&&state.variant===1)name='rodillo'
       if(state.job==='venta')name=['planilla','romana','caja'][state.variant]
       const pose=(moving=false,riding=false,waiting=false)=>{
         animate(clock+=35,moving,false,false,false,riding,action,.2,moving?1:0,0,null,waiting)
         return names()
       }
       const active=pose()
       if(active.length!==1||!name.split('|').includes(active[0]))
         throw Error([uid,action,active,name,state.state].join(' · '))
       if(name==='lata'&&root.getObjectByName('Pan en bandeja').visible!==(stocked&&!state.oven))
         throw Error('El pan de las manos contradice las existencias del puesto')
       const hand=root.getObjectByName('mano derecha')
       if(hand&&hand.visible===(name==='lata'||name==='pala'))
         throw Error('La visibilidad de la mano no corresponde al guante')
       if(name==='bolsa'&&!root.getObjectByName('Lista'))throw Error('Falta la lista')
       if(pose(true).length||pose(false,false,true).length||pose(false,'Moto').length)
         throw Error('Manos ocupadas en el trayecto de '+action)
       checks++
     }
     root.userData.service=null
     animate(clock+=100,false,false,false,false,false,null)
     if(names().length)throw Error('Quedó utilería al terminar el turno')
   }
 }
 return checks
}
