"""Cultivos parametrizados, herramientas, bienestar ampliado y cuentas de la finca."""

import unittest

from campo import amplio, aperos, cultivos, finca
from campo.agro import Agronomy, PROFILES


class Cultivos(unittest.TestCase):
    def setUp(self):
        self.addCleanup(cultivos.unregister)

    def grow(self, crop, dry=None):
        agro = Agronomy()
        z = dict(crop=crop, water=80, fertility=100.0, version=1)
        agro.plant(z)
        z["fertility"] = 100.0
        for d in range(PROFILES[crop]["days"]):
            z.update(water=80 if dry is None or not dry[0] <= d < dry[1] else 0, fertility=100.0, pest=False)
            agro.day(z, dict(rain=0, et=0, cultivosBolivar=True, contagio=True))
        return z["biomass"]

    def test_a_full_cycle_without_stress_gives_the_yield_of_bolivar(self):
        for crop, c in cultivos.DATA["bolivar"].items():
            if crop in PROFILES:
                self.assertAlmostEqual(self.grow(crop), c["kg"], delta=c["kg"] * 0.002)

    def test_drought_in_the_middle_costs_more_than_at_the_start(self):
        whole = self.grow("corn")
        early, middle = whole - self.grow("corn", (0, 20)), whole - self.grow("corn", (50, 70))
        self.assertGreater(middle, 4 * early)

    def test_a_new_crop_is_only_a_row_of_data(self):
        w = dict(minute=0, lab=dict(flags=dict(cultivosBolivar=True)), homes=[dict(id=1, pantry=dict(corn=1.0))],
                 society=dict(groups=[dict(stock={})], market=dict(prices={})), shop=dict(stock={}, prices={}))
        cultivos.ready(w)
        self.assertEqual(w["homes"][0]["pantry"]["ahuyama"], 0.0)
        self.assertGreater(w["society"]["market"]["prices"]["ahuyama"], 0)
        self.assertAlmostEqual(self.grow("ahuyama"), 9200, delta=20)

    def test_off_leaves_the_tables_alone(self):
        w = dict(minute=0, lab=dict(flags={}))
        cultivos.ready(w)
        self.assertNotIn("ahuyama", PROFILES)
        self.assertEqual(cultivos.reference(w, "corn"), 4500)


def farm(**flags):
    farmers = [dict(id=i, uid=f"C{i}", home=i, cash=100.0, x=0.0, y=0.0) for i in (1, 2)]
    return dict(day=10, tick=1, minute=600, farmers=farmers, homes=[dict(id=1, relatives=[]), dict(id=2, relatives=[])],
                plots=[dict(x=0.0, y=0.0, crop="corn", owner=1, tenant=0, prep=600)], shop=dict(cash=0.0),
                society=dict(market=dict(prices=dict(corn=2.0))),
                externo=dict(entradas={}, salidas={}, dias=[]),
                lab=dict(seed=1, flags=dict(sinMagia=True, **flags), people={"1": dict(contacts=[2]), "2": dict(contacts=[1])},
                         outbox=[], events=[], counts={}))


class Aperos(unittest.TestCase):
    def test_the_tool_is_paid_comes_later_and_can_be_lent(self):
        w = farm(aperos=True)
        w["homes"][1]["pestDay"] = 9
        self.assertEqual(aperos.wants(w, w["homes"][1]), "fumigadora")
        self.assertTrue(aperos.buy(w, w["farmers"][1]))
        self.assertAlmostEqual(200 - sum(a["cash"] for a in w["farmers"]), 16.0)
        self.assertAlmostEqual(w["shop"]["cash"] + w["externo"]["salidas"]["herramienta agrícola"], 16.0)
        self.assertIsNone(aperos.own(w, w["homes"][1], "fumigadora"))
        w["day"] += aperos.DELIVERY
        self.assertTrue(aperos.spray(w, w["plots"][0], w["farmers"][0]))  # se la presta su conocida
        self.assertEqual(w["homes"][1]["aperos"]["fumigadora"]["left"], aperos.LIFE["fumigadora"] - 1)

    def test_by_hand_it_fails_about_half_of_the_time(self):
        w = farm(aperos=True)
        ok = 0
        for t in range(400):
            w["tick"] = t
            ok += aperos.spray(w, w["plots"][0], w["farmers"][0])
        self.assertAlmostEqual(ok / 400, aperos.HAND, delta=0.08)

    def test_the_brush_cutter_burns_fuel_that_someone_pays(self):
        w = farm(aperos=True)
        w["homes"][0]["aperos"] = {"guadaña": dict(ready=0, left=2)}
        self.assertEqual(aperos.boost(w, w["plots"][0], [1], 1), aperos.FASTER - 1)
        self.assertAlmostEqual(w["farmers"][0]["cash"], 100 - aperos.FUEL)
        aperos.boost(w, w["plots"][0], [1], 1)
        self.assertEqual(w["homes"][0]["aperos"], {})


class Medidas(unittest.TestCase):
    def test_sovereignty_counts_only_what_the_town_grew(self):
        h = dict(food=dict(need=10.0, missing=1.0, bank=2.0), receipt=dict(purchased=3.0))
        self.assertAlmostEqual(amplio.sovereignty(h), 0.4)

    def test_education_mixes_school_days_and_skill(self):
        w = farm(bienestarAmplio=True)
        w["lab"]["people"]["1"]["skill"] = 0.6
        w["homes"][0]["relatives"] = [dict(age=9, school=8, missed=2), dict(age=2)]
        self.assertAlmostEqual(amplio.education(w, w["homes"][0]), 0.7)

    def test_farm_accounts_add_labour_seed_and_inputs(self):
        w = farm(cuentasFinca=True)
        z = w["plots"][0]
        z["cuentas"] = True
        finca.work(w, z, 480)
        finca.spend(w, z, "abono", 8.0)
        finca.harvest(w, 0, "corn", 1000.0)
        r = finca.report(w)["corn"]
        self.assertEqual((r["valor"], r["jornales"], r["costo"]), (2000.0, 1.0, 52.0))  # 4 de jornal, 8 de abono, 40 de semilla
        self.assertAlmostEqual(r["equilibrio"], 0.052)
        self.assertNotIn("labor", z)

    def test_what_was_already_growing_has_no_known_cost(self):
        w = farm(cuentasFinca=True)
        w["plots"][0].update(crop="corn")
        finca.observe(w)
        finca.harvest(w, 0, "corn", 1000.0)
        self.assertEqual(finca.report(w)["corn"], dict(n=0, parciales=1, kg=1000, valor=2000.0))
        finca.work(w, w["plots"][0], 480)
        finca.harvest(w, 0, "corn", 800.0)
        r = finca.report(w)["corn"]
        self.assertEqual((r["n"], r["parciales"], r["kg"], r["jornales"]), (1, 1, 800, 1.0))

    def test_a_restart_just_before_midnight_finds_the_new_crops(self):
        import json
        import tempfile
        from pathlib import Path
        from campo import agro, yuca
        from campo.live import World
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "mundo.json"
            first = World(path, population=10)
            first.close()
            w = json.loads(json.dumps(first.state))
            w.update(minute=1439, cultivosReady=True, yucaReady=True)
            path.write_text(json.dumps(w))
            cultivos.unregister()
            yuca.unregister()
            self.addCleanup(yuca.unregister)
            self.addCleanup(cultivos.unregister)
            World(path, autosave=False).close()
            self.assertIn("ahuyama", agro.PROFILES)
            self.assertIn("cassava", agro.PROFILES)



if __name__ == "__main__":
    unittest.main()
