"""Render real, recursos de GPU y pausa. Usa un corte privado de /live con granja."""
import argparse
import gzip
import json
from pathlib import Path

from playwright.sync_api import sync_playwright
from medir import PROBE, chromium, prepare


def expose(filename, source):
    if filename == "granja.js":
        return source.replace(b"return {draw,frame,closeups}", b"return {draw,frame,closeups,records,root}")
    return source


INSPECT = """
// Patio aislado en memoria. Cambiar la tarea dentro de un corte en pausa
// debe actualizar la postura sin adelantar el reloj de las articulaciones.
window.inspectCare=()=>{
  const check=(yes,why)=>{if(!yes)throw Error(why)}
  let parked=null
  const routes={revision:0,blocked:(x,y)=>parked&&Math.hypot(x-parked.x,y-parked.y)<.103}
  const physics={routes,crossing:()=>false}
  const farm=farmyard(new T.Scene(),{height:()=>0},{...grid,physics,land:{...grid.land,streets:[]}})
  const lens={centered:()=>true,pixels:()=>280}
  const area={intersectsSphere:()=>true}
  const step=()=>farm.frame([],lens,camera,area,512,true,false)
  const plot={x:8.2,y:4.1,use:'potrero'}
  const home={id:1,x:0,y:0,animals:{gallinas:10,vacas:2},pasture:0,rural:true}
  function draw(action,x=1,y=1,extra={},minute=990){
    farm.draw({lab:{flags:{sinMagia:true}},homes:[home],plots:[plot],minute,
      farmers:[{home:1,id:1,x,y,action,...extra}]})
    step()
  }
  draw('En camino',1,1,{assignment:'Alimentando gallinas'})
  const h=farm.records.get('h1'),p=farm.records.get('p0')
  check(h.animals.length===10&&p.animals.length===2,'recuento en prueba de cuidado')
  check(h.animals.every(a=>!a.care),'reacción anticipada')
  draw('Alimentando gallinas',2,1)
  check(h.animals.every(a=>!a.care),'faena demasiado lejos')
  draw('Alimentando gallinas')
  const nearby=h.animals.filter(a=>a.care)
  check(nearby.length>0&&nearby.length<h.animals.length,'radio de comida')
  check(h.animals.every(a=>!!a.care===(Math.hypot(a.cx-1,a.cy-1)<.79)),'alcance de comida')
  physics.crossing=()=>true
  draw('Alimentando gallinas')
  check(h.animals.every(a=>!a.care),'reacción a través de un muro')
  draw('Ordeñando',8,4,{},410)
  check(p.animals[0].care===1&&p.animals[1].care===0,'ordeño fuera de su punto')
  draw('Ordeñando',8,4,{absent:true},410)
  check(p.animals.every(a=>!a.care),'ordeño sin trabajador')
  draw('Descansando',1,1,{},1250)
  check([...p.animals,...h.animals].every(a=>a.dark===1),'reposo nocturno')
  const pieces=h.pieces,stable=h.animals.slice(1)
  parked=h.animals[0];routes.revision++
  step()
  check(h.animals.length===10&&!h.animals.includes(parked),'ave bajo la moto')
  check(stable.every(a=>h.animals.includes(a)),'desplazamiento del resto del patio')
  check(h.pieces!==pieces,'sombras antiguas bajo la moto')
  // Un borde del encuadre atraviesa el patio, sin cambiar de distancia.
  const birds=()=>farm.root.children.find(o=>o.geometry?.name==='agricultura/gallina/cuerpo')?.count
  area.intersectsSphere=s=>s.center.x+s.radius>=1
  farm.frame([],lens,camera,area,512,true,true)
  const shown=h.animals.filter(a=>a.cx+.16>=1).length
  check(shown>0&&shown<10&&birds()===shown,'recorte parcial de gallinas')
  area.intersectsSphere=()=>true
  farm.frame([],lens,camera,area,512,true,true)
  check(birds()===10,'pérdida de aves al volver a encuadrar')
  return nearby.length
}
window.inspectFarm=async()=>{
  const frame=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
  const find=type=>Array.from(yard.records.values()).find(r=>r.type===type&&r.animals.length)
  const count=type=>Array.from(yard.records.values()).reduce((n,r)=>n+(r.type===type?r.animals.length:0),0)
  const cow=find('potrero'),hen=find('patio')
  const mem=()=>[renderer.info.memory.geometries,renderer.info.memory.textures]
  const viewAt=async r=>{
    controls.target.set(r.x,r.y,0)
    camera.position.copy(controls.target).add(new T.Vector3(.41,-1,.71).setLength(300))
    camera.zoom=11
    camera.updateProjectionMatrix()
    controls.update()
    invalidate=true
    await frame()
  }
  const cows=count('potrero'),hens=count('patio')
  const trees=grid.land.trees
  for(const road of grid.land.streets)for(const t of trees){
    const gap=Math.hypot(Math.max(0,Math.abs(t.x-road.x)-road.a),Math.max(0,Math.abs(t.y-road.y)-road.b))
    if(gap<t.s*.13||gap<t.s&&t.lift-.25*t.s<road.top)throw Error('Vía obstruida en '+[t.x,t.y])
  }
  for(const p of Object.values(state.fabricas.plants)){
    if(p.x==null)continue
    for(const t of trees){
      const gap=Math.hypot(Math.max(0,Math.abs(t.x-p.x)-.69),Math.max(0,Math.abs(t.y-p.y)-.59))
      if(gap<t.s*.13)throw Error('Tronco en '+p.kind)
      if(gap<t.s&&t.lift-.25*t.s<(p.kind==='trapiche'?1.57:1.22))throw Error('Copa en '+p.kind)
      if(Math.hypot(t.x-p.workX,t.y-p.workY)<.27+.13*t.s)throw Error('Acceso ocupado en '+p.kind)
    }
  }
  const house=state.homes.find(h=>h.animals?.gallinas>1)
  const n=house.animals.gallinas
  const bad=Array.from(yard.records.values()).flatMap(r=>r.animals)
    .filter(a=>grid.physics.blocked(a.x,a.y)!==(a.bounds?'Vaca':'')).length
  const matrices=()=>yard.root.children.filter(o=>o.visible&&o.isInstancedMesh)
    .map(o=>Array.from(o.instanceMatrix.array.subarray(0,o.count*16)))
  await viewAt(cow)
  const initial=JSON.stringify(matrices())
  await new Promise(r=>setTimeout(r,190))
  const moving=initial!==JSON.stringify(matrices())
  state.paused=true
  await frame()
  const pose=JSON.stringify(matrices())
  for(let i=0;i<5;i++){invalidate=true;await frame()}
  const frozen=pose===JSON.stringify(matrices())
  state.paused=false;invalidate=true
  for(const r of yard.records.values())if(r.type==='taller')await viewAt(r)
  const plants=fields.plots.flatMap(p=>{
    if(!p.buildings||!p.field)return []
    const a=p.field.matrix
    const crossings=[]
    for(let j=0;j<a.length;j+=16){
      for(const b of p.buildings)if(Math.abs(a[j+12]-b.x)<b.halfWidth&&
        Math.abs(a[j+13]-b.y)<b.halfDepth)crossings.push(j)
    }
    return crossings
  })
  await viewAt(hen)
  await viewAt({x:house.x+.9,y:house.y+1.1})
  await frame()
  const before=mem()
  for(let i=0;i<100;i++){
    house.animals.gallinas=i%2?n:n-1
    yard.draw(state)
    await frame()
    if(count('patio')!==hens+(i%2?0:-1))throw Error('Recuento incorrecto')
  }
  return {cows,hens,bad,moving,frozen,before,after:mem(),crossings:plants.length,trees:trees.length}
}
"""


def run(browser, path):
    data = {int(path.stem): path.read_bytes()}
    world = json.loads(gzip.decompress(next(iter(data.values()))))
    assert world["lab"]["flags"]["sinMagia"] and not world["paused"]
    page, errors = prepare(browser, data, PROBE + INSPECT, transform=expose, motion="no-preference")
    try:
        page.wait_for_function("window.bench?.samples.length>3")
        print("Aves en el radio de la faena de prueba", page.evaluate("inspectCare()"))
        row = page.evaluate("inspectFarm()")
        assert not errors, errors
        print(row)
        assert not row["bad"] and not row["crossings"]
        assert row["moving"] and row["frozen"]
        assert row["before"] == row["after"]
        for field, animal in (("cows", "vacas"), ("hens", "gallinas")):
            assert row[field] == sum(h.get("animals", {}).get(animal, 0) for h in world["homes"])
    finally:
        page.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("muestra", type=Path, help="Respuesta de /live nombrada como PASO.gz")
    parser.add_argument("--webkit", action="store_true")
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.webkit.launch() if args.webkit else chromium(pw, None)
        try:
            run(browser, args.muestra)
        finally:
            browser.close()
