"""Un gobierno que responde, y una comunidad que no espera (opción `respuesta`).

El acueducto, la luz y las vías llegaron a cero: la alcaldía no tiene presupuesto y nadie reclamaba. Aquí
los problemas vividos en cada casa se vuelven reclamos, y siguen el camino que existe:

1. **Reclamo**: la casa que lleva días sin agua o sin luz, o que depende del banco de alimentos, lo dice.
   Con cinco hogares se convoca asamblea (gobierno.petitions).
2. **Promesa**: si la asamblea aprueba, quien gobierna promete una obra con fecha y costo.
3. **Plata**: si la partida alcanza, se hace. Si no, se convoca un **convite** (cuota y trabajo de los
   vecinos) o se gestiona un proyecto ante la gobernación, que tarda meses y puede negarse.
4. **Obra**: se compran bloques a la bloquera y la gente trabaja en el sitio hasta terminar.
5. **Incumplir**: si pasa la fecha, baja la confianza y los afectados van a protestar a la alcaldía. Con la
   protesta, quien gobierna mueve plata de otras partidas o vuelve a convocar.
6. **Junta**: después de un convite exitoso, los que aportaron pueden seguir pagando una tarifa para el
   mantenimiento. Quien no recibe el servicio deja de pagar.
7. **Carrotanque**: mientras tanto, las casas sin agua pueden pagar un viaje y van a recogerla.

Valores marcados (D): propuesta delegada, funcional mientras el modelador no la revise.
"""

from math import hypot

from .evidence import event, profile, stream
from . import externo

EPS = 1e-9
DRY_DAYS = 3  # días seguidos sin servicio que llevan a reclamar (D)
HUNGRY_DAYS = 7  # días de los últimos 14 recogiendo en el banco que llevan a reclamar (D)
# reclamo -> bien público (territorio.ASSETS), costo en UM (1 UM = 12.500 COP, credito.COP) y trabajo (D)
WORKS = {
    "obras:acueducto": ("Acueducto", 120.0, 2400),
    "obras:luz": ("Red eléctrica", 100.0, 1200),
    "salud:puesto": ("Centro de salud", 80.0, 1200),
    "vías:Vía norte": ("Vía norte", 200.0, 3600),
    "vías:Vía sur": ("Vía sur", 200.0, 3600),
}
PROMISE_DAYS = 45  # plazo que promete quien gobierna (D)
MATERIALS = 0.6  # parte del costo que son materiales; el resto son jornales (D)
CALL_DAYS = 7  # días que se recoge la cuota (D)
ENOUGH = 0.6  # parte del costo con que el convite arranca: lo demás se pone en trabajo (D)
PROJECT_DAYS = (60, 180)  # lo que tarda la gobernación en responder (D)
PROJECT_YES = 0.5  # proyectos aprobados (D)
SHIFT = (480, 660)  # trabajo en la obra: 08:00–11:00 (D)
CREW = 12  # personas que caben en la obra (D)
WAGE_HOUR = 0.5  # jornal (land.WAGE: 4 UM por ocho horas)
FEE = 0.5  # tarifa mensual de la junta por hogar (D)
FEE_DAYS = 28
UPKEEP = 70  # estado por debajo del cual la junta repara (D)
UPKEEP_SHARE = 0.25  # costo del mantenimiento frente a la obra completa (D)
QUIT = 14  # días sin servicio con que un hogar deja de pagar (D)
PROTEST = (600, 660)  # 10:00–11:00 frente a la alcaldía (D)
PROTEST_HOMES = 5  # hogares molestos que hacen una protesta (gobierno.N_PETITION)
HALL = (1.5, 8.0)  # frente de la alcaldía
TANK_HOMES = 5  # pedidos con que viene el carrotanque (D)
TANK_CAPACITY = 40  # hogares que alcanza en un día: dos viajes de 10.000 litros (D)
TANK_PRICE = 1.0  # UM por hogar (D)
TANK_WATER = 5  # días de agua que rinde (D)
TANK_PLACE = (6.5, 6.5)
TANK_OPEN = (480, 720)
KEEP = 40

WORKING = "Trabajando en el convite"
PROTESTING = "Protestando frente a la alcaldía"
FETCH = "Recogiendo agua del carrotanque"


def enabled(w):
    from . import gobierno
    return w.get("lab", {}).get("flags", {}).get("respuesta", False) and gobierno.enabled(w)


def state(w):
    return w.setdefault("respuesta", dict(promises=[], boards={}, next=1, day=0, seen=0, done=[], tank=None,
                                          tankOrders=[], trust={}, marketUntil=0))


def adults(w, home):
    return [a for a in w["farmers"] if a["home"] == home and a.get("age", 30) >= 18]


def tell(w, text, p=None, amount=0.0):
    if p is not None:
        p["log"] = [*p.get("log", [])[-19:], dict(day=w["day"], text=text)]
    event(w, "promesa", text, amount=amount)


# ---- Lo que vive cada casa ----


def morning(w):
    """06:00: cada hogar cuenta sus días sin servicio y reclama."""
    from . import gobierno
    st = state(w)
    g = gobierno.state(w)
    for h in w["homes"]:
        d = h.setdefault("quejas", dict(agua=0, luz=0, hambre=0))
        d["agua"] = 0 if h.get("waterOK", True) else d["agua"] + 1
        d["luz"] = 0 if h.get("powerOK", True) else d["luz"] + 1
        bank = (h.get("food") or {}).get("bank", 0) > EPS
        d["hambre"] = min(14, d["hambre"] + 1) if bank else max(0, d["hambre"] - 1)
        mine = g["grievances"].setdefault(str(h["id"]), {})
        if d["agua"] >= DRY_DAYS:
            mine["obras:acueducto"] = w["day"]
        if d["luz"] >= DRY_DAYS:
            mine["obras:luz"] = w["day"]
        if d["hambre"] >= HUNGRY_DAYS:
            mine["alimentación:comida"] = w["day"]
    gobierno.petitions(w)
    tank_orders(w)
    fees(w)


def tanks(w):
    """Después del reparto de agua de medianoche: la casa que compró agua tiene."""
    if not enabled(w):
        return
    for h in w["homes"]:
        h["tanked"] = h.get("tank", 0) >= w["day"]
        if h["tanked"]:
            h["waterOK"] = True


# ---- Promesas ----


def new_petitions(w):
    """Quien gobierna responde a lo que aprobó una asamblea. Un mismo problema se puede volver a prometer."""
    from . import gobierno
    st = state(w)
    g = gobierno.state(w)
    for p in g["petitions"]:
        if p.get("answered") or not g["mayor"] or p["day"] < (g["termStart"] or 0):
            continue
        p["answered"] = w["day"]
        topic = p["topic"]
        if topic == "alimentación:comida":
            st["marketUntil"] = w["day"] + 90
            tell(w, "La alcaldía abre un día más de mercado cada semana durante tres meses")
            continue
        if topic.startswith("vías:") and topic not in WORKS:
            assets = w.get("village", {}).get("assets", {})
            topic = min(("vías:Vía norte", "vías:Vía sur"), key=lambda k: assets.get(k[5:], {}).get("condition", 100))
        if topic in WORKS and not any(q["topic"] == topic for q in st["promises"]):
            promise(w, topic, p.get("signatures", 0))


def promise(w, topic, homes):
    from . import gobierno
    st = state(w)
    name, cost, work = WORKS[topic]
    p = dict(id=st["next"], topic=topic, asset=name, cost=cost, work=work, done=0.0, day=w["day"],
             due=w["day"] + PROMISE_DAYS, state="prometida", fund=0.0, given={}, mayor=gobierno.state(w)["mayor"],
             broken=False, log=[], until=0)
    st["next"] += 1
    st["promises"].append(p)
    tell(w, f"La alcaldía promete arreglar {name} antes del día {p['due']}", p, cost)
    return p


def treasury(w, item, cost):
    from . import gobierno
    gov = w["society"]["state"]
    if gov.get("enabled") and gobierno.available(w, item, gov["budget"]) >= cost:
        gov["budget"] -= cost
        gobierno.charge(w, item, cost)
        gov["spent"] = gov.get("spent", 0.0) + cost
        return True
    return False


def advance(w):
    """08:00: cada promesa da un paso, si puede."""
    from . import gobierno
    st = state(w)
    new_petitions(w)
    for p in st["promises"][:]:
        item = p["topic"].split(":")[0]
        if p["state"] == "prometida":
            if treasury(w, item, p["cost"]):
                p.update(state="en obra", fund=p["cost"], source="presupuesto")
                materials(w, p)
                tell(w, f"{p['asset']}: la obra empieza con presupuesto", p, p["cost"])
            else:
                p.update(state="convite", until=w["day"] + CALL_DAYS)
                tell(w, f"{p['asset']}: no hay presupuesto; se convoca a un convite", p)
        elif p["state"] == "convite":
            quota(w, p)
            if w["day"] >= p["until"] or p["fund"] >= p["cost"]:
                gather(w, p)
        elif p["state"] == "gestión" and w["day"] >= p["until"]:
            answer(w, p)
        if p["state"] != "en obra" and not p["broken"] and w["day"] > p["due"] or \
                p["state"] == "en obra" and not p["broken"] and w["day"] > p["due"] + PROMISE_DAYS:
            broken(w, p)


def quota(w, p):
    """Cada hogar decide una vez si pone su cuota: según civismo, confianza y si el problema le toca."""
    from . import gobierno
    share = p["cost"] / max(1, len(w["homes"])) * 2
    for h in w["homes"]:
        key = str(h["id"])
        if p["fund"] >= p["cost"]:
            return
        if key in p["given"]:
            continue
        team = adults(w, h["id"])
        if not team:
            continue
        a = max(team, key=lambda a: gobierno.civic(w, a))
        touched = p["topic"] in gobierno.state(w)["grievances"].get(key, {})
        will = 0.5 * gobierno.civic(w, a) + 0.3 * touched + 0.2 * state(w)["trust"].get(key, 0.5)
        if stream(w, "cuota", p["id"], h["id"], w["day"]).random() >= will / CALL_DAYS * 2 or a["cash"] < 4 * share:
            continue
        a["cash"] -= share
        p["fund"] += share
        p["given"][key] = dict(uid=a["uid"], amount=share)


def gather(w, p):
    if p["fund"] >= ENOUGH * p["cost"]:
        p.update(state="en obra", source="convite")
        materials(w, p)
        tell(w, f"{p['asset']}: {len(p['given'])} hogares pusieron {p['fund']:.0f} UM; empieza el convite", p, p["fund"])
        return
    people = {a["uid"]: a for a in w["farmers"]}
    for row in p["given"].values():
        a = people.get(row["uid"])
        if a:
            a["cash"] += row["amount"]
        else:
            w["society"]["state"]["budget"] += row["amount"]
    tell(w, f"{p['asset']}: el convite no reunió lo necesario; se devolvió la cuota", p, p["fund"])
    wait = stream(w, "gobernación", p["id"], w["day"]).randint(*PROJECT_DAYS)
    p.update(fund=0.0, given={}, state="gestión", until=w["day"] + wait)
    tell(w, f"{p['asset']}: la alcaldía presenta un proyecto a la gobernación", p)


def answer(w, p):
    if stream(w, "proyecto", p["id"], w["day"]).random() < PROJECT_YES:
        externo.entrada(w, "proyecto de la gobernación", p["cost"])
        p.update(state="en obra", fund=p["cost"], source="gobernación")
        materials(w, p)
        tell(w, f"{p['asset']}: la gobernación aprobó el proyecto", p, p["cost"])
    else:
        p.update(state="prometida")
        tell(w, f"{p['asset']}: la gobernación negó el proyecto", p)


def materials(w, p, share=MATERIALS):
    """Los materiales se compran en la bloquera o el aserradero del pueblo; lo que falte viene de fuera."""
    from . import abasto, fabricas
    left = min(p["fund"], p["cost"] * share)
    people = {a["id"]: a for a in w["farmers"]}
    for plant in abasto.plants(w, fabricas.MATERIAL):
        owner = people.get(plant["owner"])
        n = min(plant["stock"], left / fabricas.BLOCK_PRICE)
        if not owner or n <= EPS:
            continue
        plant["stock"] -= n
        plant["sold"] += n
        plant["income"] += n * fabricas.BLOCK_PRICE
        owner["cash"] += n * fabricas.BLOCK_PRICE
        p["fund"] -= n * fabricas.BLOCK_PRICE
        left -= n * fabricas.BLOCK_PRICE
    if left > EPS:
        externo.salida(w, "materiales de obra pública", left)
        p["fund"] -= left


def broken(w, p):
    """La fecha pasó. Lo recuerdan los hogares que habían reclamado."""
    from . import gobierno
    p["broken"] = True
    st = state(w)
    for key, topics in gobierno.state(w)["grievances"].items():
        if p["topic"] in topics:
            st["trust"][key] = round(max(0.0, st["trust"].get(key, 0.5) - 0.2), 3)
    town = w["lab"].get("socialBook", {}).get("pueblo", {}).get("people", {}).get(p["mayor"])
    if town:
        town["reputation"] = round(max(0.0, town.get("reputation", 0.5) - 0.1), 4)
    p["protest"] = w["day"] + 1
    tell(w, f"Promesa incumplida: {p['asset']} sigue sin arreglo", p)


def finish(w, p):
    from . import gobierno
    st = state(w)
    st["promises"].remove(p)
    asset = w.get("village", {}).get("assets", {}).get(p["asset"])
    if asset:
        from . import inmuebles
        inmuebles.improve(asset, 100)
    if p["asset"] == "Acueducto":
        for s in w["lab"].get("segments", []):
            s["condition"] = 1
    left = p["fund"]
    if left > EPS:
        w["society"]["state"]["budget"] += left  # lo que sobró queda en la alcaldía
        p["fund"] = 0.0
    if p.get("upkeep"):
        tell(w, f"La junta de {p['asset']} terminó el mantenimiento", p)
    else:
        claims = gobierno.state(w)["grievances"]
        for key in {*p["given"], *(k for k, topics in claims.items() if p["topic"] in topics)}:
            if p["given"].get(key) or not p["broken"]:
                st["trust"][key] = round(min(1.0, st["trust"].get(key, 0.5) + 0.1), 3)
        tell(w, f"{p['asset']} quedó arreglado {w['day'] - p['day']} días después de la promesa", p)
        if p.get("source") == "convite" and p["asset"] not in st["boards"]:
            st["boards"][p["asset"]] = dict(homes=[int(k) for k in p["given"]], fund=0.0, since=w["day"])
            tell(w, f"{len(p['given'])} hogares forman la junta de {p['asset']} y pagarán {FEE} UM al mes")
    st["done"] = [*st["done"][-(KEEP - 1):], {k: p.get(k) for k in ("asset", "topic", "day", "due", "broken", "source")}
                  | dict(end=w["day"])]
    # Resuelto: el mismo problema puede volver a reclamarse más adelante.
    g = gobierno.state(w)
    g["petitions"] = [q for q in g["petitions"] if q["topic"] != p["topic"]]
    for topics in g["grievances"].values():
        topics.pop(p["topic"], None)


# ---- Junta de usuarios ----


def fees(w):
    st = state(w)
    for name, b in st["boards"].items():
        topic = next(k for k, x in WORKS.items() if x[0] == name)
        if (w["day"] - b["since"]) % FEE_DAYS == 0 and w["day"] > b["since"]:
            paid = 0
            for home in b["homes"][:]:
                h = w["homes"][home - 1]
                q = h.get("quejas", {})
                dry = q.get("agua", 0) if name == "Acueducto" else q.get("luz", 0) if name == "Red eléctrica" else 0
                a = max(adults(w, home), key=lambda a: a["cash"], default=None)
                if dry >= QUIT:
                    b["homes"].remove(home)
                elif a and a["cash"] >= FEE:
                    a["cash"] -= FEE
                    b["fund"] += FEE
                    paid += 1
            tell(w, f"La junta de {name} recaudó la tarifa de {paid} hogares", None, paid * FEE)
        asset = w.get("village", {}).get("assets", {}).get(name)
        _, cost, work = WORKS[topic]
        cost, work = cost * UPKEEP_SHARE, work * UPKEEP_SHARE
        if (asset and asset["condition"] < UPKEEP and b["fund"] >= cost
                and not any(p["asset"] == name for p in st["promises"])):
            p = promise(w, topic, 0)
            b["fund"] -= cost
            p.update(state="en obra", fund=cost, cost=cost, work=work, source="junta", upkeep=True)
            materials(w, p)


# ---- Carrotanque ----


def tank_orders(w):
    """La casa seca que puede pagarlo pide agua. El carro viene al día siguiente si hay suficientes pedidos."""
    st = state(w)
    if st["tank"] and st["tank"]["day"] < w["day"]:
        people = {a["uid"]: a for a in w["farmers"]}
        for home, uid in st["tank"]["homes"].items():
            if uid in people:
                people[uid]["cash"] += TANK_PRICE  # nadie fue a recogerla: no se cobra
        st["tank"] = None
    if len(st["tankOrders"]) >= TANK_HOMES:
        paid = {}
        # Primero quien lleva más días sin agua, que es quien llamó antes.
        queue = sorted(st["tankOrders"], key=lambda k: (-w["homes"][k - 1]["quejas"]["agua"], k))
        for home in queue[:TANK_CAPACITY]:
            a = max(adults(w, home), key=lambda a: a["cash"], default=None)
            if a and a["cash"] >= TANK_PRICE:
                a["cash"] -= TANK_PRICE
                paid[str(home)] = a["uid"]
        st["tank"] = dict(day=w["day"], homes=paid, x=TANK_PLACE[0], y=TANK_PLACE[1], served=0)
        event(w, "agua", f"Llega un carrotanque para {len(paid)} hogares", amount=len(paid) * TANK_PRICE)
    st["tankOrders"] = [
        h["id"] for h in w["homes"]
        if h["quejas"]["agua"] >= DRY_DAYS and h.get("tank", 0) <= w["day"]
        and not (st["tank"] and str(h["id"]) in st["tank"]["homes"])
        and any(a["cash"] >= 20 * TANK_PRICE for a in adults(w, h["id"]))
    ]


# ---- Compromisos físicos ----


def site(w, p):
    a = w.get("village", {}).get("assets", {}).get(p["asset"])
    return (a["x"], a["y"]) if a else (0.0, 6.5)


def schedule(w, people):
    if not enabled(w):
        return
    from .faenas import assign, free
    st = state(w)
    t = w["minute"]
    if SHIFT[0] <= t < SHIFT[1] and w["day"] % 7:
        for p in st["promises"]:
            if p["state"] != "en obra":
                continue
            x, y = site(w, p)
            crew = p.setdefault("crew", {})
            if crew.get("day") != w["day"]:
                crew.clear()
                crew.update(day=w["day"], ids=volunteers(w, p, people))
            for i, uid in enumerate(crew["ids"]):
                a = people.get(uid)
                if a and free(w, a):
                    assign(a, WORKING, x + (i % 6 - 2.5) * 0.5, y - 1.0 - 0.5 * (i // 6))
    if PROTEST[0] <= t < PROTEST[1]:
        for p in st["promises"]:
            if p.get("protest") != w["day"]:
                continue
            n = 0
            for a in people.values():
                if a["id"] in angry(w, p) and free(w, a):
                    assign(a, PROTESTING, HALL[0] + (n % 8 - 4) * 0.5, HALL[1] - 0.5 * (n // 8))
                    n += 1
    if st["tank"] and st["tank"]["day"] == w["day"] and TANK_OPEN[0] <= t < TANK_OPEN[1]:
        for home in st["tank"]["homes"]:
            a = next((a for a in people.values() if a["home"] == int(home) and free(w, a)), None)
            if a:
                assign(a, FETCH, *TANK_PLACE)


def volunteers(w, p, people):
    """Van los que pusieron cuota; con presupuesto se contrata a quien tenga menos plata."""
    if p.get("source") == "convite":
        homes = {int(k) for k in p["given"]}
        pool = [a for a in people.values() if a["home"] in homes and 18 <= a.get("age", 30) < 65]
        pool.sort(key=lambda a: stream(w, "convite", p["id"], w["day"], a["id"]).random()
                  - 0.5 * profile(w, a)["solidarity"])
    else:
        pool = sorted((a for a in people.values() if 18 <= a.get("age", 30) < 65), key=lambda a: (a["cash"], a["id"]))
    return [a["id"] for a in pool if not a.get("contract") and not a.get("absent")][:CREW]


def angry(w, p):
    """Quienes reclamaron y ya no confían. Sale una persona por casa."""
    from . import gobierno
    st = state(w)
    out = set()
    for key, topics in gobierno.state(w)["grievances"].items():
        if p["topic"] in topics and st["trust"].get(key, 0.5) < 0.4:
            team = adults(w, int(key))
            if team:
                out.add(max(team, key=lambda a: gobierno.civic(w, a))["id"])
    return out if len(out) >= PROTEST_HOMES else set()


def observe(w):
    if not enabled(w):
        return
    st = state(w)
    t = w["minute"]
    if st["day"] != w["day"] and t >= 360:
        st["day"] = w["day"]
        morning(w)
        advance(w)
    if SHIFT[0] <= t < SHIFT[1]:
        for p in st["promises"][:]:
            if p["state"] != "en obra":
                continue
            ids = set(p.get("crew", {}).get("ids", []))
            for a in w["farmers"]:
                if a["id"] in ids and a.get("action") == WORKING:
                    p["done"] += 1
                    pay = min(p["fund"], WAGE_HOUR / 60)
                    if p.get("source") != "convite" and pay > 0:
                        p["fund"] -= pay
                        a["cash"] += pay
                        a["earnings"] = a.get("earnings", 0) + pay
            if p["done"] >= p["work"]:
                finish(w, p)
    if t == PROTEST[1] - 1:
        for p in st["promises"]:
            if p.get("protest") == w["day"]:
                protest(w, p, sum(a.get("action") == PROTESTING for a in w["farmers"]))
    tank = st["tank"]
    if tank and tank["day"] == w["day"] and TANK_OPEN[0] <= t < TANK_OPEN[1]:
        for a in w["farmers"]:
            if a.get("action") == FETCH and tank["homes"].pop(str(a["home"]), None):
                h = w["homes"][a["home"] - 1]
                h.update(tank=w["day"] + TANK_WATER, waterOK=True, tanked=True)
                externo.salida(w, "carrotanque", TANK_PRICE)
                tank["served"] += 1


def protest(w, p, n):
    """Con gente en la puerta, quien gobierna busca la plata en otras partidas o vuelve a convocar."""
    from . import gobierno
    p["protest"] = None
    if n < PROTEST_HOMES:
        return
    g = gobierno.state(w)
    item = p["topic"].split(":")[0]
    tell(w, f"{n} personas protestan por {p['asset']}", p)
    if p["state"] == "en obra":
        return
    lack = p["cost"] - g["items"][item]
    spare = {k: v for k, v in g["items"].items() if k not in (item, "nómina") and v > 0}
    if 0 < lack <= sum(spare.values()):
        total = sum(spare.values())
        for k, v in spare.items():
            g["items"][k] = round(v - lack * v / total, 6)
        g["items"][item] = round(g["items"][item] + lack, 6)
    if p["state"] == "gestión":
        p["state"] = "prometida"


def extra_market(w):
    return enabled(w) and state(w)["marketUntil"] > w["day"] and w["day"] % 7 == 1
