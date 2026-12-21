// Solo afecta al búfer WebGL. La cámara, el ratón, los textos y la simulación
// siempre usan las mismas dimensiones CSS y el mismo reloj.
export function resolution(apply){
 let ceiling=1,ratio=0,last=0,elapsed=0,frames=0,healthy=0,slow=0
 let width,height,device
 let policy={pixels:3800000,ratio:1.6,variable:true}
 function configure(next){
   const changed=policy.ratio!==next.ratio||policy.pixels!==next.pixels||policy.variable!==next.variable
   policy=next
   if(changed&&width)resize(width,height,device)
 }
 function reset(){
   last=elapsed=frames=healthy=slow=0
 }
 function resize(w,h,d){
   width=w;height=h;device=d
   const pixels=Math.max(1,width*height)
   ceiling=Math.min(device,policy.ratio,Math.max(1,Math.sqrt(policy.pixels/pixels)))
   reset()
   adjust(ceiling)
 }
 function adjust(value){
   const next=Math.min(ceiling,Math.max(.8,value))
   if(next===ratio)return
   ratio=next
   apply(next)
 }
 function frame(now){
   if(!policy.variable)return
   const dt=now-last
   last=now
   if(dt<=0||dt>160)return
   elapsed+=dt;frames++
   if(elapsed<1100)return
   const average=elapsed/frames
   elapsed=frames=0
   // Ignorar el arranque, un salto aislado y los paneles estables de 30 Hz.
   // Recuperar nitidez más despacio para evitar cambios de escala repetidos.
   slow=average>37?slow+1:0
   healthy=average<21?healthy+1:0
   if(slow>=2){adjust(ratio-.16);slow=0}
   else if(healthy>=5){adjust(ratio+.1);healthy=0}
 }
 return {resize,configure,frame,reset,get ceiling(){return ceiling},get ratio(){return ratio}}
}

// Intervalos entre dibujos reales del visor. Incluye los cuadros lentos que
// la resolución adaptativa descarta y funciona sin otro bucle de animación.
export function cadence(){
 let start=null,last,count,max
 function reset(){start=null}
 function frame(now){
   if(start===null||now<=last){
     start=last=now
     count=max=0
     return
   }
   max=Math.max(max,now-last)
   last=now
   count++
   const elapsed=now-start
   if(elapsed<2000)return
   const result={fps:Math.round(count*1000/elapsed),max:Math.round(max)}
   start=now
   count=max=0
   return result
 }
 return {reset,frame}
}

export function viewerMeter(panel,canvas){
 const timing=cadence()
 const rate=panel.querySelector('#visorFPS'),info=panel.querySelector('#visorFrames')
 let active=false,paused=null
 function update(){
   active=!document.hidden&&'popover' in panel&&panel.matches(':popover-open')
   timing.reset()
   paused=null
 }
 panel.addEventListener('toggle',update)
 document.addEventListener('visibilitychange',update)
 update()
 return stopped=>{
   if(!active)return
   if(stopped!==paused){
     paused=stopped
     rate.textContent=paused?'En reposo':'Midiendo…'
     info.textContent=paused?'Se redibuja al mover la cámara.':'Cuadros dibujados en los últimos 2 s'
     timing.reset()
   }
   if(paused)return
   const sample=timing.frame(performance.now())
   if(!sample)return
   rate.textContent=sample.fps+' FPS'
   info.textContent=canvas.width+' × '+canvas.height+' px · Intervalo máximo '+sample.max+' ms'
 }
}
