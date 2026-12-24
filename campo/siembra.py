"""Aprender a sembrar distinto (opción `aprendeSiembra`).

Antes, cada parcela repetía para siempre el cultivo que ya tenía, y por eso nadie sembraba yuca. Ahora,
al cosechar, quien trabaja la parcela decide qué sembrar con lo que sabe:

- **Lo que ha vivido**: cuántos kilos le dio cada cultivo y a cómo lo vio en la plaza.
- **Lo que ha visto**: la cosecha de las parcelas cercanas y lo que le cuentan sus conocidos.
- **El precio que espera**: si ve que muchos vecinos siembran lo mismo, espera que baje.
- **La tradición**: el cultivo de la familia pesa más en quien es de tradición.
- **La semilla**: solo cambia si tiene semilla guardada. Las estacas de yuca las regala un conocido que
  ya la siembre o se compran fuera.

Un cultivo que nadie cercano ha sembrado se prueba primero en una sola parcela, y solo lo intenta gente
curiosa. Los demás miran el resultado y copian, o no.

Valores marcados (D): propuesta delegada, funcional mientras el modelador no la revise.
"""

from math import hypot

from .evidence import event, profile
from . import cultivos, externo
from .porque import CROP as NAMES

EPS = 1e-9
SEEN = 8.0  # distancia a la que se ve cómo le fue al vecino (D)
OWN = 0.5  # peso de la última cosecha propia (D)
HEARD = 0.25  # peso de una cosecha ajena vista o contada (D)
PRICE = 0.3  # peso del precio que se acaba de ver (D)
CROWD = 0.4  # cuánto se espera que baje el precio si todos siembran lo mismo (D)
TRADITION = 0.5  # ventaja del cultivo de la familia en la persona más tradicional (D)
DOUBT = 0.45  # descuento por un cultivo que no se ha visto dar, en la persona menos arriesgada (D)
CURIOUS = 0.6  # curiosidad para ser quien prueba primero (D)
MARGIN = 1.1  # el cambio tiene que prometer al menos esto frente a repetir (D)
STAKES = 8.0  # UM de estacas de yuca para una parcela, compradas fuera (D)
RESERVE_DAYS = 14  # días de comida que hay que tener para experimentar (D)
KEEP = 12


def enabled(w):
    return w.get("lab", {}).get("flags", {}).get("aprendeSiembra", False)


def beliefs(w, a):
    return profile(w, a).setdefault("siembra", dict(kg={}, seen={}, price={}))


def crops(w):
    from .metasbdi import crops as base
    return [*base(w), "banana"]


def reference(w, crop):
    from .cultivos import reference as expected
    return expected(w, crop)


def learn(w, a, crop, kg, weight):
    b = beliefs(w, a)
    old = b["kg"].get(crop)
    b["kg"][crop] = round(kg if old is None else (1 - weight) * old + weight * kg, 2)
    b["seen"][crop] = w["day"]


def note_prices(w, a):
    b = beliefs(w, a)
    for k, p in w["society"]["market"]["prices"].items():
        b["price"][k] = round((1 - PRICE) * b["price"].get(k, p) + PRICE * p, 4)


def holder(w, z):
    from .semillas import holder as who
    return who(w, z)


def spread(w, i, crop, kg, owner):
    """Quien trabaja cerca ve la cosecha; a las personas conocidas se la cuentan."""
    z = w["plots"][i]
    told = set(profile(w, owner)["contacts"])
    near = {(h := holder(w, y)) and h["id"] for y in w["plots"] if hypot(y["x"] - z["x"], y["y"] - z["y"]) <= SEEN}
    for b in w["farmers"]:
        if b["id"] != owner["id"] and (b["id"] in told or b["id"] in near):
            learn(w, b, crop, kg, HEARD)


def around(w, z):
    """Lo que hay sembrado a la vista."""
    rows = [y["crop"] for y in w["plots"] if y is not z and y.get("cycle")
            and hypot(y["x"] - z["x"], y["y"] - z["y"]) <= SEEN]
    return {k: rows.count(k) / len(rows) for k in set(rows)} if rows else {}


def seed_ready(w, z, crop, home):
    from .semillas import SEED_RATE
    from .agro import PROFILES
    want = PROFILES[crop]["yieldKg"] * SEED_RATE.get(crop, 0.0)  # la semilla depende del área
    return z.get("savedSeed", {}).get(crop, 0.0) + home["pantry"].get(crop, 0.0) >= want


def value(w, a, z, crop, view):
    """UM por día que espera de un cultivo, con lo que sabe."""
    from .agro import PROFILES
    b, p = beliefs(w, a), profile(w, a)
    kg = b["kg"].get(crop)
    if kg is None:
        kg = reference(w, crop) * (1 - DOUBT * (1 - p["risk"]))
    price = b["price"].get(crop, 0.0) * (1 - CROWD * view.get(crop, 0.0))
    home = w["homes"][a["home"] - 1]
    bonus = 1 + (TRADITION * p["tradition"] if home.get("tradition") == crop else 0)
    return kg * price / PROFILES[crop]["days"] * bonus


def choose(w, a, z):
    """Devuelve (cultivo, razón, opciones valoradas)."""
    from .metasbdi import own_plots
    old = z["crop"]
    home = w["homes"][a["home"] - 1]
    b, p, view = beliefs(w, a), profile(w, a), around(w, z)
    need = (home.get("food") or {}).get("need", 0.0)
    stocked = sum(home["pantry"].values()) >= RESERVE_DAYS * need
    trying = any(y["crop"] not in b["kg"] for _, y in own_plots(w, a["home"]) if y is not z and y.get("cycle"))
    values, why = {}, {}
    for crop in crops(w):
        if crop == old:
            why[crop] = "repite lo que conoce"
        elif not seed_ready(w, z, crop, home):
            continue
        elif crop not in b["kg"]:
            # Nadie se lo ha contado: hace falta curiosidad, comida guardada y no estar probando ya.
            if p["curiosity"] < CURIOUS or not stocked or trying:
                continue
            why[crop] = "quiere probar algo nuevo"
        else:
            why[crop] = "vio que a otros les dio resultado" if crop in view else "espera mejor precio"
        values[crop] = round(value(w, a, z, crop, view), 3)
    best = max(values, key=lambda k: (values[k], k == old, k))
    if best != old and values[best] < MARGIN * values.get(old, 0.0):
        best = old
    return best, why[best], values


def decide(w, i, crop, kg):
    """Después de cosechar `kg` de `crop` en la parcela i, ya resembrada con lo mismo."""
    if not enabled(w):
        return
    z = w["plots"][i]
    a = holder(w, z)
    if a is None or z["crop"] != crop or crop == "empty" or z.get("use"):
        return
    home = w["homes"][a["home"] - 1]
    home.setdefault("tradition", crop)
    learn(w, a, crop, kg, OWN)
    note_prices(w, a)
    spread(w, i, crop, kg, a)
    new, reason, values = choose(w, a, z)
    row = dict(day=w["day"], who=a["id"], before=crop, crop=new, reason=reason, values=values)
    z["why"] = row
    if new == crop:
        return
    if switch(w, i, a, new):
        st = w.setdefault("siembra", dict(changes=0, log=[]))
        st["changes"] += 1
        st["log"] = [dict(row, plot=i), *st["log"][:KEEP * 5 - 1]]
        event(w, "siembra distinta", f"C{a['id']} cambia {NAMES.get(crop, crop)} por {NAMES.get(new, new)} en P{i + 1}: {reason}", a["id"], a["home"], i)
    else:
        z["why"] = dict(row, crop=crop, reason="no consiguió la semilla")


def stakes(w, a, crop="cassava"):
    """Estacas de yuca o semilla de un cultivo nuevo: de alguien conocido que lo tenga, o compradas fuera."""
    what = "estacas de yuca" if crop == "cassava" else f"semilla de {cultivos.NEW[crop]['nombre']}"
    cost = STAKES if crop == "cassava" else cultivos.NEW[crop]["semillaUM"]
    contacts = set(profile(w, a)["contacts"])
    for y in w["plots"]:
        if y["crop"] != crop or not y.get("cycle"):
            continue
        h = holder(w, y)
        if h and (h["home"] == a["home"] or h["id"] in contacts):
            if h["home"] != a["home"]:
                event(w, "ayuda", f"C{h['id']} le regaló {what} a C{a['id']}", h["id"], h["home"], peer=a["id"])
            return True
    if a["cash"] < cost:
        return False
    a["cash"] -= cost
    externo.salida(w, what, cost)
    return True


def switch(w, i, a, new):
    from . import semillas
    from .agro import Agronomy
    z = w["plots"][i]
    if (new == "cassava" or new in cultivos.NEW) and not stakes(w, a, new):
        return False
    if semillas.enabled(w):
        if "waitingSeed" in z:
            semillas.cancel(w, z)
        elif (kg := semillas.need(z)) > EPS:
            # La semilla apartada del cultivo anterior se guarda para otra ocasión.
            bank = z.setdefault("savedSeed", {})
            bank[z["crop"]] = bank.get(z["crop"], 0.0) + kg
    z["crop"] = new
    z["version"] = z.get("version", 0) + 1
    agro = Agronomy()
    agro.plant(z)
    semillas.reserve(w, z, agro)
    return True
