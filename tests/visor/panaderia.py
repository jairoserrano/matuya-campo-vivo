"""Horno, mostrador y señales con cortes locales del visor y fotogramas de repetición."""

import argparse
import gzip
import json
from pathlib import Path

from medir import PROBE, chromium, prepare, snapshots, sync_playwright


CHECK = PROBE + """
window.checkBakery=async frames=>{
 const {bakeryTargets,bakeryMouth:mouth}=await import('./panaderia.js')
 const {supply}=await import('./existencias.js')
 const {serviceGestures}=await import('/prueba-mostrador.js')
 const check=(test,why)=>{if(!test)throw Error(why)}
 const original=JSON.stringify(boot)
 const stall=()=>scene.getObjectByName('Turno horno')
 const place={key:'horno',name:'Tienda de pan',x:-8,y:8,staff:2,visitors:1}
 const stage=(minute,corn,price=1,commerce=true)=>{
   const stock={corn,rice:0,beans:0,yam:0,banana:0}
   return {minute,day:boot.day,night:{places:[place]},farmers:[],
     lab:{flags:{commerce}},shop:{stock,prices:{corn:price}}}
 }
 const shift=(phase,count,elapsed,ready,flour=0,staff=2)=>{
   const service={oven:{phase,count,elapsed,ready,flour}}
   return {...stage(113,0),night:{places:[{...place,staff,service}]}}
 }
 const examples={corte:boot}
 for(const [title,minute] of [['dia',810],['noche',108]]){
   examples[title+'-sin']=stage(minute,0)
   examples[title+'-con']=stage(minute,.08)
 }
 for(const f of frames){
   // Los campos que recibe film.night() en replay.js. No importar las
   // existencias de un corte posterior para rellenar el historial.
   examples['rep-'+f.tick]={minute:f.minute,day:f.day,night:{places:f.places},
     farmers:f.actors.map(a=>({home:a[3],indoors:a[4]==null,action:a[6]}))}
 }
 const blocked=()=>{
   const cells=[]
   for(let i=-28;i<=28;i++)for(let j=-43;j<=35;j++)
     cells.push(grid.physics.blocked(-7.8+.04*i,8.8+.04*j))
   return JSON.stringify(cells)
 }
 const before=blocked()
 const record=[]
 check(mouth.x===-7.998&&mouth.y===8.944&&mouth.z===.47&&mouth.halfWidth===.115&&mouth.depth>=.18,
   'Cambió el umbral compartido con la pala')
 const produce=scene.getObjectByName('Surtido del mercado').geometry
 const crates=grid.closeups.filter(m=>m.geometry.name==='Cajones del primer toldo')
 check(crates.reduce((n,m)=>n+m.count,0)===18*8,'Faltan cajas en el primer toldo')
 // Incluir mobiliario diurno y piezas pequeñas incluso cuando la cámara
 // actual haya ocultado el sector. Conservar el drawRange de cada lote.
 const fixed=[],matrix=new T.Matrix4()
 const region=new T.Box3(new T.Vector3(-8.49,8.59,.397),new T.Vector3(-7.11,9.91,.941))
 for(const mesh of [...grid.structures,...grid.closeups]){
   const g=mesh.geometry
   if(!g.boundingBox)g.computeBoundingBox()
   for(let i=0;i<mesh.instanceMatrix.count;i++){
     mesh.getMatrixAt(i,matrix)
     if(!region.intersectsBox(g.boundingBox.clone().applyMatrix4(matrix)))continue
     const piece=new T.Mesh(g,mesh.material)
     piece.matrixWorld.copy(matrix)
     fixed.push(piece)
   }
 }
 function clearance(group,hot){
   const pieces=[...fixed,...group.children.filter(o=>o.visible&&!o.material.isShaderMaterial)]
   const ray=new T.Raycaster()
   function reach(x,y,z,dx,dy,dz,d,what){
     ray.set(new T.Vector3(x,y,z),new T.Vector3(dx,dy,dz))
     const hit=ray.intersectObjects(pieces,false)[0]
     check(hit&&Math.abs(hit.distance-d)<.00002,what+' en '+[x,y,z]+' a '+hit?.distance)
     return hit.object
   }
   const {x,y,z,halfWidth:r,depth}=mouth
   for(const u of [-r+.003,-.066,0,.066,r-.003]){
     for(const h of [.48,.50,.525,.55]){
       const back=reach(x+u,8.6,h,0,1,0,y-8.6+depth+(hot?0:.003),'Pala obstruida')
       check((back.name==='Brasas')===hot,'El fondo no corresponde al estado de los insumos')
     }
     for(const t of [.002,.085,.179,depth-.002])
       reach(x+u,y+t,.548,0,0,-1,.548-z,'Falta la solera')
   }
   for(const t of [.008,.125,depth-.008])for(const side of [-1,1])
     reach(x,y+t,.537,side,0,0,r,'Falta el apoyo lateral')
   for(const t of [.025,.195])
     reach(x,y+t,.5,0,0,1,.551+r*Math.cos(Math.PI/30)-.5,'Falta la bóveda')
   for(const h of [.42,.55,.65])for(let i=0;i<16;i++){
     const a=i*Math.PI/8
     ray.set(new T.Vector3(x,8.70,h),new T.Vector3(Math.cos(a),Math.sin(a),0))
     const hit=ray.intersectObjects(pieces,false)[0]
     check(!hit||hit.distance>.10,'El panadero choca con un soporte frontal')
   }
 }
 function cost(group){
   let draws=0,triangles=0
   group.traverseVisible(m=>{
     if(!m.isMesh)return
     draws++
     triangles+=(m.geometry.index||m.geometry.attributes.position).count*(m.count??1)/3
   })
   return [draws,triangles]
 }
 function status(w,expected,report=true){
   drawNight(w)
   const group=stall(),label='turno '+w.minute+' '+expected
   check(group?.visible,'Falta el '+label)
   const visible=name=>group.getObjectByName(name)?.visible
   check(visible('Horno y bandejas')&&visible('Panadería'),'Falta mobiliario en '+label)
   check(!visible('Tanda en el horno')&&!visible('Pan disponible'),'Se mezclaron la muestra y el recuento')
   for(const [name,state] of [['Muestra de pan','ready'],['Brasas','ready'],
                              ['Sin insumos','empty'],['Sin datos','unknown']])
     check(visible(name)===(state===expected),name+' contradice el '+label)
   group.updateMatrixWorld(true)
   const ray=new T.Raycaster()
   function first(x,z){
     ray.set(new T.Vector3(x,7,z),new T.Vector3(0,1,0))
     return ray.intersectObjects([...fixed,...group.children],false).find(hit=>hit.object.visible)
   }
   const target=bakeryTargets.oven,opening=first(target.x,target.z)
   const depth=mouth.depth+(expected==='ready'?0:.003)
   check(opening&&Math.abs(opening.point.y-target.y-depth)<.00002,'La boca del horno ha quedado tapada')
   for(const s of [-1,0,1])for(const h of [-1,0,1]){
     check(first(-7.8+s*.305,.832+h*.059)?.object.name==='Panadería','La guirnalda oculta el nombre')
     if(expected==='empty'||expected==='unknown'){
       const notice=expected==='empty'?'Sin insumos':'Sin datos'
       check(first(bakeryTargets.trays.x+s*.187,.469+h*.032)?.object.name===notice,
         'Quedó oculta la placa '+notice)
     }
   }
   const [draws,triangles]=cost(group)
   check(draws<=7&&triangles<5700,'Presupuesto de geometría excedido en '+label)
   if(report)record.push([w.minute,expected,draws,triangles])
 }
 status(examples['noche-con'],'ready')
 const booth=stall(),kiln=booth.getObjectByName('Horno y bandejas'),bread=booth.getObjectByName('Muestra de pan')
 clearance(booth,true)
 const box=new T.Box3().setFromObject(kiln)
 check(box.min.x>=-8.418&&box.max.x<=-7.182&&box.min.y>=8.91&&box.max.y<9.875&&box.min.z>.096,
   'El horno o la pala invaden el paso')
 const v=kiln.geometry.attributes.position,idx=kiln.geometry.index
 for(let i=0;i<idx.count;i+=3){
   const p=j=>new T.Vector3().fromBufferAttribute(v,idx.getX(i+j))
   check(new T.Triangle(p(0),p(1),p(2)).getArea()>1e-9,'Triángulo degenerado en la bóveda')
 }
 const m=new T.Matrix4(),p=new T.Vector3(),ray=new T.Raycaster()
 // Seguir una hilada del muro posterior al pasar por el eje del arco.
 // Un UV por triángulo producía un abanico de ladrillos deformados.
 for(const dx of [-.079,.044]){
   let last
   for(const h of [.519,.542,.566,.611,.67]){
     ray.set(new T.Vector3(mouth.x+dx,9.78,h),new T.Vector3(0,-1,0))
     const rear=ray.intersectObject(kiln)[0]
     check(rear&&rear.point.y>mouth.y+mouth.depth,'Falta la pared trasera')
     if(last)check(Math.abs(last.x-rear.uv.x)<.00001&&last.y<rear.uv.y,
       'Se reinició la textura entre el muro y la bóveda')
     last=rear.uv
   }
 }
 function support(loaves,inside=false){
   const vertices=loaves.geometry.attributes.position,boxes=[]
   for(let i=0;i<loaves.count;i++){
     loaves.getMatrixAt(i,m)
     m.premultiply(loaves.matrixWorld)
     const bounds=new T.Box3()
     let gap=1
     for(let j=0;j<vertices.count;j++){
       p.fromBufferAttribute(vertices,j).applyMatrix4(m)
       bounds.expandByPoint(p)
       if(inside)check(p.y>mouth.y+.10&&p.y<mouth.y+mouth.depth-.05&&
         Math.abs(p.x-mouth.x)<mouth.halfWidth&&p.z<.55,'La tanda invade la boca o las brasas')
       p.z+=.001
       ray.set(p,new T.Vector3(0,0,-1))
       const hit=ray.intersectObject(kiln)[0]
       check(hit&&(inside?Math.abs(hit.point.z-mouth.z)<1e-5:hit.point.z>.55),'Pan sin base')
       gap=Math.min(gap,hit.distance-.001)
     }
     check(Math.abs(gap)<1e-5,'Un pan flota o atraviesa su apoyo')
     check(boxes.every(b=>!b.intersectsBox(bounds)),'Se solapan dos panes')
     if(loaves!==bread){
       const eye=inside?new T.Vector3(mouth.x,8.48,.596):new T.Vector3(bakeryTargets.trays.x,8.53,.596)
       ray.set(eye,bounds.getCenter(p).sub(eye).normalize())
       const first=ray.intersectObjects([kiln,loaves],false)[0]
       check(first?.object===loaves&&first.instanceId===i,'Pieza oculta en '+loaves.name+' '+i)
     }
     boxes.push(bounds)
   }
 }
 support(bread)
 const inside=booth.getObjectByName('Tanda en el horno'),ready=booth.getObjectByName('Pan disponible')
 const versions=()=>[bread,inside,ready].map(m=>m.instanceMatrix.version).join(',')
 const initial=versions()
 function counted(w,oven){
   drawNight(w)
   const {ready:n,phase,count,elapsed,flour}=oven
   const hot=phase==='baking'&&count>0
   const baking=hot&&elapsed>=6&&elapsed<=15?count:0
   check(booth.visible&&!bread.visible,'Apareció la muestra de un corte antiguo')
   check(ready.count===n&&ready.visible===!!n,'Saldo incorrecto tras la venta')
   check(inside.count===baking&&inside.visible===!!baking,'La tanda coincide con la pala')
   check(booth.getObjectByName('Brasas').visible===hot,'El fuego no corresponde al horneado')
   check(!booth.getObjectByName('Sin datos').visible,'Se ignoró el recuento del motor')
   check(booth.getObjectByName('Sin insumos').visible===(phase==='empty'&&!n&&flour===0),
     'Se confundió la falta de demanda con la de harina')
   const [draws,triangles]=cost(booth)
   check(draws<=8&&triangles<=7400,'Se superó el coste máximo con las dos bandejas y la tanda')
   return [phase,elapsed,n,baking,draws,triangles]
 }
 for(const [name,w] of Object.entries(examples)){
   const place=w.night?.places.find(p=>p.key==='horno'&&p.staff)
   if(!place)continue
   if(place.service?.oven){record.push(counted(w,place.service.oven));continue}
   status(w,name.startsWith('rep-')?'unknown':name==='corte'?supply(w):name.endsWith('-con')?'ready':'empty')
 }
 status(stage(111,.079),'empty')
 clearance(booth,false)
 status(stage(112,.08,0),'empty')
 status(stage(113,.08,1,false),'disabled')
 status({...stage(114,.08),shop:{}},'unknown')
 const sample=w=>counted(w,w.night.places[0].service.oven)
 // Comprobar cada saldo posible al cargar, hornear y retirar. El saldo
 // no depende de que siga quedando maíz en el inventario de la plaza.
 for(let n=0;n<=15;n++){
   sample(shift(n?'ready':'empty',0,20,n))
   for(let count=1;count<=4;count++){
     for(const minute of [0,3])sample(shift('preparing',count,minute,n))
     for(let minute=4;minute<=17;minute++)sample(shift('baking',count,minute,n))
     for(const minute of [18,19])sample(shift('cooling',count,minute,n))
   }
 }
 for(const minute of [4,5,16,17]){
   sample(shift('baking',4,minute,2))
   clearance(booth,true)
 }
 sample(shift('baking',4,6,15))
 const rawColor=inside.material.color.clone()
 support(ready)
 support(inside,true)
 record.push(sample(shift('baking',4,15,15)))
 check(inside.material.color.g<rawColor.g,'Falta el tostado gradual')
 record.push(sample(shift('baking',4,11,11)))
 const active=shift('ready',0,20,6)
 sample(active)
 drawNight(shift('ready',0,20,6,0,0))
 check(!booth.visible,'El puesto siguió abierto sin personal')
 sample(shift('ready',0,20,4))
 sample(shift('ready',0,20,1))
 const out=shift('empty',0,20,0)
 out.shop.stock.rice=40
 out.shop.prices.rice=1
 sample(out)
 sample(shift('empty',0,20,0,8))
 for(const bad of [{ready:16},{ready:-1},{count:5},{count:1.25},{elapsed:21},{phase:'otro'}]){
   const w=shift('baking',1,9,0)
   Object.assign(w.night.places[0].service.oven,bad)
   status(w,'unknown',false)
 }
 check(versions()===initial,'Se volvieron a enviar matrices al cambiar las cantidades')
 status(examples['noche-con'],'ready')
 const stamp=bread.instanceMatrix.version
 // El turno retira cajas, lienzos y frutos del primer toldo. El resto
 // debe conservar exactamente sus índices, también al cerrar y reabrir.
 for(const stock of [undefined,{corn:70,rice:70,beans:70,banana:70,yam:70}]){
   const base=stage(107,.08)
   const sample=staff=>({...base,night:{places:[{...place,staff}]},shop:{stock,prices:{corn:1}}})
   const partition=()=>{
     const remaining=[]
     let first=0
     for(let i=0;i<produce.drawRange.count;i++){
       const j=produce.index.getX(i)
       if(produce.attributes.position.getX(j)<-6.9)first++
       else remaining.push(j)
     }
     return {first,other:remaining.join(',')}
   }
   drawNight(sample(0))
   const day=partition()
   check(day.first&&day.other,'Falta el surtido de día o sus lienzos')
   for(const staff of [1,0,2,0]){
     const snapshot=sample(staff)
     drawShops(snapshot)
     const version=produce.index.version
     drawNight(snapshot)
     check(version===produce.index.version,'Se subió dos veces el surtido')
     const now=partition()
     check(now.other===day.other&&now.first===(staff?0:day.first),'Se mezclaron los productos de ambos usos')
     check(crates.every(m=>(m.geometry.drawRange.count===0)===!!staff),'Las cajas atraviesan el horno')
     if(staff)clearance(booth,!!stock)
   }
 }
 for(const staff of [0,3,0,1,0]){
   const next={...examples['dia-con'],night:{places:[{...place,staff}]}}
   drawNight(next)
   check(stall()===booth&&stall().visible===!!staff,'El cambio de turno duplicó o dejó abierto el puesto')
   check(stamp===bread.instanceMatrix.version&&blocked()===before,'Se alteró el paso o se resubió el pan')
 }
 drawNight({farmers:[],minute:0})
 check(!booth.visible,'Quedó un horno sin turno')
 check(original===JSON.stringify(boot),'El dibujo cambió el estado del mundo')
 window.bakeryShot=(name,camera)=>{
   const sample=examples[name]
   const commerce=sample.lab?.flags?.commerce
   drawShops({...boot,night:sample.night,shop:sample.shop,lab:{...boot.lab,flags:{...boot.lab?.flags,commerce}}})
   drawNight(sample)
   lighting(sample.minute/60,sample.day)
   $('actors').checked=false
   const [x,y,yaw,pitch,fov]=camera
   view.restore({...view.snapshot(),mode:'walk',target:[x,y,0],yaw,pitch,fov})
   invalidate=true
 }
 const checks=serviceGestures([0,.079,.08,.45,0].map(qty=>{
   const w=stage(112,qty)
   w.night.places=['horno','mercado','cafe','plaza'].map(key=>({...place,key}))
   return w
 }).concat(Object.values(examples)))
 for(const [name,w] of Object.entries({
   'sin-harina':shift('empty',0,0,0),'sin-pedido':shift('empty',0,0,0,8),
   amasado:shift('preparing',4,3,0),carga:shift('baking',4,5,0),
   horno:shift('baking',4,15,2),salida:shift('baking',4,16,2),
   enfriado:shift('cooling',4,18,2),listos:shift('ready',0,20,15),
   ultimo:shift('ready',0,20,1)
 })){
   examples[name]=w
   record.push(sample(w))
 }
 drawShops(boot)
 drawNight(boot)
 examples['sin-turno']={...examples['dia-con'],night:{places:[]},
   shop:{stock:{corn:70,rice:70,beans:70,banana:70,yam:70}}}
 return {record,checks,names:Object.keys(examples)}
}
"""


def run(browser, data, frames, out):
    page, errors = prepare(browser, data, CHECK)
    gestures = Path(__file__).with_name("mostrador.js").read_text(encoding="utf-8")
    page.route("http://127.0.0.1/prueba-mostrador.js", lambda r: r.fulfill(
        body=gestures.replace("../../web/", "./"), content_type="text/javascript"))
    page.wait_for_function("window.checkBakery && bench.samples.length>2")
    report = page.evaluate("frames=>checkBakery(frames)", frames)
    print(report["record"], report["checks"], "cambios de gesto")
    if out:
        out.mkdir(exist_ok=True, parents=True)
        page.add_style_tag(content="main>section{width:1200px!important;height:786px!important}"
                          "main>section>*:not(canvas),aside,header{visibility:hidden!important}")
        views = {
            "frente": [-7.8, 7.89, 0, .042, 64],
            "lateral": [-7.122, 8.127, -.52, .126, 68],
            "perfil": [-8.959, 9.656, 2.014, .046, 67],
            "trasera": [-7.762, 10.816, -3.109, .035, 64],
            "umbral": [-7.998, 8.48, 0, .105, 63],
            "bandejas": [-7.51, 8.53, 0, .087, 64],
        }
        for name in report["names"]:
            for title, camera in views.items():
                page.evaluate("([n,v])=>bakeryShot(n,v)", [name, camera])
                page.wait_for_timeout(210)
                page.locator("#worldCanvas").screenshot(path=out / f"{name}-{title}.jpg", quality=95, scale="css")
    page.close()
    assert not errors, errors


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--corte", type=Path, help="Corte del visor comprimido con gzip")
    parser.add_argument("--fotograma", type=Path, action="append", default=[], help="JSON gzip de una repetición")
    parser.add_argument("--imagenes", type=Path)
    parser.add_argument("--webkit", action="store_true")
    args = parser.parse_args()
    data = {0: args.corte.read_bytes()} if args.corte else snapshots(381, 80, 80)
    frames = [json.loads(gzip.decompress(path.read_bytes())) for path in args.fotograma]
    with sync_playwright() as pw:
        browser = pw.webkit.launch() if args.webkit else chromium(pw, None)
        run(browser, data, frames, args.imagenes)
        browser.close()
