"""Cuaderno local de fenología. Ejemplo desde la raíz del proyecto:

    python tests/visor/ciclos.py /ruta/corte.gz --salida /tmp/cultivos
    python tests/visor/ciclos.py /ruta/corte.gz --salida /tmp/dos --cultivos corn rice

No inicia el servidor. El corte se lee una vez. Playwright responde a las
lecturas de campo.html de forma local y rechaza las escrituras. Los escenarios
son datos sintéticos para comparar apariencias, no una predicción del motor.
"""
import argparse
import json
from pathlib import Path
from statistics import median
import subprocess

from playwright.sync_api import sync_playwright

from medir import PROBE, ROOT, chromium, prepare
from campo.agro import Agronomy

# Nombre, inclinación y distancia de la cámara de calle al centro de la
# parcela. Se mantienen durante todas las etapas de la especie.
CROPS = {
    "corn": ("Maíz", -.23, 2.2),
    "rice": ("Arroz", -.40, 2.07),
    "banana": ("Plátano", .04, 2.46),
    "yam": ("Ñame", -.26, 2.16),
    "beans": ("Fríjol", -.48, 2.07),
}

# Fijar el encuadre y usar la propia cámara de cada vista. El recorte central
# conserva la escala de proyección de la panorámica sin volver a hacer zoom.
VIEWS = {"pie": 0, "arriba": 5.25, "media": 18}
SHEETS = {"corn": "maiz", "rice": "arroz", "banana": "platano", "yam": "name", "beans": "frijol"}
CSS = """
main>section{width:1080px!important;height:720px!important}
main>section>*:not(canvas),aside,header{visibility:hidden!important}
#worldCanvas{visibility:visible!important;outline:none!important}
"""

PROBE_CROPS = """
window.cropTrial=async index=>{
 const {foliage}=await import('./plantas.js')
 const {phaseOf}=await import('./fenologia.js')
 const plot=fields.plots[index],original=state.plots[index]
 if(!plot||plot.buildings?.length||original.use==='potrero'||original.fenced)
   throw Error('Elige una parcela agrícola sin taller, corral ni cerca')
 const {x,y}=plot.center
 state={...state,paused:true,weather:{...state.weather,rain:0}}
 ambience.weather(state.weather,state.via)
 lighting(10.5,state.day)
 $('quality').value='2'
 $('quality').dispatchEvent(new Event('change',{bubbles:true}))
 $('names').checked=false
 $('crops').checked=true
 window.captureCrop=async ({sample,span,pitch,distance,frames})=>{
   const z={...original,...sample,waitingSeed:false,alert:false}
   const plots=state.plots.slice()
   plots[index]=z
   fields.update({...state,plots},-1)
   const target=[x,y,0],position=new T.Vector3(.21,-1,1.36).setLength(300)
   if(span)view.restore({mode:'plan',target,position:position.add(new T.Vector3(x,y,0)).toArray(),
                         zoom:32/span,yaw:0,pitch:0,fov:62})
   else view.restore({mode:'walk',target:[x+.12,y-distance,0],position:[0,0,0],
                      zoom:1,yaw:-.09,pitch,fov:59})
   renderer.shadowMap.needsUpdate=true
   for(let i=-4;i<frames;i++){
     if(i===0)bench.samples.length=0
     invalidate=true
     await new Promise(requestAnimationFrame)
   }
   const {level,field}=plot,phase=phaseOf(z)
   const scale=view.pixels(new T.Vector3(x,y,0))
   const n=field?.visible?(level===1?field.count:
     field.segments.reduce((a,g)=>frustum.intersectsBox(g.bounds)?a+g.count:a,0)):0
   if(!plot.active||state.plots[index]!==original||((phase>=0)!==(n>0)))
     throw Error('Encuadre o visibilidad inesperada para '+z.crop+' / '+z.stage)
   const triangles=n?foliage(z.crop,level,phase).index.count/3*n:0
   const {samples,camera}=bench.read()
   return {samples,camera,scale,level,n,triangles}
 }
 window.cropReady=()=>ambience.terrain.size===ambience.terrain.wanted||ambience.terrain.failed
}
"""


def scenarios(crop):
    # Agronomy calcula los días enteros, la etapa y la sequedad de cada
    # muestra independiente. Nunca se le entrega un dato de la partida.
    agro = Agronomy()
    for key, label, progress, water in (
        ("preparacion", "Preparación", 0, 62),
        ("brote", "Germinación", 10, 62),
        ("follaje", "Desarrollo", 35, 62),
        ("formacion", "Formación", 68, 62),
        ("madurez", "Maduración", 90, 62),
        ("lista", "Lista para cosecha", 100, 62),
        ("vacia", "Sin cultivo", 0, 62),
        ("humeda", "Suelo húmedo", 68, 95),
        ("seca", "Sequedad", 68, 16),
        ("plaga", "Plaga", 68, 62),
    ):
        z = {"crop": crop, "water": water}
        agro.plant(z, progress)
        z.update(prep=int(key == "preparacion"), pest=key == "plaga")
        if key == "vacia":
            z["cycle"] = 0
        agro.stage(z)
        yield key, label, z


def capture(browser, args):
    page, errors = prepare(browser, {0: args.muestra.read_bytes()}, PROBE + PROBE_CROPS,
                           revision=args.revision)
    result = {}
    try:
        page.wait_for_function("window.bench?.samples.length>2")
        page.add_style_tag(content=CSS)
        page.evaluate("index=>cropTrial(index)", args.parcela - 1)
        page.wait_for_function("cropReady()")
        canvas = page.locator("#worldCanvas")
        box = canvas.bounding_box()
        clip = dict(x=box["x"] + box["width"]/2 - 210,
                    y=box["y"] + box["height"]/2 - 140, width=420, height=280)
        for crop in dict.fromkeys(args.cultivos):
            name, pitch, distance = CROPS[crop]
            folder = args.salida / crop
            folder.mkdir(parents=True, exist_ok=True)
            result[crop] = {"name": name, "steps": {}}
            poses = {}
            for key, label, z in scenarios(crop):
                step = {"label": label, "stage": z["stage"], "water": z["water"],
                        "growth": round(z["growth"], 1), "views": {}}
                result[crop]["steps"][key] = step
                for view, span in VIEWS.items():
                    shot = page.evaluate("config=>captureCrop(config)", {
                        "sample": z, "span": span, "pitch": pitch, "distance": distance, "frames": args.muestras})
                    if errors:
                        raise AssertionError(errors)
                    pose = shot.pop("camera")
                    if any(abs(a-b) > 1e-5 for a, b in zip(pose, poses.setdefault(view, pose))):
                        raise AssertionError(f"Se movió la cámara en {crop} {key} {view}")
                    calls, triangles, _ = zip(*shot.pop("samples"))
                    shot.update(calls=int(median(calls)), scene=int(median(triangles)),
                                scale=round(shot["scale"], 1))
                    step["views"][view] = shot
                    target = folder / f"{key}-{view}.jpg"
                    if view == "media":
                        page.screenshot(path=target, clip=clip, scale="device", quality=94)
                    else:
                        canvas.screenshot(path=target, scale="css", quality=94)
                print(f"{name} · {label} · {step['growth']:g} %", flush=True)
    finally:
        page.context.close()
    if errors:
        raise AssertionError(errors)
    return result


def write_report(out, report):
    data = json.dumps(report, ensure_ascii=False)
    template = Path(__file__).with_suffix(".html").read_text(encoding="utf-8")
    page = template.replace("__CICLOS__", data.replace("<", "\\u003c"))
    (out / "medidas.json").write_text(data, encoding="utf-8")
    (out / "index.html").write_text(page.replace("__VISTA__", ""), encoding="utf-8")
    for crop in report["crops"]:
        sheet = page.replace("__VISTA__", f"{crop}/formacion/lamina")
        (out / f"{SHEETS[crop]}.html").write_text(sheet, encoding="utf-8")


def verify_report(browser, out, crops):
    page = browser.new_page(service_workers="block")
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    try:
        for crop, item in crops.items():
            page.goto((out / f"{SHEETS[crop]}.html").resolve().as_uri())
            page.wait_for_function(
                """n=>{const images=[...document.querySelectorAll('#sheet img')]
                       return images.length===n&&images.every(img=>img.naturalWidth>0)}""",
                arg=len(item["steps"]) * len(VIEWS))
        page.goto((out / "index.html").resolve().as_uri())
        page.locator("#photos button").first.click()
        page.keyboard.press("ArrowRight")
        page.wait_for_function("document.querySelector('#caption').textContent.includes('Maduración')")
    finally:
        page.context.close()
    if errors:
        raise AssertionError(errors)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("muestra", type=Path, help="Corte de lectura en formato JSON gzip")
    parser.add_argument("--salida", type=Path, required=True)
    parser.add_argument("--parcela", type=int, default=266, help="Número de la parcela desde 1")
    parser.add_argument("--cultivos", nargs="+", choices=CROPS, default=list(CROPS))
    parser.add_argument("--revision", help="Revisión de Git del visor. Por defecto usa el directorio actual.")
    parser.add_argument("--muestras", type=int, default=5, help="Cuadros para la mediana del coste")
    parser.add_argument("--webkit", action="store_true")
    args = parser.parse_args()
    if args.parcela < 1 or args.muestras < 1:
        parser.error("Parcela y muestras deben ser positivas")
    if args.revision:
        args.revision = subprocess.check_output(
            ["git", "rev-parse", "--verify", "--end-of-options", args.revision + "^{commit}"],
            cwd=ROOT, text=True).strip()
    with sync_playwright() as pw:
        browser = pw.webkit.launch() if args.webkit else chromium(pw, None)
        try:
            crops = capture(browser, args)
            write_report(args.salida, {"plot": args.parcela, "crops": crops})
            verify_report(browser, args.salida, crops)
        finally:
            browser.close()
    print(args.salida / "index.html")


if __name__ == "__main__":
    main()
