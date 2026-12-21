"""Cadencia y coste GPU en el campo. Solo consulta un corte local en memoria."""
import argparse
import gzip
import json
from pathlib import Path
from statistics import mean, median
import subprocess

from playwright.sync_api import sync_playwright

import medir
from fluidez import percentile

# No bloquear el controlador para leer una consulta pendiente. Si el navegador
# no admite cronómetros GPU, se recoge la misma serie de tiempos de dibujo.
PROBE = medir.PROBE + """
const gl=renderer.getContext(), ext=gl.getExtension('EXT_disjoint_timer_query_webgl2')
const renderField=renderer.render.bind(renderer)
let series
renderer.render=(...args)=>{
 if(!series)return renderField(...args)
 const {times,jobs,gpu,frames,finish}=series
 times.push(performance.now())
 let q
 if(ext&&times.length%6===1){
   q=gl.createQuery()
   gl.beginQuery(ext.TIME_ELAPSED_EXT,q)
 }
 renderField(...args)
 if(q){gl.endQuery(ext.TIME_ELAPSED_EXT);jobs.push(q)}
 if(ext&&gl.getParameter(ext.GPU_DISJOINT_EXT)){
   for(const job of jobs)gl.deleteQuery(job)
   jobs.length=0
 }
 while(jobs.length&&gl.getQueryParameter(jobs[0],gl.QUERY_RESULT_AVAILABLE)){
   const job=jobs.shift()
   gpu.push(gl.getQueryParameter(job,gl.QUERY_RESULT)/1e6)
   gl.deleteQuery(job)
 }
 if(times.length>frames){
   for(const job of jobs)gl.deleteQuery(job)
   finish({...bench.read(),pose:view.snapshot(),gpu,times})
   series=null
 }
}
window.timeField=async ([x,y,span,pitch,yaw,fov,frames])=>{
 if(span){
   const position=new T.Vector3(x,y,0).add(new T.Vector3(.43,-1,.62).setLength(300)).toArray()
   view.restore({mode:'plan',target:[x,y,0],position,zoom:32/span,yaw:0,pitch:0,fov:62})
 }else{
   view.restore({mode:'walk',target:[x,y,0],position:[x,y,.5],zoom:1,yaw,pitch,fov})
 }
 invalidate=true
 await new Promise(r=>setTimeout(r,650))
 bench.samples.length=0
 return new Promise((finish,fail)=>{
   series={times:[],jobs:[],gpu:[],frames,finish}
   setTimeout(()=>{if(series?.finish===finish)fail(Error('Medición interrumpida'))},frames*250)
 })
}
"""


def sites(w):
    result = {"general": [0, 0, 134, 0, 0, 62], "campo": [-44, -18, 31, 0, 0, 62]}
    for crop, setback, pitch in [("rice", 2.2, -.2), ("banana", 2.13, .01), ("corn", 2.2, -.04)]:
        plots = [z for z in w["plots"] if z["crop"] == crop and z["growth"] > 0
                 and not z.get("prep") and not z.get("waitingSeed")]
        if plots:
            z = max(plots, key=lambda p: min(98, p["growth"]))
            result[crop] = [z["x"], z["y"] - setback, 0, pitch, 0, 65]
    for h in w.get("homes", []):
        animals = h.get("animals", {})
        if animals.get("vacas") and h.get("pasture") is not None:
            p = w["plots"][h["pasture"]]
            result.setdefault("vacas", [p["x"], p["y"] - 2.1, 0, -.2, 0, 65])
        if animals.get("gallinas"):
            result.setdefault("gallinas", [h["x"] + .9, h["y"] + 2.11, 0, -.45, 3.14, 51])
    return result


def measure(browser, data, revision, locations, frames):
    page, errors = medir.prepare(browser, data, PROBE, revision, motion="no-preference")
    out = {}
    try:
        page.wait_for_function("window.bench?.samples.length>5")
        page.add_style_tag(content="main>section{width:1125px!important;height:833px!important}")
        page.wait_for_timeout(1600)
        for name, pose in locations.items():
            row = page.evaluate("timeField", [*pose, frames])
            times = row.pop("times")
            calls, triangles, cpu = zip(*row.pop("samples"))
            gpu = row.pop("gpu")
            dt = [b - a for a, b in zip(times, times[1:])]
            out[name] = dict(row, fps=round(1000 / mean(dt), 2), p50_ms=percentile(dt, .50),
                             p95_ms=percentile(dt, .95), p99_ms=percentile(dt, .99),
                             mayores_50ms=sum(v > 50 for v in dt), llamadas=median(calls),
                             triangulos=median(triangles), envio_ms=median(cpu),
                             muestras_gpu=len(gpu), gpu_ms=round(median(gpu), 3) if gpu else None)
        assert not errors, errors
        return out
    finally:
        page.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("muestra", type=Path)
    parser.add_argument("--base", help="Referencia local de Git")
    parser.add_argument("--cuadros", type=int, default=150)
    parser.add_argument("--vueltas", type=int, default=3)
    args = parser.parse_args()
    if args.cuadros < 10 or args.vueltas < 1:
        parser.error("Se necesitan al menos diez cuadros y una vuelta")
    raw = args.muestra.read_bytes()
    w = json.loads(gzip.decompress(raw))
    if w.get("paused") or w.get("error"):
        parser.error("Usa un corte en marcha")
    versions = [None]
    if args.base:
        tag = subprocess.check_output(["git", "rev-parse", "--verify", "--end-of-options",
                                       args.base + "^{commit}"], text=True, cwd=medir.ROOT)
        versions.insert(0, tag.strip())
    with sync_playwright() as pw:
        browser = medir.chromium(pw, None)
        try:
            for i in range(args.vueltas):
                for revision in versions:
                    samples = measure(browser, {0: raw}, revision, sites(w), args.cuadros)
                    print(json.dumps(dict(vuelta=i + 1, version=revision or "local", navegador=browser.version,
                                          cuadros=args.cuadros, escenas=samples)), flush=True)
                versions.reverse()
        finally:
            browser.close()


if __name__ == "__main__":
    main()
