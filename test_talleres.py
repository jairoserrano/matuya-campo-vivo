"""Las plantas no ocupan el carril ni mandan a sus dueños dentro del muro."""
import tempfile
from pathlib import Path
from unittest import TestCase

from campo import fabricas, faenas, lab, talleres
from campo.live import World


class Workshops(TestCase):
    def test_persistent_entrances_and_walls(self):
        with tempfile.TemporaryDirectory() as tmp:
            # Solo geometría y agenda, sin arrancar un puente de decisiones.
            world = World(Path(tmp)/"w.json", population=50, regional=True, expand=True,
                          realism=True, bridge=object(), autosave=False)
            w = world.state
            w["lab"]["flags"]["sinMagia"] = True
            w["minute"] = faenas.FACTORY[0]
            fabricas.setup(w)
            plants = list(w["fabricas"]["plants"].values())
            self.assertEqual(len(plants), 10)
            walls = lab.road_walls(w, [])
            people = {a["id"]: a for a in w["farmers"]}
            faenas.schedule(w, people)
            for p in plants:
                x, y, a, b = p["x"], p["y"], p["halfWidth"], p["halfDepth"]
                self.assertIn((x, y, a, b), walls)
                self.assertFalse(talleres.road(w["town"], x, y))
                u, v = p["workX"], p["workY"]
                self.assertGreater(abs(u-x), a)
                self.assertEqual((2*u, 2*v), (round(2*u), round(2*v)))
                self.assertFalse(any(abs(u-cx)<rx+.2 and abs(v-cy)<ry+.2
                                     for cx, cy, rx, ry, *extra in walls if not extra))
                worker = people[p["owner"]]
                if worker.get("assignment") == faenas.LABEL[p["kind"]]:
                    self.assertEqual((worker["destX"], worker["destY"]), (u, v))
                before = dict(p)
                talleres.locate(w, p)
                self.assertEqual(p, before)
            w["lab"]["flags"]["sinMagia"] = False
            self.assertEqual(talleres.walls(w), ())

    def test_rural_owner_without_a_plot(self):
        w = dict(day=1, town=dict(rings=10, pitch=5.6, core=5),
                 farmers=[dict(id=1, home=1, x=-47.6, y=-14.0)], plots=[],
                 homes=[dict(id=1, x=-47.6, y=-14.0, rural=True)], fabricas=dict(plants={}))
        p = dict(owner=1)
        fabricas.place(w, p)
        self.assertIn("workX", p)
        self.assertLess(abs(p["x"]+47.6), 4)
        self.assertFalse(talleres.road(w["town"], p["x"], p["y"]))
