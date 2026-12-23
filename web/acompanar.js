// La cámara acompaña a alguien. Solo mueve la mirada: no toca a la persona ni a la simulación.
const GLIDE=800 // ms que tarda en llegar hasta la persona
const NEAR=6    // si ya estaba así de cerca se respetan el ángulo y la distancia
const limit=(n,min,max)=>Math.max(min,Math.min(n,max))

export function companion(controls,camera){
 let subject=null,glide=null
 const spot=()=>{const p=subject.position.clone();p.z+=.56*subject.scale.z;return p}
 // Desde lejos o desde el plano se baja a una altura desde la que se le ve la cara,
 // sin cambiar el rumbo hacia donde se estaba mirando.
 function close(offset){
   const flat=Math.hypot(offset.x,offset.y),x=flat>.01?offset.x/flat:.28,y=flat>.01?offset.y/flat:-.96
   return offset.clone().set(x*2.45,y*2.45,1.55)
 }
 // `here` pone la cámara en su sitio de una vez. Sin él vuela hasta la persona.
 function follow(g,{here=null,distant=false,now=performance.now(),instant=false}={}){
   subject=g
   const at=controls.target,offset=camera().position.clone().sub(at)
   if(here){
     glide=null
     at.copy(spot());camera().position.copy(at).add(here)
     return
   }
   const to=distant||offset.length()>NEAR?close(offset):null
   glide={start:instant?-Infinity:now,lead:at.clone().sub(spot()),from:offset,to}
 }
 function frame(now){
   if(!subject)return false
   const at=controls.target,eye=camera().position,offset=eye.clone().sub(at),next=spot()
   if(glide){
     const u=limit((now-glide.start)/GLIDE,0,1),t=u*u*(3-2*u)
     next.addScaledVector(glide.lead,1-t)
     if(glide.to){
       // El acercamiento es proporcional: igual de suave desde la plaza que desde todo el mapa.
       const a=glide.from.length(),b=glide.to.length()
       offset.copy(glide.from).divideScalar(a).multiplyScalar(1-t).addScaledVector(glide.to,t/b).setLength(a*(b/a)**t)
     }
     if(u>=1)glide=null
   }
   at.copy(next);eye.copy(next).add(offset)
   return true
 }
 return {follow,frame,
   // Quien gira o acerca con la mano manda sobre el vuelo.
   yield(){if(glide)glide.to=null},
   stop(){subject=glide=null},
   get subject(){return subject}}
}
