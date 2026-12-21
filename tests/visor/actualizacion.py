"""Prueba la transición de trazado con una copia efímera, sin usar el servidor."""

import argparse
from playwright.sync_api import sync_playwright
from medir import chromium, prepare, snapshots


PROBE = """
const get=window.fetch.bind(window)
window.layoutTest={
 n:0,posts:0,view:()=>({...view.snapshot(),plot:selected}),
 async change(){
   clearTimeout(timer)
   window.fetch=async(input,options)=>{
     if(input!=='live')return get(input,options)
     this.n++
     if(options?.method==='POST')this.posts++
     return new Response(JSON.stringify({...boot,townRevision:(boot.townRevision||0)+1}))
   }
   await poll()
 },
 async tryEdit(){
   await request({op:'pause',value:true})
   document.dispatchEvent(new Event('visibilitychange'))
   await poll()
 }
}
"""


def monitor(path, source):
    if path == "campo.js":
        for name in ("updateField", "updatePeople"):
            marker = f"function {name}(w){{".encode()
            assert source.count(marker) == 1
            counter = f"window.{name}Calls=(window.{name}Calls||0)+1".encode()
            source = source.replace(marker, marker + b"\n" + counter + b"\n")
    return source


def check(browser, data):
    page, errors = prepare(browser, data, PROBE, transform=monitor)
    try:
        page.wait_for_function("window.layoutTest && !document.getElementById('preparing')")
        page.locator("#socialTab").click()
        page.select_option("#cameraMode", "walk")
        page.locator("#crouch").click()
        page.wait_for_function("layoutTest.view().crouched")
        page.wait_for_timeout(400)
        initial = page.evaluate("layoutTest.view()")
        page.evaluate("layoutTest.change()")
        page.locator("#serverUpdateLater").click()
        page.evaluate("layoutTest.tryEdit()")
        page.wait_for_timeout(1400)
        assert page.evaluate("[layoutTest.n,layoutTest.posts]") == [1, 0]
        assert "hasta actualizar" in page.locator("#serverUpdateText").inner_text()
        assert "pendiente" in page.locator("#status").inner_text()
        assert page.locator("#serverUpdateNow").is_visible()
        with page.expect_navigation(wait_until="domcontentloaded"):
            page.locator("#serverUpdateNow").click()
        page.wait_for_function("window.layoutTest && !document.getElementById('preparing')")
        assert page.evaluate("[window.updateFieldCalls,window.updatePeopleCalls]") == [1, 1]
        assert page.locator("#socialTab").get_attribute("aria-pressed") == "true"
        assert page.locator("#socialPanel").is_visible()
        restored = page.evaluate("layoutTest.view()")
        for key in ("mode", "plot", "crouched", "yaw", "pitch", "fov"):
            assert restored[key] == initial[key], (key, initial[key], restored[key])
        for a, b in zip(initial["target"][:2], restored["target"][:2]):
            assert abs(a-b) < .001, (initial, restored)
        assert page.locator("#serverUpdate").is_hidden()
        assert not errors, errors[:2]
    finally:
        page.close()


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--webkit", action="store_true")
    args = cli.parse_args()
    payload = snapshots(381, 80, 80)
    with sync_playwright() as pw:
        browser = pw.webkit.launch() if args.webkit else chromium(pw, None)
        try:
            check(browser, payload)
            print("Actualización de mapa, pausa de datos y recuperación a pie correctas")
        finally:
            browser.close()
