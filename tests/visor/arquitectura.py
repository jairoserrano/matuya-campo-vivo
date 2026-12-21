"""Pruebas de geometría dinámica en una página real, sin servidor ni escritura de partidas."""

import argparse
from base64 import b64decode
from math import cos, hypot, sin
from pathlib import Path
import subprocess

from medir import ROOT, chromium, prepare, snapshots, sync_playwright


PROBE = """
window.checkBuildings=async()=>{
 const assert=(ok,msg)=>{if(!ok)throw Error(msg)}
 const original=JSON.stringify(boot)
 const {workshops,workshop,barrow}=await import('./talleres.js')
 const {drawing,wheel}=await import('./piezas-rurales.js')
 const {doorSize,wheelbarrow}=await import('./medidas.js')
 const shapes=[]
 const {part}=drawing((geo,matrix,color)=>{
   assert(matrix.elements.every(Number.isFinite)&&Number.isFinite(color),'Pieza del taller sin escala o color')
   if(!geo.boundingBox)geo.computeBoundingBox()
   shapes.push({geo,p:new T.Vector3().setFromMatrixPosition(matrix),
     box:geo.boundingBox.clone().applyMatrix4(matrix)})
 })
 for(const kind of Object.keys(workshops)){
   for(const detail of [true,false]){
     shapes.length=0
     workshop(part,kind,detail)
     const bodies=shapes.filter(({box:{min,max}})=>min.z<.076+doorSize.height&&max.z>.07601&&
       max.x>.475&&min.y<doorSize.workWidth/2&&max.y>-doorSize.workWidth/2)
     assert(!bodies.length,'Una pieza invade el acceso de '+kind)
   }
 }
 const grip=wheelbarrow.gripReach*.5,height=wheelbarrow.gripHeight*.534
 for(const item of ['bloques','harina','aceite','compost','abono','herramientas']){
   shapes.length=0
   barrow(part,item,Math.PI*.25,grip,height,true)
   const tyre=shapes.find(v=>v.geo===wheel)
   assert(Math.abs(tyre.box.min.z)<.00001&&Math.abs(tyre.p.z-wheelbarrow.radius)<.00001,
     'La rueda no apoya en el suelo')
   for(const s of [-1,1])assert(shapes.some(({p})=>p.x===grip&&p.y===s*wheelbarrow.halfGrip&&p.z===height),
     'Un mango se separó de la mano')
 }
 const {fronts,physics,panes,counters}=grid
 for(const [x,name] of [[-16,'Puesto de salud'],[17,'Escuela']]){
   assert(!physics.crossing(x,7.12,x,9.63),'Acceso bloqueado en '+name)
   assert(physics.blocked(x,9.88)===name,'Se abrió el muro de '+name)
 }
 if(boot.town&&grid.floor){
   // El mobiliario no debe depender de los adornos que desaparecen al
   // alejarse. Unir los intervalos verticales de sus soportes permanentes.
   const box=grid.structures.find(o=>o.geometry.type==='BoxGeometry')
   const pieces=[],matrix=new T.Matrix4()
   if(grid.flags){
     // El tubo y el pedestal deben quedar en la terraza y al aire libre.
     // Medir contra todas las cajas, incluso las ocultas a este nivel de zoom.
     const cube=new T.Box3(new T.Vector3(-.5,-.5,-.5),new T.Vector3(.5,.5,.5))
     const bounds=new T.Box3()
     for(const [x,y,z,name] of [[4.475,8.84,.12,'Alcaldía'],[19.2,8.82,.005,'Escuela']]){
       assert(physics.builtAt(x,y)===name,'Falta la colisión del asta en '+name)
       for(const d of [-.074,.074])for(const e of [-.074,.074]){
         assert(Math.abs(grid.floor.height(x+d,y+e)-.002-z)<1e-5,'Base del asta fuera de la terraza en '+name)
       }
       for(let i=0;i<box.instanceMatrix.count;i++){
         box.getMatrixAt(i,matrix)
         bounds.copy(cube).applyMatrix4(matrix)
         if(bounds.max.z<z+.001||bounds.min.z>3.3)continue
         const dx=Math.max(0,bounds.min.x-x,x-bounds.max.x),dy=Math.max(0,bounds.min.y-y,y-bounds.max.y)
         assert(Math.hypot(dx,dy)>.074,'El asta atraviesa la construcción en '+name)
       }
     }
     assert(!physics.builtAt(4.21,9.4)&&!physics.builtAt(19.2,9),'Quedó un poste invisible en el recorrido anterior')
   }
   for(let i=0;i<box.instanceMatrix.count;i++){
     box.getMatrixAt(i,matrix)
     const e=matrix.elements
     if(e[0]>.2||e[5]>.2||e[1]||e[2]||e[6]||e[10]<=0)continue
     pieces.push({x:e[12],y:e[13],low:e[14]-e[10]/2,top:e[14]+e[10]/2})
   }
   const support=(x,y,high)=>{
     const ground=grid.floor.height(x,y)-.002
     const matches=pieces.filter(p=>Math.abs(p.x-x)<.001&&Math.abs(p.y-y)<.001)
     let z=ground
     for(const p of matches.sort((a,b)=>a.low-b.low)){
       if(p.low<=z+.0001)z=Math.max(z,p.top)
     }
     assert(z>=ground+high,'Apoyo interrumpido en '+x+','+y)
   }
   for(const h of boot.homes.filter(h=>h.rural)){
     for(const s of [-1,1])for(const d of [-.71,0,.71])support(h.x+s*1.43+d,h.y-1.835,.287)
     for(let j=-2;j<=2;j++){
       assert(Math.abs(grid.floor.height(h.x+.32*j,h.y+1.62)-.013)<1e-5,'Cantero desnivelado en H'+h.id)
     }
   }
   for(const x of [-5,5])for(const y of [-2.34,2.34])
     for(const dx of [-.6352,0,.6352])support(x+dx,y,.13)
   for(const k of [-1,1])for(const dx of [-.53595,k*.11911,.53595])support(17+k+dx,9,.13)
 }
 // Los cortes anteriores a la integración del bisel carecen de ramp().
 // Verificar aquí el enlace real con la losa y el dibujante de senderos.
 if(boot.town&&grid.floor?.ramp){
   const surface=grid.floor
   for(const x of [-16,17]){
     for(let i=0;i<=108;i++){
       const y=7.12+i*.01,z=-.081+.086*i/108
       assert(Math.abs(surface.height(x,y)-z-.002)<1e-5,'Rampa discontinua en '+x+','+y)
     }
   }
   // A ambos lados de cada junta y hasta la fachada, ninguna contrahuella
   // transitable de la plaza o de los equipamientos debe exceder 17,3 cm.
   for(const [x,y0,y1] of [[-6,6.8,8.7],[1.5,7.3,8.4],[9.3,7,9.7],
     [-6,-18.4,-17.33],[14.88,0,.7],[0,2,6.55],[5,0,5.7]]){
     let last=surface.height(x,y0)
     for(let y=y0+.01;y<y1;y+=.01){
       const z=surface.height(x,y)
       assert(Math.abs(z-last)<=.0541,'Desnivel en '+x+','+y)
       last=z
     }
   }
   const gap=surface.trailGaps.find(s=>s.x===-13&&s.y===-16)
   assert(gap&&Math.abs(gap.a-3.155)<1e-6&&Math.abs(gap.b-1.905)<1e-6,
     'El recorte del sendero debe incluir el bisel de la cancha')
   const directions=[-1,0,1]
   for(const a of directions)for(const b of directions){
     if(!a&&!b)continue
     for(let i=0;i<=28;i++){
       const x=-13+a*(2.875+i*.01),y=-16+b*(1.625+i*.01)
       assert(Math.abs(surface.height(x,y)-(-.035+.002-.046*i/28))<1e-5,
         'El piso presenta un escalón junto a la cancha')
     }
   }
   drawTrails({footpaths:[[-17,-16,-9,-16,40],[-13,-18,-13,-14,22]]})
   const {index,attributes:{position}}=senderos.geometry
   assert(index.count>0,'También desaparecieron los senderos exteriores a la cancha')
   for(const i of index.array){
     const x=position.getX(i),y=position.getY(i)
     assert(Math.abs(x+13)>=gap.a-1e-5||Math.abs(y+16)>=gap.b-1e-5,
       'Se imprimió un sendero sobre la cancha')
   }
   drawTrails(boot)
 }
 const drawings=scene.getObjectByName('Carpintería y rótulos')
 const positions=drawings.geometry.attributes.position,colours=drawings.geometry.attributes.color
 const houses=boot.homes.map(({store,buildPlan,unfinished,...h})=>({...h,condition:60}))
 const state={...boot,lab:{...boot.lab,shifts:[],flags:{...boot.lab.flags,infrastructure:true}},
   homes:houses,village:{...boot.village,tasks:{},vacant:[]}}
 const works=(village,homes=houses)=>{
   const w={...state,village,homes}
   const before=JSON.stringify(w)
   drawWorks(w,physics,panes,fronts)
   assert(JSON.stringify(w)===before,'Se modificó el corte al dibujar la obra')
   const m=scene.getObjectByName('Obras y toldos')
   assert(m.count<=m.instanceMatrix.count,'El lote de obras perdió elementos')
   assert(m.instanceMatrix.array.every(Number.isFinite),'Medida de obra no finita')
   return m
 }
 const changed=(a,b)=>a.reduce((sum,value,i)=>sum+Number(value!==b[i]),0)
 drawShops(state)
 works(state.village)
 for(const attr of Object.values(drawings.geometry.attributes))
   assert(attr.array.every(Number.isFinite),'Coordenadas de fachada no finitas')
 for(const mesh of [...grid.structures,...grid.closeups])
   assert(mesh.instanceMatrix.array.every(Number.isFinite),'Transformación no finita')
 // Comparar dos horas sin depender del orden de los paños ni de su color.
 grid.clock(0)
 const noon=positions.array.slice()
 grid.clock(195)
 assert(positions.updateRanges.length===1&&positions.updateRanges[0].count===24,
   'El reloj debe subir solo las dos agujas')
 const start=positions.updateRanges[0].start
 const dx=i=>positions.array[start+3*i]-1.5
 const dz=i=>positions.array[start+3*i+2]-3.13
 const angle=(i,j)=>Math.atan2(dx(i)+dx(j),dz(i)+dz(j))
 assert(Math.abs(angle(2,3)-195*Math.PI/360)<1e-4&&Math.abs(angle(6,7)-Math.PI/2)<1e-4,
   'Las agujas no muestran las 03:15')
 assert(changed(noon,positions.array)<=16,'El reloj desplazó otras piezas')
 const version=positions.version
 grid.clock(undefined);grid.clock(195.75)
 assert(positions.version===version,'Se perdió la hora sin un nuevo minuto')
 grid.clock(720)
 assert(noon.every((v,i)=>Math.abs(v-positions.array[i])<1e-5),'El reloj no admite saltos')
 grid.clock(boot.minute)

 const before=colours.array.slice(),stamp=physics.revision
 works(state.village,houses.map((h,i)=>i?h:{...h,condition:100}))
 assert(changed(before,colours.array)===36,'La conservación afecta solo a las tres bandas de una casa')
 works(state.village)
 assert(changed(before,colours.array)===0&&stamp===physics.revision,
   'El mantenimiento no debe modificar el paso ni acumular color')
 const examples=new Map()
 for(const h of houses){
   const f=fronts.get(h.id)
   if(!examples.has(f.style))examples.set(f.style,h)
 }
 assert(examples.size===5,'Faltan tipologías en el mundo de ensayo')
 for(const [style,h] of examples){
   const f=fronts.get(h.id)
   const closed=f.parts.map(({mesh,i})=>mesh.instanceMatrix.array.slice(i*16,i*16+16))
   for(const good of ['oil','milk','eggs']){
     const active=houses.map(q=>q===h?{...q,store:{id:q.id,good}}:q)
     drawShops({...state,homes:active})
     const {position:p,uv}=counters.geometry.attributes
     const all=f.parts.filter(q=>q.remove)
     if(style!==0){
       assert(all.length>=13,'Faltan lamas en el recorte comercial')
       for(const {i,mesh} of all)assert(Math.abs(mesh.instanceMatrix.array[i*16])<.001,'Quedó una lama en el vano')
     }
     let marked=0,low=Infinity,high=-Infinity
     for(let i=0;i<p.count;i++){
       if(uv.getX(i)===.5&&uv.getY(i)===.125)continue
       const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
       assert(x>=f.left&&x<=f.right&&y>=f.face&&y<=f.back&&z>f.base&&z<=f.top,'Rótulo fuera del vano')
       if(style===1)assert(z>.5,'Pasamanos tapando el rótulo del corredor')
       low=Math.min(z,low);high=Math.max(z,high)
       marked++
     }
     assert(marked===6,'Se esperaba una sola placa comercial')
     const batch=counters.geometry,near={intersectsSphere:()=>true},view={pixels:()=>100}
     const serve=action=>drawShops({...state,homes:active,farmers:action==null?[]:[{
       action,assignment:'Atendiendo tienda',x:h.x,y:h.y,home:h.id+1
     }]})
     batch.userData.clip(near,view)
     serve('Atendiendo tienda')
     const opened=batch.drawRange.count,ids=batch.index.array.slice(0,opened)
     serve('En camino')
     const closedCount=batch.drawRange.count,stamp=batch.index.version
     assert(closedCount>opened&&closedCount-opened<1400,'Falta el postigo o es demasiado pesado')
     assert(ids.every((v,i)=>v===batch.index.array[i]),'El postigo desplazó las muestras')
     for(let j=opened;j<closedCount;j++){
       const i=batch.index.array[j],x=p.getX(i),y=p.getY(i),z=p.getZ(i)
       assert(x>=f.left&&x<=f.right&&y>=f.face&&y<=f.back&&z>f.base+.296&&z<=f.top,
         'Postigo fuera de la ventana')
       assert(f.base?z<low:z>high,'Postigo delante del rótulo')
     }
     serve('En camino')
     assert(stamp===batch.index.version,'Se volvió a enviar un postigo sin cambios')
     serve(null)
     assert(batch.drawRange.count===opened,'Se infirió un cierre sin información del turno')
     batch.userData.clip(null,view)
     const distant=batch.index.version
     serve('En camino')
     assert(distant===batch.index.version&&batch.drawRange.count===batch.userData.distant,
       'Se procesó el postigo lejano')
     batch.userData.clip(near,view)
     assert(batch.drawRange.count===closedCount&&batch===counters.geometry,'Se reconstruyó el mueble al volver')
     drawShops(state)
     f.parts.forEach(({mesh,i},row)=>{
       assert(closed[row].every((v,j)=>v===mesh.instanceMatrix.array[i*16+j]),'Fachada alterada al cerrar')
     })
   }
 }
 assert(stamp===physics.revision,'Una tienda alteró el paso')
 // Ausencia de dato, apagón y reposición. El mismo lote sirve para los tres.
 const first=houses[0]
 const testHome=(powerOK,store=false)=>houses.map(h=>h===first?
   {...h,powerOK,store:store?{id:h.id,good:'milk'}:undefined}:h)
 const shop=power=>drawShops({...state,homes:testHome(power,true)})
 shop(true)
 const batch=counters.geometry,gain=batch.attributes.cutFinish
 const lit=gain.array.slice()
 shop(false)
 assert(counters.geometry===batch&&changed(lit,gain.array)>0,'Un corte recreó la tienda o mantuvo su luz')
 for(let j=0;j<gain.count;j++)assert(gain.getW(j)===0,'Quedó una lámpara de tienda')
 shop(undefined)
 assert(!changed(lit,gain.array),'La lámpara no recuperó su potencia')
 drawShops(state)
 const lights=scene.getObjectByName('Ventanas encendidas'),pools=scene.getObjectByName('Reflejos en los umbrales')
 const market=scene.getObjectByName('Surtido del mercado').geometry
 const goods=['corn','rice','beans','banana','yam']
 const counts=n=>Object.fromEntries(goods.map(k=>[k,n]))
 const display=stock=>{
   const w={...state,lab:{...state.lab,flags:{...state.lab.flags,commerce:true}},shop:{stock}}
   const before=JSON.stringify(stock)
   drawShops(w)
   assert(before===JSON.stringify(stock),'El mercado modificó existencias')
   return market.drawRange.count
 }
 const closed=display(counts(0))
 const covered=display(undefined)
 const firstBox=display({...counts(0),rice:.3})
 const stampMarket=market.index.version
 assert(closed===0&&firstBox>0&&covered>0,'Se confundió inventario ausente con agotado')
 assert(display({...counts(0),rice:5})===firstBox&&market.index.version===stampMarket,'Se subió dos veces el mismo cajón')
 assert(display({...counts(0),rice:5.01})===2*firstBox,'El nivel no refleja el cambio de tramo')
 const full=display(counts(160))
 assert(full>covered&&full<90000,'Se perdieron productos o se superó el presupuesto de 30.000 triángulos')
 assert(market.index.array.every(i=>i<market.attributes.position.count),'Índice de producto fuera del lote')
 for(const a of Object.values(market.attributes))assert(a.array.every(Number.isFinite),'Producto con coordenadas inválidas')
 const evening=(power,staff,action='En casa',corn=.08)=>{
   const night={places:[{key:'horno',x:-8,y:8,name:'Panadería',visitors:0,staff}]}
   const farmers=[{home:first.id,indoors:true,action}]
   const shop={stock:{corn},prices:{corn:1}}
   drawNight({...state,lab:{...state.lab,flags:{...state.lab.flags,commerce:true}},
     homes:testHome(power),night,shop,farmers,minute:240})
 }
 evening(true,1)
 const bakery=scene.getObjectByName('Turno horno')
 const litWindows=lights.instanceMatrix.version
 assert(lights.count>0&&pools.count>0&&bakery.visible,'Falta una luz o el turno activo')
 const loaves=bakery.getObjectByName('Muestra de pan')
 assert(loaves.visible,'Hay turno e ingredientes para una ración')
 evening(true,1,'En casa',.079)
 assert(bakery.visible&&!loaves.visible,'La falta de insumos no debe cerrar el turno ni mostrar pan')
 assert(lights.instanceMatrix.version===litWindows,'Se subieron luces que ya estaban encendidas')
 evening(false,0)
 assert(!lights.count&&!pools.count&&!bakery.visible,'No se apagó una luz o no se cerró el puesto')
 evening(undefined,1)
 assert(lights.count>0&&bakery.visible&&bakery===scene.getObjectByName('Turno horno'),'Se perdió un corte antiguo')
 evening(true,0,'Durmiendo')
 assert(!lights.count&&!pools.count,'Quedaron luces en una casa dormida')
 drawNight(boot)
 const lot={x:42,y:37}
 const base={tasks:{},vacant:[]}
 const roof=work=>{
   const m=works({...base,tasks:{'Construcción':{x:lot.x,y:lot.y-1.5,work}}})
   assert(physics.blocked(lot.x,lot.y)==='Obra','Lote sin reserva')
   let top=-Infinity
   const p=m.instanceMatrix.array
   for(let i=0;i<m.count*16;i+=16)
     top=Math.max(top,p[i+14]+(Math.abs(p[i+2])+Math.abs(p[i+6])+Math.abs(p[i+10]))/2)
   return top
 }
 const levels=[0,22,150,290,352].map(roof)
 assert(levels[0]<levels[1]&&levels[1]<levels[2]&&levels[2]<levels[3]&&levels[3]<=levels[4],
   'Una fase de construcción retrocedió')
 const barrier=work=>works({...base,tasks:{'Mecánica':{x:1,y:8,work},'Electricidad':{x:2,y:8,work}}})
 const barrierStamp=barrier(1).instanceMatrix.version
 assert(barrier(14).instanceMatrix.version===barrierStamp,'Se rehizo una barrera sin cambios de geometría')
 // Carga sintética deliberadamente mayor que la reserva habitual del motor.
 const many=Array.from({length:25},(_,i)=>({x:i*3-36,y:27,condition:i*4}))
 const expanded=works({...base,vacant:many})
 assert(expanded.count>320&&expanded.geometry.attributes.finishId.count>=expanded.count,'Se truncó el lote ampliado')
 assert(expanded.instanceColor.array.every(Number.isFinite),'El nuevo lote perdió colores')
 const size=expanded.count
 const single=works({...base,vacant:[many[0]]})
 assert(size===25*single.count,'Al ampliar el lote se omitieron viviendas')
 assert(scene.children.filter(m=>m.name==='Obras y toldos').length===1,'Se acumuló geometría obsoleta')
 assert(works(base).count===0,'Obra no retirada')
 drawWorks(boot,physics,panes,fronts);drawShops(boot)
 assert(original===JSON.stringify(boot),'La representación modificó el estado del motor')
 return {tipos:examples.size,tiendas:examples.size*3,etapas:levels.length,piezas:size,
   mercado:full/3,talleres:Object.keys(workshops).length}
}
"""


PASSAGE = """
// Una rejilla fina en las viviendas y tres franjas de los espacios públicos.
// Cada bit se calcula con el mismo método que consulta el modo A pie.
window.checkPassage=()=>{
 const samples=[]
 let count=0
 const scan=(key,x,y,n,m,d)=>{
   const bits=new Uint8Array(n*m/2)
   let i=0
   for(let a=-n;a<n;a++)for(let b=-m;b<m;b++,i++)
     if(grid.physics.blocked(x+a*d,y+b*d))bits[i>>3]|=1<<(i%8)
   samples.push([key,btoa(String.fromCharCode(...bits))])
   count+=i
 }
 for(const h of boot.homes)scan('H'+h.id,h.x,h.y,36,32,.041)
 scan('Centro',0,9,490,100,.043)
 scan('Parque',0,0,490,100,.043)
 scan('Cancha y templo',-10,-16,490,100,.043)
 return {samples,count,wedge:grid.physics.blocked(-16,9.1)==='Puesto de salud',masts:!!grid.flags}
}
"""


def revision(name):
    return subprocess.check_output(
        ["git", "rev-parse", "--verify", "--end-of-options", name + "^{commit}"],
        cwd=ROOT, text=True,
    ).strip()


def passage(browser, data, ref):
    page, errors = prepare(browser, data, PASSAGE, ref)
    page.wait_for_function("!!window.checkPassage")
    result = page.evaluate("checkPassage()")
    page.close()
    assert not errors, errors
    return result


def check(browser, data, ref=None):
    page, errors = prepare(browser, data, PROBE, ref)
    page.wait_for_function("!!window.checkBuildings")
    result = page.evaluate("checkBuildings()")
    page.close()
    assert not errors, errors
    return result


def compare(base, current):
    """Comprobar cada cambio contra el acceso de salud y las dos bases de las astas."""
    assert base["count"] == current["count"], "Cambiaron las regiones muestreadas"
    before, after = dict(base["samples"]), dict(current["samples"])
    assert before.keys() == after.keys(), "Cambiaron las viviendas muestreadas"
    released = moved = 0
    for key, old in before.items():
        if old == after[key]:
            continue
        assert key == "Centro", f"Cambió el paso en {key}"
        # Caja de 1,76 x 1,16 x 0,134 inclinada 0,107 radianes en X.
        # Su proyección se dilata con el radio del observador, también en esquinas.
        depth = .58 * cos(.107) + .067 * sin(.107)
        for n, (a, b) in enumerate(zip(b64decode(old), b64decode(after[key]), strict=True)):
            if a == b:
                continue
            for bit in range(8):
                if not (a ^ b) & (1 << bit):
                    continue
                i = n * 8 + bit
                x = (i // 200 - 490) * .043
                y = 9 + (i % 200 - 100) * .043
                if not base["masts"] and current["masts"]:
                    old_post = hypot(x - 4.21, y - 9.4) < .138 or hypot(x - 19.2, y - 9) < .14
                    new_post = min(hypot(x - 4.475, y - 8.84), hypot(x - 19.2, y - 8.82)) < .1 + .235 / 3.2
                    if old_post != new_post:
                        assert bool(a & (1 << bit)) == old_post, f"Colisión invertida en {x}, {y}"
                        moved += 1
                        continue
                gap = hypot(max(0, abs(x + 16) - .88), max(0, abs(y - 9.24) - depth))
                assert base["wedge"] and not current["wedge"] and a & (1 << bit) and gap < .1, f"Cambio de paso inesperado en {x}, {y}"
                released += 1
    print(f"Coinciden {base['count'] - released - moved} muestras de paso. Acceso de salud recuperado en {released}. Astas reubicadas en {moved}.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--corte", type=Path, help="Corte opcional de /live comprimido con gzip")
    parser.add_argument("--webkit", action="store_true")
    parser.add_argument("--comparar", type=revision, help="Revisión Git para comparar espacios de paso")
    parser.add_argument("--revision", type=revision, help="Probar un commit concreto en lugar del directorio actual")
    args = parser.parse_args()
    data = {0: args.corte.read_bytes()} if args.corte else snapshots(381, 80, 80)
    with sync_playwright() as pw:
        browser = pw.webkit.launch() if args.webkit else chromium(pw, None)
        print(check(browser, data, args.revision))
        if args.comparar:
            base = passage(browser, data, args.comparar)
            current = passage(browser, data, args.revision)
            compare(base, current)
        browser.close()
