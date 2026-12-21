"""Apoyos del esqueleto en Three.js sin cargar una partida ni abrir un puerto."""
import argparse
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
HTML = """<!doctype html><meta charset=utf-8>
<script type=importmap>{"imports":{"three":"/web/vendor/three.js"}}</script>
<script type=module src="/tests/visor/anatomia.js"></script>"""


def serve(route):
    name = urlsplit(route.request.url)
    path = name.path.lstrip("/")
    if name.hostname != "127.0.0.1" or ".." in Path(path).parts:
        return route.abort()
    if not path:
        return route.fulfill(body=HTML, content_type="text/html")
    if path == "tests/visor/anatomia.js" or path.startswith("web/") and path.endswith(".js"):
        return route.fulfill(path=ROOT / path, content_type="text/javascript")
    return route.fulfill(status=404)


if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("--webkit", action="store_true")
    args = cli.parse_args()
    with sync_playwright() as pw:
        browser = pw.webkit.launch() if args.webkit else pw.chromium.launch(channel="chromium")
        page = browser.new_page(service_workers="block")
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", serve)
        page.goto("http://127.0.0.1/")
        result = page.evaluate("window.anatomy")
        browser.close()
    assert result and not errors, errors
    print(result)
    assert result["poses"] == 50328
    for key, error in result["error"].items():
        assert error <= .001, (key, error)
