"""Selva cerrada: nadie cruza el bosque; se sale caminando por la carretera del oeste."""

from unittest import TestCase

from campo import selva
from campo.evidence import profile


def world(flag=True):
    farmers = [dict(id=i, uid=f"C{i}", home=i, community=0, cash=10.0, energy=80, action="")
               for i in (1, 2)]
    return dict(
        day=8, minute=330, tick=1, seed=7, farmers=farmers,
        town=dict(half=62, pitch=5.6, rings=10, core=5),
        lab=dict(seed=7, flags=dict(selva=flag), people={}, outbox=[], events=[], counts={}),
    )


class Road(TestCase):
    def test_exit_is_the_west_road_on_the_outer_ring(self):
        self.assertEqual(selva.exit_point(world()), (-56.0, 0.0))

    def test_traveller_walks_to_the_road_and_only_then_leaves(self):
        w = world()
        a = w["farmers"][0]
        selva.leave(w, a, 7, "Trabajo temporal durante 7 días")
        p = profile(w, a)
        self.assertEqual(p.get("away", 0), 0)
        people = {x["id"]: x for x in w["farmers"]}
        selva.schedule(w, people)
        self.assertEqual(a["assignment"], selva.ACTION)
        self.assertEqual((a["destX"], a["destY"]), (-56.0, 0.0))
        self.assertNotIn("assignment", people[2])
        a["action"] = "En camino"
        selva.observe(w)
        self.assertEqual(p.get("away", 0), 0)
        self.assertFalse(a.get("absent"))
        w["day"] = 9  # llegó al día siguiente: los 7 días cuentan desde ahí
        a["action"] = selva.ACTION
        selva.observe(w)
        self.assertEqual(p["away"], 16)
        self.assertTrue(a["absent"])
        self.assertNotIn("leaving", p)

    def test_second_trip_does_not_replace_a_pending_one(self):
        w = world()
        a = w["farmers"][0]
        selva.leave(w, a, 7, "Trabajo temporal durante 7 días")
        selva.leave(w, a, 4, "Aprendizaje regional de cuatro días", apprenticeship=True)
        self.assertEqual(profile(w, a)["leaving"]["days"], 7)
        self.assertFalse(profile(w, a).get("apprenticeship"))

    def test_nobody_sets_out_late_at_night(self):
        w = world()
        w["minute"] = selva.LATE
        selva.leave(w, w["farmers"][0], 7, "Trabajo temporal durante 7 días")
        selva.schedule(w, {x["id"]: x for x in w["farmers"]})
        self.assertNotIn("assignment", w["farmers"][0])

    def test_turning_the_flag_off_lets_pending_trips_go_as_before(self):
        w = world()
        a = w["farmers"][0]
        selva.leave(w, a, 4, "Aprendizaje regional de cuatro días")
        w["lab"]["flags"]["selva"] = False
        selva.observe(w)
        self.assertEqual(profile(w, a)["away"], 12)
        self.assertTrue(a["absent"])


def frontier_world():
    w = world()
    w["lab"]["flags"]["peligros"] = True
    w["homes"] = [dict(id=1, x=-47.6, y=-14.0, animals=dict(vacas=0)), dict(id=2, x=-26.0, y=-2.0, animals={})]
    w["farmers"][0].update(age=35, x=-47.6, y=-14.0)
    w["farmers"][1].update(age=40, x=-26.0, y=-2.0)
    w["plots"] = [dict(x=-53.2, y=-14.0, owner=2, tenant=0, district=0, segment=1, community=0, priceIndex=0.5)]
    return w


class Frontier(TestCase):
    def test_frontier_is_the_ring_just_outside_the_farm_roads(self):
        sites = selva.frontier(world())
        self.assertEqual(len(sites), 84)
        self.assertTrue(all(abs(max(abs(x), abs(y)) - 58.8) < 1e-6 for x, y in sites))

    def test_landless_risk_taker_claims_the_nearest_lot(self):
        w = frontier_world()
        profile(w, w["farmers"][0])["temperament"] = 0.9
        people = {a["id"]: a for a in w["farmers"]}
        selva.decide(w, people)
        lots = [l for l in selva.land(w)["lots"].values() if l.get("home")]
        self.assertEqual(len(lots), 1)
        self.assertEqual((lots[0]["home"], lots[0]["worker"]), (1, 1))
        self.assertLess(abs(lots[0]["y"] + 14.0), 3)
        self.assertEqual(selva.opening(w)[0][4:], [0, 0])

    def test_cautious_person_does_not_go_into_the_forest(self):
        w = frontier_world()
        profile(w, w["farmers"][0])["temperament"] = 0.3
        selva.decide(w, {a["id"]: a for a in w["farmers"]})
        self.assertFalse(selva.land(w)["lots"])
        self.assertEqual(selva.land(w)["declined"], 1)

    def test_remembered_accidents_make_people_give_up(self):
        from campo import peligros
        w = frontier_world()
        a = w["farmers"][0]
        profile(w, a)["temperament"] = 0.9
        people = {x["id"]: x for x in w["farmers"]}
        selva.decide(w, people)
        for _ in range(2):
            peligros.remember(w, a["uid"], "mordedura de serpiente", "selva", "grave", "vivido")
        selva.decide(w, people)
        lot = next(iter(selva.land(w)["lots"].values()))
        self.assertIsNone(lot["home"])
        self.assertEqual(selva.opening(w), [])

    def test_clearing_is_slow_then_dries_then_becomes_a_plot(self):
        w = frontier_world()
        profile(w, w["farmers"][0])["temperament"] = 0.9
        people = {a["id"]: a for a in w["farmers"]}
        selva.decide(w, people)
        a = people[1]
        w["minute"] = 400
        selva.frontier_schedule(w, people)
        self.assertEqual(a["assignment"], selva.CLEARING)
        a["action"] = selva.CLEARING
        need = selva.effort(w, next(iter(selva.land(w)["lots"].values())))
        self.assertGreaterEqual(need, selva.LOT_WORK)
        for _ in range(need - 1):
            selva.frontier_observe(w)
        lot = next(iter(selva.land(w)["lots"].values()))
        self.assertEqual(lot["stage"], "tala")
        selva.frontier_observe(w)
        self.assertEqual(lot["stage"], "secado")
        w.update(day=w["day"] + selva.DRY_DAYS, minute=0)
        selva.frontier_observe(w)
        self.assertEqual(lot["stage"], "abierto")
        z = w["plots"][lot["plot"]]
        self.assertEqual((z["owner"], z["ownerHome"], z["crop"], z["frontier"]), (1, 1, "empty", True))


class Advance(TestCase):
    """Opción fronteraAgricola: detrás de lo abierto se puede seguir, franja por franja."""

    def opened(self, x=-58.8, y=-14.0, on=True, **extra):
        w = frontier_world()
        w["lab"]["flags"]["fronteraAgricola"] = on
        lot = dict(x=x, y=y, work=9600, need=9600, stage="abierto", home=1, worker=1, since=1, plot=0)
        lot.update(extra)
        selva.land(w)["lots"][selva.key(x, y)] = lot
        return w, lot

    def test_off_nobody_goes_past_the_first_strip(self):
        w, _ = self.opened(on=False)
        self.assertEqual(selva.beyond(w, w["homes"][0]), [])

    def test_the_lot_behind_an_open_one_becomes_available(self):
        w, _ = self.opened()
        self.assertEqual(selva.beyond(w, w["homes"][0]), [(-64.4, -14.0)])

    def test_nothing_behind_land_still_being_cleared_or_left(self):
        for change in (dict(stage="tala"), dict(stage="secado"), dict(home=None)):
            w, _ = self.opened(**change)
            self.assertEqual(selva.beyond(w, w["homes"][0]), [])

    def test_only_homes_that_know_the_open_lot_count_on_it(self):
        w, lot = self.opened(home=2)
        h = w["homes"][0]
        self.assertEqual(h["id"], 1)
        self.assertEqual(selva.beyond(w, h), [])
        lot["knownBy"] = [1]
        self.assertEqual(selva.beyond(w, h), [(-64.4, -14.0)])

    def test_the_river_is_the_southern_limit(self):
        w, _ = self.opened(x=-14.0, y=-58.8)
        self.assertEqual(selva.beyond(w, w["homes"][0]), [])
        w, _ = self.opened(x=58.8, y=-53.2)
        self.assertEqual(selva.beyond(w, w["homes"][0]), [(64.4, -53.2)])

    def test_stops_at_the_last_strip_agents_can_walk(self):
        edge = (selva.STRIPS - 0.5) * 5.6
        w, _ = self.opened(x=-edge, y=-14.0)
        self.assertEqual([s for s in selva.beyond(w, w["homes"][0]) if abs(s[0]) > edge + 1], [])

    def test_the_border_grows_only_with_a_new_strip_and_the_river_stays(self):
        w, _ = self.opened()
        first = dict(x=-58.8, y=-8.4)
        selva.grow(w, first)
        self.assertNotIn("borde", w["town"])
        selva.grow(w, dict(x=-64.4, y=-14.0))
        self.assertEqual((w["town"]["borde"], w["town"]["half"], w["town"]["rings"]), (68, 62, 10))
        selva.grow(w, first)
        self.assertEqual(w["town"]["borde"], 68)

    def test_a_family_takes_the_second_strip_when_it_is_the_closest(self):
        w, _ = self.opened()
        for x, y in selva.frontier(w):
            selva.land(w)["lots"].setdefault(selva.key(x, y), dict(x=x, y=y, stage="abierto", home=9, work=0))
        a = w["farmers"][0]
        profile(w, a)["temperament"] = 0.9
        selva.decide(w, {b["id"]: b for b in w["farmers"]})
        lot = selva.land(w)["lots"][selva.key(-64.4, -14.0)]
        self.assertEqual((lot["home"], lot["stage"], w["town"]["borde"]), (1, "tala", 68))


class Temperament(TestCase):
    def test_learned_risk_does_not_change_fear_of_the_forest(self):
        w = frontier_world()
        a = w["farmers"][0]
        first = selva.temperament(w, a)
        profile(w, a)["risk"] = 0.95
        self.assertEqual(selva.temperament(w, a), first)


class Review(TestCase):
    def test_one_time_review_releases_lots_the_family_would_not_take(self):
        w = frontier_world()
        people = {a["id"]: a for a in w["farmers"]}
        lots = selva.land(w)["lots"]
        lots["a"] = dict(x=-58.8, y=-14.0, work=500, stage="tala", home=1, worker=1)
        lots["b"] = dict(x=-58.8, y=-8.4, work=900, stage="tala", home=2, worker=2)
        profile(w, people[1])["temperament"] = 0.95
        profile(w, people[2])["temperament"] = 0.2
        w["plots"][0]["owner"] = 0  # el hogar 2 tampoco tiene tierra
        selva.review(w, people)
        self.assertEqual(lots["a"]["home"], 1)
        self.assertIsNone(lots["b"]["home"])
        self.assertEqual(lots["b"]["work"], 900)
        lots["a"]["home"] = None
        selva.review(w, people)  # solo una vez
        self.assertEqual(selva.land(w)["released"], 1)


class Effort(TestCase):
    def test_each_lot_draws_its_work_with_twenty_jornales_minimum(self):
        w = world()
        needs = [selva.effort(w, dict(x=x, y=y)) for x, y in selva.frontier(w)]
        self.assertGreaterEqual(min(needs), 20 * 480)
        self.assertLessEqual(max(needs), 60 * 480)
        self.assertGreater(len(set(needs)), 40)
        self.assertTrue(25 * 480 < sum(needs) / len(needs) < 35 * 480)
        lot = dict(x=-58.8, y=2.8)
        self.assertEqual(selva.effort(w, lot), selva.effort(w, dict(lot)))


class Soil(TestCase):
    def test_each_lot_has_a_texture_and_some_will_not_serve(self):
        w = world()
        names = [selva.soil(w, dict(x=x, y=y)) for x, y in selva.frontier(w)]
        self.assertTrue(set(names) <= set(selva.SOILS))
        unfit = sum(not selva.SOILS[n]["fit"] for n in names)
        self.assertTrue(10 < unfit < 50)

    def test_soil_is_found_out_only_when_the_land_is_opened(self):
        w = frontier_world()
        w["homes"][0]["animals"] = dict(vacas=0)
        lot = dict(x=-58.8, y=-14.0, work=1, stage="secado", home=1, worker=1, since=0, soil="arena")
        selva.land(w)["lots"]["a"] = lot
        self.assertNotIn("knownBy", lot)
        i = selva.plot_from(w, lot)
        selva.discover(w, lot, i)
        z = w["plots"][i]
        self.assertFalse(z["soilFit"])
        self.assertEqual(z["stage"], "Rastrojo · suelo no apto")
        self.assertIn(1, lot["knownBy"])
        self.assertIn("no sirve", w["lab"]["events"][0]["text"])

    def test_unfit_soil_barely_grows_a_crop(self):
        from campo.agro import Agronomy as Agro
        good = dict(crop="corn", cycle=120, age=0, water=60, fertility=70, protection=5, pest=False,
                    biomass=0.0, loss=0, growth=0, soil="franco")
        bad = dict(good, soil="arcilla")
        for z in (good, bad):
            for _ in range(10):
                Agro().day(z, dict(rain=4, et=4))
        self.assertLess(bad["biomass"], good["biomass"] * 0.5)
