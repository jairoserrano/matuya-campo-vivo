"""Ejercitar las páginas reales de Matuya con usuarios y partida desechables.

La aplicación de prueba escucha solo en la interfaz local. No requiere credenciales
ni usa los datos del servidor de Matuya.
"""
import argparse
import logging
import secrets
import tempfile
import threading
from contextlib import contextmanager
from pathlib import Path
from unittest.mock import patch

from werkzeug.serving import make_server

from medir import History, ROOT, World, application, chromium, sync_playwright
from campo.cuentas import Cuentas
from deploy import COOKIE

PAGES = {
    "campo": "campo.html", "paseo": "paseo.html", "analisis": "analisis.html",
    "generaciones": "generaciones.html", "red": "vida-red.html", "estudio": "estudio.html",
    "metas": "observacion.html", "fuentes": "fuentes.html", "novedades": "novedades.html",
    "cuenta": "cuenta.html", "admin": "admin.html", "repeticion": "campo.html?replay=last",
    "archivo": "campo.html?tick=1", "parametros": "parametros.html", "registro": "registro.html", "login": "login.html",
}


@contextmanager
def site(web):
    logging.getLogger("werkzeug").setLevel(logging.ERROR)
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp)
        world = World(path / "world.json", population=50, regional=True, realism=True, expand=True, seed=19)
        users = Cuentas(path / "cuentas.sqlite")
        try:
            world.history = History(path / "history.sqlite")
            # El CSV requiere un cierre diario y el archivo requiere episodios.
            world.state["minute"] = 1078
            for _ in range(3):
                world.advance()
                world.history.save(world.state, "prueba", world.state)
            world.state["paused"] = True
            users_by_role = {}
            for role, name in (("admin", "elena"), ("lector", "invitado.con.nombre.largo")):
                password = secrets.token_hex(15)
                users.crear(name, password, role)
                users.visita_vista(name)
                users_by_role[role] = users.entrar(name, password)
            with patch.dict("os.environ", CAMPO_COOKIE_SECURE="0"):
                app = application(world, None, cuentas=users)
            app.static_folder = str(web.resolve())
            server = make_server("127.0.0.1", 0, app, threaded=True)
            worker = threading.Thread(target=server.serve_forever, daemon=True)
            worker.start()
            try:
                yield f"http://127.0.0.1:{server.server_port}", users_by_role
            finally:
                server.shutdown()
                worker.join()
                server.server_close()
        finally:
            users.close()
            world.close()


MEASURE = r"""async ()=>{
  const bar=document.querySelector('header[data-page]')
  const frame=()=>new Promise(r=>requestAnimationFrame(r))
  await frame();await frame()
  const issues=[], rect=el=>el.getBoundingClientRect()
  const w=document.documentElement.clientWidth
  const controls=Array.from(bar.querySelectorAll("a,button,summary,select,[data-state]"))
  const display=el=>!el.closest('details:not([open]) :is(.mh-panel,.mh-shortcuts)')&&
    el.getClientRects().length&&rect(el).width
  function check(el){
    const r=rect(el), x=r.left+r.width/2,y=r.top+r.height/2
    const name=el.id||el.dataset.go||el.className||el.textContent.slice(0,22)
    if(r.left<-.5||r.right>w+.5||r.top<-.5||r.bottom>innerHeight+.5)issues.push('Fuera '+name)
    if(!el.contains(document.elementFromPoint(x,y))&&!el.disabled)issues.push('Tapado '+name)
    if(el.tagName!=='SELECT'&&el.clientWidth+1<el.scrollWidth)issues.push('Recortado '+name)
  }
  controls.filter(display).forEach(check)
  for(const d of bar.querySelectorAll('details:not([hidden]):not(:empty)')){
    if(!display(d))continue
    d.open=true;await frame();await frame()
    const menu=d.lastElementChild, r=rect(menu)
    if(!r.width||r.left<-.5||r.right>w+.5||r.bottom>innerHeight+.5)issues.push('Desplegable '+(d.id||d.className))
    const full=d.querySelectorAll('a:not([hidden]),button:not([hidden])')
    if(!full.length)issues.push('Vacío '+d.id)
    for(const el of full){
      if(!display(el))issues.push('Oculto '+(el.dataset.go||el.id))
      if(rect(el).bottom<=r.bottom)check(el)
    }
    d.open=false
  }
  if(bar.scrollWidth>w+1)issues.push('Ancho de cabecera '+bar.scrollWidth+' > '+w)
  return issues
}"""


def use_header(page, key, role):
    bar = page.locator("header[data-page]")
    if key == "login":
        assert bar.locator("a,button").count() == 0 and page.locator("#form").is_visible()
        return
    assert bar.locator(".mh-brand").get_attribute("href") == "campo.html"
    links = bar.locator("a[data-go]").evaluate_all("aa=>aa.map(a=>[a.dataset.go,a.getAttribute('href')])")
    targets = dict(links)
    assert len(links) == len(targets) == 12, targets
    for name in ("campo", "paseo", "generaciones", "registro", "red", "estudio", "analisis", "metas", "parametros", "fuentes", "novedades"):
        assert targets[name].split("?")[0] == PAGES[name], targets
    assert targets["repeticion"] == PAGES["repeticion"]
    profile = bar.locator("#sesionSlot")
    if role:
        assert profile.locator('a[href="cuenta.html"]').count() == 1
        assert profile.locator('a[href="parametros.html"]').count() == 1
        assert profile.locator('a[href="admin.html"]').count() == int(role == "admin")
        assert profile.locator('button').text_content() == 'Salir'
        profile.locator("summary").click()
        profile.locator("button").wait_for(state="visible")
        page.keyboard.press("ArrowDown")
        assert page.evaluate("document.activeElement.getAttribute('href')") == "cuenta.html"
        page.keyboard.press("Escape")
        assert not profile.locator("button").is_visible()
    if key == "parametros":
        page.wait_for_selector("#groups input", state="attached")
        assert page.locator("#groups input").first.is_disabled() == (role == "lector")
        assert page.locator("#flags input").first.is_disabled() == (role == "lector")
        page.fill("#q", "palabra_que_no_existe_23797")
        assert page.locator("#groups input").count() == 0
        page.fill("#q", "")
        assert page.locator("#groups input").count() > 0
    if key == "red":
        assert "uid=" in targets["generaciones"] and "&day=" in targets["generaciones"]
        page.evaluate("window.print=()=>window.impreso=true")
        page.click("#print")
        assert page.evaluate("window.impreso")
    if key == "paseo":
        assert targets["campo"] == "campo.html?seguir=carrera"
        assert page.locator('footer nav button').count()
    if key == "metas":
        assert targets["estudio"] == "estudio.html?view=town"
    if key == "repeticion":
        assert targets["estudio"] == "estudio.html?view=community"
        with page.expect_file_chooser() as prompt:
            page.click("#pick")
        assert prompt.value.element.get_attribute("id") == "open"
    if key in ("campo", "archivo"):
        for selector in ("#pause", "#speed"):
            assert page.locator(selector).is_visible() == (key == "campo" and role != "lector")
        if key == "archivo":
            assert targets["generaciones"] == "generaciones.html?tick=1"
        def shortcut(button):
            menu = page.locator("[data-actions] summary")
            if menu.is_visible():
                menu.click()
            page.click(button)

        shortcut("#characters")
        page.wait_for_selector("#portraitDialog[open]")
        page.click("#closePortrait")
        if key == "campo":
            shortcut("#visit")
            page.wait_for_selector("#tour", state="visible")
            page.click("#tourEnd")
            assert not page.locator("#tour").is_visible()
        shortcut("#labOpen")
        page.wait_for_selector("#labPanel", state="visible")
        page.click("#labExit")
        if key == "archivo":
            assert page.locator("#resourceButton").is_hidden()
        else:
            page.click("#resourceButton")
            page.wait_for_selector("#resources", state="visible")
            page.keyboard.press("Escape")
    if key in ("red", "repeticion", "analisis"):
        button = page.locator("#export" if key == "analisis" else "#save")
        with page.expect_download() as event:
            button.click()
        assert not event.value.failure()
        assert event.value.path().stat().st_size
        print("Descarga", key, event.value.suggested_filename, flush=True)
    menu = bar.locator(".mh-more summary")
    menu.focus()
    page.keyboard.press("Enter")
    page.wait_for_selector(".mh-more[open]")
    page.keyboard.press("Escape")
    assert menu.evaluate("e=>document.activeElement===e")


def visit(browser, url, tokens, key, role, opts):
    context = browser.new_context(viewport={"width": 1440, "height": 960}, reduced_motion="reduce")
    try:
        if role:
            context.add_cookies([{"name": COOKIE, "value": tokens[role], "url": url}])
        page = context.new_page()
        page.set_default_timeout(8000)
        errors = []
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        page.goto(url + "/" + PAGES[key])
        page.wait_for_load_state("load")
        if key != "login" and role:
            page.wait_for_selector("html[data-rol]", state="attached")
        if key in ("campo", "archivo"):
            page.wait_for_selector("#labOpen", state="attached")
        if key == "repeticion":
            page.wait_for_selector("#open", state="attached")
        page.wait_for_timeout(200)
        issues = []
        for width in opts.anchos:
            page.set_viewport_size({"width": width, "height": opts.alto or (760 if width < 960 else 960)})
            row = page.evaluate(MEASURE)
            if row:
                issues.append((width, row))
            if opts.salida:
                page.wait_for_timeout(120)
                page.screenshot(path=opts.salida / f"{key}-{role}-{width}.png",
                                clip={"x": 0, "y": 0, "width": width, "height": 172})
        use_header(page, key, role)
        assert not errors, errors
        assert not issues, issues
    finally:
        context.close()


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--web", type=Path, default=ROOT / "web")
    cli.add_argument("--webkit", action="store_true")
    cli.add_argument("--salida", type=Path)
    cli.add_argument("--anchos", nargs="+", type=int, default=[1440, 390])
    cli.add_argument("--alto", type=int, help="Altura fija para probar, por ejemplo, teléfonos en horizontal")
    cli.add_argument("--roles", nargs="+", choices=["admin", "lector"], default=["admin"])
    cli.add_argument("--paginas", nargs="+", choices=PAGES, default=list(PAGES))
    opts = cli.parse_args()
    if opts.salida:
        opts.salida.mkdir(exist_ok=True, parents=True)
    issues = []
    with site(opts.web) as (url, tokens), sync_playwright() as pw:
        browser = pw.webkit.launch() if opts.webkit else chromium(pw, None)
        for key in opts.paginas:
            for role in ([None] if key == "login" else opts.roles):
                if key == "admin" and role != "admin":
                    continue
                try:
                    visit(browser, url, tokens, key, role, opts)
                    print("OK", key, role, flush=True)
                except Exception as exc:
                    import traceback
                    traceback.print_exc(limit=3)
                    issues.append((key, role, str(exc)[:350]))
                    print("FALLO", issues[-1], flush=True)
        browser.close()
    assert not issues, issues


if __name__ == "__main__":
    main()
