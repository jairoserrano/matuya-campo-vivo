"""Fábricas rudimentarias de campesinos (bandera `sinMagia`, etapa 5).

Cada vereda tiene una de cada una. Su dueño es un campesino de esa vereda. Producen solo los días
en que el dueño puede trabajar (presente, sano, con energía), con insumos que alguien provee:

- bloquera: bloques de tierra con tierra del lote y trabajo. Vende materiales a la ferretería,
  que le compra antes que al proveedor de fuera.
- compostera: residuos de cosecha de su vereda. Vende bultos de compost a la ferretería.
- quesera: compra la leche que les sobra a los hogares, hace queso y lo vende fuera.
- molino: compra el maíz que les sobra a los hogares, lo muele y vende la harina a la tienda.
- aserradero: no viene con la dotación; lo monta alguien del pueblo (madera.py). Vende tablas a la
  ferretería, que cuentan como material de construcción igual que los bloques.
- trapiche: aceite de palma del palmar de su dueño (María la Baja es zona palmera). Vende el
  aceite a la tienda y lo que sobra, fuera.

La maquinaria rudimentaria y el palmar son una dotación inicial declarada (decisión del modelador).
El trabajo del dueño todavía no se descuenta de su agenda BESA (limitación conocida).

Valores marcados (D, por verificar): propuesta delegada, funcional mientras el modelador no los revise.
"""

from .evidence import event
from . import escala, externo, panaderia, talleres

EPS = 1e-9
KINDS = ("bloquera", "compostera", "quesera", "molino", "trapiche")
MATERIAL = ("bloquera", "aserradero")  # talleres cuya producción es material de construcción
BLOCKS_PER_DAY = 40.0  # unidades de material por día de trabajo (D)
BLOCKS_MAX = 200.0  # deja de producir con esta existencia sin vender (D)
BLOCK_PRICE = 0.28  # UM por unidad, más barata que la importada (0,32) (D)
RESIDUE_SHARE = 0.10  # kg de residuo aprovechable por kg cosechado (D)
COMPOST_FROM_RESIDUE = 0.4  # kg de compost por kg de residuo (D)
COMPOST_PER_DAY = 400.0  # kg de residuo que procesa por día de trabajo (D)
COMPOST_BAG = 50.0  # kg por bulto
COMPOST_BAG_PRICE = 1.5  # UM por bulto (D)
MILK_PRICE = 1.0  # UM por kg de leche comprada a los hogares (D)
MILK_PER_DAY = 200.0  # kg de leche que procesa por día (D)
CHEESE_YIELD = 0.1  # kg de queso por kg de leche (D)
CHEESE_PRICE = 9.0  # UM por kg vendido fuera (D)
MILL_PER_DAY = 300.0  # kg de maíz por día (D)
MILL_LOSS = 0.02  # merma de molienda (D)
MILL_MARGIN = 1.08  # la tienda paga el precio del maíz más la molienda (D)
PALM_FRUIT_PER_DAY = 18000 / 365  # kg de fruto de 1 ha de palma por día (D)
OIL_YIELD = 0.15  # extracción rudimentaria (D)
OIL_PRICE = 2.9  # UM por kg vendido a la tienda o fuera (D)
OIL_DAYS = 7  # la tienda guarda hasta una semana de aceite (D)
HOUSEHOLD_RESERVE_DAYS = 3  # días de consumo que el hogar se guarda antes de vender (D)


def enabled(w):
    return "lab" in w and w["lab"].get("flags", {}).get("sinMagia", False)


def state(w):
    return w.setdefault("fabricas", dict(plants={}, residues=[0.0, 0.0], log={}))


def setup(w):
    """Una sola vez: una fábrica de cada tipo por vereda, con dueños distintos."""
    st = state(w)
    if st["plants"]:
        return
    taken = set()
    for side in (0, 1):
        pool = sorted(
            (a for a in w["farmers"] if a.get("community") == side and not a.get("absent")),
            key=lambda a: (-a.get("cash", 0), a["id"]),
        )
        for kind in KINDS:
            owner = next((a for a in pool if a["id"] not in taken), None)
            if owner is None:
                continue
            taken.add(owner["id"])
            st["plants"][f"{kind}-{side}"] = dict(kind=kind, side=side, owner=owner["id"], stock=0.0,
                                                  made=0.0, sold=0.0, income=0.0, days=0)
            place(w, st["plants"][f"{kind}-{side}"])
            event(w, "fábrica", f"C{owner['id']} tiene una {kind} en la vereda {side + 1}",
                  owner["id"], owner["home"])


def residues(w, z, kg):
    if enabled(w) and z.get("community") in (0, 1):
        state(w)["residues"][z["community"]] += kg * RESIDUE_SHARE


def surplus(w, h, k):
    """Lo que el hogar tiene de `k` por encima de su reserva de consumo."""
    need = (h.get("food") or {}).get("need", 0.0)
    share = 0.05 if k == "milk" else 1.0
    return max(0.0, h["pantry"].get(k, 0.0) - HOUSEHOLD_RESERVE_DAYS * need * share)


def buy_from_homes(w, side, k, qty, price, buyer):
    """La fábrica compra a los hogares de su vereda. Devuelve los kg comprados."""
    got = 0.0
    people = {}
    for a in w["farmers"]:
        people.setdefault(a["home"], []).append(a)
    for h in w["homes"]:
        if got >= qty - EPS or buyer["cash"] < price * 0.01:
            break
        if h.get("side") != side or h["id"] == buyer["home"]:
            continue
        family = people.get(h["id"], [])
        if not family:
            continue
        take = min(qty - got, surplus(w, h, k), buyer["cash"] / price)
        if take <= EPS:
            continue
        h["pantry"][k] -= take
        buyer["cash"] -= take * price
        for a in family:
            a["cash"] += take * price / len(family)
            a["earnings"] = a.get("earnings", 0) + take * price / len(family)
        got += take
    return got


WORK_FULL = 90  # minutos en la fábrica para una jornada completa; la ventana de 2 h incluye el camino (D)


def place(w, p):
    """La fábrica está en una esquina de una parcela de su dueño, o detrás de su casa."""
    if "workX" in p or p.get("deferredUntil", 0) > w["day"]:
        return
    p.pop("deferredUntil", None)
    owner = next((a for a in w["farmers"] if a["id"] == p["owner"]), None)
    plots = [z for z in w["plots"] if owner and (z.get("tenant") or z.get("owner")) == owner["id"]]
    if plots:
        z = plots[0]
        p.update(x=round(z["x"] - 1.7, 2), y=round(z["y"] - 1.7, 2), plot=w["plots"].index(z))
    elif owner:
        h = w["homes"][owner["home"] - 1]
        p.update(x=round(h["x"] + 1.6, 2), y=round(h["y"] + 1.8, 2), plot=None)
    talleres.locate(w, p)


def worked(w, p):
    return p.get("worked", 0) if p.get("workDay") == w["day"] else 0


def room(w, p):
    """Lo que la tienda puede recibir hoy de esta fábrica."""
    from .circulacion import spendable
    shop = w.get("shop")
    if not shop:
        return 0.0
    kind = p["kind"]
    if kind == "molino":
        price = w["society"]["market"]["prices"].get("corn", 2.0) * MILL_MARGIN
        return min(p["stock"], max(0.0, 200 - shop["stock"].get("corn", 0.0)), spendable(w, shop["cash"]) / price)
    if kind == "trapiche":
        need = sum((h.get("food") or {}).get("need", 0.0) for h in w["homes"]) * 0.01
        return min(p["stock"], max(0.0, OIL_DAYS * need - shop["stock"].get("oil", 0.0)),
                   spendable(w, shop["cash"]) / escala.price(w, "oil", OIL_PRICE))
    from . import ferreteria
    item = "materiales" if kind in MATERIAL else "compost"
    stock = ferreteria.state(w)[item]
    want = max(0.0, ferreteria.target(w, item) - stock) if item == "materiales" else max(0.0, 10.0 - stock)
    price = BLOCK_PRICE if item == "materiales" else COMPOST_BAG_PRICE
    from . import abasto
    # Con `abasto` la tienda recibe en consignación: no necesita caja para recibir.
    cash = float("inf") if abasto.enabled(w) else spendable(w, shop["cash"]) / price
    qty = min(p["stock"], want, cash)
    return float(int(qty)) if item == "compost" else qty


def day(w):
    """A las 16:30: cada fábrica produce según lo que su dueño trabajó en ella hoy."""
    if not enabled(w):
        return
    setup(w)
    st = state(w)
    people = {a["id"]: a for a in w["farmers"]}
    for key, p in st["plants"].items():
        if "x" not in p:
            place(w, p)
        a = people.get(p["owner"])
        share = min(1.0, worked(w, p) / WORK_FULL)
        # Una entrega pendiente del molino no requiere volver a moler.
        p["ready"] = panaderia.requested(w, p)
        if a is None or share <= EPS:
            continue
        p["days"] += 1
        kind, side = p["kind"], p["side"]
        if kind == "bloquera":
            if p["stock"] < BLOCKS_MAX:
                made = BLOCKS_PER_DAY * share
                p["stock"] += made
                p["made"] += made
        elif kind == "aserradero":
            from . import madera
            madera.saw(w, p, share)
        elif kind == "compostera":
            kg = min(st["residues"][side], COMPOST_PER_DAY * share)
            st["residues"][side] -= kg
            made = kg * COMPOST_FROM_RESIDUE / COMPOST_BAG
            p["stock"] += made
            p["made"] += made
        elif kind == "quesera":
            milk = buy_from_homes(w, side, "milk", MILK_PER_DAY * share, escala.price(w, "rawMilk", MILK_PRICE), a)
            pantry = w["homes"][a["home"] - 1]["pantry"]
            own = min(pantry.get("milk", 0.0), MILK_PER_DAY * share - milk)
            pantry["milk"] = pantry.get("milk", 0.0) - own
            cheese = (milk + own) * CHEESE_YIELD
            p["made"] += cheese
            if cheese > EPS:
                # El queso lo recoge el camión de fuera en la vía (frontera del modelo).
                value = cheese * escala.price(w, "cheese", CHEESE_PRICE)
                a["cash"] += value
                p["sold"] += cheese
                p["income"] += value
                externo.entrada(w, "venta de queso", value)
        elif kind == "molino" and w.get("shop"):
            price = w["society"]["market"]["prices"].get("corn", 2.0)
            want = min(MILL_PER_DAY * share, max(0.0, 200 - w["shop"]["stock"].get("corn", 0.0) - p["stock"]))
            corn = buy_from_homes(w, side, "corn", want, price, a) if want > EPS else 0.0
            flour = corn * (1 - MILL_LOSS)
            p["stock"] += flour
            p["made"] += flour
        elif kind == "trapiche":
            oil = PALM_FRUIT_PER_DAY * OIL_YIELD * share
            p["made"] += oil
            p["stock"] += oil
            if p["stock"] > 3 * PALM_FRUIT_PER_DAY * OIL_YIELD:
                # Lo que no cabe en la tienda lo recoge el camión de fuera (frontera del modelo).
                extra = p["stock"] - 3 * PALM_FRUIT_PER_DAY * OIL_YIELD
                p["stock"] -= extra
                value = extra * escala.price(w, "oil", OIL_PRICE)
                a["cash"] += value
                p["sold"] += extra
                p["income"] += value
                externo.entrada(w, "venta de aceite", value)
        p["ready"] = room(w, p) or panaderia.requested(w, p)


def deliver(w, p, a):
    """El dueño llegó a la tienda con la carga: la tienda le compra lo que puede recibir."""
    qty = room(w, p)
    p["ready"] = 0.0
    if qty <= EPS:
        if p["kind"] == "molino" and panaderia.enabled(w):
            price = w["society"]["market"]["prices"].get("corn", 2.0) * MILL_MARGIN
            return panaderia.deliver(w, p, a, price)
        return 0.0
    shop = w["shop"]
    kind = p["kind"]
    if kind == "molino":
        price = w["society"]["market"]["prices"].get("corn", 2.0) * MILL_MARGIN
        shop["stock"]["corn"] = shop["stock"].get("corn", 0.0) + qty
    elif kind == "trapiche":
        price = escala.price(w, "oil", OIL_PRICE)
        shop["stock"]["oil"] = shop["stock"].get("oil", 0.0) + qty
    else:
        from . import ferreteria
        item = "materiales" if kind in MATERIAL else "compost"
        price = BLOCK_PRICE if item == "materiales" else COMPOST_BAG_PRICE
        ferreteria.state(w)[item] += qty
    value = qty * price
    from . import abasto
    if kind in (*MATERIAL, "compostera") and abasto.enabled(w):
        # Consignación: se paga cuando la tienda lo venda (ferreteria.consigned).
        lots = shop.setdefault("consigna", {}).setdefault(item, [])
        lots.append(dict(owner=a["id"], qty=qty, price=price, day=w["day"]))
        p["stock"] -= qty
        p["sold"] += qty
        event(w, "fábrica", f"C{a['id']} dejó {qty:.1f} de {p['kind']} en consignación en la tienda",
              a["id"], a["home"], amount=value)
        return qty
    shop["cash"] -= value
    a["cash"] += value
    p["stock"] -= qty
    p["sold"] += qty
    p["income"] += value
    event(w, "fábrica", f"C{a['id']} entregó {qty:.1f} de {p['kind']} en la tienda", a["id"], a["home"], amount=value)
    return qty


def local_stock(w, item):
    """Lo que las fábricas del pueblo tienen listo de `item` (para no importarlo)."""
    kinds = {"materiales": MATERIAL, "compost": ("compostera",)}.get(item)
    if not enabled(w) or kinds is None:
        return 0.0
    return sum(p["stock"] for p in state(w)["plants"].values() if p["kind"] in kinds)
