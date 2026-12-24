"""Horno del mercado. Unidades enteras de 80 g equivalentes de maíz.

El molino puede entregar harina en consignación si la tienda no puede
comprarla. La deuda con el productor nace y se paga en la misma venta.
No se crea dinero ni se usan existencias que sigan en el molino.
"""

from . import escala
from .evidence import event

KG = 0.08  # ración de ritmos.food
CAPACITY = 15  # una por cada visita posible en ritmos.SITES["horno"]
TRAY = 4  # cabida de la pala (D, supuesto del fork)
KNEAD, BAKE, COOL = 4, 14, 2  # minutos simulados, ajustables (D)
DURATION = KNEAD + BAKE + COOL
EPS = 1e-9


def enabled(w):
    flags = w.get("lab", {}).get("flags", {})
    return all(flags.get(k) for k in ("sinMagia", "commerce", "rhythms")) and "shop" in w


def stock(w):
    return w["shop"].setdefault(
        "bakery",
        dict(flour=[], tray=[], bread=[], ground=0, delivered=0, sold=0, waste=0, paid=0.0),
    )


def units(kg):
    return max(0, int((kg + EPS) / KG))


def pending(b):
    return len(b["flour"]) + len(b["tray"]) + len(b["bread"])


def requested(w, plant):
    """Cantidad máxima ofrecida al dueño. El inventario aún es suyo."""
    if plant["kind"] != "molino" or not enabled(w):
        return 0.0
    from .circulacion import spendable

    shop = w["shop"]
    if spendable(w, shop["cash"]) > EPS or shop.get("prices", {}).get("corn", 0) <= 0:
        return 0.0
    b = shop.get("bakery")
    need = CAPACITY - (pending(b) if b else 0) - units(shop["stock"].get("corn", 0))
    return max(0, min(need, units(plant["stock"]))) * KG


def deliver(w, plant, owner, price):
    """Llamada exclusivamente desde la faena cumplida en el mercado."""
    n = units(requested(w, plant))
    if not n or price <= 0 or plant["owner"] != owner["id"]:
        return 0.0
    b = stock(w)
    qty = n * KG
    plant["stock"] = max(0.0, plant["stock"] - qty)
    plant["consigned"] = plant.get("consigned", 0.0) + qty
    b["delivered"] += n
    b["flour"].extend(
        dict(owner=owner["uid"], side=plant["side"], cost=price * KG) for _ in range(n)
    )
    event(w, "fábrica", f"{owner['uid']} dejó {qty:.2f} kg de harina en consignación",
          owner["id"], owner["home"])
    return qty


def release(w, piece, vendor=None):
    """Dar de baja una unidad en depósito por venta o por merma."""
    if not piece:
        return
    plant = w["fabricas"]["plants"]["molino-" + str(piece["side"])]
    plant["consigned"] = max(0.0, plant.get("consigned", 0.0) - KG)
    if vendor is None:
        plant["waste"] = plant.get("waste", 0.0) + KG
    else:
        cost = piece["cost"]
        w["shop"]["cash"] -= cost
        vendor["cash"] += cost
        plant["sold"] += KG
        plant["income"] += cost
        stock(w)["paid"] += cost


def finish(w, b):
    """Cerrar el turno una sola vez. La harina seca no usada permanece."""
    for queue in (b["tray"], b["bread"]):
        for piece in queue:
            release(w, piece)
            b["waste"] += 1
        queue.clear()
    b["elapsed"] = 0


def phase(b):
    if not b["tray"]:
        return "ready" if b["bread"] else "empty"
    if b["elapsed"] < KNEAD:
        return "preparing"
    if b["elapsed"] < KNEAD + BAKE:
        return "baking"
    return "cooling"


def work(w, duty, remaining, demand):
    """Una pala, una tanda. Nunca descontar por segunda vez al retirar o vender."""
    b = stock(w)
    if b.get("last") == w["tick"]:
        return b
    if b.get("day") != w["day"] or remaining <= 0:
        finish(w, b)
        b["day"] = w["day"]
    b["last"] = w["tick"]
    if not duty or remaining <= 0:
        return b
    if b["tray"]:
        b["elapsed"] += 1
        if b["elapsed"] >= DURATION:
            b["bread"].extend(b["tray"])
            b["tray"].clear()
    shop = w["shop"]
    if not b["tray"] and remaining > DURATION and shop["prices"].get("corn", 0) > 0:
        count = min(TRAY, demand - len(b["bread"]))
        for _ in range(count):
            if b["flour"]:
                b["tray"].append(b["flour"].pop(0))
            elif units(shop["stock"].get("corn", 0)):
                # El inventario anterior del modelo registra la harina como maíz.
                shop["stock"]["corn"] = max(0.0, shop["stock"]["corn"] - KG)
                b["tray"].append(None)
                b["ground"] += 1
            else:
                break
        b["elapsed"] = 0
    return b


def sale(w, a, plan, b):
    """Vender una unidad ya fría. El recibo conserva el precio minorista original."""
    if plan.get("purchase"):
        return "served"
    if not b["bread"]:
        return phase(b)
    price = w["shop"]["prices"].get("corn", 0)
    amount = round(escala.served(w, price * KG * 1.4), 4)
    piece = b["bread"][0]
    if amount <= 0 or piece and piece["cost"] > amount:
        return "unpriced"
    if a["cash"] < amount:
        return "funds"
    if piece:
        vendor = next((f for f in w["farmers"] if f["uid"] == piece["owner"]), None)
        if not vendor:
            return "supplier"
    a["cash"] -= amount
    w["shop"]["cash"] += amount
    if piece:
        release(w, piece, vendor)
    b["bread"].pop(0)
    b["sold"] += 1
    plan["purchase"] = dict(product="corn", item="pan", qty=KG, amount=amount,
                            minute=w["minute"], tick=w["tick"])
    plan["snack"] = True
    return "served"
