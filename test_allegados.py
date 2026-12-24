"""Casarse y vivir con una de las dos familias (opción `casaFamiliar`)."""

import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from campo import allegados as al, bonds, dynamics as dy
from campo.live import World


class Town(unittest.TestCase):
    bridge = object()

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.world = World(Path(tmp.name) / "p.json", population=50, regional=True, expand=True, realism=True,
                                    **(dict(bridge=self.bridge) if self.bridge else {}))
        if not self.bridge:
            self.addCleanup(self.world.close)
        w = self.w = self.world.state
        w["lab"]["flags"].update(demography=True, socialLife=True, casaFamiliar=True)
        self.ps = bonds.setup(w)["people"]
        self.d = w["lab"]["dynamics"]
        self.d["weddings"] = len(dy.SITES)
        self.by = {a["id"]: a for a in w["farmers"]}
        pool = [a for a in w["farmers"] if a["role"] == "Hija adulta" and a["age"] >= 18]
        self.a = pool[0]
        self.b = next(b for b in pool if bonds.compatible(w, self.a, b))
        for x, y in ((self.a, self.b), (self.b, self.a)):
            self.ps[x["uid"]].update(dating=y["uid"], since=w["day"] - al.WAIT)

    def home(self, a):
        return self.w["homes"][a["home"] - 1]

    def hosts(self, a):
        return [self.by[i] for i in self.home(a)["members"] if i != a["id"]]


class Allegados(Town):
    def permit(self, stays, moves):
        for x in self.hosts(stays):
            al.answered(self.w, moves, x, "aceptada")

    def asks(self):
        """Las conversaciones que se piden a las 19:00."""
        self.w["minute"] = al.ASK
        used = set()

        def pair(a, b, kind):
            if {a["uid"], b["uid"]} & used:
                return []
            used.update((a["uid"], b["uid"]))
            return [bonds.proposal(self.w, a, b, kind)]
        return list(al.evening(self.w, self.by, pair))

    def test_off_or_with_sites_left_nothing_changes(self):
        w = self.w
        w["lab"]["flags"]["casaFamiliar"] = False
        self.assertEqual(self.asks(), [])
        self.assertFalse(dy.wedding(w, self.a, self.b))
        w["lab"]["flags"]["casaFamiliar"] = True
        self.d["weddings"] = 0
        self.assertEqual(self.asks(), [])
        n = len(w["homes"])
        self.assertTrue(dy.wedding(w, self.a, self.b))
        self.assertEqual(len(w["homes"]), n + 1)
        self.assertNotIn("withFamily", self.d)

    def test_without_permission_there_is_no_wedding(self):
        self.assertFalse(dy.wedding(self.w, self.a, self.b))
        self.permit(self.a, self.b)
        first = self.hosts(self.a)[0]
        al.answered(self.w, self.b, first, "rechazada")
        self.assertFalse(dy.wedding(self.w, self.a, self.b))

    def test_only_one_person_moves_and_keeps_the_money(self):
        w, a, b = self.w, self.a, self.b
        old, n, cash = b["home"], len(w["homes"]), b["cash"]
        total = sum(x["cash"] for x in w["farmers"])
        pantry = dict(self.home(a)["pantry"])
        self.permit(a, b)
        self.assertTrue(dy.wedding(w, a, b))
        self.assertEqual((a["home"], b["home"], len(w["homes"])), (self.home(a)["id"], a["home"], n))
        self.assertIn(b["id"], self.home(a)["members"])
        self.assertNotIn(b["id"], w["homes"][old - 1]["members"])
        self.assertEqual(b["cash"], cash)
        self.assertAlmostEqual(sum(x["cash"] for x in w["farmers"]), total)
        self.assertEqual(self.home(a)["pantry"], pantry)
        self.assertEqual(self.d["partners"][str(a["id"])], b["id"])
        self.assertEqual((self.d["weddings"], al.used(self.d)), (len(dy.SITES) + 1, len(dy.SITES)))

    def test_each_adult_of_the_house_is_asked_one_per_night(self):
        w = self.w
        seen = []
        for _ in range(8):
            z = [z for z in self.asks() if {z["source"], z["target"]} & {self.a["uid"], self.b["uid"]}]
            if not z:
                break
            self.assertEqual(len(z), 1)
            self.assertEqual(z[0]["kind"], al.KIND)
            people = {x["uid"]: x for x in w["farmers"]}
            moves, host = people[z[0]["source"]], people[z[0]["target"]]
            self.assertIn(moves, (self.a, self.b))
            stays = self.b if moves is self.a else self.a
            self.assertEqual(host["home"], stays["home"])
            self.assertAlmostEqual(z[0]["threshold"], 0.43 + al.CROWD * al.size(self.home(host)), 3)
            seen.append(host["uid"])
            al.answered(w, moves, host, "aceptada")
            w["day"] += 1
        self.assertEqual(sorted(seen), sorted(x["uid"] for x in self.hosts(stays)))
        self.assertTrue(al.agreed(w, self.a, self.b))

    def test_a_no_sends_them_to_the_other_house_and_expires(self):
        w = self.w
        z = self.asks()[0]
        people = {x["uid"]: x for x in w["farmers"]}
        al.answered(w, people[z["source"]], people[z["target"]], "rechazada")
        other = self.asks()[0]
        self.assertNotEqual(people[z["target"]]["home"], people[other["target"]]["home"])
        al.answered(w, people[other["source"]], people[other["target"]], "rechazada")
        self.assertEqual(self.asks(), [])
        self.assertEqual(self.d["waitingHome"], {"no les dieron permiso": 1})
        w["day"] += al.AGAIN_NO
        self.assertEqual(len(self.asks()), 1)

    def test_a_house_with_the_former_partner_is_not_an_option(self):
        w = self.w
        host = self.hosts(self.a)[0]
        host["parents"], self.a["parents"] = [], []
        self.a["role"] = host["role"] = "Separado/a"
        self.assertEqual(al.obstacle(w, self.a, self.b, self.by), "expareja en la casa")
        self.assertIsNone(al.obstacle(w, self.b, self.a, self.by))
        self.permit(self.a, self.b)
        self.assertFalse(dy.wedding(w, self.a, self.b))
        self.permit(self.b, self.a)
        home = self.b["home"]
        self.assertTrue(dy.wedding(w, self.a, self.b))
        self.assertEqual(self.a["home"], home)
        # Ya con otro estado civil, se sigue sabiendo quién fue su pareja.
        self.assertTrue(al.former(w, self.a, host))

    def test_who_lives_alone_can_receive_a_partner_but_not_leave(self):
        w = self.w
        other = next(h for h in w["homes"] if h["id"] not in (self.a["home"], self.b["home"]))
        for x in self.hosts(self.a):
            x["home"] = other["id"]
        dy.refresh(w)
        self.assertEqual(self.home(self.a)["members"], [self.a["id"]])
        self.assertTrue(bonds.compatible(w, self.a, self.b))
        self.assertEqual(al.obstacle(w, self.b, self.a, self.by), "dejaría la casa sola")
        w["lab"]["flags"]["casaFamiliar"] = False
        self.assertFalse(bonds.compatible(w, self.a, self.b))  # sin la opción, la regla de siempre
        w["lab"]["flags"]["casaFamiliar"] = True
        home = self.a["home"]
        self.assertTrue(dy.wedding(w, self.a, self.b))  # no hay a quién pedirle permiso
        self.assertEqual(self.b["home"], home)

    def test_a_trip_does_not_end_the_relationship(self):
        w = self.w
        w["day"], w["minute"] = 8, 1170
        self.b["absent"] = True
        for on, kept in ((True, self.b["uid"]), (False, None)):  # sin la opción, la regla de siempre
            w["lab"]["flags"]["casaFamiliar"] = on
            by = {x["uid"]: x for x in w["farmers"]}
            list(bonds.opportunities(w, by, {u: x["home"] for u, x in by.items()}))
            self.assertEqual(self.ps[self.a["uid"]].get("dating"), kept)

    def test_two_people_who_live_alone_wait(self):
        w = self.w
        other = next(h for h in w["homes"] if h["id"] not in (self.a["home"], self.b["home"]))
        for x in [*self.hosts(self.a), *self.hosts(self.b)]:
            x["home"] = other["id"]
        dy.refresh(w)
        self.assertTrue(bonds.compatible(w, self.a, self.b))  # no se acaba el noviazgo
        self.assertFalse(dy.wedding(w, self.a, self.b))
        self.assertEqual(self.asks(), [])
        self.assertEqual(self.d["waitingHome"], {"dejaría la casa sola": 1})

    def test_a_separated_host_is_not_the_former_partner_of_everyone(self):
        host = self.hosts(self.a)[0]
        host["role"] = self.b["role"] = "Separado/a"  # cada quien se separó de otra persona, en otra casa
        self.assertFalse(al.former(self.w, self.b, host))
        self.assertIsNone(al.obstacle(self.w, self.a, self.b, self.by))

    def test_the_house_has_a_limit_and_children_are_not_left_alone(self):
        w = self.w
        with patch.object(al, "ROOMS", 0):
            self.assertEqual(al.obstacle(w, self.a, self.b, self.by), "no caben")
            self.asks()
            self.assertEqual(self.d["waitingHome"], {"no caben": 1})
        child = dict(uid="R9999", age=5, role="Hija", sex="F", parents=[self.b["uid"]], birthday=w["day"] + 10)
        self.home(self.b)["relatives"].append(child)
        self.assertEqual(al.obstacle(w, self.a, self.b, self.by), "dejaría solos a sus hijos")
        self.assertIs(al.places(w, self.a, self.b)[0][0], self.b)  # la casa donde está su hija va primero
        child["parents"].append(self.hosts(self.b)[0]["uid"])
        self.assertIsNone(al.obstacle(w, self.a, self.b, self.by))

    def test_two_couples_in_a_house_can_both_have_children(self):
        w, a, b = self.w, self.a, self.b
        hosts = self.hosts(a)
        self.assertEqual(len(hosts), 2)
        self.permit(a, b)
        self.assertTrue(dy.wedding(w, a, b))
        h = self.home(a)
        a.update(sex="F", age=25)
        b.update(sex="M", age=25)
        h["lastBirth"] = w["day"]  # el parto de la otra pareja no cuenta para esta
        adults = [x for x in w["farmers"] if x["home"] == h["id"] and self.d["partners"].get(str(x["id"])) in h["members"]]
        self.assertEqual(len(al.pairs(w, h, adults)), 2)
        self.assertEqual(al.last_birth(w, h, [a, b]), -730)
        for x in w["farmers"]:
            x["age"] = min(x["age"], 50)
        for x in hosts:
            x["age"] = 50

        class Always:
            def __init__(self, *key):
                self.key = key

            def random(self):
                return 0.0 if "birth" in self.key else 1.0

            def __getattr__(self, name):
                return getattr(dy_stream(w, *self.key), name)
        dy_stream = dy.stream
        with patch.object(dy, "stream", lambda w, *key: Always(*key)):
            dy.population(w)
        self.assertEqual(h["expectedParents"], [x["uid"] for x in sorted((a, b), key=lambda x: x["id"])])
        dy.birth(w, h)
        self.assertEqual(sorted(h["relatives"][-1]["parents"]), sorted((a["uid"], b["uid"])))
        self.assertEqual(al.last_birth(w, h, [a, b]), w["day"])


class WithAgents(Town):
    bridge = None

    def test_agents_answer_and_the_couple_marries(self):
        """De punta a punta con los agentes Java: piden permiso, les dicen que sí y se casan el día de siempre."""
        w = self.w
        for p in self.ps.values():
            p.update(social=0.95, security=0.95)
        w["day"] = 27
        for x in (self.a, self.b):
            self.ps[x["uid"]]["since"] = 1
        for day in (27, 28):
            for minute in (al.ASK, 1170):
                w["day"], w["minute"], w["tick"] = day, minute, (day - 1) * 1440 + minute - 480
                bonds.finish(w, self.world.bridge)
            if day == 27:
                extra = self.hosts(self.b if self.ps[self.a["uid"]].get("permits") else self.a)[1:]
                moves = self.a if self.ps[self.a["uid"]].get("permits") else self.b
                self.assertEqual(len(self.ps[moves["uid"]]["permits"]), 1)
                self.assertEqual(self.w["lab"]["socialBook"]["pending"], [])
                self.assertLessEqual(len(extra), 1)
        self.assertEqual(len(self.w["lab"]["socialBook"]["pending"]), 1)
        bonds.midnight(w)
        self.assertEqual(self.d["partners"].get(str(self.a["id"])), self.b["id"])
        self.assertEqual(self.a["home"], self.b["home"])
        self.assertNotIn("dating", self.ps[self.a["uid"]])


if __name__ == "__main__":
    unittest.main()
