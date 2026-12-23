"""Un gobierno que responde (opción `respuesta`)."""

import unittest
from unittest.mock import patch

from campo import respuesta, gobierno
from test_plaza import world, person


def town(n=20, budget=0.0, cash=100.0):
    w = world(respuesta=True, gobierno=True)
    w["lab"]["flags"]["plaza"] = False
    w["farmers"] = [dict(person(i, i, cash=cash), uid=f"C{i}") for i in range(1, n + 1)]
    w["homes"] = [dict(id=i, side=0, x=float(i), y=0.0, waterOK=False, powerOK=True, relatives=[], members=[i],
                       pantry={}, food=dict(need=5.0, missing=0.0)) for i in range(1, n + 1)]
    for a in w["farmers"]:
        a.pop("_traits")
    w["society"]["state"] = dict(enabled=True, budget=budget)
    w["village"] = dict(assets={"Acueducto": dict(condition=0.0, x=2, y=8)}, contracts={})
    w["lab"]["segments"] = [dict(condition=.38)]
    w["fabricas"] = dict(plants={"b": dict(kind="bloquera", owner=1, side=0, x=4.0, y=3.0, stock=1000.0, sold=0.0, income=0.0)})
    g = gobierno.state(w)
    g.update(mayor="C2", termStart=0)
    g["items"]["obras"] = budget
    return w


def total(w):
    st = respuesta.state(w)
    tank = len(st["tank"]["homes"]) * respuesta.TANK_PRICE if st["tank"] else 0
    return (sum(a["cash"] for a in w["farmers"]) + w["society"]["state"]["budget"] + sum(p["fund"] for p in st["promises"])
            + sum(b["fund"] for b in st["boards"].values()) + tank)


def approve(w, topic="obras:acueducto"):
    gobierno.state(w)["petitions"].append(dict(topic=topic, item="obras", day=w["day"], signatures=5))


def day(w, go=True):
    w["day"] += 1
    for t in [360, *range(480, 720)]:
        w["minute"] = t
        for a in w["farmers"]:
            a["assignment"] = a["action"] = ""
        respuesta.schedule(w, {a["id"]: a for a in w["farmers"]})
        for a in w["farmers"]:
            a["action"] = a["assignment"] if go else ""
        respuesta.observe(w)


class Respuesta(unittest.TestCase):
    def test_dry_days_become_an_assembly(self):
        w = town()
        for _ in range(respuesta.DRY_DAYS - 1):
            day(w)
        self.assertEqual(gobierno.state(w)["assemblies"], [])
        day(w)
        self.assertEqual(gobierno.state(w)["assemblies"][0]["topic"], "obras:acueducto")

    def test_budget_pays_the_work(self):
        w = town(budget=500.0)
        approve(w)
        day(w)
        p = respuesta.state(w)["promises"][0]
        self.assertEqual((p["state"], p["source"]), ("en obra", "presupuesto"))
        for _ in range(4):
            day(w)
        self.assertEqual(w["village"]["assets"]["Acueducto"]["condition"], 100)
        self.assertFalse(respuesta.state(w)["done"][0]["broken"])

    def test_without_budget_neighbours_pay_work_and_keep_a_board(self):
        w = town()
        approve(w)
        um = total(w)
        with patch.object(respuesta, "TANK_HOMES", 999):
            for _ in range(20):
                day(w)
                self.assertAlmostEqual(total(w), um)
        self.assertEqual(w["village"]["assets"]["Acueducto"]["condition"], 100)
        board = respuesta.state(w)["boards"]["Acueducto"]
        self.assertGreater(len(board["homes"]), 5)
        self.assertGreater(w["fabricas"]["plants"]["b"]["income"], 0)

    def test_poor_town_waits_for_the_department_and_protests(self):
        w = town(cash=1.0)
        approve(w)
        for _ in range(9):
            day(w)
        p = respuesta.state(w)["promises"][0]
        self.assertEqual(p["state"], "gestión")
        for _ in range(respuesta.PROMISE_DAYS):
            day(w)
        self.assertTrue(p["broken"])
        self.assertTrue(any("protestan" in x["text"] for x in p["log"]))
        self.assertLess(min(respuesta.state(w)["trust"].values()), .5)

    def test_nobody_goes_nothing_gets_built(self):
        w = town(budget=500.0)
        approve(w)
        for _ in range(10):
            day(w, go=False)
        self.assertEqual(w["village"]["assets"]["Acueducto"]["condition"], 0)

    def test_tank_truck_is_paid_and_fetched(self):
        w = town()
        um = total(w)
        for _ in range(respuesta.DRY_DAYS + 1):
            day(w)
        self.assertEqual(respuesta.state(w)["tank"]["served"], 20)
        self.assertTrue(w["homes"][0]["waterOK"])
        self.assertAlmostEqual(total(w), um - 20 * respuesta.TANK_PRICE)

    def test_a_dry_home_stops_paying(self):
        w = town()
        respuesta.state(w)["boards"]["Acueducto"] = dict(homes=[1, 2], fund=0.0, since=w["day"] - respuesta.FEE_DAYS)
        w["homes"][0]["quejas"] = dict(agua=20, luz=0, hambre=0)
        w["homes"][1]["quejas"] = dict(agua=0, luz=0, hambre=0)
        respuesta.fees(w)
        self.assertEqual(respuesta.state(w)["boards"]["Acueducto"]["homes"], [2])


if __name__ == "__main__":
    unittest.main()
