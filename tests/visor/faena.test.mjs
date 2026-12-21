import test from 'node:test'
import assert from 'node:assert/strict'
import {fieldWork,rowStep} from '../../web/faena.js'
import {sample,trace,advance} from '../../web/marchas.js'
import {workSpace} from '../../web/frente.js'

const prepare='Preparando terreno'
const open={occupied:()=>false,crossing:()=>'',point:(t,x,y)=>[t,x,y],append:(path,end)=>path.push(end)}
function testPlot(action=prepare){
 const f={id:2,uid:'C2',action,x:0,y:0,focus:action===prepare?-1:0,progress:1}
 const m={root:{position:{x:0,y:0,set(x,y){this.x=x;this.y=y}},rotation:{z:0},scale:{x:.47,y:.52}},
   endX:0,endY:0,baseX:0,baseY:0,person:f,packet:{space:open}}
 const w={tick:1000,plots:[{x:0,y:0,crop:'corn',version:2,prep:action===prepare?1000:0}]}
 const lanes=[.072,-.34,.389].map(x=>Object.freeze({x,y:0,y0:-.55,y1:.58,gap:.1,side:-1}))
 const fields={workLanes:()=>lanes}
 const work=fieldWork(fields,open)
 function packet(){
   w.tick++
   if(action===prepare)w.plots[0].prep--
   else f.progress++
   work.begin();work.assign(m,w)
 }
 function frame(stopped=false,space=open,dt=20){
   m.root.position.set(m.baseX,m.baseY)
   rowStep(m,dt,stopped,space)
   return [m.root.position.x,m.root.position.y]
 }
 packet()
 return {w,m,fields,work,packet,frame}
}

test('una parcela mantiene el ancla, los linderos, la cadencia y la pausa',()=>{
 for(const action of [prepare,'Regando','Cosechando','Sembrando','Inspeccionando','Revisando']){
   const {m,w,packet,frame}=testPlot(action)
   for(let j=0;j<100;j++)assert.deepEqual(frame(),[0,0])
   let last=[0,0],min=0,max=0
   for(let t=0;t<48;t++){
     packet()
     const before=structuredClone([m.person,w])
     for(let i=0;i<25;i++){
       const [x,y]=frame()
       assert.ok(Math.hypot(x-last[0],y-last[1])<.00651)
       assert.ok(y>=-.550001&&y<=.580001)
       if(Math.abs(y)>.000001)assert.ok(Math.abs(x-.072)<1e-6)
       assert.deepEqual([m.baseX,m.baseY],[0,0])
       if(i===10)assert.deepEqual(frame(true),[x,y])
       last=[x,y];min=Math.min(min,y);max=Math.max(max,y)
     }
     assert.deepEqual([m.person,w],before)
   }
   if(['Revisando','Inspeccionando'].includes(action))assert.equal(max-min,0)
   else assert.ok(max-min>.72,action)
   m.person.action='Descansando'
   packet()
   for(let i=0;i<130;i++)frame()
   assert.deepEqual(frame(),[0,0])
 }
})

test('un hueco, una visita sin progreso o una franja obstruida no generan marcha',()=>{
 for(const action of ['Volviendo a casa','Caminando','En espera','En la huerta','Ordeñando','En la cancha']){
   const {m,packet,frame}=testPlot(action)
   packet();assert.equal(m.row,null)
   assert.deepEqual(frame(),[0,0])
 }
 const {m,w,fields,packet,frame}=testPlot()
 packet()
 for(let i=0;i<30;i++)assert.deepEqual(frame(false,{occupied:()=>true}),[0,0])
 m.row=null;fields.workLanes=()=>[]
 packet();assert.equal(m.row,null)
 w.plots[0].prep=0;packet();assert.equal(m.row,null)
})

test('la cuadrilla elige surcos separados sin traspasar al vecino',()=>{
 const {work,w,m}=testPlot()
 const other={...m,row:null,person:{...m.person,id:4,uid:'C4'}}
 work.assign(other,w)
 assert.ok(Math.abs(other.row.lane.x-m.row.lane.x)>.35)
 const active=testPlot('Regando')
 const next={...active.m,row:null,person:{...active.m.person,id:4,uid:'C4'}}
 active.work.assign(next,active.w)
 assert.equal(next.row,null)
})

test('el primer tramo de salida arranca en el apoyo visible, sin volver de golpe al centro',()=>{
 const {m,w}=testPlot()
 sample(w,0,open);trace(m,m.person,0,0)
 m.rowOffset={x:.127,y:.413}
 m.drawX=.127;m.drawY=.413
 m.root.position.set(.127,.413)
 sample({...w,tick:w.tick+1},500,open)
 trace(m,{...m.person,action:'Caminando'},0,.5)
 assert.equal(m.rowOffset,null)
 assert.deepEqual(m.path[0].slice(1),[.127,.413])
 advance(m,501)
 assert.ok(Math.hypot(m.baseX-.127,m.baseY-.413)<.002)
 advance(m,1101)
 assert.deepEqual([m.baseX,m.baseY],[0,.5])
})

test('se reservan los barridos de herramientas aunque los cuerpos no coincidan',()=>{
 const {m}=testPlot()
 const b=structuredClone(m.root.scale)
 const other={person:m.person,root:{scale:b,rotation:{z:0},position:{x:.041,y:.008}}}
 const space=workSpace({blocked:()=>false},{height:()=>0},open)
 space.begin();space.align(m,1000);space.align(other,1000)
 assert.ok(other.confined||Math.abs(other.root.rotation.z-m.root.rotation.z)>.1)
 space.begin();space.align(other,1100)
 assert.equal(other.confined,false)
})
