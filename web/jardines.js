// Un macizo de la plaza en metros. A distancia quedan las mismas flores
// y el perfil de las matas. Solo se subdividen cuando se ven los pétalos.
import * as T from 'three'
import {units} from './medidas.js'
import {finishId as surface} from './materiales.js'

const tau=2*Math.PI
const vec=(x,y,z)=>new T.Vector3(x,y,z)
const point=(p,axis,f)=>p.clone().addScaledVector(axis,f)
const polar=(angle,r,h)=>vec(Math.cos(angle)*r,Math.sin(angle)*r,h)

export function bouquet(close){
 const vertices=[],colors=[],indices=[]
 const color=new T.Color()
 function vertex(p,shade,k=1){
   vertices.push(p.x,p.y,p.z)
   color.setHex(shade)
   colors.push(color.r*k,color.g*k,color.b*k)
   return vertices.length/3-1
 }
 // Unir dos anillos a lo largo del tallo. Las hojas y los cálices
 // nacen sobre este mismo eje, incluso en los tallos inclinados.
 function stem(p,q,r,c){
   const start=vertices.length/3
   for(let j=0;j<4;j++){
     const d=polar(j*tau/4,r,0),i=start+2*j,k=start+2*((j+1)%4)
     vertex(p.clone().add(d),c,.53)
     vertex(point(q,d,.67),c)
     indices.push(i,k,k+1,i,k+1,i+1)
   }
 }
 function leaf(p,a,size,width,height,dip,c,striped=false){
   const u=polar(a,size,0),v=polar(a+Math.PI/2,width,0)
   const root=vertex(p,c,.34)
   let last
   for(const f of !close?[.55]:striped?[.27,.56,.84]:[.19,.44,.72,.91]){
     const w=Math.sin(Math.PI*f)**.84
     const mid=point(p,u,f)
     mid.z+=height*f+dip*Math.sin(f*Math.PI*.94)
     mid.addScaledVector(v,.29*f*f*Math.sin(a))
     const left=vertex(point(mid,v,-w),c,.62+.33*f)
     mid.z+=width*.16
     const ridge=vertex(mid,striped?0xc6cf63:c,1+.45*f)
     mid.z-=width*.19
     const right=vertex(point(mid,v,w),c,.52+.39*f)
     if(last==null)indices.push(root,left,ridge,root,ridge,right)
     else for(let k=0;k<2;k++){
       const i=last+k
       indices.push(i,i+3,i+4,i,i+4,i+1)
     }
     last=left
   }
   const t=point(p,u,1)
   t.z+=height+dip*.07
   t.addScaledVector(v,.29*Math.sin(a))
   const tip=vertex(t,c,1.21)
   indices.push(last,tip,last+1,last+1,tip,last+2)
 }
 // Corola orientada en el espacio. La garganta, el pliegue lateral
 // y el borde ondulado se ven también desde la altura de un niño.
 function bloom(p,a,tilt,r,shade,throat,large){
   const n=polar(a,Math.sin(tilt),Math.cos(tilt))
   const x=polar(a,Math.cos(tilt),-Math.sin(tilt)),y=polar(a+Math.PI/2,1,0)
   const at=(u,v,h)=>point(point(point(p,x,r*u),y,r*v),n,r*h)
   const heart=vertex(p,throat,.72)
   for(let i=0;i<5;i++){
     const angle=a+tau*i/5,c=Math.cos(angle),s=Math.sin(angle)
     const petal=(d,w,h,k,tint=shade)=>vertex(at(c*d-s*w,s*d+c*w,h),tint,k)
     if(!close){
       indices.push(heart,petal(.81,-.45,.23,1),petal(.82,.46,.29,1.23))
       continue
     }
     const wave=.073*Math.sin(7*a+4*i)
     if(large){
       // El borde ancho se enrolla hacia fuera y se solapa con
       // el siguiente pétalo. El rojo se oscurece hacia el centro.
       const edge=.3*Math.tan(Math.PI/5)
       const L=petal(.3,-edge,.078,.96,throat),C=petal(.31,0,.054,1.35,throat)
       const R=petal(.3,edge,.078,.9,throat)
       const l=petal(.46,-.38,.23+wave,.92),m=petal(.61,0,.12,1.15)
       const b=petal(.55,.405,.103,.9)
       const p0=petal(.686,-.493,.286,1.07),p1=petal(.883,-.39,.306+wave,1.16)
       const p2=petal(.996,-.204,.20,1.34),p3=petal(1.036,-.03,.23-wave,1.21)
       const p4=petal(.976,.127,.23,1.31),p5=petal(.906,.364,.21+wave,1.16)
       const p6=petal(.746,.486,.096,.95)
       indices.push(heart,L,C,heart,C,R,L,l,C,C,l,m,C,m,b,C,b,R,
         l,p0,m,p0,p1,m,p1,p2,m,p2,p3,m,p3,p4,m,p4,p5,m,p5,p6,m,p6,b,m)
       continue
     }
     const l=petal(.45,-.25,.24,.94),m=petal(.39,0,.11,1.06),b=petal(.47,.27,.14,.84)
     const j=petal(.78,-.355,.36+wave,1.03),k=petal(.96,-.19,.3+wave,1.29)
     const t=petal(1,.095,.245+wave,1.17),u=petal(.85,.37,.3-wave,1.14)
     indices.push(heart,l,m,heart,m,b,l,j,m,j,k,m,k,t,m,t,u,b,m,t,b)
   }
   if(close){
     const h=large?.52:.26
     if(large)stem(p,at(0,0,h),.0027,0xffb746)
     const top=vertex(at(0,0,h+.076),0xffe473,1.3)
     const start=vertices.length/3
     for(let i=0;i<8;i++){
       const w=large?.085:.176
       vertex(at(w*Math.cos(i*tau/8),w*Math.sin(i*tau/8),h-.08),0xffa11a)
       indices.push(top,start+i,start+(i+1)%8)
     }
   }
 }
 const greens=[0x36713d,0x668d34,0x317549,0x84aa43,0x45803c]
 // Hojas arqueadas en la base, dos ramas de cayena y flores bajas
 // de cinco pétalos a ambos lados del cantero.
 for(let i=0;i<(close?22:8);i++){
   const a=i*2.4
   leaf(vec(.109*Math.cos(a),.291*Math.sin(a),-.006),a+.45,
     .19+.04*Math.cos(i),i%3===0?.051:.023,.063+.048*Math.sin(i*5.3),.095,greens[i%5])
 }
 function shoot(base,delta,a,r,shade,throat,large=false){
   const end=base.clone().add(delta)
   if(close)stem(base,end,large?.008:.004,0x649338)
   else{
     const foot=vertex(base,0x3d7332)
     const tip=vertex(end,0x7ca330)
     for(const d of [vec(.016,0,0),vec(0,.016,0)])
       indices.push(foot,vertex(base.clone().add(d),0x528243),tip)
   }
   const count=large?8:4
   for(let i=0;i<count;i++){
     if(!close&&i%3!==0)continue
     const f=(i+.2)/count*.73,L=(large?.224:.149)*(1-.32*f)
     leaf(point(base,delta,f),a+2.4*i,L,L*.307,.005+.052*f,L*.261,greens[(i+count)%5])
   }
   bloom(end,a,large?.89:.32+.46*Math.abs(Math.cos(a)),r,shade,throat,large)
 }
 for(const k of [-1,1]){
   // Hojas acintadas. Las puntas se arquean hacia el borde de piedra.
   for(let i=0;i<(close?9:2);i++){
     const a=2.4*i+.69*k
     leaf(vec(.118*k,.396*k,-.005),a,.106+.042*Math.cos(a),
       .013,.041+.032*Math.cos(4*a),.067+.034*Math.sin(a),0x4d8136,true)
   }
   shoot(vec(k*.072,0,-.007),vec(k*.034,k*.082,.422+k*.056),
     k*1.51+.42,.092,k>0?0xff6e4a:0xef354d,0x921431,true)
   for(let j=0;j<3;j++){
     const a=k*(.55+j*1.06),ivory=j===1||k<0&&j===2
     shoot(vec((j-1)*.18,k*.272,-.006),polar(a,.081,.264+.046*Math.cos(3*a)),
       a,.047+j*.004,ivory?0xfff6d8:0xffb520,ivory?0xffbc36:0xde591e)
   }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 g.setIndex(indices)
 g.computeVertexNormals()
 g.name=close?'Jardín · pétalos y nervaduras':'Jardín · silueta'
 // Compartir el material del follaje. La brisa mueve las ramas altas,
 // los tallos de la plaza quedan por debajo de ese umbral.
 g.userData.leaf=g.userData.foliage=true
 if(close){
   g.userData.sectorSize=3
   g.userData.detailPixels=104
 }
 return g
}

export function flowerBed({fixture,shape,physics},rng,x,y,z,plant){
 const length=units(3.88),width=units(1.28),rim=units(.105),top=units(.22)
 const part=(finish,c,dx,dy,bottom,w,d,h)=>fixture(finish,c,x+dx,y+dy,z+bottom+h/2,w,d,h)
 // Base retranqueada y lecho de tierra. La cenefa recoge los tonos
 // de la fuente. Las juntas no dejan rendijas en el volumen de paso.
 part(surface.lime,0x896d50,0,0,-.007,length-.024,width-.024,.02)
 part(surface.lime,0xd3a577,0,0,.013,length-.012,width-.012,.037)
 part(surface.path,0x65412b,0,0,.05,length-1.8*rim,width-1.8*rim,.008)
 for(const k of [-1,1]){
   const dx=k*(length-rim)/2,dy=k*(width-rim)/2
   part(surface.lime,0xffe1ac,0,dy,.05,length,rim,top-.05)
   part(surface.lime,0xffe1ac,dx,0,.05,rim,width-2*rim,top-.05)
 }
 physics.solid('Jardinera',x,y,length/2,width/2,z,z+top)
 // Conservar las dos extracciones por mata del trazado anterior para
 // que una mejora de la plaza no desplace los árboles del resto del pueblo.
 for(let i=0;i<6;i++){
   const f=rng(),a=rng(),s=units(.96+.105*f)
   const turn=(i%2)*Math.PI+(a-.5)*(i>0&&i<5?1.39:.29)
   shape(plant,0xffffff,x+(i-2.5)*.182,y+(f-.5)*.012,z+.058,s,s,units(.795+a*.336),0,0,turn)
 }
 return {x,y,z:z+.013,length:length-.012,width:width-.012,height:.037}
}
