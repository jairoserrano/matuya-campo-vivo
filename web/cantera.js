// Un atlas local para las hiladas de piedra, las tapas, la cenefa vidriada
// y las molduras. Los dibujos se generan solo una vez por plaza.
import * as T from 'three'
import {texture} from './superficies.js'
import {random} from './plantas.js'
import {falls,plume} from './surtidores.js'

const tau=2*Math.PI
const blocks=[3,181],cap=[195,268],tiles=[281,341],stone=[356,509]

export function masonry(){
 const rnd=random(634912)
 return texture(512,512,c=>{
   function rect(color,x,y,w,h){
     c.fillStyle=color
     c.fillRect(x,y,w,h)
   }
   function block(x,y,w,h,color){
     rect('#91795c',x,y,w,h)
     rect(color,x+1,y+1,w-2,h-2)
     rect('#fff8db8c',x+1,y+1,w-2,1.6)
     rect('#fff8db55',x+1,y+1,1,h-2)
     rect('#45271042',x+1,y+h-2.5,w-1,1.5)
   }
   rect('#f0dec1',0,0,512,512)
   const lime=['#f1e5ca','#e7d5b2','#e3c8a5','#e3cfb6','#ecddbc','#f5e5c6']
   for(const [y,h,dx] of [[2,90,0],[92,90,-64],[194,76,0]]){
     const start=Math.floor(rnd()*lime.length)
     for(let i=0;i<4+(dx?1:0);i++)block(dx+i*128,y,128,h,lime[(start+(i%4))%lime.length])
   }
   // Poros, granos de cuarzo y pequeñas vetas horizontales.
   for(let i=0;i<7200;i++){
     const x=rnd()*512,y=rnd()*512,r=.4+Math.pow(rnd(),5)*9
     c.fillStyle=i%2?'#8c6b4b':'#ffffef'
     c.globalAlpha=.025+.28*rnd()/Math.sqrt(r)
     c.beginPath()
     c.ellipse(x,y,r*(.8+1.45*rnd()),.45+.34*r,rnd()*.77-.385,0,tau)
     c.fill()
   }
   c.globalAlpha=1
   for(let i=0;i<8;i++){
     const x=64*i
     block(x,279,64,64,i%2?'#1f676a':'#23626b')
     c.save()
     c.translate(x+32,311)
     c.fillStyle='#ffe3a3'
     c.beginPath()
     for(let k=0;k<16;k++){
       const r=k%2?12:27
       c.lineTo(r*Math.cos(k*tau/16),r*Math.sin(k*tau/16))
     }
     c.closePath();c.fill()
     c.rotate(Math.PI/4)
     rect('#3a9593',-9,-9,18,18)
     rect('#d79459',-5,-5,10,10)
     for(const a of [-1,1])for(const b of [-1,1])rect('#7abaaa',a*23-3,b*9-3,6,6)
     c.restore()
   }
 })
}

// Secciones torneadas con aristas independientes. Las piezas de latón
// usan el mismo lote que la cantería, sin una malla por boquilla.
export function cutStone(near,beds=[]){
 const xyz=[],normal=[],uv=[],tint=[],faces=[]
 const color=new T.Color()
 function band(r,z,R,Z,repeats,text,hex,steps,x=0,y=0,lower=0,upper=0){
   const start=xyz.length/3,dr=R-r,dz=Z-z,l=Math.hypot(dr,dz)
   color.setHex(hex)
   for(let i=0;i<=steps;i++){
     const f=i/steps,a=f*tau,c=Math.cos(a),s=Math.sin(a)
     const wave=1-Math.cos(a*12)
     for(let k=0;k<=1;k++){
       const groove=k?upper:lower
       const rad=(k?R:r)-groove*wave,light=1-.14*groove/.007*wave
       xyz.push(x+rad*c,y+rad*s,k?Z:z)
       normal.push(c*dz/l,s*dz/l,-dr/l)
       uv.push(f*repeats,1-text[1-k]/512)
       tint.push(color.r*light,color.g*light,color.b*light)
     }
     if(i===steps)continue
     const j=start+i*2
     if(r)faces.push(j,j+2,j+1)
     if(R)faces.push(j+1,j+2,j+3)
   }
 }
 const rim=0xfff9ea,buff=0xf3e2c6,ochre=0xc7a077,damp=0xb6ae91
 function profile(steps,repeats,points,x,y){
   for(let i=1;i<points.length;i++){
     const [r,z]=points[i-1],[R,Z,h=0xffffff,map=stone,n=repeats,g=0]=points[i]
     band(r,z,R,Z,n,map,h,steps,x,y,points[i-1][5],g)
   }
 }
 const broad=near?112:32,small=near?72:28
 // El plano superior de la terraza está a 0,0545. El guardapolvo nace
 // debajo de él y la cara interior baja hasta sumergirse en el vaso.
 profile(broad,14,[
   [2.08,.049],[2.08,.0585,ochre],[1.65,.0585,0xc19168,cap],
   [1.65,.109,0xab8a69],[1.606,.129,buff],[1.606,.305,rim,blocks],
   [1.62,.312,ochre],[1.62,.321,buff],[1.616,.325,ochre],
   [1.616,.381,0xffffff,tiles],[1.65,.39,ochre],[1.67,.403,buff],
   [1.67,.45,rim,cap],[1.657,.467,rim],[1.497,.467,0xffffff,cap],
   [1.48,.451,rim],[1.48,.43,buff],[1.48,.367,damp]
 ])
 profile(small,2,[
   [.33,.39],[.33,.448,damp],[.31,.475,buff],[.276,.49,rim],
   [.276,.528,ochre],[.24,.55,buff,stone,2,near?.007:0],[.217,.93,rim,stone,2,near?.007:0],
   [.236,.948,buff],[.25,.963,ochre],[.25,1.004,0xffffff,tiles],
   [.29,1.025,buff],[.38,1.042,rim],[.52,1.075,buff],
   [.669,1.129,rim],[.754,1.18,buff],[.761,1.194,ochre],
   [.761,1.241,0xffffff,tiles,9],[.787,1.251,ochre],[.79,1.287,buff],
   [.777,1.304,rim],[.73,1.304,rim,cap,7],[.72,1.293,buff],[.72,1.24,damp]
 ])
 if(near){
   profile(32,1,[[.109,1.241],[.109,1.274,0x886942],[.076,1.287,0xcc9956],[0,1.287,0xb58d56]])
   for(const jet of [falls,plume])for(let i=0;i<jet.count;i++){
     const a=tau*i/jet.count,r=jet.width,z=jet.height
     profile(10,1,[[r*1.7,jet===falls?plume.water-.012:1.285],
       [r*1.7,z-.005,0xa87539],[r*1.95,z-.002,0xffc871],
       [r*1.95,z+.003,0xb08142],[r*.91,z+.003,0xffd380]],
     jet.start*Math.cos(a),jet.start*Math.sin(a))
   }
 }
 // En las ocho jardineras se prolonga la misma cenefa, en una
 // sola pasada y con un número entero de azulejos por cada lado.
 for(const {x,y,z,length,width,height} of beds){
   for(const [nx,ny] of [[1,0],[0,1],[-1,0],[0,-1]]){
     const span=nx?width:length,offset=(nx?length:width)/2+.001
     const start=xyz.length/3,reps=Math.round(span/height)/8
     for(const i of [-1,1])for(const j of [0,1]){
       xyz.push(x+nx*offset-ny*i*span/2,y+ny*offset+nx*i*span/2,z+j*height)
       normal.push(nx,ny,0)
       uv.push(i<0?0:reps,1-tiles[1-j]/512)
       tint.push(1,1,1)
     }
     faces.push(start,start+2,start+1,start+1,start+2,start+3)
   }
 }
 const geo=new T.BufferGeometry()
 for(const [key,d,size] of [['position',xyz,3],['normal',normal,3],['color',tint,3],['uv',uv,2]])
   geo.setAttribute(key,new T.Float32BufferAttribute(d,size))
 geo.setIndex(faces)
 return geo
}
