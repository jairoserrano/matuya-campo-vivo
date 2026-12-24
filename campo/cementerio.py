"""Cementerio, velorio y entierro (opción `cementerio`).

Hasta aquí quien moría desaparecía del pueblo y solo quedaba una línea en el registro. Ahora:

1. **Velorio**: la noche de la muerte, la familia recibe en la casa. Van quienes tenían vínculo con la
   persona, porque a ellos les avisan, y los vecinos de al lado, que lo notan; nadie más se entera por decreto.
2. **Ataúd**: lo paga la casa. Si hay aserradero con madera se hace en el pueblo; si no, viene de fuera.
   Cuando no alcanza, quienes fueron al velorio ponen una cuota. Si ni así, se entierra en sábana.
3. **Tumba**: vecinos con vínculo la cavan en la mañana. Sin tumba cavada, el entierro espera otro día.
4. **Cortejo**: misa en el templo y camino a pie hasta el cementerio. Hacen falta cuatro personas para cargar.
5. **Visitas**: la familia vuelve los lunes (ánimas), en el aniversario y el 2 de noviembre, cada vez menos
   con el tiempo, y deja flores.

Las personas que murieron antes de encender la opción se leen una sola vez del historial y reciben su tumba.

El cementerio ocupa una celda libre del último anillo de fincas, la más cercana al templo. Tiene muro y un
portón al sur, con la misma huella que una parcela cercada (Paths.java).

Valores marcados (D): propuesta delegada, funcional mientras el modelador no la revise.
"""

from math import exp, hypot

from .evidence import event, profile, stream
from . import externo

EPS = 1e-9
WAKE = (1110, 1290)  # velorio en la casa: 18:30–21:30 (D)
DIG = (360, 750)  # se cava la tumba: 06:00–12:30, con el camino incluido (D)
DIG_WORK = 180  # minutos-persona para cavar una tumba (D)
DIGGERS = 2  # quienes cavan (D)
MASS = (780, 840)  # misa en el templo: 13:00–14:00 (D)
BURIAL_END = 1050  # si a las 17:30 no llegaron, se intenta al otro día (D)
BEARERS = 4  # personas para cargar el ataúd (D)
PRAYER = 15  # minutos de oración junto a la tumba (D)
GUESTS = 24  # acompañantes además de la familia (D)
NEAR = 8.0  # distancia a la que los vecinos notan el velorio (D)
COFFIN_AWAY = 48.0  # UM por un ataúd sencillo traído de fuera: 600.000 COP (D)
SHARE = 2.0  # UM que pone cada acompañante cuando la familia no alcanza (D)
SPARE = 20.0  # UM que debe tener quien pone cuota (D)
VISIT = (930, 1080)  # visitas: 15:30–18:00 (D)
VISIT_STAY = 10  # minutos junto a la tumba (D)
VISIT_START = 0.6  # probabilidad de visitar un lunes recién ocurrida la muerte (D)
VISIT_FADE = 180  # días en que esa costumbre baja a un tercio (D)
VISIT_FLOOR = 0.03  # y nunca se pierde del todo (D)
FLOWERS = 10  # días que duran las flores (D)
REUSE_YEARS = 4  # años antes de pasar los restos al osario si no hay sitio (D, por verificar)
TEMPLE = (-6.0, -13.5)  # frente del templo
ROWS = (1.2, 0.4, -0.4, -1.2)
COLUMNS = (-1.55, -1.15, -0.75, -0.35, 0.35, 0.75, 1.15, 1.55)

WAKING = "En el velorio"
DIGGING = "Cavando la tumba"
PRAYING = "En la misa de despedida"
BURYING = "Acompañando el entierro"
VISITING = "Visitando el cementerio"
WALL = (1.91, 1.85)


def enabled(w):
    return w.get("lab", {}).get("flags", {}).get("cementerio", False)


def state(w):
    return w.setdefault("cementerio", dict(site=None, graves=[], funerals=[], ossuary=0, past=False))


def site(w):
    """Celda libre del último anillo, la más cercana al templo. Se elige una vez."""
    st = state(w)
    if st["site"]:
        return st["site"]
    town = w.get("town")
    if not town:
        return None
    from .town import ring
    taken = {(round(z["x"], 1), round(z["y"], 1)) for z in [*w["plots"], *w["homes"]]}
    free = [c for c in ring(town["rings"]) if (round(c[0], 1), round(c[1], 1)) not in taken]
    if not free:
        return None
    x, y = min(free, key=lambda c: (hypot(c[0] - TEMPLE[0], c[1] - TEMPLE[1]), c))
    st["site"] = dict(x=x, y=y)
    w["townRevision"] = w.get("townRevision", 0) + 1
    event(w, "cementerio", "El pueblo destina un terreno para el cementerio")
    return st["site"]


def walls(w):
    """Muro con portón al sur: las entradas de cinco valores de Paths.java."""
    s = w.get("cementerio", {}).get("site") if enabled(w) else None
    return ([s["x"], s["y"], *WALL, 1],) if s else ()


def spot(w):
    """Primer puesto sin tumba. Sin sitio, los restos más antiguos pasan al osario."""
    st = state(w)
    used = {g["spot"] for g in st["graves"]}
    room = len(ROWS) * len(COLUMNS)
    for i in range(room):
        if i not in used:
            return i
    old = min(st["graves"], key=lambda g: g["day"])
    if w["day"] - old["day"] < REUSE_YEARS * 365:
        return None
    st["graves"].remove(old)
    st["ossuary"] += 1
    event(w, "cementerio", f"Los restos de {old['uid']} pasaron al osario", home=old["home"])
    return old["spot"]


def place(w, i):
    s = site(w)
    return s["x"] + COLUMNS[i % len(COLUMNS)], s["y"] + ROWS[i // len(COLUMNS)]


def beside(w, i, n=0):
    """Donde se para la gente: el pasillo entre filas, sin pisar las tumbas."""
    x, y = place(w, i)
    return round(2 * (x + (n % 5 - 2) * 0.5)) / 2, round(2 * (y - 0.5)) / 2


# ---- La muerte ----


def died(w, r, h, cause=""):
    """Lo llaman dynamics y salud antes de retirar a la persona del censo."""
    if not enabled(w):
        return
    book = w["lab"].get("socialBook", {}).get("people", {})
    u = r["uid"]
    kin = [a["id"] for a in w["farmers"] if a["home"] == h["id"] and a["uid"] != u]
    friends = [a["id"] for a in w["farmers"]
               if a["home"] != h["id"] and (u in book.get(a["uid"], {}).get("links", {}) or
                                            hypot(a.get("homeX", 1e9) - h["x"], a.get("homeY", 1e9) - h["y"]) <= NEAR)]

    def going(i):
        a = next(b for b in w["farmers"] if b["id"] == i)
        p = profile(w, a)
        will = 0.3 + 0.4 * p.get("solidarity", 0.5) + 0.2 * p.get("duty", 0.5)
        return stream(w, "velorio", u, i).random() - will

    friends = [i for i in sorted(friends, key=going) if going(i) < 0][:GUESTS]
    # De noche se vela; si murió ya tarde, el velorio es la noche siguiente.
    late = w["minute"] >= WAKE[1] - 60
    st = state(w)
    st["funerals"].append(dict(uid=u, age=r.get("age"), home=h["id"], x=h["x"], y=h["y"], died=w["day"], cause=cause,
                               wake=w["day"] + late, bury=w["day"] + late + 1, kin=kin, guests=friends,
                               came=[], dug=0, coffin=None, spot=None, prayer=0))
    event(w, "cementerio", f"La familia de {u} avisa a {len(friends)} personas cercanas", home=h["id"])


def coffin(w, f, people):
    """La mañana del entierro. Primero el aserradero del pueblo; el pago siempre llega a alguien."""
    from . import madera
    family = [people[i] for i in f["kin"] if i in people]
    maker = madera.carpenter(w)
    price = madera.COFFIN_PRICE if maker else COFFIN_AWAY
    purse = sum(max(0.0, a["cash"]) for a in family)
    givers = []
    if purse < price:
        givers = [a for i in f["came"] if (a := people.get(i)) and i not in f["kin"] and a["cash"] > SPARE]
    pot = min(price, purse) + min(max(0.0, price - purse), SHARE * len(givers))
    if pot < price - EPS:
        f["coffin"] = "sábana"
        event(w, "faltante", f"Ataúd de {f['uid']}: a la familia y a los acompañantes les faltaron {price - pot:.1f} UM",
              home=f["home"], amount=price - pot)
        return
    own = min(price, purse)
    for a in family:
        if purse > EPS:
            a["cash"] -= own * max(0.0, a["cash"]) / purse
    missing = price - own
    for a in givers:
        a["cash"] -= missing / len(givers)
    if maker:
        madera.make_coffin(w, maker, price)
        f["coffin"] = "del pueblo"
    else:
        externo.salida(w, "ataúd", price)
        f["coffin"] = "de fuera"
    more = f" · {len(givers)} acompañantes pusieron {missing:.1f} UM" if missing > EPS else ""
    event(w, "cementerio", f"Ataúd {f['coffin']} para {f['uid']} · {price:.0f} UM{more}", home=f["home"], amount=price)


def able(w, a):
    """Un entierro pasa por delante de juntas y faenas, pero no del cuidado de un niño ni de una enfermedad."""
    return not (a.get("absent") or a.get("careDuty") or a.get("energy", 90) < 18 or
                profile(w, a).get("ill", 0) > w["day"])


def crowd(f):
    return [*f["kin"], *f["guests"]]


def gather(w, f, people, action, x, y, wide=6):
    """Ofrece el compromiso; ir o no lo decide cada agente BESA (energía y emergencias mandan)."""
    from .faenas import assign
    n = 0
    for i in crowd(f):
        a = people.get(i)
        if not a or not able(w, a):
            continue
        assign(a, action, x + (n % wide - (wide - 1) / 2) * 0.5, y - 0.5 * (n // wide))
        n += 1


def schedule(w, people):
    if not enabled(w):
        return
    from .faenas import assign, free
    st = state(w)
    t, d = w["minute"], w["day"]
    for f in st["funerals"]:
        if d == f["wake"] and WAKE[0] <= t < WAKE[1]:
            gather(w, f, people, WAKING, f["x"], f["y"] - 1.5)
        if d != f["bury"]:
            continue
        if f["spot"] is None:
            f["spot"] = spot(w)
            if f["spot"] is None:
                f["bury"] += 1
                event(w, "faltante", f"No hay sitio en el cementerio para {f['uid']}", home=f["home"])
                continue
        if DIG[0] <= t < DIG[1] and f["dug"] < DIG_WORK:
            crew = f.setdefault("crew", {})
            if crew.get("day") != d:
                crew.update(day=d, ids=[])
            crew["ids"] = [i for i in crew["ids"] if i in people and able(w, people[i])]
            if len(crew["ids"]) < DIGGERS:
                # Quienes viven más cerca del cementerio llegan antes.
                s = st["site"]
                pool = [people[i] for i in crowd(f) if i in people and i not in crew["ids"] and able(w, people[i])
                        and 16 <= people[i].get("age", 30) < 65]
                pool.sort(key=lambda a: (hypot(a["x"] - s["x"], a["y"] - s["y"]), a["id"]))
                crew["ids"] += [a["id"] for a in pool[:DIGGERS - len(crew["ids"])]]
            for n, i in enumerate(crew["ids"]):
                assign(people[i], DIGGING, *beside(w, f["spot"], 2 + n))
        if f["dug"] < DIG_WORK:
            continue
        if MASS[0] <= t < MASS[1]:
            gather(w, f, people, PRAYING, *TEMPLE)
        elif MASS[1] <= t < BURIAL_END:
            x, y = place(w, f["spot"])
            gather(w, f, people, BURYING, round(2 * x) / 2, round(2 * (y - 0.5)) / 2, wide=5)
    if VISIT[0] <= t < VISIT[1]:
        for g in st["graves"]:
            if g.get("visit") != d:
                continue
            for n, i in enumerate(g["visitors"]):
                a = people.get(i)
                if a and free(w, a):
                    assign(a, VISITING, *beside(w, g["spot"], 2 + n))


def observe(w):
    if not enabled(w):
        return
    st = state(w)
    t, d = w["minute"], w["day"]
    site(w)
    if t == 0:
        remember(w)
    if t == DIG[0] - 30:
        people = {a["id"]: a for a in w["farmers"]}
        for f in st["funerals"]:
            if d == f["bury"] and f["coffin"] is None:
                coffin(w, f, people)
    if not st["funerals"] and not any(g.get("visit") == d for g in st["graves"]):
        return
    doing = {}
    for a in w["farmers"]:
        if a.get("action") in (WAKING, DIGGING, BURYING, VISITING):
            doing.setdefault(a["action"], set()).add(a["id"])
    for f in list(st["funerals"]):
        here = doing.get(WAKING, set()) & set(crowd(f))
        if here and d == f["wake"]:
            f["came"] = sorted({*f["came"], *here})
        if d != f["bury"]:
            continue
        f["dug"] += len(doing.get(DIGGING, set()) & set(f.get("crew", {}).get("ids", ())))
        here = doing.get(BURYING, set()) & set(crowd(f))
        f["prayer"] = f["prayer"] + 1 if len(here) >= min(BEARERS, max(1, len(crowd(f)))) else 0
        if f["prayer"] >= PRAYER:
            bury(w, f, sorted(here))
        elif t == BURIAL_END:
            f["bury"] = d + 1
            why = "la tumba no estaba lista" if f["dug"] < DIG_WORK else "no llegó gente suficiente para cargar"
            event(w, "cementerio", f"El entierro de {f['uid']} pasa a mañana: {why}", home=f["home"])
    for g in st["graves"]:
        if g.get("visit") != d:
            continue
        here = doing.get(VISITING, set()) & set(g["visitors"])
        g["stay"] = g.get("stay", 0) + bool(here)
        if g["stay"] >= VISIT_STAY and g.get("visited") != d:
            visited(w, g, here)


def bury(w, f, here):
    st = state(w)
    st["funerals"].remove(f)
    st["graves"].append(dict(uid=f["uid"], age=f["age"], home=f["home"], day=f["died"], buried=w["day"], spot=f["spot"],
                             coffin=f["coffin"], present=len(here), flowers=w["day"] + FLOWERS, kin=f["kin"]))
    event(w, "entierro", f"{f['uid']} fue enterrado en el cementerio · {len(here)} acompañantes · ataúd {f['coffin']}",
          home=f["home"], amount=len(here))


# ---- El recuerdo ----


def remember(w):
    """Medianoche: qué familias irán hoy. Sale de cuánto hace que murió y de su apego a la tradición."""
    st = state(w)
    from .clima import date, START, timedelta
    today = date(START, 1, 1) + timedelta(days=w["day"] - 1)
    monday = w["day"] % 7 == 1
    for g in st["graves"]:
        g.pop("visit", None)
        since = w["day"] - g["day"]
        special = (today.month, today.day) == (11, 2) or since > 0 and since % 365 == 0
        if not (monday or special):
            continue
        family = [a for a in w["farmers"] if a["home"] == g["home"] and a.get("age", 30) >= 12]
        going = []
        for a in family:
            chance = max(VISIT_FLOOR, VISIT_START * exp(-since / VISIT_FADE)) * (0.5 + profile(w, a).get("tradition", 0.5))
            if special:
                chance = max(chance, 0.7)
            if stream(w, "tumba", g["uid"], a["id"], w["day"]).random() < chance:
                going.append(a["id"])
        if going:
            g.update(visit=w["day"], visitors=going[:3], stay=0)


def visited(w, g, here):
    g.update(visited=w["day"], flowers=w["day"] + FLOWERS)
    book = w["lab"].get("socialBook", {}).get("people", {})
    for a in w["farmers"]:
        if a["id"] in here:
            p = book.get(a["uid"], {})
            if p.get("loss") == g["uid"] and p.get("mourningUntil", 0) > w["day"]:
                p["mourningUntil"] -= 1  # acompañarse alivia el duelo un día (D)
            event(w, "cementerio", f"C{a['id']} llevó flores a la tumba de {g['uid']}", a["id"], a["home"])


def past(w, history):
    """Una sola vez: quienes murieron antes de existir el cementerio, según el historial."""
    st = state(w)
    if not enabled(w) or st["past"] or not history or not site(w):
        return
    import re
    import sqlite3
    try:
        rows = history.db.execute(
            "SELECT persona, hogar, dia, detalle FROM hitos WHERE tipo='fallecimiento' ORDER BY dia, minuto").fetchall()
    except sqlite3.Error:
        rows = []
    st["past"] = True
    known = {g["uid"] for g in st["graves"]} | {f["uid"] for f in st["funerals"]}
    for uid, home, day, text in rows:
        if uid in known:
            continue
        known.add(uid)
        i = spot(w)
        if i is None:
            st["ossuary"] += 1
            continue
        age = re.search(r"(\d+) años", text or "")
        kin = [a["id"] for a in w["farmers"] if a["home"] == home]
        st["graves"].append(dict(uid=uid, age=int(age[1]) if age else None, home=home, day=day, buried=day, spot=i,
                                 coffin=None, present=None, flowers=0, kin=kin))
    if rows:
        event(w, "cementerio", f"{len(st['graves'])} personas ya fallecidas tienen su tumba en el cementerio")
