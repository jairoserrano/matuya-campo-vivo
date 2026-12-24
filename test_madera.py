"""La madera tumbada se aprovecha (opción `madera`)."""

import unittest
from unittest.mock import patch

from campo import externo, fabricas, faenas, ferreteria, madera
from test_plaza import world, person


def town(n=8, cash=1000.0, work=9600.0, **flags):
    w = world(madera=True, selva=True, abasto=True, **flags)
    w["lab"]["flags"]["plaza"] = False
    w["farmers"] = [dict(person(i, 1 + (i > n // 2), cash=cash), uid=f"C{i}", age=40, community=0) for i in range(1, n + 1)]
    from campo.evidence import profile
    for a in w["farmers"]:
        a.pop("_traits")
        profile(w, a).update(ambition=.9, risk=.9, temperament=.9, tradition=.1)
    w["homes"] = [dict(id=i, side=0, x=20.0 * i, y=0.0, relatives=[], members=[], pantry={}, condition=10.0, tools=1)
                  for i in (1, 2)]
    w["selva"] = dict(lots={"50.00,0.00": dict(x=50.0, y=0.0, work=work, need=9600, stage="tala", home=None, left=10)})
    w["day"], w["minute"] = 10, 0
    w["shop"].update(cash=1000.0, hardware=dict(materiales=0.0))
    w["fabricas"] = dict(plants={}, residues=[0.0, 0.0], log={})
    return w


def run(w, start=0, end=1440, go=True):
    for t in range(start, end):
        w["minute"] = t
        people = {a["id"]: a for a in w["farmers"]}
        for a in w["farmers"]:
            a["assignment"] = a["action"] = ""
        madera.schedule(w, people)
        faenas.schedule(w, people)
        for a in w["farmers"]:
            if a["assignment"] and go:
                a.update(action=a["assignment"], x=a["destX"], y=a["destY"])
        madera.observe(w)
        faenas.observe(w)
        if t == 960:
            fabricas.day(w)
    w["day"] += 1


def mill(w, owner=1, **extra):
    p = dict(kind="aserradero", side=0, owner=owner, stock=0.0, made=0.0, sold=0.0, income=0.0, days=0, logs=0.0,
             scrap=0.0, x=0.0, y=5.0, workX=1.0, workY=5.0)
    p.update(extra)
    w["fabricas"]["plants"]["aserradero-0"] = p
    return p


class Madera(unittest.TestCase):
    def test_felled_forest_becomes_logs_and_rots(self):
        w = town(work=4800.0)
        madera.grow(w)
        l = w["selva"]["lots"]["50.00,0.00"]
        self.assertAlmostEqual(l["wood"], madera.VOLUME / 2)
        self.assertAlmostEqual(l["branches"], madera.VOLUME / 2 * madera.BRANCHES)
        madera.grow(w)
        self.assertAlmostEqual(l["wood"], madera.VOLUME / 2 * (1 - madera.ROT))
        l["work"] = 9600.0
        madera.grow(w)
        self.assertGreater(l["wood"], madera.VOLUME * .98)

    def test_old_felling_already_lost_part(self):
        w = town()
        w["day"] = 10 + 462
        madera.grow(w)
        self.assertAlmostEqual(w["selva"]["lots"]["50.00,0.00"]["wood"] / madera.VOLUME, .5, places=2)

    def test_only_who_passes_nearby_knows(self):
        w = town()
        madera.grow(w)
        w["farmers"][0].update(x=48.0, y=0.0)
        madera.look(w)
        self.assertEqual(len(madera.known(w, 1)), 1)
        self.assertEqual(madera.known(w, 2), [])

    def test_the_mill_needs_a_witness_money_and_a_permit(self):
        w = town()
        madera.grow(w)
        madera.invest(w)
        self.assertEqual(madera.state(w)["asked"], {})
        madera.state(w)["known"]["1"] = ["50.00,0.00"]
        madera.invest(w)
        r = madera.state(w)["asked"]["0"]
        self.assertEqual(r["state"], "trámite")
        self.assertEqual(madera.mills(w), [])
        w["day"] = r["due"]
        with patch.object(madera, "PERMIT_YES", 1.0), patch.object(fabricas, "place"):
            madera.answer(w)
        self.assertEqual(madera.mills(w)[0]["owner"], r["who"])
        a = next(a for a in w["farmers"] if a["id"] == r["who"])
        self.assertAlmostEqual(a["cash"], 1000 - madera.SAW_COST - madera.PERMIT_COST)
        self.assertAlmostEqual(sum(externo.summary(w)["salidas"].values()), madera.SAW_COST + madera.PERMIT_COST)

    def test_a_denied_permit_builds_nothing(self):
        w = town()
        madera.state(w)["asked"]["0"] = dict(who=1, day=10, due=10, state="trámite")
        with patch.object(madera, "PERMIT_YES", 0.0):
            madera.answer(w)
        self.assertEqual(madera.mills(w), [])
        self.assertEqual(madera.state(w)["asked"]["0"]["state"], "negado")

    def test_logs_are_hauled_sawn_and_sold(self):
        w = town()
        p = mill(w)
        madera.grow(w)
        madera.state(w)["known"]["1"] = ["50.00,0.00"]
        ferreteria.demand(w).append(dict(day=10, materiales=40.0))
        run(w)
        self.assertAlmostEqual(p["made"], madera.LOAD * madera.BOARD)
        self.assertAlmostEqual(p["scrap"], madera.LOAD * madera.SCRAP)
        self.assertAlmostEqual(ferreteria.state(w)["materiales"], madera.LOAD * madera.BOARD)

    def test_a_home_without_material_takes_its_own_within_the_limit(self):
        w = town()
        madera.grow(w)
        madera.state(w)["known"]["2"] = ["50.00,0.00"]
        run(w)
        self.assertNotIn("bodega", w["homes"][1])
        w["homes"][1]["lackDay"] = w["day"] - 1
        run(w)
        # Lo que trajo en la mañana menos las siete unidades que gastó por la tarde en la casa.
        self.assertAlmostEqual(w["homes"][1]["bodega"]["materiales"], madera.OWN_LOAD * madera.BOARD * madera.OWN_SHARE - 7)
        madera.state(w)["own"]["2"]["m3"] = madera.OWN_YEAR
        w["homes"][1]["bodega"]["materiales"] = 0.0
        w["day"] += 10
        w["homes"][1]["lackDay"] = w["day"]
        run(w)
        self.assertEqual(w["homes"][1]["bodega"]["materiales"], 0.0)

    def test_every_home_cooks_with_something_paid_or_gathered(self):
        w = town()
        madera.grow(w)
        w["homes"][0]["cocina"] = dict(gas=1, kg=0.0, cold=0)
        w["homes"][1]["cocina"] = dict(gas=0, kg=0.0, cold=0)
        madera.state(w)["known"]["2"] = ["50.00,0.00"]
        for a in w["farmers"]:
            if a["home"] == 2:
                a["cash"] = 1.0
        run(w)
        self.assertEqual(w["homes"][0]["cocina"]["gas"], madera.GAS_DAYS)
        self.assertAlmostEqual(externo.summary(w)["salidas"]["gas propano"], madera.GAS_PRICE)
        self.assertAlmostEqual(w["homes"][1]["cocina"]["kg"], madera.FIRE_TRIP)

    def test_a_home_with_nothing_is_a_signal(self):
        w = town(cash=0.0)
        w["homes"][0]["cocina"] = w["homes"][1]["cocina"] = None
        for h in w["homes"]:
            h["cocina"] = dict(gas=0, kg=0.0, cold=0)
        madera.kitchen(w)
        self.assertEqual([e["kind"] for e in w["lab"]["outbox"]], ["faltante"] * 2)

    def test_the_power_company_pays_for_the_post(self):
        w = town()
        p = mill(w, stock=40.0)
        company = dict(cash=100.0)
        self.assertTrue(madera.post(w, company))
        self.assertAlmostEqual(w["farmers"][0]["cash"], 1000 + madera.POST_PRICE)
        self.assertAlmostEqual(company["cash"], 100 - madera.POST_PRICE)
        self.assertAlmostEqual(p["stock"], 40 - madera.POST_UNITS)
        self.assertFalse(madera.post(w, company))

    def test_the_family_repairs_the_house_with_what_it_brought(self):
        w = town()
        h = w["homes"][0]
        h["bodega"] = dict(materiales=7.2)
        w["homes"][1]["condition"] = 90.0
        run(w, 810, 960)
        # Siete unidades de diez minutos; la fracción se queda guardada.
        self.assertAlmostEqual(h["bodega"]["materiales"], 0.2)
        self.assertAlmostEqual(h["condition"], 10.0 + 7 * ferreteria.POINTS_PER_UNIT)
        self.assertEqual(h["lackDay"], 10)
        self.assertEqual(madera.summary(w)["usos"]["arreglos_unidades"], 7)

    def test_the_owner_of_a_workshop_does_not_leave_it_to_repair_the_house(self):
        w = town()
        mill(w, owner=1)
        w["homes"][0]["bodega"] = dict(materiales=5.0)
        w["minute"] = 850
        madera.schedule(w, {a["id"]: a for a in w["farmers"]})
        self.assertNotEqual(w["farmers"][0].get("assignment"), madera.FIX)
        self.assertEqual(w["farmers"][1]["assignment"], madera.FIX)

    def test_an_unfinished_trip_keeps_its_load_for_the_next_day(self):
        w = town()
        p = mill(w)
        madera.grow(w)
        p["haul"] = dict(day=9, lot="50.00,0.00", leg=2, minutes=45, m3=0.4)
        w["minute"] = 400
        a = w["farmers"][0]
        madera.schedule(w, {a["id"]: a for a in w["farmers"]})
        self.assertEqual(a["assignment"], madera.DRAG)
        a["action"] = a["assignment"]
        madera.observe(w)
        self.assertAlmostEqual(p["logs"], 0.4)

    def test_who_already_brought_logs_saws_in_the_morning(self):
        w = town()
        p = mill(w, logs=0.4, haul=dict(day=10, lot="50.00,0.00", leg=3, minutes=45, m3=0.4))
        ferreteria.demand(w).append(dict(day=10, materiales=40.0))
        run(w, 480, 780)
        self.assertEqual(p["worked"], fabricas.WORK_FULL)
        w["day"] -= 1
        fabricas.day(w)
        self.assertAlmostEqual(p["made"], 0.4 * madera.BOARD)



if __name__ == "__main__":
    unittest.main()
