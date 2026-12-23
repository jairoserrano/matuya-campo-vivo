"""Conformidad del auxilio ante accidentes (filas AX1-AX5 y AX9 de traceability_matrix.yaml).

Los oráculos vienen de docs/03_especificacion_auxilio.md, sección 9, no del código.
"""

from collections import Counter
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch

from campo import auxilio as x, transito as t


def person(uid, i, px, py, **kw):
    a = dict(
        uid=uid, id=i, x=px, y=py, indoors=False, action="Libre", age=35,
        home=i, cash=10.0, energy=60.0, stress=10,
    )
    a.update(kw)
    return a


class Base(TestCase):
    def setUp(self):
        self.by = {
            "C1": person("C1", 1, 0, 0),
            "C2": person("C2", 2, 0.4, 0),
            "C3": person("C3", 3, 20, 20),
        }
        self.w = dict(
            lab=dict(
                flags=dict(auxilio=True, traffic=True, mobility=True),
                people={str(a["id"]): {"ill": 0} for a in self.by.values()},
                socialBook=dict(people={u: dict(links={}) for u in self.by}),
                seed=7,
                outbox=[],
                events=[],
                counts={},
            ),
            homes=[],
            weather=dict(rain=0),
            tick=600,
            minute=600,
            day=10,
            village=dict(contracts={"Enfermería": {"uid": "C3"}}),
        )
        self.s = t.state(self.w)

    def crash(self, level, unconscious=False, uid="C1"):
        with patch.object(x, "severity", return_value=(level, unconscious)):
            x.accident(self.w, self.by[uid], dict(kind="Bicicleta", condition=90),
                       self.s, 0.01, 0, t.record)
        return self.s["alerts"][-1]

    def minute(self):
        self.w["tick"] += 1
        self.w["minute"] += 1
        x.prepare(self.w, self.by, self.s)


class Perception(Base):
    """AX1: solo percibe quien está despierto, al aire libre y dentro del alcance humano."""

    def test_reach_roof_sleep(self):
        self.by["C4"] = person("C4", 4, 0.4, 0.1, indoors=True)
        self.by["C5"] = person("C5", 5, 0.4, -0.1, action="Durmiendo")
        self.by["C6"] = person("C6", 6, 1.2, 0)
        for u in ("C4", "C5", "C6"):
            self.w["lab"]["people"][u[1:]] = {"ill": 0}
            self.w["lab"]["socialBook"]["people"][u] = dict(links={})
        self.crash("leve")
        x.prepare(self.w, self.by, self.s)
        self.assertEqual(self.by["C2"]["aid"]["role"], "witness")
        self.assertTrue(self.by["C2"]["aid"]["seen"])
        for u in ("C3", "C4", "C5", "C6"):
            self.assertNotIn("aid", self.by[u], u)

    def test_night_reduces_reach(self):
        self.w.update(minute=1300)
        self.crash("leve")
        x.prepare(self.w, self.by, self.s)
        self.assertNotIn("aid", self.by["C2"])  # 0,4 u = 44 m > 100 m × 0,25

    def test_shout_reaches_indoors_at_half(self):
        self.by["C2"].update(indoors=True, x=0.25)  # 28 m: oye un grito bajo techo (60 m × 0,5)
        r = self.crash("grave")
        x.book(self.w)["shouts"] = [(0, 0, r["id"])]
        x.prepare(self.w, self.by, self.s)
        self.assertTrue(self.by["C2"]["aid"]["heard"])
        self.assertFalse(self.by["C2"]["aid"]["seen"])

    def test_scale(self):
        self.assertAlmostEqual(x.R_NOTICE * x.SCALE, 100)
        self.assertAlmostEqual(x.R_IDENTIFY * x.SCALE, 20)


class Severity(TestCase):
    """AX2: sorteo reproducible y frecuencias de P_SEVERITY."""

    def test_reproducible_and_frequencies(self):
        w = dict(lab=dict(seed=3), weather=dict(rain=0), tick=1)
        first = x.severity(w, "C1", "Bicicleta")
        self.assertEqual(first, x.severity(w, "C1", "Bicicleta"))
        n = 100000
        counts = Counter()
        for i in range(n):
            w["tick"] = i
            counts[x.severity(w, "C1", "Bicicleta")[0]] += 1
        for level, p in zip(x.LEVELS, x.P_SEVERITY):
            self.assertLess(abs(counts[level] / n - p), 0.01, level)

    def test_moto_and_rain_shift_to_severe(self):
        w = dict(lab=dict(seed=3), weather=dict(rain=20), tick=1)
        severe = 0
        for i in range(20000):
            w["tick"] = i
            severe += x.severity(w, "C1", "Moto")[0] != "leve"
        self.assertGreater(severe / 20000, 0.25 + 0.05)


class NoBigBrother(Base):
    """AX4 y AX9: sin aviso por un canal no llega personal médico."""

    def test_unseen_case_has_no_medic(self):
        self.by["C2"].update(x=10)
        r = self.crash("moderado")
        for _ in range(130):
            self.minute()
            if r in self.s["alerts"]:
                self.assertIsNone(r["medic"])
                self.assertNotIn("aid", self.by["C3"])
        self.assertFalse(self.s["alerts"])
        self.assertEqual(self.w["lab"]["people"]["1"]["ill"], 13)
        stats = x.book(self.w)["stats"]
        self.assertEqual(stats["reported"], 0)
        self.assertEqual(stats["byLevel"]["moderado"]["unattended"], 1)

    def test_answered_call_brings_medic(self):
        r = self.crash("grave")
        x.prepare(self.w, self.by, self.s)
        aid = self.by["C1"]["aid"]
        aid.update(choice="llamar", call="C3", callee="C3", channel="teléfono", answer="en camino")
        x.settle(self.w, self.by, self.s)
        self.assertEqual(r["medic"], "C3")
        self.assertTrue(r["reported"])
        x.prepare(self.w, self.by, self.s)
        self.assertEqual(self.by["C3"]["aid"]["role"], "medic")

    def test_unanswered_call_changes_nothing(self):
        r = self.crash("grave")
        x.prepare(self.w, self.by, self.s)
        self.by["C1"]["aid"].update(choice="llamar", call="C3", answer="sin respuesta")
        x.settle(self.w, self.by, self.s)
        self.assertIsNone(r["medic"])
        self.assertFalse(r["reported"])

    def call(self, uid, to, channel="teléfono", answer="sin respuesta"):
        self.by[uid]["aid"].update(choice="llamar", call=to, callee=to, channel=channel, answer=answer)
        x.settle(self.w, self.by, self.s)

    def contacts(self, uid):
        return [c["uid"] for c in self.by[uid]["aid"]["contacts"]]

    def test_unanswered_contact_waits_and_others_are_tried(self):
        """Si no contestan se prueba con otro contacto antes de insistir con el mismo."""
        self.w["lab"]["socialBook"]["people"]["C1"]["links"]["C3"] = dict(strength=0.5)
        self.crash("grave")
        x.prepare(self.w, self.by, self.s)
        self.assertEqual(self.contacts("C1"), ["C3", "PUESTO"])
        self.call("C1", "C3")
        self.minute()
        self.assertEqual(self.contacts("C1"), ["PUESTO"])
        self.call("C1", "PUESTO")
        self.minute()
        self.assertEqual(self.contacts("C1"), [])
        for _ in range(x.CALL_AGAIN - 2):
            self.minute()
        self.assertEqual(self.contacts("C1"), ["C3"])

    def test_failed_call_is_only_known_by_the_caller(self):
        for u in ("C1", "C2"):
            self.w["lab"]["socialBook"]["people"][u]["links"]["C3"] = dict(strength=0.5)
        self.crash("grave")
        x.prepare(self.w, self.by, self.s)
        self.call("C1", "C3")
        self.minute()
        self.assertNotIn("C3", self.contacts("C1"))
        self.assertIn("C3", self.contacts("C2"))

    def test_empty_post_is_remembered(self):
        self.w["lab"]["people"]["2"]["ill"] = 1  # conoce el teléfono del puesto
        self.crash("grave")
        x.prepare(self.w, self.by, self.s)
        self.assertFalse(self.by["C2"]["aid"]["postEmpty"])
        self.call("C2", "PUESTO", channel="en persona")
        self.minute()
        self.assertTrue(self.by["C2"]["aid"]["postEmpty"])
        self.assertNotIn("PUESTO", self.contacts("C2"))
        for _ in range(x.POST_AGAIN):
            self.minute()
        self.assertFalse(self.by["C2"]["aid"]["postEmpty"])

    def test_phones(self):
        self.assertFalse(x.phone(self.w, "R1", 9))
        owners = sum(x.phone(self.w, f"A{i}", 40) for i in range(4000))
        self.assertLess(abs(owners / 4000 - x.PHONE_ADULT), 0.03)


class Levels(Base):
    """FR-AUX2: los vecinos no reemplazan la atención médica en casos moderados o graves."""

    def help(self, r, minutes, uid="C2", choice="primeros auxilios"):
        for _ in range(minutes):
            self.minute()
            if r not in self.s["alerts"]:
                return
            self.by[uid]["aid"].update(choice=choice)
            self.by[uid].update(x=r["x"], y=r["y"])
            x.settle(self.w, self.by, self.s)

    def test_neighbour_resolves_minor(self):
        r = self.crash("leve")
        self.help(r, 6)
        self.assertFalse(self.s["alerts"])
        self.assertEqual(self.w["auxilio"]["stats"]["byLevel"]["leve"]["unattended"], 0)

    def test_neighbour_cannot_close_severe(self):
        r = self.crash("grave")
        self.help(r, 30)
        self.assertIn(r, self.s["alerts"])
        self.assertEqual(r["care"], 0)

    def test_attended_severe_still_ill(self):
        r = self.crash("grave")
        r.update(medic="C3", care=15)
        self.minute()
        self.assertFalse(self.s["alerts"])
        self.assertEqual(self.w["lab"]["people"]["1"]["ill"], self.w["day"] + 7)

    def test_training_raises_first_aid_with_cap(self):
        self.assertEqual(x.first_aid(30, "Z", False, set(), 0.3), 0.5)
        self.assertEqual(x.first_aid(30, "Z", True, set(), 0.6), 0.8)
        self.assertEqual(x.first_aid(30, "Z", False, {"Z"}, 0), 1)

    def test_reputation_and_place_memory(self):
        town = {u: dict(reputation=0.5) for u in self.by}
        self.w["lab"]["socialBook"]["pueblo"] = dict(people=town)
        r = self.crash("leve")
        self.help(r, 6)
        self.assertAlmostEqual(town["C2"]["reputation"], 0.52)
        self.assertEqual(town["C3"]["reputation"], 0.5)
        x.prepare(self.w, self.by, self.s)
        self.assertEqual(self.by["C2"]["avoid"][:2], [r["x"], r["y"]])
        self.assertNotIn("avoid", self.by["C3"])
        self.w["day"] += x.MEMORY_DAYS + 1
        x.prepare(self.w, self.by, self.s)
        self.assertNotIn("avoid", self.by["C2"])

    def test_gratitude_only_for_helpers(self):
        r = self.crash("leve")
        self.help(r, 6)
        links = self.w["lab"]["socialBook"]["people"]["C1"]["links"]
        self.assertIn("C2", links)
        self.assertNotIn("C3", links)


class Agents(TestCase):
    """AX3 y AX4 con agentes BESA reales: el testigo decide y el aviso viaja por un canal."""

    def test_witness_and_protocol(self):
        from campo.live import World

        with TemporaryDirectory() as tmp:
            obj = World(Path(tmp) / "w.json", population=50, regional=True,
                        expand=True, realism=True)
            try:
                w = obj.state
                w["lab"]["flags"].update(auxilio=True)
                obj.advance(checkpoint=False)  # de día: el mundo arranca a las 08:00
                w = obj.state
                farmers = [a for a in w["farmers"] if not a.get("absent")]
                victim, near = farmers[0], farmers[1]
                near.update(x=victim["x"] + 0.2, y=victim["y"], indoors=False, action="Libre")
                s = t.state(w)
                with patch.object(x, "severity", return_value=("grave", False)):
                    x.accident(w, victim, dict(kind="Moto", condition=80), s, 0.01, 0, t.record)
                r = s["alerts"][-1]
                seen = set()
                for _ in range(40):
                    if r not in s["alerts"]:
                        break
                    obj.advance(checkpoint=False)
                    w = obj.state
                    s = t.state(w)
                    r = next((q for q in s["alerts"] if q["id"] == r["id"]), r)
                    log = t.movilidad.book(w)["trafficLog"]
                    calls = [row for row in log if row["kind"] == "Llamada"]
                    for a in obj.state["farmers"]:
                        if a.get("aid"):
                            seen.add((a["aid"]["role"], a["aid"]["choice"]))
                    if r["medic"]:
                        self.assertTrue(
                            any(c.get("answer") == "en camino" and c.get("peer") == r["medic"] for c in calls),
                            "Personal médico sin aviso previo",
                        )
                self.assertIn(near["uid"], r["known"])
                self.assertIn("victim", {role for role, _ in seen})
                self.assertTrue({c for role, c in seen if role == "victim"} <= {"llamar", "gritar"})
            finally:
                obj.close()

    def test_nobody_insists_every_minute(self):
        """De noche y con el puesto vacío: hay pausas y el mensajero vuelve con el herido."""
        from campo.live import World

        with TemporaryDirectory() as tmp:
            obj = World(Path(tmp) / "w.json", population=50, regional=True,
                        expand=True, realism=True)
            try:
                w = obj.state
                w["lab"]["flags"].update(auxilio=True)
                obj.advance(checkpoint=False)
                w = obj.state
                farmers = [a for a in w["farmers"] if not a.get("absent")]
                victim, near = farmers[0], farmers[1]
                victim.update(x=x.POST[0] + 3, y=x.POST[1])
                near.update(x=victim["x"] + 0.2, y=victim["y"], indoors=False, action="Libre", energy=90)
                s = t.state(w)
                with patch.object(x, "severity", return_value=("grave", False)):
                    x.accident(w, victim, dict(kind="Moto", condition=80), s, 0.01, 0, t.record)
                s["alerts"][-1]["helpers"][near["uid"]] = "avisar en persona"
                ident, calls, after = s["alerts"][-1]["id"], [], []
                with patch.object(x, "medics", return_value=set()):
                    for _ in range(40):
                        obj.advance(checkpoint=False)
                        w = obj.state
                        if not any(q["id"] == ident for q in t.state(w)["alerts"]):
                            break
                        for a in w["farmers"]:
                            aid = a.get("aid") or {}
                            if aid.get("call"):
                                calls.append((a["uid"], aid["call"], aid["channel"], w["tick"]))
                            elif a["uid"] == near["uid"] and calls:
                                after.append(aid.get("choice"))
                visits = [c for c in calls if c[0] == near["uid"] and c[2] == "en persona"]
                self.assertEqual(len(visits), 1, visits)
                self.assertIn("acudir", after)
                last = {}
                for uid, to, _, tick in calls:
                    self.assertGreaterEqual(tick - last.get((uid, to), -99), x.CALL_AGAIN)
                    last[uid, to] = tick
            finally:
                obj.close()
