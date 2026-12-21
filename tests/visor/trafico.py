"""Reproduce el movimiento en Chromium y comprueba los cuerpos completos del transporte."""

import argparse
import gzip
import json
import os
from pathlib import Path
import subprocess
import tempfile

from playwright.sync_api import sync_playwright

from medir import ROOT, chromium, prepare, snapshots
from campo.lab import road_walls
from campo.transito import rescue_barriers

HERE = Path(__file__).resolve().parent


def streets(data):
    """Reutilizar una red hasta que cambie la geometría o la señalización."""
    home = Path(os.environ.get("BESA_HOME", ROOT / ".deps")).resolve()
    plans, sequence = {}, []
    for packet in data.values():
        w = json.loads(gzip.decompress(packet))
        fences = [i for i, z in enumerate(w["plots"]) if z["fenced"]]
        plan = json.dumps(dict(
            walls=road_walls(w, fences), barriers=rescue_barriers(w),
            half=w.get("town", {}).get("half", 0),
            modal=w["lab"]["flags"].get("redVial", False),
        ))
        sequence.append(plans.setdefault(plan, len(plans)))
    with tempfile.TemporaryDirectory() as tmp:
        cp = os.pathsep.join([str(home / "bin/besa.jar"), str(home / "lib/*"), tmp])
        files = [str(ROOT / "campo" / (name + ".java"))
                 for name in ["Live", "Paths", "Rescue", "Ebdi"]]
        subprocess.run(["javac", "-encoding", "UTF-8", "-cp", cp, "-d", tmp,
                        *files, HERE / "Calzadas.java"], check=True)
        raw = subprocess.check_output(["java", "-cp", cp, "Calzadas"],
                                      input=("[" + ",".join(plans) + "]").encode())
        return json.loads(raw), sequence


def inspection(path, body):
    # Exponer los volúmenes de la escena al ensayo solo en la página temporal.
    if path != "colisiones.js":
        return body
    marker = b"return {routes,"
    assert body.count(marker) == 1
    return body.replace(marker, b"""
 function inspect(x,y,includeParked){
   const out=new Set()
   for(let i=cell(x-2);i<=cell(x+2);i++)for(let j=cell(y-2);j<=cell(y+2);j++){
     for(const layer of includeParked?all:scenery){
       for(const s of layer.get(key(i,j))||[])if(layer!==fences||installed.has(s.index))out.add(s)
     }
   }
   return out
 }
 function parkedList(){return new Set([...parked.values()].flat())}
 return {inspect,parkedList,routes,""")


def run(browser, data, frames):
    assert data, "No hay muestras del campo"
    networks, sequence = streets(data)
    js = (HERE / "trafico.js").read_text()
    page, errors = prepare(browser, data, js, transform=inspection)
    try:
        page.wait_for_function("!!window.checkTraffic")
        result = page.evaluate("args=>checkTraffic(args)", dict(
            ticks=list(data), networks=networks, sequence=sequence, frames=frames,
        ))
        assert not errors, errors
        return result
    finally:
        page.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--muestras", type=Path, help="Directorio privado de respuestas numeradas de /live en gzip")
    parser.add_argument("--semilla", type=int, default=678)
    parser.add_argument("--cuadros", type=int, default=10, help="Cuadros entre dos respuestas en 450 ms")
    args = parser.parse_args()
    if args.cuadros < 1:
        parser.error("Se necesita al menos un cuadro por respuesta")
    if args.muestras:
        files = sorted(args.muestras.glob("*.gz"), key=lambda f: int(f.stem))
        data = {int(p.stem): p.read_bytes() for p in files}
    else:
        data = snapshots(args.semilla, 1440, 4, speed=24, viewer=True)
    with sync_playwright() as pw:
        browser = chromium(pw, None)
        result = run(browser, data, args.cuadros)
        browser.close()
    print(json.dumps(result, indent=2, ensure_ascii=False))
    if result["contactos"] or not result["posiciones"] or not all(result["posiciones"]):
        raise SystemExit("Revisar los contactos y el primer paso de cada caso")
