"""Pares comparables con la base de la segunda PR y las revisiones posteriores.

Recibe respuestas locales de /live en gzip. No necesita el servidor en ejecución.
Las imágenes pueden publicarse, pero las partidas quedan fuera de la salida.
"""
import argparse
import gzip
import hashlib
import json
from pathlib import Path

import medir
from fluidez import local_clock

BASE = "dd2c71f2754bf28d284aa31e2149ae884d0c57f1"
PROFESOR = "3bf107dbc8ef5be507b360d19149414cc9c28e34"

# Estratégica: centro x,y,z, zoom y dirección horizontal desde el centro.
# A pie: posición x,y,z y punto al que se dirige la mirada. Misma altura
# absoluta en ambos visores, independientemente del tamaño del visitante.
PLAN = {
    "vereda": (0, 0, .6, .21, .14, -.57),
    "pueblo": (0, -1, .12, .59, .12, -.79),
    "cancha": (-13, -16, .29, 3.65, .5, -.83),
    "socorro": (-4.85, -7.1, .32, 5.6, .58, -.75),
    "barrio": (-17, -2.72, .34, 2.6, .63, -1.25),
    "plaza": (0, -.32, .52, 1.44, .12, -.61),
    "jardin": (5, 3.14, .26, 6.5, .48, 1),
    "taxi": (15.45, 6.5, .34, 9, -.55, .61),
    "ganado": (-30.8, -2.8, .24, 8.4, 1.2, -1.53846),
    "gallinas": (-46.7, -12.9, .08, 12, .73, 1.03),
    "moto": (-40.5, 7.5, .31, 13, -.77, -1.84),
    "labores": (-41.8, -19.35, .22, 11.5, .61, -1.34),
    "trapiche": (35.5, 30, .32, 8.88, 1.56, -1.125),
    "quesera": (-20.5, 35.5, .32, 10, 1.49, -.90),
    "terreno": (-47.6, -14.5, .45, 2.2, .53, -1.12),
    "maiz-inicio": (-47.6, -47.6, .1, 8.5, .31, -1.21),
    "maiz-medio": (-30.8, -36.4, .32, 8.5, .31, -1.21),
    "maiz-alto": (8.4, -42, .39, 8.5, .31, -1.21),
    "platano": (-2.8, 36.4, .55, 6.8, .35, -1.34),
    "arroz": (42, -19.6, .28, 8.5, .35, -1.32),
    "name": (-53.2, -14, .38, 8.5, .35, -1.32),
    "frijol": (36.4, 36.4, .25, 9.4, .25, -1.45),
}
WALK = {
    "calle": (-14, -3.49, .57, -20, -3.5, .48),
    "bandera": (3.36, 6.66, .53, 3.37, 9.2, 2.43),
    "paso": (-14.7, -7.59, .56, -14.12, -6.56, .42),
    "tienda": (-17, -4.32, .57, -16.71, -2.77, .515),
    "mesa": (-6.24, 7.32, .74, -6.3, 9.42, .431),
    "fuente": (2.8, -1.38, .62, 0, 0, .47),
    "flores": (2.39, 4.56, .4175, 3.29, 4.03, .24),
    "jardineras": (4.07, 4.58, .4175, 3.29, 4.01, .283),
    "medico": (-4.88, -7.92, .52, -4, -7.5, .207),
    "cafe": (-7.66, -1.56, .55, -6.5, -.75, .47),
    "arboles": (-47.6, -16.5, .57, -47.6, -14.52, .68),
    "surco": (9, -44.32, .52, 8.4, -42.15, .29),
    "arroz-pie": (42.48, -21.94, .49, 42, -19.6, .26),
    "platano-pie": (-2.28, 34.11, .62, -2.8, 36.4, .65),
    "frijol-pie": (36.81, 34.31, .38, 36.4, 36.4, .18),
    "name-pie": (-52.73, -16.27, .47, -53.2, -14, .35),
    "bosque": (-55.75, -31.47, .58, -63, -28, 1.05),
    "brotes": (-47.31, -49.56, .26, -47.6, -48.06, .03),
    "molino": (17.41, 21.32, .57, 15.72, 22, .42),
    "horno": (-7.178, 8.17, .66, -7.91, 8.85, .514),
    "pan": (-6.809, 8.423, .65, -7.803, 8.53, .517),
    "vacas-pie": (-30.32, -4.32, .46, -30.8, -2.8, .28),
    "corral": (-31.91, -4.02, .4, -30.84, -2.65, .27),
    "gallinero": (-45.53, -11.95, .28, -46.7, -12.9, .09),
    "personas": (10.5, -1.44, .47, 9.25, -.17, .34),
    "cara": (8.9, -1.28, .47, 9.5, -.5, .43),
    "moto-pie": (-39.35, 6.2, .43, -40.5, 7.5, .32),
    "azadon": (-41.09, -20.81, .52, -41.85, -19.42, .28),
    "tierra": (-36.42, -9.68, .36, -36.48, -8.48, .31),
    "selva": (-54.9, -28.38, .57, -63, -25.62, 1.38),
    "espigas": (7.58, -44.12, .49, 8.82, -42.42, .38),
}
PROBE = """
let pin
const originalFrame=view.frame
view.frame=(...args)=>{
 const moved=originalFrame(...args)
 if(pin&&camera.isPerspectiveCamera){
   const [x,y,z,u,v,h]=pin
   controls.target.set(x,y,0)
   camera.position.set(x,y,z)
   camera.fov=60
   camera.near=.055
   camera.far=650
   camera.lookAt(u,v,h)
   camera.updateProjectionMatrix()
   camera.updateMatrixWorld()
   return true
 }
 return moved
}
window.framePhoto=({path,walk})=>{
 if(walk)pin=path
 else{
   const [x,y,z,zoom,a,b]=path
   controls.target.set(x,y,z)
   camera.position.set(a,b,1).setLength(300).add(controls.target)
   camera.zoom=zoom
   camera.updateProjectionMatrix()
   controls.update()
 }
 if(typeof invalidate!=='undefined')invalidate=true
}
window.photoMeta=()=>[canvas.width,canvas.height,...camera.matrixWorld.elements,...camera.projectionMatrix.elements]
"""


def capture(browser, data, name, revision, keys, directory):
    page, errors = medir.prepare(browser, data, PROBE, revision, transform=local_clock)
    page.set_default_timeout(12000)
    try:
        page.wait_for_function("!!window.framePhoto")
        page.add_style_tag(content="""
        main>section{width:1056px!important;height:660px!important}
        main>section>*:not(#worldCanvas):not(#sky){visibility:hidden!important}
        #worldCanvas{visibility:visible!important}
        """)
        page.wait_for_timeout(680)
        result = {}
        for walk, scenes in ((False, PLAN), (True, WALK)):
            todo = [k for k in keys if k in scenes]
            if walk and todo:
                page.select_option("#cameraMode", "walk", force=True)
                page.wait_for_timeout(320)
            for key in todo:
                page.evaluate("o=>framePhoto(o)", dict(path=scenes[key], walk=walk))
                page.wait_for_timeout(460)
                screen = page.locator("#worldCanvas")
                rect = screen.bounding_box()
                assert (rect["width"], rect["height"]) == (1056, 660), rect
                page.screenshot(path=directory/f"{key}-{name}.jpg", type="jpeg", quality=89,
                                clip=rect, scale="css")
                result[key] = page.evaluate("photoMeta()")
                assert not errors, errors[:2]
                print(name, key, result[key][:2], flush=True)
        return result
    except Exception:
        if errors:
            print(errors[:3])
        raise
    finally:
        page.close()


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("corte", type=Path)
    cli.add_argument("--salida", type=Path, required=True)
    cli.add_argument("--escenas", nargs="+", choices=[*PLAN, *WALK], required=True)
    cli.add_argument("--profesor", action="store_true", help="Añadir una columna para la revisión posterior 3bf107d")
    args = cli.parse_args()
    raw = gzip.decompress(args.corte.read_bytes())
    state = json.loads(raw)
    state["paused"] = True
    data = {state["tick"]: gzip.compress(json.dumps(state).encode(), compresslevel=1)}
    args.salida.mkdir(parents=True, exist_ok=True)
    versions = {"antes": BASE, "despues": None}
    if args.profesor:
        versions["profesor"] = PROFESOR
    print(state["day"], state["minute"], state["tick"], hashlib.sha256(raw).hexdigest())
    with medir.sync_playwright() as pw:
        browser = medir.chromium(pw, None)
        try:
            first = None
            for name, rev in versions.items():
                values = capture(browser, data, name, rev, args.escenas, args.salida)
                if first is None:
                    first = values
                for key, pos in values.items():
                    error = max(abs(a-b) for a, b in zip(pos, first[key], strict=True))
                    assert error < 1e-5, (key, "Proyecciones distintas", error)
        finally:
            browser.close()


if __name__ == "__main__":
    main()
