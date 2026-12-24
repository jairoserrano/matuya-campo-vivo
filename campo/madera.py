"""La madera del monte se aprovecha (opción `madera`).

Al tumbar monte (selva.py) los árboles quedaban en el suelo y nadie los usaba. Ahora cada lote deja troncos y
ramas según lo tumbado, y esa madera se pudre si nadie la saca. Tiene cuatro usos:

- **Tablas**: un aserradero campesino asierra los troncos y vende las tablas a la ferretería, igual que la
  bloquera vende bloques. Con ellas se reparan las casas.
- **Madera para la propia casa**: el hogar que necesita reparar y no consigue material saca un viaje del monte.
  El aprovechamiento doméstico llega hasta 20 m³ al año y no se puede vender (Decreto 1791 de 1996,
  compilado en el Decreto 1076 de 2015).
  Con lo que tenga guardado, sea madera o bloques, alguien de la casa la arregla por la tarde.
- **Leña**: las ramas y los sobrantes del aserrío alimentan los fogones. Quien no cocina con leña compra gas.
- **Encargos**: ataúdes (cementerio.py) y postes de la red eléctrica (energia.py).

El aserradero no aparece solo. Lo monta alguien que vio la madera tumbada, tiene plata y se anima; compra la
motosierra fuera y pide el permiso para vender, que tarda y puede negarse.

Nadie sabe dónde hay madera si no pasó cerca (sin gran hermano): cada hogar recuerda los lotes que ha visto.

Valores marcados (D): propuesta delegada, funcional mientras el modelador no la revise.
"""

from math import exp, hypot

from .evidence import event, profile, stream
from . import externo

EPS = 1e-9
VOLUME = 40.0  # m³ de troncos útiles que deja un lote tumbado del todo, cerca de 1 ha (D, por verificar)
BRANCHES = 150.0  # kg de ramas para leña por m³ de tronco (D)
ROT = 0.0015  # parte de lo tumbado que se pudre cada día: la mitad en unos 15 meses (D)
SIGHT = 9.0  # distancia a la que se distingue el monte tumbado (D)
BOARD = 80.0  # unidades de material (ferreteria.ITEMS) por m³ de tronco aserrado: 45 % de rendimiento (D)
SCRAP = 290.0  # kg de sobrantes para leña por m³ aserrado (D)
SAW_PER_DAY = 1.0  # m³ de tronco que asierra una persona por jornada con motosierra y marco (D)
STOCK_MAX = 200.0  # deja de aserrar con esta existencia sin vender, como la bloquera (D)
LOAD = 0.4  # m³ que arrastra una bestia o un carro por viaje (D)
LOAD_MINUTES = 45  # trozar y cargar un viaje (D)
HAUL = (390, 780)  # sacar troncos: 06:30–13:00 (D)
SAW_COST = 280.0  # UM por motosierra, marco y herramienta: 3,5 millones COP (D)
PERMIT_COST = 20.0  # UM del trámite ante la corporación ambiental (D)
PERMIT_DAYS = (8, 20)  # días que tarda la respuesta (D)
PERMIT_YES = 0.85  # permisos concedidos (D)
RETRY = 90  # días antes de volver a pedir un permiso negado (D)
WORTH = 15.0  # m³ a la vista que hacen pensar en un aserradero (D)
DARE = 0.5  # ánimo mínimo para invertir (D)
FOUND_DAY = 4  # día de la semana en que se piensa la inversión (D)
OWN_YEAR = 20.0  # m³ al año para uso doméstico, sin venta (norma: Decreto 1791 de 1996)
OWN_LOAD = 0.15  # m³ que carga una persona con carretilla (D)
OWN_SHARE = 0.6  # labrada a mano rinde menos que en el aserradero (D)
OWN_REST = 3  # días entre dos viajes del mismo hogar (D)
OWN_MINUTES = 40  # minutos cortando y cargando (D)
FIX_HOURS = (810, 960)  # arreglar la casa con lo que hay guardado: 13:30–16:00 (D)
FIX_MINUTES = 10  # minutos por unidad de material, como en obras.STEP
NEED = 70.0  # estado de la vivienda por debajo del cual se busca material (D)
COFFIN_UNITS = 22.0  # material de un ataúd: 0,12 m³ de tabla (D)
COFFIN_PRICE = 24.0  # UM de un ataúd hecho en el pueblo: 300.000 COP (D)
POST_UNITS = 30.0  # material de un poste (D)
POST_PRICE = 14.0  # UM por poste vendido a la empresa de energía (D)
FIRE_DAY = 14.0  # kg de leña por vivienda y día (UPME/Corpoguajira 2016, PERS La Guajira, p. 39)
FIRE_TRIP = 49.0  # kg por recogida: dos por semana (misma fuente, p. 39)
FIRE_MINUTES = 30  # minutos recogiendo ramas (D; la fuente da unas 2 horas con el camino)
FIRE_PRICE = 0.012  # UM por kg de leña vendida en el aserradero: 150 COP (D)
FIRE_BUY = 14  # días de leña que se compran de una vez (D)
GAS_PRICE = 6.0  # UM por cilindro: 75.000 COP (D)
GAS_DAYS = 28  # días que rinde un cilindro (D)
GATHER = (960, 1080)  # recoger leña: 16:00–18:00 (D)
CUSTOM = 0.6  # apego a la tradición con que se prefiere el fogón (D)
TIGHT = 40.0  # UM del hogar por debajo de las cuales se ahorra el gas (D)
KEEP_DAYS = 120

KIND = "aserradero"
FELL = "Sacando troncos del monte"
DRAG = "Llevando troncos al aserradero"
OWN = "Sacando madera para la casa"
FIRE = "Recogiendo leña"
FIX = "Arreglando la casa"


def enabled(w):
    flags = w.get("lab", {}).get("flags", {})
    return bool(flags.get("madera") and flags.get("sinMagia"))


def state(w):
    return w.setdefault("madera", dict(known={}, asked={}, days=[], own={}, trips={}))


def note(w, key, amount):
    st = state(w)
    if not st["days"] or st["days"][-1]["day"] != w["day"]:
        st["days"] = [*st["days"][-(KEEP_DAYS - 1):], dict(day=w["day"])]
    row = st["days"][-1]
    row[key] = round(row.get(key, 0.0) + amount, 3)


def lots(w):
    return (w.get("selva") or {}).get("lots", {})


def mills(w):
    plants = w.get("fabricas", {}).get("plants", {})
    return [p for p in plants.values() if p["kind"] == KIND]


# ---- El monte ----


def grow(w):
    """Medianoche: lo tumbado ayer se vuelve troncos y ramas; lo viejo se pudre."""
    from . import selva
    for lot in lots(w).values():
        cut = 1.0 if lot["stage"] != "tala" else min(1.0, lot["work"] / selva.effort(w, lot))
        fresh = cut - lot.get("cut", 0.0)
        if "wood" not in lot:
            # Tumbado antes de existir la opción: ya perdió lo que se pudrió desde entonces.
            days = max(0, w["day"] - lot.get("left", lot.get("since", w["day"])))
            fresh *= exp(-ROT * days)
            lot.update(wood=0.0, branches=0.0)
        lot["wood"] = lot["wood"] * (1 - ROT) + max(0.0, fresh) * VOLUME
        lot["branches"] = lot["branches"] * (1 - ROT) + max(0.0, fresh) * VOLUME * BRANCHES
        lot["cut"] = cut


def look(w):
    """Quien pasa cerca del borde ve la madera y lo cuenta en su casa."""
    st = state(w)
    lying = [(k, l) for k, l in lots(w).items() if l.get("wood", 0) > LOAD or l.get("branches", 0) > FIRE_TRIP]
    if not lying:
        return
    edge = min(max(abs(l["x"]), abs(l["y"])) for _, l in lying) - SIGHT
    for a in w["farmers"]:
        if a.get("absent") or a.get("indoors") or max(abs(a["x"]), abs(a["y"])) < edge:
            continue
        seen = st["known"].setdefault(str(a["home"]), [])
        for k, l in lying:
            if k not in seen and hypot(l["x"] - a["x"], l["y"] - a["y"]) <= SIGHT:
                seen.append(k)


def known(w, home, key="wood", least=LOAD):
    """Lotes que este hogar ha visto y que todavía tienen algo."""
    st, all_lots = state(w), lots(w)
    return [(k, all_lots[k]) for k in st["known"].get(str(home), ())
            if k in all_lots and all_lots[k].get(key, 0.0) >= least and not all_lots[k].get("home")
            or k in all_lots and all_lots[k].get("home") == home and all_lots[k].get(key, 0.0) >= least]


def nearest(w, home, x, y, key="wood", least=LOAD):
    spots = known(w, home, key, least)
    return min(spots, key=lambda kl: (hypot(kl[1]["x"] - x, kl[1]["y"] - y), kl[0])) if spots else None


# ---- El aserradero ----


def invest(w):
    """Una vez por semana: quien vio madera, tiene con qué y se anima pide el permiso."""
    st = state(w)
    plants = w.get("fabricas", {}).get("plants", {})
    busy = {p["owner"] for p in plants.values()} | {r["who"] for r in st["asked"].values() if r["state"] == "trámite"}
    for side in (0, 1):
        if any(p["side"] == side for p in mills(w)):
            continue
        r = st["asked"].get(str(side))
        if r and (r["state"] == "trámite" or w["day"] - r["day"] < RETRY):
            continue
        best = None
        for a in w["farmers"]:
            if a.get("community") != side or a["id"] in busy or a.get("absent") or not 18 <= a.get("age", 30) < 60:
                continue
            if a["cash"] < 1.5 * (SAW_COST + PERMIT_COST):
                continue
            seen = sum(l["wood"] for _, l in known(w, a["home"]))
            if seen < WORTH:
                continue
            p = profile(w, a)
            nerve = 0.6 * p.get("ambition", 0.5) + 0.4 * p.get("temperament", p.get("risk", 0.5))
            if nerve >= DARE and (best is None or nerve > best[0]):
                best = nerve, a, seen
        if best is None:
            continue
        _, a, seen = best
        a["cash"] -= PERMIT_COST
        externo.salida(w, "permiso forestal", PERMIT_COST)
        rng = stream(w, "permiso", a["id"], w["day"])
        st["asked"][str(side)] = dict(who=a["id"], day=w["day"], due=w["day"] + rng.randint(*PERMIT_DAYS), state="trámite")
        event(w, "madera", f"C{a['id']} vio unos {seen:.0f} m³ de madera tumbada y pide permiso para un aserradero",
              a["id"], a["home"], amount=PERMIT_COST)


def answer(w):
    """La corporación responde. Con el permiso se compra la motosierra y se arma el taller."""
    from . import fabricas
    st = state(w)
    people = {a["id"]: a for a in w["farmers"]}
    for side, r in st["asked"].items():
        if r["state"] != "trámite" or w["day"] < r["due"]:
            continue
        a = people.get(r["who"])
        if a is None or stream(w, "corporación", r["who"], r["day"]).random() >= PERMIT_YES:
            r.update(state="negado", day=w["day"])
            event(w, "madera", f"La corporación ambiental negó el permiso a C{r['who']}", r["who"], a["home"] if a else 0)
            continue
        if a["cash"] < SAW_COST:
            r.update(state="sin plata", day=w["day"])
            event(w, "faltante", f"C{a['id']} tiene el permiso pero no la plata para la motosierra", a["id"], a["home"],
                  amount=SAW_COST - a["cash"])
            continue
        a["cash"] -= SAW_COST
        externo.salida(w, "motosierra y herramienta", SAW_COST)
        r["state"] = "concedido"
        p = dict(kind=KIND, side=int(side), owner=a["id"], stock=0.0, made=0.0, sold=0.0, income=0.0, days=0,
                 logs=0.0, scrap=0.0, since=w["day"])
        fabricas.state(w)["plants"][f"{KIND}-{side}"] = p
        fabricas.place(w, p)
        event(w, "madera", f"C{a['id']} montó un aserradero", a["id"], a["home"], amount=SAW_COST)


def saw(w, p, share):
    """Lo llama fabricas.day: de los troncos del patio salen tablas y leña."""
    if p["stock"] >= STOCK_MAX:
        return
    logs = min(p.get("logs", 0.0), SAW_PER_DAY * share)
    if logs <= EPS:
        return
    p["logs"] -= logs
    p["stock"] += logs * BOARD
    p["made"] += logs * BOARD
    p["scrap"] = p.get("scrap", 0.0) + logs * SCRAP
    note(w, "aserrado_m3", logs)
    note(w, "tablas", logs * BOARD)


def carpenter(w, units=COFFIN_UNITS):
    owners = {a["id"] for a in w["farmers"]}
    return next((p for p in mills(w) if p["stock"] >= units and p["owner"] in owners), None) if enabled(w) else None


def sell(w, p, units, price):
    """Encargo al aserradero: baja la existencia y cobra su dueño."""
    owner = next(a for a in w["farmers"] if a["id"] == p["owner"])
    p["stock"] -= units
    p["sold"] += units
    p["income"] += price
    owner["cash"] += price
    owner["earnings"] = owner.get("earnings", 0) + price


def make_coffin(w, p, price):
    sell(w, p, COFFIN_UNITS, price)
    note(w, "ataúdes", 1)


def post(w, company):
    """Poste para la red. Lo paga la empresa de energía del pueblo con su caja."""
    p = carpenter(w, POST_UNITS)
    if p is None or company["cash"] < POST_PRICE:
        return False
    company["cash"] -= POST_PRICE
    sell(w, p, POST_UNITS, POST_PRICE)
    note(w, "postes", 1)
    return True


# ---- El fogón ----


def members(w):
    rows = {}
    for a in w["farmers"]:
        rows.setdefault(a["home"], []).append(a)
    return rows


def kitchen(w):
    """05:00: cada casa gasta su combustible y, si se le acaba, decide con qué seguir."""
    families = members(w)
    st = state(w)
    st["trips"] = {k: v for k, v in st["trips"].items() if v["day"] >= w["day"]}
    for h in w["homes"]:
        team = families.get(h["id"], [])
        if not team:
            continue
        c = h.get("cocina")
        if c is None:
            # Condición inicial declarada: cada casa tiene un cilindro empezado.
            c = h["cocina"] = dict(gas=stream(w, "cilindro", h["id"]).randint(1, GAS_DAYS), kg=0.0, cold=0)
        if c["kg"] >= FIRE_DAY:
            c["kg"] -= FIRE_DAY
            note(w, "leña_kg", FIRE_DAY)
        elif c["gas"] >= 1:
            c["gas"] -= 1
        else:
            c["cold"] += 1
        c["using"] = "leña" if c["kg"] >= FIRE_DAY else "gas" if c["gas"] >= 1 else None
        if c["kg"] < 2 * FIRE_DAY and c["gas"] < 2:
            refill(w, h, c, team)


def refill(w, h, c, team):
    purse = sum(max(0.0, a["cash"]) for a in team)
    fond = sum(profile(w, a).get("tradition", 0.5) for a in team) / len(team) >= CUSTOM
    spots = known(w, h["id"], "branches", FIRE_TRIP)
    mill = next((p for p in mills(w) if p.get("scrap", 0) >= FIRE_DAY * FIRE_BUY), None)
    if fond or purse < TIGHT:
        price = FIRE_DAY * FIRE_BUY * FIRE_PRICE
        owner = mill and next((a for a in w["farmers"] if a["id"] == mill["owner"]), None)
        if owner and purse >= price and owner["home"] != h["id"]:
            spend(team, price, purse)
            owner["cash"] += price
            owner["earnings"] = owner.get("earnings", 0) + price
            mill["scrap"] -= FIRE_DAY * FIRE_BUY
            mill["income"] += price
            c["kg"] += FIRE_DAY * FIRE_BUY
            note(w, "leña_vendida_kg", FIRE_DAY * FIRE_BUY)
            return
        if spots:
            state(w)["trips"][f"leña:{h['id']}"] = dict(day=w["day"], kind="leña", home=h["id"], minutes=0)
            if c["gas"] >= 1 or c["kg"] >= FIRE_DAY:
                return
    if purse >= GAS_PRICE:
        spend(team, GAS_PRICE, purse)
        externo.salida(w, "gas propano", GAS_PRICE)
        c["gas"] += GAS_DAYS
        note(w, "cilindros", 1)
        return
    if spots:
        state(w)["trips"][f"leña:{h['id']}"] = dict(day=w["day"], kind="leña", home=h["id"], minutes=0)
    elif not c["gas"] and c["kg"] < FIRE_DAY and c.get("told", -9) < w["day"] - 6:
        c["told"] = w["day"]
        event(w, "faltante", f"H{h['id']} no tiene con qué cocinar", team[0]["id"], h["id"], amount=GAS_PRICE - purse)


def spend(team, amount, purse):
    for a in team:
        a["cash"] -= amount * max(0.0, a["cash"]) / purse


# ---- Madera para la propia casa ----


def wanting(w):
    """06:00: qué hogares irán hoy por madera. Lo mueve no haber conseguido material para reparar."""
    st = state(w)
    year = (w["day"] - 1) // 365
    families = members(w)
    for h in w["homes"]:
        if h.get("condition", 100) >= NEED or w["day"] - h.get("lackDay", -99) > 14 or not families.get(h["id"]):
            continue
        row = st["own"].setdefault(str(h["id"]), dict(year=year, m3=0.0, last=-99))
        if row["year"] != year:
            row.update(year=year, m3=0.0)
        if row["m3"] + OWN_LOAD > OWN_YEAR or w["day"] - row["last"] < OWN_REST:
            continue
        if h.get("bodega", {}).get("materiales", 0.0) >= OWN_LOAD * BOARD * OWN_SHARE:
            continue  # todavía tiene de la anterior
        if known(w, h["id"], "wood", OWN_LOAD):
            st["trips"][f"casa:{h['id']}"] = dict(day=w["day"], kind="casa", home=h["id"], minutes=0)


def fixing(w, h):
    """La casa que se está cayendo y tiene material guardado."""
    return h.get("condition", 100) < NEED and (h.get("bodega") or {}).get("materiales", 0.0) >= 1


def sawing(w, p, trip):
    """En la mañana también se asierra: con troncos para una jornada, o cuando ya trajo los de hoy."""
    from .fabricas import WORK_FULL, worked
    logs = p.get("logs", 0.0)
    loaded = trip and trip["leg"] == 2
    back = trip and trip["leg"] == 3 and trip["day"] == w["day"]
    return logs > 0 and not loaded and (back or logs >= SAW_PER_DAY) and p["stock"] < STOCK_MAX and worked(w, p) < WORK_FULL


def schedule(w, people):
    if not enabled(w):
        return
    from .faenas import LABEL, assign, free, pick
    t = w["minute"]
    st = state(w)
    if FIX_HOURS[0] <= t < FIX_HOURS[1]:
        # A esa hora trabajan los talleres: su dueño no los deja por arreglar la casa.
        owners = {p["owner"] for p in w.get("fabricas", {}).get("plants", {}).values()}
        for h in w["homes"]:
            if fixing(w, h):
                a = pick(w, h["id"], FIX, owners)
                if a:
                    assign(a, FIX, h["x"], h["y"])
                    a["lastChore"] = FIX
    if HAUL[0] <= t < HAUL[1]:
        for p in mills(w):
            a = people.get(p["owner"])
            if not a or not free(w, a) or "workX" not in p:
                continue
            trip = p.get("haul")
            if trip and trip["day"] != w["day"] and trip["leg"] < 3:
                if trip["leg"] == 2 or lots(w).get(trip["lot"], {}).get("wood", 0.0) > 0:
                    trip["day"] = w["day"]  # el viaje que quedó a medias sigue hoy, con su carga
            if sawing(w, p, trip):
                assign(a, LABEL[KIND], p["workX"], p["workY"])
                continue
            if p.get("logs", 0) >= 3 * SAW_PER_DAY:
                continue
            if not trip or trip["day"] != w["day"]:
                near = nearest(w, a["home"], p["x"], p["y"])
                if near is None:
                    continue
                trip = p["haul"] = dict(day=w["day"], lot=near[0], leg=1, minutes=0, m3=0.0)
            if trip["leg"] == 1:
                l = lots(w)[trip["lot"]]
                assign(a, FELL, l["x"], l["y"])
            elif trip["leg"] == 2:
                assign(a, DRAG, p["workX"], p["workY"])
    # Quien tiene una entrega lista en su taller la lleva antes de salir por leña.
    loaded = {p["owner"] for p in w.get("fabricas", {}).get("plants", {}).values() if p.get("ready", 0) > 0 and t >= GATHER[0]}
    for r in st["trips"].values():
        if r["day"] != w["day"] or r.get("done"):
            continue
        window = HAUL if r["kind"] == "casa" else GATHER
        if not window[0] <= t < window[1]:
            continue
        action = OWN if r["kind"] == "casa" else FIRE
        h = w["homes"][r["home"] - 1]
        if "lot" not in r:
            spot = nearest(w, r["home"], h["x"], h["y"], *(("wood", OWN_LOAD) if r["kind"] == "casa" else ("branches", FIRE_TRIP)))
            if spot is None:
                continue
            r["lot"] = spot[0]
        a = pick(w, r["home"], action, loaded)
        if a:
            l = lots(w)[r["lot"]]
            assign(a, action, l["x"], l["y"])
            a["lastChore"] = action


def observe(w):
    if not enabled(w):
        return
    t, d = w["minute"], w["day"]
    if t == 0:
        grow(w)
        answer(w)
    if t == 300:
        kitchen(w)
    if t == 360:
        wanting(w)
        if d % 7 == FOUND_DAY:
            invest(w)
    if 300 <= t < 1140 and t % 20 == 0:
        look(w)
    if not HAUL[0] <= t < GATHER[1]:
        return
    st = state(w)
    by_owner = {p["owner"]: p for p in mills(w)}
    for a in w["farmers"]:
        action = a.get("action")
        if action not in (FELL, DRAG, OWN, FIRE, FIX) or action != a.get("assignment"):
            continue
        if action == FIX:
            fix(w, a)
            continue
        if action in (FELL, DRAG):
            p = by_owner.get(a["id"])
            trip = p and p.get("haul")
            if not trip:
                continue
            if action == FELL and trip["leg"] == 1:
                trip["minutes"] += 1
                if trip["minutes"] >= LOAD_MINUTES:
                    l = lots(w)[trip["lot"]]
                    trip.update(leg=2, m3=min(LOAD, l["wood"]))
                    l["wood"] -= trip["m3"]
            elif action == DRAG and trip["leg"] == 2:
                p["logs"] = p.get("logs", 0.0) + trip["m3"]
                trip["leg"] = 3
                note(w, "troncos_m3", trip["m3"])
                event(w, "madera", f"C{a['id']} llevó {trip['m3']:.2f} m³ de troncos al aserradero", a["id"], a["home"],
                      amount=trip["m3"])
            continue
        r = st["trips"].get(f"{'casa' if action == OWN else 'leña'}:{a['home']}")
        if not r or r.get("done") or r["day"] != d:
            continue
        r["minutes"] += 1
        h = w["homes"][a["home"] - 1]
        if action == OWN and r["minutes"] >= OWN_MINUTES:
            l = lots(w)[r["lot"]]
            if l["wood"] < OWN_LOAD:
                r["done"] = True  # otra persona se llevó lo que quedaba
                continue
            l["wood"] -= OWN_LOAD
            from . import abasto
            units = OWN_LOAD * BOARD * OWN_SHARE
            abasto.bodega(h)["materiales"] += units
            row = st["own"][str(h["id"])]
            row.update(m3=round(row["m3"] + OWN_LOAD, 3), last=d)
            r["done"] = True
            note(w, "doméstico_m3", OWN_LOAD)
            event(w, "madera", f"C{a['id']} sacó madera para reparar su casa · {units:.0f} unidades", a["id"], h["id"],
                  amount=OWN_LOAD)
        elif action == FIRE and r["minutes"] >= FIRE_MINUTES:
            l = lots(w)[r["lot"]]
            if l["branches"] < FIRE_TRIP:
                r["done"] = True
                continue
            l["branches"] -= FIRE_TRIP
            h["cocina"]["kg"] += FIRE_TRIP
            r["done"] = True
            note(w, "leña_recogida_kg", FIRE_TRIP)


def fix(w, a):
    """Un minuto de arreglo. Cada unidad de material pide diez y repara lo mismo que en una obra."""
    from .ferreteria import POINTS_PER_UNIT
    from .inmuebles import improve
    h = w["homes"][a["home"] - 1]
    if not fixing(w, h):
        return
    h["arreglo"] = h.get("arreglo", 0) + 1
    if h["arreglo"] < FIX_MINUTES:
        return
    h["arreglo"] = 0
    h["bodega"]["materiales"] = round(h["bodega"]["materiales"] - 1, 4)
    improve(h, POINTS_PER_UNIT)
    note(w, "arreglos_unidades", 1)
    if h["bodega"]["materiales"] < 1 and h["condition"] < NEED:
        h["lackDay"] = w["day"]  # se acabó y la casa sigue mal: habrá que buscar más


def summary(w):
    """Para el visor y las pruebas: cuánta madera hay y en qué se fue."""
    if not enabled(w):
        return None
    rows = state(w)["days"][-30:]
    used = {k: round(sum(r.get(k, 0.0) for r in rows), 2) for k in sorted({k for r in rows for k in r} - {"day"})}
    cooks = [h.get("cocina", {}).get("using") for h in w["homes"]]
    return dict(monte=round(sum(l.get("wood", 0.0) for l in lots(w).values()), 1),
                ramas=round(sum(l.get("branches", 0.0) for l in lots(w).values())),
                patio=round(sum(p.get("logs", 0.0) for p in mills(w)), 2),
                tablas=round(sum(p["stock"] for p in mills(w)), 1), aserraderos=len(mills(w)),
                permisos=[dict(r, side=int(k)) for k, r in state(w)["asked"].items()],
                usos=used, leña=cooks.count("leña"), gas=cooks.count("gas"))
