"""Pruebas de cobertura, conservación y pagos por presencia."""
from unittest import TestCase
from copy import deepcopy
from unittest.mock import patch
from campo import municipal, bonds
from campo.evidence import stream


class Services(TestCase):
    def setUp(self):
        self.staff = {"Docencia": "C1", "Barrido": "C2", "Recolección": "C3"}
        self.by = {
            f"C{i}": dict(uid=f"C{i}", id=i, age=32, x=0, y=5.5, absent=False,
                          careDuty=False, houseTask=0, outing="", assignment="",
                          action="En camino", cash=1, earnings=0)
            for i in range(1, 5)
        }
        self.w = dict(day=1, minute=421, homes=[], farmers=list(self.by.values()),
                      life={"attendance": {"day": 1, "present": 37}},
                      lab=dict(seed=381, flags={"socialLife": True},
                               socialBook=dict(staff=self.staff, until=8),
                               people={str(i): dict(skill=.5, ill=0) for i in range(1, 5)}),
                      society=dict(state=dict(budget=.04)))

    def test_substitute(self):
        child = dict(action="En la escuela", skill=0)
        self.w["homes"] = [dict(relatives=[child])]
        self.by["C1"]["careDuty"] = True
        municipal.appoint(self.w, self.by, bonds.JOBS)
        self.assertEqual(self.by["C4"]["assignment"], "Enseñando")
        municipal.account(self.w, bonds.JOBS)
        self.assertEqual(self.w["municipal"]["taught"], 0)
        self.by["C1"]["careDuty"] = False
        self.by["C4"].update(assignment="", action="Enseñando")
        self.w["minute"] += 1
        municipal.appoint(self.w, self.by, bonds.JOBS)
        municipal.account(self.w, bonds.JOBS)
        self.assertEqual(self.w["municipal"]["teacher"], "C4")
        self.assertEqual(self.by["C4"]["cash"], 1.02)
        self.assertEqual(child["lastTeacher"], "C4")
        self.assertAlmostEqual(child["skill"], 0.0004 / 300)

    def test_two_steps(self):
        s = municipal.prepare(self.w, self.by)
        z = s["zones"]["Plaza"]
        z["loose"] = s["generated"] = 1
        municipal.appoint(self.w, self.by, bonds.JOBS)
        self.by["C2"]["action"] = "Barriendo"
        municipal.account(self.w, bonds.JOBS)
        self.assertEqual((z["loose"], z["bags"], s["removed"]), (0, 1, 0))
        for a in self.by.values():
            a.update(assignment="", action="En camino")
        self.w["minute"] += 1
        municipal.appoint(self.w, self.by, bonds.JOBS)
        self.by["C3"]["action"] = "Recogiendo residuos"
        municipal.account(self.w, bonds.JOBS)
        self.assertEqual((z["loose"], z["bags"], s["removed"]), (0, 0, 1))
        self.assertAlmostEqual(self.w["society"]["state"]["budget"], 0)
        self.assertAlmostEqual(sum(a["cash"] for a in self.by.values()), 4.04)

    def test_origen_sin_transeuntes_y_sin_duplicar_el_minuto(self):
        self.w["minute"] = 360
        with patch("campo.municipal.stream") as rng:
            rng.return_value.random.return_value = .25
            s = municipal.prepare(self.w, {})
            self.assertEqual(s["generated"], 1)
            self.assertEqual(s["wasteSample"], {"Mercado": "F"})
            self.assertEqual(s["wasteFlow"]["quiet"], 1)
            self.assertEqual(s["wasteFlow"]["last"]["Mercado"]["crowd"], 0)
            saved = deepcopy(s)
            municipal.prepare(self.w, {})
            self.assertEqual(s, saved)
            self.assertEqual(rng.call_count, 5)
            for minute in (361, 1199, 1200, 1215):
                self.w["minute"] = minute
                municipal.prepare(self.w, {})
            self.assertEqual(s["generated"], 1)

    def test_afluencia_escolar_y_procedencia_de_guardado_anterior(self):
        s = municipal.prepare(self.w, self.by)
        s.pop("wasteFlow")
        z = s["zones"]["Colegio"]
        z["loose"] = s["generated"] = 3
        self.w["minute"] = 420
        with patch("campo.municipal.stream") as rng:
            rng.return_value.random.return_value = .1
            municipal.prepare(self.w, {})
        self.assertEqual(s["wasteFlow"]["since"], 420)
        self.assertEqual(s["wasteFlow"]["activity"], 4)
        self.assertEqual(s["wasteFlow"]["background"], 5)
        self.assertEqual(s["wasteFlow"]["quiet"], 4)
        self.assertEqual(s["wasteSample"]["Colegio"], "???FAAAA")
        self.assertEqual(z["loose"], 8)
        self.w.update(day=2, minute=0)
        municipal.prepare(self.w, {})
        self.assertFalse(s["wasteFlow"]["last"])
        self.assertEqual(s["wasteSample"]["Colegio"], "???FAAAA")
        self.assertEqual(s["generated"], 12)

    def test_balance_y_sorteos_originales_con_muestra_acotada(self):
        self.w["life"]["attendance"] = {}
        by = {n: dict(x=0, y=5.5, indoors=n>=16) for n in range(30)}
        expected = dict.fromkeys(municipal.SITES, 0)
        for minute in range(360, 1200, 15):
            self.w["minute"] = minute
            s = municipal.prepare(self.w, by)
            for site in expected:
                r = stream(self.w, "waste", 1, minute, site).random()
                expected[site] += int(r < (.5 if site == "Mercado" else .2))
                if site in ("Plaza", "Alcaldía"):
                    expected[site] += 2
                self.assertEqual(s["zones"][site]["loose"], expected[site])
                self.assertLessEqual(len(s["wasteSample"].get(site, "")), 32)
        self.assertEqual(s["generated"], sum(expected.values()))
        flow = s["wasteFlow"]
        self.assertEqual(flow["background"] + flow["activity"], s["generated"])
        self.assertEqual(flow["activity"], 224)

    def test_barrido_confirmado_retiro_y_muestra(self):
        self.w["minute"] = 435
        with patch("campo.municipal.stream") as rng:
            rng.return_value.random.return_value = .1
            municipal.prepare(self.w, {})
        s = self.w["municipal"]
        s["target"] = {"Barrido": "Plaza"}
        municipal.appoint(self.w, self.by, bonds.JOBS)
        p = self.by["C2"]
        p.update(action="Barriendo", x=12)
        municipal.account(self.w, bonds.JOBS)
        self.assertEqual(s["wasteSample"]["Plaza"], "F")
        self.assertEqual(s["zones"]["Plaza"]["bags"], 0)
        p.update(x=0)
        municipal.account(self.w, bonds.JOBS)
        self.assertEqual(s["wasteSample"]["Plaza"], "")
        self.assertEqual(s["zones"]["Plaza"]["bags"], 1)
        self.assertEqual(s["working"]["Barrido"], p["uid"])
        self.assertEqual(s["generated"]-s["removed"], sum(
            z["loose"]+z["bags"] for z in s["zones"].values()))
