"""Gobierno local elegido: impuestos, partidas, señales de lugar, peticiones y aprendizaje.

Especificación: docs/03_especificacion_auxilio.md, secciones 8 y 11.4. Filas AX6, AX7, AX8 y AX10.
Las decisiones (postularse, votar, repartir, pagar el predial) las toma cada persona en la
guarda Civic de Live.java. Aquí solo hay registros, reglas institucionales y transporte de
información. Nadie recibe la verdad del mundo: el registro institucional se arma con reportes.
"""

from math import hypot
from .evidence import stream, event

ITEMS = ("salud", "vías", "cuidado", "alimentación", "suelo", "obras", "nómina")
CYCLE = 28  # días entre repartos (sección 8.3)
TERM_DAYS = 365  # período del alcalde (M)
MIN_AGE = 18  # candidatura (D)
N_PETITION = 5  # hogares distintos (D)
WINDOW = 365  # ventana de señales y peticiones (D)
ICA = 0.005  # 5 por mil de ingresos brutos (D)
PREDIAL = 0.008  # 8 por mil del avalúo, anual (D)
ARREARS = 0.01  # interés de mora mensual (D)
SLOT_COST = 1.0  # UM por cita adicional diaria pagada con la partida de salud (D)
STORY_TIE = 0.3  # vínculo mínimo para contar lo ocurrido (C4, D)
ARCHIVE_CYCLES = 6  # w_archive decae a cero en seis ciclos (D)
QUORUM = 12  # quórum vigente de la junta (commons.py)
COURSE_COST = 10.0  # UM por curso, pagados al personal médico que lo dicta (D)
COURSE_SEATS = 10  # cupos por curso (D)
TRAINING = 0.3  # aumento de firstAid por curso (sección 11.3, D)
TRAINING_CAP = 0.8  # tope para no profesionales (sección 11.3, D)
ROADS = {"Vía norte": 14.5, "Vía sur": -14.5}
CONTRACT_ITEM = {
    "Medicina": "salud",
    "Enfermería": "salud",
    "Auxiliar de cuidado": "salud",
    "Obras viales": "vías",
    "Construcción": "obras",
    "Carpintería": "obras",
    "Electricidad": "obras",
    "Mecánica": "obras",
}


def enabled(w):
    return "lab" in w and w["lab"]["flags"].get("gobierno", False)


def state(w):
    return w.setdefault(
        "gobierno",
        dict(
            mayor=None,
            agenda=[],
            termStart=None,
            nextElection=None,
            nextCycle=None,
            cycles=0,
            mayors=[],
            items={k: 0.0 for k in ITEMS},
            allocated={k: 0.0 for k in ITEMS},
            spent={k: 0.0 for k in ITEMS},
            archive=[],
            registry=dict(roads={}, post=dict(calls=0, attended=0, late=0)),
            heard={},
            lived={},
            grievances={},
            petitions=[],
            gross={},
            debts={},
            collected=dict(ica=0.0, predial=0.0, arrears=0.0),
            slots=0,
        ),
    )


# ---- R2 · Transferencias de la Nación con destinación específica (AX14) ----
# Peso de las transferencias en los ingresos totales municipales: 67,51 % (DNP, IDF 2023).
TRANSFER_SHARE = 0.6751
# Ley 1176 de 2007: salud 24,5; agua potable 5,4; propósito general 11,6 (educación 58,5 va al
# departamento en municipios no certificados y queda fuera del presupuesto municipal).
COMPONENTS = dict(salud=24.5, agua=5.4, general=11.6)
FREE_GENERAL = 0.42  # libre destinación de propósito general en categorías 4 a 6 (por verificar)
EARMARK = dict(salud="salud", agua="obras")  # partida que recibe cada componente con destino fijo


def transfers(w):
    return enabled(w) and w["lab"]["flags"].get("transferencias", False)


def assess_year(w, tasks):
    """Base propia liquidada del año (predial sin deudas + ICA liquidado) y giro anual resultante."""
    g = state(w)
    predial = sum(round(appraisal(w, h) * PREDIAL, 2) for h in w["homes"] if head(w, h) is not None)
    base = round(predial + g.get("icaDue", 0.0), 2)
    g["icaDue"] = 0.0
    g["ownBase"] = base
    g["transferYear"] = round(base * TRANSFER_SHARE / (1 - TRANSFER_SHARE), 2)
    event(w, "hacienda", f"Base propia liquidada {base:.2f} UM · transferencias del año {g['transferYear']:.2f} UM")


def giro(w):
    """Doceava del ciclo: entra al presupuesto y queda marcada por destino hasta el reparto."""
    g = state(w)
    if "transferYear" not in g:
        # Bandera encendida a mitad de año: se liquida la base en el primer giro.
        assess_year(w, [])
    amount = round(g.get("transferYear", 0.0) * CYCLE / 365, 2)
    if amount <= 0:
        return
    total = sum(COMPONENTS.values())
    part = {k: round(amount * v / total, 4) for k, v in COMPONENTS.items()}
    incoming = g.setdefault("incoming", dict(salud=0.0, obras=0.0, inversión=0.0))
    incoming["salud"] += part["salud"]
    incoming["obras"] += part["agua"]
    incoming["inversión"] += round(part["general"] * (1 - FREE_GENERAL), 4)
    w["society"]["state"]["budget"] += amount
    g["collected"]["sgp"] = round(g["collected"].get("sgp", 0.0) + amount, 2)
    event(w, "hacienda", f"Transferencias de la Nación · {amount:.2f} UM · salud {part['salud']:.2f} · agua {part['agua']:.2f} · propósito general {part['general']:.2f}")


def earmarks(w, shares):
    """Saldo con destino por partida tras el reparto: lo no gastado conserva su destino."""
    g = state(w)
    held = g.setdefault("earmarked", {k: 0.0 for k in ITEMS})
    for k in ITEMS:
        held[k] = max(0.0, round(held.get(k, 0.0) - g["spent"].get(k, 0.0), 4))
    incoming = g.pop("incoming", {})
    held["salud"] += incoming.get("salud", 0.0)
    held["obras"] += incoming.get("obras", 0.0)
    invest = [(k, s) for k, s in zip(ITEMS, shares) if k != "nómina"]
    weight = sum(s for _, s in invest)
    for k, s in invest:
        n = len(invest)
        held[k] += incoming.get("inversión", 0.0) * (s / weight if weight > 0 else 1 / n)
    budget = max(0.0, w["society"]["state"]["budget"])
    total = sum(held.values())
    if total > budget + 1e-6:
        # El dinero con destino se gastó por fuera de su partida: se registra, no se repone.
        event(w, "hacienda", f"Saldo con destino {total:.2f} UM supera el presupuesto {budget:.2f} UM")
        held.update({k: v * budget / total for k, v in held.items()})
    for k in ITEMS:
        held[k] = round(held[k], 4)
    return held


# ---- Partidas (AX7). Los programas existentes gastan solo de su partida. ----


def can(w, item, amount):
    if not enabled(w):
        return True
    return state(w)["items"][item] + 1e-9 >= amount


def available(w, item, budget):
    return min(budget, state(w)["items"][item]) if enabled(w) else budget


def charge(w, item, amount):
    if enabled(w) and amount:
        g = state(w)
        g["items"][item] = round(g["items"][item] - amount, 6)
        g["spent"][item] = round(g["spent"][item] + amount, 6)


def contract_item(name):
    return CONTRACT_ITEM.get(name, "nómina")


def task_item(task):
    return "vías" if str(task.get("name", "")).startswith("Vía") else "obras"


def slots(w):
    """Citas adicionales del día pagadas por la partida de salud (capacidad 8.4)."""
    if not enabled(w):
        return 0
    g = state(w)
    n = int(g["items"]["salud"] // SLOT_COST) if g["items"]["salud"] > 20 else 0
    n = min(n, 3)
    charge(w, "salud", n * SLOT_COST)
    w["society"]["state"]["budget"] -= n * SLOT_COST
    g["slots"] += n
    return n


# ---- Impuestos (AX10) ----


def gross(w, key, amount):
    """Ingresos brutos de una entidad para el impuesto de industria y comercio."""
    if enabled(w) and amount > 0:
        g = state(w)["gross"]
        g[key] = round(g.get(key, 0) + amount, 4)


def collect_ica(w):
    g = state(w)
    gov = w["society"]["state"]
    book = w["lab"].get("socialBook", {}).get("enterprise", {}).get("firms", {})
    firms = {f"E{f['id']}": f for f in book.values()}
    people = {f"S{a['id']}": a for a in w["farmers"]}
    total = 0.0
    for key, base in sorted(g["gross"].items()):
        due = round(base * ICA, 2)
        if not due:
            continue
        payer = firms.get(key) or people.get(key)
        if payer is None:
            continue
        paid = round(min(due, max(0.0, payer["cash"])), 2)
        payer["cash"] -= paid
        total += paid
        if paid < due:
            g["debts"][key] = round(g["debts"].get(key, 0) + due - paid, 2)
    g["icaDue"] = round(g.get("icaDue", 0.0) + sum(round(b * ICA, 2) for b in g["gross"].values()), 2)
    g["gross"] = {}
    gov["budget"] += total
    g["collected"]["ica"] = round(g["collected"]["ica"] + total, 2)
    event(w, "hacienda", f"Industria y comercio · {total:.2f} UM")


def appraisal(w, h):
    from .vivienda import price

    people = {a["id"]: a for a in w["farmers"]}
    members = {people[i]["uid"] for i in h["members"] if i in people}
    land = sum(
        w.get("land", {}).get("price", 0)
        + int(z.get("fenced", False)) * w.get("land", {}).get("fencePrice", 0)
        for z in w["plots"]
        if z.get("owner") in h["members"]
    )
    house = price(h) / 100 if h.get("deed", {}).get("owner") in members else 0
    return land + house


def head(w, h):
    people = {a["id"]: a for a in w["farmers"]}
    adults = [people[i] for i in h["members"] if i in people and not people[i].get("absent")]
    return max(adults, key=lambda a: (a["cash"], a["uid"]), default=None)


def predial_tasks(w):
    g = state(w)
    tasks = []
    for h in w["homes"]:
        a = head(w, h)
        if a is None:
            continue
        key = f"H{h['id']}"
        due = round(appraisal(w, h) * PREDIAL + g["debts"].get(key, 0), 2)
        if due <= 0:
            continue
        tasks.append(
            dict(
                key=key,
                uid=a["uid"],
                kind="tax",
                due=due,
                cash=round(a["cash"], 2),
                reserve=round(min(a["cash"], 3.0 * (len(h["members"]) + len(h["relatives"]))), 2),
                civic=civic(w, a),
                trust=trust(w, a["uid"]),
                works=works(w, a),
            )
        )
    return tasks


def apply_tax(w, task, result):
    g = state(w)
    a = next(f for f in w["farmers"] if f["uid"] == task["uid"])
    pay = round(max(0.0, min(result.get("pay", 0), task["due"], a["cash"])), 2)
    a["cash"] -= pay
    w["society"]["state"]["budget"] += pay
    g["collected"]["predial"] = round(g["collected"]["predial"] + pay, 2)
    rest = round(task["due"] - pay, 2)
    if rest > 0:
        g["debts"][task["key"]] = rest
    else:
        g["debts"].pop(task["key"], None)
    event(w, "hacienda", f"Predial {task['key']} · pagó {pay:.2f} de {task['due']:.2f} UM", a["id"], a["home"], amount=pay)


def arrears(w):
    g = state(w)
    for k in list(g["debts"]):
        g["debts"][k] = round(g["debts"][k] * (1 + ARREARS), 2)


# ---- Señales de lugar, relatos y peticiones (AX6, C4) ----


def segment(x, y):
    for name, ry in ROADS.items():
        if abs(y - ry) < 1.5:
            return name
    if abs(y - 6.5) < 1.5:
        return "Vía central"
    if max(abs(x), abs(y)) <= 28:
        return "Calles del casco"
    return "Vereda " + ("norte" if y >= 0 else "sur") + ("oriental" if x >= 0 else "occidental")


# R1 (docs/04_realismo_pendiente.md): votan todos los adultos, también los familiares sin oficio.
ELDER_AGE = 75  # D: desde esta edad la distancia a la plaza pesa el doble
ELDER_MOBILITY = 2.0  # D
VEHICLE_RELIEF = 0.5  # D: un vehículo en el hogar reduce el costo a la mitad
WALK_LIMIT_M = 3000  # D: trayecto a pie a la mesa desde el cual el costo es máximo
SCALE_M = 111  # metros por unidad (docs/03, sección 3.1)


def voters(w):
    """Adultos presentes con derecho a voto: agricultores y familiares de 18 años o más."""
    out = [a for a in w["farmers"] if not a.get("absent") and a.get("age", 0) >= MIN_AGE]
    for h in w["homes"]:
        for r in h["relatives"]:
            if r.get("age", 0) < MIN_AGE or r.get("absent") or "uid" not in r:
                continue
            mx = r.get("mapX")
            kin = next((a for a in w["farmers"] if a.get("home") == h["id"]), {})
            out.append(
                dict(
                    uid=r["uid"],
                    age=r["age"],
                    home=h["id"],
                    x=mx if mx is not None else h["x"],
                    y=r.get("mapY") if mx is not None else h["y"],
                    community=kin.get("community"),
                    signals=r.get("signals"),
                    resident=True,
                )
            )
    return out


def mobility(w, a):
    """Costo de llegar a la plaza: distancia, más pesado con la edad, menor con vehículo en casa."""
    cost = hypot(a["x"], a["y"]) / 30
    if a.get("age", 0) >= ELDER_AGE:
        cost *= ELDER_MOBILITY
    if household_vehicle(w, a):
        cost *= VEHICLE_RELIEF
    return round(cost, 3)


def ballot_cost(w, a):
    """Costo de ir a la mesa para quien tiene movilidad reducida: distancia relativa al borde, 0 a 1."""
    if a.get("age", 0) < ELDER_AGE:
        return 0.0  # hay transporte de candidatos el día de elección (supuesto D)
    cost = min(1.0, hypot(a["x"], a["y"]) * SCALE_M / WALK_LIMIT_M)
    if household_vehicle(w, a):
        cost *= VEHICLE_RELIEF
    return round(cost, 3)


def household_vehicle(w, a):
    fleet = w["lab"].get("socialBook", {}).get("mobility", {}).get("fleet", {})
    return any(f.get("home") == a.get("home") and f["uid"] in fleet for f in w["farmers"])


def homes_of(w):
    where = {a["uid"]: a["home"] for a in w["farmers"]}
    where.update({r["uid"]: h["id"] for h in w["homes"] for r in h["relatives"]})
    return where


def accident_closed(w, r, kind):
    """Se llama al cerrar un caso de auxilio. Registra solo lo reportado y siembra relatos."""
    if not enabled(w):
        return
    g = state(w)
    day = w["day"]
    seg = segment(r["x"], r["y"])
    attended = kind == "Atención completada"
    if r.get("reported") or attended:
        roads = g["registry"]["roads"].setdefault(seg, [])
        roads.append([day, r["severity"]])
        post = g["registry"]["post"]
        post["calls"] += 1 if r.get("reported") else 0
        post["attended"] += int(attended)
        post["late"] += int(kind == "Sin atención" and r.get("reported"))
    story = dict(day=day, segment=seg, severity=r["severity"], outcome=kind)
    involved = set(r.get("known", []))
    for u in involved:
        g["lived"].setdefault(u, [])
        g["lived"][u] = [*g["lived"][u][-19:], story]
    links = w["lab"].get("socialBook", {}).get("people", {})
    for u in sorted(involved):
        for v, link in sorted(links.get(u, {}).get("links", {}).items()):
            if v in involved or link.get("strength", 0) < STORY_TIE:
                continue
            g["heard"][v] = [*g["heard"].get(v, [])[-19:], dict(story, via=u)]
    where = homes_of(w)
    topics = [f"vías:{seg}"]
    if kind == "Sin atención" or r.get("medicSince") and r["medicSince"] > 60:
        topics.append("salud:puesto")
    for u in involved:
        home = where.get(u)
        if home is None:
            continue
        for t in topics:
            g["grievances"].setdefault(str(home), {})[t] = day
    petitions(w)


def petitions(w):
    """Peticiones con firmas de N hogares distintos (sección 8.2)."""
    g = state(w)
    day = w["day"]
    counts = {}
    for home, topics in g["grievances"].items():
        for t, d in topics.items():
            if day - d <= WINDOW:
                counts.setdefault(t, set()).add(home)
    term = g["termStart"] or 0
    open_topics = {p["topic"] for p in g["petitions"] if p["day"] >= term}
    open_topics |= {p["topic"] for p in g.setdefault("assemblies", [])}
    if w["lab"]["flags"].get("respuesta"):
        # Una asamblea que no aprobó el tema no se repite antes de dos semanas (D).
        open_topics |= {c["topic"] for c in g.get("decided", []) if c["result"] != "aprobada" and day - c["day"] < 14}
    for t, homes in sorted(counts.items()):
        if len(homes) >= N_PETITION and t not in open_topics:
            # CR-6: la junta convoca una asamblea para el día siguiente; allí se vota.
            g["assemblies"].append(
                dict(topic=t, item=t.split(":")[0], day=day + 1, homes=sorted(homes))
            )
            event(w, "petición", f"{t} · {len(homes)} hogares firmantes · asamblea convocada")


# ---- Información de cada persona (sin gran hermano) ----


def person(w, uid):
    return w["lab"].get("socialBook", {}).get("people", {}).get(uid, {})


# CR-13: civismo propio, desde rasgos de personalidad y experiencia en asambleas (D).
CIVIC_WEIGHTS = dict(duty=0.3, attachment=0.25, solidarity=0.2, tradition=0.15, social=0.1)
CIVIC_APPROVED = 0.05
CIVIC_FAILED = -0.03
CIVIC_EXPERIENCE_CAP = 0.3


def traits(w, a):
    """Rasgos del agricultor; a un familiar se le sortean una vez, con semilla, los que no tiene."""
    if a.get("id") is not None and str(a["id"]) in w["lab"]["people"]:
        return w["lab"]["people"][str(a["id"])]
    rng = stream(w, "civismo", a["uid"])
    drawn = {k: round(rng.uniform(0.08, 0.92), 2) for k in CIVIC_WEIGHTS}
    social = person(w, a["uid"]).get("social")
    if social is not None:
        drawn["social"] = social
    return drawn


def civic(w, a):
    t = traits(w, a)
    base = sum(wt * t.get(k, 0.5) for k, wt in CIVIC_WEIGHTS.items())
    lived = state(w).get("civicExperience", {}).get(a["uid"], 0.0)
    return round(min(1.0, max(0.0, base + lived)), 3)


def civic_experience(w, uids, delta):
    exp = state(w).setdefault("civicExperience", {})
    for u in uids:
        exp[u] = round(max(-CIVIC_EXPERIENCE_CAP, min(CIVIC_EXPERIENCE_CAP, exp.get(u, 0.0) + delta)), 3)


def trust(w, uid):
    """Confianza que el motor BESA ya usa: la reputación en el libro del pueblo."""
    t = w["lab"].get("socialBook", {}).get("pueblo", {}).get("people", {}).get(uid, {})
    return t.get("reputation", 0.5)


def works(w, a):
    """Obras terminadas que la persona pudo ver: activos a menos de 10 unidades de su casa."""
    v = w.get("village", {})
    return min(1, v.get("repairs", 0) / 10) if v else 0


def salience(w, a):
    """Saliencia de cada partida según lo vivido, visto o escuchado por la persona."""
    g = state(w)
    uid = a["uid"]
    day = w["day"]
    recent = lambda rows: [s for s in rows if day - s["day"] <= WINDOW]
    lived = recent(g["lived"].get(uid, []))
    heard = recent(g["heard"].get(uid, []))
    h = w["homes"][a["home"] - 1] if a.get("home") else {}
    people = w["lab"]["people"]
    p = people.get(str(a.get("id")), {})
    s = dict.fromkeys(ITEMS, 0.0)
    s["vías"] = min(1, 0.35 * len(lived) + 0.15 * len(heard))
    s["salud"] = min(
        1,
        0.5 * sum(x["outcome"] == "Sin atención" for x in lived)
        + 0.2 * sum(x["outcome"] == "Sin atención" for x in heard)
        + (0.4 if p.get("ill", 0) > day else 0),
    )
    s["alimentación"] = 1.0 if (h.get("food") or {}).get("missing", 0) > 0 else 0.0
    s["cuidado"] = min(1, a.get("careToday", 0) / 120 + (0.4 if h.get("provided", 0) < h.get("target", 0) else 0))
    s["obras"] = max(0.0, (85 - h.get("condition", 100)) / 85)
    s["nómina"] = 1.0 if w.get("village", {}).get("due", {}).get(uid) else 0.0
    own = [z.get("fertility", 75) for z in w["plots"] if a.get("id") is not None and z.get("owner") == a.get("id")]
    s["suelo"] = max(0.0, (60 - sum(own) / len(own)) / 60) if own else 0.0
    return [round(s[k], 3) for k in ITEMS]


# ---- Indicadores institucionales (registros de los propios programas) ----


def indicators(w):
    g = state(w)
    assets = w.get("village", {}).get("assets", {})
    roads = [assets[k]["condition"] for k in ROADS if k in assets]
    others = [a["condition"] for k, a in assets.items() if k not in ROADS]
    post = g["registry"]["post"]
    homes = w["homes"]
    care = w.get("care", {})
    due = sum(w.get("village", {}).get("due", {}).values()) / 100
    plots = [z.get("fertility", 75) for z in w["plots"]]
    return {
        "salud": post["attended"] / post["calls"] if post["calls"] else 0.5,
        "vías": sum(roads) / len(roads) / 100 if roads else 0.5,
        "cuidado": care.get("minutes", 0) / max(1, care.get("minutes", 0) + care.get("unmet", 0)),
        "alimentación": sum(not (h.get("food") or {}).get("missing", 0) for h in homes) / max(1, len(homes)),
        "suelo": sum(plots) / len(plots) / 100 if plots else 0.5,
        "obras": (sum(others) / len(others) if others else 50) / 100,
        "nómina": 1 / (1 + due / 10),
    }


# ---- Elección (AX8) y reparto (AX7) por intercambio BESA ----


def candidacy_tasks(w):
    g = state(w)
    last = g["mayors"][-1]["uid"] if g["mayors"] else None
    profiles = {}
    from .evidence import profile

    tasks = []
    for a in w["farmers"]:
        if a.get("absent") or a.get("age", 0) < MIN_AGE or a["uid"] == last:
            continue
        p = profile(w, a)
        tasks.append(
            dict(
                key=f"C-{a['uid']}",
                uid=a["uid"],
                kind="candidacy",
                social=p.get("social", 0.5),
                duty=p.get("duty", 0.5),
                salience=salience(w, a),
            )
        )
        profiles[a["uid"]] = p
    return tasks


def vote_tasks(w, candidates):
    g = state(w)
    links = w["lab"].get("socialBook", {}).get("people", {})
    by = {a["uid"]: a for a in w["farmers"]}
    previous = g["mayors"][-1] if g["mayors"] else None
    tasks = []
    for a in voters(w):
        sal = salience(w, a)
        mine = links.get(a["uid"], {}).get("links", {})
        options = []
        for c in candidates:
            tie = mine.get(c["uid"], {}).get("strength", 0) if c["uid"] != a["uid"] else 1
            retro = 0.5
            if previous and (c["uid"] == previous["uid"] or links.get(c["uid"], {}).get("links", {}).get(previous["uid"], {}).get("strength", 0) > 0.6):
                lived = [x for x in g["lived"].get(a["uid"], []) + g["heard"].get(a["uid"], []) if x["day"] >= previous["start"]]
                bad = sum(x["outcome"] == "Sin atención" for x in lived)
                retro = max(0.0, min(1.0, 0.6 - 0.2 * bad))
                if c["uid"] != previous["uid"]:
                    retro = 0.5 + (retro - 0.5) / 2
            options.append(
                dict(
                    uid=c["uid"],
                    tie=round(tie, 3),
                    same=by.get(c["uid"], {}).get("community") == a.get("community"),
                    retro=round(retro, 3),
                    agenda=c["agenda"],
                )
            )
        sig = a.get("signals") or {}
        tasks.append(
            dict(
                key=f"V-{a['uid']}",
                uid=a["uid"],
                kind="vote",
                salience=sal,
                due=ballot_cost(w, a),
                civic=civic(w, a),
                trust=sig.get("trust", trust(w, a["uid"])),
                options=options,
            )
        )
    return tasks


def mayor_mind(w):
    g = state(w)
    p = person(w, g["mayor"]) if g["mayor"] else {}
    return p.setdefault("mayorMind", dict(estimates={k: 0.5 for k in ITEMS}, cycles=0))


def archive_estimate(w):
    """Lo que el archivo público permite inferir: cambio registrado de cada indicador."""
    g = state(w)
    rows = g["archive"][-6:]
    est = {}
    for k in ITEMS:
        deltas = [r["after"][k] - r["before"][k] for r in rows if r["allocated"].get(k, 0) > 0]
        est[k] = max(0.0, min(1.0, 0.5 + 5 * sum(deltas) / len(deltas))) if deltas else 0.5
    return est


def allocate_task(w):
    g = state(w)
    mind = mayor_mind(w)
    uid = g["mayor"]
    a = next(f for f in w["farmers"] if f["uid"] == uid)
    own = salience(w, a)
    heard = [x for x in g["heard"].get(uid, []) if w["day"] - x["day"] <= WINDOW]
    told = [
        min(1, 0.2 * sum(x["outcome"] == "Sin atención" for x in heard)) if k == "salud"
        else min(1, 0.15 * len(heard)) if k == "vías" else 0.0
        for k in ITEMS
    ]
    ind = indicators(w)
    report = [round(1 - ind[k], 3) for k in ITEMS]
    term = g["termStart"] or 0
    pet = [1.0 if any(p["item"] == k and p["day"] >= term for p in g["petitions"]) else 0.0 for k in ITEMS]
    lam = 0.5 * max(0.0, 1 - mind["cycles"] / ARCHIVE_CYCLES)
    arch = archive_estimate(w)
    est = [round((1 - lam) * mind["estimates"][k] + lam * arch[k], 3) for k in ITEMS]
    budget = w["society"]["state"]["budget"]
    due = sum(w.get("village", {}).get("due", {}).values()) / 100
    floor = [0.0] * len(ITEMS)
    floor[ITEMS.index("nómina")] = round(min(0.5, due / budget), 3) if budget > 0 else 0
    return dict(
        key=f"A-{uid}-{w['day']}",
        uid=uid,
        kind="allocate",
        agenda=g["agenda"],
        own=own,
        told=told,
        report=report,
        petitions=pet,
        estimate=est,
        floor=floor,
    )


def apply_allocation(w, shares):
    g = state(w)
    budget = max(0.0, w["society"]["state"]["budget"])
    total = sum(shares)
    if not (0.999 <= total <= 1.001) or min(shares) < 0:
        raise RuntimeError("Reparto inválido del alcalde")
    held = earmarks(w, shares) if transfers(w) else {k: 0.0 for k in ITEMS}
    # El alcalde reparte libremente solo lo que no tiene destino fijo.
    free = max(0.0, budget - sum(held.values()))
    g["items"] = {k: round(held[k] + free * s, 4) for k, s in zip(ITEMS, shares)}
    drift = round(budget - sum(g["items"].values()), 4)
    g["items"]["nómina"] = round(g["items"]["nómina"] + drift, 4)
    g["allocated"] = dict(g["items"])
    g["spent"] = {k: 0.0 for k in ITEMS}
    g["before"] = indicators(w)
    event(
        w,
        "presupuesto",
        "Reparto · " + " · ".join(f"{k} {v:.1f}" for k, v in g["items"].items()),
    )
    roads_capacity(w)


def roads_capacity(w):
    """Con partida de vías, se programa el tramo con más accidentes reportados."""
    g = state(w)
    if g["items"]["vías"] <= 0:
        return
    v = w.get("village")
    if not v or "Obras viales" in v.get("tasks", {}):
        return
    reported = {
        k: sum(1 for d, _ in rows if w["day"] - d <= WINDOW)
        for k, rows in g["registry"]["roads"].items()
        if k in ROADS and k in v.get("assets", {})
    }
    if not reported or max(reported.values()) == 0:
        return
    name = max(sorted(reported), key=reported.get)
    asset = v["assets"][name]
    if asset["condition"] >= 100:
        return
    v["tasks"]["Obras viales"] = dict(name=name, x=asset["x"], y=asset["y"], work=0)
    event(w, "obra", f"Prioridad por accidentes reportados · {name}")


def learn(w):
    """El alcalde compara indicadores con el ciclo anterior (α = 0,2)."""
    g = state(w)
    if not g.get("before") or not g["mayor"]:
        return
    after = indicators(w)
    g["archive"].append(dict(day=w["day"], mayor=g["mayor"], allocated=g["allocated"], spent=g["spent"], before=g["before"], after=after))
    g["archive"] = g["archive"][-60:]
    mind = mayor_mind(w)
    for k in ITEMS:
        if g["allocated"].get(k, 0) <= 0:
            continue
        result = max(0.0, min(1.0, 0.5 + 5 * (after[k] - g["before"][k])))
        mind["estimates"][k] = round(mind["estimates"][k] + 0.2 * (result - mind["estimates"][k]), 4)
    mind["cycles"] += 1


def handover(w, new, results):
    """Sucesión: el saliente puede conversar con el entrante si hay vínculo."""
    g = state(w)
    old = g["mayor"]
    if old:
        g["mayors"][-1]["end"] = w["day"]
    g["mayor"] = new
    g["termStart"] = w["day"]
    g["nextElection"] = w["day"] + TERM_DAYS
    g["mayors"].append(dict(uid=new, start=w["day"], votes=results))
    mind = mayor_mind(w)
    mind.update(estimates={k: 0.5 for k in ITEMS}, cycles=0)
    if old and old != new:
        tie = person(w, new).get("links", {}).get(old, {}).get("strength", 0)
        if tie > 0:
            prev = person(w, old).get("mayorMind", {}).get("estimates", {})
            r = stream(w, "traspaso", old, new, w["day"])
            for k in ITEMS:
                if k in prev and r.random() < tie:
                    mind["estimates"][k] = round((1 - tie) * 0.5 + tie * prev[k], 4)


def exchange(bridge, tasks, w=None):
    if not tasks:
        return []
    for t in tasks:
        t["seed"] = w["lab"]["seed"] if w else 0
    results = bridge.exchange(dict(civic=tasks))
    if [r["key"] for r in results] != [t["key"] for t in tasks]:
        raise RuntimeError("Intercambio cívico incompleto")
    return results


def elect(w, bridge):
    g = state(w)
    runs = exchange(bridge, candidacy_tasks(w), w)
    candidates = [dict(uid=r["uid"], agenda=r["agenda"]) for r in runs if r.get("run")]
    if not candidates:
        event(w, "elección", "Sin candidaturas · continúa el gobierno saliente")
        g["nextElection"] = w["day"] + CYCLE
        return
    votes = exchange(bridge, vote_tasks(w, candidates), w)
    count = {c["uid"]: 0 for c in candidates}
    for v in votes:
        if v.get("vote") in count:
            count[v["vote"]] += 1
    winner = max(sorted(count), key=count.get)
    agenda = next(c["agenda"] for c in candidates if c["uid"] == winner)
    handover(w, winner, count)
    g["agenda"] = agenda
    event(
        w,
        "elección",
        f"Alcalde {winner} · {count[winner]} de {sum(count.values())} votos · "
        f"{len(candidates)} candidaturas · agenda {', '.join(ITEMS[i] for i in agenda)}",
    )


def assembly_tasks(w, a_case):
    item = ITEMS.index(a_case["item"])
    where = homes_of(w)
    tasks = []
    for a in voters(w):
        tasks.append(
            dict(
                key=f"J-{a['uid']}-{a_case['topic']}",
                uid=a["uid"],
                kind="assembly",
                affected=str(where.get(a["uid"])) in a_case["homes"],
                salience=salience(w, a),
                item=item,
                civic=civic(w, a),
                trust=trust(w, a["uid"]),
                due=mobility(w, a),
            )
        )
    return tasks


def assemblies(w, bridge):
    """Asambleas de la junta (sección 8.2): asistir y votar se decide en BESA; quórum 12."""
    g = state(w)
    for case in [c for c in g.get("assemblies", []) if c["day"] <= w["day"]]:
        g["assemblies"].remove(case)
        results = exchange(bridge, assembly_tasks(w, case), w)
        present = [r for r in results if r.get("run")]
        yes = sum(r.get("vote") == "sí" for r in present)
        no = len(present) - yes
        state_ = "sin quórum" if len(present) < QUORUM else "aprobada" if yes > no else "rechazada"
        civic_experience(w, [r["uid"] for r in present], CIVIC_APPROVED if state_ == "aprobada" else CIVIC_FAILED)
        g.setdefault("decided", []).append(dict(case, present=len(present), yes=yes, no=no, result=state_))
        if state_ == "aprobada":
            g["petitions"].append(
                dict(topic=case["topic"], item=case["item"], day=w["day"], signatures=len(case["homes"]))
            )
        event(w, "votación", f"Asamblea {case['topic']} · {len(present)} asistentes · {yes} sí · {no} no · {state_}")


def course_tasks(w):
    from .auxilio import medics

    staff = medics(w)
    tasks = []
    for a in w["farmers"]:
        if a.get("absent") or a.get("age", 0) < MIN_AGE or a["uid"] in staff:
            continue
        from .evidence import profile

        p = profile(w, a)
        tasks.append(
            dict(
                key=f"F-{a['uid']}-{w['day']}",
                uid=a["uid"],
                kind="course",
                salience=salience(w, a),
                item=ITEMS.index("salud"),
                social=p.get("social", 0.5),
                duty=p.get("duty", 0.5),
                due=1.0 if a.get("careDuty") or a.get("assignment") else 0.0,
            )
        )
    return tasks


def course(w, bridge):
    """Capacitación en primeros auxilios pagada con la partida de salud (CR-7)."""
    from .auxilio import book as aid_book, medics

    g = state(w)
    staff = sorted(u for u in medics(w) if any(a["uid"] == u and not a.get("absent") for a in w["farmers"]))
    if g["items"]["salud"] < COURSE_COST or not staff:
        return
    results = exchange(bridge, course_tasks(w), w)
    willing = [r for r in results if r.get("run")]
    if not willing:
        return
    rank = sorted(willing, key=lambda r: stream(w, "cupo", r["uid"], w["day"]).random())[:COURSE_SEATS]
    trained = aid_book(w).setdefault("trained", {})
    for r in rank:
        trained[r["uid"]] = round(min(TRAINING_CAP, trained.get(r["uid"], 0) + TRAINING), 3)
    charge(w, "salud", COURSE_COST)
    w["society"]["state"]["budget"] -= COURSE_COST
    fee = COURSE_COST / len(staff)
    for a in w["farmers"]:
        if a["uid"] in staff:
            a["cash"] += fee
            a["earnings"] = a.get("earnings", 0) + fee
    event(w, "capacitación", f"Primeros auxilios · {len(rank)} de {len(willing)} interesados · {COURSE_COST:.0f} UM")


def cycle(w, bridge):
    """Calendario institucional. Se llama una vez por paso después del paso BESA."""
    if not enabled(w) or not hasattr(bridge, "exchange") or w["minute"] != 840:
        return
    g = state(w)
    if not w["society"]["state"].get("enabled"):
        return
    assemblies(w, bridge)
    day = w["day"]
    if g["nextCycle"] is None:
        g["nextCycle"] = day
        g["nextElection"] = day
    if day < g["nextCycle"] and day < g["nextElection"]:
        return
    if day >= g["nextCycle"] and g["mayor"]:
        learn(w)
        collect_ica(w)
        arrears(w)
    if day >= g["nextElection"]:
        elect(w, bridge)
        tasks = predial_tasks(w)
        if transfers(w):
            assess_year(w, tasks)
        for task, result in zip(tasks, exchange(bridge, tasks, w)):
            apply_tax(w, task, result)
    if g["mayor"] and day >= g["nextCycle"]:
        if transfers(w):
            giro(w)
        result = exchange(bridge, [allocate_task(w)], w)[0]
        apply_allocation(w, result["shares"])
        course(w, bridge)
        g["cycles"] += 1
        g["nextCycle"] = day + CYCLE
