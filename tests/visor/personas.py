"""GLB local, identidad, degradación segura y presupuesto de las figuras en WebGL."""

import argparse
import gzip
import hashlib
import json
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
ASSET = "web/assets/personas/rostros.glb"
HTML = """<!doctype html><meta charset="utf-8"><canvas></canvas>
<script type="importmap">{"imports":{"three":"/web/vendor/three.js"}}</script>
<script type="module" src="/tests/visor/personas.js"></script>"""


def check_asset():
    catalog = json.loads((ROOT / "web/assets/personas/catalogo.json").read_text())
    entry, = catalog["assets"]
    assert catalog["version"] == 1 and entry["license"] == "CC0-1.0"
    assert entry["id"] == "personas/rostros" and "web/" + entry["path"] == ASSET
    data = (ROOT / ASSET).read_bytes()
    assert hashlib.sha256(data).hexdigest() == entry["sha256"]
    assert data[:4] == b"glTF" and len(data) == entry["bytes"] < 400_000
    gltf = json.loads(data[20:20 + int.from_bytes(data[12:16], "little")])
    assert all("uri" not in asset for k in ("buffers", "images") for asset in gltf.get(k, []))
    assert [a["mesh"] for a in entry["lod"]] == [a["name"] for a in gltf["meshes"]]
    for info, mesh in zip(entry["lod"], gltf["meshes"]):
        primitive, = mesh["primitives"]
        assert gltf["accessors"][primitive["indices"]]["count"] == 3*info["triangles"]
        assert info["targets"] == mesh["extras"]["targetNames"]


def probe(browser, case, poses=False, contacts=False, census=None, rescue=False):
    page = browser.new_page(service_workers="block", viewport={"width": 900, "height": 560})
    errors, requests, warnings = [], [], []

    def local(route):
        url = urlsplit(route.request.url)
        name = url.path.lstrip("/")
        requests.append(name)
        if url.hostname != "127.0.0.1" or ".." in Path(name).parts or route.request.method != "GET":
            errors.append(route.request.url)
            return route.abort()
        if not name:
            return route.fulfill(body=HTML, content_type="text/html")
        if name == ASSET and case == "ausente":
            return route.fulfill(status=404)
        types = {".js": "text/javascript", ".json": "application/json", ".glb": "model/gltf-binary"}
        if name.startswith(("web/", "tests/visor/")) and Path(name).suffix in types:
            body = (ROOT / name).read_bytes()
            if name == ASSET and case == "alterado":
                body = body[:-1] + bytes([body[-1] ^ 1])
            return route.fulfill(body=body, content_type=types[Path(name).suffix])
        return route.fulfill(status=404)

    page.route("**/*", local)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text[:800]) if m.type == "error"
            and ("WebGLProgram" in m.text or "Shader Error" in m.text) else None)
    page.on("console", lambda m: warnings.append(m.text) if m.type == "warning"
            and "rostros y manos simplificados" in m.text else None)
    page.goto(f"http://127.0.0.1/?{case}")
    result = page.evaluate("window.auditPeople")
    if poses and case == "completo":
        stats = page.evaluate("""async () => {
            await import('/tests/visor/anatomia.js')
            return window.anatomy
        }""")
        assert stats["poses"] > 50_000 and max(stats["error"].values()) < 0.001, stats
        result["poses"] = stats["poses"]
        result["maxErrorM"] = max(stats["error"].values())
        result["slopes"] = page.evaluate("""async () => {
            const {slopes} = await import('/tests/visor/desniveles.js')
            return slopes()
        }""")
        result["taxi"] = page.evaluate("""async () => {
            const {taxiTest} = await import('/tests/visor/mototaxi.js')
            return taxiTest()
        }""")
        result["transfer"] = page.evaluate("""async () => {
            const {transferTest} = await import('/tests/visor/traslado.js')
            return transferTest()
        }""")
    if rescue and case == "completo":
        result["rescue"] = page.evaluate("""async () => {
            const {coordination,unconfirmed,rescueScene} = await import('/tests/visor/rescate.js')
            return {...coordination(),missing:unconfirmed(),bodies:await rescueScene()}
        }""")
    if (contacts or census) and case == "completo":
        people = None
        if census:
            with gzip.open(census, "rt", encoding="utf-8") as stream:
                world = json.load(stream)
            residents = world["farmers"] + [p for h in world["homes"] for p in h.get("relatives", [])]
            people = [{k: p[k] for k in ("uid", "sex", "age")} for p in residents]
        result["contacts"] = page.evaluate("""async people => {
            const {contacts} = await import('/tests/visor/contactos.js')
            return people ? contacts(people, 24) : contacts()
        }""", people)
        result["oven"] = page.evaluate("""async people => {
            const {loadOven} = await import('/tests/visor/horno.js')
            return loadOven(people)
        }""", [a for a in people if a["age"] >= 18] if people else [
            dict(uid="C237", sex="F", age=27), dict(uid="C276", sex="M", age=64),
            dict(uid="R136", sex="F", age=54), dict(uid="C296", sex="M", age=75)])
    assert result and not errors, errors
    assert len(warnings) == int(case != "completo"), warnings
    if warnings:
        assert ("404" if case == "ausente" else "Huella incorrecta") in warnings[0], warnings
    assert requests.count(ASSET) == requests.count("web/assets/personas/catalogo.json") == 1
    assert ("web/vendor/loaders/GLTFLoader.js" in requests) == (case == "completo")
    print(case, result, flush=True)
    page.close()


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--webkit", action="store_true")
    cli.add_argument("--poses", action="store_true", help="Verificar también el esqueleto con el GLB cargado")
    cli.add_argument("--rescate", action="store_true", help="Validar los apoyos entre herido y auxiliares")
    cli.add_argument("--contacts", action="store_true", help="Revisar manos, mangas, herramientas y rostro")
    cli.add_argument("--censo", type=Path, help="Ampliar el barrido de contactos con una muestra JSON gzip local")
    opt = cli.parse_args()
    check_asset()
    with sync_playwright() as pw:
        browser = pw.webkit.launch() if opt.webkit else pw.chromium.launch(channel="chromium")
        for case in ("ausente", "alterado", "completo"):
            probe(browser, case, opt.poses, opt.contacts, opt.censo, opt.rescate)
        browser.close()
