"""Horarios y viajes creíbles (opción `viajes`)."""

import unittest

from campo import viajes, plaza, abasto
from test_plaza import world, minute, food, money, person


def far(on=True):
    w = world(viajes=on)
    w["minute"] = 960
    w["farmers"][0].update(x=-40.0, y=0.0)
    return w


class Tiempo(unittest.TestCase):
    def test_who_lives_far_leaves_earlier(self):
        w = far()
        near = person(9, 1, x=-6.0, y=9.0)
        self.assertEqual(viajes.start(w, w["farmers"][0]), 901)
        self.assertEqual(viajes.start(w, near), 960)
        self.assertEqual(viajes.start(far(False), w["farmers"][0]), 960)

    def test_unreachable_goals_are_dropped(self):
        w = far()
        w["minute"] = 1015
        a = w["farmers"][0]
        shop, home = dict(id="shop", x=-6, y=10), dict(id="home", x=-40, y=0)
        self.assertEqual(viajes.reachable(w, a, [shop, home]), [home])
        self.assertEqual(viajes.reachable(w, a, [shop]), [shop])
        w["lab"]["flags"]["viajes"] = False
        self.assertEqual(len(viajes.reachable(w, a, [shop, home])), 2)

    def test_patience_follows_the_estimate(self):
        w = far()
        d = dict(selected="shop", options=[dict(id="shop", x=-6, y=10)])
        self.assertGreater(viajes.patience(w, w["farmers"][0], d), 100)
        first = d["estimate"]
        w["farmers"][0]["x"] = -10.0
        viajes.patience(w, w["farmers"][0], d)
        self.assertEqual(d["estimate"], first)  # lo que calculó al salir

    def test_each_person_learns_their_pace(self):
        w = far()
        a = w["farmers"][0]
        for _ in range(100):
            a.update(action="En camino", x=a["x"] + .2)
            viajes.observe(w)
        self.assertAlmostEqual(viajes.paces(w)["pace"]["1"], .2, places=1)


class Mandados(unittest.TestCase):
    def test_one_visit_collects_every_errand(self):
        w = far()
        w["lab"]["flags"]["abasto"] = True
        for item in ("materiales", "herramientas"):
            abasto.errand(w, 1, item, 1, 0, 0, "tienda")
        abasto.pick_up(w, w["farmers"][0])
        self.assertEqual([e["leg"] for e in abasto.state(w)["errands"]], [2, 2])

    def test_neighbour_brings_the_market_and_is_paid_back(self):
        w = world(viajes=True)  # el día 10 es miércoles: hay mercado
        sick = person(3, 3, cash=50.0, x=-18.0)
        sick.pop("_traits")
        w["farmers"].append(sick)
        from campo.evidence import profile
        profile(w, sick).update(trust=.6, social=.5, solidarity=.2, ambition=.5, contacts=[], ill=99)
        w["homes"].append(dict(id=3, side=0, x=-18.0, y=0.0, reserveDays=2, food=dict(need=5.0, missing=0.0),
                               pantry=dict(yam=0.0, corn=0.0, beans=0.0)))
        kg, um = food(w), money(w)
        real = plaza.look
        plaza.look = lambda w_, r, a, people: None  # la vendedora tarda en atender
        try:
            for t in range(420, 500):
                w["farmers"][0].update(x=-19.0, y=0.0)
                w["minute"] = t
                for a in w["farmers"]:
                    a["assignment"] = a["action"] = ""
                plaza.schedule(w, {a["id"]: a for a in w["farmers"]})
        finally:
            plaza.look = real
        self.assertEqual(plaza.state(w)["trips"][0]["favor"], 3)
        for t in range(500, 720):
            minute(w, t)
        self.assertGreater(sum(w["homes"][2]["pantry"].values()), 5)
        self.assertGreater(sum(w["homes"][0]["pantry"].values()), 10)
        self.assertLess(sick["cash"], 50)
        self.assertAlmostEqual(food(w), kg)
        self.assertAlmostEqual(money(w), um)


if __name__ == "__main__":
    unittest.main()
