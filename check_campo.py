"""Prueba del editor con una partida temporal y un servidor independiente."""

import os, tempfile, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
from serve import Handler, ThreadingHTTPServer
from campo.live import World

with (
    tempfile.TemporaryDirectory() as tmp,
    ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server,
):
    w = server.world = World(Path(tmp) / "test.json")
    clock = threading.Thread(target=w.run)
    http = threading.Thread(target=server.serve_forever)
    clock.start()
    http.start()
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(
                channel=os.environ.get("CAMPO_CHROME", "chromium"),
                args=["--enable-unsafe-swiftshader"],
            )
            t = b.new_page(viewport={"width": 1300, "height": 800})
            t.set_default_timeout(7000)
            errors = []
            t.on("pageerror", lambda e: errors.append(str(e)))
            t.goto(f"http://127.0.0.1:{server.server_port}/campo.html")
            t.wait_for_selector(".agent")
            t.click("#pause")
            t.get_by_text("Continuar", exact=True).wait_for()
            t.click("#socialTab")
            t.locator("#ties circle").first.wait_for()
            assert "La Loma" in t.locator("#groups").inner_text()
            t.select_option("#demand", "2")
            t.uncheck("#public")
            t.uncheck("#mutual")
            t.get_by_text("Vínculos y afiliación", exact=True).click()
            t.select_option("[data-member='2']", "0")
            t.wait_for_function(
                "document.querySelector('#exchanges').textContent.includes('Incorpora')"
            )
            social = w.request()["society"]
            assert not social["state"]["enabled"] and not social["mutual"]
            assert social["market"]["demand"] == 2
            t.select_option("[data-member='2']", "1")
            t.check("#public")
            t.check("#mutual")
            t.get_by_text("Vínculos y afiliación", exact=True).click()
            t.click("#farmTab")
            t.screenshot(path="/tmp/matuya-region.png")
            # Los pines abren el panel correspondiente y el mapa admite navegación libre.
            t.click('[data-site="market"]')
            t.wait_for_timeout(850)
            assert t.locator("#socialPanel").get_attribute("data-focus") == "market"
            t.screenshot(path="/tmp/matuya-market.png")
            for location, block in [
                ("government", "government"),
                ("loma", "communities"),
                ("vega", "communities"),
                ("network", "network"),
            ]:
                t.select_option("#destinations", location)
                assert t.locator("#socialPanel").get_attribute("data-focus") == block
            t.click("#expand")
            t.click("#hex")
            assert t.locator("#hex").get_attribute("aria-pressed") == "true"
            t.click("#mini", position=dict(x=73, y=52))
            t.keyboard.press("Escape")
            t.click("#zoomIn")
            t.click("#zoomOut")
            t.click("#hex")
            t.click("#map")
            t.click("#farmTab")
            t.wait_for_timeout(920)
            t.locator("canvas").click(position=dict(x=555, y=345))
            assert t.locator("#title").inner_text() != "Parcela 5"
            t.click('[data-op="empty"]')
            t.wait_for_function(
                "document.querySelector('#details').textContent.includes('Sin cultivo')"
            )
            t.click('[data-op="corn"]')
            t.click("#alert")
            t.get_by_text("Quitar alerta").wait_for()
            t.click('[data-op="add"]')
            t.wait_for_selector('[aria-label="Retirar C3"]')
            t.select_option("#speed", "2")
            t.click("#pause")
            t.wait_for_function(
                "document.querySelectorAll('.agent')[2].innerText.includes('visitas') && !document.querySelectorAll('.agent')[2].innerText.includes('Pendiente')"
            )
            assert w.request()["speed"] == 2
            t.click('[aria-label="Retirar C3"]')
            t.wait_for_function("document.querySelectorAll('.agent').length===2")
            t.click("#zoom")
            t.click("#map")
            # Cambios de escala en vivo, sin reiniciar la jornada.
            t.click("#timeButton")
            t.locator("#duration").press("End")
            t.wait_for_function(
                "document.querySelector('#clock').textContent.includes('Luz fija')"
            )
            start = w.request()["tick"]
            t.wait_for_timeout(2000)
            end = w.request()
            assert end["speed"] == 1440 and end["tick"] - start >= 2000, (
                end["tick"] - start
            )
            print("Minutos simulados en dos segundos:", end["tick"] - start)
            t.screenshot(path="/tmp/matuya-fast.png")
            t.locator("#duration").press("Home")
            t.wait_for_function(
                "!document.querySelector('#clock').textContent.includes('Luz fija')"
            )
            slow = w.request()
            assert slow["speed"] == 0.4
            t.wait_for_timeout(450)
            assert w.request()["tick"] - slow["tick"] <= 1
            t.select_option("#speed", "1")
            t.click("#pause")
            t.get_by_text("Continuar", exact=True).wait_for()
            t.click("#timeButton")
            for minute, phase in [
                ("720", "Pausa hasta las 14:00"),
                ("840", "Tarde"),
                ("1080", "Atardecer"),
                ("1260", "Noche"),
                ("360", "Amanecer"),
            ]:
                t.select_option("#until", minute)
                t.wait_for_function(
                    "v=>document.querySelector('#clock').textContent.includes(v)",
                    arg=phase,
                )
                assert w.request()["minute"] == int(minute)
                if minute == "720":
                    assert "Almorzando" in t.locator("#labels").inner_text()
                if minute == "840":
                    assert "hasta las 14:00" not in t.locator("#labels").inner_text()
                    assert all(a["focus"] >= 0 for a in w.request()["farmers"])
                if minute == "1260":
                    assert t.locator("#home").is_visible()
                    assert "Durmiendo" in t.locator("#people").inner_text()
                t.wait_for_timeout(300)
                t.screenshot(path="/tmp/matuya-" + minute + ".png")
            t.keyboard.press("Escape")
            t.click("#socialTab")
            t.wait_for_timeout(350)
            t.screenshot(path="/tmp/matuya-social.png")
            t.click("#routes")
            t.wait_for_selector("#paths path")
            t.wait_for_timeout(700)
            t.screenshot(path="/tmp/matuya-routes.png")
            t.click("#routes")
            t.click("#farmTab")
            t.set_viewport_size({"width": 390, "height": 844})
            t.wait_for_timeout(350)
            t.screenshot(path="/tmp/matuya-mobile.png")
            assert not errors, errors
            b.close()
        print("Editor web y motor BESA verificados")
    finally:
        server.shutdown()
        http.join()
        w.close()
        clock.join()
