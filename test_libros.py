"""Libros de cuentas de cada parte del pueblo (opción `libros`)."""

import json
import unittest
from copy import deepcopy
from unittest.mock import patch

from campo import externo, libros
from test_plaza import person, world


class Book:
    def __init__(self):
        self.rows = {}

    def daily(self, w, table, rows):
        self.rows.setdefault(table, []).extend(rows)


def town(n=3, on=True):
    w = world(libros=on)
    w["farmers"] = [dict(person(i, i, cash=100.0), uid=f"C{i}") for i in range(1, n + 1)]
    w["homes"] = [dict(id=i, name=f"Familia · H{i}", x=0.0, y=0.0, relatives=[], members=[i], pantry={}, side=0)
                  for i in range(1, n + 1)]
    w["shop"] = dict(cash=50.0, stock={})
    w["society"]["state"] = dict(enabled=True, budget=200.0)
    w["society"]["groups"] = [dict(name="Norte", cash=10.0)]
    w["day"], w["minute"] = 5, 600
    libros._rows.clear()
    return w


def minute(w, move=None, history=None):
    """Un minuto como en live.advance: copiar, abrir cajas, mover plata y anotar."""
    memo = {id(w["libros"]): w["libros"]} if "libros" in w else {}
    w = deepcopy(w, memo)
    w["minute"] += 1
    libros.open_books(w)
    if move:
        move(w)
    libros.observe(w, history)
    return w


def pay_wage(w):
    externo.pagar(w, w["shop"], "cash", 7.0, w["farmers"][0], "Turno en la tienda", 1)


class Libros(unittest.TestCase):
    def test_off_changes_nothing(self):
        w = town(on=False)
        w = minute(w, pay_wage)
        self.assertNotIn("libros", w)
        self.assertIs(type(w["shop"]), dict)

    def test_each_side_of_a_payment_is_written_with_its_name(self):
        w = minute(town())
        w = minute(w, pay_wage)
        shop = libros.report(w, "tienda")
        home = libros.report(w, "casa:1")
        self.assertEqual((shop["renglones"][0]["concepto"], shop["renglones"][0]["monto"]), ("Turno en la tienda", -7.0))
        self.assertEqual((home["renglones"][0]["concepto"], home["renglones"][0]["monto"]), ("Turno en la tienda", 7.0))
        self.assertEqual((shop["saldo"], home["saldo"]), (43.0, 107.0))
        # El saldo de cada renglón se reconstruye hacia atrás hasta la apertura.
        self.assertEqual([r["saldo"] for r in shop["renglones"]], [43.0, 50.0])

    def test_the_box_is_a_common_dict_for_everyone_else(self):
        w = minute(town())
        self.assertIsInstance(w["shop"], dict)
        self.assertEqual(json.loads(json.dumps(w["shop"])), dict(w["shop"]))
        w["farmers"][0]["x"] = 9
        self.assertEqual(libros._rows, [])

    def test_a_copy_keeps_writing_and_does_not_touch_the_original(self):
        w = minute(town())
        z = deepcopy(w)
        z["shop"]["cash"] += 5
        self.assertEqual((w["shop"]["cash"], z["shop"]["cash"]), (50.0, 55.0))
        self.assertEqual(libros._rows[-1][:2], ("tienda", 5.0))

    def test_what_nobody_wrote_is_shown_as_such(self):
        w = minute(town())
        w = minute(w, lambda w: dict.__setitem__(w["shop"], "cash", 80.0))
        self.assertEqual(libros.report(w, "tienda")["renglones"][0]["concepto"], libros.LOST)

    def test_an_unknown_function_is_named(self):
        w = minute(town())
        w = minute(w, lambda w: w["shop"].update(cash=60.0))
        self.assertIn("test_libros", libros.report(w, "tienda")["renglones"][0]["concepto"])

    def test_the_day_closes_and_the_town_balances(self):
        h = Book()
        w = minute(town(), history=h)

        def sell(w):
            w["shop"]["cash"] += 30.0
            externo.entrada(w, "venta de cosecha fuera", 30.0)
        w["lab"]["flags"]["sinMagia"] = True
        w = minute(w, sell, h)
        w = minute(w, pay_wage, h)
        w["minute"] = libros.CLOSE - 1
        w = minute(w, history=h)
        day = w["libros"]["dias"][-1]
        self.assertEqual((day["neto"], day["entra"], day["diferencia"]), (30.0, 30.0, 0.0))
        rows = {r[0]: r for r in h.rows["libros"]}
        self.assertEqual(rows["tienda"], ("tienda", 0.0, 80.0, 7.0, 73.0, 0.0))
        for book, opened, inn, off, closed, lost in h.rows["libros"]:
            self.assertAlmostEqual(opened + inn - off, closed)
        self.assertEqual(w["libros"]["hoy"], {})

    def test_money_from_nowhere_shows_in_the_balance(self):
        w = minute(town())
        w = minute(w, lambda w: w["farmers"][1].update(cash=125.0))
        w["minute"] = libros.CLOSE - 1
        w = minute(w)
        self.assertEqual(w["libros"]["dias"][-1]["diferencia"], 25.0)

    def test_moving_house_takes_the_money_along(self):
        w = minute(town())
        w = minute(w, lambda w: w["farmers"][2].update(home=1))
        self.assertEqual(libros.report(w, "casa:1")["saldo"], 200.0)
        self.assertEqual(libros.report(w, "casa:1")["renglones"][0]["concepto"], libros.MOVED)
        w["minute"] = libros.CLOSE - 1
        w = minute(w)
        self.assertEqual(w["libros"]["dias"][-1]["diferencia"], 0.0)

    def test_someone_leaves_and_the_heirs_receive(self):
        w = minute(town())

        def die(w):
            a = w["farmers"].pop()
            w["farmers"][0]["cash"] += a["cash"]
        w = minute(w, die)
        w["minute"] = libros.CLOSE - 1
        w = minute(w)
        self.assertEqual(w["libros"]["dias"][-1]["diferencia"], 0.0)
        self.assertNotIn("persona:C3", w["libros"]["saldo"])

    def test_the_building_fund_is_kept_in_cents(self):
        w = town()
        w["lab"]["socialBook"] = dict(housing=dict(plans={"1": dict(home=1, fund=0)}))
        w = minute(w)

        def save(w):
            w["farmers"][0]["cash"] -= 2.5
            w["lab"]["socialBook"]["housing"]["plans"]["1"]["fund"] += 250
        w = minute(w, save)
        self.assertEqual(libros.report(w, "casa:1")["saldo"], 100.0)

    def test_a_currency_change_is_not_lost_money(self):
        from campo import escala

        def change(w):
            for a in w["farmers"]:
                escala.scale(a, 0.05, "cash")
        w = minute(town())
        w["minute"] = libros.CLOSE - 1
        w = minute(w, change)
        row = w["libros"]["dias"][-1]
        self.assertEqual((row["neto"], row["diferencia"]), (0.0, 0.0))
        self.assertLess(row["canje"], 0)

    def test_money_paid_in_advance_is_kept_apart(self):
        w = town()
        w["respuesta"] = dict(tank=None, boards={}, promises=[])
        w = minute(w)

        def order(w):
            w["farmers"][0]["cash"] -= 1.0
            w["respuesta"]["tank"] = dict(homes={"1": "C1"})
        from campo import respuesta
        with patch.object(respuesta, "TANK_PRICE", 1.0):
            w = minute(w, order)
            self.assertEqual(libros.report(w, "carrotanque")["renglones"][0]["concepto"], "Agua en carrotanque")
            w["minute"] = libros.CLOSE - 1
            w = minute(w)
        self.assertEqual(w["libros"]["dias"][-1]["diferencia"], 0.0)

    def test_turning_it_off_leaves_common_dicts(self):
        w = minute(town())
        w["lab"]["flags"]["libros"] = False
        w = minute(w)
        self.assertNotIn("libros", w)
        self.assertIs(type(w["shop"]), dict)
        self.assertIs(type(w["farmers"][0]), dict)

    def test_every_function_that_moves_money_has_a_name(self):
        """Quien agregue un pago nuevo tiene que decir cómo se llama en los libros."""
        import ast
        from pathlib import Path
        boxes = {"cash", "budget", "fund", "capital", "escrow"}
        helpers = {"pay", "credit_home", "deposit", "transfer", "pagar"}
        # No mueven plata de una caja con libro: promedios, mundos nuevos y copias.
        other = {"bonds.proposal", "dynamics.ledger", "dynamics.balance", "live.step", "live.advance", "audit.record",
                 "ritmos.observe", "trading.sell"}  # estas dos pagan por ritmos.pay y empresas.retail
        missing = set()
        for path in sorted((Path(__file__).parent / "campo").glob("*.py")):
            def visit(node, name):
                for c in ast.iter_child_nodes(node):
                    f = c.name if isinstance(c, ast.FunctionDef) else name
                    hit = False
                    if isinstance(c, ast.AugAssign) and isinstance(c.target, ast.Subscript):
                        s = c.target.slice
                        hit = isinstance(s, ast.Constant) and s.value in boxes
                    elif isinstance(c, ast.Call):
                        g = c.func
                        called = g.attr if isinstance(g, ast.Attribute) else getattr(g, "id", "")
                        module = ast.unparse(g.value) if isinstance(g, ast.Attribute) else ""
                        hit = called in helpers and module != "land"
                    if hit and f"{path.stem}.{f}" not in {**libros.CONCEPTOS, **dict.fromkeys(other)}:
                        missing.add(f"{path.stem}.{f}")
                    visit(c, f)
            visit(ast.parse(path.read_text()), "")
        self.assertEqual(missing, set())

    def test_unknown_book(self):
        w = minute(town())
        with self.assertRaises(KeyError):
            libros.report(w, "casa:99")


if __name__ == "__main__":
    unittest.main()
