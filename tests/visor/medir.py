"""Comparación local de dibujo con una sola escena. Ejecutar desde la raíz."""

import argparse
import json
import gzip
import statistics
import subprocess
import sys
import tempfile
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from campo.live import World
from campo.history import History
from deploy import application

# Se inyecta solo en la página temporal de prueba, al terminar campo.js.
PROBE = """
const render = renderer.render.bind(renderer)
const samples = []
renderer.render = (...args) => {
  const t=performance.now()
  render(...args)
  const {calls,triangles}=renderer.info.render
  samples.push([calls,triangles,performance.now()-t])
}
window.bench={
  samples,
  // Fijar la vista inicial a la del original. Las demás se abren con los
  // mismos controles del visor y se comprueba la proyección en cada una.
  overview(){
    controls.target.set(0,0,0)
    camera.position.set(0,-.52,1).setLength(300)
    camera.zoom=32/(boot.town.half*2.45)
    camera.updateProjectionMatrix()
    controls.update()
  },
  read(){
    return {samples,scale:view.pixels(),width:canvas.width,height:canvas.height,
      camera:[...camera.position.toArray(),...camera.quaternion.toArray(),camera.zoom],
      geometries:renderer.info.memory.geometries}
  }
}
"""


def snapshots(seed, steps, interval, *, speed=8, viewer=False):
    responses = {}
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / "prueba.json"
        w = World(path, population=50, regional=True, expand=True, realism=True, seed=seed)
        try:
            w.history = History(path.with_name("history.sqlite"))
            w.history.save(w.state, "inicio", w.state)
            w.state["speed"] = speed
            headers = {"Accept-Encoding": "gzip"}
            if viewer:
                headers["X-Matuya-Visor"] = "campo-v1"
            client = application(w, None).test_client()
            for tick in range(1, steps + 1):
                w.advance()
                if tick % interval == 0:
                    response = client.get("/live", headers=headers)
                    assert response.status_code == 200 and not w.error
                    assert response.headers["Content-Encoding"] == "gzip"
                    responses[tick] = response.data
            return responses
        finally:
            w.close()


def prepare(browser, data, probe, revision=None, *, touch=False, transform=None, motion="reduce"):
    state = gzip.decompress(next(iter(data.values())))
    errors = []
    page = browser.new_page(
        viewport={"width": 1440, "height": 900},
        reduced_motion=motion,
        device_scale_factor=2,
        has_touch=touch,
        service_workers="block",
    )
    page.on("pageerror", lambda e: errors.append(str(e)))
    # El compilador de WebGL puede descartar partes de una figura sin
    # levantar una excepción de JavaScript en la página.
    page.on("console", lambda m: errors.append(m.text[:800]) if
            m.type == "error" and ("Shader Error" in m.text or "WebGLProgram" in m.text) else None)

    def local(route):
        request = route.request
        parsed = urlsplit(request.url)
        if request.url.startswith("blob:http://127.0.0.1/"):
            # URL local en memoria del mismo documento (trabajador de Basis
            # o imagen incrustada en GLB). WebKit sí la pasa por el interceptor.
            return route.continue_()
        path = parsed.path.lstrip("/")
        if request.method != "GET" or parsed.hostname != "127.0.0.1" or ".." in Path(path).parts:
            errors.append(request.url)
            return route.abort()
        if path == "live":
            headers = {"X-Matuya-Version": "local"}
            if request.headers.get("x-matuya-version") == "local":
                return route.fulfill(status=204, headers=headers)
            return route.fulfill(body=state, headers=headers, content_type="application/json")
        if path.startswith("paso/"):
            return route.fulfill(body=data[int(path[5:])], content_type="application/gzip")
        # El servidor privado de las pruebas no habilita cuentas ni monitor.
        if path in ("metrics", "sesion"):
            return route.fulfill(status=404)
        if revision:
            result = subprocess.run(["git", "show", f"{revision}:web/{path}"], cwd=ROOT, capture_output=True)
            if result.returncode:
                return route.fulfill(status=404)
            body = result.stdout
        else:
            target = ROOT / "web" / path
            if not target.is_file():
                return route.fulfill(status=404)
            body = target.read_bytes()
        if transform:
            body = transform(path, body)
        if path == "campo.js":
            body += probe.encode()
        types = {".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json"}
        binary = {".ktx2": "image/ktx2", ".glb": "model/gltf-binary", ".webp": "image/webp",
                  ".jpg": "image/jpeg", ".png": "image/png", ".bin": "application/octet-stream",
                  ".wasm": "application/wasm", ".svg": "image/svg+xml"}
        ext = Path(path).suffix
        mime = binary[ext] if ext in binary else types[ext] + "; charset=utf-8"
        return route.fulfill(body=body, content_type=mime)

    # Playwright resuelve todas las peticiones desde archivos locales en memoria.
    page.route("**/*", local)
    page.goto("http://127.0.0.1/campo.html")
    return page, errors


def run(browser, data, revision=None):
    page, errors = prepare(browser, data, PROBE, revision)
    page.wait_for_function("window.bench?.samples.length>2")
    page.add_style_tag(content="main>section{width:1125px!important;height:833px!important}")
    page.wait_for_timeout(300)
    page.evaluate("bench.overview()")
    readings = {}
    for name in ["global", "town", "field", "plaza", "walk"]:
        if name == "walk":
            page.select_option("#cameraMode", name)
        elif name != "global":
            page.select_option("#destinations", name)
        page.wait_for_timeout(950)
        page.evaluate("bench.samples.length=0")
        page.wait_for_function("bench.samples.length>=40", polling=100)
        row = page.evaluate("bench.read()")
        calls, triangles, times = zip(*row.pop("samples"))
        row.update(
            llamadas=int(statistics.median(calls)),
            triangulos=int(statistics.median(triangles)),
            envio_ms=round(statistics.median(times), 3),
        )
        readings[name] = row
    page.close()
    assert not errors, errors
    return readings


def chromium(pw, channel):
    flags = ["--enable-gpu"]
    if sys.platform == "darwin":
        flags.append("--use-angle=metal")
    return pw.chromium.launch(channel=channel or "chromium", args=flags)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", help="Referencia Git local para la comparación")
    parser.add_argument("--canal", help="Canal de Chromium instalado, por ejemplo chrome")
    args = parser.parse_args()
    state = snapshots(381, 80, 80)
    with sync_playwright() as pw:
        browser = chromium(pw, args.canal)
        results = {}
        if args.base:
            revision = subprocess.check_output(
                ["git", "rev-parse", "--verify", "--end-of-options", args.base + "^{commit}"],
                text=True, cwd=ROOT,
            ).strip()
            results["original"] = run(browser, state, revision)
        results["visor"] = run(browser, state)
        browser.close()
    for name, row in results["visor"].items():
        if args.base:
            before = results["original"][name]
            assert (row["width"], row["height"]) == (before["width"], before["height"]), name
            # La altura del ojo, el punto de llegada y el ángulo de A pie
            # cambiaron con la escala. Se compara la misma opción de interfaz
            # y se conservan ambas poses en la salida, sin equiparar los planos.
            if name == "walk":
                assert all(abs(x-y) < 1e-6 for x, y in zip(row["camera"][3:], before["camera"][3:])), name
                continue
            assert all(abs(x-y) < 1e-6 for x, y in zip(row["camera"], before["camera"])), name
            assert abs(row["scale"]-before["scale"]) < .001, name
    print(json.dumps(results, indent=2))


if __name__ == "__main__":
    main()
