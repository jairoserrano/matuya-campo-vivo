"""Abastecimiento: si la tienda no tiene un producto, el hogar busca cómo conseguirlo (opción `abasto`).

Sin magia y sin gran hermano: cada unidad sale de un proveedor real, se paga a alguien real y una
persona camina a recogerla. Cuando la ferretería de la tienda no tiene lo que se pide:

1. **Bodega del hogar**: lo que el hogar ya compró y guardó se usa primero.
2. **Productor local**: los bloques salen de la bloquera y el compost de la compostera de la
   vereda (fabricas.py). El hogar le paga al dueño el precio de fábrica y alguien del hogar va a
   recogerlo.
3. **Sustituto**: el abono químico se reemplaza con compost local en la misma fertilidad
   (ferreteria.py: 1 bulto de abono = 10 puntos = 4 bultos de compost).
4. **Encargo con anticipo**: lo que no se produce en el pueblo (abono, herramientas, materiales
   cuando la bloquera no tiene) se encarga en la tienda pagando por adelantado. La tienda lo trae
   en el camión del día siguiente con ese dinero y se queda con su margen; alguien del hogar va a
   recogerlo. Así una tienda sin caja vuelve a mover mercancía sin dinero que aparezca de la nada.

Además, las fábricas dejan sus bloques y su compost **en consignación**: la tienda los recibe
aunque no tenga caja y le paga al productor cuando los vende (fabricas.deliver, ferreteria.buy).

Valores marcados (D): propuesta delegada, funcional mientras el modelador no la revise.
"""

from .evidence import event

EPS = 1e-9
ITEMS = ("materiales", "herramientas", "abono", "compost")
LOCAL = {"materiales": ("bloquera", "aserradero"), "compost": ("compostera",)}  # quién lo produce en el pueblo
COMPOST_PER_ABONO = 4  # bultos de compost con la fertilidad de un bulto de abono (ferreteria: 10 / 2,5)
ERRANDS = (600, 900)  # 10:00–15:00: se va a recoger lo comprado (D)
WHAT = dict(materiales="bloques", herramientas="herramientas", abono="abono", compost="compost")


def enabled(w):
    return w.get("lab", {}).get("flags", {}).get("abasto", False)


def state(w):
    return w.setdefault("abasto", dict(errands=[], orders=[], next=1, direct=0, ordered=0, substituted=0))


def bodega(h):
    b = h.setdefault("bodega", {k: 0.0 for k in ITEMS})
    if h.get("abono"):
        # Abono guardado por la meta ObtainSupplies antes de esta opción.
        b["abono"] = b.get("abono", 0.0) + h.pop("abono")
    for k in ITEMS:
        b.setdefault(k, 0.0)
    return b


def take(w, h, item, qty):
    """Usa lo que el hogar tiene guardado."""
    if not enabled(w) or h is None:
        return 0.0
    b = bodega(h)
    got = min(qty, b[item])
    if item != "materiales":
        got = float(int(got + EPS))
    b[item] -= got
    return got


def pending(w, home, item):
    """Lo que el hogar ya compró o encargó y aún no llega a la casa."""
    st = state(w)
    return (sum(e["qty"] for e in st["errands"] if e["home"] == home and e["item"] == item)
            + sum(o["qty"] for o in st["orders"] if o["home"] == home and o["item"] == item))


def plants(w, kind, side=None):
    kinds = (kind,) if isinstance(kind, str) else kind
    ps = [p for p in w.get("fabricas", {}).get("plants", {}).values() if p["kind"] in kinds and "x" in p]
    return sorted(ps, key=lambda p: (p.get("side") != side, -p["stock"]))


def the(place):
    return f"{'el' if place == 'aserradero' else 'la'} {place}"


def unit_price(item):
    from . import fabricas
    return fabricas.BLOCK_PRICE if item == "materiales" else fabricas.COMPOST_BAG_PRICE


def errand(w, home, item, qty, x, y, place):
    st = state(w)
    st["errands"].append(dict(id=st["next"], home=home, item=item, qty=qty, x=x, y=y, place=place,
                              leg=1, day=w["day"]))
    st["next"] += 1


def direct(w, item, qty, payers, home):
    """Compra en la fábrica del pueblo. Devuelve lo comprado (llega cuando alguien lo recoge)."""
    from .trading import wallet, pay
    kind = LOCAL.get(item)
    if not kind or not home:
        return 0.0
    side = w["homes"][home - 1].get("side")
    people = {a["id"]: a for a in w["farmers"]}
    got = 0.0
    for p in plants(w, kind, side):
        owner = people.get(p["owner"])
        if owner is None:
            continue
        price = unit_price(item)
        n = min(qty - got, p["stock"], wallet(payers) / price)
        if item == "compost":
            n = float(int(n + EPS))
        if n <= EPS:
            continue
        value = n * price
        pay(payers, value)
        owner["cash"] += value
        p["stock"] -= n
        p["sold"] += n
        p["income"] += value
        got += n
        name = p["kind"]
        errand(w, home, item, n, p["x"], p["y"], name)
        event(w, "abasto", f"H{home} compra {n:.1f} de {item} directo en {the(name)} de C{owner['id']}",
              home=home, amount=value, peer=owner["id"])
        if got >= qty - EPS:
            break
    state(w)["direct"] += got
    return got


def order(w, item, qty, payers, home):
    """Encargo con anticipo en la tienda: llega en el camión de mañana."""
    from .trading import wallet, pay
    from . import ferreteria
    if not home or "shop" not in w or ferreteria.ITEMS[item].get("local"):
        return 0.0
    price = ferreteria.price(w, item)
    n = min(qty, wallet(payers) / price)
    if item != "materiales":
        n = float(int(n + EPS))
    if n <= EPS:
        return 0.0
    value = n * price
    pay(payers, value)
    # El anticipo queda apartado: la tienda no lo gasta en otra cosa.
    w["shop"]["anticipos"] = w["shop"].get("anticipos", 0.0) + value
    st = state(w)
    st["orders"].append(dict(home=home, item=item, qty=n, paid=value,
                             cost=n * ferreteria.price(w, item, "cost"), day=w["day"]))
    st["ordered"] += n
    event(w, "abasto", f"H{home} encarga {n:.1f} de {item} en la tienda y paga por adelantado",
          home=home, amount=value)
    return n


def source(w, item, qty, payers, home):
    """La tienda no tiene: productor local, sustituto o encargo. Devuelve lo conseguido (en camino)."""
    if not enabled(w) or qty <= EPS:
        return 0.0
    qty -= pending(w, home, item)
    if item == "abono":
        qty -= pending(w, home, "compost") / COMPOST_PER_ABONO  # el sustituto que ya viene
    if qty <= EPS:
        return 0.0
    got = direct(w, item, qty, payers, home)
    if item == "abono" and got < qty - EPS:
        # Sustituto local: compost con la misma fertilidad.
        bags = direct(w, "compost", (qty - got) * COMPOST_PER_ABONO, payers, home)
        if bags > EPS:
            state(w)["substituted"] += bags
            got += bags / COMPOST_PER_ABONO
    if got < qty - EPS:
        got += order(w, item, qty - got, payers, home)
    return got


def deliveries(w):
    """En la reposición de la mañana: la tienda trae los encargos con el dinero del anticipo."""
    from . import externo
    if not enabled(w) or "shop" not in w:
        return
    st = state(w)
    for o in [o for o in st["orders"] if o["day"] < w["day"]]:
        s = w["shop"]
        s["anticipos"] = max(0.0, s.get("anticipos", 0.0) - o["paid"])
        s["cash"] += o["paid"] - o["cost"]  # el margen de la tienda
        externo.salida(w, f"encargo de {o['item']}", o["cost"])
        errand(w, o["home"], o["item"], o["qty"], 0, 0, "tienda")
        st["orders"].remove(o)


def schedule(w, people):
    if not enabled(w) or not ERRANDS[0] <= w["minute"] < ERRANDS[1]:
        return
    from . import faenas
    shop = faenas.SHOP
    for e in state(w)["errands"]:
        if e["day"] > w["day"]:
            continue
        h = w["homes"][e["home"] - 1]
        if e["leg"] == 1:
            what = "tablas" if e["place"] == "aserradero" else WHAT[e["item"]]
            action = f"Recogiendo {what} en {the(e['place'])}"
            x, y = (shop if e["place"] == "tienda" else (e["x"], e["y"]))
        else:
            what = "tablas" if e["place"] == "aserradero" else WHAT[e["item"]]
            action = f"Llevando {what} a la casa"
            x, y = h["x"], h["y"]
        e["action"] = action
        a = faenas.pick(w, e["home"], action)
        if a:
            faenas.assign(a, action, x, y)
            a["lastChore"] = action


def observe(w):
    if not enabled(w):
        return
    st = state(w)
    for a in w["farmers"]:
        action = a.get("action")
        if not action or action != a.get("assignment"):
            continue
        e = next((e for e in st["errands"] if e.get("action") == action and e["home"] == a["home"]), None)
        if e is None:
            continue
        if e["leg"] == 1:
            e["leg"] = 2
            e["action"] = None
            pick_up(w, a, e["place"])
            continue
        h = w["homes"][e["home"] - 1]
        bodega(h)[e["item"]] += e["qty"]
        st["errands"].remove(e)
        event(w, "abasto", f"C{a['id']} llevó {e['qty']:.1f} de {e['item']} a la casa", a["id"], e["home"],
              amount=e["qty"])
        if e["item"] in ("abono", "compost"):
            spread(w, h, a)


def pick_up(w, a, place="tienda"):
    """Juntar mandados (opción `viajes`): en una ida se recoge todo lo que la casa tiene en ese lugar."""
    from . import viajes
    if not enabled(w) or not viajes.enabled(w):
        return
    for e in state(w)["errands"]:
        if e["home"] == a["home"] and e["leg"] == 1 and e["place"] == place and e["day"] <= w["day"]:
            e.update(leg=2, action=None)
            viajes.paces(w)["combined"] += 1


def spread(w, h, a):
    """El abono o compost que llega a casa se lleva a las parcelas del hogar que lo necesitan."""
    from . import ferreteria, faenas
    from .emociones import holder_home
    b = bodega(h)
    jobs = faenas.state(w)["compost"]
    for i, z in enumerate(w["plots"]):
        if holder_home(w, z) != h["id"] or z["crop"] == "empty":
            continue
        gap = ferreteria.FERTILITY_GOAL - z.get("fertility", 100) - sum(j["points"] for j in jobs if j["plot"] == i)
        if gap <= EPS:
            continue
        per = {"abono": ferreteria.FERTILITY_PER_BAG,
               "compost": ferreteria.COMPOST_BAG_KG * ferreteria.FERTILITY_PER_COMPOST_KG}
        for item in ("compost", "abono"):
            n = min(b[item], -(-gap // per[item]))
            if n <= EPS:
                continue
            b[item] -= n
            faenas.carry(w, z, h["id"], n * per[item], item)
            gap -= n * per[item]
            if gap <= EPS:
                break
