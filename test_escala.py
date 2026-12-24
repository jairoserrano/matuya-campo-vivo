"""Comida y ahorros en la misma escala de pesos que el jornal (opción `escalaReal`)."""

import copy
from unittest import TestCase

from campo import circulacion, credito, escala, ferreteria, plaza, tendero, trading
from campo.society import BASE, Society, inventory


def world(on=False):
    farmers = [dict(id=i, uid=f"C{i}", home=i, community=(i - 1) % 2, cash=100.0 * i, earnings=10.0, energy=80,
                    labor=[1, 1], age=40) for i in (1, 2)]
    return dict(
        day=5, minute=480, tick=1, farmers=farmers,
        homes=[dict(id=i, side=i - 1, x=0.0, y=0.0, members=[i], debt=0.0, overdue=0.0, receivable=7.0 * (i - 1),
                    pantry=inventory(50), food=dict(need=6.0)) for i in (1, 2)],
        plots=[dict(crop="yam", owner=1, community=0, why=dict(values=dict(yam=34.0)))],
        weather=dict(rain=0),
        society=dict(
            groups=[dict(name=n, cash=1150.0, stock=inventory(3000), members=[i], harvested=0, sold=0, given=0, received=0,
                         eaten=0, missing=0, shortfall=0, aid=0) for i, n in ((1, "La Loma"), (2, "La Vega"))],
            market=dict(demand=1, prices=dict(BASE), sold=0.0, paid=0.0), mutual=False, links=[], events=[], closed=0,
            shared=0, jobs=0,
            state=dict(enabled=False, tax=0.0, budget=30.0, spent=0.0, stock=inventory(), aid=0, bought=0.0)),
        shop=dict(cash=1000.0, stock=dict(corn=10.0), prices=dict(corn=2.3), flows=dict(corn=dict(price=2.3)),
                  bakery=dict(flour=[dict(cost=0.3)], tray=[None], bread=[])),
        tendero=dict(cash=1000.0, partners=dict(C1=400.0), loan=dict(amount=160.0, paid=1, next=30, late=0), closed=0,
                     stores=[dict(home=1, owner="C1", cash=90.0, sales=4.0, stock={})], keeper="C1", lastSale=5, log=[]),
        plaza=dict(debts=[dict(lender=1, borrower=2, amount=8.0, due=20)]),
        credito=dict(capital=5000.0, loans={"2": dict(amount=160.0, paid=0, next=30, since=1, late=0)}),
        energia=dict(cash=765.0, owed=20.0), gobierno=dict(debts={"C1": 3.0}, gross={"E1": 40.0, "S2": 12.0}),
        respuesta=dict(promises=[dict(fund=48.0, cost=80.0)]),
        finca=dict(yam=[dict(kg=900.0, valor=2700.0, semilla=30.0, jornales=20.0, insumos=8.0)]),
        lab=dict(flags=dict(escalaReal=on, sinMagia=True, tendero=True), seed=3, events=[], outbox=[], counts={},
                 people={"C1": dict(siembra=dict(price=dict(yam=3.0), kg=dict(yam=900.0)))}, prices={}, debts=[],
                 pending=[dict(home=2, buyer=0, amount=7.0, due=9)], economics=dict(escrow=7.0),
                 buyers=[dict(name="Acopio", cash=500.0, cargo=20.0)],
                 socialBook=dict(people={"C1": dict(quote=dict(corn=2.3))}, pueblo=dict(fund=1230.0),
                                 enterprise=dict(firms={"1": dict(cash=20.0, basis=5.0, price=2.0)}))),
    )


def true(good):
    return escala.true(good, None)


RATE = true("yam")  # en este pueblo solo hay cosechas de ñame anotadas: esa es la tasa del canje


class Canje(TestCase):
    def test_off_changes_nothing(self):
        w = world()
        before = copy.deepcopy(w)
        escala.ready(w)
        self.assertEqual(w, before)
        self.assertEqual(escala.factor(w), 1.0)

    def test_everyone_buys_the_same_food_with_what_they_have(self):
        w = world()
        price = lambda: w["society"]["market"]["prices"]["yam"]
        kilos = lambda: [w["farmers"][0]["cash"] / price(),
                         w["tendero"]["stores"][0]["cash"] / price(), w["plaza"]["debts"][0]["amount"] / price(),
                         w["lab"]["pending"][0]["amount"] / price(), w["lab"]["buyers"][0]["cash"] / price(),
                         w["society"]["groups"][0]["cash"] / price(), w["credito"]["loans"]["2"]["amount"] / price()]
        before = kilos()
        w["lab"]["flags"]["escalaReal"] = True
        escala.ready(w)
        for a, b in zip(before, kilos()):
            self.assertAlmostEqual(a, b, 6)
        self.assertAlmostEqual(w["farmers"][0]["cash"], 100 * RATE)

    def test_the_rate_weighs_what_the_town_harvested(self):
        w = world()
        w["finca"]["beans"] = [dict(kg=100.0, valor=400.0, semilla=0.0)]
        old = 900 * BASE["yam"] + 100 * BASE["beans"]
        new = (900 * escala.NAME + 100 * escala.FRIJOL) / credito.COP
        self.assertAlmostEqual(escala.rate(w), new / old)
        w["finca"] = {}
        self.assertAlmostEqual(escala.rate(w), escala.FOOD_COP / credito.COP)

    def test_runs_once_and_survives_a_restart(self):
        w = world(True)
        escala.ready(w)
        once = copy.deepcopy(w)
        escala.ready(w)
        self.assertEqual(w, once)

    def test_accounts_that_grew_with_fixed_pesos_stay(self):
        w = world(True)
        escala.ready(w)
        self.assertEqual(w["energia"]["cash"], 765.0)
        self.assertEqual(w["society"]["state"]["budget"], 30.0)
        self.assertEqual(w["credito"]["capital"], 5000.0)
        self.assertEqual(w["respuesta"]["promises"][0]["fund"], 48.0)
        firm = w["lab"]["socialBook"]["enterprise"]["firms"]["1"]
        self.assertEqual(firm["cash"], 20.0)
        self.assertAlmostEqual(firm["basis"], 5 * RATE)
        self.assertEqual(w["lab"]["socialBook"]["pueblo"]["fund"], 1230.0)
        self.assertEqual(w["gobierno"]["gross"]["S2"], 12.0)
        self.assertAlmostEqual(w["gobierno"]["gross"]["E1"], 40 * RATE)

    def test_what_each_person_expected_from_sowing_is_exchanged(self):
        w = world(True)
        escala.ready(w)
        self.assertAlmostEqual(w["plots"][0]["why"]["values"]["yam"], 34 * RATE)

    def test_turning_it_off_gives_the_money_back(self):
        w = world(True)
        escala.ready(w)
        w["lab"]["flags"]["escalaReal"] = False
        escala.ready(w)
        self.assertNotIn("escala", w)
        self.assertAlmostEqual(w["farmers"][1]["cash"], 200.0)
        self.assertAlmostEqual(w["society"]["market"]["prices"]["yam"], BASE["yam"])
        self.assertAlmostEqual(w["finca"]["yam"][0]["valor"], 2700.0)


class Precios(TestCase):
    def closed(self, on):
        w = world(on)
        escala.ready(w)
        Society().close_market(w)
        return w

    def test_a_jornal_buys_the_kilos_of_the_source(self):
        from campo.land import WAGE
        w = world(True)
        escala.ready(w)
        self.assertAlmostEqual(WAGE / escala.price(w, "yam", BASE["yam"]), 45_000 / 1_011, 1)
        self.assertAlmostEqual(WAGE / escala.price(w, "corn", BASE["corn"]), 35_000 / 1_250, 1)

    def test_each_crop_has_its_own_price(self):
        a, b = self.closed(False), self.closed(True)
        for crop in BASE:
            p, q = (x["society"]["market"]["prices"][crop] for x in (a, b))
            self.assertAlmostEqual(q / p, true(crop), 2)
        self.assertAlmostEqual(a["society"]["groups"][0]["sold"], b["society"]["groups"][0]["sold"], 3)

    def test_what_comes_from_outside_costs_the_wholesale_price(self):
        w = world(True)
        self.assertEqual(escala.outside(w, "corn", 0.6), 0.6)
        escala.ready(w)
        self.assertAlmostEqual(escala.outside(w, "corn", 0.6), 1.0)
        self.assertEqual(escala.outside(w, "eggs", 0.6), 0.6)  # ya es precio mayorista

    def test_a_served_portion_pays_the_work_too(self):
        w = world(True)
        self.assertEqual(escala.served(w, 0.01), 0.01)
        escala.ready(w)
        self.assertAlmostEqual(escala.served(w, 0.01) * credito.COP, escala.SERVIDO)

    def test_same_price_index_for_the_agents(self):
        out = []
        for on in (False, True):
            w = world(on)
            escala.ready(w)
            Society().prepare(w)
            out.append(w["plots"][0]["priceIndex"])
        self.assertAlmostEqual(*out)

    def test_shop_keeps_the_money_for_hardware_and_exchanges_the_rest(self):
        w = world(True)
        keep = ferreteria.capital(w)
        self.assertGreater(keep, 0)
        escala.ready(w)
        self.assertAlmostEqual(w["shop"]["cash"], keep + (1000 - keep) * RATE)
        self.assertGreater(circulacion.spendable(w, w["shop"]["cash"]), 0)

    def test_a_poor_shop_does_not_gain_money(self):
        w = world(True)
        w["shop"]["cash"] = 5.0
        escala.ready(w)
        self.assertEqual(w["shop"]["cash"], 5.0)

    def test_working_capital_covers_what_is_missing_on_the_shelf(self):
        w = world(True)
        escala.ready(w)
        empty = tendero.goal(w)
        for k in ("materiales", "herramientas", "abono"):
            ferreteria.state(w)[k] = 1e6
        self.assertAlmostEqual(tendero.goal(w), escala.food(w, tendero.GOAL_CASH))
        self.assertGreater(empty, tendero.goal(w))

    def test_eggs_and_milk_have_real_prices(self):
        w = world(True)
        escala.ready(w)
        self.assertAlmostEqual(plaza.local_extra(w, "milk"), trading.EXTRAS["milk"][1] * true("milk"))


class Tienda(TestCase):
    def test_no_dividends_while_the_bank_is_owed(self):
        w = world(True)
        escala.ready(w)
        w["day"] = tendero.DIVIDEND_DAY
        w["shop"]["cash"] = 200.0
        tendero.dividends(w, w["shop"], w["farmers"][0])
        self.assertEqual(w["shop"]["cash"], 200.0)
        w["tendero"]["loan"] = None
        tendero.dividends(w, w["shop"], w["farmers"][0])
        self.assertAlmostEqual(w["shop"]["cash"], tendero.goal(w))


class Turnos(TestCase):
    """Quien atiende la tienda ofrece los turnos de noche que las ventas alcanzan a pagar."""

    def week(self, sales, people, waiting=0, start=None, nights=tendero.NIGHT_REVIEW):
        w = world(True)
        escala.ready(w)
        if start is not None:
            w["tendero"]["noches"] = {"cafe": dict(turnos=start, desde=1, noches=0, dados=0, ventas=0.0, mercancia=0.0,
                                                   sinAtender=0)}
        plans = {f"S{i}": dict(site="cafe", staff=True) for i in range(people)}
        plans["V"] = dict(site="cafe", staff=False, minutes=9, purchase=dict(product="corn", qty=0.0, amount=sales))
        plans |= {f"W{i}": dict(site="cafe", staff=False, minutes=9) for i in range(waiting)}
        for day in range(2, 2 + nights):
            out = tendero.night(w, plans, day)
        return w, out

    def test_without_the_option_nothing_is_decided(self):
        self.assertEqual(tendero.night(world(), {}, 2), {})

    def test_it_waits_a_week_before_deciding(self):
        self.assertEqual(self.week(0.0, 4, nights=tendero.NIGHT_REVIEW - 1)[1]["cafe"], 4)

    def test_it_offers_the_shifts_that_sales_can_pay(self):
        shift = 0.012 * (1515 - 1160)
        self.assertEqual(self.week(2.5 * shift, 4)[1]["cafe"], 2)
        self.assertEqual(self.week(0.2 * shift, 4)[1]["cafe"], 0)
        self.assertEqual(self.week(9 * shift, 4)[1]["cafe"], 4)

    def test_it_grows_only_if_people_were_left_waiting(self):
        shift = 0.012 * (1515 - 1160)
        self.assertEqual(self.week(3.5 * shift, 2, waiting=3, start=2)[1]["cafe"], 3)
        self.assertEqual(self.week(3.5 * shift, 2, waiting=0, start=2)[1]["cafe"], 2)

    def test_a_closed_place_is_tried_again(self):
        w, out = self.week(0.0, 1, start=1)
        self.assertEqual(out["cafe"], 0)
        closed = w["tendero"]["noches"]["cafe"]["desde"]
        self.assertEqual(tendero.night(w, {}, closed + tendero.NIGHT_RETRY - 1)["cafe"], 0)
        self.assertEqual(tendero.night(w, {}, closed + tendero.NIGHT_RETRY)["cafe"], 1)


class Texto(TestCase):
    def test_small_amounts_read_in_pesos(self):
        w = world()
        self.assertEqual(escala.money(w, 2.0), "2.0 UM")
        w["escala"] = RATE
        self.assertEqual(escala.money(w, 0.47), "5.900 pesos")
