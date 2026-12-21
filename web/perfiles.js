// Índice 0 a 3. Los tamaños son máximos y la densidad de pantalla se
// aplica solo al búfer de la escena. Ningún valor entra en los comandos.
export const names=['Bajo','Medio','Alto','Ultra']
const levels={
 ratio:[1,1.25,1.6,2],
 pixels:[1450000,2400000,3800000,6400000],
 texture:[0,256,512,1024],
 shadow:[0,1024,2048,4096],
 reach:[.68,.92,1.36,1.64],
 foliage:[0,.55,1,1.32],
 character:[0,.55,1,1.32],
 air:[0,1,2,3],
 reflections:[0,0,1,1],
 ao:[0,.67,1,1.12],
 tone:[0,0,0,0]
}

export const storageKey='matuya.visor.graficos.1'
export function preferences(input){
 const out={profile:'auto'}
 if(!input||typeof input!=='object')return out
 if(['0','1','2','3'].includes(input.profile))out.profile=input.profile
 for(const key of ['resolution','texture','shadow','reach','foliage','character','air','reflections','ao','tone']){
   const value=input[key]
   if(typeof value!=='string'||!/^[0-3]$/.test(value))continue
   if(['reflections','tone'].includes(key)&&+value>1)continue
   out[key]=value
 }
 return out
}

export function initialLevel(device){
 const memory=device.deviceMemory||Infinity,cores=device.hardwareConcurrency||8
 if(memory<=2||cores<=2||device.connection?.saveData)return 0
 if(memory<=4||cores<=4)return 1
 return 2
}

export function profile(prefs,automatic){
 const auto=prefs.profile==='auto'
 const level=auto?automatic:Number(prefs.profile)
 const q={level,auto,variable:prefs.resolution==='0'||(!prefs.resolution&&auto)}
 for(const [name,values] of Object.entries(levels))q[name]=values[prefs[name]??level]
 if(prefs.tone!=null)q.tone=+prefs.tone
 if(prefs.reflections!=null)q.reflections=+prefs.reflections
 if(prefs.resolution&&prefs.resolution!=='0'){
   q.ratio=[0,1,1.5,2][+prefs.resolution]
   q.pixels=12000000
 }
 return q
}

// Una caída aislada o un panel de 30 Hz estables no justifican cambiar
// materiales. Reservar Ultra para una elección explícita del visitante.
export function adaptiveLevel(device,apply){
 let value=initialLevel(device),bad=0,good=0,quiet=0,last=0,elapsed=0,count=0,late=0,peak=0
 function reset(){
   last=elapsed=count=bad=good=late=peak=0
 }
 function frame(now,ratio,ceiling){
   const dt=last?now-last:0
   last=now
   if(dt<=0||dt>500)return
   elapsed+=dt;count++
   if(dt>39)late++
   peak=Math.max(peak,dt)
   if(elapsed<2400||count<8)return
   const mean=(elapsed-peak)/(count-1)
   const pressure=mean>38||late>count*.23||ratio<ceiling*.72&&mean>24
   const room=mean<18.7&&late<=1&&ratio>=ceiling-.02
   const stable=now>=quiet
   bad=stable&&pressure?bad+1:0
   good=stable&&room?good+1:0
   elapsed=count=late=peak=0
   const ceilingLevel=device.connection?.saveData?0:device.deviceMemory<=2?1:2
   const next=bad>=3?Math.max(0,value-1):good>=7?Math.min(ceilingLevel,value+1):value
   if(value===next)return
   quiet=now+12000
   reset()
   value=next
   apply(value)
 }
 return {frame,reset,get value(){return value}}
}

export function readProfile(){
 try{return preferences(JSON.parse(localStorage.getItem(storageKey)))}
 catch{return preferences()}
}
