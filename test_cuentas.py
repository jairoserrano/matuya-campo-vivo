"""Autenticación y roles de Matuya: cuentas propias, lector y admin, registro de actividad."""

import threading
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase

from campo.cuentas import Cuentas, MAX_FAILS, Rechazo


class FakeWorld:
    def __init__(self):
        self.lock = threading.RLock()
        self.state = dict(tick=1, day=1, minute=480, farmers=[], paused=False)
        self.revision = 0
        self.error = None
        self.capacity = None
        self.commands = []

    def request(self, command=None, user=None):
        self.commands.append((command, user))
        self.revision += 1


class Store(TestCase):
    def setUp(self):
        self.tmp = TemporaryDirectory()
        self.c = Cuentas(Path(self.tmp.name) / "c.sqlite")
        self.c.crear("ana", "clave-segura-1", "admin")

    def tearDown(self):
        self.c.close()
        self.tmp.cleanup()

    def test_secrets_are_not_stored_in_clear(self):
        token = self.c.entrar("ana", "clave-segura-1")
        raw = Path(self.c.path).read_bytes() + b"".join(
            p.read_bytes() for p in Path(self.tmp.name).glob("c.sqlite-*")
        )
        self.assertNotIn(b"clave-segura-1", raw)
        self.assertNotIn(token.encode(), raw)

    def test_lockout_after_failures(self):
        for _ in range(MAX_FAILS):
            with self.assertRaises(Rechazo):
                self.c.entrar("ana", "mala-clave-000")
        with self.assertRaisesRegex(Rechazo, "Demasiados"):
            self.c.entrar("ana", "clave-segura-1")

    def test_last_admin_cannot_be_removed(self):
        with self.assertRaisesRegex(Rechazo, "administrador"):
            self.c.cambiar_rol("ana", "lector")
        with self.assertRaisesRegex(Rechazo, "administrador"):
            self.c.activar("ana", False)

    def test_deactivation_and_reset_close_sessions(self):
        self.c.crear("beto", "clave-segura-2", "lector")
        token = self.c.entrar("beto", "clave-segura-2")
        self.assertEqual(self.c.sesion(token)["rol"], "lector")
        self.c.fijar_clave("beto", "clave-segura-3", por="ana")
        self.assertIsNone(self.c.sesion(token))
        token = self.c.entrar("beto", "clave-segura-3")
        self.c.activar("beto", False, por="ana")
        self.assertIsNone(self.c.sesion(token))
        with self.assertRaises(Rechazo):
            self.c.entrar("beto", "clave-segura-3")

    def test_session_expires(self):
        now = [1000.0]
        c = Cuentas(Path(self.tmp.name) / "c.sqlite", clock=lambda: now[0])
        token = c.entrar("ana", "clave-segura-1")
        self.assertIsNotNone(c.sesion(token))
        now[0] += 13 * 3600
        self.assertIsNone(c.sesion(token))
        c.close()

    def test_weak_password_and_bad_name_rejected(self):
        with self.assertRaises(Rechazo):
            self.c.crear("carla", "corta", "lector")
        with self.assertRaises(Rechazo):
            self.c.crear("Carla<script>", "clave-segura-9", "lector")


class Web(TestCase):
    def setUp(self):
        from deploy import application

        self.tmp = TemporaryDirectory()
        self.c = Cuentas(Path(self.tmp.name) / "c.sqlite")
        self.c.crear("ana", "clave-segura-1", "admin")
        self.c.crear("beto", "clave-segura-2", "lector")
        self.world = FakeWorld()
        app = application(self.world, threading.Thread(), None, self.c)
        app.testing = True
        self.client = app.test_client()
        self.H = {"X-Campo": "1"}

    def tearDown(self):
        self.c.close()
        self.tmp.cleanup()

    def test_parameters_panel_reader_sees_admin_edits(self):
        self.world.state["lab"] = dict(flags=dict(baldios=True), params={"via.CUT": 120.0})
        self.login("beto", "clave-segura-2")
        d = self.client.get("/parametros").get_json()
        self.assertFalse(d["admin"])
        cut = next(p for p in d["params"] if p["key"] == "via.CUT")
        self.assertEqual((cut["value"], cut["changed"], cut["default"]), (120.0, True, 80.0))
        self.assertTrue(d["flags"]["baldios"])
        self.client.post("/logout", headers=self.H)
        self.login("ana", "clave-segura-1")
        self.assertTrue(self.client.get("/parametros").get_json()["admin"])

    def login(self, user, password):
        return self.client.post("/login", json=dict(usuario=user, clave=password), headers=self.H)

    def test_everything_requires_session(self):
        r = self.client.get("/campo.html")
        self.assertEqual(r.status_code, 302)
        self.assertIn("/login.html?next=/campo.html", r.headers["Location"])
        self.assertEqual(self.client.get("/live").status_code, 401)
        self.assertEqual(self.client.get("/history/horas.csv").status_code, 401)
        self.assertEqual(self.client.get("/campo.js").status_code, 401)
        self.assertEqual(self.client.get("/login.html").status_code, 200)

    def test_health_only_from_the_server(self):
        from types import SimpleNamespace

        self.world.bridge = SimpleNamespace(proc=SimpleNamespace(poll=lambda: None))
        self.world.history = None
        r = self.client.get("/healthz", environ_base={"REMOTE_ADDR": "172.17.0.1"})
        self.assertNotEqual(r.status_code, 401)
        r = self.client.get("/healthz", environ_base={"REMOTE_ADDR": "172.17.0.1"},
                            headers={"X-Forwarded-For": "203.0.113.9"})
        self.assertEqual(r.status_code, 401)

    def test_cookie_flags(self):
        r = self.login("beto", "clave-segura-2")
        self.assertEqual(r.status_code, 200)
        cookie = r.headers["Set-Cookie"]
        for flag in ("HttpOnly", "Secure", "SameSite=Lax"):
            self.assertIn(flag, cookie)

    def test_reader_sees_but_cannot_change(self):
        self.login("beto", "clave-segura-2")
        self.assertEqual(self.client.get("/live").status_code, 200)
        self.assertEqual(self.client.get("/sesion").get_json(), dict(usuario="beto", rol="lector", visita=False))
        r = self.client.post("/live", json=dict(op="pause", value=True), headers=self.H)
        self.assertEqual(r.status_code, 403)
        self.assertFalse(self.world.commands)
        self.assertEqual(self.client.get("/admin.html").status_code, 403)
        self.assertEqual(self.client.get("/admin/usuarios").status_code, 403)

    def test_admin_changes_are_attributed(self):
        self.login("ana", "clave-segura-1")
        r = self.client.post("/live", json=dict(op="pause", value=True), headers=self.H)
        self.assertEqual(r.status_code, 200)
        self.assertEqual(self.world.commands, [(dict(op="pause", value=True), "ana")])
        log = self.c.registro()
        self.assertTrue(any(e["accion"] == "cambio" and e["usuario"] == "ana" for e in log))

    def test_cross_site_post_rejected(self):
        self.login("ana", "clave-segura-1")
        r = self.client.post("/live", json=dict(op="pause", value=True))
        self.assertEqual(r.status_code, 403)
        r = self.client.post("/live", json=dict(op="pause", value=True),
                             headers={"X-Campo": "1", "Origin": "https://evil.example"})
        self.assertEqual(r.status_code, 403)
        self.assertFalse(self.world.commands)

    def test_same_origin_behind_apache(self):
        self.login("ana", "clave-segura-1")
        r = self.client.post("/live", json=dict(op="pause", value=True), headers={
            "X-Campo": "1", "Origin": "https://wps.jairoserrano.dev",
            "X-Forwarded-Host": "wps.jairoserrano.dev", "X-Forwarded-Proto": "https",
            "X-Forwarded-For": "203.0.113.9"})
        self.assertEqual(r.status_code, 200)
        self.assertTrue(any(e["ip"] == "203.0.113.9" for e in self.c.registro()))

    def test_admin_manages_accounts(self):
        self.login("ana", "clave-segura-1")
        r = self.client.post("/admin/usuarios", headers=self.H,
                             json=dict(accion="crear", usuario="carla", rol="lector", clave="clave-segura-4"))
        self.assertEqual(r.status_code, 200)
        self.assertIn("carla", [u["usuario"] for u in r.get_json()])
        r = self.client.post("/admin/usuarios", headers=self.H, json=dict(accion="rol", usuario="ana", rol="lector"))
        self.assertEqual(r.status_code, 400)
        self.assertTrue(any(e["accion"] == "crear usuario" and e["usuario"] == "ana" for e in self.c.registro()))

    def test_guided_tour_only_first_time(self):
        self.login("beto", "clave-segura-2")
        self.assertFalse(self.client.get("/sesion").get_json()["visita"])
        self.client.post("/cuenta/visita", headers=self.H)
        self.assertTrue(self.client.get("/sesion").get_json()["visita"])
        self.assertEqual(self.client.get("/campo.html").headers["Cache-Control"], "no-cache, private")

    def test_logout_ends_session(self):
        self.login("beto", "clave-segura-2")
        self.client.post("/logout", headers=self.H)
        self.assertEqual(self.client.get("/live").status_code, 401)

    def test_page_views_are_logged(self):
        self.login("beto", "clave-segura-2")
        self.client.get("/fuentes.html")
        self.assertTrue(any(e["accion"] == "ver" and e["detalle"] == "/fuentes.html" for e in self.c.registro()))

    def test_without_accounts_app_is_unchanged(self):
        from deploy import application

        app = application(FakeWorld(), threading.Thread(), None, None)
        client = app.test_client()
        self.assertEqual(client.get("/live").status_code, 200)


class Published(TestCase):
    def test_apache_rule_covers_every_viewer_file(self):
        """Un nombre con varios puntos, como ktx-parse.module.js, también llega a la aplicación."""
        import re

        root = Path(__file__).parent
        for name in ("matuya-cuentas.htaccess", "matuya.htaccess"):
            lines = (root / "ops" / name).read_text().splitlines()
            rule = next(x.split()[1] for x in lines if x.endswith("http://127.0.0.1:8772/$1 [P,END]"))
            for p in (root / "web").rglob("*"):
                if p.is_file() and not any(k.startswith(".") for k in p.relative_to(root).parts):
                    path = p.relative_to(root / "web").as_posix()
                    self.assertRegex(path, re.compile(rule), name)
            for bad in (".htaccess", "../deploy.py", "vendor/../../deploy.py", "vendor/.git", "a..b"):
                self.assertNotRegex(bad, re.compile(rule), name)
