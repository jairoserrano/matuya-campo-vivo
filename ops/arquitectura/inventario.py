"""Medir piezas del visor en Chromium, con un escenario sintético y sin servidor."""

import argparse
from hashlib import sha256
import json
from pathlib import Path
import re
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
WEB = HERE.parents[1] / "web"
OUTPUT = WEB / "assets" / "arquitectura" / "inventario.json"


def local(route):
    url = urlsplit(route.request.url)
    if url.hostname != "127.0.0.1" or route.request.method != "GET":
        raise RuntimeError(f"Solicitud externa inesperada {url.geturl()}")
    if url.path == "/":
        return route.fulfill(
            body='<script type="importmap">{"imports":{"three":"./vendor/three.js"}}</script>',
            content_type="text/html",
        )
    path = (WEB / url.path[1:]).resolve()
    if not path.is_relative_to(WEB) or path.suffix != ".js":
        raise RuntimeError(f"Recurso inesperado {url.path}")
    return route.fulfill(body=path.read_bytes(), content_type="text/javascript; charset=utf-8")


def collect():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chromium")
        page = browser.new_page(service_workers="block")
        page.route("**/*", local)
        page.goto("http://127.0.0.1/")
        result = page.evaluate((HERE / "medir.js").read_text(encoding="utf-8"))
        browser.close()
    # El antialias de las letras depende del sistema. Identificar la receta
    # antes de subirla a la GPU, incluyendo sus tablas de colores y rótulos.
    recipes = {
        "bodega.js": "function skins(",
        "frisos.js": "function atlas(",
        "panaderia.js": "function surfaces(",
        "talleres.js": "workshop.materials=",
        "tiendas.js": "function signs(",
    }
    for tile in result["textures"]:
        file = tile["source"]
        source = (WEB / file).read_text(encoding="utf-8")
        if file == "noche.js":
            block = "function interior(" if tile["id"].endswith("/ventanas") else "function lettering("
        else:
            block = recipes[file]
        end = re.search(r"^}", source[source.index(block):], re.MULTILINE)
        if not end:
            raise ValueError(f"No terminó la receta {block} en {file}")
        recipe = source[:source.index(block) + end.end()]
        tile["generator"] = block.removeprefix("function ").rstrip("=(")
        tile["sha256"] = sha256((tile["id"] + "\n" + recipe).encode("utf-8")).hexdigest()
    return {
        "version": 1,
        "date": "2026-12-21",
        "type": "procedural",
        "author": "Matuya y colaboradores del fork",
        "license": "MIT",
        "licenseUrl": "../../../LICENSE",
        "redistribution": "Conservar los avisos de autoría y licencia del código.",
        "sourceUrl": "../../{source}",
        "scale": "Dimensiones XYZ en metros de calle. Se incluyen cimientos, aleros y mobiliario fijo.",
        "scope": "Ejemplares sintéticos. Se recogen los centros de piezas de cada sector, sin arbolado ni halos. "
                 "Se incluye el recorte de muro en el mostrador. Los paños y rótulos comunes se miden aparte.",
        "integrity": "SHA-256 de atributos por nombre e índices de cada geometría, luego las matrices, colores "
                     "y acabados por instancia en Float32. Cada atlas firma su identificador, un salto de línea y "
                     "el archivo UTF-8 hasta el cierre de la función generadora. Texturas RGBA8 sin mipmaps.",
        "bytes": "Huella de la representación medida. Una geometría compartida cuenta una vez dentro de cada "
                 "modelo. No sumar filas para estimar descargas, memoria de GPU ni tamaño de la escena.",
        "transforms": "Escala, posición y giro de montaje de las piezas. La muestra conserva los ejes del visor.",
        **result,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Verificar sin escribir")
    args = parser.parse_args()
    inventory = collect()
    output = json.dumps(inventory, ensure_ascii=False, indent=2) + "\n"
    if args.check:
        if OUTPUT.read_text(encoding="utf-8") != output:
            raise SystemExit("Inventario desactualizado. Ejecuta python ops/arquitectura/inventario.py")
    else:
        OUTPUT.parent.mkdir(exist_ok=True, parents=True)
        OUTPUT.write_text(output, encoding="utf-8")
    print(f"{len(inventory['assets'])} muestras de geometría y {len(inventory['textures'])} recetas de textura")


if __name__ == "__main__":
    main()
