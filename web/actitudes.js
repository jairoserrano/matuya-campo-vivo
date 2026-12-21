// Gestos sin objetos ni desplazamiento. Las manos se miden desde la
// pelvis y la postura de apoyo sigue correspondiendo al suelo de cada pie.
export const emptyGestures=new Set(['asamblea','encuentro','saludo','fiesta','público',
 'paciente','acompañamiento','socorro','espera médica','porte','desvelo'])

export function gesticulate(name,stance,head,body,h,clock,n,lift){
 const t=clock*.001+n
 const wave=Math.sin(t*(1.67+.074*(n%7)))
 const i=n%2,s=i?1:-1
 const reach=stance.grasp
 if(name==='socorro'){
   // Mano abierta junto a la boca, otra por encima del hombro. La
   // llamada ya consta en BESA y aquí no se activa ningún otro aviso.
   const signal=.5+.5*Math.sin(5.19*t)
   reach(i,s*.091,-.154,h+.36+.014*wave)
   reach(1-i,-s*(.229+.056*signal),-.105,h+.407+.066*signal)
   head.rotation.set(-.115+.045*wave,0,s*.205*wave)
 }else if(name==='asamblea'){
   // No todos piden la palabra a la vez ni se atribuye una votación.
   const turn=Math.max(0,Math.sin(t*.87))**3
   reach(i,s*(.148-.025*turn),-.135-.027*turn,h+.09+.27*turn)
   reach(1-i,-s*.102,-.147,h+.103+.021*wave)
   head.rotation.x=.083+.044*wave
   head.rotation.z=.292*Math.sin(t*.517)
 }else if(name==='encuentro'){
   reach(0,-.068,-.157,h+.121+.02*wave)
   reach(1,.068,-.155,h+.127+.02*wave)
   head.rotation.x=.088+.155*lift
   head.rotation.z=.116*Math.sin(t*.63)
 }else if(name==='saludo'){
   const hello=Math.max(0,Math.sin(t*.845))**2
   reach(i,s*(.194+.045*hello*Math.sin(t*6)),-.119,h+.032+.35*hello)
   head.rotation.z=.327*Math.sin(t*.881)
 }else if(name==='desvelo'){
   const yawn=Math.max(0,Math.sin(t*.712))**2
   reach(i,s*(.153-.117*yawn),-.154,h+.058+.294*yawn)
   head.rotation.x=.159-.205*yawn
   head.rotation.y=.081*wave
 }else if(name==='paciente'||name==='espera médica'){
   // Llevar una mano al antebrazo opuesto sin simular un diagnóstico.
   reach(i,s*.099,-.199,h+.127+.031*wave)
   reach(1-i,-s*.023,-.201,h+.171+.023*wave)
   head.rotation.x=.178+.123*lift
   head.rotation.z=.112*wave
 }else if(name==='acompañamiento'){
   head.rotation.x=.283+.057*wave
   reach(0,-.123,-.188,h+.064)
   reach(1,.097,-.199,h+.069+.032*lift)
 }else if(name==='porte'){
   const z=h+.107+.008*Math.cos(5.2*t)
   for(let j=0;j<2;j++)reach(j,j?.148:-.148,-.226,z)
   head.rotation.x=.154
 }else if(name==='fiesta'){
   const beat=t*(3.81+.092*(n%5))
   body.rotation.z=.104*Math.sin(beat)
   head.rotation.z=.142*Math.cos(beat)
   head.rotation.x=.062*Math.sin(beat*2)
   for(let j=0;j<2;j++){
     const k=j?1:-1
     reach(j,k*.205+.046*Math.sin(beat),-.131,h+.207+k*.112*Math.cos(beat))
   }
 }else{
   // Asistir al torneo no implica que el agente esté jugando con balón.
   const cheer=Math.max(0,Math.cos(t*(1.06+.04*(n%5))))**2
   if(n%5===0||n%5===3){
     const clap=(1+Math.cos(t*(12.3+.82*(n%4))))*.5
     const width=.099+(.026+.073*clap-.099)*Math.min(1,2*cheer)
     for(let j=0;j<2;j++)reach(j,j?width:-width,-.193,h+.142+cheer*.129)
   }else if(n%5===2){
     for(let j=0;j<2;j++)reach(j,j?.191:-.191,-.133,h+.079+cheer*.361)
   }
   head.rotation.z=.385*Math.sin(t*.83)
   head.rotation.x=-.092*cheer
 }
}
