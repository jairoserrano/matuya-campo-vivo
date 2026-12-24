"""Registro civil: actas, plazos, testigos y documentos (opción `registroCivil`)."""

import sqlite3
import unittest
from types import SimpleNamespace
from unittest.mock import patch

from campo import civil
from test_plaza import person, world


class Book:
    def __init__(self, rows=()):
        self.rows = []
        self.db = sqlite3.connect(":memory:")
        self.db.execute("CREATE TABLE hitos(persona, hogar, dia, minuto, tipo, detalle)")
        self.db.executemany("INSERT INTO hitos VALUES (?,?,?,0,?,?)", rows)

    def daily(self, w, table, rows):
        self.rows += rows


def town(n=8, duty=1.0, **flags):
    w = world(registroCivil=True, **flags)
    w["farmers"] = [dict(person(i, (i + 1) // 2), uid=f"C{i}", age=40, role="Papá" if i % 2 else "Mamá") for i in range(1, n + 1)]
    from campo.evidence import profile
    for a in w["farmers"]:
        a.pop("_traits")
        profile(w, a).update(duty=duty, contacts=[b["id"] for b in w["farmers"] if b["id"] != a["id"]])
    w["homes"] = [dict(id=i, name=f"Familia · H{i}", x=5.0 * i, y=0.0, relatives=[], members=[], pantry={})
                  for i in range(1, n // 2 + 1)]
    w["village"] = dict(contracts={"Administración": dict(uid=f"C{n}")}, vacant=[])
    w["farmers"][-1]["contract"] = "Administración"
    w["plots"] = [dict(owner=1, tenant=0), dict(owner=0, tenant=0)]
    w["lab"]["dynamics"] = dict(partners={"1": 2, "2": 1})
    w["day"], w["minute"] = 8, 0  # lunes
    civil.state(w)
    return w


def baby(w, uid="R1", home=1, parents=("C1", "C2")):
    r = dict(uid=uid, age=0, sex="F", role="Hija", parents=list(parents))
    w["homes"][home - 1]["relatives"].append(r)
    civil.born(w, r, home)
    return r


def day(w, history=None, official=True, go=lambda a: True):
    people = {a["id"]: a for a in w["farmers"]}
    for t in range(1440):
        w["minute"] = t
        for a in w["farmers"]:
            a["assignment"] = a["action"] = ""
            if official and a.get("contract") == "Administración":
                a.update(action=civil.CLERK, x=civil.OFFICE[0], y=civil.OFFICE[1])
        civil.schedule(w, people)
        for a in w["farmers"]:
            if a["assignment"]:
                a["action"] = a["assignment"] if go(a) else ""
        civil.observe(w, history)
    w["day"] += 1


def always(f):
    return patch.multiple(civil, WILL_BASE=1.0, CARD_WILL=1.0)(f)


class Civil(unittest.TestCase):
    def test_off_changes_nothing(self):
        w = world()
        civil.fact(w, "matrimonio", ["C1", "C2"], 1)
        civil.schedule(w, {})
        civil.observe(w)
        self.assertNotIn("civil", w)

    def test_a_birth_is_unknown_until_someone_goes(self):
        w = town()
        baby(w)
        self.assertEqual(w["civil"]["actas"], [])
        self.assertNotIn("R1", w["civil"]["docs"])
        with patch.multiple(civil, WILL_BASE=0.0, WILL_DUTY=0.0):
            day(w)
        self.assertEqual(len(w["civil"]["pendientes"]), 1)

    @always
    def test_a_birth_with_a_certificate(self):
        w = town()
        w["village"]["contracts"]["Enfermería"] = dict(uid="C5")
        baby(w)
        h = Book()
        day(w, h)
        x = w["civil"]["actas"][0]
        self.assertEqual((x["acta"], x["dia"], x["registrada"], x["tarde"], x["firma"]), ("N-0001", 8, 8, False, "C8"))
        self.assertIn(x["declara"], ("C1", "C2"))
        self.assertEqual((x["testigos"], x["certifica"], x["padres"]), ([], "C5", ["C1", "C2"]))
        self.assertEqual(w["civil"]["docs"]["R1"]["clase"], "registro civil")
        self.assertEqual(h.rows[0][:5], ("N-0001", "nacimiento", "R1", 1, 8))

    @always
    def test_without_a_certificate_two_witnesses_come_along(self):
        w = town()
        baby(w)
        day(w)
        x = w["civil"]["actas"][0]
        self.assertEqual(len(x["testigos"]), 2)
        self.assertNotIn(x["declara"], x["testigos"])

    @always
    def test_a_nurse_cannot_certify_a_death(self):
        w = town()
        w["village"]["contracts"]["Enfermería"] = dict(uid="C5")
        a = w["farmers"].pop(0)
        civil.died(w, a, 1, "vejez")
        self.assertIsNone(w["civil"]["pendientes"][0]["prueba"])
        day(w)
        self.assertEqual(w["civil"]["actas"][0]["soporte"], "dos testigos")

    @always
    def test_nobody_at_the_desk_and_the_trip_is_lost(self):
        w = town()
        baby(w)
        day(w, official=False)
        self.assertEqual(w["civil"]["actas"], [])
        self.assertEqual((w["civil"]["perdidos"], w["civil"]["pendientes"][0]["viajes"]), (1, 1))
        day(w)
        self.assertEqual(len(w["civil"]["actas"]), 1)

    @always
    def test_who_does_not_arrive_does_not_lose_a_trip(self):
        w = town()
        baby(w)
        day(w, go=lambda a: False)
        self.assertEqual(w["civil"]["perdidos"], 0)

    @always
    def test_a_birth_goes_before_the_chores_and_a_document_waits(self):
        w = town()
        w["village"]["contracts"]["Enfermería"] = dict(uid="C5")
        people = {a["id"]: a for a in w["farmers"]}
        for i in (1, 2):
            people[i].update(assignment="Preparando terreno", houseTask="Lavando")
        civil.fact(w, "documento", ["C1"], 1)
        w["minute"] = civil.OPEN_MORNING
        civil.schedule(w, people)
        self.assertEqual([a["assignment"] for a in (people[1], people[2])], ["Preparando terreno"] * 2)
        baby(w)
        civil.schedule(w, people)
        self.assertIn(civil.ERRAND, [people[1]["assignment"], people[2]["assignment"]])
        # Quien cuida a un niño o está enfermo no sale ni por eso.
        for i in (1, 2):
            people[i].update(assignment="Preparando terreno", careDuty=True)
        civil.schedule(w, people)
        self.assertEqual([a["assignment"] for a in (people[1], people[2])], ["Preparando terreno"] * 2)

    @always
    def test_the_office_is_closed_on_weekends(self):
        w = town()
        w["day"] = 6
        baby(w)
        day(w)
        day(w)
        self.assertEqual(w["civil"]["actas"], [])

    @always
    def test_late_registration(self):
        w = town()
        a = w["farmers"].pop(0)
        civil.died(w, a, 1, "vejez")
        w["day"] = 15
        self.assertEqual([u for u in civil.report(w)["vigentes"]], ["C1"])
        day(w)
        x = w["civil"]["actas"][0]
        self.assertEqual((x["tarde"], x["dia"], x["registrada"]), (True, 8, 15))
        self.assertEqual(w["civil"]["docs"]["C1"]["cancelado"], 15)
        self.assertEqual(civil.report(w)["vigentes"], [])

    @always
    def test_both_spouses_go_and_a_separation_is_noted_in_the_margin(self):
        w = town()
        civil.fact(w, "matrimonio", ["C1", "C2"], 1)
        day(w)
        self.assertEqual(w["civil"]["actas"][0]["personas"], ["C1", "C2"])
        civil.fact(w, "separacion", ["C1", "C2"], 1)
        day(w)
        self.assertEqual([x["acta"] for x in w["civil"]["actas"]], ["M-0001", "S-0001"])
        self.assertIn("S-0001", w["civil"]["actas"][0]["notas"][0]["texto"])

    @always
    def test_a_birthday_asks_for_a_new_document(self):
        w = town()
        r = dict(uid="R1", age=6, sex="M", role="Hijo", parents=["C1"])
        w["homes"][0]["relatives"].append(r)
        day(w)
        number = w["civil"]["docs"]["R1"]["numero"]
        r["age"] = 7
        day(w)
        self.assertEqual(w["civil"]["docs"]["R1"], dict(numero=number, clase="tarjeta de identidad", dia=9))

    def test_everyone_starts_with_a_document(self):
        w = town()
        self.assertEqual(len(w["civil"]["docs"]), 8)
        self.assertEqual({d["clase"] for d in w["civil"]["docs"].values()}, {"cédula de ciudadanía"})

    def test_the_past_is_rebuilt_once_and_says_so(self):
        w = town()
        h = Book([("C1", 1, 3, "matrimonio", "C1 y C2 forman H1"), ("C2", 1, 3, "matrimonio", "C1 y C2 forman H1"),
                  ("R9", 2, 4, "nacimiento", "R9 · Niña · H2"), ("C90", 2, 5, "fallecimiento", "C90 · 80 años")])
        civil.observe(w, h)
        civil.observe(w, h)
        self.assertEqual([x["acta"] for x in w["civil"]["actas"]], ["M-0001", "N-0001", "D-0001"])
        self.assertEqual(w["civil"]["actas"][0]["personas"], ["C1", "C2"])
        self.assertTrue(all(x["origen"] == "reconstruida" and x["firma"] is None for x in w["civil"]["actas"]))
        self.assertEqual(len(h.rows), 3)

    def test_report(self):
        w = town()
        r = civil.report(w)
        by = {p["uid"]: p for p in r["personas"]}
        self.assertEqual((by["C1"]["estado"], by["C1"]["pareja"], by["C3"]["estado"]), ("Casado/a", "C2", "Sin dato"))
        self.assertEqual([p["titular"] for p in r["propiedad"]], ["C1", None])

    def test_the_official_does_not_leave_the_desk(self):
        w = town()
        self.assertFalse(civil.ready(w, w["farmers"][-1]))


if __name__ == "__main__":
    unittest.main()
