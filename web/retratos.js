import * as T from 'three'
import {units} from './medidas.js'
import {requestAnatomy,anatomyReady} from './rostros.js'
import {character} from './personajes.js'

export function portraits(el,onPick,locate){
 el.innerHTML=`<div class="porControls"><h2>Habitantes 3D</h2><button>Etapas</button><button>Hogar</button><button>Individual</button><select aria-label="Elegir habitante"></select></div>
 <div class="porScroll"><div class="porStage"><canvas aria-label="Retratos en tres dimensiones"></canvas><div></div></div></div>
 <div class="porControls"><strong></strong><span></span><button>Ver en mapa</button><a>Ficha ↗</a></div>
 <div class="porArrows"><button aria-label="Personajes anteriores">←</button><button aria-label="Más personajes">→</button></div>
 <small>Retratos del censo · Arrastra para girar y toca un personaje para seleccionarlo.</small>`
 const [sample,home,single,go]=el.querySelectorAll('button')
 const canvas=el.querySelector('canvas'),stage=canvas.parentNode,strip=stage.lastChild,select=el.querySelector('select')
 const arrows=el.querySelector('.porArrows')
 arrows.firstChild.onclick=()=>stage.parentNode.scrollBy({left:-224,behavior:'smooth'})
 arrows.lastChild.onclick=()=>stage.parentNode.scrollBy({left:224,behavior:'smooth'})
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,20)
 camera.up.set(0,0,1)
 let renderer
 try{renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true})}
 catch{el.textContent='Activa WebGL para ver los personajes 3D.';return ()=>{}}
 renderer.setPixelRatio(Math.min(2,devicePixelRatio))
 const sun=new T.DirectionalLight(0xffefd8,2.18)
 sun.position.set(-3,-4,6)
 scene.add(sun,new T.HemisphereLight(0xfffdfa,0xf7ddc1,1.9))
 const lineup=new T.Group()
 scene.add(lineup)
 const disk=new T.CylinderGeometry(1,1,.025,48).rotateX(Math.PI/2)
 const colors=[0xbacdb4,0x3d9378].map(color=>new T.MeshStandardMaterial({color}))
 let waiting=false
 let world,person,mode='sample',angle=.16,start,cut,shown=[]
 function paint(){
   if(!shown.length||!stage.clientWidth)return
   const width=stage.clientWidth,height=canvas.clientHeight
   arrows.hidden=width<=stage.parentNode.clientWidth
   const span=Math.max(1.56,shown.length*.89*height/width)
   camera.left=-(camera.right=span*width/height/2)
   camera.bottom=-(camera.top=span/2)
   camera.position.set(0,-5,1.56);camera.lookAt(0,0,.58)
   camera.updateProjectionMatrix()
   renderer.setSize(width,height,false)
   lineup.children.forEach((obj,i)=>{
     obj.position.x=((i+.5)/shown.length-.5)*camera.right*2
     obj.rotation.z=angle
   })
   renderer.render(scene,camera)
 }
 const observer=new ResizeObserver(paint);observer.observe(stage);observer.observe(stage.parentNode)
 function draw(){
   if(!anatomyReady()&&!waiting){
     waiting=true
     requestAnatomy().then(ready=>{if(ready&&person&&el.isConnected&&!el.hidden)draw()})
   }
   const list=world.residents
   const bands=[[0,1],[2,5],[6,11],[12,17],[18,59,'F'],[18,59,'M'],[60,150,'F'],[60,150,'M']]
   shown=mode==='sample'?bands.map(([lo,hi,sex])=>[person,...list].find(p=>p.age>=lo&&p.age<=hi&&(!sex||p.sex===sex))).filter(Boolean)
     :mode==='home'?list.filter(r=>r.home===person.home).sort((a,b)=>b.age-a.age):[person]
   stage.style.minWidth=shown.length*112+'px'
   lineup.traverse(o=>{if(o.geometry?.userData.privatePose)o.geometry.dispose()})
   lineup.clear();strip.replaceChildren()
   for(const p of shown){
     const actor=character(p,true,true)
     actor.animate(0,false)
     const {root}=actor
     root.scale.divideScalar(units(1.71))
     const selected=p.uid===person.uid
     const group=new T.Group(),base=new T.Mesh(disk,colors[+selected])
     base.position.z=-.014;base.scale.set(.37,.33,1)
     group.add(base,root);lineup.add(group)
     const button=document.createElement('button')
     button.textContent=p.uid+' · '+(p.age===0?'Bebé':p.age+(p.age===1?' año':' años'))
     button.title=p.category+' · H'+p.home
     button.setAttribute('aria-pressed',selected)
     button.onclick=()=>pick(p)
     strip.append(button)
   }
   for(const [i,b] of [sample,home,single].entries())b.setAttribute('aria-pressed',mode===['sample','home','single'][i])
   select.value=person.uid
   home.textContent='Hogar H'+person.home
   el.querySelector('strong').textContent=person.uid+' · '+person.category+' · '+person.age+(person.age===1?' año':' años')
   el.querySelector('span').textContent=[person.displayAction||person.action||person.role,person.serviceInfo].filter(Boolean).join(' · ')
   const link=el.querySelector('a')
   link.href='generaciones.html?uid='+person.uid+(cut?'&tick='+world.tick:'')+'#detail'
   go.onclick=()=>locate(person)
   paint()
   const index=shown.indexOf(person)
   stage.parentNode.scrollLeft=(index+.5)*stage.clientWidth/shown.length-stage.parentNode.clientWidth/2
 }
 function pick(p){
   person=p
   if(!shown.includes(p))mode='home'
   if(onPick)onPick(p.uid)
   else draw()
 }
 sample.onclick=()=>{mode='sample';draw()}
 home.onclick=()=>{mode='home';draw()}
 single.onclick=()=>{mode='single';draw()}
 select.onchange=()=>pick(world.residents.find(p=>p.uid===select.value))
 canvas.onpointerdown=e=>{start=[e.clientX,angle];canvas.setPointerCapture(e.pointerId)}
 canvas.onpointermove=e=>{
   if(!start)return
   angle=start[1]+(e.clientX-start[0])*.015
   lineup.children.forEach(obj=>obj.rotation.z=angle)
   renderer.render(scene,camera)
 }
 canvas.onpointercancel=()=>{start=null}
 canvas.onpointerup=e=>{
   const i=Math.floor((e.clientX-canvas.getBoundingClientRect().left)/canvas.clientWidth*shown.length)
   if(start&&Math.abs(e.clientX-start[0])<5&&shown[i])pick(shown[i])
   start=null
 }
 return (w,p,historical,tab)=>{
   el.hidden=!p
   if(!p)return
   if(world!==w)select.replaceChildren(...w.residents.map(a=>new Option(a.uid+' · '+a.category+' · H'+a.home,a.uid)))
   world=w;cut=historical
   if(tab)mode=tab
   else if(person&&person.uid!==p.uid&&mode==='sample'&&!shown.some(a=>a.uid===p.uid))mode='home'
   person=p;draw()
 }
}
