"""Velorio, entierro y visitas (opción `cementerio`)."""

import sqlite3
import unittest
from types import SimpleNamespace

from campo import cementerio, madera
from test_plaza import world, person


def town(n=12, cash=100.0, **flags):
    w = world(cementerio=True, **flags)
    w["lab"]["flags"]["plaza"] = False
    w["farmers"] = [dict(person(i, 1 if i <= 3 else 2, cash=cash), uid=f"C{i}", age=40) for i in range(1, n + 1)]
    from campo.evidence import profile
    for a in w["farmers"]:
        a.pop("_traits")
        profile(w, a).update(solidarity=1.0, duty=1.0, tradition=1.0)
    w["homes"] = [dict(id=i, x=10.0 * i, y=0.0, relatives=[], members=[], pantry={}) for i in (1, 2)]
    w["town"] = dict(rings=6, pitch=5.6, core=5)
    from campo.town import ring
    cells = list(ring(6))
    w["plots"] = [dict(x=x, y=y) for x, y in cells[2:]]
    w["day"], w["minute"] = 10, 600
    w["lab"]["socialBook"] = dict(people={f"C{i}": dict(links={"C1": 1} if i > 3 else {}) for i in range(1, n + 1)})
    return w


def day(w, go=lambda a: True, start=0, end=1440):
    for t in range(start, end):
        w["minute"] = t
        for a in w["farmers"]:
            a["assignment"] = a["action"] = ""
        cementerio.schedule(w, {a["id"]: a for a in w["farmers"]})
        for a in w["farmers"]:
            a["action"] = a["assignment"] if go(a) else ""
        cementerio.observe(w)
    w["day"] += 1


def die(w, uid="C1"):
    a = next(a for a in w["farmers"] if a["uid"] == uid)
    cementerio.died(w, a, w["homes"][a["home"] - 1], "vejez")
    w["farmers"].remove(a)


class Cementerio(unittest.TestCase):
    def test_off_changes_nothing(self):
        w = town()
        w["lab"]["flags"]["cementerio"] = False
        die(w)
        day(w)
        self.assertNotIn("cementerio", w)
        self.assertEqual(cementerio.walls(w), ())

    def test_site_is_a_free_cell_with_a_gate(self):
        w = town()
        s = cementerio.site(w)
        self.assertNotIn((s["x"], s["y"]), [(z["x"], z["y"]) for z in w["plots"]])
        self.assertEqual(len(cementerio.walls(w)[0]), 5)

    def test_wake_burial_and_grave(self):
        w = town()
        die(w)
        f = cementerio.state(w)["funerals"][0]
        self.assertEqual(f["kin"], [2, 3])
        self.assertEqual(len(f["guests"]), 9)
        day(w, start=600)
        self.assertTrue(f["came"])
        before = sum(a["cash"] for a in w["farmers"])
        day(w)
        st = cementerio.state(w)
        self.assertEqual(st["funerals"], [])
        g = st["graves"][0]
        self.assertEqual((g["uid"], g["coffin"], g["buried"]), ("C1", "de fuera", 11))
        self.assertGreaterEqual(g["present"], cementerio.BEARERS)
        self.assertAlmostEqual(before - sum(a["cash"] for a in w["farmers"]), cementerio.COFFIN_AWAY)

    def test_only_those_with_a_bond_are_told(self):
        w = town()
        w["lab"]["socialBook"]["people"]["C9"]["links"] = {}
        die(w)
        self.assertNotIn(9, cementerio.state(w)["funerals"][0]["guests"])

    def test_nobody_comes_and_the_burial_waits(self):
        w = town()
        die(w)
        day(w, start=600)
        day(w, go=lambda a: False)
        self.assertEqual(cementerio.state(w)["graves"], [])
        self.assertEqual(cementerio.state(w)["funerals"][0]["bury"], 12)

    def test_mourners_help_a_poor_family(self):
        w = town(cash=0.0)
        for a in w["farmers"]:
            a["cash"] = 100.0 if a["id"] > 3 else 40.0 if a["id"] == 2 else 0.0
        die(w)
        day(w, start=600)
        before = sum(a["cash"] for a in w["farmers"])
        day(w)
        self.assertEqual(cementerio.state(w)["graves"][0]["coffin"], "de fuera")
        self.assertAlmostEqual(before - sum(a["cash"] for a in w["farmers"]), cementerio.COFFIN_AWAY)
        self.assertTrue(all(a["cash"] >= 0 for a in w["farmers"]))

    def test_without_money_there_is_a_shroud(self):
        w = town(cash=0.0)
        die(w)
        day(w, start=600)
        day(w)
        self.assertEqual(cementerio.state(w)["graves"][0]["coffin"], "sábana")

    def test_the_sawmill_makes_the_coffin(self):
        w = town(madera=True)
        w["fabricas"] = dict(plants={"aserradero-0": dict(kind="aserradero", owner=12, side=0, x=1.0, y=1.0, stock=50.0,
                                                          sold=0.0, income=0.0)}, residues=[0, 0], log={})
        die(w)
        day(w, start=600)
        before = sum(a["cash"] for a in w["farmers"])
        day(w)
        self.assertEqual(cementerio.state(w)["graves"][0]["coffin"], "del pueblo")
        self.assertAlmostEqual(before, sum(a["cash"] for a in w["farmers"]))
        self.assertEqual(w["fabricas"]["plants"]["aserradero-0"]["stock"], 50.0 - madera.COFFIN_UNITS)

    def test_family_visits_and_leaves_flowers(self):
        w = town()
        die(w)
        day(w, start=600)
        day(w)
        for _ in range(8):
            day(w)
        g = cementerio.state(w)["graves"][0]
        self.assertIn("visited", g)
        self.assertGreater(g["flowers"], g["visited"])

    def test_past_deaths_come_from_the_history_once(self):
        w = town()
        cementerio.site(w)
        db = sqlite3.connect(":memory:")
        db.execute("CREATE TABLE hitos(persona, hogar, dia, minuto, tipo, detalle)")
        db.executemany("INSERT INTO hitos VALUES(?,?,?,?,?,?)", [
            ("C90", 1, 3, 5, "fallecimiento", "C90 · 73 años"), ("R7", 2, 5, 5, "fallecimiento", "Abuela"),
            ("C2", 2, 5, 5, "cumpleaños", "")])
        for _ in range(2):
            cementerio.past(w, SimpleNamespace(db=db))
        graves = cementerio.state(w)["graves"]
        self.assertEqual([(g["uid"], g["age"], g["day"]) for g in graves], [("C90", 73, 3), ("R7", None, 5)])
        self.assertEqual(len({g["spot"] for g in graves}), 2)


if __name__ == "__main__":
    unittest.main()
