"""Energía de una ZNI: cupo fijo, planta, medidores y factura (opción `energia`)."""

import unittest
from unittest.mock import patch

from campo import energia, externo
from test_plaza import world, person


def town(n=20, cash=500.0, **flags):
    w = world(energia=True, **flags)
    w["farmers"] = [dict(person(i, i, cash=cash), uid=f"C{i}", age=40, indoors=True) for i in range(1, n + 1)]
    from campo.evidence import profile
    for a in w["farmers"]:
        a.pop("_traits")
        profile(w, a).update(curiosity=0.0, ambition=0.0, skill=.5)
    w["homes"] = [dict(id=i, x=float(i), y=0.0, waterOK=True, powerDemand=3.0, relatives=[{}] * 4, members=[i], pantry={})
                  for i in range(1, n + 1)]
    w["village"] = dict(assets={"Red eléctrica": dict(condition=100)})
    w["society"]["state"] = dict(enabled=True, budget=0.0)
    w["weather"] = dict(rain=0.0, rs=18.0)
    w["rural"] = dict(stored=30, capacity=60)
    w["day"], w["minute"] = 10, 0
    return w


def run(w, days=1, history=None, each=None):
    for _ in range(days):
        for t in range(1440):
            w["minute"] = t
            energia.observe(w, history)
            if each:
                each(w)
        w["day"] += 1


def steady(f):
    return patch.object(energia, "FAULTS_YEAR", 0.0)(f)


class Energia(unittest.TestCase):
    def test_off_changes_nothing(self):
        w = town()
        w["lab"]["flags"]["energia"] = False
        run(w)
        self.assertNotIn("energia", w)

    def test_the_quota_follows_the_size_of_the_town(self):
        for n, hours, kwh in ((50, 6, 50), (51, 8, 72), (164, 10, 96), (301, 24, 800)):
            w = dict(homes=[{}] * n, minute=0)
            self.assertEqual(energia.quota(w), (hours, kwh))
            minutes = 0
            for w["minute"] in range(1440):
                minutes += energia.service(w)
            self.assertEqual(minutes, hours * 60)

    @steady
    def test_what_is_generated_equals_what_is_used(self):
        w = town()
        for i in range(5):
            energia.meter(w["homes"][i])["panel"] = 1.0
        run(w, 2)
        t = energia.state(w)["total"]
        self.assertGreater(t["solar"], 0)
        self.assertAlmostEqual(t["diesel"] + t["solar"], t["casas"] + t["publico"] + t["talleres"] + t["perdidas"], places=4)

    @steady
    def test_the_day_never_sells_more_than_the_quota(self):
        w = town()
        with patch.object(energia, "SCREEN", 2.0):
            run(w)
        t = energia.state(w)["today"]
        self.assertAlmostEqual(t["vendido"], energia.daily(w), places=3)
        self.assertLess(t["servicio"], 360)
        self.assertEqual(energia.state(w)["why"], "cupo agotado")

    def test_a_home_with_light_all_day_uses_what_the_region_uses(self):
        w = town(n=301)
        kwh = 0.0
        for w["minute"] in range(0, 1440, 15):
            kwh += energia.load(w, w["homes"][0], 5) * .25
        # La fuente mide casas sin tanto lavado al mediodía; se acepta un margen del 10 %.
        self.assertGreater(30 * kwh, 183 * .9)
        self.assertLess(30 * kwh, 195 * 1.1)

    @steady
    def test_fuel_burns_and_without_it_there_is_no_light(self):
        w = town()
        energia.state(w).update(fuel=1.0, cash=0.0)
        run(w)
        st = energia.state(w)
        self.assertEqual(st["fuel"], 0.0)
        self.assertAlmostEqual(st["today"]["galones"], 1.0, places=2)
        self.assertGreater(st["today"]["falla"], 0)
        kinds = [e["text"] for e in w["lab"]["outbox"] if e["kind"] == "faltante"]
        self.assertTrue(any("ACPM" in t for t in kinds))

    @steady
    def test_the_company_buys_fuel_and_the_truck_waits_for_the_road(self):
        w = town()
        energia.state(w).update(fuel=5.0, cash=300.0)
        with patch("campo.via.closed", return_value=True):
            run(w, 6)
            self.assertIsNotNone(energia.state(w)["truck"])
        run(w)
        st = energia.state(w)
        self.assertIsNone(st["truck"])
        self.assertGreater(st["fuel"], 5.0)
        self.assertGreater(externo.summary(w)["salidas"]["ACPM para la planta"], 0)

    @steady
    def test_money_is_conserved(self):
        w = town()
        before = sum(a["cash"] for a in w["farmers"]) + energia.state(w)["cash"]
        run(w, 60)
        x = externo.summary(w, 400)
        after = sum(a["cash"] for a in w["farmers"]) + energia.state(w)["cash"]
        self.assertAlmostEqual(after - before, x["saldo"], delta=.05)
        self.assertIn("subsidio de energía para la ZNI", x["entradas"])

    @steady
    def test_two_unpaid_bills_suspend_and_paying_restores(self):
        w = town(n=60, cash=0.0)
        run(w, 60)
        h = w["homes"][0]
        self.assertTrue(h["luz"]["corte"])
        energia.supply(w, w["homes"], w["village"])
        self.assertFalse(h["powerOK"])
        w["farmers"][0]["cash"] = 500.0
        run(w, 28)
        self.assertFalse(h["luz"]["corte"])
        self.assertEqual(h["luz"]["deuda"], 0.0)

    @steady
    def test_someone_must_walk_to_the_plant(self):
        w = town()
        w["town"] = dict(half=62, pitch=5.6, rings=10, core=5)
        w["fabricas"] = dict(plants={}, residues=[0, 0], log={})
        p = energia.plant(w)
        self.assertEqual(len(energia.walls(w)), 1)
        people = {a["id"]: a for a in w["farmers"]}

        def step(go):
            for a in w["farmers"]:
                a["assignment"] = a["action"] = ""
            energia.schedule(w, people)
            for a in w["farmers"]:
                if a["assignment"] and go:
                    self.assertEqual((a["destX"], a["destY"]), (p["workX"], p["workY"]))
                    a["action"] = a["assignment"]

        run(w, each=lambda w: step(False))
        self.assertEqual(energia.state(w)["today"].get("servicio", 0), 0)
        self.assertTrue(all(h["luz"]["sinHoy"] for h in w["homes"]))
        before = sum(a["cash"] for a in w["farmers"])
        # Con cupo de sobra el turno completo depende solo de que alguien encienda la planta.
        with patch.object(energia, "bills"), patch.object(energia, "QUOTA", ((300, 6, 500.0),)):
            run(w, 2, each=lambda w: step(True))
        day = energia.state(w)["today"]
        self.assertEqual(day["servicio"], 360)
        self.assertAlmostEqual(sum(a["cash"] for a in w["farmers"]) - before, energia.WAGE)

    @steady
    def test_a_storm_fells_a_post_and_the_mill_sells_another(self):
        w = town(madera=True)
        w["fabricas"] = dict(plants={"aserradero-0": dict(kind="aserradero", owner=1, side=0, x=1.0, y=1.0, stock=50.0,
                                                          sold=0.0, income=0.0)})
        w["weather"]["rain"] = 80.0
        with patch.object(energia, "STORM_FALL", 1.0):
            run(w)
        w["weather"]["rain"] = 0.0
        self.assertEqual(energia.state(w)["fault"]["kind"], "poste")
        run(w, 2)
        self.assertIsNone(energia.state(w)["fault"])
        self.assertAlmostEqual(w["farmers"][0]["cash"], 514.0)

    @steady
    def test_panels_light_the_home_outside_the_service(self):
        w = town(n=60)
        energia.meter(w["homes"][0]).update(panel=1.0, bat=2.0)
        w["minute"] = 90
        energia.observe(w)
        now = energia.state(w)["now"]
        self.assertEqual((now["conLuz"], now["diesel"]), (1, 0.0))

    @steady
    def test_panels_need_money_and_will(self):
        w = town(n=60, cash=3000.0)
        from campo.evidence import profile
        h, team = w["homes"][0], [w["farmers"][0]]
        m = energia.meter(h)
        energia.consider(w, h, m, team)
        self.assertEqual(m["panel"], 0.0)
        profile(w, team[0]).update(curiosity=1.0, ambition=.9)
        energia.consider(w, h, m, team)
        self.assertEqual(m["panel"], energia.PANEL_KW)
        self.assertAlmostEqual(team[0]["cash"], 3000 - energia.INSTALL - energia.PANEL_COST)

    @steady
    def test_water_flow_adds_up_to_the_day(self):
        w = town()
        run(w)
        self.assertAlmostEqual(energia.state(w)["today"]["agua"], 100 * energia.WATER_PERSON, delta=.5)

    @steady
    def test_the_history_keeps_the_day_and_each_meter(self):
        import tempfile
        from pathlib import Path
        from campo.history import History
        with tempfile.TemporaryDirectory() as tmp:
            history = History(Path(tmp) / "h.sqlite")
            w = town(n=3)
            run(w, 2, history)
            self.assertIsNone(history.error)
            self.assertEqual(history.db.execute("SELECT count(*) FROM medidores").fetchone()[0], 3)
            diesel, casas = history.db.execute("SELECT diesel_kwh, casas_kwh FROM energia").fetchone()
            self.assertGreater(diesel, casas)


if __name__ == "__main__":
    unittest.main()
