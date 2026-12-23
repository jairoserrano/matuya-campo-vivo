"""Comida entre vecinos (opción `plaza`) y tienda con responsable (opción `tendero`)."""

import unittest

from campo import plaza, tendero, households, viajes


def person(i, home, cash=100.0, x=0.0, y=0.0, **traits):
    return dict(id=i, uid=f"C{i}", home=home, cash=cash, earnings=0.0, age=30, energy=90, x=x, y=y,
                action="", assignment="", _traits=traits)


def world(**flags):
    homes = [
        dict(id=1, side=0, x=-20.0, y=0.0, reserveDays=2, pantry=dict(yam=0.0, corn=0.0, beans=0.0),
             food=dict(need=5.0, missing=0.0)),
        dict(id=2, side=0, x=20.0, y=0.0, reserveDays=2, pantry=dict(yam=100.0, corn=0.0, beans=0.0),
             food=dict(need=5.0, missing=0.0)),
    ]
    farmers = [person(1, 1), person(2, 2, cash=5.0)]
    prices = dict(yam=0.6, corn=4.0, beans=7.0, rice=4.5, banana=1.3, cassava=4.0)
    w = dict(tick=0, day=10, minute=420, homes=homes, farmers=farmers, plots=[],
             shop=dict(cash=0.0, stock={}, markup=0.15, prices={k: v * 1.15 for k, v in prices.items()}),
             society=dict(market=dict(prices=prices), groups=[dict(cash=0.0)]),
             lab=dict(seed=1, flags=dict(sinMagia=True, plaza=True, **flags), events=[], outbox=[], counts={},
                      people={}, trust={}))
    from campo.evidence import profile
    for a in farmers:
        profile(w, a).update(social=.5, solidarity=.2, ambition=.5, trust=.6, risk=.5, contacts=[], **a.pop("_traits"))
    return w


def food(w):
    total = sum(sum(h["pantry"].values()) for h in w["homes"])
    st = plaza.state(w)
    total += sum(sum(s["stock"].values()) for s in st["stalls"]) + sum(sum(r["basket"].values()) for r in st["trips"])
    return total + sum(sum(s["stock"].values()) for s in w.get("tendero", {}).get("stores", []))


def money(w):
    return sum(a["cash"] for a in w["farmers"]) + w["shop"]["cash"] + sum(
        s["cash"] for s in w.get("tendero", {}).get("stores", []))


def minute(w, t):
    """Una persona obediente: va a donde la comprometen y llega en el minuto."""
    w["minute"] = t
    for a in w["farmers"]:
        a["assignment"] = a["action"] = ""
    plaza.schedule(w, {a["id"]: a for a in w["farmers"]})
    for a in w["farmers"]:
        if a["assignment"]:
            a.update(action=a["assignment"], x=a["destX"], y=a["destY"])
    plaza.observe(w)


def morning(w, end=720):
    for t in range(420, end):
        minute(w, t)


class Plaza(unittest.TestCase):
    def test_surplus_reaches_the_neighbour_and_nothing_is_created(self):
        w = world()
        kg, um = food(w), money(w)
        for t in range(420, 720):
            minute(w, t)
            self.assertAlmostEqual(food(w), kg)
            self.assertAlmostEqual(money(w), um)
        self.assertGreater(w["homes"][0]["pantry"]["yam"], 20)
        self.assertGreater(w["farmers"][1]["cash"], 5)
        self.assertEqual(plaza.state(w)["trips"], [])
        self.assertEqual(plaza.state(w)["stalls"], [])
        self.assertIn("2", plaza.memory(w["homes"][0])["sellers"])

    def test_seller_keeps_the_family_reserve(self):
        w = world()
        w["homes"][1]["pantry"]["yam"] = 20.0
        morning(w)
        self.assertGreaterEqual(w["homes"][1]["pantry"]["yam"], 10.0 - 1e-6)

    def test_nobody_knows_about_the_surplus_of_a_stranger(self):
        w = world(viajes=True)
        w["day"] = 8  # no hay mercado
        self.assertFalse(viajes.market_day(w))
        morning(w)
        self.assertEqual(sum(w["homes"][0]["pantry"].values()), 0)
        self.assertEqual(plaza.memory(w["homes"][0])["empty"], 1)

    def test_a_known_neighbour_sells_at_home(self):
        w = world(viajes=True)
        w["day"] = 8
        w["lab"]["people"]["1"]["contacts"] = [2]
        w["farmers"][1].update(x=20.0, y=0.0)
        morning(w)
        self.assertGreater(w["homes"][0]["pantry"]["yam"], 20)

    def test_without_cash_credit_is_paid_later(self):
        w = world()
        w["farmers"][0]["cash"] = 0.0
        morning(w)
        debt = plaza.state(w)["debts"][0]
        self.assertFalse(debt["labor"])
        self.assertAlmostEqual(sum(w["homes"][0]["pantry"].values()), 10.0)
        w["farmers"][0]["cash"] = 50.0
        w["day"] += plaza.CREDIT_DAYS
        um = money(w)
        plaza.collect(w)
        self.assertEqual(plaza.state(w)["debts"], [])
        self.assertAlmostEqual(money(w), um)
        self.assertGreater(w["farmers"][1]["cash"], 5)

    def test_without_trust_food_is_paid_with_work(self):
        w = world()
        w["farmers"][0]["cash"] = 0.0
        w["lab"]["people"]["2"]["trust"] = 0.1
        morning(w)
        self.assertTrue(plaza.state(w)["debts"][0]["labor"])
        for day in range(20):
            for t in range(840, 960):
                minute(w, t)
        self.assertEqual(plaza.state(w)["debts"], [])

    def test_unsold_seller_waits_longer_and_lowers_the_price(self):
        w = world()
        w["homes"][0]["pantry"]["yam"] = 12.0  # nadie busca
        morning(w)
        m = plaza.memory(w["homes"][1])
        self.assertEqual(m["pause"], 2)
        self.assertLess(m["ask"]["yam"], 1)
        self.assertAlmostEqual(w["homes"][1]["pantry"]["yam"], 100.0)

    def test_midnight_leaves_nothing_on_the_road(self):
        w = world()
        kg = food(w)
        morning(w, 440)
        w["day"] += 1
        w["minute"] = 0
        plaza.observe(w)
        self.assertEqual((plaza.state(w)["stalls"], plaza.state(w)["trips"]), ([], []))
        self.assertAlmostEqual(sum(sum(h["pantry"].values()) for h in w["homes"]), kg)

    def test_off_changes_nothing(self):
        w = world()
        w["lab"]["flags"]["plaza"] = False
        morning(w)
        self.assertNotIn("plaza", w)


class Tendero(unittest.TestCase):
    def shop(self, cash=0.0, **traits):
        w = world(tendero=True)
        w["village"] = dict(contracts={"Tienda": dict(uid="C1")})
        w["shop"].update(cash=cash, summary={}, day=0)
        w["lab"]["people"]["1"].update(traits)
        w["minute"] = tendero.CLOSING
        return w

    def test_only_needed_help_is_paid(self):
        w = self.shop(cash=1000)
        a, b = w["farmers"]
        self.assertTrue(tendero.hires(w, a, "Comercio"))
        self.assertFalse(tendero.hires(w, b, "Comercio"))
        self.assertFalse(tendero.hires(w, b, "Taller"))
        self.assertTrue(tendero.discouraged(w, w["lab"]["people"]["2"]))
        w["day"] += 1
        w["shop"]["cash"] = 10
        self.assertFalse(tendero.hires(w, a, "Comercio"))

    def test_keeper_puts_own_money_first_when_attached(self):
        w = self.shop(attachment=.9, duty=.9, risk=.1, ambition=.1)
        um = money(w)
        tendero.day(w)
        self.assertEqual(w["tendero"]["keeper"], "C1")
        self.assertAlmostEqual(w["shop"]["cash"], 25.0)
        self.assertAlmostEqual(money(w), um)

    def test_partner_must_be_met_and_convinced(self):
        w = self.shop(contacts=[2])
        w["farmers"][1]["cash"] = 1000.0
        w["lab"]["people"]["2"].update(risk=.8, ambition=.8)
        w["tendero"] = None
        del w["tendero"]
        tendero.state(w).update(keeper="C1", trouble=True)
        w["farmers"][1]["x"] = 30.0
        tendero.meet(w)
        self.assertEqual(w["shop"]["cash"], 0)
        w["farmers"][1]["x"] = 0.5
        um = money(w)
        tendero.meet(w)
        self.assertAlmostEqual(w["shop"]["cash"], 150.0)
        self.assertAlmostEqual(money(w), um)

    def test_closes_without_sales_and_a_witness_reopens(self):
        w = self.shop()
        w["farmers"][0]["cash"] = 0.0
        for _ in range(tendero.QUIET + 1):
            tendero.day(w)
            w["day"] += 1
        self.assertFalse(tendero.is_open(w))
        b = w["farmers"][1]
        b["cash"] = 5000.0
        w["lab"]["people"]["2"]["ambition"] = .9
        tendero.day(w)
        self.assertFalse(tendero.is_open(w))  # todavía no sabe que cerró
        w["day"] += 1
        b.update(x=-5.0, y=7.4)
        w["minute"] = 600
        tendero.observe(w)
        w["minute"] = tendero.CLOSING
        um = money(w)
        tendero.day(w)
        self.assertTrue(tendero.is_open(w))
        self.assertEqual(w["tendero"]["keeper"], "C2")
        self.assertAlmostEqual(money(w), um)

    def test_neighbourhood_store_opens_buys_and_closes(self):
        w = self.shop()
        a = w["farmers"][0]
        a["cash"] = 2000.0
        w["lab"]["people"]["1"]["ambition"] = .9
        w["homes"][0]["pantry"]["yam"] = 50.0
        plaza.memory(w["homes"][0])["empty"] = 2
        kg, um = food(w), money(w)
        tendero.stores_day(w)
        store = tendero.selling(w, 1)
        self.assertEqual(store["cash"], tendero.STORE_CAPITAL)
        self.assertAlmostEqual(money(w), um)
        w["day"] += 1
        morning(w)
        self.assertGreater(sum(store["stock"].values()), 30)
        self.assertAlmostEqual(food(w), kg)
        self.assertAlmostEqual(money(w), um)
        w["day"] += tendero.QUIET + 1
        tendero.stores_day(w)
        self.assertIsNone(tendero.selling(w, 1))
        self.assertAlmostEqual(money(w), um)

    def store(self, cash=300.0, **stock):
        w = self.shop()
        s = dict(home=1, owner="C1", cash=cash, stock=stock, markup=0.15, since=w["day"], lastSale=w["day"], sales=0.0)
        tendero.state(w)["stores"].append(s)
        return w, s

    def test_the_owners_family_eats_from_the_store_and_pays_it(self):
        w, s = self.store(yam=60.0)
        kg, um = food(w), money(w)
        plaza.opening(w)
        self.assertAlmostEqual(w["homes"][0]["pantry"]["yam"], 5 * plaza.LOW_DAYS)
        self.assertAlmostEqual(s["stock"]["yam"], 60 - 5 * plaza.LOW_DAYS)  # lo demás queda para vender
        self.assertGreater(s["cash"], 300)
        self.assertEqual(s["sales"], 0)  # comer de lo propio no es una venta que mantenga abierta la tienda
        self.assertAlmostEqual(food(w), kg)
        self.assertAlmostEqual(money(w), um)

    def test_one_trip_serves_the_store_and_the_house(self):
        w, s = self.store()
        kg, um = food(w), money(w)
        plaza.opening(w)
        self.assertEqual([r["purpose"] for r in plaza.state(w)["trips"]], ["surtir"])
        morning(w)
        self.assertGreater(w["homes"][0]["pantry"]["yam"], 5)
        self.assertGreater(s["stock"]["yam"], 5)
        self.assertAlmostEqual(food(w), kg)
        self.assertAlmostEqual(money(w), um)

    def test_a_family_that_cannot_pay_its_store_still_goes_out(self):
        w, s = self.store()
        w["farmers"][0]["cash"] = 0.0
        plaza.opening(w)
        self.assertEqual({r["purpose"] for r in plaza.state(w)["trips"]}, {"surtir", "casa"})

    def test_another_adult_restocks_when_the_owner_cannot(self):
        w, s = self.store()
        w["farmers"].append(person(3, 1))
        plaza.profile(w, w["farmers"][2]).update(social=.5, solidarity=.2, ambition=.5, trust=.6, contacts=[])
        w["farmers"][0]["careDuty"] = dict(home=1)
        plaza.opening(w)
        r = plaza.state(w)["trips"][0]
        people = {a["id"]: a for a in w["farmers"]}
        self.assertEqual(plaza.worker(w, r, people)["id"], 3)
        r.update(who=1, basket=dict(yam=4.0))  # con la carga encima, nadie más puede seguir el viaje
        self.assertIsNone(plaza.worker(w, r, people))

    def test_the_store_keeps_asking_until_it_is_stocked(self):
        w, s = self.store()
        r = plaza.trip(1, "puerta", "surtir")
        r.update(who=1, target=2)
        w["homes"][1]["pantry"]["yam"] = 25.0  # le sobran 15: más que la comida de un día, menos que un viaje
        for a in w["farmers"]:
            a.update(x=20.0, y=0.0)
        plaza.door(w, r, w["farmers"][0])
        self.assertGreater(r["bought"], plaza.need(w["homes"][0]))
        self.assertEqual(r["leg"], "puerta")

    def test_a_store_does_not_restock_at_another_store(self):
        w, s = self.store()
        tendero.state(w)["stores"].append(dict(s, home=2, owner="C2", stock={}))
        plaza.memory(w["homes"][0])["sellers"] = {"2": w["day"]}
        w["minute"] = 600
        for purpose, target in (("surtir", None), ("casa", 2)):
            r = plaza.trip(1, "puerta", purpose)
            plaza.next_door(w, r, w["farmers"][0])
            self.assertEqual(r["target"], target)

    def test_nobody_returns_the_next_day_to_an_empty_store(self):
        w, s = self.store()
        s.update(home=2, owner="C2")
        w["minute"] = 600
        m = plaza.memory(w["homes"][0])
        m["sellers"] = {"2": w["day"]}
        for a in w["farmers"]:
            a.update(x=20.0, y=0.0)
        r = plaza.trip(1, "puerta")
        r["target"] = 2
        plaza.door(w, r, w["farmers"][0])
        for days, target in ((1, None), (plaza.EMPTY_DAYS, 2)):
            w["day"] = 10 + days
            r = plaza.trip(1, "puerta")
            plaza.next_door(w, r, w["farmers"][0])
            self.assertEqual(r["target"], target)


if __name__ == "__main__":
    unittest.main()
