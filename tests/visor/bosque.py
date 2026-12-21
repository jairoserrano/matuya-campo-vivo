"""Comprobar campo.html sin red y comparar un corte local en ambos navegadores.

python tests/visor/bosque.py /ruta/1460100.gz --base a361a60 --salida /tmp/bosque
"""
import argparse
from html import escape
import json
from pathlib import Path
from statistics import median
import subprocess

from playwright.sync_api import sync_playwright

from ciclos import CSS
from medir import PROBE, ROOT, chromium, prepare

# Centro, amplitud del plano y vector de cámara. Con amplitud cero se
# recorren las mismas coordenadas a pie con orientación, inclinación y FOV.
SHOTS = {
    "orilla": ("La orilla desde el camino", [52, -57, 0, 2.18, -.12, 64]),
    "agua": ("El borde del agua desde arriba", [42, -58, 7, -.2, -.67, 1.8]),
    "palma": ("Frondas y corteza a pie", [57.2, 29.9, 0, 1.71, .67, 59]),
    "dosel": ("Copas y claros desde arriba", [58.6, 29.6, 8, .33, -.4, 1.18]),
    "tala": ("Zona de tala a pie", [56.58, 29.31, 0, .57, -.45, 57]),
    "acceso": ("Salida al oeste", [-55, 0, 0, -1.57, .076, 61]),
    "norte": ("El lindero norte a pie", [-32, 55, 0, .08, .13, 59]),
    "linde": ("Sotobosque junto al claro", [55, 28, 0, 1.57, .18, 64]),
    "calle": ("Arbolado entre viviendas", [-21, 1, 0, 2.65, .13, 62]),
    "mapa": ("Transición de las parcelas al monte", [-45, -51, 30, .3, -1, 1.3]),
    "global": ("Vista completa", [0, 0, 134, .21, -1, 1.47]),
}
EXTRA = """
window.captureForest=()=>{
 $('quality').value='2'
 $('quality').dispatchEvent(new Event('change',{bubbles:true}))
 $('names').checked=false
 state={...state,paused:true}
 const {trees,lots,streets,ground}=grid.land
 const extent=ground.geometry.parameters.width/2
 if(extent!==62)throw Error('Los encuadres de referencia requieren un campo de 124 unidades de ancho')
 const rows={}
 scene.traverse(o=>{
   if(!o.userData.forest)return
   // En la revisión de referencia solo se identificaba la madera cortada.
   const name=o.name||(o.geometry.type==='CylinderGeometry'?'Fustes':
     o.geometry.index.count===48*3?'Frondas':'Dosel')
   if(!['Fustes','Estípites','Frondas','Dosel','Tala y secado'].includes(name))return
   const pose=new T.Matrix4(),p=new T.Vector3(),s=new T.Vector3()
   const values=[]
   for(let i=0;i<o.count;i++){
     o.getMatrixAt(i,pose)
     p.setFromMatrixPosition(pose)
     s.setFromMatrixScale(pose)
     if(name==='Dosel')values.push(p.toArray())
     else if(name==='Fustes'||name==='Estípites'){
       const inner=Math.max(Math.abs(p.x),Math.abs(p.y))<=extent
       values.push([p.x,p.y,s.x,inner?p.z:0,inner?s.y:0,p.z+s.y/2])
     }else if(name==='Tala y secado'||name==='Frondas')values.push(pose.toArray())
   }
   rows[name]=values
 })
 return {trees,lots,streets,rows}
}
window.forestShot=async ([x,y,span,a,b,c])=>{
 if(span){
   const position=new T.Vector3(x,y,0).add(new T.Vector3(a,b,c).setLength(300)).toArray()
   view.restore({mode:'plan',target:[x,y,0],position,zoom:32/span,yaw:0,pitch:0,fov:62})
 }else view.restore({mode:'walk',target:[x,y,0],position:[x,y,.5],zoom:1,yaw:a,pitch:b,fov:c})
 for(let i=0;i<9;i++){
   if(i===5)bench.samples.length=0
   invalidate=true
   await new Promise(requestAnimationFrame)
 }
 return {pose:view.snapshot(),samples:bench.samples}
}
"""


def shots(browser, data, revision, output, tag):
    page, errors = prepare(browser, data, PROBE + EXTRA, revision=revision)
    try:
        page.wait_for_function("window.bench?.samples.length>1")
        page.add_style_tag(content=CSS)
        page.wait_for_timeout(400)
        inventory = page.evaluate("captureForest()")
        rows = inventory["rows"]
        rows["Fustes"] = sorted(rows["Fustes"] + rows.pop("Estípites", []))
        report = {}
        for key, (_, coords) in SHOTS.items():
            view = page.evaluate("forestShot", coords)
            calls, triangles, *_ = zip(*view["samples"])
            page.locator("#worldCanvas").screenshot(
                path=output / f"{tag}-{key}.jpg", quality=94, scale="css")
            report[key] = dict(calls=median(calls), triangles=median(triangles), pose=view["pose"])
        assert not errors, errors
        return inventory, report
    finally:
        page.context.close()


def same_map(before, after):
    for name in ("trees", "lots", "streets"):
        assert before[name] == after[name], name
    for name in ("Tala y secado", "Dosel", "Frondas"):
        assert before["rows"].get(name, []) == after["rows"].get(name, []), name
    # Los apoyos de las laderas externas siguen la malla visible. Verificar
    # diámetro y centro exactos en el interior y altura de unión con la copa.
    for a, b in zip(before["rows"]["Fustes"], after["rows"]["Fustes"], strict=True):
        assert a[:-1] == b[:-1] and abs(a[-1] - b[-1]) < 1e-5, (a, b)


def album(path, versions, sizes):
    panels = []
    for browser in ("chromium", "webkit"):
        panels.append(f'<h2 id="{browser}">{browser.capitalize() if browser == "chromium" else "WebKit"}</h2>')
        for key, (caption, _) in SHOTS.items():
            panels.append(f"<h3>{caption}</h3><div>")
            for label in versions:
                count = sizes[f"{browser}-{label}"][key]
                photo = f"{browser}-{label}-{key}.jpg"
                panels.append(f'<figure><a href="{photo}"><img src="{photo}" loading="lazy" '
                              f'width="1080" height="720" alt="{caption} · {label}"></a>'
                              f'<figcaption>{label.capitalize()} · {count["calls"]} llamadas · '
                              f'{count["triangles"]:.0f} triángulos</figcaption></figure>')
            panels.append("</div>")
    version = f'Base {escape(versions["base"][:8])} frente a la copia local.' if "base" in versions else ""
    path.write_text(f"""<!doctype html><html lang="es"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Bosque y ribera · Matuya</title>
<style>
body{{background:#f9f8ee;color:#143933;font:16px system-ui;max-width:1680px;margin:auto;padding:2vw}}
h1,h2{{font-family:Georgia,serif;font-size:clamp(2em,4vw,3.6em);margin-bottom:.3em}}
h2{{border-top:1px solid #bbc5b2;padding-top:.55em;font-size:2em}}h3{{margin:1.55em 0 .65em}}
p{{line-height:1.6;max-width:76ch}}a{{color:#156147;font-weight:700}}
div{{display:flex;gap:1rem;flex-wrap:wrap}}figure{{margin:0;flex:1 1 420px}}
img{{width:100%;height:auto;border-radius:.4rem}}figcaption{{margin-top:.25em}}
</style>
<h1>Bosque y ribera de Matuya</h1>
<p>{version} Prueba controlada con un mismo corte local y encuadres fijos. Se congela la animación
en el navegador y se ocultan los rótulos. Las cifras indican envíos de dibujo por fotograma.
Abre una imagen para verla a tamaño completo.</p>
<a href="#chromium">Chromium</a> · <a href="#webkit">WebKit</a>
{''.join(panels)}</html>""", encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("corte", type=Path, help="Corte de lectura local en gzip de un mundo de 124 unidades")
    parser.add_argument("--base", help="Revisión Git de comparación")
    parser.add_argument("--salida", type=Path, required=True)
    args = parser.parse_args()
    versions = {}
    if args.base:
        versions["base"] = subprocess.check_output(
            ["git", "rev-parse", "--verify", "--end-of-options", args.base + "^{commit}"],
            cwd=ROOT, text=True).strip()
    versions["local"] = None
    data = {0: args.corte.read_bytes()}
    output = args.salida
    output.mkdir(parents=True, exist_ok=True)
    sizes = {}
    with sync_playwright() as pw:
        for name in ("chromium", "webkit"):
            browser = chromium(pw, None) if name == "chromium" else pw.webkit.launch()
            previous = None
            try:
                for label, revision in versions.items():
                    tag = f"{name}-{label}"
                    current, report = shots(browser, data, revision, output, tag)
                    if previous:
                        same_map(previous, current)
                        for key, entry in report.items():
                            assert entry["pose"] == sizes[f"{name}-base"][key]["pose"], key
                    previous = current
                    sizes[tag] = report
                    rows = current["rows"]
                    print(tag, len(current["trees"]), "árboles urbanos", len(rows["Fustes"]), "fustes",
                          len(current["lots"]), "lotes", len(rows.get("Tala y secado", [])), "piezas de tala",
                          flush=True)
            finally:
                browser.close()
    (output / "escenas.json").write_text(json.dumps(sizes, indent=2), encoding="utf-8")
    album(output / "index.html", versions, sizes)


if __name__ == "__main__":
    main()
