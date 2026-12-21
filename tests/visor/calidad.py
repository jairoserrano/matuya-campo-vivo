"""Cambiar perfiles, tocar los controles, navegar y recuperar una sesión sin órdenes al motor."""
import argparse
import gzip
import json
from pathlib import Path

from playwright.sync_api import sync_playwright
from medir import prepare, chromium, snapshots

PROBE = """
const sampleState=()=>JSON.stringify(state)
const original=sampleState()
window.graphicsQA={
 summary:()=>({
   canvas:[canvas.width,canvas.height],css:[canvas.clientWidth,canvas.clientHeight],
   selection:selected,level:graphics.value.level,ratio:resolutionControl.ratio,
   shadows:sun.shadow.map?.width||0,textures:ambience.terrain.size,
   triangles:renderer.info.render.triangles,frame:renderer.info.render.frame,
   allocations:renderer.info.memory.textures,programs:renderer.info.programs.length,
   precision:renderer.getContext().getError(),same:sampleState()===original,
   mode:view.snapshot().mode,settings:graphics.value
 }),
 settled:()=>ambience.terrain.size===graphics.value.texture&&renderer.info.render.triangles>0,
 refresh:()=>window.dispatchEvent(new Event('matuya-recursos'))
}
"""


def test(browser, samples, directory=None):
    page, errors = prepare(browser, samples, PROBE, touch=True)
    page.set_default_timeout(15000)
    page.wait_for_function("window.graphicsQA?.settled()")
    name = browser.browser_type.name
    page.locator("#lens > summary").click()
    page.locator("#graphics summary").click()

    def take(label):
        if directory:
            page.screenshot(path=directory / f"{name}-{label}.jpg", scale="css", quality=91)

    def wait():
        page.wait_for_function("window.graphicsQA?.settled()")
        page.evaluate("""async()=>{for(let i=0;i<5;i++)await new Promise(requestAnimationFrame)}""")
        value = page.evaluate("graphicsQA.summary()")
        assert value["precision"] == 0 and value["same"] and value["triangles"] > 0, value
        assert not errors, errors
        return value

    original = wait()
    memory = {}
    take("automatico")
    for i in (0, 2, 1, 3, 1, 0, 3, 2):
        page.select_option("#quality", str(i))
        value = wait()
        assert value["level"] == i and value["selection"] == original["selection"]
        assert value["css"] == original["css"] and value["mode"] == original["mode"]
        assert value["shadows"] == (0, 1024, 2048, 4096)[i], value
        assert value["textures"] == (0, 256, 512, 1024)[i], value
        if i in memory:
            assert value["allocations"] <= memory[i]+2, (memory, value)
        memory[i] = value["allocations"]
        print(name, i, value["canvas"], value["triangles"], value["allocations"], value["programs"], flush=True)

    def tune(key, level):
        page.select_option(f"#graphics select[name={key}]", str(level))

    for key, level in dict(resolution=1, texture=1, shadow=0, reach=1, character=0, foliage=0, air=0,
                           ao=0, reflections=0, tone=1).items():
        tune(key, level)
    changed = wait()
    assert changed["shadows"] == 0 and changed["textures"] == 256
    assert changed["canvas"] == changed["css"]
    assert changed["settings"]["tone"] == 1
    page.reload()
    restored = wait()
    assert restored["settings"] == changed["settings"]
    page.locator("#lens > summary").tap()
    page.locator("#graphics summary").tap()
    page.locator("#graphics button").tap()
    assert wait()["settings"]["tone"] == 0
    page.select_option("#quality", "0")
    page.locator("#lens > summary").tap()
    for mode in ["orbit", "walk", "plan"]:
        page.select_option("#cameraMode", mode)
        assert wait()["mode"] == mode
    page.set_viewport_size({"width": 390, "height": 844})
    page.locator("#lens > summary").tap()
    if not page.evaluate("document.querySelector('#graphics details').open"):
        page.locator("#graphics summary").tap()
    page.select_option("#quality", "auto")
    wait()
    take("movil")
    bounds = page.evaluate("""()=>{const a=document.querySelector('#lens'),b=a.getBoundingClientRect()
        return [b.left,b.right,b.bottom,a.scrollWidth-a.clientWidth]}""")
    assert bounds[0] >= 0 and bounds[1] <= 390 and bounds[2] <= 844 and bounds[3] <= 1, bounds
    assert not errors, errors
    page.close()


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("muestra", type=Path, nargs="?")
    cli.add_argument("--fotos", type=Path)
    cli.add_argument("--webkit", action="store_true")
    args = cli.parse_args()
    source = {0: args.muestra.read_bytes()} if args.muestra else snapshots(381, 1, 1)
    world = json.loads(gzip.decompress(next(iter(source.values()))))
    world["paused"] = True
    with sync_playwright() as pw:
        with pw.webkit.launch() if args.webkit else chromium(pw, None) as b:
            test(b, {0: gzip.compress(json.dumps(world).encode())}, args.fotos)
