// Los dos espejos de agua, los chorros y las gotas comparten una llamada
// de dibujo. El rango de índices permite omitir el rocío desde lejos.
import * as T from 'three'
import {random} from './plantas.js'
import {falls,plume,pointOnJet} from './surtidores.js'
import {observer,units} from './medidas.js'

const tau=2*Math.PI
export function waterGeometry(){
 const xyz=[],normal=[],flow=[],faces=[]
 const rnd=random(89842)
 function point(x,y,z,nx,ny,nz,type,s=0,t=0,seed=0){
   xyz.push(x,y,z)
   normal.push(nx,ny,nz)
   flow.push(type,s,t,seed)
 }
 function pool(jet,r,steps,level){
   const idx=xyz.length/3
   point(0,0,jet.water,0,0,1,level)
   for(let i=0;i<steps;i++){
     const a=tau*i/steps
     point(r*Math.cos(a),r*Math.sin(a),jet.water,0,0,1,level)
     faces.push(idx,idx+i+1,idx+(i+1)%steps+1)
   }
 }
 pool(falls,1.483,112,0)
 pool(plume,.722,72,1)
 const pools=faces.length
 for(const [jet,level] of [[falls,2],[plume,3]]){
   const steps=jet===falls?21:28,sides=7
   for(let i=0;i<jet.count;i++){
     const a=tau*i/jet.count,c=Math.cos(a),s=Math.sin(a)
     const seed=rnd()
     for(let j=0;j<=steps;j++){
       const t=j/steps,{radius,z,up,velocity,r}=pointOnJet(jet,t)
       const base=xyz.length/3
       for(let k=0;k<sides;k++){
         const angle=tau*k/sides
         const u=Math.cos(angle)*up/velocity,v=Math.sin(angle)
         const nx=c*u-s*v,ny=s*u+c*v,nz=-Math.cos(angle)*jet.vr/velocity
         point(c*radius+r*nx,s*radius+r*ny,z+r*nz,nx,ny,nz,level,t*jet.time,Math.cos(angle),seed)
         if(j){
           const p=base+k,q=base+(k+1)%sides
           faces.push(p-sides,q-sides,p,p,q-sides,q)
         }
       }
     }
   }
 }
 const streams=faces.length
 for(const jet of [falls,plume])for(let i=0;i<jet.count;i++){
   const a=tau*i/jet.count,x=jet.drop*Math.cos(a),y=jet.drop*Math.sin(a)
   for(let n=0;n<17;n++){
     const r=units(.004+.012*rnd()),phase=rnd()
     const angle=rnd()*tau,distance=.016+.103*rnd()
     const flight=Math.sqrt(8*(.012+.089*rnd())/observer.gravity)
     const start=xyz.length/3
     for(const [nx,ny,nz] of [[0,0,1],[1,0,0],[0,1,0],[-1,0,0],[0,-1,0],[0,0,-1]]){
       point(x+r*nx,y+r*ny,jet.water+1.45*r*nz,nx,ny,nz,4+phase,
         distance*Math.cos(angle),distance*Math.sin(angle),flight)
     }
     for(let k=0;k<4;k++){
       const p=start+k+1,q=start+(k+1)%4+1
       faces.push(start,p,q,start+5,q,p)
     }
   }
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
 geo.setAttribute('normal',new T.Float32BufferAttribute(normal,3))
 geo.setAttribute('waterData',new T.Float32BufferAttribute(flow,4))
 geo.setIndex(faces)
 geo.userData.counts=[pools,streams,faces.length]
 // La envolvente del vaso y del penacho ya contiene todas las salpicaduras.
 geo.computeBoundingSphere()
 return geo
}

// Textura periódica de pendientes, cáusticas y gres del fondo. Los dos
// sentidos de desplazamiento se combinan en el fragmento, sin Canvas por cuadro.
export function waveMap(){
 const rnd=random(97134),n=256,pixels=new Uint8Array(n*n*4)
 const tessera=Array.from({length:256},()=>68+rnd()*144)
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   const u=x*tau/n,v=y*tau/n,k=(y*n+x)*4
   const a=Math.sin(4*u+7*v+2*Math.sin(3*v-2*u))
   const b=Math.sin(7*u-3*v+1.9*Math.sin(5*v+u))
   const f=Math.sin(13*u+17*v+3*a-b),g=Math.sin(16*v-11*u+2*b+a)
   pixels[k]=128+64*a+33*f+28*g
   pixels[k+1]=128+64*b+28*f-33*g
   pixels[k+2]=255*Math.pow(1-Math.abs(.37*(a+b)+.26*f),8)
   pixels[k+3]=(x%16&&y%16)?tessera[(y>>4)*16+(x>>4)]:248
 }
 const map=new T.DataTexture(pixels,n,n)
 map.wrapS=map.wrapT=T.RepeatWrapping
 map.generateMipmaps=true
 map.minFilter=T.LinearMipmapLinearFilter
 map.magFilter=T.LinearFilter
 map.needsUpdate=true
 return map
}
