"""Más herramientas agrícolas: fumigadora de espalda y guadaña (opción `aperos`).

Trabajo futuro de la tesis (sección 8.2): «gestionar más herramientas agrícolas». Hasta ahora había una sola clase de
herramienta (recursos.py) y un insumo contra la plaga funcionaba siempre.

- **Fumigadora**: sin ella el insumo se aplica a mano y falla la mitad de las veces. Se puede pedir prestada a alguien
  conocido que la tenga.
- **Guadaña**: quien la usa prepara el terreno tres veces más rápido, y gasta gasolina.

La familia la quiere cuando la necesitó: vio plaga en su parcela o tiene mucho terreno por preparar. Comprarla es la
misma meta de la tesis, ObtainToolsGoal. La trae la tienda por encargo y tarda unos días.

Valores marcados (D): propuesta delegada, funcional mientras el modelador no la revise.
"""

from .evidence import event, profile, stream
from . import externo

PRICE = dict(fumigadora=16.0, guadaña=72.0)  # UM: 200.000 y 900.000 COP (D)
MARGIN = 0.2  # parte del precio que queda en la tienda (D)
LIFE = dict(fumigadora=300, guadaña=90_000)  # usos y minutos que duran (D)
DELIVERY = 7  # días que tarda el encargo (D)
HAND = 0.5  # éxito del control sin fumigadora (D)
FASTER = 3.0  # avance de una guadaña frente al machete (D)
FUEL = 0.0012  # UM de gasolina por minuto: unos 7.000 COP por jornada (D)
MUCH = 480  # minutos pendientes de preparación que hacen pensar en la guadaña (D)
CUSHION = 3.0  # la familia compra si tiene tres veces el precio (D)
MEMORY = 30  # días en que recuerda la plaga (D)


def enabled(w):
    return w.get("lab", {}).get("flags", {}).get("aperos", False)


def own(w, h, kind):
    x = h.get("aperos", {}).get(kind)
    return x if x and x["ready"] <= w["day"] else None


def use(w, h, kind, amount):
    x = own(w, h, kind)
    x["left"] -= amount
    if x["left"] <= 0:
        del h["aperos"][kind]
        event(w, "herramienta", f"A H{h['id']} se le acabó la {kind}", home=h["id"])


def spray(w, z, a):
    """¿Sirvió el control de la plaga? Lo llama semillas.control cuando ya hay insumo."""
    if not enabled(w):
        return True
    h = w["homes"][a["home"] - 1]
    h["pestDay"] = w["day"]
    if own(w, h, "fumigadora"):
        use(w, h, "fumigadora", 1)
        return True
    by = {b["id"]: b["home"] for b in w["farmers"]}
    for i in profile(w, a).get("contacts", []):
        other = by.get(i) and w["homes"][by[i] - 1]
        if other and other["id"] != h["id"] and own(w, other, "fumigadora"):
            use(w, other, "fumigadora", 1)
            event(w, "ayuda", f"C{i} le prestó la fumigadora a C{a['id']}", i, other["id"], peer=a["id"])
            return True
    return stream(w, "a mano", a["id"], w["tick"]).random() < HAND


def boost(w, z, crew, home):
    """Avance extra por minuto al preparar terreno, si la casa tiene guadaña. Paga la gasolina."""
    if not enabled(w) or not home or not crew:
        return 0.0
    h = w["homes"][home - 1]
    x = own(w, h, "guadaña")
    payer = next((a for a in w["farmers"] if a["home"] == home and a["cash"] >= FUEL), None) if x else None
    if payer is None:
        return 0.0
    payer["cash"] -= FUEL
    externo.salida(w, "gasolina", FUEL)
    use(w, h, "guadaña", 1)
    return FASTER - 1


def wants(w, h):
    """La herramienta que esta casa echa de menos y puede pagar."""
    if not enabled(w):
        return None
    from .recursos import home_of
    have = h.get("aperos", {})
    cash = sum(a["cash"] for a in w["farmers"] if a["home"] == h["id"])
    if "fumigadora" not in have and w["day"] - h.get("pestDay", -999) <= MEMORY and cash >= CUSHION * PRICE["fumigadora"]:
        return "fumigadora"
    if "guadaña" not in have and cash >= CUSHION * PRICE["guadaña"]:
        if sum(z.get("prep", 0) for z in w["plots"] if z.get("prep", 0) > 0 and home_of(w, z) == h["id"]) >= MUCH:
            return "guadaña"
    return None


def buy(w, a):
    from .trading import pay
    h = w["homes"][a["home"] - 1]
    kind = wants(w, h)
    if kind is None or "shop" not in w:
        return False
    pay([b for b in w["farmers"] if b["home"] == h["id"]], PRICE[kind])
    w["shop"]["cash"] += PRICE[kind] * MARGIN
    externo.salida(w, "herramienta agrícola", PRICE[kind] * (1 - MARGIN))
    h.setdefault("aperos", {})[kind] = dict(ready=w["day"] + DELIVERY, left=LIFE[kind])
    event(w, "herramienta", f"H{h['id']} encargó una {kind} en la tienda", a["id"], h["id"], amount=PRICE[kind])
    return True
