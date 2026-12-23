"""El bus siempre está en algún lugar (opción `busReal`)."""

import unittest

import test_movilidad
import test_transito
from campo import movilidad as m, paradero as p, transito as t


class Publico(test_transito.Transit):
    """También repite las pruebas de tránsito con la opción encendida."""

    def setUp(self):
        super().setUp()
        self.w["lab"]["flags"]["busReal"] = True
        p.state(self.w)["Bus"]["stop"] = -22

    test_school_pickup_space_before_passengers_board = None  # parten de una calle sin buses estacionados
    test_emergency_retains_trip_and_releases_it_on_reassignment = None

    def go(self, minute, volunteer=True, tickets=True):
        """Un minuto completo: ofertas, decisión de cada persona y despacho."""
        self.w.update(minute=minute, tick=minute)
        t.prepare(self.w, self.by)
        offers = {u: a.pop("travel", {}) for u, a in self.by.items()}
        for u, o in offers.items():
            o.update(volunteer=volunteer and u == "C1" and bool(o.get("driver")),
                     ticket=tickets and u != "C1" and bool(o.get("passenger")))
        t.settle(self.w, self.by, offers)
        p.refresh(self.w)
        return next((c for c in self.s["cars"] if c["kind"] == "Bus"), None)

    def place(self, x):
        for a in self.by.values():
            a.update(x=x, y=6.5, energy=20.0)

    def test_the_bus_stays_where_the_trip_ended(self):
        self.place(-22)
        self.assertIsNotNone(self.go(480))
        self.assertTrue(p.state(self.w)["Bus"]["moving"])
        for k in range(481, 520):
            self.go(k, volunteer=False)
        row = p.state(self.w)["Bus"]
        self.assertEqual((row["stop"], row["moving"]), (-6, False))
        self.assertEqual((row["x"], row["y"]), p.SLOTS["Bus"][-6])

    def test_no_trip_leaves_from_a_stop_without_a_bus(self):
        p.state(self.w)["Bus"]["stop"] = -6
        self.place(-22)
        self.assertIsNone(self.go(480))
        self.assertIn("Sin bus", [r["kind"] for r in self.b["journal"]])

    def test_someone_drives_it_empty_to_the_next_departure(self):
        p.state(self.w)["Bus"]["stop"] = -6
        self.place(-6)
        cash = self.cash()
        c = self.go(485)  # el próximo viaje sale a las 9:00 desde la escuela
        self.assertEqual((c["start"], c["end"], c["passengers"]), (-6, 17, []))
        self.assertAlmostEqual(self.cash(), cash)
        for k in range(486, 539):
            self.go(k, volunteer=False)
        self.assertEqual(p.state(self.w)["Bus"]["stop"], 17)

    def test_without_a_driver_or_money_it_stays(self):
        p.state(self.w)["Bus"]["stop"] = -6
        self.place(-6)
        self.assertIsNone(self.go(485, volunteer=False))
        self.w["society"]["state"]["budget"] = 0.5
        self.assertIsNone(self.go(490))
        self.assertEqual(p.state(self.w)["Bus"]["stop"], -6)

    def test_it_does_not_start_an_errand_it_cannot_finish(self):
        p.state(self.w)["Bus"]["stop"] = -6
        self.w["minute"] = 535  # a las 9:00 ya no llega; a las 10:30 sale desde donde está
        self.assertIsNone(p.errand(self.w))

    def test_at_night_it_goes_back_to_the_first_stop(self):
        p.state(self.w)["Bus"]["stop"] = 17
        self.w["minute"] = 1175
        self.assertEqual(p.errand(self.w), -22)
        self.w["minute"] = 1300
        self.assertIsNone(p.errand(self.w))

    def test_people_walk_around_the_parked_bus(self):
        x, y = p.SLOTS["Bus"][-22]
        self.assertIn([x, y, *p.SIZE], t.obstacles(self.w))
        self.assertIn([x, y, *p.SIZE], t.obstacles(self.w, upcoming=True))

    def test_off_leaves_no_trace(self):
        self.w["lab"]["flags"]["busReal"] = False
        p.refresh(self.w)
        self.assertNotIn("buses", self.w)
        self.assertEqual(p.parked(self.w), [])

    def test_turning_mobility_off_removes_the_parked_buses(self):
        p.refresh(self.w)
        self.w["lab"]["flags"].update(mobility=False)
        for k in ("traffic", "bus"):
            self.w.pop(k, None)
        m.settle(self.w)
        self.assertNotIn("buses", self.w)


class Escolar(test_movilidad.Movilidad):
    def setUp(self):
        super().setUp()
        self.w["lab"]["flags"]["busReal"] = True
        p.state(self.w)["Colectivo"]["stop"] = m.WEST

    def test_without_the_bus_there_is_no_offer_and_it_is_brought_back(self):
        p.state(self.w)["Colectivo"]["stop"] = m.EAST
        b = m.book(self.w)
        people = {a["id"]: a for a in self.w["farmers"]}
        self.w["minute"] = 390
        m.prepare(self.w, people)
        self.assertFalse(b.get("offers"))
        a = self.w["farmers"][0]
        a.update(x=m.EAST, y=m.LANE)
        budget = self.w["society"]["state"]["budget"]
        self.w.update(minute=727, tick=self.w["tick"] + 337)
        m.prepare(self.w, people)
        self.assertTrue(a["travel"]["driver"])
        a["travel"]["volunteer"] = True
        m.settle(self.w)
        self.assertTrue(self.w["bus"]["empty"])
        self.assertAlmostEqual(self.w["society"]["state"]["budget"], budget - .84)
        self.w["minute"] = 727 + 30
        m.prepare(self.w, people)
        self.assertNotIn("bus", self.w)
        self.assertEqual(p.state(self.w)["Colectivo"]["stop"], m.WEST)

    def test_it_waits_at_school_for_the_children_it_took(self):
        p.state(self.w)["Colectivo"]["stop"] = m.EAST
        m.book(self.w)["outDay"] = self.w["day"]
        self.w["minute"] = 602
        self.assertFalse(p.school_errand(self.w))


if __name__ == "__main__":
    unittest.main()
