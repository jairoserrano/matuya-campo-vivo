"""Salud con consecuencias (opción `saludReal`)."""

import unittest
from unittest.mock import patch

from campo import respuesta, salud
from test_plaza import world, person, money


def clinic(water=True, budget=0.0, staff=True):
    w = world(saludReal=True)
    w["lab"]["flags"]["plaza"] = False
    w["weather"] = dict(rain=0.0)
    w["society"]["state"] = dict(enabled=True, budget=budget)
    w["lab"]["dynamics"] = dict(deaths=0, partners={})
    for h in w["homes"]:
        h.update(relatives=[], members=[h["id"]], waterOK=water, health=100.0)
    w["homes"][0]["relatives"] = [dict(uid="R1", age=3, role="Hija")]
    if staff:
        w["farmers"][1].update(action="Atendiendo consulta", x=-16.0, y=8.0)
    return w


def ill(w, uid="C1", kind="diarrea", severity=.5, home=1):
    salud.state(w)["cases"][uid] = dict(kind=kind, since=w["day"], severity=severity, treated=0, home=home,
                                        until=w["day"] + 9, tried=0, seen=0)
    return salud.state(w)["cases"][uid]


def tick(w, t):
    w["minute"] = t
    w["tick"] += 1
    a = w["farmers"][0]
    a["assignment"] = a["action"] = ""
    salud.schedule(w, {x["id"]: x for x in w["farmers"]})
    if a["assignment"]:
        a.update(action=a["assignment"], x=a["destX"], y=a["destY"])
    salud.observe(w)


class Contagio(unittest.TestCase):
    def count(self, kind, days=400, **kw):
        w = clinic(**kw)
        w["farmers"] = [dict(person(i, 1), uid=f"C{i}") for i in range(1, 60)]
        n = 0
        for d in range(days):
            w["day"] += 1
            before = dict(salud.state(w)["today"])
            with patch.object(salud, "die", return_value=False):
                salud.day(w)
            n += salud.state(w)["today"].get(kind, 0)
        return n

    def test_no_water_brings_more_diarrhoea(self):
        self.assertGreater(self.count("diarrea", water=False), 2.5 * self.count("diarrea", water=True))

    def test_no_rain_no_dengue(self):
        self.assertEqual(self.count("dengue"), 0)

    def test_hunger_makes_the_most_fragile_ill(self):
        w = clinic()
        w["homes"][0].update(nutrition=62.0, food=dict(need=5.0, missing=5.0))
        w["day"] += 1
        salud.day(w)
        self.assertEqual(salud.state(w)["cases"]["R1"]["kind"], "desnutrición")

    def test_off_keeps_the_world(self):
        w = clinic()
        w["lab"]["flags"]["saludReal"] = False
        salud.day(w)
        self.assertNotIn("saludReal", w)
        self.assertTrue(salud.birth(w, w["homes"][0]))


class Puesto(unittest.TestCase):
    def run_day(self, w):
        w["homes"][0]["postFaith"] = 1.0
        with patch.object(salud, "stream") as s:
            s.return_value.random.return_value = 0.0
            for t in range(420, 720):
                tick(w, t)

    def test_treatment_uses_a_dose(self):
        w = clinic()
        c = ill(w)
        salud.state(w)["stock"] = 2
        self.run_day(w)
        self.assertEqual(salud.state(w)["stock"], 1)
        self.assertTrue(c["treated"])
        self.assertAlmostEqual(c["severity"], .2)
        self.assertGreater(w["homes"][0]["boils"], w["day"])

    def test_without_dose_family_pays_and_waits(self):
        w = clinic()
        c = ill(w)
        um = money(w)
        self.run_day(w)
        self.assertFalse(c["treated"])
        self.assertAlmostEqual(money(w), um - salud.DOSE)
        w["day"] += 1
        w["minute"] = 360
        salud.observe(w)
        self.assertTrue(c["treated"])

    def test_nobody_attending_lowers_faith_in_the_post(self):
        w = clinic(staff=False)
        ill(w)
        self.run_day(w)
        w["minute"] = 1020
        salud.observe(w)
        self.assertAlmostEqual(w["homes"][0]["postFaith"], .85)
        self.assertEqual(salud.state(w)["today"]["unattended"], 1)

    def test_a_child_is_taken_by_an_adult(self):
        w = clinic()
        c = ill(w, "R1")
        salud.state(w)["stock"] = 1
        self.run_day(w)
        self.assertTrue(c["treated"])

    def board(self, fund=0.0, homes=(1,)):
        """Un puesto que arregló un convite tiene junta de usuarios."""
        w = clinic()
        w["lab"]["flags"].update(respuesta=True, gobierno=True)
        b = dict(homes=list(homes), fund=fund, since=w["day"])
        respuesta.state(w)["boards"]["Centro de salud"] = b
        return w, b

    def consult(self, w):
        ill(w)
        salud.state(w)["visits"]["C1"] = dict(who=1, home=1, kind="diarrea", severity=.5, arrived=w["tick"], minutes=0)
        v = salud.state(w)["visits"]["C1"]
        salud.attend(w, "C1", v, w["farmers"][0], w["farmers"][1])

    def test_members_told_there_is_no_medicine_make_the_board_buy(self):
        w, b = self.board(fund=6.0)
        salud.supply(w)
        self.assertEqual(b["fund"], 6.0)  # nadie le ha contado nada a la junta
        self.consult(w)
        self.assertEqual(b["told"], 1)
        salud.supply(w)
        self.assertEqual(salud.state(w)["kit"], 1)
        self.assertAlmostEqual(b["fund"], 6.0 - salud.DOSE)
        self.assertEqual(b["told"], 0)

    def test_an_outsider_does_not_tell_the_board(self):
        w, b = self.board(fund=6.0, homes=(2,))
        self.consult(w)
        self.assertFalse(b.get("told"))

    def test_the_kit_treats_today_and_the_fund_recovers(self):
        w, b = self.board()
        salud.state(w)["kit"] = 1
        cash = w["farmers"][0]["cash"]
        self.consult(w)
        self.assertEqual(salud.state(w)["kit"], 0)
        self.assertEqual(salud.state(w)["cases"]["C1"]["treated"], w["day"])
        self.assertAlmostEqual(b["fund"], salud.DOSE)
        self.assertAlmostEqual(cash - w["farmers"][0]["cash"], salud.DOSE)

    def test_a_member_without_money_gets_the_dose_and_an_outsider_does_not(self):
        for homes, left in (((1,), 0), ((2,), 1)):
            w, b = self.board(homes=homes)
            salud.state(w)["kit"] = 1
            w["farmers"][0]["cash"] = 0.0
            self.consult(w)
            self.assertEqual(salud.state(w)["kit"], left)
            self.assertEqual(b["fund"], 0)

    def test_public_doses_go_first(self):
        w, b = self.board()
        salud.state(w).update(stock=1, kit=1)
        self.consult(w)
        self.assertEqual((salud.state(w)["stock"], salud.state(w)["kit"]), (0, 1))

    def test_public_stock_needs_budget(self):
        w = clinic(budget=9.0)
        salud.supply(w)
        self.assertEqual(salud.state(w)["stock"], 6)
        self.assertAlmostEqual(w["society"]["state"]["budget"], 0)


class Parto(unittest.TestCase):
    def losses(self, controls, staff):
        lost = 0
        for i in range(1500):
            w = clinic()
            w["day"] = i
            w["village"] = dict(contracts={"Medicina": {}} if staff else {})
            w["farmers"][0].update(sex="F")
            w["homes"][0].update(dueDay=i, expectedParents=["C1"], controls=controls)
            with patch.object(salud, "die", return_value=True):
                lost += not salud.birth(w, w["homes"][0])
        return lost

    def test_care_saves_babies(self):
        self.assertGreater(self.losses(0, False), 3 * max(1, self.losses(4, True)))


if __name__ == "__main__":
    unittest.main()
