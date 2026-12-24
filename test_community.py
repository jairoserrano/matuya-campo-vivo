"""Pruebas integradas para la imagen de producción. Sin alterar la partida activa."""

import csv
import io
from pathlib import Path
import tempfile
import unittest
from campo.live import World
from campo.history import History


class Services(unittest.TestCase):
    def test_week(self):
        with tempfile.TemporaryDirectory() as tmp:
            w = World(Path(tmp) / "world.json", regional=True, population=50)
            w.history = History(Path(tmp) / "history.sqlite")
            try:
                w.history.save(w.state, "inicio", w.state)
                w.request(dict(op="seats", value=6))
                w.request(dict(op="appointments", value=3))
                for person in w.state["life"]["people"].values():
                    person["due"] = 1
                w.state.update(day=1, minute=419)
                w.advance()
                self.assertEqual(w.state["life"]["attendance"]["present"], 6)
                self.assertGreater(w.state["life"]["schoolMissed"], 0)
                for _ in range(660):
                    w.advance()
                self.assertTrue(0 < w.state["life"]["consultations"] <= 3)
                self.assertGreater(w.state["life"]["minutes"]["sport"], 0)
                for table, n in (
                    ("personas", 50),
                    ("veredas", 2),
                    ("vida", 1),
                    ("hogares", 20),
                ):
                    rows = list(
                        csv.reader(io.StringIO("".join(w.history.export(table, 1, 1))))
                    )
                    self.assertEqual(len(rows), n + 1)
                for day, kinds in [(6, ("school",)), (7, ("faith", "secular", "free"))]:
                    w.state.update(day=day, minute=839)
                    for _ in range(181):
                        w.advance()
                    for kind in kinds:
                        self.assertGreater(w.state["life"]["minutes"][kind], 0)
                print(
                    "Minutos de participación",
                    w.state["life"]["minutes"],
                    "consultas",
                    w.state["life"]["consultations"],
                )
                self.assertIsNone(w.history.error)
            finally:
                w.close()

    def test_http(self):
        try:
            from deploy import application
        except ImportError:
            self.skipTest("Solo imagen Docker")
        with tempfile.TemporaryDirectory() as tmp:
            w = World(Path(tmp) / "world.json", regional=True, population=50)
            w.history = History(Path(tmp) / "history.sqlite")
            try:
                w.history.save(w.state, "inicio", w.state)
                client = application(w, None).test_client()
                first = client.get("/live")
                hdr = {"X-Matuya-Version": first.headers["X-Matuya-Version"]}
                self.assertEqual(client.get("/live", headers=hdr).status_code, 204)
                self.assertEqual(
                    client.post(
                        "/live",
                        headers={"X-Campo": "1"},
                        json={"op": "seats", "value": 6},
                    ).status_code,
                    200,
                )
                self.assertEqual(
                    client.get("/live", headers=hdr).json["life"]["seats"], 6
                )
                self.assertIn(b"edicion", client.get("/history/eventos.csv").data)
                self.assertEqual(client.get("/history/invalida.csv").status_code, 404)
                print(
                    "Estado",
                    len(first.data),
                    "gzip",
                    len(client.get("/live", headers={"Accept-Encoding": "gzip"}).data),
                )
            finally:
                w.close()


class CierreConCosechas(unittest.TestCase):
    def test_daily_close_is_complete_after_a_harvest(self):
        """Una cosecha contada no puede dañar el resto del cierre de las 18:00."""
        with tempfile.TemporaryDirectory() as tmp:
            w = World(Path(tmp) / "world.json", regional=True, population=50)
            w.history = History(Path(tmp) / "history.sqlite")
            try:
                w.state.update(day=1, minute=1079)
                w.advance()  # deja listas las cuentas del día; el cierre sin cosechas ya pasa
                s = w.state
                s["finca"] = dict(yam=[dict(day=2, minuto=500, plot=3, kg=900.0, valor=50.0, jornales=4.0,
                                            semilla=2.0, insumos=1.0, dias=240, completa=True)])
                s["day"] = 2
                w.history.save(s)
                for table, n in (("cosechas", 1), ("veredas", 2), ("personas", 50), ("hogares", 20)):
                    rows = w.history.db.execute(f"SELECT count(*) FROM {table} WHERE dia=2").fetchone()[0]
                    self.assertEqual(rows, n, table)
            finally:
                w.close()


class ParcelaNueva(unittest.TestCase):
    def test_the_engine_keeps_working_when_a_new_parcel_is_opened(self):
        """Quien ya vivía en el pueblo debe poder mirar y recordar la parcela recién abierta."""
        from campo import selva
        with tempfile.TemporaryDirectory() as tmp:
            w = World(Path(tmp) / "world.json", regional=True, population=50)
            try:
                w.state.update(day=1, minute=480)
                w.advance()
                s = w.state
                n = len(s["plots"])
                a = s["farmers"][0]
                z = s["plots"][0]
                lot = dict(x=z["x"], y=z["y"], home=a["home"], worker=a["id"], soil="franco")
                i = selva.plot_from(s, lot)
                self.assertEqual(i, n)
                for f in s["farmers"]:
                    self.assertEqual((len(f["seen"]), len(f["last"])), (n + 1, n + 1))
                # Sembrada, urgente y abierta a todos: cada quien la compara con lo que recuerda.
                s["plots"][i].update(crop="corn", growth=50, urgent=True, alert=True)
                for _ in range(5):
                    w.advance()
                self.assertEqual(len(w.state["plots"]), n + 1)
            finally:
                w.close()


if __name__ == "__main__":
    unittest.main()
