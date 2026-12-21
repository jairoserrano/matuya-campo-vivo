import * as T from 'three'
import {OrbitControls} from './vendor/OrbitControls.js'
import {landscape3D} from './archivo-3d.js'
const $=id=>document.getElementById(id),canvas=document.querySelector('canvas')
const data=await (await fetch('paseo.json')).json()
const renderer=new T.WebGLRenderer({canvas,antialias:true})
renderer.setPixelRatio(Math.min(devicePixelRatio,1.7))
const camera=new T.PerspectiveCamera(46,1,.032,440)
camera.up.set(0,0,1)
const controls=new OrbitControls(camera,canvas)
Object.assign(controls,{enablePan:false,minDistance:.72,maxDistance:20,maxPolarAngle:1.48})
const film=landscape3D(renderer,camera,controls,data)
let previous=-1,dirty=true
window.addEventListener('matuya-recursos',()=>{dirty=true})
controls.addEventListener('change',()=>{dirty=true})
canvas.addEventListener('webglcontextrestored',()=>{dirty=true;renderer.shadowMap.needsUpdate=true})
function resize(){
 dirty=true
 const w=canvas.clientWidth,h=canvas.clientHeight
 film.quality.resize(w,h)
 camera.aspect=w/Math.max(h,1);camera.updateProjectionMatrix()
}
new ResizeObserver(resize).observe(canvas);resize()
// Fragmentos de la misma corrida. Cada botón inicia la ventana del participante.
const scenes=[['Niño','R67',61,74,-1],['Niña','R8',3,22,.85],['Madre','C14',27,49,1],['Abuela','R14',42,62,-.7],['Abuelo','C273',53,74,.8],['Padre','C286',55,71,1]]
const slider=document.querySelector('input'),buttons=[]
let index,uid,lo,hi,t,paused=false,last=0
const v=(...xyz)=>new T.Vector3(...xyz)
function select(i){
 index=i;previous=-1;last=0;dirty=true
 const [name,key,from,to,side]=scenes[i]
 uid=key;lo=t=from;hi=to
 const p=data.people[key],[x,y]=data.frames[t][uid]
 const small=p.age<12
 $('who').textContent=name+' · '+p.age+' años · '+uid
 controls.target.set(x,y,small?.19:.277)
 camera.position.copy(controls.target).add(v(side,-1,.55).setLength(small?1.06:1.49))
 controls.update()
 slider.min=lo;slider.max=hi;slider.value=t
 buttons.forEach((button,j)=>button.setAttribute('aria-pressed',i===j))
}
scenes.forEach(([name],i)=>{
 const b=document.createElement('button');b.textContent=name;b.onclick=()=>select(i)
 document.querySelector('nav').append(b);buttons.push(b)
})
function pause(value){last=0;dirty=true;paused=value;$('play').textContent=paused?'Reproducir':'Pausar'}
$('play').onclick=()=>pause(!paused)
$('repeat').onclick=()=>{t=lo;pause(false)}
slider.oninput=()=>{pause(true);t=+slider.value}
select(0)
document.addEventListener('visibilitychange',()=>{last=0})
renderer.setAnimationLoop(now=>{
 if(document.hidden){last=0;return}
 if(paused&&!dirty){film.quality.reset();return}
 if(!paused)film.quality.frame(now)
 if(last&&!paused)t+=Math.min(120,now-last)*.0024
 last=now
 if(t>hi)select((index+1)%scenes.length)
 slider.value=t
 const i=Math.floor(t)
 if(i!==previous){
   previous=i
   const from=data.frames[i],to=data.frames[i+1]||from,actors=[]
   const [cx,cy]=from[uid]
   for(const id in from){
     const [x,y]=from[id]
     if(Math.hypot(cx-x,cy-y)>15)continue
     const [u,v,gait]=to[id]||from[id]
     actors.push({...data.people[id],x,y,u,v,gait})
     if(id===uid)$('activity').textContent=gait||(x!==u||y!==v?'Caminando':'En pausa')
   }
   const minute=data.minute+i
   film.frame(i,minute,actors,undefined,data.day)
   $('minute').textContent='Día '+data.day+' · '+Math.floor(minute/60)+':'+String(minute%60).padStart(2,'0')
 }
 dirty=false
 film.draw(t-i,t*1000/2.4,uid)
})
