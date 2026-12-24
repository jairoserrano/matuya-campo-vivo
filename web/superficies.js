// Texturas locales, repetibles, sin descargas ni acceso al reloj del modelo.
import * as T from 'three'
import {random} from './plantas.js'

export function texture(width,height,paint){
 const canvas=document.createElement('canvas')
 canvas.width=width;canvas.height=height
 paint(canvas.getContext('2d'))
 const map=new T.CanvasTexture(canvas)
 map.wrapS=map.wrapT=T.RepeatWrapping
 map.colorSpace=T.SRGBColorSpace
 map.anisotropy=4
 return map
}

export const crops=['empty','rice','banana','yam','corn','beans']
// Cultivos sin celda propia en el atlas: de lejos se ven como el más parecido.
const alike={cassava:'yam',ahuyama:'beans',palma:'banana'}
export const cell=k=>crops.indexOf(alike[k]||k)
export const tints=['#995f39','#abc44e','#41904a','#6c973d','#bcc347','#78ab42']

// Las filas lejanas se pintan una sola vez. Las seis celdas se filtran con
// mipmaps para que las hojas no parpadeen al mover la cámara.
export function cropAtlas(){
 const n=256,rng=random(214)
 return texture(n*3,n*2,ctx=>{
   crops.forEach((kind,i)=>{
     ctx.save()
     ctx.translate(i%3*n,(1-Math.floor(i/3))*n)
     ctx.beginPath();ctx.rect(0,0,n,n);ctx.clip()
     const rows=[7,9,4,6,7,7][i]
     const gap=n/rows
     ctx.fillStyle=['#996038','#918951','#726541','#807339','#977d38','#7c723b'][i]
     ctx.fillRect(0,0,n,n)
     if(i)for(let x=gap/2;x<n;x+=gap){
       const ridge=ctx.createLinearGradient(x-gap/2,0,x+gap/2,0)
       ridge.addColorStop(0,'#321e164d');ridge.addColorStop(.27,'#ffdd902e')
       ridge.addColorStop(.62,'#6b45151f');ridge.addColorStop(1,'#30180459')
       ctx.fillStyle=ridge;ctx.fillRect(x-gap/2,0,gap+.5,n)
     }
     if(i)for(let y=0;y<n+gap*.5;y+=gap*.85)for(let x=gap/2;x<n;x+=gap){
       ctx.save()
       ctx.translate(x+gap*.11*(rng()-.5),y+gap*.19*(rng()-.5))
       ctx.fillStyle='#221e0e99'
       ctx.beginPath();ctx.ellipse(gap*.09,gap*.08,gap*.48,gap*.62,0,0,Math.PI*2);ctx.fill()
       ctx.rotate(rng()*Math.PI)
       for(let j=0;j<11;j++){
         ctx.rotate(2.4)
         const length=(.28+.37*rng())*gap,width=gap*[0,.07,.165,.21,.091,.195][i]
         ctx.fillStyle=j<4?['','#526e23','#1e643c','#355e2a','#657414','#415f1a'][i]:
           j<8?tints[i]:['','#e7d759','#8abe51','#a7c564','#ffdc53','#b6ce68'][i]
         ctx.beginPath();ctx.ellipse(length*.54,0,length*.61,width*(.65+rng()*.45),0,0,Math.PI*2);ctx.fill()
       }
       ctx.restore()
     }
     ctx.restore()
   })
 })
}

// Un mosaico lineal y periódico para todas las parcelas. R da el relieve,
// GB su gradiente, A identifica los terrones más claros. Se filtran juntos
// con mipmaps, sin volver a calcular ruido ni derivadas en cada fragmento.
export function soilDetail(){
 const n=256,rng=random(19),field=new Float32Array(n*n)
 const data=new Uint8ClampedArray(n*n*4)
 for(const [cells,strength] of [[4,.19],[16,.22],[32,.24],[64,.22],[128,.18],[256,.14]]){
   const noise=new Float32Array(cells*cells)
   for(let i=0;i<noise.length;i++)noise[i]=(rng()-.5)*strength
   for(let y=0;y<n;y++){
     const v=y*cells/n,iy=Math.floor(v),f=v-iy
     const a=iy*cells,b=((iy+1)%cells)*cells
     for(let x=0;x<n;x++){
       const u=x*cells/n,c=Math.floor(u),d=(c+1)%cells,t=u-c
       field[y*n+x]+=(noise[a+c]*(1-t)+noise[a+d]*t)*(1-f)+(noise[b+c]*(1-t)+noise[b+d]*t)*f
     }
   }
 }
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   const i=y*n+x
   data[4*i]=128+320*field[i]
   data[4*i+1]=128+440*(field[y*n+(x+n-1)%n]-field[y*n+(x+1)%n])
   data[4*i+2]=128+440*(field[(y+n-1)%n*n+x]-field[(y+1)%n*n+x])
   data[4*i+3]=1900*(field[i]-.19)
 }
 const map=new T.DataTexture(new Uint8Array(data.buffer),n,n)
 map.wrapS=map.wrapT=T.RepeatWrapping
 map.generateMipmaps=true
 map.minFilter=T.LinearMipmapLinearFilter
 map.magFilter=T.LinearFilter
 map.anisotropy=4
 map.needsUpdate=true
 return map
}
