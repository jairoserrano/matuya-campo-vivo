"""Comprueba los selectores y el espacio para caminar sin acceder al servidor."""

import argparse
from playwright.sync_api import sync_playwright
from medir import chromium, prepare, snapshots

SIZES = [(320, 568), (375, 667), (390, 844), (432, 790), (480, 900), (568, 320),
         (670, 310), (740, 360), (811, 1024), (812, 375), (844, 390),
         (966, 660), (1024, 768), (1440, 900)]

CHECK = """
async () => {
  await new Promise(requestAnimationFrame)
  const problems=[]
  const rect=id=>document.getElementById(id).getBoundingClientRect()
  for(const [left,right] of [['cameraMode','follow'],['destinations','map']]){
    if(rect(right).width && rect(right).left-rect(left).right<8)problems.push(left+' / '+right)
  }
  for(const el of document.querySelectorAll('select:not([multiple]):not([size])')){
    const css=getComputedStyle(el)
    const space=parseFloat(css.getPropertyValue('--arrow-inset'))
    const width=parseFloat(css.getPropertyValue('--arrow-width'))
    if(!(space>=8 && parseFloat(css.paddingRight)>=space+width+8)
      ||css.appearance!=='none'||css.backgroundImage==='none'||css.backgroundRepeat!=='no-repeat')
      problems.push('Flecha '+el.id)
  }
  const panel=rect('footActions'),jump=rect('jump'),use=rect('use'),low=rect('crouch')
  for(const [a,b] of [[jump,low],[low,use],[jump,use]]){
    if(Math.max(b.left-a.right,b.top-a.bottom)<8)problems.push('Separación')
  }
  for(const el of document.querySelectorAll('#footActions button')){
    if(el.scrollWidth>el.clientWidth+1)problems.push('Recorte '+el.id)
  }
  if(Math.min(jump.top-panel.top,jump.left-panel.left,panel.right-use.right,panel.bottom-use.bottom)<8)
    problems.push('Margen')
  const keys=document.querySelector('#footActions small').getBoundingClientRect()
  if(keys.height && keys.top-use.bottom<8)problems.push('Atajos')
  for(const id of ['mini','pad','scale','stick']){
    const box=rect(id)
    if(box.width && box.right>panel.left && box.left<panel.right &&
       box.top<panel.bottom && box.bottom>panel.top)problems.push(id)
  }
  return problems
}
"""


def verify(browser, data, touch):
    probe = """
    clearTimeout(timer)
    window.pauseTest = value=>{ state.paused=value;invalidate=true }
    window.visitor = {
      snapshot:view.snapshot,restore:view.restore,eye:()=>camera.position.z,
      stride(){
        const from=view.snapshot(),start=controls.target.clone()
        const key=type=>canvas.dispatchEvent(new KeyboardEvent(type,{key:'w',code:'KeyW',bubbles:true}))
        key('keydown')
        view.frame(performance.now(),40)
        key('keyup')
        const speed=start.distanceTo(controls.target)*3.2/.04
        view.restore(from)
        return speed
      },
      shelter(){
        const {x,y}=controls.target,z=grid.floor.height(x,y)
        grid.physics.solid('Alero',x,y,.15,.15,z+1.30/3.2,z+1.56/3.2)
      }
    }
    """
    page, errors = prepare(browser, data, probe, touch=touch)
    page.wait_for_selector("#people .agent", state="attached")
    assert page.locator("#cameraMode option").count() == 3
    page.select_option("#cameraMode", "walk")
    page.wait_for_selector("#footActions")
    # Una pulsación sostenida no puede alternar repetidamente de postura.
    page.evaluate("pauseTest(true)")
    initial = page.evaluate("visitor.eye()")
    page.keyboard.down("c")
    page.keyboard.down("c")
    page.keyboard.up("c")
    page.wait_for_function("z=>Math.abs(visitor.eye()-z+.60/3.2)<.0001", arg=initial, timeout=3000)
    saved = page.evaluate("visitor.snapshot()")
    assert saved["crouched"] and page.locator("#crouch").get_attribute("aria-pressed") == "true"
    assert abs(page.evaluate("visitor.stride()") - 1.18) < .001
    page.keyboard.down("Shift")
    assert abs(page.evaluate("visitor.stride()") - 2.12) < .001
    page.keyboard.up("Shift")
    assert abs(page.evaluate("visitor.stride()") - 1.18) < .001
    assert page.evaluate("visitor.snapshot().crouched")
    page.keyboard.press("Control+c")
    assert page.evaluate("visitor.snapshot().crouched")
    page.keyboard.press("c")
    page.wait_for_function("z=>Math.abs(visitor.eye()-z)<.0001", arg=initial, timeout=3000)
    page.evaluate("v=>visitor.restore(v)", saved)
    assert abs(page.evaluate("visitor.eye()") - initial + .60 / 3.2) < .0001
    page.click("#crouch")
    assert not page.evaluate("visitor.snapshot().crouched")
    page.click("#crouch")
    assert page.evaluate("visitor.snapshot().crouched")
    page.wait_for_function("z=>Math.abs(visitor.eye()-z+.60/3.2)<.0001", arg=initial, timeout=3000)
    page.evaluate("visitor.shelter()")
    for key in ("c", "Space"):
        page.keyboard.press(key)
        assert page.evaluate("visitor.snapshot().crouched")
        assert "Sin espacio" in page.inner_text("#contact")
    for pad in [False, True]:
        page.eval_on_selector("#showPad", "(e,on)=>{if(e.checked!==on)e.click()}", pad)
        assert page.is_visible("#pad") == pad
        for width, height in SIZES:
            page.set_viewport_size({"width": width, "height": height})
            problems = page.evaluate(CHECK)
            assert not problems, (touch, pad, width, height, problems)
    # El panel de rendimiento no depende de que el servidor tenga monitor.
    page.set_viewport_size({"width": 375 if touch else 1440, "height": 752})
    page.select_option("#cameraMode", "plan")
    page.keyboard.press("c")
    assert not page.evaluate("visitor.snapshot().crouched")
    page.evaluate("pauseTest(false)")
    page.click("#resourceButton")
    page.wait_for_function("document.getElementById('visorFPS').textContent.includes('FPS')")
    assert page.eval_on_selector("#resources", "e=>e.scrollWidth<=e.clientWidth")
    page.evaluate("pauseTest(true)")
    page.wait_for_function("document.getElementById('visorFPS').textContent==='En reposo'")
    page.click("#resources button")
    page.emulate_media(forced_colors="active")
    if page.evaluate("matchMedia('(forced-colors:active)').matches"):
        assert page.eval_on_selector("#cameraMode", "e=>getComputedStyle(e).appearance!=='none'")
    page.close()
    assert not errors, errors


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--webkit", action="store_true", help="Usar WebKit en lugar de Chromium")
    args = parser.parse_args()
    data = snapshots(381, 80, 80)
    with sync_playwright() as pw:
        browser = pw.webkit.launch() if args.webkit else chromium(pw, None)
        for touch in [False, True]:
            verify(browser, data, touch)
        browser.close()
    print(f"{len(SIZES) * 4} combinaciones verificadas")
