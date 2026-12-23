"""Abastecimiento (opción `abasto`): si la tienda no tiene, el hogar compra al productor local,
sustituye abono por compost o encarga pagando por adelantado; alguien va a recogerlo."""

import unittest

from campo import abasto, ferreteria, fabricas, faenas


def world(on=True, shop_cash=0.0):
    farmers = [
        dict(id=1, home=1, cash=100.0, earnings=0.0),
        dict(id=2, home=2, cash=5.0, earnings=0.0),  # dueño de la compostera y la bloquera
    ]
    w = dict(
        tick=0, day=10, minute=600,
        lab=dict(seed=1, flags=dict(sinMagia=True, abasto=on), events=[], outbox=[], counts={}, people={}),
        shop=dict(cash=shop_cash, stock={}),
        homes=[dict(id=1, side=0, x=0.0, y=0.0, compost=0.0), dict(id=2, side=0, x=5.0, y=0.0)],
        farmers=farmers,
        plots=[dict(x=10.0, y=0.0, crop="corn", fertility=30.0, owner=1, ownerHome=1, tenant=0)],
        fabricas=dict(plants={
            "compostera-0": dict(kind="compostera", owner=2, side=0, x=3.0, y=3.0, stock=20.0, sold=0.0, income=0.0),
            "bloquera-0": dict(kind="bloquera", owner=2, side=0, x=4.0, y=3.0, stock=50.0, sold=0.0, income=0.0),
        }),
    )
    return w


def money(w):
    return sum(a["cash"] for a in w["farmers"]) + w["shop"]["cash"] + w["shop"].get("anticipos", 0.0)


class Directo(unittest.TestCase):
    def test_blocks_bought_from_the_local_plant_when_the_shop_has_none(self):
        w = world()
        before = money(w)
        got = ferreteria.buy(w, "materiales", 10, [w["farmers"][0]], "Reparación", 1)
        self.assertEqual(got, 0.0)  # nada en mano todavía: hay que ir a recogerlo
        self.assertAlmostEqual(w["farmers"][1]["cash"], 5.0 + 10 * fabricas.BLOCK_PRICE)
        self.assertAlmostEqual(w["fabricas"]["plants"]["bloquera-0"]["stock"], 40.0)
        self.assertAlmostEqual(money(w), before)  # el dinero solo cambia de manos
        self.assertNotIn("faltante", w["lab"]["counts"])
        e = abasto.state(w)["errands"]
        self.assertEqual((e[0]["item"], e[0]["place"], e[0]["qty"]), ("materiales", "bloquera", 10))

    def test_off_reports_the_shortage(self):
        w = world(on=False)
        ferreteria.buy(w, "materiales", 10, [w["farmers"][0]], "Reparación", 1)
        self.assertEqual(w["lab"]["counts"].get("faltante"), 1)
        self.assertEqual(w["fabricas"]["plants"]["bloquera-0"]["stock"], 50.0)
        self.assertNotIn("abasto", w)

    def test_compost_replaces_missing_fertilizer(self):
        w = world()
        ferreteria.buy(w, "abono", 2, [w["farmers"][0]], "Abono", 1)
        e = abasto.state(w)["errands"]
        self.assertEqual(e[0]["item"], "compost")
        self.assertEqual(e[0]["qty"], 2 * abasto.COMPOST_PER_ABONO)
        self.assertEqual(abasto.state(w)["orders"], [])
        # Ya va en camino: no se vuelve a comprar.
        ferreteria.buy(w, "abono", 2, [w["farmers"][0]], "Abono", 1)
        self.assertEqual(len(abasto.state(w)["errands"]), 1)


class Encargo(unittest.TestCase):
    def test_order_paid_in_advance_arrives_next_day(self):
        w = world()
        del w["fabricas"]["plants"]["compostera-0"]
        before = money(w)
        ferreteria.buy(w, "abono", 2, [w["farmers"][0]], "Abono", 1)
        o = abasto.state(w)["orders"]
        self.assertEqual(o[0]["qty"], 2)
        self.assertAlmostEqual(w["shop"]["anticipos"], 2 * ferreteria.ITEMS["abono"]["price"])
        self.assertAlmostEqual(money(w), before)
        ferreteria.restock(w)  # mismo día: todavía no
        self.assertEqual(abasto.state(w)["errands"], [])
        w["day"] += 1
        ferreteria.restock(w)
        margin = 2 * (ferreteria.ITEMS["abono"]["price"] - ferreteria.ITEMS["abono"]["cost"])
        self.assertAlmostEqual(w["shop"]["cash"], margin)
        self.assertAlmostEqual(w["shop"]["anticipos"], 0.0)
        e = abasto.state(w)["errands"][0]
        self.assertEqual((e["place"], e["qty"]), ("tienda", 2))


class Recoger(unittest.TestCase):
    def walk(self, w, a):
        abasto.schedule(w, {x["id"]: x for x in w["farmers"]})
        a["action"] = a["assignment"]
        abasto.observe(w)
        for k in ("assignment", "action"):
            a.pop(k, None)

    def test_someone_walks_to_the_plant_and_home_then_it_is_spread(self):
        w = world()
        ferreteria.buy(w, "abono", 1, [w["farmers"][0]], "Abono", 1)
        a = w["farmers"][0]
        self.walk(w, a)  # va a la compostera
        self.assertEqual(abasto.state(w)["errands"][0]["leg"], 2)
        self.walk(w, a)  # vuelve a la casa
        self.assertEqual(abasto.state(w)["errands"], [])
        # La parcela del hogar (fertilidad 30) recibe el compost como faena de acarreo.
        jobs = faenas.state(w)["compost"]
        self.assertEqual(jobs[0]["plot"], 0)
        self.assertAlmostEqual(jobs[0]["points"], 4 * ferreteria.COMPOST_BAG_KG * ferreteria.FERTILITY_PER_COMPOST_KG)


class Consignacion(unittest.TestCase):
    def test_shop_without_cash_takes_on_consignment_and_pays_when_sold(self):
        w = world()
        p = w["fabricas"]["plants"]["compostera-0"]
        p["ready"] = 5.0
        self.assertGreater(fabricas.room(w, p), 0)
        owner = w["farmers"][1]
        fabricas.deliver(w, p, owner)
        stock = ferreteria.state(w)["compost"]
        self.assertGreater(stock, 0)
        self.assertEqual(owner["cash"], 5.0)  # todavía no le pagan
        ferreteria.buy(w, "compost", 2, [w["farmers"][0]], "Compost", 1)
        self.assertAlmostEqual(owner["cash"], 5.0 + 2 * fabricas.COMPOST_BAG_PRICE)
        self.assertAlmostEqual(w["shop"]["cash"], 2 * (ferreteria.ITEMS["compost"]["price"] - fabricas.COMPOST_BAG_PRICE))


    def test_sold_without_paying_becomes_a_debt_paid_as_cash_allows(self):
        w = world(shop_cash=3.0)
        w["shop"]["consigna"] = dict(materiales=[dict(owner=2, qty=50.0, price=0.28, day=5)])
        ferreteria.state(w)["materiales"] = 20.0  # 30 se vendieron sin pagarle a la bloquera
        before = money(w)
        ferreteria.settle(w)
        self.assertAlmostEqual(sum(x["qty"] for x in w["shop"]["consigna"]["materiales"]), 20)
        self.assertAlmostEqual(w["shop"]["porPagar"][0]["amount"], 30 * 0.28 - 3)
        self.assertAlmostEqual(w["farmers"][1]["cash"], 8.0)
        self.assertAlmostEqual(money(w), before)
        w["shop"]["cash"] = 10.0
        ferreteria.settle(w)
        self.assertEqual(w["shop"]["porPagar"], [])
        self.assertAlmostEqual(w["farmers"][1]["cash"], 5.0 + 30 * 0.28)
        ferreteria.settle(w)  # no se cobra dos veces
        self.assertAlmostEqual(w["farmers"][1]["cash"], 5.0 + 30 * 0.28)


class Obra(unittest.TestCase):
    def test_family_works_pay_the_block_producer(self):
        from campo import obras
        from test_obras import setup
        w = setup()
        w["lab"]["flags"].update(sinMagia=True, abasto=True)
        w["shop"] = dict(cash=0.0, stock={}, hardware=dict(materiales=10.0),
                         consigna=dict(materiales=[dict(owner=2, qty=10.0, price=fabricas.BLOCK_PRICE, day=1)]))
        maker = next(a for a in w["farmers"] if a["id"] == 2)
        before = maker["cash"]
        obras.prepare(w)
        due = obras.UNITS * fabricas.BLOCK_PRICE
        self.assertAlmostEqual(w["shop"]["hardware"]["materiales"], 10 - obras.UNITS)
        self.assertAlmostEqual(w["shop"]["consigna"]["materiales"][0]["qty"], 10 - obras.UNITS)
        self.assertAlmostEqual(maker["cash"], before + due)
        self.assertAlmostEqual(w["shop"]["cash"], obras.KIT / 100 - due)


class Bandera(unittest.TestCase):
    def test_flag_registered_off(self):
        from campo import lab
        self.assertIn("abasto", lab.FLAGS)
        self.assertFalse(lab.FLAGS["abasto"])


if __name__ == "__main__":
    unittest.main()
