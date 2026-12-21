import * as T from 'three'
import {arcHeight,ballRadius} from './medidas.js'
import {bootForward,reach,lateral,contactHeight,peak,interval,maxStride} from './dominadas.js'

// Circunferencia de 68,49 cm en la escala de calle. Las proporciones
// individuales del jugador nunca se transmiten al balón.
export const radius=ballRadius
let shared
export function football(){
 if(shared)return shared
 // Truncar cada arista del icosaedro en tercios genera veinte paños de
 // seis lados y doce de cinco. Todos comparten exactamente la costura.
 const seed=new T.IcosahedronGeometry(1,0)
 const attr=seed.attributes.position
 const vertices=[],rings=[],panels=[]
 function vertex(i){
   const p=new T.Vector3().fromBufferAttribute(attr,i).normalize()
   let j=vertices.findIndex(q=>q.distanceToSquared(p)<1e-8)
   if(j<0){j=vertices.length;vertices.push(p);rings.push(new Set())}
   return j
 }
 const cut=(a,b)=>vertices[a].clone().lerp(vertices[b],1/3).normalize()
 for(let i=0;i<attr.count;i+=3){
   const face=[vertex(i),vertex(i+1),vertex(i+2)]
   const hex=[]
   for(let j=0;j<3;j++){
     const a=face[j],b=face[(j+1)%3]
     rings[a].add(b);rings[b].add(a)
     hex.push(cut(a,b),cut(b,a))
   }
   panels.push(hex)
 }
 seed.dispose()
 rings.forEach((set,i)=>{
   const corners=Array.from(set,j=>cut(i,j))
   const n=vertices[i],v=new T.Vector3().crossVectors(n,corners[0]).normalize()
   const u=new T.Vector3().crossVectors(v,n)
   const angle=p=>Math.atan2(p.dot(v),p.dot(u))
   panels.push(corners.sort((a,b)=>angle(a)-angle(b)))
 })
 const xyz=[],normals=[],colors=[],index=[]
 for(const corners of panels){
   const center=corners.reduce((sum,p)=>sum.add(p),new T.Vector3()).normalize()
   const c=new T.Color(corners.length===5?0x18232c:0xf4f0e4)
   function sample(v,inset,r,dim){
     const p=v.clone().lerp(center,inset).normalize()
     xyz.push(p.x*r,p.y*r,p.z*r)
     const n=p.lerp(center,inset<.025?.21:.03).normalize()
     normals.push(n.x,n.y,n.z)
     colors.push(c.r*dim,c.g*dim,c.b*dim)
   }
   const base=xyz.length/3
   sample(center,1,1,1)
   const total=corners.length*3
   for(let i=0;i<total;i++){
     const k=Math.floor(i/3)
     const v=corners[k].clone().lerp(corners[(k+1)%corners.length],i%3/3).normalize()
     sample(v,.41,1,1)
     sample(v,.044,.997,.955)
     sample(v,0,.984,.082)
     const a=base+1+i*3,b=base+1+((i+1)%total)*3
     index.push(base,a,b,a,a+1,b,b,a+1,b+1,a+1,a+2,b+1,b+1,a+2,b+2)
   }
 }
 const g=shared=new T.BufferGeometry()
 g.name='Balón de fútbol'
 g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
 g.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 g.setIndex(index)
 g.userData.ball=true
 return g
}

// Iniciar o frenar la marcha cambia cuánto avanza el pie entre toques.
// El reloj de vuelo, el giro y el pie que sigue permanecen continuos.
const point=new T.Vector3()
export function ballStep(state,root,clock,moving,n,floor){
 const {scale,position}=root
 const time=interval(n),dt=clock-state.at
 if(dt>0&&dt<=180){
   const d=Math.hypot(position.x-state.px,position.y-state.py)
   const desired=moving?Math.min(maxStride,d*time*500/(dt*scale.y)):0
   state.stride+=(desired-state.stride)*(1-Math.exp(-dt/84))
 }else if(dt!==0)state.stride=0
 state.px=position.x;state.py=position.y;state.at=clock
 const turn=(clock*.001/(2*time)+n*.013)%1
 const u=turn*2%1,side=turn<.5?-1:1
 state.turn=turn
 state.x=side*lateral*(1-2*u)
 state.y=-reach(state.stride)-bootForward(scale)
 state.z=radius/scale.z+contactHeight+arcHeight(u,peak(n))/scale.z
 if(floor){
   point.set(state.x,state.y,0).multiply(scale).applyQuaternion(root.quaternion).add(position)
   state.z+=(floor.height(point.x,point.y)-position.z)/scale.z
 }
 return state
}
export function ballMotion(){
 const local={}
 return (props,root,stance,clock,moving,n,floor)=>{
   const {turn,stride,x,y,z}=ballStep(root.userData.juggle??local,root,clock,moving,n,floor)
   stance?.kick(turn,stride)
   props.scale.setScalar(radius).divide(root.scale)
   props.position.set(x,y,z)
   props.children[0].rotation.set(turn*Math.PI*2,.46*Math.sin(2*Math.PI*turn),n*.57)
   return turn
 }
}
