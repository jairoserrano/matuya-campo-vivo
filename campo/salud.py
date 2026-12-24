"""Salud con consecuencias (opción `saludReal`).

Antes la enfermedad era un sorteo diario de dos días de reposo y el puesto no cambiaba nada. Con esta
opción cada enfermedad tiene una causa, un curso y un desenlace:

- **Diarrea** (agua): más probable en la casa sin servicio de agua, menos si hierven el agua.
- **Dengue** (mosquito): depende de las lluvias de las últimas semanas y de que haya enfermos cerca.
- **Desnutrición**: la casa que no cubre su comida gasta sus reservas; enferma primero la persona más frágil.
- **Embarazo**: los controles en el puesto bajan el riesgo del parto.
- **Secuelas** de accidentes graves: la capacidad vuelve antes con controles.

El puesto atiende con quien esté trabajando allí, de uno en uno, por orden de llegada y primero lo grave.
Las dosis se compran afuera con la partida de salud. Si no hay, la familia las encarga con su plata y
llegan al día siguiente. Nadie sabe de una enfermedad ajena que no ve: decide la familia, según lo grave
que la vea y cómo le fue la última vez en el puesto.

Valores marcados (D): propuesta delegada, funcional mientras el modelador no la revise.
"""

from math import hypot

from .evidence import event, profile, stream
from . import externo

EPS = 1e-9
WATER_BASE = 0.0008  # diarrea al día por persona con agua del acueducto (D)
WATER_RISK = 0.004  # aumento sin servicio de agua (D)
BOILED = 0.35  # parte del riesgo que queda si hierven el agua (D)
BOIL_DAYS = 90  # días que dura la costumbre después de aprenderla (D)
CHILD_RISK = 2.5  # veces más riesgo de diarrea en menores de cinco años (D)
DENGUE_BASE = 0.00005  # casos que llegan de fuera, por persona y día (D)
DENGUE_NEAR = 0.004  # contagio diario por enfermo cercano con el mosquito al máximo (D)
DENGUE_REACH = 10.0  # distancia que alcanza el contagio entre casas (D)
RAIN_FULL = 10.0  # mm diarios promedio que llevan el mosquito al máximo (D)
RAIN_MEMORY = 0.93  # memoria de la lluvia: unas dos semanas (D)
IMMUNE = 365  # días sin repetir dengue (D)
NUTRITION_LOSS = 8.0  # puntos que pierde la casa por un día sin comer nada (D)
NUTRITION_GAIN = 2.0  # puntos que recupera al día (D)
HUNGRY = 60.0  # reserva por debajo de la cual alguien enferma (D)
DAYS = dict(diarrea=5, dengue=8, desnutrición=30, secuela=60)  # duración sin complicaciones (D)
FRAIL = 0.2  # gravedad adicional en menores de 5, mayores de 65 y casas mal alimentadas (D)
SEVERE = 0.75  # desde aquí el caso es grave (D)
TREATED = 0.3  # gravedad que baja al recibir el tratamiento (D)
DEATH = 0.04  # muerte diaria de un caso grave sin tratamiento (D)
DEATH_TREATED = 0.004  # con tratamiento (D)
VISIT = 15  # minutos por paciente y por persona que atiende (D)
OPEN = ((420, 720), (840, 1020))  # horario del puesto: el de sus contratos (oficios.assign)
QUEUE = (-16.0, 8.5)  # puerta del puesto (auxilio.POST)
STAFF = ("Atendiendo consulta", "Asistiendo pacientes")  # oficios.JOBS: Medicina y Enfermería
DOSE = 1.5  # UM por tratamiento comprado fuera (D)
STOCK_GOAL = 30  # tratamientos que el puesto intenta tener (D)
KIT_SHARE = 0.5  # parte del fondo de la junta que puede ir a medicinas; el resto es para arreglos (D)
CONTROL_DAYS = 45  # días entre controles de embarazo y de secuelas (D)
BIRTH_RISK = 0.12  # complicación del parto sin controles (D)
CONTROL_CUT = 0.02  # lo que baja cada control, hasta cuatro (D)
BIRTH_DEATH = 0.10  # muerte por complicación sin nadie que atienda; atendida, la décima parte (D)
HEALTH_LOSS = 5.0  # puntos de salud del hogar por día con un caso grave (indices.HEALTH_LOSS)
KEEP_DAYS = 400

WAIT = "En la fila del puesto"
CARE = "En consulta en el puesto"
NAMES = dict(diarrea="diarrea", dengue="dengue", desnutrición="desnutrición", secuela="secuela de accidente",
             control="control de embarazo")


def enabled(w):
    return w.get("lab", {}).get("flags", {}).get("saludReal", False)


def state(w):
    return w.setdefault("saludReal", dict(cases={}, rain=0.0, stock=0, queue=[], visits={}, orders=[], immune={},
                                          days=[], today={}, deaths=[], day=0))


def note(w, key, n=1):
    t = state(w)["today"]
    t[key] = t.get(key, 0) + n


def residents(w):
    """Todas las personas del pueblo: (ficha, hogar, es persona adulta con agente propio)."""
    for a in w["farmers"]:
        if not a.get("absent"):
            yield a, w["homes"][a["home"] - 1], True
    for h in w["homes"]:
        for r in h["relatives"]:
            yield r, h, False


def frail(r, h):
    return r["age"] < 5 or r["age"] > 65 or h.get("nutrition", 100.0) < HUNGRY


# ---- Cada medianoche: contagios y curso ----


def day(w):
    if not enabled(w):
        return
    st = state(w)
    if st["day"] == w["day"]:
        return
    if st["today"]:
        st["days"] = [*st["days"][-(KEEP_DAYS - 1):], dict(day=st["day"], cases=len(st["cases"]), stock=st["stock"],
                                                          **st["today"])]
    st.update(day=w["day"], today={}, queue=[])
    st["rain"] = round(RAIN_MEMORY * st["rain"] + (1 - RAIN_MEMORY) * w["weather"]["rain"], 4)
    for h in w["homes"]:
        f = h.get("food") or {}
        gap = f.get("missing", 0.0) / max(EPS, f.get("need", 0.0)) if f.get("need") else 0.0
        h["nutrition"] = round(max(0.0, min(100.0, h.get("nutrition", 100.0)
                                            + (NUTRITION_GAIN if gap <= .1 else -NUTRITION_LOSS * gap))), 3)
    course(w)
    infect(w)


def infect(w):
    st = state(w)
    mosquito = min(1.0, st["rain"] / RAIN_FULL)
    where = {r["uid"]: h for r, h, _ in residents(w)}
    sick = [where[u] for u, c in st["cases"].items() if c["kind"] == "dengue" and u in where]
    for r, h, _ in list(residents(w)):
        u = r["uid"]
        if u in st["cases"]:
            continue
        g = stream(w, "contagio", w["day"], u)
        water = WATER_BASE + (0 if h.get("waterOK", True) else WATER_RISK)
        if h.get("boils", 0) > w["day"]:
            water *= BOILED
        if r["age"] < 5:
            water *= CHILD_RISK
        if g.random() < water:
            begin(w, r, h, "diarrea", g)
            continue
        near = sum(hypot(s["x"] - h["x"], s["y"] - h["y"]) <= DENGUE_REACH for s in sick)
        if st["immune"].get(u, 0) <= w["day"] and g.random() < mosquito * (DENGUE_BASE + DENGUE_NEAR * near):
            begin(w, r, h, "dengue", g)
            st["immune"][u] = w["day"] + IMMUNE
    for h in w["homes"]:
        if h.get("nutrition", 100.0) >= HUNGRY:
            continue
        people = [r for r, g, _ in residents(w) if g is h and r["uid"] not in st["cases"]]
        if people and not any(c["home"] == h["id"] and c["kind"] == "desnutrición" for c in st["cases"].values()):
            r = min(people, key=lambda r: (0 if r["age"] < 5 else 1 if r["age"] > 65 else 2, r["age"]))
            begin(w, r, h, "desnutrición", stream(w, "hambre", w["day"], r["uid"]))


def begin(w, r, h, kind, g, severity=None):
    level = severity if severity is not None else g.uniform(0.1, 0.75) + (FRAIL if frail(r, h) else 0)
    case = dict(kind=kind, since=w["day"], severity=round(min(1.0, level), 3), treated=0, home=h["id"],
                until=w["day"] + DAYS[kind], tried=0, seen=0)
    state(w)["cases"][r["uid"]] = case
    note(w, kind)
    rest(w, r, case)
    event(w, "enfermedad", f"{r['uid']} · {NAMES[kind]}" + (" grave" if case["severity"] >= SEVERE else ""),
          r.get("id", 0), h["id"], amount=case["severity"])


def rest(w, r, case):
    """Quien se siente mal no trabaja ese día."""
    if r.get("id") and case["severity"] >= 0.35 and case["kind"] != "secuela":
        p = profile(w, r)
        p["ill"] = max(p["ill"], w["day"] + 1)


def course(w):
    st = state(w)
    where = {r["uid"]: (r, h) for r, h, _ in residents(w)}
    worst = {}
    for u, c in list(st["cases"].items()):
        if u not in where:
            if not any(a["uid"] == u for a in w["farmers"]):
                del st["cases"][u]
            continue
        r, h = where[u]
        g = stream(w, "curso", w["day"], u)
        if c["kind"] != "secuela":
            drift = g.uniform(-0.06, 0.08) - (0.1 if c["treated"] else 0)
            c["severity"] = round(max(0.0, min(1.0, c["severity"] + drift)), 3)
        if c["severity"] >= SEVERE and g.random() < (DEATH_TREATED if c["treated"] else DEATH):
            if die(w, r, h, NAMES[c["kind"]]):
                st["cases"].pop(u, None)
                continue
        hungry = c["kind"] == "desnutrición" and h.get("nutrition", 100.0) < HUNGRY
        if (w["day"] >= c["until"] and c["severity"] < SEVERE and not hungry) or c["severity"] <= 0:
            del st["cases"][u]
            note(w, "recovered")
            event(w, "enfermedad", f"{u} se recuperó de {NAMES[c['kind']]}", r.get("id", 0), h["id"])
            continue
        rest(w, r, c)
        worst[h["id"]] = max(worst.get(h["id"], 0.0), c["severity"] if c["kind"] != "secuela" else 0.0)
    for home, level in worst.items():
        h = w["homes"][home - 1]
        if level >= SEVERE and "health" in h:
            h["health"] = max(0.0, h["health"] - HEALTH_LOSS)


def die(w, r, h, cause):
    from . import dynamics, lifecourse
    u = r["uid"]
    if r.get("id"):
        done = dynamics.death(w, r, cause)
    else:
        from .memoria import grief
        grief(w, h, u)
        from . import cementerio
        cementerio.died(w, r, h, cause)
        from . import civil
        civil.died(w, r, h["id"], cause)
        h["relatives"].remove(r)
        w["lab"]["dynamics"]["deaths"] += 1
        lifecourse.milestone(w, r, h["id"], "fallecimiento", f"{u} · {r['age']} años")
        done = True
    if done:
        st = state(w)
        st["deaths"] = [*st["deaths"][-199:], dict(day=w["day"], uid=u, home=h["id"], age=r["age"], cause=cause)]
        note(w, "deaths")
        event(w, "enfermedad", f"{u} murió · {cause}", r.get("id", 0), h["id"])
    return done


def grave(w, home):
    """¿Hay alguien grave en la casa? Lo usa el índice de salud del hogar."""
    return enabled(w) and any(c["home"] == home and c["severity"] >= SEVERE for c in state(w)["cases"].values())


def injured(w, a, attended):
    """Un accidente grave deja una secuela que necesita controles."""
    if not enabled(w) or a["uid"] in state(w)["cases"]:
        return
    h = w["homes"][a["home"] - 1]
    begin(w, a, h, "secuela", None, 0.5)
    state(w)["cases"][a["uid"]]["treated"] = int(attended)
    p = profile(w, a)
    p["injury"] = dict(until=w["day"] + DAYS["secuela"], capacity=0.7 if attended else 0.5)


# ---- La familia decide ir al puesto ----


def mother(w, h):
    if "dueDay" not in h:
        return None
    return next((a for a in w["farmers"] if a["home"] == h["id"] and a.get("sex") == "F"
                 and a["uid"] in h.get("expectedParents", [])), None)


def morning(w):
    """07:00. Cada familia mira a sus enfermos y decide si los lleva."""
    st = state(w)
    st["visits"] = {}
    ages = {r["uid"]: r for r, _, _ in residents(w)}
    for u, c in st["cases"].items():
        r = ages.get(u)
        if r is None or c["kind"] != "secuela" and c["treated"]:
            continue
        if c["kind"] == "secuela" and w["day"] - max(c["since"], c["seen"]) < CONTROL_DAYS / 3:
            continue
        faith = w["homes"][c["home"] - 1].get("postFaith", 0.5)
        chance = 0.9 * c["severity"] + 0.4 * (faith - 0.5) + (0.2 if r["age"] < 5 else 0)
        if stream(w, "consulta", w["day"], u).random() < chance:
            visit(w, u, c["home"], c["kind"], c["severity"])
    for h in w["homes"]:
        m = mother(w, h)
        if m and m["uid"] not in st["visits"] and w["day"] - h.get("controlDay", -999) >= CONTROL_DAYS:
            if stream(w, "control", w["day"], m["uid"]).random() < 0.15 + 0.2 * h.get("postFaith", 0.5):
                visit(w, m["uid"], h["id"], "control", 0.2)


def visit(w, uid, home, kind, severity):
    state(w)["visits"][uid] = dict(home=home, kind=kind, severity=severity, arrived=None, minutes=0, who=None)
    note(w, "sought")


def opened(t):
    return any(a <= t < b for a, b in OPEN)


def schedule(w, people):
    if not enabled(w):
        return
    from .faenas import assign, free
    t = w["minute"]
    if t == 420:
        morning(w)
    if not opened(t):
        return
    by = {a["uid"]: a for a in people.values()}
    for u, v in state(w)["visits"].items():
        a = by.get(u)
        if a is None or v["severity"] >= SEVERE:
            # A un niño, a un mayor o a alguien grave lo acompaña una persona de la casa.
            a = people.get(v["who"])
            if a is None or not free(w, a):
                a = next((x for x in people.values() if x["home"] == v["home"] and x["uid"] != u and free(w, x)), None)
                if a is None:
                    a = by.get(u)
        if a is None or a.get("absent") or a.get("assignment") not in ("", "Reposo", None):
            continue
        if any(a.get(k) for k in ("careDuty", "houseTask")) or a.get("energy", 90) < 18:
            continue
        v["who"] = a["id"]
        n = state(w)["queue"].index(u) if u in state(w)["queue"] else 0
        assign(a, CARE if v["minutes"] else WAIT, QUEUE[0] + min(n, 8) * 0.5, QUEUE[1] - 0.5 * (n > 0))


def staff(w):
    """Quien está atendiendo ahora mismo en el puesto."""
    return [a for a in w["farmers"] if a.get("action") in STAFF and ("x" not in a or hypot(a["x"] + 16, a["y"] - 8) <= 3)]


def observe(w):
    if not enabled(w):
        return
    t = w["minute"]
    if t == 360:
        supply(w)
    if t == 1020:
        close(w)
    if not opened(t):
        return
    st = state(w)
    by = {a["id"]: a for a in w["farmers"]}
    for u, v in st["visits"].items():
        a = by.get(v["who"])
        if v["arrived"] is None and a and a.get("action") in (WAIT, CARE):
            v["arrived"] = w["tick"]
            st["queue"].append(u)
    crew = staff(w)
    if not crew or not st["queue"]:
        return
    from .territorio import service
    # Con el puesto en mal estado se atiende más despacio, pero se atiende.
    pace = max(0.4, min(1.0, service(w, "Centro de salud") / 75))
    st["queue"].sort(key=lambda u: (-(st["visits"][u]["minutes"] > 0), -(st["visits"][u]["severity"] >= SEVERE),
                                    st["visits"][u]["arrived"]))
    for u in st["queue"][:len(crew)]:
        v = st["visits"][u]
        a = by.get(v["who"])
        if not a or a.get("action") not in (WAIT, CARE):
            continue
        v["minutes"] += pace
        if v["minutes"] >= VISIT:
            attend(w, u, v, a, crew[0])
    st["queue"] = [u for u in st["queue"] if u in st["visits"]]


def attend(w, u, v, a, medic):
    st = state(w)
    h = w["homes"][v["home"] - 1]
    del st["visits"][u]
    note(w, "attended")
    note(w, "waited", w["tick"] - v["arrived"])
    c = st["cases"].get(u)
    if v["kind"] == "control":
        h.update(controls=h.get("controls", 0) + 1, controlDay=w["day"])
        text = "control de embarazo"
    elif c and c["kind"] == "secuela":
        c.update(seen=w["day"], until=c["until"] - 10)
        p = profile(w, a) if a["uid"] == u else {}
        if p.get("injury"):
            p["injury"]["capacity"] = round(min(1.0, p["injury"]["capacity"] + 0.15), 3)
        text = "control de secuela"
    elif c:
        c["seen"] = w["day"]
        if c["kind"] == "diarrea":
            h["boils"] = w["day"] + BOIL_DAYS  # le explican por qué hay que hervir el agua
        if st["stock"] >= 1:
            st["stock"] -= 1
            treat(w, u)
            text = "recibió tratamiento"
        elif kit_dose(w, u, v["home"]):
            text = "recibió tratamiento del botiquín de la junta"
        else:
            text = prescribe(w, u, v["home"])
    else:
        text = "consulta"
    good = text not in ("sin tratamiento",)
    h["postFaith"] = round(max(0.0, min(1.0, h.get("postFaith", 0.5) + (0.1 if good else -0.1))), 3)
    event(w, "consulta", f"{u} · {NAMES.get(v['kind'], v['kind'])} · {text}", a["id"], h["id"], peer=medic["id"])


def treat(w, u):
    c = state(w)["cases"].get(u)
    if c:
        c.update(treated=w["day"], severity=round(max(0.05, c["severity"] - TREATED), 3))
        note(w, "treated")


def prescribe(w, u, home):
    """Sin dosis en el puesto la familia la encarga afuera y la paga."""
    from .trading import pay, wallet
    family = [a for a in w["farmers"] if a["home"] == home]
    b = board(w)
    if b and home in b["homes"]:
        b["told"] = b.get("told", 0) + 1  # la familia lo cuenta en la junta: así se entera de que faltan dosis
    if wallet(family) < DOSE:
        event(w, "faltante", f"{u} sin tratamiento: no hay en el puesto ni con qué comprarlo", home=home, amount=1)
        return "sin tratamiento"
    pay(family, DOSE)
    externo.salida(w, "medicinas", DOSE)
    state(w)["orders"].append(dict(uid=u, day=w["day"]))
    note(w, "prescribed")
    return "la familia encargó la medicina"


def board(w):
    """La junta que quedó del convite del puesto, si la hay."""
    from . import respuesta
    return respuesta.state(w)["boards"].get("Centro de salud") if respuesta.enabled(w) else None


def kit_dose(w, u, home):
    """Botiquín de la junta: se paga la dosis y el fondo se recupera. A un hogar de la junta sin plata se le da."""
    from .trading import pay, wallet
    st, b = state(w), board(w)
    if not b or st.get("kit", 0) < 1:
        return False
    family = [a for a in w["farmers"] if a["home"] == home]
    if wallet(family) >= DOSE:
        pay(family, DOSE)
        b["fund"] += DOSE
    elif home not in b["homes"]:
        return False
    st["kit"] -= 1
    treat(w, u)
    note(w, "kit")
    return True


def restock_kit(w):
    """La junta compra tantas dosis como veces le contaron que faltaron, hasta donde alcance su fondo."""
    st, b = state(w), board(w)
    if not b or st["stock"] >= 1:
        return
    n = min(b.get("told", 0), int(b["fund"] * KIT_SHARE / DOSE))
    if n > 0:
        b["fund"] -= n * DOSE
        b["told"] -= n
        externo.salida(w, "medicinas", n * DOSE)
        st["kit"] = st.get("kit", 0) + n
        event(w, "salud", f"La junta del puesto compró {n} tratamientos para el botiquín", amount=n * DOSE)


def supply(w):
    """06:00: llegan los encargos de ayer y el puesto repone con la partida de salud."""
    st = state(w)
    for o in [o for o in st["orders"] if o["day"] < w["day"]]:
        treat(w, o["uid"])
        st["orders"].remove(o)
    buy_public(w)
    restock_kit(w)


def buy_public(w):
    from . import gobierno
    st = state(w)
    gov = w["society"]["state"]
    n = STOCK_GOAL - int(st["stock"])
    if n <= 0 or not gov.get("enabled"):
        return
    n = min(n, int(gobierno.available(w, "salud", gov["budget"]) / DOSE))
    if n > 0:
        gov["budget"] -= n * DOSE
        gobierno.charge(w, "salud", n * DOSE)
        externo.salida(w, "medicinas", n * DOSE)
        st["stock"] += n
        event(w, "salud", f"El puesto compró {n} tratamientos", amount=n * DOSE)


def close(w):
    """17:00: quien esperó y no fue atendido se devuelve y confía menos; eso también es un reclamo."""
    st = state(w)
    for u, v in st["visits"].items():
        if v["arrived"] is None:
            continue
        h = w["homes"][v["home"] - 1]
        h["postFaith"] = round(max(0.0, h.get("postFaith", 0.5) - 0.15), 3)
        note(w, "unattended")
        event(w, "consulta", f"{u} esperó en el puesto y no lo atendieron", v["who"] or 0, h["id"])
        from . import gobierno
        if gobierno.enabled(w):
            gobierno.state(w)["grievances"].setdefault(str(h["id"]), {})["salud:puesto"] = w["day"]
    st["visits"] = {}
    st["queue"] = []


# ---- El parto ----


def birth(w, h):
    """Devuelve True si el bebé nace vivo. La madre también puede morir."""
    if not enabled(w):
        return True
    m = mother(w, h)
    controls = min(4, h.pop("controls", 0))
    h.pop("controlDay", None)
    if m is None:
        return True
    g = stream(w, "parto", w["day"], h["id"])
    risk = BIRTH_RISK - CONTROL_CUT * controls + (0.05 if m["age"] >= 35 else 0) + (0.05 if frail(m, h) else 0)
    if g.random() >= risk:
        return True
    contracts = w.get("village", {}).get("contracts", {})
    helped = any(j in contracts for j in ("Medicina", "Enfermería"))
    p = BIRTH_DEATH * (0.1 if helped else 1)
    event(w, "enfermedad", f"Parto con complicaciones de C{m['id']}" + ("" if helped else " sin personal de salud"),
          m["id"], h["id"])
    note(w, "hardBirths")
    profile(w, m)["ill"] = w["day"] + 10
    alive = g.random() >= 2 * p
    if not alive:
        event(w, "enfermedad", f"Murió al nacer el bebé de C{m['id']}", m["id"], h["id"])
        note(w, "deaths")
    if g.random() < p:
        die(w, m, h, "complicación del parto")
    return alive
