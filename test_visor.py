"""La respuesta breve es exclusiva del visor. Comprobar el contrato de /live."""

import gzip
import tempfile
import unittest
from threading import Event, Thread
from copy import deepcopy
from pathlib import Path
from unittest.mock import patch

from campo.live import World
from deploy import application, live_lab

VIEW = {"X-Matuya-Visor": "campo-v1"}
VERSION = "X-Matuya-Version"


class Viewer(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        w = self.world = World(Path(tmp.name) / "partida.json", population=50,
                               regional=True, expand=True, realism=True, seed=678)
        self.addCleanup(w.close)
        w.state["speed"] = 24
        for _ in range(10):
            w.advance(checkpoint=False)
        self.client = application(w, None).test_client()

    def test_preserves_state_and_full_readers(self):
        before = deepcopy(self.world.state)
        slim = self.client.get("/live", headers=VIEW)
        normal = self.client.get("/live")
        self.assertEqual(before, self.world.state)
        self.assertLess(len(slim.data), len(normal.data))
        self.assertEqual(self.client.get("/live", headers={"X-Matuya-Visor": "otro"}).data,
                         normal.data)
        brief, full = slim.json, normal.json
        self.assertEqual(len(brief["steps"]), 10)
        self.assertEqual(brief["steps"][-8:], full["steps"])
        brief["steps"] = brief["steps"][-8:]
        for k in ("trust", "favors"):
            self.assertNotIn(k, brief["lab"])
            self.assertIn(k, full["lab"])
            full["lab"].pop(k)
        for person in full["lab"]["people"].values():
            for k in list(person):
                if k not in ("travel", "hours", "contacts", "ill"):
                    del person[k]
        self.assertNotIn("mounts", full)
        brief.pop("mounts", None)
        self.assertEqual(brief, full)
        self.assertNotIn("socialBook", full["lab"])
        self.assertNotIn("steps", before)

    def test_what_is_not_drawn_travels_summarised(self):
        # Un resumen que falla deja el mapa sin datos: se prueba con todas las opciones puestas y a medianoche.
        w = self.world
        for k in ("sinMagia", "selva", "abasto", "cementerio", "madera", "energia", "piramide", "bdiIntegral",
                  "cultivosBolivar", "hato", "linderos", "aperos", "bienestarAmplio", "cuentasFinca"):
            w.request(dict(op="lab", key=k, value=True), user="prueba")
        w.state["minute"] = 1435
        for _ in range(12):
            w.advance(checkpoint=False)
        r = self.client.get("/live", headers=VIEW)
        self.assertEqual(r.status_code, 200)
        for k, field in dict(madera="monte", hato="vacas", linderos="entries").items():
            self.assertIn(field, r.json[k])
        self.assertIn("inside", r.json["linderos"])
        self.assertIn("finca", r.json)
        self.assertNotIn("known", r.json["madera"])

    def test_registry_and_ledgers_have_their_own_address(self):
        w = self.world
        self.assertEqual(self.client.get("/civil").json, {"activo": False})
        self.assertEqual(self.client.get("/libros").json, {"activo": False})
        self.assertEqual(self.client.get("/civil?breve=1").json, {"activo": False})
        for k in ("libros", "registroCivil"):
            w.request(dict(op="lab", key=k, value=True), user="prueba")
        for _ in range(3):
            w.advance(checkpoint=False)
        for headers in ({}, VIEW):
            live = self.client.get("/live", headers=headers).json
            self.assertNotIn("libros", live)
            self.assertNotIn("civil", live)
        self.assertEqual(len(self.client.get("/civil").json["personas"]), len(w.state["civil"]["docs"]))
        full, brief = self.client.get("/civil").json, self.client.get("/civil?breve=1").json
        self.assertNotIn("personas", brief)
        self.assertEqual(brief["actas"], len(full["actas"]))
        self.assertEqual(brief["ultimas"], [{k: x[k] for k in ("acta", "tipo", "personas", "dia", "origen")}
                                            for x in full["actas"][:6]])
        self.assertEqual(brief["pendientes"], len(full["pendientes"]))
        for k in ("day", "minute", "funcionario", "atendiendo", "viajes", "perdidos"):
            self.assertEqual(brief[k], full[k])
        books = self.client.get("/libros").json["libros"]
        self.assertIn("tienda", [b["libro"] for b in books])
        self.assertEqual(self.client.get("/libros?libro=tienda").json["nombre"], "Tienda del pueblo")
        self.assertEqual(self.client.get("/libros?libro=casa:99999").status_code, 404)
        # La partida se guarda y se vuelve a abrir como cualquier otra.
        w.save()
        again = World(w.path, population=50)
        self.addCleanup(again.close)
        for _ in range(2):
            again.advance(checkpoint=False)
        lost = [r for rows in again.state["libros"]["lineas"].values() for r in rows if r[2] == "Sin anotar"]
        self.assertEqual(lost, [])

    def test_only_the_field_receives_changes_of_transport(self):
        self.world.mounts = [(3, {"C1": "Moto"}, []), (8, {}, [])]
        self.assertNotIn("mounts", self.client.get("/live").json)
        slim = self.client.get("/live", headers=VIEW)
        self.assertEqual(slim.json["mounts"], [[3, {"C1": "Moto"}, []], [8, {}, []]])
        cached = self.client.get("/live", headers={**VIEW, VERSION: slim.headers[VERSION]})
        self.assertEqual(cached.status_code, 204)
        self.assertNotIn("mounts", self.world.state)

    def test_stopped_clock_invalidates_unchanged_tick(self):
        release = Event()
        clock = Thread(target=release.wait)
        clock.start()
        try:
            client = application(self.world, clock).test_client()
            self.world.state["paused"] = True
            before = client.get("/live", headers=VIEW)
            version = {**VIEW, VERSION: before.headers[VERSION]}
            self.assertIsNone(before.json["error"])
            self.assertEqual(client.get("/live", headers=version).status_code, 204)
            self.assertTrue(client.get("/healthz").json["ok"])
        finally:
            release.set()
            clock.join()
        stopped = client.get("/live", headers=version)
        self.assertEqual(stopped.status_code, 200)
        self.assertNotEqual(stopped.headers[VERSION], before.headers[VERSION])
        self.assertEqual(stopped.json["tick"], before.json["tick"])
        self.assertEqual(stopped.json["error"], "Reloj detenido")
        self.assertEqual(client.get("/live").json["error"], "Reloj detenido")
        self.assertEqual(client.get("/healthz").status_code, 503)
        self.assertEqual(client.get("/healthz").json["error"], "Reloj detenido")
        self.assertNotIn("error", self.world.state)
        self.assertIsNone(self.world.error)
        self.world.error = "Error del motor"
        self.assertEqual(client.get("/live", headers=VIEW).json["error"], self.world.error)

    def test_versions_and_cache_are_independent(self):
        with patch("deploy.live_lab", wraps=live_lab) as extract:
            full = self.client.get("/live")
            normal = {VERSION: full.headers[VERSION]}
            brief = self.client.get("/live", headers={**VIEW, **normal})
            short = {VERSION: brief.headers[VERSION]}
            self.assertNotEqual(normal, short)
            self.assertEqual(self.client.get("/live", headers=normal).status_code, 204)
            self.assertEqual(self.client.get("/live", headers={**VIEW, **short}).status_code, 204)
            self.assertEqual(self.client.get("/live", headers=short).data, full.data)
            gz = self.client.get("/live", headers={**VIEW, "Accept-Encoding": "gzip"})
            self.assertIn("X-Matuya-Visor", gz.vary)
            self.assertEqual(gzip.decompress(gz.data), brief.data)
            self.assertEqual(extract.call_count, 2)
            self.world.advance(checkpoint=False)
            for old in (normal, {**VIEW, **short}):
                r = self.client.get("/live", headers=old)
                self.assertEqual(r.json["tick"], brief.json["tick"] + 1)
                self.assertNotEqual(r.headers[VERSION], old[VERSION])
            self.assertEqual(extract.call_count, 4)

    def test_commands_still_require_their_own_header(self):
        change = dict(op="pause", value=True)
        self.assertEqual(self.client.post("/live", headers=VIEW, json=change).status_code, 403)
        result = self.client.post("/live", headers={**VIEW, "X-Campo": "1"}, json=change)
        self.assertTrue(result.json["paused"])
        self.assertNotIn("trust", result.json["lab"])
        general = self.client.get("/live").json
        self.assertTrue(general["paused"])
        self.assertIn("trust", general["lab"])
