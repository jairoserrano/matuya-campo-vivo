// Mando de juego (Gamepad API). Mueve la cámara de quien mira y elige lo que hay en el
// centro de la vista. No pausa, no cambia el ritmo ni envía nada a la simulación.
const REST=.16           // zona muerta: una palanca gastada no debe mover la cámara
const curve=1.6          // recorrido corto = movimiento fino
const TURN=2.4,TILT=1.6  // radianes por segundo con la palanca a fondo
const ZOOM=1.3
// Posiciones del mapeo estándar: https://www.w3.org/TR/gamepad/#remapping
export const BUTTON={a:0,b:1,x:2,y:3,lb:4,rb:5,lt:6,rt:7,select:8,start:9,l3:10,up:12,down:13,left:14,right:15}

export function tilt(x,y){
 const size=Math.hypot(x,y)
 if(!(size>REST))return [0,0]
 const gain=Math.min(1,(size-REST)/(1-REST))**curve/size
 return [x*gain,y*gain]
}

export function gamepad(act,{nav=globalThis.navigator,win=globalThis.window,doc=globalThis.document}={}){
 const known=new Map()
 let moving=false,looking=false,current=null
 const pads=()=>[...nav?.getGamepads?.()||[]].filter(p=>p?.connected)
 const rest=()=>{moving=looking=false;act.sprint(false)}
 // El botón con el que se despierta el mando no cuenta como orden. Un eje que en reposo
 // no marca cero (gatillos de mandos sin mapeo estándar) se ignora hasta que pase por el centro.
 function meet(p){
   known.set(p.index,{down:p.buttons.map(b=>b.pressed),centred:p.axes.map(()=>false)})
   act.hello?.(p)
 }
 win?.addEventListener('gamepadconnected',e=>{if(!known.has(e.gamepad.index))meet(e.gamepad)})
 win?.addEventListener('gamepaddisconnected',e=>{
   known.delete(e.gamepad.index)
   if(current===e.gamepad.index){current=null;rest()}
   if(!known.size)act.bye?.()
 })
 win?.addEventListener('blur',rest)
 function frame(seconds){
   if(!known.size)return
   for(const p of pads()){
     const m=known.get(p.index)
     if(!m){meet(p);continue}
     const axis=i=>{
       const n=p.axes[i]??0
       if(Math.abs(n)<.3)m.centred[i]=true
       return m.centred[i]?n:0
     }
     const now=p.buttons.map(b=>b.pressed),hit=i=>now[i]&&!m.down[i]
     const value=i=>p.mapping==='standard'?p.buttons[i]?.value??0:0
     const held=i=>p.mapping==='standard'&&now[i]
     let [x,y]=tilt(axis(0),axis(1))
     const [u,v]=tilt(axis(2),axis(3))
     if(!x&&!y){
       x=.5*(Number(held(BUTTON.right)||0)-Number(held(BUTTON.left)||0))
       y=.5*(Number(held(BUTTON.down)||0)-Number(held(BUTTON.up)||0))
     }
     const pull=value(BUTTON.rt)-value(BUTTON.lt),zooming=Math.abs(pull)>.05
     const pressed=now.some((b,i)=>b&&!m.down[i])
     if(x||y||u||v||zooming||pressed){current=p.index;act.awake()}
     const free=!doc.querySelector('dialog[open]')
     if(current===p.index){
       if(free){
         if(x||y){
           if(!moving)act.travel()
           act.move(x,-y,seconds*Math.hypot(x,y))
         }
         moving=!!(x||y)
         if(u||v){
           if(!looking)act.look()
           act.rotate(u*seconds*TURN,-v*seconds*TILT)
         }
         looking=!!(u||v)
         if(zooming)act.zoom(Math.exp(pull*ZOOM*seconds))
         act.sprint(!!(held(BUTTON.lb)||held(BUTTON.l3)))
         if(hit(BUTTON.a))act.main()
         if(hit(BUTTON.x))act.use()
         if(hit(BUTTON.y))act.camera()
         if(p.mapping==='standard'&&hit(BUTTON.start))act.home()
       }else rest()
       if(hit(BUTTON.b))act.back()
       if(p.mapping==='standard'&&hit(BUTTON.select))act.help()
     }
     m.down=now
   }
 }
 return {frame}
}
