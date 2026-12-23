"""Horarios y viajes creíbles (opción `viajes`).

Una persona camina media cuadrícula por minuto: quien vive en una vereda tarda más de una hora en
llegar a la tienda. Pero las compras solo se decidían entre las 16:00 y las 17:00, y a los 30 minutos sin
llegar la persona cambiaba de idea. Con esta opción:

1. **Calcular el viaje**: cada persona aprende su propio paso caminando y estima cuánto tarda.
2. **Salir a tiempo**: quien vive lejos decide antes, para alcanzar a llegar y volver.
3. **No proponerse lo imposible**: descarta metas a las que ya no llega antes de las 18:00.
4. **Tener paciencia**: solo cambia de plan si lleva más tiempo del que calculó, no a los 30 minutos.
5. **Juntar mandados**: en una ida a la tienda se recoge todo lo que el hogar tenía pendiente allí.
6. **Hacer un favor**: si en una casa nadie puede ir, quien va a la plaza y pasa por el frente les trae el
   mercado. Paga de su bolsillo y se lo devuelven en la puerta.
7. **Días de mercado**: miércoles y sábados. Los demás días se compra a un vecino o en una tienda, y en
   el día de mercado se compra pensando en los días que faltan para el siguiente.

Valores marcados (D): propuesta delegada, funcional mientras el modelador no la revise.
"""

from math import hypot

from .evidence import event

MARKET_DAYS = (3, 6)  # días de mercado de cada semana (w["day"] % 7) (D)
MARKET_LOAD = 100.0  # kg por puesto en día de mercado: se va con burro o carretilla (D)
PACE = 0.45  # cuadrículas por minuto que supone quien aún no ha medido su paso (D)
LEARN = 0.05  # peso de cada minuto caminado en el paso aprendido (D)
SLACK = 1.5  # veces lo calculado que se aguanta antes de cambiar de plan (D)
TASK = 10  # minutos que toma la gestión al llegar (ebdi.confirm)
END = 1080  # 18:00: fin de la ventana de gestiones (ebdi.schedule)
EARLIEST = 870  # 14:30: lo más temprano que se sale a una gestión de la tarde (D)
NEAR = 20  # viaje que no obliga a salir antes (D)
STUCK = 45  # minutos sin que nadie de la casa pueda ir antes de aceptar un favor (D)
FAVOR_REACH = 4.0  # distancia a la que se puede hablar con quien pasa (D)
FAVOR_CARRY = 12.0  # kg adicionales que se cargan por hacer un favor (D)
FAVOR_TRUST = 0.4  # confianza mínima para encargar o hacer el favor (D)


def enabled(w):
    return w.get("lab", {}).get("flags", {}).get("viajes", False)


def market_day(w):
    """Con la opción apagada todos los días hay plaza."""
    from . import respuesta
    return not enabled(w) or w["day"] % 7 in MARKET_DAYS or respuesta.extra_market(w)


def days_to_market(w):
    return next(n for n in range(1, 8) if (w["day"] + n) % 7 in MARKET_DAYS)


def low_days(w, base):
    """Días de comida con que se sale a comprar: en día de mercado se piensa en el siguiente."""
    return max(base, days_to_market(w) + 1) if enabled(w) and market_day(w) else base


def load(w, base):
    return MARKET_LOAD if enabled(w) else base


# ---- Cada quien conoce su paso ----


def paces(w):
    return w.setdefault("viajes", dict(pace={}, last={}, favors=0, combined=0))


def estimate(w, a, x, y):
    """Minutos que la persona cree que tardará."""
    pace = paces(w)["pace"].get(str(a["id"]), PACE)
    return hypot(a.get("x", x) - x, a.get("y", y) - y) / max(0.2, pace)


def observe(w):
    if not enabled(w):
        return
    st = paces(w)
    last = {}
    for a in w["farmers"]:
        if a.get("action") != "En camino" or a.get("riding") or "x" not in a:
            continue
        key = str(a["id"])
        last[key] = [a["x"], a["y"]]
        old = st["last"].get(key)
        if old:
            step = hypot(a["x"] - old[0], a["y"] - old[1])
            if step < 3:
                st["pace"][key] = round((1 - LEARN) * st["pace"].get(key, PACE) + LEARN * step, 4)
    st["last"] = last


# ---- Metas de la tarde (ebdi) ----


def start(w, a):
    """Desde qué minuto decide la gestión de la tarde."""
    if not enabled(w):
        return 960
    trip = estimate(w, a, -6, 10)
    return int(max(EARLIEST, 960 - max(0, trip - NEAR)))


def reachable(w, a, options):
    """Descarta lo que ya no se alcanza. Antes de las 16:00 no están listos los encargos de obra."""
    if not enabled(w):
        return options
    left = END - w["minute"] - TASK
    kept = [o for o in options if estimate(w, a, o["x"], o["y"]) <= left
            and not (w["minute"] < 960 and (o.get("metric") or o.get("workHome")))]
    return kept or options


def patience(w, a, d, base=30):
    """Minutos sin llegar que se aguantan antes de replantear."""
    if not enabled(w):
        return base
    from .aprendizaje import selected
    if "estimate" not in d:
        o = selected(d)
        d["estimate"] = round(estimate(w, a, o["x"], o["y"]), 1)
    return max(base, SLACK * d["estimate"])


# ---- Favores entre vecinos ----


def offer_favor(w, r, people):
    """Una casa donde nadie puede salir le encarga el mercado a alguien conocido que pasa por el frente."""
    from . import plaza
    if not enabled(w) or r["purpose"] != "casa" or r["leg"] != "plaza" or r["who"] in people:
        return False
    r["stuck"] = r.get("stuck", 0) + 1
    if r["stuck"] < STUCK:
        return False
    h = w["homes"][r["home"] - 1]
    host = next((a for a in people.values() if a["home"] == h["id"] and not a.get("absent")
                 and plaza.here(a, h["x"], h["y"], 2.5)), None)
    if not host:
        return False
    for q in plaza.state(w)["trips"]:
        b = people.get(q["who"])
        if (not b or q is r or q["purpose"] != "casa" or q["leg"] != "plaza" or q.get("favor")
                or hypot(b["x"] - h["x"], b["y"] - h["y"]) > FAVOR_REACH
                or plaza.trust(w, b, host) < FAVOR_TRUST or plaza.trust(w, host, b) < FAVOR_TRUST):
            continue
        q["favor"] = h["id"]
        plaza.state(w)["trips"].remove(r)
        event(w, "favor", f"C{b['id']} trae el mercado de H{h['id']}", b["id"], b["home"], peer=host["id"])
        return True
    return False


def favor_wants(w, r):
    from . import plaza
    if not r.get("favor"):
        return 0.0
    g = w["homes"][r["favor"] - 1]
    return max(0.0, min(FAVOR_CARRY, plaza.BUY_DAYS * plaza.need(g) - plaza.base_stock(g)))


def hand_over(w, r, a):
    """En la puerta del vecino: se entrega su parte y se cobra lo que costó. Si no hay, queda fiado."""
    from . import plaza
    from .trading import pay, wallet
    g = w["homes"][r["favor"] - 1]
    kg = sum(r["basket"].values())
    own = plaza.wants_home(w, r)
    share = min(favor_wants(w, r), max(kg - own, kg * 0.3)) / kg if kg > plaza.EPS else 0.0
    share = max(0.0, min(1.0, share))
    for k in r["basket"]:
        q = r["basket"][k] * share
        r["basket"][k] -= q
        g["pantry"][k] = g["pantry"].get(k, 0.0) + q
    cost = r.get("spent", 0.0) * share
    payers = plaza.family(w, g["id"])
    paid = min(cost, wallet(payers))
    if paid > plaza.EPS:
        pay(payers, paid)
        a["cash"] += paid
    host = payers[0] if payers else None
    if host and cost - paid > 0.01:
        plaza.lend(w, w["homes"][a["home"] - 1], g, a, host, cost - paid, False)
    if host:
        plaza.shift_trust(w, host, a, 0.05)
    if kg * share > plaza.EPS:
        paces(w)["favors"] += 1
        event(w, "favor", f"C{a['id']} le llevó {kg * share:.1f} kg a H{g['id']}", a["id"], a["home"], amount=kg * share)
    r["favor"] = None
