"""Prueba del visor real y su adaptador de repetición, sin escribir la partida."""
import argparse
from pathlib import Path

from playwright.sync_api import sync_playwright

from granja import expose
from medir import PROBE, chromium, prepare, snapshots

INSPECT = """
window.inspectPlants=async()=>{
 const {foliage,planting,inside}=await import('./plantas.js')
 const {metresPerUnit,doorSize}=await import('./medidas.js')
 const names=['banana','rice','corn','yam','beans']
 const heights=[[3.8,4.4],[.92,1.18],[1.71,2.04],[1.59,1.72],[.47,.76]]
 const check=(b,m)=>{if(!b)throw Error(m)}
 const counts={}
 const pts=[[-2,-1.85],[1.85,-1.85],[2,1.85],[-1.9,1.85]].map(([x,y])=>new T.Vector2(x,y))
 const shop={x:.49,y:.5,workX:-.66,workY:.5,halfWidth:.45,halfDepth:.52}
 for(const [i,name] of names.entries()){
   const high=foliage(name,true)
   const h=high.boundingBox.max.z*metresPerUnit
   check(h>=heights[i][0]&&h<=heights[i][1],name+' altura '+h)
   const triangles=[]
   for(let phase=0;phase<4;phase++)for(let level=1;level<=3;level++){
     const g=foliage(name,level,phase)
     check(g===foliage(name,level,phase),name+' caché')
     check(g.boundingBox.min.z>=-.001&&g.boundingBox.min.z<=.001,g.name+' sin raíz')
     for(const a of Object.values(g.attributes))check(a.array.every(Number.isFinite),g.name+' no finito')
     const {position,leaf,normal}=g.attributes
     check(leaf.count===position.count&&normal.count===leaf.count,'atributos')
     check(g.index.array.every(v=>v<position.count),'índice')
     triangles.push(g.index.count/3)
   }
   check(triangles[2]<triangles[11]&&triangles[9]<triangles[10]&&triangles[10]<triangles[11],
     name+' detalle '+triangles)
   const full=planting(name,pts,13,true),sparse=planting(name,pts,13,true,[],true)
   const reduced=planting(name,pts,13,true,[shop])
   const keys=new Set()
   for(let n=0;n<full.matrix.length;n+=16)keys.add(full.matrix[n+12]+','+full.matrix[n+13])
   for(const f of [sparse,reduced])for(let n=0;n<f.matrix.length;n+=16){
     const x=f.matrix[n+12],y=f.matrix[n+13]
     check(keys.has(x+','+y)&&inside(x,y,pts,.06),name+' desplazamiento de fila')
     if(f===reduced){
       check(Math.abs(x-shop.x)>.45||Math.abs(y-shop.y)>.52,'muro')
       check(Math.abs(x-shop.workX)>.31||Math.abs(y-shop.workY)>.29,'acceso')
     }
   }
   check(full.segments.reduce((n,f)=>n+f.count,0)===full.count,'tramos')
   if(reduced.guides)for(let k=0;k<reduced.guides.count;k++){
     const m=new T.Matrix4().fromArray(reduced.guides.matrix,k*16)
     const a=new T.Vector3().applyMatrix4(m),b=new T.Vector3(0,0,1).applyMatrix4(m)
     check(Math.abs(b.z*metresPerUnit-1.6)<.001,'altura de espaldera')
     for(let j=0;j<=12;j++){
       const p=a.clone().lerp(b,j/12)
       check(Math.abs(p.x-shop.x)>.45||Math.abs(p.y-shop.y)>.52,'espaldera dentro del taller')
     }
   }
   counts[name]=[full.count,sparse.count,triangles[11]]
 }
 // Mismo contrato que archivo-3d.js. El registro histórico solo tiene
 // tres campos. Una distancia con Vector2 daría NaN en esta proyección.
 const temporary=new T.Scene()
 const farm=parcels(temporary,[{region:pts}],{plots:[{}]},{})
 const lens=new T.PerspectiveCamera(60,1,.01,80)
 lens.up.set(0,0,1);lens.position.set(0,-2.6,1.22);lens.lookAt(0,0,.32);lens.updateMatrixWorld()
 const region=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(lens.projectionMatrix,lens.matrixWorldInverse))
 const replay={pixels:p=>700/lens.position.distanceTo(p),centered:()=>true}
 const draw=(z,show=true)=>{
   const w=Object.freeze({plots:Object.freeze([Object.freeze(z)])})
   farm.update(w,-1);farm.frame(replay,lens,region,null,0,show)
   return temporary.children.filter(m=>m.visible&&m.isInstancedMesh&&m.geometry.name.startsWith('agricultura/corn'))
 }
 const old={crop:'corn',growth:90,dry:false}
 const [first]=draw(old)
 check(first?.count>0&&first.geometry.name.endsWith('/3/3'),'repetición sin plantas')
 const lanes=()=>farm.workLanes(0,0,0)
 const plan=lanes()
 check(plan.length&&plan.every(s=>s.phase===3),'sin hileras maduras')
 check(lanes()===plan&&Object.isFrozen(plan)&&Object.isFrozen(plan[0]),'pasos sin caché')
 check(!farm.workLanes(-1,0,0).length&&!farm.workLanes(0,10,0).length,'ancla fuera del predio')
 check(farm.workLanes(0,0,0,4).every(s=>Math.hypot(s.x,s.y1)<=.850001),'radio excesivo')
 const original=first.instanceColor.array[1],version=first.instanceMatrix.version
 draw(old)
 check(first.instanceMatrix.version===version,'subida redundante')
 const color=first.instanceColor.array[0]
 check(draw({...old,growth:100})[0].instanceColor.array[0]>color,'maduración sin transición')
 check(draw(old)[0].instanceColor.array[0]===color,'tono de maduración persistente')
 check(draw({...old,dry:true})[0].instanceColor.array[1]<original,'estrés hídrico')
 for(const extra of [{growth:0},{cycle:0},{prep:1},{waitingSeed:true},{crop:'empty'},{crop:'desconocido'}]){
   check(!draw({...old,...extra}).length,'cosecha o fase vacía')
 }
 check(!draw(old,false).length,'control de vegetación')
 check(lanes().length===plan.length&&lanes()[0].x===plan[0].x,'hileras alteradas al ocultar la capa')
 const bed=farm.plots[0]
 check(!bed.phase&&!bed.flags&&bed.coverage===1,'restos de cultivo oculto')
 const pixels=replay.pixels
 replay.pixels=()=>40
 const sparse=draw(old)[0]
 check(sparse?.count<first.count&&bed.flags===4,'sin continuidad en el plano medio')
 const stress=draw({...old,pest:true})[0]
 check(stress===sparse&&bed.flags===6,'se perdió la alerta en la distancia')
 check(draw({...old,pest:true,dry:true})[0]===sparse&&bed.flags===7,'sequedad y plaga')
 check(draw(old)[0]===sparse&&bed.flags===4,'no se retiró la alerta')
 replay.pixels=()=>9
 check(!draw({...old,pest:true}).length&&bed.flags===2&&bed.coverage===0,'plaga en el atlas')
 check(!draw({...old,pest:true,prep:1}).length&&!bed.flags&&bed.coverage===1,'cultivo fantasma')
 draw(old)
 replay.pixels=pixels
 check(lanes()===plan,'cambiar el detalle alteró el trazado de trabajo')
 draw({...old,crop:'rice',prep:42,growth:0})
 check(lanes().length&&lanes().every(s=>s.phase===-1),'preparación sin calle de trabajo')
 draw({...old,crop:'rice',growth:25})
 check(lanes().every(s=>s.phase===1),'etapa sin actualizar')
 draw({...old,use:'potrero'})
 check(!lanes().length,'paso entre ganado')
 farm.update({plots:[old],lab:{flags:{sinMagia:true}},fabricas:{plants:{local:{...shop,plot:0}}}},-1)
 farm.frame({pixels:()=>40,centered:()=>true},lens,region,null,0,true)
 check(bed.level===1&&!bed.flags,'relleno de follaje dentro del taller')
 check(!farm.workLanes(0,shop.x,shop.y).length,'paso en el taller')
 farm.update({plots:[old]},-1)
 check(farm.workLanes(0,shop.x,shop.y).length,'taller retirado pero el paso sigue cerrado')
 farm.dispose()
 // En los hogares con gallinas, el contorno de cada ave debe quedar
 // libre de muros, otras aves y diferencias de nivel entre sus apoyos.
 if(state.lab?.flags?.sinMagia){
   const placed=[]
   for(const r of yard.records.values())if(r.type==='patio'){
     const x=Math.round(r.x*2)/2,y=Math.round(r.y*2)/2
     check(r.animals.length===r.stamp,'recuento incorrecto en un patio')
     for(const a of r.animals){
       check(Math.hypot(a.cx-x,a.cy-y)>=.22,'ave dentro del espacio de los pies del cuidador')
       check(!grid.land.streets.some(s=>Math.abs(s.x-a.cx)<s.a+.12&&Math.abs(s.y-a.cy)<s.b+.12),
         'ave en la calzada')
       check(!grid.physics.routes.blocked(a.x,a.y),'ave bajo una moto o una bicicleta')
       check(!grid.physics.routes.blocked(a.x+.042*Math.cos(a.a),a.y+.042*Math.sin(a.a)),'pico bloqueado')
       for(const b of placed)check((a.cx-b.cx)**2+(a.cy-b.cy)**2>=.24**2,'aves superpuestas')
       placed.push(a)
       for(const u of [-.055,.055])for(const v of [-.055,.055]){
         check(Math.abs(floor.height(a.x+u,a.y+v)-a.z-.0015)<=.0021,'apoyo inestable')
       }
       const c=Math.cos(a.a),s=Math.sin(a.a)
       for(const u of [.065,.093,.116,.127])for(const v of [-.022,0,.022]){
         const h=floor.height(a.x+u*c-v*s,a.y+u*s+v*c)
         check(Math.abs(h-a.z-.0015)<=.0021,'picoteo sobre un escalón')
       }
     }
   }
   const total=state.homes.reduce((n,h)=>n+(h.animals?.gallinas||0),0)
   check(placed.length===total,'faltan gallinas '+placed.length+'/'+total)
   const shops=[...yard.records.values()].filter(r=>r.type==='taller')
   for(const r of shops){
     const plate=r.plaque,sign=r.sign
     check((plate.position.x-r.x)*Math.cos(r.heading)>.62,
       'placa detrás de fachada')
     check(plate.position.z-r.z-plate.geometry.parameters.height/2>.076+doorSize.height,
       'placa dentro del vano')
     check(sign.position.z-r.z-sign.scale.y/2>(r.kind==='trapiche'?1.47:1.07),
       'rótulo sobre chimenea')
   }
   if(shops.length){
     const r=shops[0],side=Math.cos(r.heading)
     const visit=async()=>{
       view.restore({mode:'walk',target:[r.x+side*1.9,r.y,0],position:[0,0,0],
         zoom:1,yaw:-side*Math.PI/2,pitch:.12,fov:61})
       invalidate=true
       for(let i=0;i<4;i++)await new Promise(requestAnimationFrame)
     }
     await visit()
     check(r.plaque.visible&&!r.sign.visible,'nombre del taller oculto o duplicado')
     const option=document.getElementById('names')
     option.checked=false
     await visit()
     check(!r.plaque.visible&&!r.sign.visible,'etiquetas desactivadas')
     option.checked=true
     await visit()
     check(r.plaque.visible&&!r.sign.visible,'no se recuperó la placa del taller')
   }
 }
 // Vista real en primera persona. Se conserva la posición y la fila tras
 // alternar niveles de detalle y seleccionar otra parcela.
 const target=state.plots.find(p=>names.includes(p.crop)&&p.growth>=50&&!p.waitingSeed&&!p.prep)
 if(target){
   const visit=async()=>{
     view.restore({mode:'walk',target:[target.x,target.y-2.2,0],position:[0,0,0],
       zoom:1,yaw:0,pitch:-.16,fov:62})
     invalidate=true
     for(let i=0;i<4;i++)await new Promise(requestAnimationFrame)
   }
   await visit()
   const p=fields.plots[state.plots.indexOf(target)]
   check(p.field?.visible&&p.level>=2,'A pie sin siembra')
   const seed=p.field.matrix.slice()
   for(let i=0;i<3;i++){
     view.restore({mode:'plan',target:[0,0,0],position:[0,-130,260],
       zoom:.24,yaw:0,pitch:0,fov:62})
     invalidate=true
     await new Promise(requestAnimationFrame)
     await visit()
     check(p.field.matrix.every((v,k)=>seed[k]===v),'fila no reproducible')
   }
 }
 return counts
}
"""


def run(browser, data):
    page, errors = prepare(browser, data, PROBE + INSPECT, transform=expose)
    try:
        page.wait_for_function("window.bench?.samples.length>3")
        counts = page.evaluate("inspectPlants()")
        assert not errors, errors
        print(counts)
    finally:
        page.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("muestra", nargs="?", type=Path, help="Corte de /live en gzip")
    parser.add_argument("--webkit", action="store_true")
    args = parser.parse_args()
    data = {0: args.muestra.read_bytes()} if args.muestra else snapshots(381, 80, 80)
    with sync_playwright() as pw:
        browser = pw.webkit.launch() if args.webkit else chromium(pw, None)
        try:
            run(browser, data)
        finally:
            browser.close()
