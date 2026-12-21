import * as T from 'three'

// Los peinados se construyen en el espacio del cráneo de MPFB. El borde
// interior entra unos milímetros en el cuero cabelludo, incluso en las sienes.
const styles=new Map()
const TAU=2*Math.PI
const smooth=T.MathUtils.smoothstep
const ring=(a,c,width)=>Math.exp(-(((a-c)/width)**2))

function geometry(points,uv,indices){
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(points,3))
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 g.setIndex(indices);g.computeVertexNormals()
 g.userData.hair=true
 return g
}

function cap(style,medium){
 const key='base:'+style+medium
 if(styles.has(key))return styles.get(key)
 const points=[],uv=[],indices=[]
 const columns=medium?24:64,steps=medium?8:18
 const curl=style==='rizado',short=style==='corto',fine=style==='fino'
 const long=style==='suelto',waves=style==='ondas'
 const grey=style==='entradas',pulled=style==='trenza'||style==='recogido'
 for(let i=0;i<=steps+1;i++){
   for(let j=0;j<columns;j++){
     const angle=TAU*j/columns
     const side=Math.cos(angle),front=-Math.sin(angle)
     const u=Math.max(0,(i-1)/steps)
     const back=smooth(-front,-.32,.63)
     const bangs=smooth(front,.14,.9)
     const temple=ring(front,.29,.214)*(fine?.009:.036)
     const ear=ring(front,-.058,.211)*(long?.006:.033)
     const wisps=.0036*Math.cos(9*angle)+.0042*Math.sin(5*angle)+.0015*Math.sin(27*angle)
     const part=ring(side,-.28,.084)*bangs
     const hairline=.02+.073*bangs-.125*back-temple+ear+wisps
       +(grey?.041*ring(front,.71,.245):fine?.029*bangs:pulled?.012*bangs:0)
       +(curl?.0057*Math.cos(12*angle)-.009*bangs:waves?.01*part-.013*bangs*side:0)
     const t=Math.acos((hairline-.017)/.193)*(1-u)+u*.0001
     const crest=Math.sin(Math.PI*u)
     // La dirección del peinado varía al pasar de la sien a la coronilla.
     // Los cabellos recogidos convergen sobre la nuca. La raya y las ondas
     // usan el mismo campo de dirección para el volumen y la fibra.
     const comb=angle+(waves?-.41:curl?.15:long?.09:.2)*Math.sin(t)
       +.049*Math.sin(7*angle+3*t)+.032*Math.sin(5*angle-7*t)
       +(pulled?.46*side*crest:0)
     const strand=Math.cos(13*comb+1.71*Math.sin(4*t))
     const clump=Math.sin(15*comb+.68*Math.sin(11*t))*Math.sin(13*t+1.8*Math.sin(3*comb))
     const volume=fine?.001:short||grey?.003:curl?.023+.009*clump:waves?.017:.008
     const swell=(volume+.0042*strand*(short||fine?.35:1))*(.29+.72*crest)
       +(waves?-.009*part*crest:0)
     const thickness=i?1:.78
     const r=Math.sin(t)*thickness
     const tail=long&&i>0?back*(1-smooth(u,0,.44)):0
     let x=(.14+swell)*r*side
     let y=.008-(.164+swell)*r*front
     let z=.017+(.194+swell)*Math.cos(t)
     if(waves){
       x-=.019*crest*bangs
       z+=.018*crest*ring(front,.89,.29)
     }
     if(curl)z+=.008*clump*crest
     if(tail){
       x+=(.054+.011*Math.sin(7*angle+9*u))*side*tail
       y+=(.068+.015*strand)*tail
       z-=tail*(.163+.02*Math.sin(5*angle)+.016*strand)
     }
     if(!i)z-=.002
     points.push(x,y,z)
     uv.push(comb/TAU+.008*Math.sin(4.8*t),u)
     if(i){
       const a=i*columns+j,b=i*columns+(j+1)%columns
       indices.push(a-columns,b-columns,a,b-columns,b,a)
     }
   }
 }
 const g=geometry(points,uv,indices)
 styles.set(key,g)
 return g
}

// El contorno de la trenza tiene clave propia y no reutiliza la de la
// base de la cabeza. Los tres cabos recorren una sección que se afina
// hasta el amarre y deja una pequeña punta suelta debajo.
const tie=new T.Vector3(.015,.129,.02)
function braid(medium){
 const key='trenza:'+medium
 if(styles.has(key))return styles.get(key)
 const points=[],uv=[],indices=[]
 const steps=medium?15:36,sides=medium?5:7
 const center=new T.CatmullRomCurve3([
   tie,new T.Vector3(.053,.188,-.055),new T.Vector3(.075,.194,-.149),
   new T.Vector3(.088,.206,-.244),new T.Vector3(.121,.239,-.352),
   new T.Vector3(.149,.257,-.459)
 ])
 for(let n=0;n<3;n++){
   const offset=points.length/3
   for(let i=0;i<=steps;i++){
     const u=i/steps
     const pos=center.getPoint(u).sub(tie),angle=TAU*(n/3+Math.min(u,.85)*2.48)
     const radius=.031*(1-.49*u)*(1-.48*ring(u,.859,.039))*(1-.97*smooth(u,.937,1))
     pos.x+=radius*.92*Math.sin(angle)
     pos.y+=radius*.61*Math.sin(2*angle)
     for(let j=0;j<sides;j++){
       const a=TAU*j/sides
       points.push(pos.x+radius*Math.cos(a),pos.y+radius*Math.sin(a),pos.z)
       uv.push(j/(sides*5)+.026*Math.sin(angle),1-u)
       if(i){
         const k=offset+i*sides+j,l=offset+i*sides+(j+1)%sides
         indices.push(k-sides,k,l-sides,l-sides,k,l)
       }
     }
   }
 }
 const g=geometry(points,uv,indices)
 styles.set(key,g)
 return g
}

function knot(medium){
 const key='moño:'+medium
 if(styles.has(key))return styles.get(key)
 const points=[],uv=[],indices=[]
 const sides=medium?14:28,rows=medium?7:13
 for(let i=0;i<=rows;i++){
   const theta=Math.PI*(i+.001)/(rows+.002)
   const radius=.092*Math.sin(theta)**.84
   for(let j=0;j<sides;j++){
     const a=TAU*j/sides
     const twist=a+theta*.74
     const locks=.84+.05*Math.sin(8*twist)+.07*Math.cos(3*twist)
     const x=radius*locks*Math.cos(a)
     const z=radius*locks*Math.sin(a)
     const y=.064*Math.cos(theta)+.008*locks-.024*ring(theta,0,.29)
     points.push(x,y,z)
     uv.push(twist/(TAU*2),1-i/rows)
     if(i){
       const k=i*sides+j,l=i*sides+(j+1)%sides
       indices.push(k-sides,l-sides,k,l-sides,l,k)
     }
   }
 }
 const g=geometry(points,uv,indices)
 styles.set(key,g)
 return g
}

export function hairStyle(look){
 const {baby,elder,f,curls,id,hat}=look
 if(baby)return 'fino'
 if(hat)return 'corto'
 if(f)return ['recogido','trenza','suelto',curls?'rizado':'ondas'][id%4]
 return elder&&id%2===0?'entradas':curls?'rizado':id%3===0?'ondas':'corto'
}
export function hairModel(look,head,part,medium){
 const style=hairStyle(look)
 const cut=part(head,cap(style,medium),look.hair,0,0,0,1,1,look.hat?.905:1)
 cut.name='cabello'
 if(style==='recogido')part(head,knot(medium),look.hair,0,.162,.088,1,1,.94).name='moño'
 if(style==='trenza'){
   const plait=part(head,braid(medium),look.hair,tie.x,tie.y,tie.z,1,1,1)
   plait.name='trenza'
   // El amarre sigue a la cabeza. La punta conserva la caída sobre la
   // espalda durante un giro o al mirar al suelo.
   return ()=>plait.rotation.set(-.78*head.rotation.x,-.65*head.rotation.y,-.69*head.rotation.z)
 }
}
