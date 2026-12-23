"""Tránsito en el motor BESA. Las pruebas usan mundos privados sin tocar la partida."""

import math
import unittest
from campo.live import Bridge


class Steps(unittest.TestCase):
    def setUp(self):
        self.engine = Bridge()
        self.addCleanup(self.engine.close)

    def meet(self, routes, walls=(), count=25, enabled=True):
        farmers = [
            dict(
                uid="C" + str(i), id=i, x=x, y=y, assignment="Reunión", destX=u, destY=v
            )
            for i, (x, y, u, v) in enumerate(routes, 1)
        ]
        events = set()
        for tick in range(1, count + 1):
            old = [(p["x"], p["y"]) for p in farmers]
            farmers = self.engine.exchange(
                dict(
                    farmers=farmers,
                    plots=[dict(crop="empty")],
                    tick=tick,
                    minute=500 + tick,
                    routing=True,
                    avoidance=enabled,
                    **(dict(walls=walls) if tick == 1 else {}),
                )
            )
            if not enabled:
                return farmers
            for i, a in enumerate(farmers):
                if a.get("passage"):
                    events.add(a["passage"])
                self.assertLessEqual(math.dist(old[i], (a["x"], a["y"])), 0.71)
                if a.get("passage") == "espera":
                    self.assertEqual(a["action"], "En camino")
                for j, b in enumerate(farmers[:i]):
                    for step in range(11):
                        t = step / 10
                        delta = [
                            (old[i][k] - old[j][k]) * (1 - t) + (a[key] - b[key]) * t
                            for k, key in enumerate(("x", "y"))
                        ]
                        self.assertGreaterEqual(math.hypot(*delta), 0.49)
        self.assertTrue(all(p["action"] == "Reunión" for p in farmers), farmers)
        return events

    def test_head_on(self):
        self.assertIn("desvío", self.meet([(-2, 0, 2, 0), (2, 0, -2, 0)]))

    def test_crossing(self):
        self.meet([(0, -2, 0, 2), (-2, 0, 2, 0), (2, 0, -2, 0), (0, 2, 0, -2)])

    def test_shared_entrance(self):
        self.assertIn("puesto", self.meet([(-2, 0, 0, 0), (2, 0, 0, 0), (0, 2, 0, 0)]))

    def test_off(self):
        group = self.meet([(-0.5, 0, 1, 0), (0.5, 0, -1, 0)], enabled=False)
        self.assertEqual(group[0]["x"], group[1]["x"])

    def test_family_activities(self):
        persons = [
            dict(
                uid="R" + str(i),
                age=age,
                homeX=i * 4 + 20,
                homeY=0,
                energy=90,
                connection=55,
            )
            for i, age in enumerate([0, 6, 8, 76])
        ]
        movement = set()
        for tick in range(1, 18):
            batch = self.engine.exchange(
                dict(
                    farmers=[],
                    residents=persons,
                    plots=[dict(crop="empty")],
                    tick=tick,
                    minute=560 + tick,
                    routing=True,
                    avoidance=True,
                    **(dict(walls=[]) if tick == 1 else {}),
                )
            )
            persons = batch["residents"]
            self.assertEqual(persons[0]["gait"], "En pausa")
            self.assertEqual(len(set((p["mapX"], p["mapY"]) for p in persons)), 4)
            movement.update(p["gait"] for p in persons)
        self.assertTrue({"Corriendo", "Paseando"} <= movement)

    def resident(self, tick, *, vehicles=(), incoming=(), walls=None, age=68,
                 enabled=True, x=0, y=0, more=(), **fields):
        person = dict(uid="R9", age=age, homeX=3, homeY=5, energy=80,
                      connection=55, mapX=x, mapY=y)
        person.update(fields)
        return self.engine.exchange(dict(
            farmers=[], residents=[person, *more], plots=[dict(crop="empty")],
            tick=tick, minute=560 + tick, routing=True, avoidance=enabled,
            vehicles=vehicles, incoming=incoming,
            **(dict(walls=walls or []) if tick == 1 else {}),
        ))["residents"]

    def test_yield_uses_one_step_and_one_movement_charge(self):
        # El primer minuto no coincide con el turno ordinario de R9.
        for t in [1, 2]:
            r, = self.resident(t, vehicles=[[0, 0, 0, 0]])
            self.assertEqual((r["passage"], r["yieldTo"]), ("cede", "Vehículo"))
            self.assertEqual(r["gait"], "Paseando")
            self.assertEqual(math.hypot(r["mapX"], r["mapY"]), .5)
            self.assertAlmostEqual(r["energy"], 80 - .055 - .012)

    def test_anticipate_truck_and_step_out_laterally(self):
        truck = [[0, 0, 1, .48]]
        r, = self.resident(1, incoming=truck)
        self.assertEqual((r["mapX"], abs(r["mapY"])), (0, .5))
        r, = self.resident(2, x=r["mapX"], y=r["mapY"], vehicles=truck, incoming=truck)
        self.assertEqual((r["mapX"], abs(r["mapY"])), (0, 1))
        self.assertEqual(r["passage"], "cede")
        self.assertAlmostEqual(r["energy"], 80 - .055 - .012)

    def test_no_exit_does_not_cut_a_corner_or_jump_a_wall(self):
        walls = [[x, y, 0, 0] for x, y in [(.5, 0), (-.5, 0), (0, .5), (0, -.5)]]
        r, = self.resident(1, vehicles=[[0, 0, 0, 0]], walls=walls)
        self.assertEqual((r["mapX"], r["mapY"]), (0, 0))
        self.assertEqual((r["gait"], r["passage"]), ("En pausa", "espera"))
        self.assertAlmostEqual(r["energy"], 80 - .055)

    def test_reserve_occupied_neighbors_before_stepping_aside(self):
        other = dict(uid="R10", age=70, mapX=-.5, mapY=0, energy=85, connection=60)
        r, b = self.resident(1, vehicles=[[0, 0, 0, 0]], more=[other])
        self.assertNotEqual((r["mapX"], r["mapY"]), (-.5, 0))
        self.assertNotEqual((r["mapX"], r["mapY"]), (b["mapX"], b["mapY"]))

    def test_new_entrance_does_not_pay_for_a_previous_position(self):
        r, = self.resident(1, x=None, y=None, incoming=[[2.5, 4, 0, 0]])
        self.assertNotIn("passage", r)
        self.assertEqual(r["gait"], "En pausa")
        self.assertAlmostEqual(r["energy"], 80 - .055)
        self.assertNotEqual((r["mapX"], r["mapY"]), (2.5, 4))

    def test_no_invented_steps_for_infant_or_disabled_routing(self):
        r, = self.resident(1, age=1, incoming=[[0, 0, 1, .48]])
        self.assertEqual((r["mapX"], r["mapY"], r["gait"]), (0, 0, "En pausa"))
        r, = self.resident(2, enabled=False, vehicles=[[0, 0, 0, 0]])
        self.assertIsNone(r.get("mapX"))
        self.assertIsNone(r.get("mapY"))

    def test_school_bus_reserves_both_edges_even_off_grid(self):
        # A 15,607… la caja alcanza la columna 17. Los incrementos
        # fraccionarios pueden detenerse antes del extremo derecho.
        bus = [[17 - 39 / 28, 6.5, 1.4, .5]]
        r, = self.resident(1, x=17, y=7, vehicles=bus)
        self.assertEqual((r["passage"], r["yieldTo"]), ("cede", "Vehículo"))
        self.assertNotEqual((r["mapX"], r["mapY"]), (17, 7))
        self.assertGreater(max(abs(r["mapX"] - bus[0][0]) - 1.4,
                               abs(r["mapY"] - 6.5) - .5), 0)

    def test_yield_preserves_rest_recovery(self):
        r, = self.resident(1, energy=.001, vehicles=[[0, 0, 0, 0]])
        self.assertAlmostEqual(r["energy"], .001 + .16 - .012)
        self.assertEqual(r["passage"], "cede")


class Patience(unittest.TestCase):
    """Opción `cedePaso`: esperar a que pase quien viene, en vez de dar media vuelta."""

    def setUp(self):
        self.engine = Bridge()
        self.addCleanup(self.engine.close)

    # Una cerca en x=0 con portillos de una sola celda.
    @staticmethod
    def fence(*gates, reach=20):
        edges = [-reach, *sorted(gates), reach]
        rows = []
        for i, (a, b) in enumerate(zip(edges, edges[1:])):
            low = a if i == 0 else a + .5
            high = b if i == len(edges) - 2 else b - .5
            rows.append([0, (low + high) / 2, 0, (high - low) / 2])
        return rows

    def walk(self, people, walls, patience, count=90, leaves=None):
        """Recorre hasta que llega C1. Devuelve minutos, devoluciones y avisos de C1."""
        farmers = [dict(uid="C" + str(i), id=i, x=x, y=y, assignment="Reunión", destX=u, destY=v)
                   for i, (x, y, u, v) in enumerate(people, 1)]
        back, last, codes = 0, None, []
        for tick in range(1, count + 1):
            old = farmers[0]["x"], farmers[0]["y"]
            if leaves and tick >= leaves[0]:
                farmers[1].update(destX=leaves[1], destY=leaves[2])
            farmers = self.engine.exchange(dict(
                farmers=farmers, plots=[dict(crop="empty")], tick=tick, minute=500 + tick,
                routing=True, avoidance=True, patience=patience,
                **(dict(walls=walls) if tick == 1 else {})))
            a = farmers[0]
            step = a["x"] - old[0], a["y"] - old[1]
            codes.append(a.get("passage"))
            if step != (0, 0):
                back += bool(last and step[0] * last[0] + step[1] * last[1] < 0)
                last = step
            if a["action"] == "Reunión":
                return tick, back, codes
        return None, back, codes

    def test_wait_for_someone_who_is_leaving_the_gate(self):
        # C2 está en el portillo cuando llega C1 y sale dos minutos después. El otro queda lejos.
        people = [(-2, 0, 4, 0), (0, 0, 0, 0)]
        leaves = (5, 0.5, 4)
        slow, _, _ = self.walk(people, self.fence(0, 14), False, leaves=leaves)
        self.assertGreater(slow or 999, 30, "sin la opción se va por el otro portillo")
        self.engine.close()
        self.engine = Bridge()
        self.addCleanup(self.engine.close)
        tick, back, codes = self.walk(people, self.fence(0, 14), True, leaves=leaves)
        self.assertIn("espera", codes)
        self.assertEqual(back, 0)
        self.assertLess(tick, 25)
        self.assertLess(tick, slow or 999)

    def test_two_occupied_gates_do_not_bounce_forever(self):
        # Hay alguien quieto en los dos portillos cercanos. El tercero está libre.
        people = [(-2, 1, 4, 1), (0, 0, 0, 0), (0, 6, 0, 6)]
        tick, back, codes = self.walk(people, self.fence(-14, 0, 6), True, 140)
        self.assertIsNotNone(tick, "no llegó")
        self.assertLessEqual(back, 3)

    def test_patience_has_a_limit(self):
        # Quien está quieto en el portillo no detiene a nadie todo el día.
        people = [(-2, 0, 4, 0), (0, 0, 0, 0)]
        tick, back, codes = self.walk(people, self.fence(0, 8), True)
        self.assertIsNotNone(tick, "no llegó")
        self.assertTrue(1 <= codes.count("espera") <= 6, codes)

    def test_short_way_around_is_taken_at_once(self):
        # En campo abierto se rodea a la otra persona sin esperar, como siempre.
        _, _, codes = self.walk([(-2, 0, 2, 0), (0, 0, 0, 0)], [], True)
        self.assertIn("desvío", codes)
        self.assertNotIn("espera", codes)

    def test_off_keeps_the_previous_routes(self):
        people = [(-2, 1, 4, 1), (0, 0, 0, 0), (0, 6, 0, 6)]
        tick, back, codes = self.walk(people, self.fence(-14, 0, 6), False, 140)
        self.assertNotIn("espera", codes)
        self.assertGreater(back, 3, "la oscilación que corrige la opción")
