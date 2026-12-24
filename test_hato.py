"""Ciclo de vida de los animales, vecinos que invaden y palma."""

import unittest

from campo import granja, hato, linderos


def world(cows=1, hens=12, **flags):
    farmers = [dict(id=i, uid=f"C{i}", home=i, cash=150.0, age=40, energy=90, action="", x=0.0, y=0.0) for i in (1, 2)]
    return dict(day=100, tick=100 * 1440, minute=1080, farmers=farmers, weather=dict(rain=0),
                homes=[dict(id=1, x=0.0, y=0.0, relatives=[], pantry=dict(corn=9000.0), animals=dict(gallinas=hens, vacas=cows)),
                       dict(id=2, x=9.0, y=0.0, relatives=[], pantry={}, animals=dict(gallinas=0, vacas=0))],
                plots=[dict(x=0.0, y=0.0, crop="empty", use="potrero", owner=1, tenant=0, version=1),
                       dict(x=50.0, y=0.0, crop="corn", owner=1, tenant=0, version=1, cycle=120, age=60, biomass=1000.0, fertility=60.0),
                       dict(x=-50.0, y=0.0, crop="corn", owner=2, tenant=0, version=1, cycle=120, age=60, biomass=1000.0, fertility=60.0)],
                granja=dict(endowed=1, bought=dict(gallinas=0, vacas=0), produced={}, fed=1.0),
                selva=dict(lots={"a": dict(x=55.6, y=0.0, stage="abierta", work=1), "b": dict(x=-55.6, y=0.0, stage="abierta", work=1)}),
                society=dict(market=dict(prices=dict(corn=0.1))), externo=dict(entradas={}, salidas={}, dias=[]),
                shop=dict(cash=100.0, stock={}), rural=dict(stored=50.0),
                lab=dict(seed=3, flags=dict(sinMagia=True, hato=True, linderos=True, **flags),
                         people={"1": dict(contacts=[2]), "2": dict(contacts=[1])}, outbox=[], events=[], counts={}))


def run(w, days):
    for _ in range(days):
        w["day"] += 1
        w["faenas"] = dict(compost=[], done={f"{w['day']}:{k}:1": 9 for k in ("ordeño", "gallinas")})
        granja.day(w)


class Hato(unittest.TestCase):
    def test_a_cow_dries_gets_pregnant_and_gives_birth(self):
        w = world()
        hato.setup(w, w["homes"][0])
        cow = w["homes"][0]["herd"][0]
        cow.update(calved=100, born=100 - 2000)
        cow.pop("due", None)
        run(w, 200)
        self.assertGreaterEqual(cow["due"], 100 + hato.OPEN_DAYS + hato.GESTATION)
        self.assertEqual(w["externo"]["salidas"]["servicio de toro"], hato.BULL)
        run(w, 90)
        self.assertFalse(hato.milking(w, cow))
        before = w["granja"]["produced"]["milk"]
        run(w, 30)
        self.assertEqual(w["granja"]["produced"]["milk"], before)
        run(w, 190)
        self.assertGreater(cow["calved"], 500)
        self.assertGreater(w["granja"]["produced"]["milk"], before)

    def test_the_weaned_male_is_sold_at_the_fair_with_money_from_outside(self):
        w = world()
        hato.setup(w, w["homes"][0])
        w["homes"][0]["herd"].append(dict(n=9, sex="m", born=100 - hato.WEAN, mother=1))
        cash = w["farmers"][0]["cash"]
        run(w, 7)
        self.assertNotIn(9, [c["n"] for c in w["homes"][0]["herd"]])
        self.assertEqual(w["externo"]["entradas"]["venta de ganado"], hato.PRICE_CALF)
        self.assertAlmostEqual(w["farmers"][0]["cash"], cash + hato.PRICE_CALF)

    def test_the_flock_renews_itself_and_stays_within_the_yard(self):
        w = world(cows=0, hens=12)
        run(w, 1500)
        h = w["homes"][0]
        self.assertTrue(0 < h["animals"]["gallinas"] <= hato.FLOCK_MAX)
        self.assertGreater(w["granja"]["hato"]["pollos"], 0)
        self.assertGreater(w["granja"]["hato"]["ollas"], 0)
        self.assertEqual(h["animals"]["gallinas"], sum(n for _, n in h["flock"]))

    def test_in_need_the_family_sells_hens_before_the_cow(self):
        w = world()
        w["farmers"][0]["cash"] = 0.0
        w["homes"][0].update(food=dict(missing=2.0))
        hato.setup(w, w["homes"][0])
        w["homes"][0]["flock"] = [[-200, 6]]
        run(w, 7)
        self.assertIn("venta de gallinas", w["externo"]["entradas"])
        self.assertEqual(len(w["homes"][0]["herd"]), 1)

    def test_off_keeps_the_old_animals(self):
        w = world()
        w["lab"]["flags"]["hato"] = False
        run(w, 5)
        self.assertNotIn("herd", w["homes"][0])
        self.assertAlmostEqual(w["granja"]["produced"]["milk"], 20.0)


class Linderos(unittest.TestCase):
    def enter(self, w, i=1, **x):
        linderos.state(w)["inside"][str(i)] = dict(dict(tick=w["tick"], day=w["day"], n=4, kind="búfalos", minutes=0, kg=0.0,
                                                        told={}, seen=0), **x)

    def test_animals_come_only_where_the_forest_is_gone(self):
        w = world()
        for _ in range(400):
            w["day"] += 1
            linderos.night(w)
        self.assertIn("1", linderos.state(w)["inside"])
        w = world()
        w["selva"]["lots"] = {}
        for _ in range(400):
            w["day"] += 1
            linderos.night(w)
        self.assertEqual(linderos.state(w)["entries"], 0)

    def test_nobody_goes_until_someone_sees_them_and_tells(self):
        w = world()
        self.enter(w)
        people = {a["id"]: a for a in w["farmers"]}
        w["minute"] = 600
        linderos.observe(w)
        linderos.schedule(w, people)
        self.assertNotIn("assignment", people[1])
        self.assertLess(w["plots"][1]["biomass"], 1000)
        people[2].update(x=48.0, y=0.0)  # una persona conocida pasa por allí
        linderos.observe(w)
        w["tick"] += linderos.WARN
        linderos.schedule(w, people)
        self.assertEqual(people[1]["assignment"], linderos.CHASE)

    def test_chased_away_claimed_and_paid_from_outside(self):
        w = world()
        self.enter(w, kg=400.0, told={"1": 0})
        a = w["farmers"][0]
        a.update(x=50.0, y=0.0, action=linderos.CHASE, assignment=linderos.CHASE)
        w["minute"] = 601
        for _ in range(linderos.DRIVE):
            linderos.observe(w)
        st = linderos.state(w)
        self.assertEqual((st["inside"], len(st["claims"])), ({}, 1))
        cash = a["cash"]
        for d in range(60):
            linderos.answer(w, dict(st["claims"][0], day=d), a)
        self.assertGreater(a["cash"], cash)
        self.assertLess(a["cash"], cash + 60 * 40)  # a veces se niegan
        self.assertAlmostEqual(w["externo"]["entradas"]["daños pagados por un vecino"], a["cash"] - cash)

    def test_without_material_the_family_plants_a_living_fence(self):
        w = world()
        z = w["plots"][1]
        z["invaded"] = 100
        for _ in range(linderos.WAITS + 1):
            linderos.fences(w)
            w["day"] += 1
        self.assertEqual(z["cercar"]["kind"], "viva")
        linderos.fenced(w, 1, z, w["farmers"][0])
        self.assertEqual(linderos.guard(w, z), 0)
        w["day"] += 365
        self.assertEqual(linderos.guard(w, z), linderos.LIVE_MAX)

    def test_palm_is_leased_only_if_it_pays_more_or_nobody_can_work(self):
        w = world()
        w["society"]["market"]["prices"]["corn"] = 2.0
        linderos.offers(w)
        self.assertNotIn("use", w["plots"][2])
        w["farmers"][1]["age"] = 80
        linderos.offers(w)
        z = w["plots"][2]
        self.assertEqual((z["use"], z["crop"]), ("palma", "empty"))
        linderos.palms(w)
        self.assertEqual(w["externo"]["entradas"]["arriendo de palma"], linderos.RENT)
        self.assertEqual(w["rural"]["stored"], 50 - linderos.PALM_WATER)
        w["day"] += linderos.LEASE
        linderos.palms(w)
        self.assertNotIn("use", z)


if __name__ == "__main__":
    unittest.main()
