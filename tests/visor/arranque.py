"""Medir pausas de apertura y de la primera entrada a pie sin tocar la partida.

Usar un /live local en gzip. La ventana medida empieza al leer el primer
estado, una vez cargados los módulos. El sondeo del servidor queda apagado.
"""
import argparse
import gzip
import json
from pathlib import Path
from statistics import median

import medir
from fluidez import local_clock

CLOCK = b"""<script>
window.startTest={frames:[], first:0, programs:0}
function onFrame(t){
 const m=window.startTest
 m.frames.push(t)
 if(!m.done)requestAnimationFrame(onFrame)
}
requestAnimationFrame(onFrame)
</script>"""

FIRST = b"""
 if(!startTest.first){
   startTest.first=performance.now()
   startTest.linked=renderer.info.programs.length-startTest.beforeDraw
   startTest.drawing=startTest.first-startTest.beforeTime
   startTest.buffer=[canvas.width,canvas.height]
   startTest.parallel=renderer.extensions.has('KHR_parallel_shader_compile')
 }
"""

CHANGE = """
async()=>{
 const m=window.startTest
 const next=()=>new Promise(requestAnimationFrame)
 const mode=document.getElementById('cameraMode')
 const initial=m.count()
 await next()
 m.change=performance.now()
 mode.value='walk'
 mode.dispatchEvent(new Event('change'))
 await new Promise(r=>setTimeout(r,650))
 await next()
 m.done=true
 m.programs=m.count()-initial
 delete m.count
 if(document.getElementById('foot').hidden)throw Error('No se activó la cámara a pie')
 if(document.getElementById('preparing'))throw Error('El aviso de carga sigue visible')
 return m
}
"""


def instrument(path, source):
    source = local_clock(path, source)
    if path == "campo.html":
        return source.replace(b'<html lang="es">', b'<html lang="es">' + CLOCK, 1)
    if path == "campo.js":
        begin = b"const boot=await startResponse.json()"
        draw = b" renderer.render(scene,camera)"
        if begin not in source or draw not in source:
            raise ValueError("Revisar puntos de medida del visor")
        source = source.replace(begin, begin + b"\nstartTest.start=performance.now()", 1)
        before = b"""
 if(!startTest.first){
   startTest.beforeDraw=renderer.info.programs.length
   startTest.beforeTime=performance.now()
 }
"""
        return source.replace(draw, before + draw + FIRST, 1)
    return source


def measure(browser, data, revision):
    probe = "\nstartTest.count=()=>renderer.info.programs.length\n"
    page, errors = medir.prepare(browser, data, probe, revision, transform=instrument, motion="no-preference")
    try:
        page.wait_for_function("window.startTest?.first>0 && window.startTest.count")
        page.wait_for_timeout(950)
        result = page.evaluate(CHANGE)
        assert not errors, errors[:2]
    finally:
        page.close()
    frames = result.pop("frames")

    def longest(begin, end):
        # Incluir el intervalo que contiene el comienzo de la tarea y el
        # primero que permite presentar la imagen al terminar de dibujar.
        return round(max(b-a for a, b in zip(frames, frames[1:]) if a < end and b > begin), 1)

    return dict(version=revision or "local", paralelo=result["parallel"], buffer=result["buffer"],
                hasta_dibujo_ms=round(result["first"]-result["start"], 1),
                primer_dibujo_ms=round(result["drawing"], 1),
                programas_al_dibujar=result["linked"],
                pausa_inicio_ms=longest(result["start"], result["first"]+100),
                pausa_a_pie_ms=longest(result["change"], frames[-1]),
                programas_extra=result["programs"])


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("corte", type=Path)
    cli.add_argument("--base", action="append", default=[], help="Revisión Git, se puede repetir")
    cli.add_argument("--rondas", type=int, default=3)
    cli.add_argument("--salida", type=Path)
    cli.add_argument("--webkit", action="store_true")
    args = cli.parse_args()
    if args.rondas < 1:
        cli.error("Debe haber al menos una ronda")
    raw = args.corte.read_bytes()
    tick = json.loads(gzip.decompress(raw))["tick"]
    measurements = []
    versions = [*args.base, None]
    with medir.sync_playwright() as pw:
        browser = pw.webkit.launch() if args.webkit else medir.chromium(pw, None)
        try:
            for turn in range(args.rondas):
                for revision in versions[::(-1 if turn % 2 else 1)]:
                    record = measure(browser, {tick: raw}, revision)
                    measurements.append(record)
                    print(record, flush=True)
        finally:
            browser.close()
        report = dict(tick=tick, navegador=browser.version, rondas=measurements)
    if args.salida:
        args.salida.write_text(json.dumps(report, ensure_ascii=False, indent=2))
    for version in versions:
        rows = [m for m in measurements if m["version"] == (version or "local")]
        print("Medianas", version or "local", {k: median(m[k] for m in rows) for k in
              ("hasta_dibujo_ms", "primer_dibujo_ms", "programas_al_dibujar", "pausa_inicio_ms",
               "pausa_a_pie_ms", "programas_extra")})


if __name__ == "__main__":
    main()
