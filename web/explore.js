import {companion} from './acompanar.js'
import {navigation} from './navigation.js'
import * as T from 'three'
import {places} from './territory.js'
import {labels as labelSpace} from './rotulos.js'
import {crops,tints,cell} from './superficies.js'

const $=id=>document.getElementById(id)
const vec=(...xyz)=>new T.Vector3(...xyz)
const clamp=T.MathUtils.clamp
export function explore(camera,controls,canvas,grid,plots,boot,choose,onCamera){
 const plan=camera,space=labelSpace(canvas)
 const nav=navigation(plan,controls,canvas,c=>{camera=c;onCamera(c)},()=>{flight=null;onMap=false},boot,grid.physics,grid.floor)
 const wide=!!boot.town,half=boot.town?.borde??boot.town?.half
 const allPlaces=places
 const sector=$('sector'),parcel=$('parcel')
 const areas=[['Plaza mayor',0,0,22],['Casco urbano',0,0,62],['Norte',0,42,43],['Oriente',42,0,43],['Sur',0,-42,43],['Occidente',-42,0,43]]
 let width=1,height=1,redraw=true
 const isolate=$('isolate'),names=$('names')
 const centered=q=>!isolate.checked||Math.max(Math.abs(q.x),Math.abs(q.y))<.76
 const textVisible=q=>names.checked&&centered(q)
 const pixels=point=>{
   if(camera===plan)return plan.zoom*height/32
   const dist=point?Math.hypot(point.x-camera.position.x,point.y-camera.position.y,camera.position.z):camera.position.distanceTo(controls.target)
   return height/(2*Math.tan(camera.fov*Math.PI/360)*Math.max(1,dist))
 }
 $('lens').classList.toggle('wide',wide)
 $('lens').hidden=false
 function visit(index){
   clear()
   if(index===''){overview();return}
   const [,x,y,span]=areas[index]
   fly(x,y,span*Math.max(1,height/width),Number(index)===0)
   sector.value=''
 }
 if(wide){
   areas.forEach(([name],i)=>sector.add(new Option(name,i)))
   $('destinations').add(new Option('Plaza mayor','plaza'),1)
   $('destinations').add(new Option('Casco urbano','town'),2)
 }
 sector.onchange=()=>visit(sector.value)
 plots.forEach(({center:{x,y}},i)=>{
   const direction=Math.abs(x)>Math.abs(y)?(x>0?'Oriente':'Occidente'):(y>0?'Norte':'Sur')
   parcel.add(new Option('P'+(i+1)+' · '+direction,i))
 })
 parcel.onchange=()=>{
   if(parcel.value==='')return
   const i=Number(parcel.value),p=plots[i]
   choose(i);focus(p.center.x,p.center.y,8);parcel.value=''
 }
 canvas.addEventListener('pointerdown',()=>{$('lens').open=false})
 const labels=$('landmarks'),map=$('mini'),sites=[],keys=new Set()
 let flight,selected=null,first=true,onMap=false
 const region=plots.length>13
 function resize(){
   width=Math.max(1,canvas.clientWidth)
   height=Math.max(1,canvas.clientHeight)
   redraw=true
   const aspect=width/height
   nav.resize();plan.left=-16*aspect;plan.right=16*aspect
   plan.top=16;plan.bottom=-16;plan.updateProjectionMatrix()
   controls.minZoom=wide?Math.min(.16,aspect*12/half):Math.min(.49,aspect*(region?.32:.52))
   controls.maxZoom=14
   camera.updateProjectionMatrix()
   space.invalidate()
   if(first||onMap){first=false;overview(false)}
 }
 function fly(x,y,span,close=false,smooth=true,map=false){
   onMap=map
   if(nav.locate(x,y,span))return
   const target=vec(x,y,0),offset=vec(close?.24:wide?0:.085,close?-1.32:wide?(map&&width>=700?-.71:-.52):-.68,1).setLength(wide?300:60)
   const zoom=clamp(32/span,controls.minZoom,controls.maxZoom)
   const dest=target.clone().add(offset)
   if(!smooth||matchMedia('(prefers-reduced-motion: reduce)').matches){
     flight=null;camera.position.copy(dest);controls.target.copy(target);camera.zoom=zoom
     camera.updateProjectionMatrix();controls.update();return
   }
   flight={start:performance.now(),from:camera.position.clone(),at:controls.target.clone(),zoom:camera.zoom,target,dest,endZoom:zoom}
 }
 function overview(smooth=true){
   nav.set("plan")
   selected=null
   if(wide){
     sector.value=''
     const tall=width>=700,tilt=tall?.816:.89
     const pixels=Math.min((width-68)/(2*half),Math.max(height*.57,height-(tall?188:174))/(2*half*tilt))
     fly(0,0,height/Math.max(.1,pixels),false,smooth,true)
     return
   }
   fly(0,-.45,Math.max(29,(region?94:40)*height/width),false,smooth,true)
 }
 function focus(x,y,span){selected=null;fly(x,y,span,true)}
 const byId=id=>allPlaces.find(p=>p.id===id)
 function open(p,travel=true){
   if(!p)return
   if(p.life && !$('lifeTab').hidden){
     $('lifeTab').click()
     $('destinations').value=p.id
     $(p.id+'Block').scrollIntoView({block:'nearest'})
     if(travel)fly(p.x,p.y-.65,10,true)
     return
   }
   $('socialTab').click()
   selected=p.id
   update(society)
   const section=p.group!==undefined?'communities':p.id
   $('socialPanel').dataset.focus=section
   $('siteTitle').textContent=p.group!==undefined?'Cooperativa · '+p.name:p.name
   $('siteName').hidden=false
   if(section==='network')$('residents').parentElement.open=true
   $('destinations').value=p.id
   document.querySelector('aside').scrollTop=0
   if(travel)fly(p.x,p.y-.85,Math.max(8.5,8*height/width),true)
 }
 function clear(){
   $('socialPanel').removeAttribute('data-focus')
   $('siteName').hidden=true
   $('destinations').value=''
   selected=null
 }
 const tabs=['farmTab','socialTab','lifeTab','ruralTab','booksTab']
 for(const tab of tabs)$(tab).addEventListener('click',clear)
 for(const p of allPlaces){
   const label=document.createElement('button')
   label.textContent=p.name;label.className='pin'
   label.dataset.site=p.id;label.style.setProperty('--accent',p.color)
   label.onclick=()=>open(p)
   labels.append(label)
   const center=vec(p.x,p.y,p.z*.5)
   const size=vec(p.group!==undefined?4.6:5.2,3.4,p.z+.5)
   sites.push({p,label,box:new T.Box3().setFromCenterAndSize(center,size)})
   $('destinations').add(new Option(p.name,p.id))
 }
 $('destinations').onchange=e=>{
   if(e.target.value==='plaza')visit(0)
   else if(e.target.value==='town')visit(1)
   else if(e.target.value==='field'){
     $('farmTab').click()
     fly(0,wide?42:-.7,Math.max(15,24*height/width))
   }else if(e.target.value.startsWith('fab:')){
     const [x,y]=e.target.value.slice(4).split(',').map(Number)
     focus(x,y,8);e.target.value=''
   }else open(byId(e.target.value))
 }
 $('map').onclick=()=>{clear();overview()}
 $('hex').onclick=()=>{grid.visible=!grid.visible;$('hex').setAttribute('aria-pressed',grid.visible)}
 function zoomBy(factor){
   flight=null;onMap=false
   nav.zoom(factor)
 }
 $('zoomIn').onclick=()=>zoomBy(1.35)
 $('zoomOut').onclick=()=>zoomBy(1/1.35)
 // El menú lateral queda oculto hasta que alguien lo muestre. Elegir algo en el
 // mapa solo deja un aviso en la pestaña del borde.
 const folded=()=>document.body.classList.contains('expanded')
 function fold(hide,news=false){
   document.body.classList.toggle('expanded',hide)
   $('expand').setAttribute('aria-pressed',hide)
   $('expand').title=hide?'Mostrar el menú lateral':'Ampliar mapa'
   const edge=$('panelToggle'),label=hide?'Mostrar el menú lateral'+(news?' · Hay información de lo que elegiste':''):'Ocultar el menú lateral'
   edge.classList.toggle('news',news)
   edge.setAttribute('aria-expanded',!hide);edge.setAttribute('aria-label',label);edge.title=label
 }
 for(const id of ['expand','panelToggle'])$(id).onclick=e=>{
   fold(!folded())
   // Solo se recuerda lo que decidió la persona, no lo que abre el visor.
   if(e.isTrusted)try{localStorage.setItem('matuya.menu',folded()?'oculto':'visible')}catch{}
 }
 fold(folded())
 for(const id of tabs)$(id).addEventListener('click',()=>{if(folded())fold(true,true)})
 function hit(ray){
   let found,near=Infinity
   for(const s of sites){
     if(!centered(vec(s.p.x,s.p.y,1).project(camera)))continue
     const pos=ray.intersectBox(s.box,vec())
     if(pos&&pos.distanceTo(ray.origin)<near){found=s.p;near=pos.distanceTo(ray.origin)}
   }
   if(found)open(found)
   return !!found
 }
 const minimapPaths=plots.map(({pts})=>'<polygon fill="#b39950" stroke="#f9e7ac" stroke-width=".14" points="'+pts.map(p=>[p.x,-p.y].join(',')).join(' ')+'"/>').join('')
 map.classList.toggle('square',wide)
 if(wide)map.setAttribute('viewBox',[-half,-half,2*half,2*half].join(' '))
 else if(region)map.setAttribute('viewBox','-46 -19 92 38')
 map.innerHTML=(wide?`<rect x="${-half}" y="${-half}" width="${2*half}" height="${2*half}" fill="#638357"/><rect x="-28" y="-28" width="56" height="56" fill="#b6a375"/>`+boot.homes.map(h=>`<rect x="${h.x-1}" y="${-h.y-1}" width="2" height="2" fill="#ffe2a3"/>`).join(''):'<rect x="-46" y="-19" width="92" height="38" fill="#638357"/><path d="M-46 10 L-28 12 Q-19 8 -10 11 T9 10 T28 9 T46 10" stroke="#76ccd3" stroke-width="2.4" fill="none"/>')+minimapPaths+
 allPlaces.map(p=>'<circle cx="'+p.x+'" cy="'+(-p.y)+'" r="1.5" fill="'+p.color+'" stroke="#203831" stroke-width=".4"/>').join('')+
 '<polygon id="viewport" fill="#fff" fill-opacity=".12" stroke="#fff" stroke-width=".58"/><circle r=".7" id="centerDot" fill="#fff"/>'
 const miniPlots=map.querySelectorAll('polygon:not(#viewport)')
 function mini(w,chosen){
   for(let i=0;i<miniPlots.length;i++){
     const {crop,dry}=w.plots[i]
     const fill=i===chosen?'#fff699':dry?'#d7a45f':tints[cell(crop)]||tints[0]
     const node=miniPlots[i]
     if(node.getAttribute('fill')!==fill)node.setAttribute('fill',fill)
   }
 }
 map.addEventListener('pointerdown',e=>{
   const q=new DOMPoint(e.clientX,e.clientY).matrixTransform(map.getScreenCTM().inverse())
   const site=allPlaces.find(p=>Math.hypot(q.x-p.x,q.y+p.y)<2)
   if(site){open(site);return}
   if(wide&&Math.abs(q.x)<8&&Math.abs(q.y)<6){visit(0);return}
   flight=null;onMap=false
   if(nav.locate(q.x,-q.y,13))return
   const delta=vec(q.x,-q.y,0).sub(controls.target)
   camera.position.add(delta);controls.target.add(delta)
   camera.zoom=Math.max(1.7,camera.zoom)
   camera.updateProjectionMatrix();controls.update()
 })
 controls.addEventListener('start',()=>{flight=null;onMap=false})
 window.addEventListener('keydown',e=>{
   if(document.querySelector('dialog[open]'))return
   if(e.altKey||e.ctrlKey||e.metaKey||e.target.matches('input,select,textarea'))return
   const key=e.key.toLowerCase()
   if(['w','a','s','d','arrowup','arrowleft','arrowdown','arrowright'].includes(key)){
     e.preventDefault();flight=null;onMap=false;keys.add(key)
   }
 })
 window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()))
 window.addEventListener('blur',()=>keys.clear())
 const cast=new T.Raycaster(),plane=new T.Plane(vec(0,0,1),0)
 let society,paths=false,lastRoutes=''
 const pathsLayer=$('paths')
 const routes=[]
 function update(s){
   if(!s)return
   society=s
   const p=byId(selected)
   const kg=n=>Number(n.toFixed(1)).toLocaleString('es-CO')+' kg'
   if(p){
     const g=s.groups[p.group]
     $('siteInfo').textContent=g?kg(g.harvested)+' cosechados · '+kg(g.sold)+' vendidos · '+kg(g.aid)+' de apoyo':
       p.id==='market'?kg(s.market.sold)+' en ventas mayoristas privadas acumuladas · cierre a las 17:00':
       p.id==='government'?kg(s.state.bought)+' comprados · '+kg(s.state.aid)+' distribuidos':
       kg(s.shared)+' compartidos · '+s.jobs+' colaboraciones'
   }
   if(!paths)return
   const flows=[['market','loma',s.groups[0].sold,'#ffcf59'],['market','vega',s.groups[1].sold,'#ffcf59'],
     ['government','loma',s.groups[0].aid,'#ace0ff'],['government','vega',s.groups[1].aid,'#ace0ff'],
     ['loma','vega',s.shared,'#ebffaa']]
   const key=JSON.stringify(flows)
   if(key===lastRoutes)return
   lastRoutes=key
   redraw=true
   pathsLayer.replaceChildren()
   routes.length=0
   for(const [a,b,qty,color] of flows){
     if(qty<=0)continue
     const line=document.createElementNS('http://www.w3.org/2000/svg','path')
     line.setAttribute('fill','none')
     line.setAttribute('stroke',color)
     line.setAttribute('stroke-width','3')
     line.setAttribute('stroke-dasharray','7 5')
     const label=document.createElementNS(line.namespaceURI,'text')
     label.setAttribute('text-anchor','middle')
     label.textContent=kg(qty)
     pathsLayer.append(line,label)
     routes.push({a:byId(a),b:byId(b),line,label})
   }
   $('routeLegend').textContent=routes.length?'Acumulado · 🟡 Ventas totales · 🔵 Apoyo · 🟢 Ayuda mutua':'Sin intercambios todavía · cierre a las 17:00'
 }
 $('routes').onclick=()=>{
   paths=!paths
   $('routes').setAttribute('aria-pressed',paths)
   $('routeLegend').hidden=!paths
   pathsLayer.style.display=paths?'block':'none'
   if(paths){clear();visit(1);update(society)}
 }
 const chase=companion(controls,()=>camera)
 controls.addEventListener('start',chase.yield)
 function track(g){
   flight=null;onMap=false;nav.set('orbit')
   chase.follow(g,{here:vec(.52,-1.77,1.02-.56*g.scale.z)})
   controls.update()
 }
 // Acompañar a quien se pulsó, o a la puerta o el vehículo donde está.
 function accompany(g){
   const distant=nav.snapshot().mode!=='orbit'
   flight=null;onMap=false;nav.set('orbit')
   chase.follow(g,{distant,instant:matchMedia('(prefers-reduced-motion: reduce)').matches})
 }
 const untrack=chase.stop
 const worldMatrix=new T.Matrix4(),projection=new T.Matrix4()
 let wasSelected,wasIsolated,labelsVisible,hadPaths
 function frame(now,dt){
   const tracking=chase.frame(now)
   if(flight){
     const f=flight,u=clamp((now-f.start)/580,0,1),t=u*u*(3-2*u)
     controls.target.lerpVectors(f.at,f.target,t)
     camera.position.lerpVectors(f.from,f.dest,t)
     camera.zoom=f.zoom*(f.endZoom/f.zoom)**t
     camera.updateProjectionMatrix()
     if(u>=1)flight=null
   }
   if(document.querySelector('dialog[open]'))keys.clear()
   if(keys.size){
     const down=(k,d)=>Number(keys.has(k)||keys.has('arrow'+d))
     nav.move(down('d','right')-down('a','left'),down('w','up')-down('s','down'),dt/1000)
   }
   const t=controls.target
   const fix=vec(clamp(t.x,wide?-half:-45,wide?half:45)-t.x,clamp(t.y,wide?-half:-18,wide?half:18)-t.y,tracking?0:-t.z)
   t.add(fix);camera.position.add(fix)
   nav.frame(dt);camera.updateMatrixWorld()
   // Etiquetas, rutas y minimapa solo dependen de la proyección, selección
   // y capas. No recalcular el DOM si se mueven únicamente los habitantes.
   if(!redraw&&!space.dirty&&worldMatrix.equals(camera.matrixWorld)&&projection.equals(camera.projectionMatrix)&&
      wasSelected===selected&&wasIsolated===isolate.checked&&labelsVisible===names.checked&&hadPaths===paths)return false
   redraw=false
   worldMatrix.copy(camera.matrixWorld);projection.copy(camera.projectionMatrix)
   wasSelected=selected;wasIsolated=isolate.checked;labelsVisible=names.checked;hadPaths=paths
   if(paths){
     const placePoint=p=>{
       const q=vec(p.x,p.y,1).project(camera)
       return [(1+q.x)*width/2,(1-q.y)*height/2]
     }
     for(const {a,b,line,label} of routes){
       const [x,y]=placePoint(a),[u,v]=placePoint(b)
       const dx=u-x,dy=v-y
       const bend=a.id==='government'?-.24:a.id==='market'?.21:.16
       const curve=bend*(dx<0?-1:1)
       const cx=(x+u)/2-curve*dy,cy=(y+v)/2+curve*dx
       line.setAttribute('d','M'+x+' '+y+' Q'+cx+' '+cy+' '+u+' '+v)
       label.setAttribute('x',(x+2*cx+u)/4)
       label.setAttribute('y',(y+2*cy+v)/4-5)
     }
   }
   const distant=wide&&pixels()<7
   space.begin()
   for(const {label,p} of sites){
     const q=vec(p.x,p.y,p.z+.25).project(camera)
     const x=(q.x+1)*width/2,y=(1-q.y)*height/2
     const w=Math.max(65,31+p.name.length*7)
     label.hidden=distant||pixels(p)<7||!textVisible(q)||Math.abs(q.z)>1||x<0||x>width||y<0||y>height
     if(!label.hidden){
       const offset=[0,25,47,-25].find(d=>space.reserve(x,y+d,w,27))
       if(offset==null){label.hidden=true;continue}
       label.style.left=x+'px';label.style.top=y+offset+'px'
       label.classList.toggle('chosen',p.id===selected)
     }
   }
   const points=[[-1,1],[1,1],[1,-1],[-1,-1]].map(([x,y])=>{
     cast.setFromCamera({x,y},camera)
     const q=cast.ray.intersectPlane(plane,vec())
     const edge=q||cast.ray.at(160,vec())
     return [edge.x,-edge.y].join(',')
   })
   $('viewport').setAttribute('points',points.join(' '))
   $('centerDot').setAttribute('cx',t.x);$('centerDot').setAttribute('cy',-t.y)
   return true
 }
 return {get width(){return width},get height(){return height},space,mini,track,accompany,untrack,open,recover:nav.recover,face:nav.face,resize,focus,hit,frame,update,centered,textVisible,pixels,
   sit:nav.sit,rise:nav.rise,seated:nav.seated,snapshot:nav.snapshot,restore(s){onMap=false;flight=null;nav.restore(s)}}
}
