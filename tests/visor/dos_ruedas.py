"""Ciclos a escala. Pruebas de las mallas y comparativa opcional sobre un corte.

Usa el interceptor local de medir.py. Las cámaras de comparación corresponden
al corte 1460117. Los dos asientos del viaje de mototaxi se prueban en memoria.
"""
import argparse
import json
from pathlib import Path

from medir import PROBE, chromium, prepare, snapshots, sync_playwright

HERE = Path(__file__).resolve().parent
CAMERAS = {
    # Caso, dirección respecto al vehículo, distancia, inclinación, hora, agachado
    "moto": ["C299", -1.18, .717, -.116, 12, True],
    "bici": ["C156", 1.23, .712, -.17, 12, True],
    "moto-reves": ["C299", 1.7, .802, -.107, 12, True],
    "bici-reves": ["C124", -1.82, .62, -.13, 12, True],
    "moto-uso": ["C170", -1.19, .912, -.21, 10, False],
    "bici-uso": ["C244", 1.27, .865, -.21, 10, False],
    "moto-noche": ["C170", .49, .93, -.26, 21, False],
    "bici-noche": ["C244", -.71, .87, -.25, 21, False],
    "moto-pie": ["C299", .83, .683, -.4, 17, False],
    "bici-pie": ["C124", -1.21, .646, -.46, 17, False],
    "moto-aparcada-noche": ["C299", -.78, .692, -.09, 21, True],
    "bici-aparcada-noche": ["C156", -.79, .658, -.12, 21, True],
    "taxi": ["taxi", -1.29, 1.32, -.178, 12, False],
    "taxi-reves": ["taxi", 1.82, 1.27, -.153, 12, False],
    "taxi-noche": ["taxi", -.68, 1.29, -.163, 21, False],
    "taxi-salida": ["taxi", 2.53, 1.28, -.174, 18, False],
}

CAMERA = """
window.cycleTrial=async()=>{
 const {vehiculo}=await import('./movilidad.js')
 const {taxi,disposeTaxi}=await import('./mototaxi.js')
 function cost(g){
   let pieces=0,triangles=0
   const shapes=new Set()
   g.traverseVisible(o=>{
     if(!o.isMesh)return
     const n=o.isInstancedMesh?o.count:1
     pieces+=n
     triangles+=n*o.geometry.index.count/3
     shapes.add(o.geometry)
   })
   return {pieces,triangles,shapes:shapes.size}
 }
 const vehicle=taxi([])
 vehicle.userData.distance(99)
 const models={taxi:cost(vehicle),bike:cost(vehiculo('Bicicleta')),moto:cost(vehiculo('Moto'))}
 disposeTaxi(vehicle)
 state={...state,paused:true,weather:{...state.weather,rain:0}}
 ambience.weather(state.weather,state.via)
 $('quality').value='2'
 $('quality').dispatchEvent(new Event('change',{bubbles:true}))
 $('names').checked=false
 window.cycleCamera=async ([id,angle,d,pitch,hour,crouched])=>{
   const actor=Array.from(agents.values()).find(o=>o.person.uid===id&&o.person.riding)
   const parked=state.traffic.parked.findIndex(p=>p.uid===id)
   const places=parkingCheck()
   // La revisión anterior solo conservaba el índice de la fila.
   const stop=places.find(p=>p.uid===id)??(places.length===state.traffic.parked.length?places[parked]:null)
   let center=actor?{...actor.root.position,angle:actor.root.rotation.z}:stop
   if(id==='taxi'){
     // Caso de ensayo en la vía norte. Los dos identificadores se
     // resuelven por el flujo habitual de transito.js.
     const trip={kind:'Mototaxi',driver:'C2',passengers:['C4'],x:-3.75,y:6.5,start:0,end:1}
     trucks.update({...state,traffic:{...state.traffic,cars:[trip]}})
     trucks.frame(0,performance.now())
     center={...trip,angle:Math.PI/2}
   }
   if(!center)throw Error('El corte carece del caso '+id)
   $('actors').checked=!!actor
   lighting(hour,state.day)
   const yaw=angle-center.angle
   const target=[center.x-Math.sin(yaw)*d,center.y-Math.cos(yaw)*d,0]
   view.restore({...view.snapshot(),mode:'walk',target,yaw,pitch,fov:48,crouched})
   renderer.shadowMap.needsUpdate=true
   for(let i=0;i<9;i++){
     if(i===6)bench.samples.length=0
     invalidate=true
     await new Promise(requestAnimationFrame)
   }
   const {samples,width,height,camera}=bench.read()
   const [calls,triangles]=samples.at(-1)
   return {camera,width,height,calls,triangles}
 }
 return models
}
"""


def inspection(path, body):
    if path == "carga.js":
        marker = b"roads=transit(scene,physics,floor)"
        assert body.count(marker) == 1
        return body.replace(marker, marker + b";window.parkingCheck=()=>roads.standing")
    return body


def run(browser, data, output, revision=None):
    page, errors = prepare(browser, data, PROBE + CAMERA, revision, transform=inspection)
    try:
        page.wait_for_function("!!window.cycleTrial&&bench.samples.length>=2")
        page.add_style_tag(content="main>section{width:1040px!important;height:688px!important}"
                          "main>section>*:not(canvas),aside,header{visibility:hidden!important}")
        page.wait_for_timeout(450)
        result = {"models": page.evaluate("cycleTrial()"), "scenes": {}}
        if not revision:
            def fixture(route):
                name = route.request.url.rsplit("/", 1)[1]
                body = (HERE / name).read_text(encoding="utf-8")
                route.fulfill(body=body.replace("../../web/", "../"), content_type="text/javascript")

            for name in ("dos-ruedas.js", "mototaxi.js", "contactos.js"):
                page.route("http://127.0.0.1/check/" + name, fixture)
            result["cycles"] = page.evaluate("async()=> (await import('/check/dos-ruedas.js')).twoWheels()")
            result["taxi"] = page.evaluate("async()=> (await import('/check/mototaxi.js')).taxiTest()")
        if output:
            target = output / ("antes" if revision else "despues")
            target.mkdir(parents=True, exist_ok=True)
            for name, pose in CAMERAS.items():
                result["scenes"][name] = page.evaluate("p=>cycleCamera(p)", pose)
                page.locator("#worldCanvas").screenshot(path=target / (name + ".jpg"), quality=96, scale="css")
        assert not errors, errors
        return result
    finally:
        page.close()


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--corte", type=Path)
    cli.add_argument("--comparar", help="Referencia Git local")
    cli.add_argument("--imagenes", type=Path, help="Directorio privado para las cámaras del corte 1460117")
    cli.add_argument("--webkit", action="store_true")
    args = cli.parse_args()
    if args.imagenes and not args.corte:
        cli.error("Las cámaras de comparación necesitan el corte 1460117")
    data = {0: args.corte.read_bytes()} if args.corte else snapshots(417, 1, 1)
    with sync_playwright() as pw:
        browser = pw.webkit.launch() if args.webkit else chromium(pw, None)
        try:
            current = run(browser, data, args.imagenes)
            report = {"browser": browser.version, "actual": current}
            if args.comparar:
                before = run(browser, data, args.imagenes, args.comparar)
                report["original"] = before
                for name, scene in current["scenes"].items():
                    old = before["scenes"][name]
                    assert (scene["width"], scene["height"]) == (old["width"], old["height"]), name
                    assert all(abs(a - b) < 1e-6 for a, b in zip(scene["camera"], old["camera"])), name
            print(json.dumps(report, ensure_ascii=False, indent=2))
        finally:
            browser.close()
