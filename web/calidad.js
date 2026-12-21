import * as T from 'three'
import {names,preferences,readProfile,profile,storageKey,adaptiveLevel} from './perfiles.js'

// Una misma preferencia para el campo, las partidas y los recorridos.
// El archivo puede abrirse sin los controles del visor en el documento.
export function presentation(renderer,sun,atmosphere,crowd,density,controls){
 let settings=readProfile()
 const adaptive=adaptiveLevel(navigator,()=>update())
 const canvas=renderer.domElement
 const list=controls?.querySelector('#quality')
 const status=controls?.querySelector('output')
 const gl=renderer.getContext()
 const maxSide=Math.min(renderer.capabilities.maxTextureSize,gl.getParameter(gl.MAX_RENDERBUFFER_SIZE))
 const selects=[]
 let current,refresh=true
 function update(){
   current=profile(settings,adaptive.value)
   const q=current
   q.shadow=Math.min(maxSide,q.shadow)
   if(q.shadow!==sun.shadow.mapSize.x||!!q.shadow!==renderer.shadowMap.enabled){
     sun.shadow.dispose()
     sun.shadow.map=sun.shadow.mapPass=null
     sun.shadow.mapSize.set(q.shadow||1,q.shadow||1)
     sun.castShadow=renderer.shadowMap.enabled=!!q.shadow
     renderer.shadowMap.needsUpdate=true
   }
   renderer.toneMapping=q.tone?T.AgXToneMapping:T.NoToneMapping
   renderer.toneMappingExposure=q.tone?1.16:1
   crowd.quality(q.character,q.reach)
   atmosphere.quality(q)
   density.configure(q)
   refresh=true
   if(controls){
     list.value=settings.profile
     for(const s of selects){
       const index=s.name==='tone'?0:s.name==='reflections'?Number(q.level>1):s.name==='resolution'?null:q.level
       if(index!=null)s.options[0].text='Perfil · '+s.options[index+1].text
       s.value=settings[s.name]??''
     }
     window.dispatchEvent(new Event('matuya-recursos'))
   }
   report()
 }
 function report(){
   if(!status)return
   const {size,wanted,failed}=atmosphere.terrain
   const title=names[current.level]+(Object.keys(settings).length>1?' · Ajustado':'')
   const pixels=canvas.width+' × '+canvas.height+' px'
   const texture=failed?(size?size+' px':'Base')+' (sin descarga)':size?size+' px':wanted?'Cargando…':'Base'
   const shadows=current.shadow?current.shadow+' px':'Sin mapa'
   const text=title+' · '+pixels+'\nTexturas · '+texture+'     Sombras · '+shadows
   if(status.textContent!==text)status.textContent=text
 }
 function save(next){
   settings=preferences(next)
   try{localStorage.setItem(storageKey,JSON.stringify(settings))}
   catch{console.warn('Matuya · preferencias gráficas solo para esta sesión')}
   adaptive.reset()
   update()
 }
 if(controls){
   const group=controls.querySelector('details')
   const yes=['No','Sí']
   for(const [key,title,choices=names] of [
     ['resolution','Resolución',['Dinámica','1×','1,5×','2×']],
     ['texture','Texturas',['Base','256 px','512 px','1024 px']],
     ['shadow','Sombras',['Contacto','1024 px','2048 px','4096 px']],
     ['reach','Distancia de detalle'],['foliage','Vegetación'],['character','Detalle humano'],
     ['air','Atmósfera'],['reflections','Reflejos',yes],['ao','Oclusión ambiental',['No','Suave','Media','Intensa']],
     ['tone','Tonos',['Original','AgX']]
   ]){
     const label=document.createElement('label'),select=document.createElement('select')
     select.name=key
     select.add(new Option('Del perfil',''))
     choices.forEach((v,i)=>select.add(new Option(v,i)))
     label.append(title,select)
     group.append(label)
     selects.push(select)
     select.onchange=()=>save({...settings,[key]:select.value})
   }
   group.append(controls.querySelector('button'))
   list.onchange=()=>save({profile:list.value})
   controls.querySelector('button').onclick=()=>save({profile:settings.profile})
   window.addEventListener('matuya-recursos',report)
 }
 update()
 function frame(now){
   const ratio=density.ratio
   density.frame(now)
   if(current.auto)adaptive.frame(now,density.ratio,density.ceiling)
   if(ratio!==density.ratio)report()
 }
 function reset(){density.reset();adaptive.reset()}
 function resize(w,h){
   density.resize(w,h,Math.min(devicePixelRatio,maxSide/Math.max(1,w,h)))
   renderer.setSize(w,h,false)
   report()
 }
 function changed(){
   const result=refresh
   refresh=false
   return result
 }
 return {get value(){return current},frame,reset,resize,changed}
}
