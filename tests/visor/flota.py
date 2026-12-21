"""Prueba las mallas de transporte en el mismo visor, sobre un corte temporal."""

import argparse

from playwright.sync_api import sync_playwright

from medir import chromium, prepare, snapshots

PROBE = """
clearTimeout(timer)
renderer.setAnimationLoop(null)
window.checkFleet=()=>{
 const check=(ok,m)=>{if(!ok)throw Error(m)}
 const a={id:1,x:-14,y:0,status:'Hacia la plaza',angle:0}
 const b={id:2,x:-17,y:0,status:'En plaza',angle:0}
 const packet={day:6,minute:1018,tick:20,paused:true,bus:{start:28,x:-24,y:0,back:false},
   shop:{delivered:5},traffic:{parked:[],cars:[{kind:'Bus',x:-8,y:0,start:-9,end:0}],alerts:[
     {uid:'C1',medic:'C2',x:-10,y:-1,since:1,
       ambulance:{phase:'parked',index:1,route:[[-12,0],[-11.5,0]]}}
   ]}}
 function frame(fleet){
   packet.tick++
   packet.shop.fleet=fleet
   trucks.update(packet);trucks.frame(16,performance.now())
   scene.updateMatrixWorld()
 }
 frame([a,b])
 const limits={'Ambulancia':[1.2,.64,.82],'Colectivo escolar':[2.62,.74,1.01],
   'Bus público':[2.62,.74,1.01],'Camión 1':[1.38,.72,.74],'Camión 2':[1.38,.72,.74]}
 const result={}
 for(const [name,expected] of Object.entries(limits)){
   const body=scene.getObjectByName(name)
   check(body?.visible,name)
   const box=new T.Box3().setFromObject(body).translate(body.position.clone().negate())
   const size=box.getSize(new T.Vector3()).toArray()
   check(size.every((d,i)=>d<=expected[i]+.0001),name+' excede su huella '+size)
   for(const bound of [box.min,box.max])
     check(Math.abs(bound.x)<=expected[0]/2+.0001&&Math.abs(bound.y)<=expected[1]/2+.0001,name+' descentrado')
   const wheel=body.getObjectByName('Ruedas')
   check(wheel.count===4&&body.children.length===(name.startsWith('Camión')?3:2),name+' lotes')
   const before=wheel.instanceMatrix.array.slice()
   const {x,y}=body.position
   const dx=.032,angle=0
   const terrain={height:(u,v)=>floor.height(x,y)+(v<y?-.006:.006)+(u<x?-.003:.003)}
   body.userData.place({x:x+dx,y,angle},{distance:dx,steer:0},terrain)
   const m=new T.Matrix4()
   for(let i=0;i<4;i++){
     const q=body.userData.contacts[i]
     wheel.getMatrixAt(i,m)
     const radius=body.scale.z*Math.hypot(m.elements[2],m.elements[10])
     const touch=body.position.z+body.scale.z*m.elements[14]-radius
     check(Math.abs(terrain.height(q.x,q.y)-touch)<1e-6,name+' sin apoyo')
     check(Math.abs(m.elements[0]/before[i*16]-Math.cos(dx/radius))<1e-5,name+' radio incorrecto')
   }
   result[name]=size.map(d=>Math.round(3200*d))
 }
 const truck=scene.getObjectByName('Camión 2'),cargo=truck.getObjectByName('Carga')
 const pose=truck.getObjectByName('Ruedas').instanceMatrix
 const prev=pose.array.slice()
 for(let j=0;j<20;j++){
   frame(j%2?[b,a]:[b])
   check(truck===scene.getObjectByName('Camión 2')&&truck.visible&&truck.position.x===b.x,'Identidad de flota')
   check(scene.getObjectByName('Camión 1').visible===!!(j%2),'Camión duplicado')
   check(cargo.count===8,'Carga retirada antes del registro')
   check(pose.array[0]===prev[0],'Rodadura durante la pausa')
 }
 packet.shop.delivered=6
 frame([b,a]);check(!cargo.count,'Carga visible tras la entrega')
 frame([])
 check(!truck.visible,'Camión en la bodega')
 return result
}
"""


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--webkit", action="store_true")
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.webkit.launch() if args.webkit else chromium(pw, None)
        page, errors = prepare(browser, snapshots(417, 1, 1), PROBE)
        page.wait_for_function("!!window.checkFleet")
        print("Envolventes en mm", page.evaluate("checkFleet()"))
        assert not errors, errors
        browser.close()
