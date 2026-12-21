// Utilidades de reproducción. Los episodios no contienen las órdenes de
// conducción del vivo. Solo unir posiciones exteriores continuas que constan
// en el archivo, sin fabricar viajes, causas de espera o muestras intermedias.
import * as T from 'three'
import {anchor,crowd} from './multitud.js'
import {signature} from './personajes.js'
import {pace} from './pisada.js'
import {approach,atCounter} from './filas.js'
import {sightline} from './marchas.js'
import {walkingSpace} from './paso-libre.js'
import {separation} from './separacion.js'
import {environment} from './ambiente.js'
import {footing} from './suelo.js'
import {territory} from './territory.js'
import {nightScene} from './noche.js'
import {inside} from './plantas.js'
import {scaleDetail} from './escala.js'
import {parcels} from './parcelas.js'
import {resolution} from './resolucion.js'
import {presentation} from './calidad.js'

export function landscape3D(renderer,camera,controls,map,focus=null){
 const scene=new T.Scene(),floor=footing()
 scene.background=new T.Color(0xb6deeb)
 const grid=territory(scene,map,floor)
 const light=new T.HemisphereLight()
 const sun=new T.DirectionalLight()
 scene.add(sun,sun.target,light)
 sun.castShadow=true
 sun.shadow.mapSize.set(1024,1024)
 renderer.shadowMap.enabled=true
 renderer.shadowMap.autoUpdate=false
 renderer.shadowMap.type=T.PCFSoftShadowMap
 const detail=scaleDetail(grid,sun)
 const depth=sightline(scene)
 const ambience=environment(scene,grid,map,sun,light,renderer,null)
 const night=focus?nightScene(scene,grid.panes,document.createElement('select'),focus):null
 const space=walkingSpace(grid.physics),passers=separation(grid.physics)
 const figures=crowd(scene,sun,floor,night?.lights,grid.physics,passers)
 const density=resolution(ratio=>renderer.setPixelRatio(ratio))
 const quality=presentation(renderer,sun,ambience,figures,density)
 const canvas=renderer.domElement
 quality.resize(canvas.clientWidth,canvas.clientHeight)
 const models=new Map(),visible=[]
 const point=new T.Vector3(),matrix=new T.Matrix4(),frustum=new T.Frustum()
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 let previous=-1,now=-1
 const view={
   pixels:p=>view.scale/Math.max(.01,camera.position.distanceTo(p)),
   centered:()=>true
 }
 // El paseo corto carece de una serie de cultivos. La repetición sí
 // los registra y permite reutilizar el mismo recorte por parcela.
 const fields=focus&&map.plots.length?parcels(scene,map.plots.map(({x,y})=>({
   region:[[-2,-1.85],[1.85,-1.85],[2,1.85],[-1.9,1.85]].map(([u,v])=>new T.Vector2(x+u,y+v))
 })),map,grid):null
 if(fields)for(const p of fields.plots)floor.plot(p.box,(x,y)=>inside(x,y,p.pts,0))

 function frame(i,minute,actors,crops,day){
   const adjacent=i===previous+1&&previous!==-1
   if(!adjacent)now=-1
   previous=i
   grid.clock?.(minute)
   ambience.light(minute/60,day)
   if(fields)fields.update({plots:crops.map(([crop,growth,dry])=>({crop,growth,dry}))},-1)
   for(const m of visible)m.root.visible=false
   visible.length=0
   for(const p of actors){
     const {uid,x,y,u=x,v=y}=p
     let m=models.get(uid)
     if(!m||m.signature!==signature(p)){
       m?.root.removeFromParent()
       m=anchor(p)
       models.set(uid,m)
       scene.add(m.root)
     }
     const next=adjacent&&m.index===i-1
     const a=next&&m.u===x&&m.v===y&&!grid.physics.blocked(m.last[1],m.last[2])?
       [0,m.last[1],m.last[2]]:space.point(0,x,y)
     if(!a)continue
     if(!next){
       m.approach=null
       m.phase=m.strength=m.shiftX=m.shiftY=m.root.rotation.z=0
       m.drawX=m.drawY=m.lastX=m.lastY=null
     }
     const path=m.path=[a],distance=Math.hypot(u-x,v-y)
     if(distance>.002&&distance<1.6){
       if(next&&m.approach&&m.drawX!=null){
         a[1]=m.drawX;a[2]=m.drawY
         m.shiftX=m.shiftY=0
       }
       const b=space.point(1,u,v,a)
       if(b&&!space.append(path,b))path.length=1
     }
     m.last=path.at(-1)
     m.u=u;m.v=v;m.index=i;m.person=p
     m.service=p.service
     m.packet={space}
     m.resting=p.action==='Esperando auxilio'||p.reason==='Pausa de mediodía'
     m.working=p.action==='Atendiendo accidente'
     visible.push(m)
   }
 }
 function draw(u,time,follow){
   const target=controls.target
   const dt=now===-1?0:Math.max(0,Math.min(100,time-now))
   const tracked=models.get(follow)
   if(time!==now){
     now=time
     passers.begin()
     for(const m of visible){
       const {root,path}=m
       let x=path[0][1],y=path[0][2]
       for(let k=1;k<path.length;k++){
         const a=path[k-1],b=path[k]
         if(u>b[0])continue
         const w=(u-a[0])/(b[0]-a[0]||1)
         x=a[1]+w*(b[1]-a[1]);y=a[2]+w*(b[2]-a[2])
         const angle=Math.atan2(b[1]-a[1],a[2]-b[2])-root.rotation.z
         root.rotation.z+=Math.atan2(Math.sin(angle),Math.cos(angle))*(dt?1-Math.exp(-dt/54):1)
         break
       }
       root.position.set(x,y,0)
       m.moving=path.length>1
       if(m.service?.seat||m.approach)approach(m,dt,false)
       passers.place(m,dt,floor)
       root.position.z=floor.height(root.position.x,root.position.y)
       pace(m,dt,false)
       if(m.service)atCounter(m)
     }
   }
   if(tracked?.index===previous){
     const delta=point.copy(tracked.root.position)
     delta.z+=tracked.root.scale.z*(tracked.resting?.37:.53)
     delta.sub(target)
     camera.position.add(delta);target.add(delta)
     depth.value=controls.getDistance()
   }else depth.value=0
   controls.update()
   camera.updateMatrixWorld()
   frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
   view.scale=renderer.domElement.clientHeight/(2*Math.tan(camera.fov*Math.PI/360))
   const clock=reduced.matches?0:time
   ambience.frame(camera,target,clock,false)
   detail(view,camera,true,quality.value.reach)
   fields?.frame(view,camera,frustum,null,clock,true,39,quality.value.foliage)
   for(const m of visible){
     const p=m.root.position
     const size=view.pixels(p)
     const q=point.copy(p);q.z+=m.root.scale.z*.5;q.project(camera)
     m.root.visible=Math.abs(q.x)<1.23&&Math.abs(q.y)<1.4&&Math.abs(q.z)<1&&size>2
     if(m.root.visible)figures.collect(m,size,tracked)
   }
   figures.draw(clock)
   renderer.render(scene,camera)
 }
 function dispose(){
   ambience.dispose()
   fields?.dispose()
   sun.shadow.dispose()
   const resources=new Set()
   scene.traverse(o=>{
     if(o.isInstancedMesh)resources.add(o)
     if(o.geometry)resources.add(o.geometry)
     if(o.material){
       resources.add(o.material)
       if(o.material.map)resources.add(o.material.map)
     }
   })
   for(const resource of resources)resource.dispose()
 }
 return {grid,night,frame,draw,dispose,quality}
}
