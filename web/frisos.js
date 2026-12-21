// Los rótulos y las franjas de las fachadas comparten un único atlas.
// Son acabados de poco relieve. Las jambas, aleros, antepechos y soportes
// son sólidos independientes y se leen también de perfil.
import * as T from 'three'
import {texture} from './superficies.js'
import {random} from './plantas.js'
import {crops} from './bodega.js'

const names={
 market:['MERCADO','#82391c'],government:['ALCALDÍA','#224c52'],
 network:['CASA COMUNAL','#65412c'],school:['ESCUELA','#226258'],
 clinic:['PUESTO DE SALUD','#196c69'],loma:['LA LOMA','#145956'],vega:['LA VEGA','#624778']
}
const cells={}
Object.keys(names).forEach((name,i)=>cells[name]=[0,64*i,384,64])
Object.keys(crops).forEach((key,i)=>cells[key]=[384,64*i,128,64])
cells.scale=[384,320,128,128]
Object.assign(cells,{
 plain:[0,448,32,64],paint:[13,477,6,6],thatch:[32,448,480,64],
 screen:[512,0,512,64],slats:[512,64,512,64],base:[512,128,512,64],
 weave:[512,192,512,64],shutters:[512,256,256,256],window:[768,256,256,256]
})
function atlas(){
 return texture(1024,512,g=>{
   const rng=random(1153)
   function rect(c,x,y,w,h){g.fillStyle=c;g.fillRect(x,y,w,h)}
   function wash(x,y,w,h,colors,vertical=true){
     const gradient=g.createLinearGradient(x,y,x+(vertical?0:w),y+(vertical?h:0))
     colors.forEach((c,i)=>gradient.addColorStop(i/(colors.length-1),c))
     rect(gradient,x,y,w,h)
   }
   function tile(name,draw){
     const [x,y,w,h]=cells[name]
     g.save()
     g.translate(x,y)
     g.beginPath();g.rect(0,0,w,h);g.clip()
     draw()
     for(let j=0;j<w*h/16;j++)rect(j%3?'#48382012':'#ffeee511',rng()*w,rng()*h,1+rng()*1.5,1+rng()*2)
     g.restore()
   }
   rect('#73503d',0,0,1024,512)
   rect('#fff',0,448,512,64)
   for(const [key,[text,ink]] of Object.entries(names))tile(key,()=>{
     g.save()
     g.scale(.75,1)
     rect(ink,0,0,512,64)
     g.strokeStyle='#f5daa0';g.lineWidth=1.6
     g.beginPath();g.roundRect(12,7,488,50,7);g.stroke()
     g.font='bold 39px Georgia,serif'
     g.textAlign='center';g.textBaseline='middle'
     g.fillStyle='#fff5db'
     g.fillText(text,256,34,394)
     for(const x of [28,484]){
       g.beginPath();g.arc(x,32,4,0,Math.PI*2);g.fillStyle='#ffc775';g.fill()
     }
     g.restore()
   })
   for(const [key,text] of Object.entries(crops))tile(key,()=>{
     rect('#21463b',0,0,128,64)
     g.lineWidth=1.6;g.strokeStyle='#c6b479'
     g.beginPath();g.roundRect(6,6,116,52,5);g.stroke()
     g.fillStyle='#fdf5d9'
     g.textAlign='center';g.textBaseline='middle'
     g.font='bold 32px Georgia,serif'
     g.fillText(text,64,34,100)
   })
   tile('scale',()=>{
     rect('#294644',0,0,128,128)
     g.fillStyle='#f2e1bd';g.beginPath();g.arc(64,64,57,0,Math.PI*2);g.fill()
     g.translate(64,64)
     for(let i=0;i<36;i++){
       rect('#2c3a32',-1,-54,2,i%3?6:11)
       g.rotate(Math.PI/18)
     }
     rect('#b73822',-2,-48,4,59)
     g.fillStyle='#303936';g.beginPath();g.arc(0,0,6,0,Math.PI*2);g.fill()
   })
   tile('screen',()=>{
     // Celosía de bloque calado. Luces y sombras de la arista interior.
     rect('#402f26',0,0,512,64)
     for(let x=0;x<512;x+=32)for(const y of [0,32]){
       rect('#dccaab',x+1,y+1,31,31)
       for(const [r,dy,c] of [[13,0,'#fff0d6'],[12,1,'#9d795e'],[10,2,'#43332f'],[8,2,'#262529']]){
         g.fillStyle=c;g.beginPath()
         for(let i=0;i<4;i++)g.lineTo(x+16+r*Math.cos(i*Math.PI/2),y+16+dy+r*Math.sin(i*Math.PI/2))
         g.closePath();g.fill()
       }
     }
   })
   tile('slats',()=>{
     for(let j=0;j<8;j++)wash(0,j*8,512,8,['#141917','#393934','#ddcaa7','#9b8c6f'])
     for(let x=0;x<512;x+=64)wash(x,0,5,64,['#ad967c','#e6cda9','#514433'],false)
   })
   tile('base',()=>{
     wash(0,0,512,64,['#fffded','#fbf1e8','#faf5e2','#e8dcc5','#c6b8a5'])
     for(let i=0;i<230;i++)rect('#5f544008',rng()*512,48+rng()*16,1+rng()*10,-(rng()**2)*27)
     rect('#6353488c',0,8,512,2);rect('#fffcfa',0,10,512,2)
   })
   tile('weave',()=>{
     rect('#66402b',0,0,512,64)
     for(let i=0;i<128;i++)for(let j=0;j<4;j++){
       wash(i*4,j*16+(i%2)*8,3.6,16,['#714129','#c1844c','#f1c987','#a46936','#7b492f'])
     }
   })
   tile('thatch',()=>{
     wash(0,0,480,64,['#644028','#935930','#c48c52','#d09d60','#9e633b'])
     for(let i=0;i<370;i++){
       const x=rng()*480
       g.lineWidth=.55+rng()*1.6
       g.strokeStyle=i%3?'#f6d79a4a':'#4b321e73'
       g.beginPath();g.moveTo(x,rng()*18)
       g.lineTo(x+6-12*rng(),63-rng()*10);g.stroke()
     }
   })
   for(const key of ['shutters','window'])tile(key,()=>{
     rect('#72523c',0,0,256,256)
     rect('#feeccb',9,10,238,235)
     for(const x of [19,133]){
       wash(x,21,104,212,['#092a2d','#184244','#38706a','#234643'])
       if(key==='shutters'){
         for(let i=0;i<15;i++)wash(x,21+i*14,104,14,['#141f21','#153634','#55787b','#8eaba2','#40635c'])
       }else{
         for(const offset of [0,40]){
           g.fillStyle='#d7eee015';g.beginPath()
           g.moveTo(x+offset,21);g.lineTo(x+offset+22,21);g.lineTo(x+offset+60,231)
           g.lineTo(x+offset+38,231);g.closePath();g.fill()
         }
         for(const y of [86,155])wash(x,y,104,9,['#65574b','#fff0da','#f3dfb8'])
       }
       wash(x,17,104,29,['#00050983','#08111900'])
     }
     wash(4,232,248,12,['#fff4da','#e5d6b3','#bc956b'])
   })
 })
}

// Una sola llamada para todas las caras. Las coordenadas usan metros de
// calle ya convertidos a unidades de la escena. Las bandas sobre el repello
// cambian de tono con la conservación registrada por el motor.
export function panels(){
 const points=[],uv=[],colors=[],indices=[]
 let ink,vertices
 function quad(name,corners,tint){
   const [u,v,w,h]=cells[name],start=points.length/3
   const c=new T.Color(tint)
   for(let j=0;j<4;j++){
     const l=j===1||j===2?1:0,t=j>1?1:0
     points.push(...corners[j])
     uv.push((u+3+l*(w-6))/1024,1-(v+3+(1-t)*(h-6))/512)
     colors.push(c.r,c.g,c.b)
   }
   indices.push(start,start+1,start+2,start,start+2,start+3)
 }
 function add(name,x,y,z,width,height,angle=0,tint=0xffffff){
   const dx=Math.cos(angle)*width/2,dy=Math.sin(angle)*width/2,dz=height/2
   quad(name,[[x-dx,y-dy,z-dz],[x+dx,y+dy,z-dz],[x+dx,y+dy,z+dz],[x-dx,y-dy,z+dz]],tint)
 }
 // Las manecillas comparten el lote de las inscripciones. Cada minuto de
 // simulación basta con subir ocho vértices, incluidos los saltos del replay.
 function dial(x,y,z,minute){
   function pointer(a,bottom,top,width,face){
     const s=Math.sin(a),c=Math.cos(a)
     const at=(d,t)=>[x+d*s+t*c,face,z+d*c-t*s]
     return [at(bottom,-width),at(bottom,width),at(top,width),at(top,-width)]
   }
   for(let i=0;i<12;i++)quad('plain',pointer(i*Math.PI/6,i%3?.238:.213,.265,i%3?.009:.014,y),0x254640)
   let last=Number.isFinite(minute)?Math.floor(minute):0
   const start=points.length/3
   const hours=t=>pointer(t*Math.PI/360,-.036,.174,.017,y-.004)
   const minutes=t=>pointer(t*Math.PI/30,-.04,.239,.011,y-.009)
   quad('plain',hours(last),0x633626)
   quad('plain',minutes(last),0x253732)
   return time=>{
     if(!Number.isFinite(time)||!vertices||Math.floor(time)===last)return
     last=Math.floor(time)
     let i=start
     for(const p of [...hours(last),...minutes(last)])vertices.setXYZ(i++,...p)
     vertices.clearUpdateRanges()
     vertices.addUpdateRange(3*start,24)
     vertices.needsUpdate=true
   }
 }
 function skirting(f,owner,paint,width,depth,middle,top){
   const {x,y,s}=f,start=colors.length/3,base=new T.Color(paint),c=new T.Color()
   const dust=new T.Color(0xb89172)
   let last=-1
   function tone(level){return c.copy(base).lerp(dust,.27*(1-level/20))}
   const grade=value=>Number.isFinite(value)?Math.max(0,Math.min(20,Math.round(value/5))):20
   last=grade(owner.condition)
   const shade=tone(last),z=top*s/2
   add('base',x,y+s*(middle+depth/2)+.004,z,s*width,2*z,Math.PI,shade)
   for(const k of [-1,1])add('base',x+k*(width*s/2+.004),y+s*middle,z,s*depth,2*z,k*Math.PI/2,shade)
   f.maintain=condition=>{
     const level=grade(condition)
     if(last===level||!ink)return
     last=level;tone(level)
     for(let i=start;i<start+12;i++)ink.setXYZ(i,c.r,c.g,c.b)
     ink.needsUpdate=true
   }
 }
 function install(scene){
   const geometry=new T.BufferGeometry()
   ink=new T.Float32BufferAttribute(colors,3).setUsage(T.DynamicDrawUsage)
   vertices=new T.Float32BufferAttribute(points,3).setUsage(T.DynamicDrawUsage)
   geometry.setAttribute('position',vertices)
   geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
   geometry.setAttribute('color',ink)
   geometry.setIndex(indices)
   geometry.computeVertexNormals()
   points.length=uv.length=colors.length=indices.length=0
   const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({map:atlas(),vertexColors:true,roughness:.86}))
   mesh.name='Carpintería y rótulos'
   mesh.userData.detail=true;mesh.castShadow=mesh.receiveShadow=true
   scene.add(mesh)
 }
 return {add,skirting,install,dial,quad}
}
