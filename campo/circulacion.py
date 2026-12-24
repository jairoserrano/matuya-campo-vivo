"""Circulación de cosecha y dinero (bandera `sinMagia`, etapa 5).

Decisiones del modelador (2026-12-19):
- La cosecha es 100 % del productor: va a la despensa del hogar del titular (o del arrendatario).
  Solo la cosecha de parcelas sin titular va a la vereda. El productor vende su excedente
  directamente a la tienda, a los compradores y a las fábricas.
- La vereda no puede quedarse con todo: reparte cada día lo que tenga por encima de una reserva
  de trabajo, en proporción al trabajo de cada persona en esa vereda.
- La tienda recibe una vez capital inicial hasta su capital de origen (1.200 UM) si está por
  debajo, anotado como capital externo, y nunca compra por debajo de una reserva mínima para
  poder seguir vendiendo.

Valores marcados (D): propuesta delegada, funcional mientras el modelador no la revise.
"""

from .evidence import event
from . import escala, externo

EPS = 1e-9
SHOP_CAPITAL = 1200.0  # capital de origen de trading.setup (M: capital inicial hasta este valor)
SHOP_RESERVE = 300.0  # la tienda no compra mercancía con la caja por debajo de esto (D)
GROUP_RESERVE = 150.0  # caja de trabajo que conserva cada vereda (D)
GROUP_RELEASE = 0.05  # fracción diaria del excedente acumulado que la vereda reparte: vida media de unos 14 días (D)


def enabled(w):
    return "lab" in w and w["lab"].get("flags", {}).get("sinMagia", False)


def harvest(w, z, kg, owner, home):
    """Parte de la cosecha que va a la vereda. El resto entra a la despensa del productor."""
    home["pantry"][z["crop"]] += kg
    return 0.0


def capital(w):
    """Una sola vez: capital inicial de la tienda hasta su capital de origen."""
    if not enabled(w) or "shop" not in w:
        return
    s = w["shop"]
    if s.get("capitalized"):
        return
    s["capitalized"] = w["day"]
    gap = escala.food(w, SHOP_CAPITAL) - s["cash"]
    if gap > EPS:
        s["cash"] += gap
        externo.entrada(w, "capital inicial de tienda", gap)
        event(w, "tienda", f"Capital inicial de la tienda · {gap:.1f} UM", amount=gap)


def spendable(w, cash):
    """Caja que la tienda puede usar para comprar mercancía."""
    return max(0.0, cash - escala.food(w, SHOP_RESERVE)) if enabled(w) else cash


def distribute(w):
    """Cada tarde, cada vereda reparte su excedente sobre la reserva de trabajo."""
    if not enabled(w):
        return
    for i, g in enumerate(w["society"]["groups"]):
        excess = g["cash"] - escala.food(w, GROUP_RESERVE)
        if excess <= EPS:
            continue
        pool = excess * GROUP_RELEASE
        people = [f for f in w["farmers"] if f.get("community") == i and not f.get("absent")]
        weights = [max(0.0, f.get("labor", [0, 0])[i]) if isinstance(f.get("labor"), list) else 0.0
                   for f in people]
        total = sum(weights)
        if not people:
            continue
        for f, x in zip(people, weights):
            part = pool * (x / total if total > EPS else 1 / len(people))
            f["cash"] += part
            f["earnings"] = f.get("earnings", 0) + part
        g["cash"] -= pool
        if "land" in w:
            w["land"]["dividends"] = w["land"].get("dividends", 0) + pool
        event(w, "vereda", f"{g['name']} repartió {pool:.1f} UM de su excedente", amount=pool)
