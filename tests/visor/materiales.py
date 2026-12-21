"""Verifica catálogos y carga de las texturas en el visor real, sin servidor."""
import argparse
import hashlib
import json
import struct
from pathlib import Path

from playwright.sync_api import sync_playwright
from medir import ROOT, PROBE, prepare, chromium, snapshots


def inventory():
    entries = set()
    required = {"id", "path", "type", "sha256", "bytes", "source", "author", "url", "license",
                "redistribution", "date", "dimensionsM", "triangles", "materials", "textures", "lod", "transforms"}
    assets = ROOT / "web/assets"
    tracked = set()
    for catalog in assets.glob("*/catalogo.json"):
        doc = json.loads(catalog.read_text())
        assert doc["version"] == 1 and doc["assets"], catalog
        for item in doc["assets"]:
            assert required <= item.keys(), required - item.keys()
            key = item["id"]
            assert key.startswith(catalog.parent.name + "/") and key not in entries, key
            assert item["path"] == f"assets/{key}.{item['type']}"
            file = ROOT / "web" / item["path"]
            data = file.read_bytes()
            assert len(data) == item["bytes"] and hashlib.sha256(data).hexdigest() == item["sha256"], key
            assert item["author"]
            assert item["license"] and item["redistribution"] and item["source"] and item["url"]
            assert item["dimensionsM"] and item["lod"] and item["transforms"]
            entries.add(key)
            tracked.add(file)
            if item["type"] == "ktx2":
                assert data[:12] == b"\xabKTX 20\xbb\r\n\x1a\n"
                side = int(key.split("-")[-1])
                assert struct.unpack_from("<6I", data, 20) == (side, side, 0, 13, 1, side.bit_length())
                assert len(item["materials"]) == 8 and len(item["textures"]) == 13
            if item["type"] == "glb":
                assert struct.unpack_from("<4sII", data) == (b"glTF", 2, len(data))
    files = {p for p in assets.rglob("*") if p.suffix in {".glb", ".ktx2", ".webp"}}
    assert files == tracked, files ^ tracked
    layers = json.loads((ROOT / "tools/superficies/fuentes.json").read_text())
    assert [s["id"] for s in layers] == [
        "sendero", "tierra", "pasto", "arena", "gravilla", "repello", "ladrillo", "madera"]
    for s in layers:
        assert s["license"] == "CC0-1.0" and s["terms"].startswith("https://") and s["url"]
        assert min(s["dimensionsM"]) > 0 and all(
            len(f["sha256"]) == 64 and f["bytes"] > 0 for f in s["files"])
    print("Catálogo", sorted(entries))


PROBE_MATERIAL = """
window.ground={
 get side(){return ambience.terrain.size},
 async cycle(){
   const t=ambience.terrain
   const snap=()=>JSON.stringify([state.weather,state.plots,state.farmers,state.homes])
   const initial=snap(), measures=[]
   for(const side of [256,512,0,1024,256,512]){
     await t.quality(side)
     invalidate=true
     for(let i=0;i<3;i++)await new Promise(requestAnimationFrame)
     const tex=t.uniforms.localPBR.value
     measures.push([side,t.size,tex.image.width,tex.image.depth,
        renderer.info.memory.textures,renderer.getContext().getError()])
   }
   const hold=t.size
   await Promise.all([t.quality(1024),t.quality(256),t.quality(hold)])
   return {measures,stable:t.size===hold,unchanged:snap()===initial}
 }
}
"""


def run(browser, data):
    page, errors = prepare(browser, data, PROBE + PROBE_MATERIAL)
    page.wait_for_function("window.ground?.side>0")
    page.select_option("#cameraMode", "walk")
    result = page.evaluate("ground.cycle()")
    assert result["stable"] and result["unchanged"], result
    records = {}
    for side, active, width, layers, count, code in result["measures"]:
        assert (active, width, layers, code) == (side, side or 1, 13, 0), result
        if side in records:
            assert count <= records[side] + 1, result
        records[side] = count
    assert not errors, errors
    print(browser.browser_type.name, result)
    page.close()

    def broken(name, buf):
        if name.endswith(".ktx2"):
            return buf[:-1] + bytes([buf[-1] ^ 1])
        return buf

    page, errors = prepare(browser, data, PROBE + PROBE_MATERIAL, transform=broken)
    page.wait_for_function("window.bench?.samples.length>4")
    page.select_option("#cameraMode", "walk")
    page.wait_for_timeout(450)
    assert page.evaluate("ground.side===0 && bench.samples.at(-1)[1]>1000"), errors
    assert not errors, errors
    page.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("muestra", nargs="?", type=Path, help="Corte de /live en gzip")
    parser.add_argument("--webkit", action="store_true")
    parser.add_argument("--inventario", action="store_true")
    args = parser.parse_args()
    inventory()
    if not args.inventario:
        state = {0: args.muestra.read_bytes()} if args.muestra else snapshots(381, 1, 1)
        with sync_playwright() as pw:
            with pw.webkit.launch() if args.webkit else chromium(pw, None) as b:
                run(b, state)
