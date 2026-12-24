"""Aprender a sembrar distinto (opción `aprendeSiembra`)."""

import unittest

from campo import siembra, yuca, semillas
from test_plaza import world


def farm(**traits):
    yuca.register()
    w = world(aprendeSiembra=True, yuca=True)
    w["society"]["groups"] = [dict(cash=0.0, stock={})]
    for a, h in zip(w["farmers"], w["homes"]):
        a["cash"] = 100.0
        h["pantry"] = dict(yam=2000.0, corn=2000.0, beans=500.0, rice=500.0, banana=0.0, cassava=0.0)
    w["plots"] = [dict(x=float(i), y=0.0, crop="corn", owner=1 + (i == 1), tenant=0, version=1, cycle=120, age=0,
                       biomass=0.0, growth=0, water=80, fertility=75.0, community=0) for i in range(2)]
    w["lab"]["people"]["1"].update(dict(curiosity=.2, risk=.5, tradition=0.0), **traits)
    w["lab"]["people"]["2"].update(curiosity=.1, risk=.5, tradition=0.0)
    for i in "12":
        w["lab"]["people"][i]["siembra"] = dict(kg={k: siembra.reference(w, k) * .5 for k in ("corn", "beans", "rice", "yam", "banana")},
                                                seen={}, price={})
    return w


class Siembra(unittest.TestCase):
    def setUp(self):
        self.addCleanup(yuca.unregister)

    def test_the_curious_try_and_neighbours_copy_what_works(self):
        w = farm(curiosity=.9, risk=.9)
        for k in w["society"]["market"]["prices"]:
            w["society"]["market"]["prices"][k] = 1.0
        w["society"]["market"]["prices"]["cassava"] = 8.0
        for i in "12":  # a nadie le ha ido bien con lo demás
            w["lab"]["people"][i]["siembra"]["kg"] = dict(corn=2000, beans=1, rice=1, yam=1, banana=1)
        siembra.decide(w, 1, "corn", 2000)  # la vecina no es curiosa: repite
        self.assertEqual(w["plots"][1]["crop"], "corn")
        siembra.decide(w, 0, "corn", 2000)
        self.assertEqual(w["plots"][0]["crop"], "cassava")
        self.assertEqual(w["farmers"][0]["cash"], 100 - siembra.STAKES)
        self.assertEqual(w["plots"][0]["why"]["reason"], "quiere probar algo nuevo")
        siembra.decide(w, 0, "cassava", 9000)  # la vecina ve la cosecha
        w["lab"]["people"]["2"]["contacts"] = [1]
        siembra.decide(w, 1, "corn", 2000)
        self.assertEqual(w["plots"][1]["crop"], "cassava")
        self.assertEqual(w["farmers"][1]["cash"], 100)  # las estacas se las regalaron

    def test_a_bad_result_is_not_copied(self):
        w = farm()
        siembra.learn(w, w["farmers"][0], "cassava", 100, .5)
        siembra.decide(w, 0, "corn", 4000)
        self.assertNotEqual(w["plots"][0]["crop"], "cassava")

    def test_without_seed_the_crop_is_not_an_option(self):
        w = farm()
        w["society"]["market"]["prices"]["beans"] = 90.0
        w["homes"][0]["pantry"]["beans"] = 1.0
        siembra.decide(w, 0, "corn", 4000)
        self.assertNotIn("beans", w["plots"][0]["why"]["values"])
        w = farm()
        w["society"]["market"]["prices"]["beans"] = 90.0
        siembra.decide(w, 0, "corn", 4000)
        self.assertEqual(w["plots"][0]["crop"], "beans")

    def test_tradition_holds_a_family_back(self):
        for tradition, kept in ((0.0, False), (.9, True)):
            w = farm(tradition=tradition)
            z = w["plots"][0]
            w["plots"][1]["cycle"] = 0  # nadie más compite por el precio
            w["homes"][0]["tradition"] = "corn"
            for k in w["society"]["market"]["prices"]:
                w["society"]["market"]["prices"][k] = .01
            w["society"]["market"]["prices"].update(corn=1.0, rice=1.3)
            w["lab"]["people"]["1"]["siembra"]["kg"].update(corn=2000, rice=2250)
            siembra.decide(w, 0, "corn", 2000)
            self.assertEqual(z["crop"] == "corn", kept)

    def test_reserved_seed_is_kept(self):
        w = farm()
        z = w["plots"][0]
        kg = semillas.need(z)
        w["society"]["market"]["prices"]["beans"] = 90.0
        siembra.decide(w, 0, "corn", 4000)
        self.assertAlmostEqual(z["savedSeed"]["corn"], kg)

    def test_off(self):
        w = farm()
        w["lab"]["flags"]["aprendeSiembra"] = False
        siembra.decide(w, 0, "corn", 4000)
        self.assertNotIn("why", w["plots"][0])


if __name__ == "__main__":
    unittest.main()
