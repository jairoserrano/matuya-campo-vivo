"""Carga binaria sin CDN. GLB mínimo en memoria, con fallos y cancelación."""
import argparse
import hashlib
import json
import struct
from collections import Counter
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

from medir import ROOT, chromium


def model(external=False):
    pos = struct.pack("<9f", 0, 0, 0, 0, 1, 0, 1, 0, 0)
    doc = {
        "asset": {"version": "2.0"}, "scene": 0,
        "scenes": [{"nodes": [0]}], "nodes": [{"mesh": 0}],
        "meshes": [{"primitives": [{"attributes": {"POSITION": 0}}]}],
        "buffers": [{"byteLength": len(pos)}],
        "bufferViews": [{"buffer": 0, "byteLength": len(pos)}],
        "accessors": [{"bufferView": 0, "componentType": 5126, "type": "VEC3",
                       "count": 3, "min": [0, 0, 0], "max": [1, 1, 0]}],
    }
    if external:
        doc["images"] = [{"uri": "https://example.invalid/descarga.png"}]
    text = json.dumps(doc).encode()
    text += b" " * (-len(text) % 4)
    return (struct.pack("<4sIII4s", b"glTF", 2, 28 + len(text) + len(pos), len(text), b"JSON") +
            text + struct.pack("<I4s", len(pos), b"BIN\0") + pos)


def run(browser):
    page = browser.new_page()
    counts = Counter()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    files = {name: model(name == "externo") for name in
             ("correcto", "ausente", "truncado", "alterado", "externo", "invalido")}
    files["invalido"] = bytes(24)
    records = [{"id": f"prueba/{key}", "type": "glb", "path": f"assets/prueba/{key}.glb",
                "bytes": len(body), "sha256": hashlib.sha256(body).hexdigest()} for key, body in files.items()]
    del files["ausente"]
    files["truncado"] = files["truncado"][:20]
    files["alterado"] = bytes(len(files["alterado"]))

    def route(req):
        url = urlsplit(req.request.url)
        if url.hostname != "127.0.0.1":
            errors.append(req.request.url)
            return req.abort()
        path = url.path.lstrip("/")
        counts[path] += 1
        if path == "":
            return req.fulfill(content_type="text/html", body=(
                '<script type="importmap">{"imports":{"three":"./vendor/three.js"}}</script>'))
        if path.endswith(".js"):
            return req.fulfill(content_type="text/javascript", path=ROOT / "web" / path)
        if path == "assets/prueba/catalogo.json":
            return req.fulfill(json={"version": 1, "assets": records})
        if path.startswith("assets/prueba/") and path.endswith(".glb"):
            name = path.split("/")[-1][:-4]
            if name in files:
                return req.fulfill(body=files[name], content_type="model/gltf-binary")
        return req.fulfill(status=404)

    page.route("**/*", route)
    page.goto("http://127.0.0.1/")
    report = page.evaluate("""async()=>{
       const {loadModel}=await import('./recursos.js')
       const id='prueba/correcto', c=new AbortController()
       const fail=async p=>{try{await p;return 'éxito inesperado'}catch(e){return e.name+': '+e.message}}
       const first=loadModel(id), second=loadModel(id), other=fail(loadModel(id,{signal:c.signal}))
       c.abort()
       const [a,b,aborted]=await Promise.all([first,second,other])
       const m=a.scene.children[0], same=a.scene===b.scene
       let freed=0
       for(const x of [m.geometry,m.material])x.addEventListener('dispose',()=>freed++)
       a.release();a.release()
       const before=freed
       b.release()
       const d=new AbortController(), cancelled=fail(loadModel(id,{signal:d.signal}))
       d.abort()
       const next=await loadModel(id), fresh=next.scene!==a.scene
       next.release()
       const messages=[]
       for(const key of ['ausente','truncado','alterado','externo','invalido','ausente','../fuera']){
         messages.push(await fail(loadModel('prueba/'+key)))
       }
       return {aborted,cancelled:await cancelled,freed,before,same,fresh,messages}
    }""")
    page.close()
    assert not errors, errors
    assert report["same"] and report["fresh"] and not report["before"] and report["freed"] == 2, report
    assert all(report[key].startswith("AbortError") for key in ("aborted", "cancelled")), report
    for s, m in zip(("HTTP 404", "Tamaño", "Huella", "contener", "GLB", "HTTP 404", "inválido"),
                    report["messages"], strict=True):
        assert s in m, report
    assert counts["assets/prueba/catalogo.json"] == 1 and counts["assets/prueba/correcto.glb"] == 2, counts
    assert counts["assets/prueba/ausente.glb"] == 2, counts
    print(browser.browser_type.name, report)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--webkit", action="store_true")
    args = parser.parse_args()
    with sync_playwright() as pw:
        with pw.webkit.launch() if args.webkit else chromium(pw, None) as b:
            run(b)
