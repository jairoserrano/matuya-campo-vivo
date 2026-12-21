// Un tronco, una copa y una rama compartidos. Las posiciones del mapa y el
// número de árboles no dependen de la semilla de los acabados.
import * as T from 'three'
import {random} from './plantas.js'
import {texture} from './superficies.js'

// El atlas reúne corteza de árbol, cicatrices de palma y testa aserrada.
// Mantener el margen de dos texeles incluso en la costura del cilindro.
const barkU=u=>.008+.484*u
export function trunk(){
 const g=new T.CylinderGeometry(.65,1,1,10,5).rotateX(Math.PI/2)
 const {position:p,uv}=g.attributes
 for(let i=0;i<p.count;i++){
   const t=p.getZ(i)+.5,a=Math.atan2(p.getY(i),p.getX(i))
   const r=1+.089*(1-t)**8+.05*Math.cos(a*6+1.5*t)
   p.setX(i,r*p.getX(i)+.18*t*Math.sin(5*t))
   p.setY(i,r*p.getY(i)+.09*Math.sin(2*t))
   uv.setXY(i,barkU(uv.getX(i)),uv.getY(i)*1.57)
 }
 g.computeVertexNormals()
 g.userData.bark=true
 return g
}

// El eje Y local se lleva a la vertical mediante la matriz de cada fuste.
// Al acercarse se distinguen el cuello de la raíz y las horquetas que
// soportan las copas. El radio de paso se mantiene en el tramo inferior.
export function forestStem(fine,palm=false,back=false){
 const xyz=[],uv=[],rgb=[],ix=[]
 const color=new T.Color(palm?0xc0a77a:0xa28b6c)
 function stem(n,rows){
   for(let j=0;j<rows.length;j++){
     const [h,r,x,z,shade]=rows[j]
     for(let i=0;i<=n;i++){
       const a=2*Math.PI*i/n,lum=shade*(1+.09*Math.sin(3*a+h))
       const k=xyz.length/3
       xyz.push(x+r*Math.sin(a),h-.5,z+r*Math.cos(a))
       rgb.push(color.r*lum,color.g*lum,color.b*lum)
       uv.push(palm?.508+.234*i/n:barkU(i/n),palm?h*4:h*1.6)
       if(i&&j)ix.push(k-n-2,k-n-1,k-1,k-1,k-n-1,k)
     }
   }
 }
 if(!fine)stem(back?3:5,[[-.025,1,0,0,.48],[1,palm?.82:.49,0,0,.95]])
 else if(palm){
   stem(7,[[-.025,1.13,0,0,.43],[.08,.99,0,0,.83],[.54,.86,.09,.11,1],
     [.88,.76,.08,.06,.91],[.97,1.03,0,0,.78],[1,.7,0,0,.62]])
 }else{
   stem(6,[[-.025,1.26,0,0,.38],[.09,1,0,0,.8],[.51,.8,.11,-.08,1],
     [.72,.72,0,0,.92],[1,.35,-.54,.48,.78]])
   for(let i=0;i<3;i++){
     const x=Math.cos(i*2.4+.48),z=Math.sin(i*2.4+.48),r=4.72-.47*i
     stem(4,[[.59+.058*i,.56,0,0,.77],[.79+.046*i,.41,x*1.78,z*1.78,1],
       [1.01-.048*i,.12,x*r,z*r,.83]])
   }
 }
 return timberGeometry(xyz,uv,rgb,ix)
}

function timberGeometry(xyz,uv,rgb,ix){
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
 g.setIndex(ix)
 g.computeVertexNormals()
 return g
}

export function sawnLog(){
 const g=new T.CylinderGeometry(.94,1,1,10),rgb=[]
 const {normal,uv}=g.attributes
 for(let i=0;i<normal.count;i++){
   const cut=Math.abs(normal.getY(i))>.9
   const u=uv.getX(i),v=uv.getY(i)
   uv.setXY(i,cut?.758+.234*u:barkU(u),cut?.383+.234*v:v)
   rgb.push(...new T.Color(cut?0xedbd7d:0x9d7b58))
 }
 g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
 return g
}

// Hierbas de sombra y hojas de sotobosque. Las matas nacen del terreno,
// nunca de los puntos de trabajo ni de los objetos inventariados.
export function understory(fine){
 const xyz=[],uv=[],rgb=[],ix=[],normals=[]
 for(let i=0;i<(fine?9:3);i++){
   const a=i*2.39996+.42,c=Math.cos(a),s=Math.sin(a)
   const w=.55+.19*Math.cos(i),h=.76+.25*Math.sin(1.64*i)
   const d=i<3?.36:.77
   for(let j=0;j<=(fine?2:1);j++){
     const t=j/(fine?2:1)
     for(const k of [-1,1]){
       const span=k*w*(.66+.32*t),u=t*d
       const v=.23+.93*t
       xyz.push(c*u-s*span,s*u+c*span,h*t+.24*Math.sin(t*Math.PI))
       uv.push(.25+.245*k,.506+.489*t)
       normals.push(.6*c,.6*s,.8)
       rgb.push(v*(i%3?1.11:.84),v,v*.59)
       if(j&&k===1){
         const b=xyz.length/3-4
         ix.push(b,b+1,b+2,b+1,b+3,b+2)
       }
     }
   }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
 g.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
 g.setIndex(ix)
 return g
}

// Huella de contacto suave y astillas de corte. El mismo óvalo se adapta
// al diámetro de cada raíz, a cada tocón y al eje de la troza.
export function forestFloor(fine){
 const xyz=[],rgba=[],ix=[],rng=random(723)
 function point(x,y,z,c,opacity){
   xyz.push(x,y,z)
   rgba.push(...new T.Color(c),opacity)
   return xyz.length/3-1
 }
 const soil=0x22170e
 point(0,0,0,soil,.92)
 for(let i=0;i<12;i++){
   const a=Math.PI*i/6
   const k=point(Math.cos(a),Math.sin(a),0,soil,0)
   ix.push(0,k,i===11?1:k+1)
 }
 if(fine)for(let i=0;i<25;i++){
   const a=rng()*6.28,d=.32+rng()*.66
   const x=Math.cos(a)*d,y=Math.sin(a)*d
   const l=.035+.15*rng(),w=l*(.15+.22*rng())
   const u=2.4*i,c=Math.cos(u),s=Math.sin(u)
   const tint=[0x724e28,0xb38a43,0x967739,0x533726,0xc3a464][i%5]
   const b=point(x-c*l*.5,y-s*l*.5,.009,tint,.85)
   point(x+s*w,y-c*w,.014,tint,.99)
   point(x+c*l*.5,y+s*l*.5,.028,tint,.94)
   point(x-s*w,y+c*w,.014,tint,.72)
   ix.push(b,b+1,b+2,b,b+2,b+3)
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
 g.setAttribute('color',new T.Float32BufferAttribute(rgba,4))
 g.setIndex(ix)
 g.computeVertexNormals()
 return g
}

// La copa no tiene un casco opaco. Cada rama es un abanico con volumen,
// orientado en el árbol y nunca a la cámara. Las puntas emergen por encima
// del centro más oscuro. Las mismas ramas maestras permanecen en los tres
// niveles para que la silueta no dé saltos al recorrer un lindero.
export function crown(level=1){
 const rng=random(8173),pos=[],uv=[],normals=[],color=[],indices=[]
 const normal=new T.Vector3()
 function branch(angle,r,z,tip,wide,lean,tile,roll,shade){
   const c=Math.cos(angle),s=Math.sin(angle)
   const cs=Math.cos(roll),sn=Math.sin(roll)
   const fine=tile>1
   const start=pos.length/3
   const segments=fine?2:1
   for(let i=0;i<=segments;i++){
     const t=i/segments
     for(const k of [-1,1]){
       const dx=k*wide*(fine?.41+.56*Math.sin(t*2.38):1)
       const spread=dx*cs
       const depth=r+t*lean-Math.abs(dx)*.11
       const x=depth*c-spread*s,y=depth*s+spread*c
       const h=z+(tip-z)*t+dx*sn+(fine?.124:0)*Math.sin(t*Math.PI)
       pos.push(x,y,h)
       // Normales de conjunto. Sin planos negros al mirar la rama desde
       // abajo ni salto de intensidad al atravesar un plano de hojas.
       normal.set(.74*x+.19*c,.74*y+.19*s,.48+h*.86).normalize()
       normals.push(normal.x,normal.y,normal.z)
       const light=shade*(.65+.35*t+.15*h+.06*k)
       color.push(light*(.93+.17*t),light,light*(.9-.17*t))
       // Los remates comparten celda. Alternar anverso y reverso deja
       // una celda libre para las pinnas sin ampliar el atlas.
       const u=tile===3?-k:k
       uv.push(.5*((tile===1?1:0)+(u<0?.004:.996)),.5*((tile>>1)+.004+.992*t))
       if(i&&k===1){
         const b=start+(i-1)*2
         indices.push(b,b+1,b+2,b+1,b+3,b+2)
       }
     }
   }
 }
 for(let i=0;i<4;i++){
   const a=i*1.58+.19*rng()
   branch(a,.046,-.91+.084*rng(),.94+.09*rng(),.97,.49+.08*rng(),i%2,(rng()-.5)*.44,.89+.14*rng())
 }
 // Estratos superiores vistos desde la cámara estratégica y entre ramas.
 for(let i=0;i<2;i++){
   const a=i*3.142+.45
   branch(a,-.41,.03-.13*i,.48+.09*i,.96,1.58,i,(i-.5)*.32,1.14)
 }
 const n=level===1?23:level===2?15:0
 for(let i=0;i<n;i++){
   const a=i*2.399963+rng()*.32
   const h=(i+.38*rng())/n
   const top=-.38+1.53*h
   const extent=Math.sqrt(1-Math.min(.99,top*top*.76))
   const depth=(.92+.29*rng())*extent
   const width=(.32+.25*rng())*(1.08-.27*h)
   const twist=(rng()-.5)*1.64
   const z=-.48+.8*h
   branch(a,.12+.13*rng(),z,top,width,depth-.19,2+i%2,twist,.86+.35*rng()+.23*h)
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 g.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 g.setAttribute('color',new T.Float32BufferAttribute(color,3))
 g.setIndex(indices)
 g.userData.foliage=true
 return g
}
// Racimo radial de hojas lanceoladas dobladas sobre su nervio central.
// Se añade al borde de las copas solo cuando el sector es legible.
export function spray(){
 const g=new T.BufferGeometry(),xyz=[],rgb=[],index=[],rng=random(4371)
 function point(x,y,z,c,green=1){
   xyz.push(x,y,z);rgb.push(c*green,c,c*.84)
 }
 // El pecíolo de cada racimo nace dentro de la copa, no sobre una
 // esfera hueca. Las hojas comparten ese eje y alternan de lado.
 for(let i=0;i<12;i++){
   const a=i*2.39996,h=1.67*(i+.5)/12-.68,r=Math.sqrt(1-h*h)
   const b=.46+.29*rng(),u=r*Math.cos(a)*b,v=r*Math.sin(a)*b,z=h*b
   const j=xyz.length/3,w=.022
   point(-.56,w,-.032,.32,1.24);point(-.56,-w,-.032,.33,1.22)
   point(u-w*Math.sin(a),v+w*Math.cos(a),z,.46)
   point(u+w*Math.sin(a),v-w*Math.cos(a),z,.48)
   index.push(j,j+1,j+2,j+1,j+3,j+2)
   for(let k=0;k<4;k++){
     const q=.495+.166*k,x=-.56+(u+.56)*q,y=v*q,base=-.032+(z+.032)*q
     const angle=a+(k===3?0:k%2?1.09:-.93)+rng()*.21
     const dx=Math.cos(angle),dy=Math.sin(angle)
     const l=.24+rng()*.19,wide=l*(.144+.097*rng()),lift=l*(.22+rng()*.54)
     const n=xyz.length/3,c=.69+.42*rng()+.18*h
     point(x,y,base,c*.59)
     point(x+dx*l*.43+dy*wide,y+dy*l*.43-dx*wide,base+lift*.42,c*.92)
     point(x+dx*l*.47,y+dy*l*.47,base+lift*.57,c*1.28,1.08)
     point(x+dx*l*.43-dy*wide,y+dy*l*.43+dx*wide,base+lift*.35,c*.99)
     point(x+dx*l,y+dy*l,base+lift*.5-l*.27,c*1.33,1.12)
     index.push(n,n+1,n+2,n,n+2,n+3,n+1,n+4,n+2,n+2,n+4,n+3)
   }
 }
 g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
 g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
 g.setIndex(index);g.computeVertexNormals()
 g.userData.foliage=g.userData.leaf=true
 return g
}

// Las mismas doce frondas en ambos niveles. Las exteriores vencen hacia
// abajo. En el centro nacen hojas más cortas y erguidas. La textura
// recorta cada pinna sin recurrir a una pieza por folíolo.
export function palmCrown(fine){
 const xyz=[],rgb=[],uv=[],normals=[],ix=[],rng=random(108)
 const steps=fine?6:2,side=fine?[-1,0,1]:[-1,1],stride=side.length
 const normal=new T.Vector3()
 for(let i=0;i<12;i++){
   const a=i*2.39996+(rng()-.5)*.33,c=Math.cos(a),s=Math.sin(a)
   const raised=i>=8
   const reach=(raised?.57:.8)+.15*rng(),width=.17+.054*rng()
   const tip=(raised?1.42:-2.37+i*.18)+1.46*rng(),curve=raised?2.45:4.98
   const tilt=rng()-.5,light=.76+.2*rng()+.018*i
   for(let j=0;j<=steps;j++){
     const t=j/steps,d=reach*t,z=t*(tip+curve*(1-t))
     for(const k of side){
       const w=k*width,fall=t*(1-.55*t)
       xyz.push(c*d-s*w,s*d+c*w,z+fall*(tilt*k-.83*Math.abs(k)))
       const tone=light*(.56+.47*t-.08*k+.08*(1-Math.abs(k)))
       rgb.push(tone*(raised?1:1.2),tone,tone*.84)
       normal.set(-c*(tip+curve*(1-2*t))-1.85*s*k,
         -s*(tip+curve*(1-2*t))+1.85*c*k,reach).normalize()
       normals.push(normal.x,normal.y,normal.z)
       uv.push(.75+.247*k,.503+.494*t)
       if(j&&k!==-1){
         const u=xyz.length/3-1
         ix.push(u-stride-1,u-1,u-stride,u-stride,u-1,u)
       }
     }
   }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
 g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
 g.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 g.setIndex(ix)
 return g
}

function frond(ctx){
 const rng=random(559)
 const stem=t=>256+3*Math.sin(t*6)
 const h=t=>508-501*t
 for(const k of [-1,1])for(let i=0;i<34;i++){
   const t=.025+(i+.18*rng())*.0272
   const x=stem(t),y=h(t)
   const spread=Math.sin(t*Math.PI)**.63*(188+58*rng())
   const lift=spread*(.23+.22*rng()),w=(7+7*rng())*(1-.38*t)
   const u=x+k*spread,v=Math.max(5,y-lift)
   const color=58+28*rng()+8*t
   ctx.fillStyle='hsl('+(68+31*rng())+',19%,'+color+'%)'
   ctx.beginPath()
   ctx.moveTo(x,y+w)
   ctx.bezierCurveTo(x+spread*k*.27,y+w*.76,u-spread*k*.27,v+w*1.7,u,v)
   ctx.bezierCurveTo(u-.28*spread*k,v+.22*w,x+spread*k*.24,y-1.1*w,x,y-w*.48)
   ctx.fill()
   ctx.strokeStyle='rgba(39,66,34,.25)'
   ctx.lineWidth=2.2
   ctx.beginPath()
   ctx.moveTo(x,y)
   ctx.quadraticCurveTo(x+k*spread*.48,y-.28*lift,u,v)
   ctx.stroke()
 }
 ctx.fillStyle='#cebf7e'
 ctx.beginPath()
 ctx.moveTo(248,h(0))
 ctx.bezierCurveTo(256,350,250,150,256,h(1))
 ctx.bezierCurveTo(257,150,268,350,264,h(0))
 ctx.fill()
}

function palmBark(ctx){
 const rng=random(2854)
 ctx.fillStyle='#d7d3ba';ctx.fillRect(128,0,64,256)
 for(let j=0;j<12;j++){
   const y=5+j*256/12
   for(const [offset,color] of [[0,'#817962'],[3,'#f6efd1']]){
     ctx.strokeStyle=color
     ctx.lineWidth=2.4
     ctx.beginPath()
     ctx.moveTo(128,y+offset)
     ctx.bezierCurveTo(146,y+offset+8*rng(),178,y+offset-7*rng(),192,y+offset)
     ctx.stroke()
   }
 }
 for(let i=0;i<1100;i++){
   ctx.fillStyle=i%3?'#554c3c49':'#fffbde87'
   ctx.fillRect(128+rng()*63,rng()*256,1,rng()*5)
 }
}

function scars(ctx){
 const rng=random(8524)
 for(let i=0;i<14;i++){
   ctx.save()
   ctx.translate(9+110*rng(),9+232*rng())
   ctx.rotate(.41*rng()-.22)
   const w=2+4*rng(),d=1.21+1.28*rng()
   for(let k=4;k>=1;k--){
     ctx.beginPath()
     ctx.ellipse(0,0,w*k/4,w*k*d/4,0,0,2*Math.PI)
     ctx.fillStyle=k%2?'#47372a98':'#efe1b88a'
     ctx.fill()
   }
   ctx.restore()
 }
 // Líquenes discontinuos y escamas de la peridermis sobre las vetas.
 for(let i=0;i<33;i++){
   let x=8+112*rng(),y=5+239*rng()
   for(let j=0;j<19;j++){
     ctx.fillStyle=j%2?'#a9ba9264':'#e0dab773'
     ctx.fillRect(x,y,4*rng(),5*rng())
     x+=4*rng()-2;y+=5*rng()-2.4
   }
 }
 for(let i=0;i<3700;i++){
   ctx.fillStyle=i%3?'#2e231742':'#fff6d56b'
   ctx.fillRect(128*rng(),256*rng(),1,1+2.4*rng())
 }
}

function crossCut(ctx){
 const rng=random(7030)
 ctx.save()
 ctx.translate(224,128)
 ctx.fillStyle='#f8e6bf';ctx.fillRect(-32,-128,64,256)
 for(let r=2;r<=29;r+=2+2*rng()){
   ctx.strokeStyle='#985b2c90'
   ctx.lineWidth=r>26?2.1:.96
   ctx.beginPath()
   for(let j=0;j<=36;j++){
     const a=j*Math.PI/18,d=r+.49*Math.sin(5*a)+.4*rng()
     ctx.lineTo(d*Math.cos(a)+2,d*Math.sin(a)-1.6)
   }
   ctx.stroke()
 }
 for(let j=0;j<4;j++){
   ctx.rotate(.54+rng()*1.89)
   ctx.fillStyle='#583c299e'
   ctx.beginPath()
   ctx.moveTo(30,0);ctx.lineTo(10+10*rng(),1.48);ctx.lineTo(30,1.91);ctx.fill()
 }
 ctx.restore()
}

// Atlas de follaje y corteza, en coordenadas de cada pieza. El filtrado
// por mipmaps mantiene estable la textura cuando se balancea la rama.
export function forestMaps(){
 const rng=random(434)
 const bark=texture(256,256,ctx=>{
   ctx.fillStyle='#d7cebd';ctx.fillRect(0,0,128,256)
   for(let i=0;i<660;i++){
     const x=rng()*128,y=rng()*256,d=9+66*rng(),bend=7*rng()-3
     ctx.strokeStyle=i%3?'#38251356':'#fff7e279'
     ctx.lineWidth=.6+2.9*rng()
     for(const v of [y,y-256]){
       ctx.beginPath();ctx.moveTo(x,v)
       ctx.bezierCurveTo(x+bend,v+d*.38,x-bend,v+d*.67,x,v+d)
       ctx.stroke()
     }
   }
   scars(ctx)
   palmBark(ctx)
   crossCut(ctx)
 })
 // Dos bases densas, remates y una fronda pinnada. Sólo la vegetación
 // ocupa el búfer de profundidad. Los huecos conservan cielo y sombras.
 const leaves=texture(1024,1024,ctx=>{
   const n=512
   function stem(x,y,u,v,width){
     ctx.strokeStyle='#928463'
     ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(x,y)
     ctx.quadraticCurveTo((x+u)*.5,(v+y)*.5+8,u,v);ctx.stroke()
   }
   function leaf(x,y,a,l,w,c){
     ctx.save();ctx.translate(x,y);ctx.rotate(a)
     const bend=l*(rng()-.47)*.29
     const hue=74+Math.floor(rng()*42),sat=5+Math.floor(rng()*28)
     ctx.beginPath();ctx.moveTo(0,0)
     ctx.bezierCurveTo(l*.29,-w*.73,l*.59,-w+bend,l,bend)
     ctx.bezierCurveTo(l*.67,w*.89+bend,l*.36,w*.81,0,0)
     ctx.fillStyle='hsl('+hue+','+sat+'%,'+Math.min(99,c)+'%)';ctx.fill()
     ctx.beginPath();ctx.moveTo(0,0)
     ctx.bezierCurveTo(l*.29,-w*.68,l*.59,-w+bend,l,bend)
     ctx.quadraticCurveTo(l*.55,bend*.55-w*.21,0,0)
     ctx.fillStyle='rgba(46,64,35,.23)';ctx.fill()
     ctx.strokeStyle='rgba(255,253,192,.3)';ctx.lineWidth=.87
     ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(.39*l,bend*.4-.09*w,.9*l,.91*bend);ctx.stroke()
     ctx.restore()
   }
   for(let tile=0;tile<4;tile++){
     ctx.save();ctx.translate((tile&1)*n,(1-(tile>>1))*n)
     ctx.beginPath();ctx.rect(0,0,n,n);ctx.clip()
     if(tile===3){frond(ctx);ctx.restore();continue}
     const tip=tile>=2, count=tip?17:59
     const trunk=tile&1?-.046:.058
     const x=t=>n*(.5+trunk*Math.sin(t*3.83))
     stem(256,498,x(1),78,tip?5:9)
     for(let j=0;j<count;j++){
       const along=tip?.08+.91*j/(count-1):.045+.93*rng()
       const cx=x(along),cy=472-along*334
       const side=j%2?-1:1
       const spread=Math.sin(along*3.15)**.7
       const u=cx+side*(tip?52+109*spread:189*spread)*(.57+.42*rng())
       const v=cy-(tip?44:20)-32*rng()
       stem(cx,cy,u,v,tip?2:3.1)
       const length=tip?71:38
       const steps=tip?12:21
       const value=45+rng()*19+13*along
       for(let k=0;k<steps;k++){
         const f=(k+.7)/steps
         const px=cx+(u-cx)*f,py=cy+(v-cy)*f+12*Math.sin(f*Math.PI)
         const theta=Math.atan2(v-cy,u-cx)
         const a=theta+((k%2?1:-1)*(.36+1.22*rng()))*(k===steps-1?.22:1)
         const l=length*(.52+.44*rng())
         leaf(px,py,a,l,l*(.21+.24*rng()),value+18*rng()+11*f)
       }
     }
     ctx.restore()
   }
 })
 leaves.wrapS=leaves.wrapT=T.ClampToEdgeWrapping
 leaves.anisotropy=2
 return {bark,leaves}
}
