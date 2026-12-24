import {test} from 'node:test'
import assert from 'node:assert/strict'
import {gamepad,tilt,BUTTON} from '../../web/mando.js'

function rig({mapping='standard',axes=[0,0,0,0],dialog=false}={}){
 const calls=[],listeners={}
 const act=Object.fromEntries(['move','rotate','zoom','sprint','travel','look','main','use','camera','home','back','help','awake','hello','bye']
   .map(k=>[k,(...v)=>{if(k!=='awake'&&!(k==='sprint'&&!v[0]))calls.push([k,...v])}]))
 const pad={index:0,connected:true,mapping,axes:[...axes],buttons:Array.from({length:17},()=>({pressed:false,value:0}))}
 const state={dialog}
 const g=gamepad(act,{nav:{getGamepads:()=>[null,pad]},win:{addEventListener:(k,f)=>listeners[k]=f},
   doc:{querySelector:()=>state.dialog?{}:null}})
 return {pad,calls,state,frame:()=>{calls.length=0;g.frame(.1);return calls.map(c=>c[0])},
   press(i,on=true){pad.buttons[i]={pressed:on,value:Number(on)}},
   connect(){listeners.gamepadconnected({gamepad:pad})},
   leave(){calls.length=0;listeners.gamepaddisconnected({gamepad:pad});return calls.map(c=>c[0])}}
}

test('sin mando conectado no se consulta ni se mueve nada',()=>{
 const r=rig();r.pad.axes[0]=1
 assert.deepEqual(r.frame(),[])
})

test('la zona muerta absorbe el juego de la palanca y el recorrido es progresivo',()=>{
 assert.deepEqual(tilt(.1,-.1),[0,0])
 const soft=Math.hypot(...tilt(.5,0)),full=Math.hypot(...tilt(1,0))
 assert.ok(soft>0&&soft<.35)
 assert.ok(Math.abs(full-1)<1e-9)
 assert.ok(Math.hypot(...tilt(1,1))<=1.0000001)
})

test('el botón que despierta el mando no ejecuta su orden',()=>{
 const r=rig();r.press(BUTTON.a);r.connect()
 assert.deepEqual(r.frame(),[])
 r.press(BUTTON.a,false);r.frame();r.press(BUTTON.a)
 assert.deepEqual(r.frame(),['main'])
 assert.deepEqual(r.frame(),[],'mantenerlo pulsado no repite')
})

test('caminar avisa una vez y empujar hacia delante avanza',()=>{
 const r=rig();r.connect();r.frame()
 r.pad.axes[1]=-1
 assert.deepEqual(r.frame(),['travel','move'])
 const [,x,y,s]=r.calls[1]
 assert.ok(Math.abs(x)<1e-9&&y>0&&Math.abs(s-.1)<1e-9)
 assert.deepEqual(r.frame(),['move'])
 r.pad.axes[1]=0;r.frame();r.pad.axes[1]=-1
 assert.deepEqual(r.frame(),['travel','move'])
})

test('la palanca derecha mira hacia donde se empuja y los gatillos acercan',()=>{
 const r=rig();r.connect();r.frame()
 r.pad.axes[2]=1;r.pad.axes[3]=-1;r.pad.buttons[BUTTON.rt]={pressed:true,value:1}
 r.frame()
 const turn=r.calls.find(c=>c[0]==='rotate'),zoom=r.calls.find(c=>c[0]==='zoom')
 assert.ok(turn[1]>0&&turn[2]>0&&zoom[1]>1)
})

test('un eje que descansa fuera del centro no arrastra la cámara',()=>{
 const r=rig({mapping:'',axes:[0,0,-1,-1]});r.connect()
 assert.deepEqual(r.frame(),[])
 r.pad.axes[2]=0;r.frame();r.pad.axes[2]=1
 assert.ok(r.frame().includes('rotate'))
})

test('con un cuadro abierto solo se puede cerrar o pedir ayuda',()=>{
 const r=rig();r.connect();r.frame();r.state.dialog=true
 r.pad.axes[0]=1;r.press(BUTTON.a);r.press(BUTTON.b)
 assert.deepEqual(r.frame(),['back'])
})

test('al desconectarse se suelta todo',()=>{
 const r=rig();r.connect();r.frame();r.pad.axes[0]=1;r.frame()
 assert.deepEqual(r.leave(),['bye'])
 assert.deepEqual(r.frame(),[])
})
