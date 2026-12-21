import * as T from 'three'
import {random} from './plantas.js'

// Una capa de luminancia por material. La paleta de la vereda sigue viniendo
// de las instancias. Los mipmaps de cada capa son independientes para evitar
// que las vetas o las juntas parpadeen al alejar la cámara.
export const finishId=Object.freeze({
 lime:1,tile:2,brick:3,metal:4,wood:5,road:6,path:7,grass:8,plank:9,glass:10
})
const n=256
export function materialMap(){
 const count=Object.keys(finishId).length
 const data=new Uint8Array(n*n*count)
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=n
 const ctx=canvas.getContext('2d',{willReadFrequently:true})
 const rng=random(7321)
 const grey=v=>{v=Math.round(v);return 'rgb('+v+','+v+','+v+')'}
 const rect=(x,y,w,h,a)=>{ctx.fillStyle=grey(a);ctx.fillRect(x,y,w,h)}
 function ramp(x,y,w,h,stops,vertical=false){
   const g=ctx.createLinearGradient(x,y,x+(vertical?0:w),y+(vertical?h:0))
   for(const [t,a] of stops)g.addColorStop(t,grey(a))
   ctx.fillStyle=g;ctx.fillRect(x,y,w,h)
 }
 // Todos los bordes conservan la continuidad al repetir la textura.
 function grain(num,r,shade,ratio=1){
   for(let i=0;i<num;i++){
     const x=rng()*n,y=rng()*n,w=(.33+.75*rng())*r,h=w*ratio
     const angle=rng()*1.4-.7
     ctx.fillStyle=grey(rng()<.42?246:58)
     ctx.globalAlpha=(.15+rng()*.8)*shade
     const margin=Math.max(w,h)
     for(let u=x>n-margin?x-n:x;u<n+margin;u+=n)
       for(let v=y>n-margin?y-n:y;v<n+margin;v+=n){
         ctx.beginPath();ctx.ellipse(u,v,w,h,angle,0,Math.PI*2);ctx.fill()
       }
   }
   ctx.globalAlpha=1
 }
 function layer(index,noise){
   const pix=ctx.getImageData(0,0,n,n).data
   for(let i=0;i<n*n;i++){
     const v=pix[i*4]+noise*(rng()-.5)
     data[(index-1)*n*n+i]=Math.max(0,Math.min(255,v))
   }
   rect(0,0,n,n,164)
 }
 rect(0,0,n,n,164)
 grain(380,9,.085);grain(1600,1.3,.18)
 layer(finishId.lime,27)
 // Tejas de barro. La hilada superior proyecta una sombra y cada canal
 // tiene un borde iluminado y uno oscuro, incluso en la cubierta plana.
 for(let j=0;j<12;j++)for(let i=0;i<16;i++){
   const x=i*16,y=j*n/12,delta=rng()*35-17
   ramp(x,y,16,n/12+1,[[0,98+delta],[.08,149+delta],[.31,193+delta],
     [.58,182+delta],[.82,147+delta],[.954,113+delta],[1,95]])
   ctx.globalAlpha=.69
   ramp(x,y,16,5,[[0,72],[.36,85],[1,168]],true)
   rect(x+1,y+n/12-1,13,1.1,211+delta)
   ctx.globalAlpha=1
 }
 layer(finishId.tile,19)
 rect(0,0,n,n,202)
 for(let y=0;y<n;y+=8)for(let x=-((y%16)?8:0);x<n;x+=16){
   const c=119+55*rng()
   rect(x,y,15,7,c)
   rect(x,y,15,.84,c-37)
   rect(x+1,y+6,14,.8,c+28)
 }
 layer(finishId.brick,23)
 for(let x=0;x<n;x+=16){
   ramp(x,0,16,n,[[0,106],[.14,135],[.23,197],[.35,172],[.87,156],[1,137]])
   for(let y=6;y<n;y+=64)rect(x+2,y,1.5,2,95)
 }
 grain(260,1.25,.26)
 layer(finishId.metal,10)
 for(let i=0;i<380;i++){
   const x=rng()*n,y=rng()*n,width=.2+rng()*2.3
   ctx.lineWidth=width;ctx.strokeStyle=grey(rng()<.5?81:218)
   ctx.globalAlpha=.1+rng()*.35
   for(const shift of [0,-n]){
     ctx.beginPath();ctx.moveTo(x,y+shift)
     ctx.bezierCurveTo(x+2,y+shift+19,x-2,y+shift+38,x,y+shift+44+rng()*21)
     ctx.stroke()
   }
 }
 ctx.globalAlpha=1
 for(let k=0;k<9;k++){
   const x=12+232*rng(),y=20+212*rng()
   for(let j=1;j<=4;j++){
     ctx.beginPath();ctx.ellipse(x,y,j*1.3,j*4,.07,0,2*Math.PI)
     ctx.strokeStyle=grey(96+j*12);ctx.lineWidth=.82;ctx.stroke()
   }
 }
 layer(finishId.wood,18)
 function dirt(road){
   const edges=[[0,102],[.035,118],[.08,152],[.12,169]]
   const track=road?[[.17,151],[.215,138],[.29,165],[.4,181],[.49,165]]:[[.3,174],[.48,162]]
   const half=edges.concat(track)
   ramp(0,0,n,n,half.concat(half.map(([u,v])=>[1-u,v]).reverse()))
   grain(620,7,.12,1.7);grain(1460,1.3,.47,.8)
   for(let i=0;i<1250;i++){
     const x=(rng()>.5?1:-1)*(rng()**2)*23
     rect(x<0?x+n:x,rng()*n,.5+rng()*2.4,1+rng()*5,76+136*rng())
   }
 }
 dirt(true);layer(finishId.road,34)
 dirt(false);layer(finishId.path,31)
 grain(260,11,.22);grain(2000,.75,.55,4.1)
 layer(finishId.grass,30)
 for(let x=0;x<n;x+=32){
   ramp(x,0,32,n,[[0,71],[.07,119],[.11,193],[.16,164],[.82,158],[1,145]])
   for(let i=0;i<42;i++)rect(x+2+rng()*29,rng()*248,1,rng()*25,122+rng()*65)
   for(const y of [6,249])for(const u of [6,26])rect(x+u,y,1.6,1.6,82)
 }
 layer(finishId.plank,21)
 // Cristal con una franja alta de cielo, vegetación al fondo y dos
 // reflejos oblicuos. No requiere otra cámara ni una textura de entorno.
 ramp(0,0,n,n,[[0,87],[.31,121],[.48,157],[.53,177],[.65,206],[.93,221],[1,168]],true)
 ctx.globalAlpha=.41
 for(let i=0;i<26;i++){
   ctx.beginPath()
   ctx.arc(10*i,89+17*Math.sin(i*1.235),9+18*rng(),0,Math.PI*2)
   ctx.fillStyle=grey(69+rng()*43);ctx.fill()
 }
 ctx.fillStyle=grey(255)
 for(const x of [34,80,209]){
   ctx.beginPath();ctx.moveTo(x-56,0);ctx.lineTo(x-32,0)
   ctx.lineTo(x+94,n);ctx.lineTo(x+69,n);ctx.fill()
 }
 ctx.globalAlpha=1
 layer(finishId.glass,5)
 const map=new T.DataArrayTexture(data,n,n,count)
 map.format=T.RedFormat
 map.wrapS=map.wrapT=T.RepeatWrapping
 map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter
 map.generateMipmaps=true;map.anisotropy=2;map.needsUpdate=true
 return map
}

export const vertexFinish=`
 vec3 sizeM=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
 vec3 surfacePoint=position*sizeM;
 vec2 cut=abs(normal.x)>.5?surfacePoint.yz:abs(normal.y)>.5?surfacePoint.xz:surfacePoint.xy;
 if(finishId>5.5 && finishId<7.5){
   if(abs(normal.z)>.5)
     cut=sizeM.x>sizeM.y?vec2(position.y+.5,localPlace.x*.51):vec2(position.x+.5,localPlace.y*.51);
   else cut=vec2(.03+.10*position.z,.51*(localPlace.x+localPlace.y));
 }else if(finishId==2.||finishId==4.){
   cut=abs(instanceMatrix[0].z)>.01?surfacePoint.yx:surfacePoint.xy;
   cut*=vec2(.91,.85);
 }else if(finishId==5.&&sizeM.x>sizeM.z)cut=cut.yx;
 else if(finishId==3.)cut*=vec2(.81,1.04);
 else if(finishId==10.)cut=position.xz+.5;
 else if(finishId==9.)cut*=vec2(1.25,.71);
 surfaceUv=vec3(cut,finishId-1.);
`
export const fragmentFinish=`
 if(surfaceUv.z>=0.){
   float materialTone=texture(localGrain,surfaceUv).r;
   float nearDetail=1.-smoothstep(.032,.18,max(fwidth(surfaceUv.x),fwidth(surfaceUv.y)));
   float amount=(materialTone-.643)*nearDetail;
   diffuseColor.rgb*=1.+1.75*amount;
   if(surfaceUv.z>8.5){
     vec3 sky=vec3(.068,.177,.234)*(1.-.77*nightLevel);
     diffuseColor.rgb+=reflections*sky*max(0.,materialTone-.38)*nearDetail;
   }else if(surfaceUv.z>4.5 && surfaceUv.z<6.5){
     float edge=smoothstep(.37,.5,abs(surfaceUv.x-.5));
     diffuseColor.rgb*=mix(vec3(.96,.91,.83),vec3(.64,.72,.46),edge*.76*nearDetail);
   }else if(surfaceUv.z<.5 || abs(surfaceUv.z-2.)<.5 || surfaceUv.z>7.5){
     float base=1.-smoothstep(-.03,.28,localPlace.z+.07*fine.g);
     diffuseColor.rgb*=1.-.26*base;
   }
 }
`
