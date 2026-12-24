"""Ferretería y agroinsumos de la tienda (bandera `sinMagia`, etapa 4).

Los materiales, las herramientas y el abono no aparecen por magia:
- La tienda tiene una sección de ferretería con existencias propias. Cada mañana repone según lo
  que le pidieron la última semana (lo vendido y lo que no pudo vender), comprándolo a un
  proveedor de fuera con su propia caja (cuenta externa), sin gastar más de una fracción de la
  caja para no dejar de comprar comida.
- Quien repara, construye o abona compra aquí con su plata. Si no hay existencias o no le
  alcanza, la obra no avanza y se anota el faltante.
- El abono también puede salir del propio hogar: el compost se hace con la comida que se daña
  en la despensa, sin comprarle nada a nadie.

Escala de materiales: la del kit de obras.py, 3 unidades por 1,20 UM; cada unidad repara
0,15 puntos de la vivienda (obras.STEP).

Valores marcados (D): propuesta delegada, funcional mientras el modelador no la revise.
"""

from math import ceil
from .evidence import event
from . import externo, finca

EPS = 1e-9
# precio de venta y costo al proveedor de fuera, en UM por unidad (D)
# `floor`: existencia mínima que la tienda mantiene aunque nadie haya pedido.
ITEMS = dict(
    materiales=dict(price=0.40, cost=0.32, floor=30),  # kit de obras.py: 1,20 UM / 3 unidades
    herramientas=dict(price=4.0, cost=3.2, floor=1),  # reposición de herramienta de circuito.py
    abono=dict(price=8.0, cost=6.4, floor=2),  # bulto de 50 kg de fertilizante (D, por verificar)
    # bulto de 50 kg de compost de la compostera local; no se importa (D)
    compost=dict(price=2.0, cost=1.5, floor=0, local=True),
)
DAILY_SHARE = 0.15  # fracción máxima de la caja de la tienda para reponer cada día (D)
DEMAND_DAYS = 7  # la tienda mira lo pedido en la última semana (D)
COVER = 1.5  # y guarda una vez y media lo pedido (D)
POINTS_PER_UNIT = 0.15  # obras.STEP
FERTILITY_PER_BAG = 10.0  # puntos de fertilidad por bulto de abono (D, por verificar)
FERTILITY_PER_COMPOST_KG = 0.05  # 100 kg de compost suben 5 puntos (D, por verificar)
COMPOST_BAG_KG = 50.0  # kg por bulto de compost de la compostera
COMPOST_YIELD = 0.5  # kg de compost por kg de comida dañada (D)
FERTILITY_GOAL = 60.0  # se abona al sembrar si la parcela está por debajo (D)
FERTILIZER_BUDGET = 0.3  # fracción de su caja que el titular gasta en abono por siembra (D)


def enabled(w):
    return "lab" in w and w["lab"].get("flags", {}).get("sinMagia", False)


def state(w):
    stock = w["shop"].setdefault("hardware", {})
    for k in ITEMS:
        stock.setdefault(k, 0.0)
    return stock


def demand(w):
    """Lo pedido por artículo en los últimos días, vendido o no."""
    return w["shop"].setdefault("hardwareDemand", [])


def price(w, item, key="price"):
    """Precio vigente; las herramientas siguen los choques de precios (choques.py)."""
    from . import choques
    return ITEMS[item][key] * (choques.factor(w, "tools") if item == "herramientas" else 1.0)


def target(w, item):
    since = w["day"] - DEMAND_DAYS
    asked = sum(r.get(item, 0.0) for r in demand(w) if r["day"] > since)
    return max(ITEMS[item]["floor"], COVER * asked)


def capital(w):
    """UM que le faltan a la tienda para tener en el estante lo que le piden, al costo de fuera."""
    stock = state(w)
    return sum(max(0.0, target(w, k) - stock[k]) * price(w, k, "cost") for k, x in ITEMS.items() if not x.get("local"))


def restock(w):
    """Cada mañana: la tienda compra fuera lo que le van a pedir, con su caja."""
    if not enabled(w) or "shop" not in w:
        return
    from . import abasto
    abasto.deliveries(w)  # encargos pagados por adelantado: llegan en el camión de hoy
    settle(w)
    s = w["shop"]
    stock = state(w)
    rows = demand(w)
    s["hardwareDemand"] = [r for r in rows if r["day"] > w["day"] - DEMAND_DAYS]
    from .circulacion import spendable
    budget = spendable(w, max(0.0, s["cash"])) * DAILY_SHARE
    from . import fabricas
    for item, x in ITEMS.items():
        want = max(0.0, target(w, item) - stock[item])
        # Lo que las fábricas del pueblo ya tienen hecho llega en sus entregas de la tarde:
        # solo se importa lo que falte además de eso.
        want -= fabricas.local_stock(w, item)
        if x.get("local"):
            continue
        cost = price(w, item, "cost")
        qty = min(want, budget / cost)
        if item != "materiales":
            qty = float(int(qty))
        if qty <= EPS:
            continue
        value = qty * cost
        s["cash"] -= value
        budget -= value
        stock[item] += qty
        externo.salida(w, f"compra de {item}", value)


def buy(w, item, qty, payers, concept, home=0, plot=-1):
    """Compra hasta `qty` unidades con la plata de `payers`. Devuelve lo comprado."""
    if "shop" not in w:
        return 0.0
    from . import abasto
    h = w["homes"][home - 1] if home else None
    # Con `abasto`, primero lo que el hogar ya tiene guardado en su bodega.
    kept = abasto.take(w, h, item, qty)
    qty -= kept
    if qty <= EPS:
        return kept
    stock = state(w)
    rows = demand(w)
    if not rows or rows[-1]["day"] != w["day"]:
        rows.append(dict(day=w["day"], **{k: 0.0 for k in ITEMS}))
    rows[-1][item] = rows[-1].get(item, 0.0) + qty
    unit = price(w, item)
    wallet = sum(max(0.0, a["cash"]) for a in payers)
    got = min(qty, stock[item], wallet / unit)
    if item != "materiales":
        got = float(int(got + EPS))
    if got > EPS:
        cost = got * unit
        for a in payers:
            a["cash"] = max(0.0, a["cash"] - cost * max(0.0, a["cash"]) / wallet)
        stock[item] -= got
        w["shop"]["cash"] += cost
        consigned(w, item, got)
    if got < qty - EPS and abasto.enabled(w) and stock[item] <= EPS:
        # La tienda no tiene: productor local, sustituto o encargo. Llega cuando alguien lo recoge.
        coming = abasto.source(w, item, qty - got, payers, home)
        if coming > EPS:
            event(w, "abasto", f"{concept} · {item} {coming:.2f} en camino (la tienda no tenía)",
                  payers[0].get("id", 0) if payers else 0, home, plot, amount=coming)
            return kept + got
    if got < qty - EPS:
        why = "sin existencias" if stock[item] <= EPS else "sin dinero"
        a = payers[0] if payers else {}
        event(w, "faltante", f"{concept} · {item} {qty - got:.2f} ({why})",
              a.get("id", 0), home, plot, amount=qty - got)
    return kept + got


def consigned(w, item, qty):
    """Lo vendido que estaba en consignación se le paga al productor al precio de fábrica."""
    from . import abasto
    lots = w["shop"].get("consigna", {}).get(item)
    if not lots or not abasto.enabled(w):
        return
    people = {a["id"]: a for a in w["farmers"]}
    while qty > EPS and lots:
        lot = lots[0]
        n = min(qty, lot["qty"])
        value = n * lot["price"]
        if lot["owner"] in people:
            w["shop"]["cash"] -= value
            people[lot["owner"]]["cash"] += value
        lot["qty"] -= n
        qty -= n
        if lot["qty"] <= EPS:
            lots.pop(0)


def settle(w):
    """Cada mañana: lo consignado que ya no está en la tienda se vendió sin pagarle al productor.

    Pasa de la consignación a `porPagar` y la tienda lo abona con la caja que tenga."""
    from . import abasto
    if not abasto.enabled(w):
        return
    s = w["shop"]
    stock = state(w)
    owed = s.setdefault("porPagar", [])
    for item, lots in s.get("consigna", {}).items():
        gone = sum(x["qty"] for x in lots) - stock.get(item, 0.0)
        while gone > EPS and lots:
            lot = lots[0]
            n = min(gone, lot["qty"])
            row = next((r for r in owed if r["owner"] == lot["owner"] and r["item"] == item), None)
            if row is None:
                row = dict(owner=lot["owner"], item=item, amount=0.0, since=w["day"])
                owed.append(row)
            row["amount"] += n * lot["price"]
            lot["qty"] -= n
            gone -= n
            if lot["qty"] <= EPS:
                lots.pop(0)
    people = {a["id"]: a for a in w["farmers"]}
    for row in list(owed):
        a = people.get(row["owner"])
        paid = min(row["amount"], max(0.0, s["cash"])) if a else 0.0
        if paid > EPS:
            s["cash"] -= paid
            a["cash"] += paid
            row["amount"] -= paid
            event(w, "abasto", f"La tienda abona {paid:.2f} UM a C{a['id']} por {row['item']} en consignación"
                  f" · debe {row['amount']:.2f}", a["id"], a["home"], amount=paid)
        if row["amount"] <= EPS:
            owed.remove(row)


def members(w, h):
    return [a for a in w["farmers"] if a["home"] == h["id"]]


def repair(w, h, points, concept, payers=None):
    """Materiales para subir `points` la vivienda `h`. Paga su hogar, o `payers` (un taller).

    Devuelve los puntos que alcanzan con los materiales conseguidos.
    """
    if not enabled(w):
        return points
    units = points / POINTS_PER_UNIT
    day = w["day"]
    if h.get("lackDay") == day:
        return 0.0  # hoy ya se buscó y no hubo: no repetir el faltante cada diez minutos
    got = buy(w, "materiales", units, payers if payers is not None else members(w, h), concept, h["id"])
    if got < units - EPS:
        h["lackDay"] = day
    return got * POINTS_PER_UNIT


def compost(w, h, spoiled):
    """La comida dañada de la despensa se vuelve compost del hogar."""
    if enabled(w) and spoiled > EPS:
        h["compost"] = h.get("compost", 0.0) + spoiled * COMPOST_YIELD


def fertilize(w, z, holder):
    """Al sembrar: compost propio primero y luego compost o abono comprados, hasta la meta.

    Lo comprado o sacado de la casa no llega solo a la parcela: queda como faena (`faenas.carry`)
    y la fertilidad sube cuando alguien del hogar lo lleva."""
    from . import faenas
    if not enabled(w) or holder is None:
        return
    i = w["plots"].index(z)
    pending = sum(j["points"] for j in faenas.state(w)["compost"] if j["plot"] == i)
    if z.get("fertility", 100) + pending >= FERTILITY_GOAL:
        return
    h = w["homes"][holder["home"] - 1]
    gap = FERTILITY_GOAL - z["fertility"] - pending
    kg = min(h.get("compost", 0.0), gap / FERTILITY_PER_COMPOST_KG)
    points = 0.0
    if kg > EPS:
        h["compost"] -= kg
        points += kg * FERTILITY_PER_COMPOST_KG
        gap -= kg * FERTILITY_PER_COMPOST_KG
    bought = 0.0
    from . import abasto
    if gap > EPS:
        # Compost de la compostera local antes que abono de fuera.
        per_bag = COMPOST_BAG_KG * FERTILITY_PER_COMPOST_KG
        want = min(ceil(gap / per_bag), int(holder["cash"] * FERTILIZER_BUDGET / ITEMS["compost"]["price"]))
        if want > 0 and (state(w).get("compost", 0) >= 1 or abasto.enabled(w)):
            ask = want if abasto.enabled(w) else min(want, int(state(w)["compost"]))
            bought = buy(w, "compost", ask, [holder], "Compost", holder["home"], i)
            points += bought * per_bag
            gap -= bought * per_bag
    bags = 0.0
    if gap > EPS and abasto.enabled(w):
        # Abono guardado en la bodega del hogar (comprado antes o llegado por encargo).
        bags = abasto.take(w, h, "abono", ceil(gap / FERTILITY_PER_BAG))
        points += bags * FERTILITY_PER_BAG
        gap -= bags * FERTILITY_PER_BAG
    if gap > EPS and h.get("abono", 0) >= 1:
        # Abono que el hogar ya compró por su cuenta (metasbdi.ObtainSuppliesGoal).
        bags = min(h["abono"], ceil(gap / FERTILITY_PER_BAG))
        h["abono"] -= bags
        points += bags * FERTILITY_PER_BAG
        gap -= bags * FERTILITY_PER_BAG
    if gap > EPS and not w["lab"]["flags"].get("metasTesis"):
        want = min(ceil(gap / FERTILITY_PER_BAG), int(holder["cash"] * FERTILIZER_BUDGET / ITEMS["abono"]["price"]))
        if want > 0:
            bags += buy(w, "abono", want, [holder], "Abono", holder["home"], i)
            points += bags * FERTILITY_PER_BAG
    if points > EPS:
        finca.spend(w, z, "abono", bags * ITEMS["abono"]["price"] + bought * ITEMS["compost"]["price"])
        faenas.carry(w, z, holder["home"], points, "abono" if bags else "compost")
        event(w, "abono", f"P{i + 1} por abonar · compost propio {kg:.0f} kg · {bought:.0f} bultos de compost · {bags:.0f} bultos de abono",
              holder["id"], holder["home"], i, amount=bags * ITEMS["abono"]["price"])
