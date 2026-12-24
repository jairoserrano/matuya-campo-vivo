"""Energía de una Zona No Interconectada, con cupo fijo y medidores (opción `energia`).

La luz era una demanda sin origen. Matuya se trata ahora como una ZNI: no hay línea nacional y la energía se
genera en el pueblo.

    camión de ACPM → tanque → planta diésel → postes y líneas → medidor de cada casa
                                                                     ↑
                                    paneles con batería de quien los compra (solo para su casa)

**El cupo.** La norma fija, según el número de usuarios, las horas de servicio y el consumo subsidiado. Con 151 a
300 usuarios son 10 horas al día y 96 kWh al mes por usuario (Resolución MinMinas 40239 de 2022, art. 6). El
pueblo recibe cada día ese cupo y ni un kWh más: si se gasta antes, la planta se apaga.

**El circuito del dinero.** La casa paga su medidor a la empresa del pueblo. Lo que falta para cubrir el costo lo
gira la Nación como subsidio, a veces tarde. Con esa caja la empresa compra el ACPM, le paga a quien opera la planta
y arregla la red. Sin caja no hay combustible, y sin combustible no hay luz.

**Las personas.** Alguien del pueblo camina hasta la planta y la enciende. Si no llega, no hay luz hasta que alguien vaya.

**Los contadores.** Cada cuarto de hora se cumple:

    planta diésel + paneles = casas + servicios públicos + talleres + pérdidas

El agua también lleva contador: caudal que sale del acueducto, metros cúbicos del día y casas servidas.

Límites: los talleres siguen trabajando sin luz, porque son rudimentarios, y el bombeo no cambia qué casas reciben
agua. No se modela el proyecto híbrido comunitario, que con 30 % de energía solar daría más horas (misma norma, art. 7).

Valores marcados (D): propuesta delegada, funcional mientras el modelador no la revise.
"""

from math import hypot, pi, sin

from .evidence import event, profile, stream
from . import externo

EPS = 1e-9
STEP = 15  # minutos entre dos lecturas (D)
# usuarios hasta, horas al día, kWh al mes por usuario (norma: Resolución MinMinas 40239 de 2022, art. 6)
QUOTA = ((50, 6, 50.0), (150, 8, 72.0), (300, 10, 96.0))
EVENING = 1440  # la jornada termina a medianoche (D)
NOON = (720, 960)  # y hay cuatro horas al mediodía, cuando trabajan los talleres (D)
PLANT_KW = 150.0  # kW de la planta (D)
BURN = 0.088  # galones de ACPM por kWh en plantas de 100 a 200 kW (norma: CREG 091 de 2007, art. 24)
LOSS = 0.10  # pérdidas en la red (D, por verificar)
TANK = 900.0  # galones del tanque (D)
FUEL_PRICE = 0.92  # UM por galón puesto en el pueblo: 11.500 COP (D)
FUEL_LOW = 8.0  # días de combustible con que se pide el camión (D)
FUEL_DAYS = (1, 4)  # lo que tarda el camión (D)
# Consumo de una casa con servicio. Con la luz prendida todo el día sumaría unos 190 kWh al mes, como en la Media y
# Baja Guajira: 183 a 194 kWh al mes (UPME/Corpoguajira 2016, PERS La Guajira, p. 48).
FRIDGE = 0.085  # kW medios de una nevera usada (D)
COLD = 1.6  # con pocas horas de luz la nevera trabaja más seguido para recuperar el frío (D)
FAN = 0.065  # kW por ventilador (D)
LIGHT = 0.060  # kW de bombillos encendidos (D)
SCREEN = 0.100  # kW de televisor y equipos (D)
CHORES = 0.200  # kW de licuadora, plancha y lavado cuando hay luz de día (D)
LAMPS = 0.5  # luminarias por casa (D)
LAMP = 0.070  # kW por luminaria (D)
PUMP = 0.25  # kWh por m³ que sube la bomba del acueducto, al mediodía (D)
CLINIC = 0.8  # kW del puesto de salud, con la nevera de vacunas (D)
SHOP = 1.2  # kW de los refrigeradores de la tienda (D)
WORK = dict(molino=4.0, aserradero=0.6, quesera=1.5, trapiche=3.0, bloquera=0.8, compostera=0.0)  # kW trabajando (D)
FAULTS_YEAR = 10.0  # daños de la planta al año con la red en buen estado (D)
FAULT_HOURS = (3, 36)  # lo que tarda el arreglo (D)
STORM = 45.0  # mm en un día que pueden tumbar un poste (D)
STORM_FALL = 0.35  # probabilidad de que caiga (D)
CREW_HOURS = (6, 36)  # lo que tarda cambiar un poste (D)
UPKEEP = 60.0  # estado de la red con que la empresa la repara (D)
UPKEEP_COST = 60.0  # UM de esa reparación (D)
MONTH = 28  # días entre facturas
COST = 0.150  # UM por kWh que cuesta prestar el servicio: 1.875 COP (D, por verificar)
TARIFF = 0.032  # UM por kWh dentro del cupo, estrato 1: 400 COP (D, por verificar)
SUBSIDY_LATE = 0.30  # giros de la Nación que llegan tarde (D)
SUBSIDY_WAIT = (10, 35)  # días de atraso (D)
SUSPEND = 2  # facturas sin pagar que suspenden el servicio (norma: Ley 142 de 1994, art. 140)
RECONNECT = 4.0  # UM por reconectar (D)
WAGE = 4.0  # UM al día para quien opera la planta: un jornal (land.WAGE)
START = 75  # minutos antes de la hora en que se sale para la planta (D)
DARK_DAY = 240  # minutos sin luz en horas de servicio con que el día cuenta como día sin servicio (D)
PANEL_COST = 480.0  # UM de un kit de 1 kW con batería: 6 millones COP (D)
PANEL_KW = 1.0
PANEL_YIELD = 0.80  # rendimiento del sistema (D)
BATTERY = 2.4  # kWh de la batería (D)
PANEL_RESERVE = 3.0  # veces el costo que debe tener la casa para animarse (D)
PANEL_WILL = 0.75  # ánimo mínimo (D)
PANEL_SEEN = 0.10  # ánimo que suma haber visto paneles donde alguien cercano (D)
INSTALL = 24.0  # UM que cobra quien instala, del pueblo (D)
WATER_PERSON = 0.12  # m³ por persona y día (D)
SITE = (26.5, 11.5)  # alrededor de dónde se ubica la planta: el borde oriental del casco (D)
FIRST_FUEL = 450.0  # galones en el tanque al empezar (condición inicial declarada)
FIRST_CASH = 1250.0  # UM en la caja de la empresa al empezar: un mes de operación (condición inicial declarada)
KEEP_DAYS = 60

LIGHTING = "Encendiendo la planta de energía"


def enabled(w):
    return w.get("lab", {}).get("flags", {}).get("energia", False)


def state(w):
    return w.setdefault("energia", dict(now={}, curve=[], days=[], today={}, total={}, fault=None, panels=0, owed=0.0,
                                        fuel=FIRST_FUEL, cash=FIRST_CASH, truck=None, grants=[], on=False,
                                        operators=[], spent=0.0, subsidised=0.0, plant=None))


def meter(h):
    return h.setdefault("luz", dict(kwh=0.0, hoy=0.0, mes=0.0, solar=0.0, sin=0, sinHoy=0, deuda=0.0, atraso=0,
                                    panel=0.0, bat=0.0, corte=False))


def hour(w):
    return w["minute"] / 60


# ---- El cupo ----


def quota(w):
    """Horas de servicio y kWh al mes por usuario según el tamaño de la localidad."""
    n = len(w["homes"])
    for top, hours, kwh in QUOTA:
        if n <= top:
            return hours, kwh
    return 24, 800.0  # más de 300 usuarios: consumo límite de 800 kWh al mes (misma norma, art. 1)


def daily(w):
    """kWh que el pueblo puede generar hoy para vender."""
    return quota(w)[1] * len(w["homes"]) / 30


def service(w):
    """¿Es hora de servicio? El mediodía y la noche, hasta medianoche."""
    hours = quota(w)[0]
    if hours >= 24:
        return True
    noon = min(NOON[1] - NOON[0], hours * 60)
    t = w["minute"]
    return NOON[0] <= t < NOON[0] + noon or EVENING - (hours * 60 - noon) <= t < EVENING


def starts(w):
    hours = quota(w)[0]
    if hours >= 24:
        return (0,)
    noon = min(NOON[1] - NOON[0], hours * 60)
    return NOON[0], EVENING - (hours * 60 - noon)


# ---- La planta ----


def plant(w):
    """Casa de máquinas en el borde del casco. Se ubica una vez, como un taller."""
    st = state(w)
    if st["plant"] and "workX" in st["plant"]:
        return st["plant"]
    if "town" not in w or "fabricas" not in w:
        return None
    p = st["plant"] or dict(plot=None)
    if p.get("deferredUntil", 0) > w["day"]:
        return None
    from . import talleres
    p.update(x=SITE[0], y=SITE[1])
    st["plant"] = p
    talleres.locate(w, p)
    if "workX" not in p:
        return None
    w["townRevision"] = w.get("townRevision", 0) + 1
    event(w, "energía", "La planta de energía del pueblo empieza a llevar contadores")
    return p


def walls(w):
    p = (w.get("energia") or {}).get("plant") if enabled(w) else None
    return ((p["x"], p["y"], p["halfWidth"], p["halfDepth"]),) if p and "workX" in p else ()


def operators(w, people):
    """Titular y suplente: quienes más saben entre los que viven cerca. La empresa les paga."""
    st = state(w)
    p = st["plant"]
    st["operators"] = [i for i in st["operators"] if i in people]
    if len(st["operators"]) == 2 or not p:
        return st["operators"]
    busy = {q["owner"] for q in w.get("fabricas", {}).get("plants", {}).values()} | set(st["operators"])
    pool = [a for a in people.values() if a["id"] not in busy and 18 <= a.get("age", 30) < 65 and not a.get("absent")]

    def rank(a):
        far = hypot(a.get("homeX", a["x"]) - p["x"], a.get("homeY", a["y"]) - p["y"])
        return (far / 20 - 2 * profile(w, a).get("skill", 0.0), a["id"])

    for a in sorted(pool, key=rank)[:2 - len(st["operators"])]:
        st["operators"].append(a["id"])
        event(w, "energía", f"C{a['id']} queda a cargo de la planta de energía", a["id"], a["home"])
    return st["operators"]


def schedule(w, people):
    """Antes de cada turno, quien opera camina hasta la planta. Si no puede, va la otra persona."""
    if not enabled(w):
        return
    p = plant(w)
    st = state(w)
    if not p or st["on"] or st["fault"] or st["fuel"] <= EPS:
        return
    t = w["minute"]
    if not any(s - START <= t < s for s in starts(w)) and not (service(w) and not spent(w)):
        return
    from .faenas import assign
    for i in operators(w, people):
        a = people[i]
        if a.get("absent") or a.get("careDuty") or a.get("contract") or a.get("energy", 90) < 18:
            continue
        if profile(w, a).get("ill", 0) > w["day"]:
            continue
        assign(a, LIGHTING, p["workX"], p["workY"])
        break


def spent(w):
    return state(w)["today"].get("vendido", 0.0) >= daily(w) - EPS


def switch(w):
    """Encender y apagar. La planta para sola al terminar el turno, el cupo o el combustible."""
    st = state(w)
    if st["on"]:
        why = ("daño" if st["fault"] else "sin combustible" if st["fuel"] <= EPS else
               "cupo agotado" if spent(w) else None if service(w) else "fin del turno")
        if why:
            st.update(on=False, why=why)
            if why in ("cupo agotado", "sin combustible"):
                event(w, "energía", f"La planta se apagó: {why}")
        return
    if not service(w) or st["fault"] or st["fuel"] <= EPS or spent(w):
        return
    crew = set(st["operators"])
    here = any(a["id"] in crew and a.get("action") == LIGHTING for a in w["farmers"]) if st["plant"] else True
    if here or w["minute"] and st.get("ready") == w["day"] * 10 + turn(w):
        st.update(on=True, why=None)


def turn(w):
    """0 al mediodía, 1 en la noche."""
    return int(w["minute"] >= NOON[1])


def arrive(w):
    """Quien llega antes de la hora deja la planta lista para el turno que sigue."""
    st = state(w)
    crew = set(st["operators"])
    if any(a["id"] in crew and a.get("action") == LIGHTING for a in w["farmers"]):
        st["ready"] = w["day"] * 10 + turn(w)


# ---- Lo que se consume ----


def crowd(w):
    """Cuántas personas hay dentro de cada casa ahora."""
    inside = {}
    for a in w["farmers"]:
        if a.get("indoors") and not a.get("absent"):
            inside[a["home"]] = inside.get(a["home"], 0) + 1
    for h in w["homes"]:
        n = sum(1 for r in h.get("relatives", ()) if r.get("mapX") is None)
        inside[h["id"]] = inside.get(h["id"], 0) + n
    return inside


def load(w, h, n):
    """kW que pide una casa con `n` personas dentro, si tiene luz."""
    t = hour(w)
    kw = FRIDGE * (COLD if quota(w)[0] < 24 else 1.0)
    if not n:
        return kw
    if t >= 22 or t < 5:
        kw += FAN * min(4, n)
    elif 10 <= t < 17:
        kw += FAN * min(2, n)
    if 18 <= t < 22 or 4.5 <= t < 6:
        kw += LIGHT
    if 18.5 <= t < 22:
        kw += SCREEN + FAN
    if 6 <= t < 9 or 12 <= t < 14:
        kw += CHORES * min(1.0, n / 3)
    return kw


def public(w):
    """kW de alumbrado, acueducto, puesto de salud y tienda mientras hay servicio."""
    t = w["minute"]
    kw = CLINIC + (SHOP if "shop" in w else 0.0)
    if t >= 1080 or t < 345:
        kw += LAMPS * len(w["homes"]) * LAMP
    if NOON[0] <= t < NOON[1]:
        served = sum(len(h.get("members", ())) + len(h.get("relatives", ()))
                     for h in w["homes"] if h.get("waterOK", True) and not h.get("tanked"))
        kw += PUMP * served * WATER_PERSON / ((NOON[1] - NOON[0]) / 60)
    return kw


def shops(w):
    """kW de los talleres en los que alguien trabaja en este momento."""
    from .faenas import LABEL
    at = {a["id"]: a.get("action") for a in w["farmers"]}
    return sum(WORK.get(p["kind"], 0.0) for p in w.get("fabricas", {}).get("plants", {}).values()
               if at.get(p["owner"]) == LABEL.get(p["kind"]))


def sunshine(w):
    """kW que da ahora un panel de 1 kW: la radiación del día repartida en doce horas de sol."""
    t = hour(w)
    if not 6 < t < 18:
        return 0.0
    day = w.get("weather", {}).get("rs", 17.0) / 3.6  # kWh/m² del día (clima.py)
    return PANEL_YIELD * day * pi / 24 * sin(pi * (t - 6) / 12)


# ---- La lectura ----


def add(row, key, value):
    row[key] = row.get(key, 0.0) + value


def read(w):
    """Cada cuarto de hora: potencia de cada parte y energía acumulada en los contadores."""
    st = state(w)
    hours = STEP / 60
    inside = crowd(w)
    sun = sunshine(w)
    row = st["today"]
    limit = 0.0
    if st["on"]:
        # Lo que da la planta, lo que alcanza el combustible y lo que queda del cupo del día.
        limit = min(PLANT_KW * (1 - LOSS), st["fuel"] / BURN * (1 - LOSS) / hours,
                    max(0.0, daily(w) - row.get("vendido", 0.0)) / hours)
    common = min(public(w), limit) if st["on"] else 0.0
    busy = min(shops(w), limit - common) if st["on"] else 0.0
    room = limit - common - busy
    homes = solar = drawn = 0.0
    lit = 0
    count = len(w["homes"]) or 1
    due = service(w)
    shift = w["day"] * 24 + w["minute"] // 60
    # Si no alcanza para todos, el turno de quedarse sin luz va rotando cada hora.
    for h in sorted(w["homes"], key=lambda h: (h["id"] + 37 * shift) % count):
        m = meter(h)
        want = load(w, h, inside.get(h["id"], 0))
        fed = 0.0
        if m["panel"]:
            # El kit atiende su casa: primero el sol, luego la batería, y lo que sobra la carga.
            made = sun * m["panel"]
            fed = min(made, want)
            m["bat"] = min(BATTERY, m["bat"] + (made - fed) * hours)
            if not st["on"] or m["corte"]:
                more = min(want - fed, m["bat"] / hours)
                m["bat"] -= more * hours
                fed += more
        need = want - fed
        on = st["on"] and not m["corte"] and need <= room + EPS and room > EPS
        lamp = on or fed > 0.3 * want
        if on:
            room -= need
            drawn += need
            add(m, "kwh", need * hours)
            add(m, "hoy", need * hours)
            add(m, "mes", need * hours)
        elif due and not lamp:
            m["sinHoy"] += STEP
        m.update(kw=round(fed + (need if on else 0.0), 3), prende=int(lamp))
        homes += fed + (need if on else 0.0)
        solar += fed
        add(m, "solar", fed * hours)
        lit += lamp
    used = drawn + common + busy
    made = used / (1 - LOSS)
    st["fuel"] = max(0.0, st["fuel"] - made * hours * BURN)
    st["now"] = dict(minute=w["minute"], diesel=round(made, 2), solar=round(solar, 2), casas=round(homes, 2),
                     publico=round(common, 2), talleres=round(busy, 2), perdidas=round(made - used, 2),
                     conLuz=lit, sinLuz=count - lit, servicio=due, encendida=st["on"], **water(w))
    st["curve"] = [*st["curve"][-(24 * 60 // STEP - 1):],
                   [w["minute"], round(made, 1), round(solar, 1), round(homes, 1), round(common + busy, 1)]]
    for key, kw in (("diesel", made), ("solar", solar), ("casas", homes), ("publico", common), ("talleres", busy),
                    ("perdidas", made - used)):
        add(row, key, kw * hours)
        add(st["total"], key, kw * hours)
    add(row, "vendido", used * hours)
    add(row, "galones", made * hours * BURN)
    row["pico"] = max(row.get("pico", 0.0), made)
    if st["on"]:
        row["servicio"] = row.get("servicio", 0) + STEP
    elif due and not spent(w):
        row["falla"] = row.get("falla", 0) + STEP
    row["agua"] = row.get("agua", 0.0) + st["now"]["caudal"] * STEP * 60 / 1000


# ---- El agua ----


def water(w):
    """Caudal del acueducto en litros por segundo: se reparte de 05:00 a 21:00, con más uso en la mañana."""
    served = [h for h in w["homes"] if h.get("waterOK", True) and not h.get("tanked")]
    people = sum(len(h.get("members", ())) + len(h.get("relatives", ())) for h in served)
    t = hour(w)
    share = 2.0 if 5 <= t < 9 else 1.4 if 17 <= t < 20 else 0.6 if 9 <= t < 21 else 0.0
    # 4 h × 2,0 + 3 h × 1,4 + 9 h × 0,6 = 17,6 horas equivalentes al día.
    lps = people * WATER_PERSON * 1000 / 3600 * share / 17.6
    r = w.get("rural", {})
    level = 100 * r.get("stored", 0) / r["capacity"] if r.get("capacity") else None
    return dict(caudal=round(lps, 2), conAgua=len(served), embalse=None if level is None else round(level, 1))


# ---- Daños y combustible ----


def faults(w):
    st = state(w)
    now = w["day"] * 1440 + w["minute"]
    f = st["fault"]
    if f and now >= f["until"]:
        st["fault"] = None
        local = False
        if f["kind"] == "poste":
            from . import madera
            local = madera.post(w, st)
        event(w, "energía", f"Quedó arreglado {'el poste caído' if f['kind'] == 'poste' else 'el daño de la planta'}"
              f" después de {(f['until'] - f['since']) / 60:.0f} horas" + (" · poste del aserradero" if local else ""),
              amount=(f["until"] - f["since"]) / 60)
    if w["minute"] % 60 or st["fault"]:
        return
    rng = stream(w, "planta", w["day"], w["minute"])
    condition = w.get("village", {}).get("assets", {}).get("Red eléctrica", {}).get("condition", 100)
    risk = FAULTS_YEAR * (2 - condition / 100) / (365 * max(1, quota(w)[0]))
    if w["minute"] == 960 and w.get("weather", {}).get("rain", 0) >= STORM and rng.random() < STORM_FALL:
        st["fault"] = dict(kind="poste", since=now, until=now + 60 * rng.randint(*CREW_HOURS))
        event(w, "energía", "El aguacero tumbó un poste: el pueblo quedó sin luz")
    elif st["on"] and rng.random() < risk:
        st["fault"] = dict(kind="planta", since=now, until=now + 60 * rng.randint(*FAULT_HOURS))
        event(w, "energía", "Se dañó la planta de energía")


def company(w):
    """Medianoche: la empresa del pueblo recibe giros, paga a quien opera, pide ACPM y cuida la red."""
    from . import via
    st = state(w)
    d = w["day"]
    for g in [g for g in st["grants"] if g["due"] <= d]:
        st["grants"].remove(g)
        st["cash"] += g["amount"]
        externo.entrada(w, "subsidio de energía para la ZNI", g["amount"])
        event(w, "energía", f"Llegó el subsidio de la Nación: {g['amount']:.0f} UM", amount=g["amount"])
    people = {a["id"]: a for a in w["farmers"]}
    if st["operators"] and st["today"].get("servicio"):
        a = people.get(st["operators"][0])
        if a:
            paid = min(WAGE, max(0.0, st["cash"]))
            st["cash"] -= paid
            a["cash"] += paid
            a["earnings"] = a.get("earnings", 0) + paid
            if paid < WAGE - EPS:
                event(w, "faltante", f"Planta de energía · sueldo impago {WAGE - paid:.2f} UM", a["id"], a["home"],
                      amount=WAGE - paid)
    truck = st["truck"]
    if truck and d >= truck["due"] and not via.closed(w):
        st["fuel"] = min(TANK, st["fuel"] + truck["gallons"])
        st["truck"] = None
        event(w, "energía", f"Llegó el camión con {truck['gallons']:.0f} galones de ACPM", amount=truck["gallons"])
    use = daily(w) / (1 - LOSS) * BURN
    if not st["truck"] and st["fuel"] < FUEL_LOW * use:
        gallons = min(TANK - st["fuel"], max(0.0, st["cash"]) / FUEL_PRICE)
        if gallons >= use:
            cost = gallons * FUEL_PRICE
            st["cash"] -= cost
            externo.salida(w, "ACPM para la planta", cost)
            st["truck"] = dict(gallons=round(gallons, 1), due=d + stream(w, "acpm", d).randint(*FUEL_DAYS))
        elif st.get("told", -9) < d - 6:
            st["told"] = d
            event(w, "faltante", f"La empresa de energía no tiene con qué comprar ACPM · quedan {st['fuel']:.0f} galones",
                  amount=use * FUEL_PRICE)
    asset = w.get("village", {}).get("assets", {}).get("Red eléctrica")
    # Repara cuando le sobra después de asegurar una semana de combustible.
    if asset and asset["condition"] < UPKEEP and st["cash"] >= UPKEEP_COST + 7 * use * FUEL_PRICE:
        from . import inmuebles
        st["cash"] -= UPKEEP_COST
        externo.salida(w, "repuestos de la red eléctrica", UPKEEP_COST)
        inmuebles.improve(asset, 100)
        event(w, "energía", "La empresa reparó la red eléctrica", amount=UPKEEP_COST)


# ---- La factura ----


def bills(w):
    """Cada casa tiene su día de corte. Dentro del cupo paga la tarifa subsidiada; lo demás, al costo."""
    st = state(w)
    top = quota(w)[1] * MONTH / 30
    people = {}
    for a in w["farmers"]:
        people.setdefault(a["home"], []).append(a)
    for h in w["homes"]:
        if (w["day"] + h["id"]) % MONTH:
            continue
        m = meter(h)
        inner = min(m["mes"], top)
        value = inner * TARIFF + (m["mes"] - inner) * COST
        st["subsidised"] += inner * (COST - TARIFF)
        m.update(ultima=round(m["mes"], 1), valor=round(value, 3), mes=0.0)
        m["deuda"] = round(m["deuda"] + value, 4)
        add(st["today"], "facturado", value)
        settle(w, h, m, people.get(h["id"], []))
        consider(w, h, m, people.get(h["id"], []))
        m["sin"] = 0
    if w["day"] % MONTH == 0:
        streetlights(w)
        rng = stream(w, "giro", w["day"])
        late = rng.random() < SUBSIDY_LATE
        if st["subsidised"] > EPS:
            st["grants"].append(dict(amount=round(st["subsidised"], 3),
                                     due=w["day"] + (rng.randint(*SUBSIDY_WAIT) if late else 1)))
            st["subsidised"] = 0.0
        if late:
            event(w, "energía", "El subsidio de la Nación para la planta se atrasó")


def settle(w, h, m, team):
    purse = sum(max(0.0, a["cash"]) for a in team)
    owed = m["deuda"] + (RECONNECT if m["corte"] else 0.0)
    if owed <= EPS:
        return
    if purse >= owed:
        for a in team:
            a["cash"] -= owed * max(0.0, a["cash"]) / purse
        state(w)["cash"] += owed
        add(state(w)["today"], "pagado", owed)
        if m["corte"]:
            event(w, "energía", f"H{h['id']} se puso al día y le reconectaron la luz", team[0]["id"], h["id"], amount=owed)
        m.update(deuda=0.0, atraso=0, corte=False)
        return
    m["atraso"] += 1
    event(w, "faltante", f"H{h['id']} no pudo pagar la luz · debe {m['deuda']:.1f} UM", team[0]["id"] if team else 0,
          h["id"], amount=m["deuda"])
    if m["atraso"] >= SUSPEND and not m["corte"]:
        m["corte"] = True
        event(w, "energía", f"La empresa suspendió la luz a H{h['id']} por {m['atraso']} facturas sin pagar", home=h["id"])


def streetlights(w):
    """El alumbrado y los edificios públicos los paga la alcaldía, si tiene con qué."""
    st = state(w)
    st["owed"] = round(st["owed"] + st.pop("bill", 0.0) * COST, 3)
    gov = w.get("society", {}).get("state", {})
    paid = min(st["owed"], max(0.0, gov.get("budget", 0.0)))
    if paid > EPS:
        gov["budget"] -= paid
        st["cash"] += paid
        st["owed"] = round(st["owed"] - paid, 3)
    if st["owed"] > EPS:
        event(w, "faltante", f"La alcaldía debe {st['owed']:.1f} UM de alumbrado y edificios", amount=st["owed"])


# ---- Los paneles ----


def consider(w, h, m, team):
    """El día de la factura la familia piensa en los paneles: por las horas sin luz y por lo que ha visto."""
    adults = [a for a in team if a.get("age", 30) >= 18]
    if m["panel"] or not adults:
        return
    purse = sum(max(0.0, a["cash"]) for a in team)
    if purse < PANEL_RESERVE * PANEL_COST:
        return
    # Lo vivido: las horas del día sin servicio y las fallas del mes.
    lived = min(1.0, (24 - quota(w)[0]) / 24 + m["sin"] / (24 * 60))
    lead = max(adults, key=lambda a: (profile(w, a).get("curiosity", 0.5), -a["id"]))
    p = profile(w, lead)
    book = w["lab"].get("socialBook", {}).get("people", {})
    friends = {u for a in adults for u in book.get(a["uid"], {}).get("links", {})}
    homes = {a["home"] for a in w["farmers"] if a["uid"] in friends}
    seen = any(meter(x)["panel"] for x in w["homes"] if x["id"] in homes)
    will = 0.45 * p.get("curiosity", 0.5) + 0.2 * p.get("ambition", 0.5) + 0.25 * lived + PANEL_SEEN * seen
    if will + stream(w, "panel", h["id"], w["day"]).uniform(-0.05, 0.05) < PANEL_WILL:
        return
    for a in team:
        a["cash"] -= (PANEL_COST + INSTALL) * max(0.0, a["cash"]) / purse
    externo.salida(w, "paneles solares", PANEL_COST)
    hand = max((a for a in w["farmers"] if a["home"] != h["id"] and not a.get("absent") and a.get("age", 30) >= 18),
               key=lambda a: (profile(w, a).get("skill", 0.0), -a["id"]), default=None)
    if hand:
        hand["cash"] += INSTALL
        hand["earnings"] = hand.get("earnings", 0) + INSTALL
    else:
        externo.salida(w, "instalación de paneles", INSTALL)
    m["panel"] = PANEL_KW
    state(w)["panels"] += 1
    event(w, "energía", f"H{h['id']} instaló paneles solares con batería", lead["id"], h["id"], amount=PANEL_COST)


# ---- El día ----


def supply(w, homes, v):
    """Lo llama territorio.start en vez del cupo por turnos: cuenta lo vivido ayer en horas de servicio."""
    for h in homes:
        m = meter(h)
        h["powerOK"] = not m["corte"] and m.get("ayer", 0) < DARK_DAY
    days = state(w)["days"]
    v.update(power=round(days[-1].get("casas", 0.0), 2) if days else 0.0, demand=round(daily(w), 2),
             outages=sum(not h["powerOK"] for h in homes))


def close(w, history=None):
    """Medianoche: se guarda el día y los contadores diarios vuelven a cero."""
    st = state(w)
    row = st["today"]
    if row:
        dark = sum(meter(h)["sinHoy"] >= DARK_DAY for h in w["homes"])
        done = {k: round(x, 3) for k, x in row.items()} | dict(
            day=w["day"] - 1, sinLuz=dark, paneles=st["panels"], tanque=round(st["fuel"], 1), caja=round(st["cash"], 1))
        st["days"] = [*st["days"][-(KEEP_DAYS - 1):], done]
        st["bill"] = st.get("bill", 0.0) + row.get("publico", 0.0)
        if history is not None:
            history.energy(w, done)
    st["today"] = {}
    for h in w["homes"]:
        m = meter(h)
        m["sin"] += m["sinHoy"]
        m.update(ayer=m["sinHoy"], sinHoy=0, hoy=0.0)


def observe(w, history=None):
    if not enabled(w):
        return
    if w["minute"] == 0:
        company(w)
        close(w, history)
        bills(w)
    faults(w)
    arrive(w)
    switch(w)
    if w["minute"] % STEP == 0:
        read(w)
