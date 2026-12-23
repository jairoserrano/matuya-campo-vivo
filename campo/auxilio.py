"""Auxilio ante accidentes sin despacho omnisciente.

Especificación: docs/03_especificacion_auxilio.md. Filas AX1-AX5 y AX9 de traceability_matrix.yaml.
El entorno solo transporta percepción (vista y oído) y mensajes (teléfono, en persona).
Cada persona decide en su guarda BESA (Live.java: React, Domestic y Ring).
"""

from math import hypot
from .evidence import stream, event
from . import bonds
from .emergencia import remember

# AX1 · Escala y percepción (sección 11.1). M: decidido por el modelador. D: por delegación.
SCALE = 111  # metros por unidad del mapa (M)
R_NOTICE = 100 / SCALE  # notar una caída de día (D)
R_IDENTIFY = 20 / SCALE  # reconocer a la persona (D)
R_SHOUT = 60 / SCALE  # alcance de un grito al aire libre (D)
INDOOR_SHOUT = 0.5  # atenuación bajo techo (D)
MISJUDGE = 0.2  # error de valoración a distancia (D)
# Límite de implementación: la red de rutas tiene celdas de media unidad (Paths.java).
R_CONTACT = 0.5
# Si el herido quedó en una celda sin acceso (parcela cercada), se atiende desde la celda
# accesible más cercana, a lo sumo media parcela de distancia.
ACCESS = 2.0
SLEEP = ("Durmiendo", "Siesta")

# AX2 · Gravedad (sección 11.2, D)
LEVELS = ("leve", "moderado", "grave")
P_SEVERITY = (0.75, 0.20, 0.05)
# Accidentes de trabajo y naturaleza (campo/peligros.py), propuesta por delegación (D).
CAUSE_SEVERITY = {
    "caída de árbol": (0.45, 0.35, 0.20),
    "mordedura de serpiente": (0.50, 0.35, 0.15),
    "machetazo": (0.70, 0.25, 0.05),
    "patada de vaca": (0.80, 0.18, 0.02),
    "atrapamiento en el molino": (0.60, 0.30, 0.10),
}
EFFECTS = {"leve": (5, 8), "moderado": (15, 15), "grave": (30, 25)}  # energía, estrés
DEADLINE = {"leve": 15, "moderado": 120, "grave": 180}  # minutos
MEDIC_MINUTES = {"leve": 5, "moderado": 5, "grave": 15}
FIRST_AID_MINUTES = 5
ATTENDED_ILL = {"moderado": 1, "grave": 7}  # días de enfermedad tras la atención (CR-2, D)
STABILIZE_SKILL = 0.3
P_UNCONSCIOUS = 0.3
REPUTATION = 0.02  # C2 (D)
MEMORY_DAYS = 90  # C5: días que se recuerda un lugar de accidente (D)
AVOID_RADIUS = 1.5  # C5: unidades alrededor del lugar que se prefieren evitar (D)

# AX9 · Comunicación (sección 11.1, D; "no todos tienen teléfono por ahora", M)
PHONE_ADULT = 0.6
PHONE_TEEN = 0.3
COVERAGE = {"urbano": 0.95, "disperso": 0.6}
MEDICAL = ("Medicina", "Enfermería", "Auxiliar de cuidado")
POST = (-16, 8.5)  # puerta del puesto de salud
POST_RADIUS = 1.5  # personal presente que contesta el teléfono del puesto
CALL_AGAIN = 5  # minutos antes de insistir con quien no contestó; mientras tanto prueba con otros (D)
POST_AGAIN = 30  # minutos antes de volver al puesto si lo encontró sin nadie (D)


def enabled(w):
    return w["lab"]["flags"].get("auxilio", False)


def book(w):
    return w.setdefault(
        "auxilio",
        dict(
            phones={},
            shouts=[],
            stats=dict(
                occurred=0,
                reported=0,
                byLevel={k: dict(occurred=0, medical=0, unattended=0) for k in LEVELS},
                byZone={
                    z: dict(occurred=0, reported=0, unattended=0) for z in COVERAGE
                },
                channels={},
                firstHelpMinutes=[],
                medicMinutes=[],
            ),
        ),
    )


def light(minute):
    if 360 <= minute < 1080:
        return 1
    if 330 <= minute < 360 or 1080 <= minute < 1170:
        return 0.6
    return 0.25


def zone(x, y):
    return "disperso" if max(abs(x), abs(y)) > 28 else "urbano"


def medics(w):
    contracts = w.get("village", {}).get("contracts", {})
    return {c["uid"] for k, c in contracts.items() if k in MEDICAL and c.get("uid")}


def phone(w, uid, age, cash_rank=0.5):
    """Tenencia de celular por edad y saldo del hogar. Se fija la primera vez."""
    phones = book(w)["phones"]
    if uid not in phones:
        if age < 12:
            p = 0
        elif age < 18:
            p = PHONE_TEEN
        else:
            p = min(1, PHONE_ADULT * (0.6 + 0.8 * cash_rank))
        phones[uid] = stream(w, "telefono", uid).random() < p
    return phones[uid]


def first_aid(age, uid, health_home, staff, trained=0.0):
    if uid in staff:
        return 1
    if age >= 18:
        base = 0.6 if health_home else 0.2
    elif age >= 8:
        base = 0.3 if health_home else 0.05
    else:
        return 0
    # Capacitación pública (sección 11.3): suma hasta el tope de 0,8.
    return round(max(base, min(0.8, base + trained)), 3)


def severity(w, uid, kind):
    """Sorteo reproducible por semilla, persona y paso (AX2)."""
    r = stream(w, "gravedad", uid, w["tick"])
    weights = list(CAUSE_SEVERITY.get(kind, P_SEVERITY))
    rain = w["weather"]["rain"] > 10
    for i in (1, 2):
        weights[i] *= (1.5 if kind == "Moto" else 1) * (1.2 if rain else 1)
    u = r.random() * sum(weights)
    level = LEVELS[0 if u < weights[0] else 1 if u < weights[0] + weights[1] else 2]
    return level, level == "grave" and r.random() < P_UNCONSCIOUS


def accident(w, a, v, s, chance, draw, record):
    level, unconscious = severity(w, a["uid"], v["kind"])
    energy, stress = EFFECTS[level]
    v["condition"] = max(0, v["condition"] - 12)
    a["stress"] = min(100, a["stress"] + stress)
    a["energy"] = max(0, a["energy"] - energy)
    a.pop("riding", None)
    b = book(w)
    z = zone(a["x"], a["y"])
    s["alerts"].append(
        dict(
            id=f"A{w['tick']}-{a['uid']}",
            uid=a["uid"],
            x=a["x"],
            y=a["y"],
            since=w["tick"],
            medic=None,
            care=0,
            severity=level,
            unconscious=unconscious,
            zone=z,
            known=[a["uid"]],
            helpers={},
            passed=[],
            identified=[],
            notified=[],
            firstAid=0,
            firstHelp=None,
            reported=False,
            medicSince=None,
        )
    )
    st = b["stats"]
    st["occurred"] += 1
    st["byLevel"][level]["occurred"] += 1
    st["byZone"][z]["occurred"] += 1
    record(
        w,
        "Accidente",
        a["uid"],
        risk=round(chance, 7),
        draw=round(draw, 7),
        x=a["x"],
        y=a["y"],
        severity=level,
    )
    event(
        w,
        "auxilio",
        f"Accidente {level} de {a['uid']} " + (f"por {v['kind']}" if v.get("hazard") else f"en {v['kind']}")
        + (" · inconsciente" if unconscious else ""),
        a.get("id", 0),
        a.get("home", 0),
    )


def bystanders(w, by):
    """Personas presentes en el mapa con su posición, techo y vigilia."""
    rows = []
    for a in by.values():
        if a.get("absent") or a.get("travel", {}).get("ride"):
            continue
        rows.append(
            dict(
                uid=a["uid"],
                x=a["x"],
                y=a["y"],
                indoors=bool(a.get("indoors")),
                awake=a.get("action") not in SLEEP,
                age=a.get("age", 30),
                home=a.get("home"),
                farmer=True,
                obj=a,
            )
        )
    for h in w.get("homes", []):
        for r in h["relatives"]:
            mx = r.get("mapX")
            rows.append(
                dict(
                    uid=r["uid"],
                    x=mx if mx is not None else h["x"],
                    y=r.get("mapY") if mx is not None else h["y"],
                    indoors=mx is None or r.get("action") == "En la escuela",
                    awake=r.get("action") not in SLEEP,
                    age=r.get("age", 10),
                    home=h["id"],
                    farmer=False,
                    obj=r,
                )
            )
    return rows


def judged(w, alert, uid, d):
    """Gravedad aparente. De cerca se ve la real (P4)."""
    real = alert["severity"]
    if d <= R_CONTACT or uid in alert.get("scene", []):
        return real
    r = stream(w, "juicio", alert["id"], uid)
    if r.random() >= MISJUDGE:
        return real
    i = LEVELS.index(real) + (1 if r.random() < 0.5 else -1)
    return LEVELS[max(0, min(2, i))]


def close(w, by, s, r, kind):
    b = book(w)
    st = b["stats"]
    uid, level = r["uid"], r["severity"]
    a = by.get(uid)
    people = w["lab"]["people"]
    elapsed = w["tick"] - r["since"]
    if a is not None:
        p = people.get(str(a["id"]))
        if kind in ("Atención completada", "Auxilio vecinal"):
            a["energy"] = min(100, a["energy"] + 5)
        if kind == "Atención completada" and p is not None and level in ATTENDED_ILL:
            # CR-2 (D): un caso atendido también deja secuelas, menores que sin atención.
            p["ill"] = max(p["ill"], w["day"] + ATTENDED_ILL[level])
        if kind == "Sin atención" and p is not None:
            if level == "moderado":
                p["ill"] = max(p["ill"], w["day"] + 3)
            elif level == "grave":
                p["ill"] = max(p["ill"], w["day"] + 21)
                p["injury"] = dict(until=w["day"] + 60, capacity=0.5)
        if level == "grave" and p is not None and kind in ("Atención completada", "Sin atención"):
            from . import salud
            salud.injured(w, a, kind == "Atención completada")
    if kind == "Atención completada":
        st["byLevel"][level]["medical"] += 1
    if kind == "Sin atención":
        st["byLevel"][level]["unattended"] += 1
        st["byZone"][r["zone"]]["unattended"] += 1
    if r["firstHelp"] is not None:
        st["firstHelpMinutes"] = [*st["firstHelpMinutes"][-499:], r["firstHelp"]]
    if r["medicSince"] is not None:
        st["medicMinutes"] = [*st["medicMinutes"][-499:], r["medicSince"]]
    consequences(w, r)
    from .gobierno import accident_closed

    accident_closed(w, r, kind)
    from .transito import record

    record(
        w,
        kind,
        uid,
        peer=r["medic"],
        duration=elapsed,
        severity=level,
        helpers=sorted(r["helpers"]),
    )
    event(
        w,
        "auxilio",
        f"{kind} · {level} · {uid} · {elapsed} min · auxiliadores {len(r['helpers'])}"
        + (" · reportado" if r["reported"] else " · sin reporte"),
        a.get("id", 0) if a else 0,
        a.get("home", 0) if a else 0,
    )
    s["alerts"].remove(r)


def consequences(w, r):
    """C1-C3: gratitud, memoria del auxiliador y reproche al testigo identificado."""
    sb = w["lab"].get("socialBook", {}).get("people", {})
    victim = sb.get(r["uid"])
    if victim is None:
        return
    for h in r["helpers"]:
        hp = sb.get(h)
        if hp is None or h == r["uid"]:
            continue
        bonds.touch(victim, h, w["day"])
        bonds.touch(hp, r["uid"], w["day"])
        remember(w, victim, "Recibió auxilio", h, 1)
        remember(w, hp, "Auxilió", r["uid"], 1)
    town = w["lab"].get("socialBook", {}).get("pueblo", {}).get("people", {})
    for h in r["helpers"]:
        if h in town and h != r["uid"]:
            # C2: quien auxilia gana reputación (D).
            town[h]["reputation"] = round(min(1, town[h].get("reputation", 0.5) + REPUTATION), 4)
    places = book(w).setdefault("places", {})
    for u in r["known"]:
        # C5: quien sufrió o vio el accidente recuerda el lugar (D).
        places[u] = [*places.get(u, [])[-4:], [round(r["x"], 2), round(r["y"], 2), w["day"]]]
    for u in r["identified"]:
        if u in r["passed"] and u not in r["helpers"] and u in victim["links"]:
            link = victim["links"][u]
            link["strength"] = round(max(0, link["strength"] - 0.05), 3)


def near(aid, d):
    return d <= R_CONTACT + 0.01 or bool(aid.get("arrived")) and d <= ACCESS


def modal(w):
    return w["lab"]["flags"].get("redVial", False)


def outcome(w, r):
    level = r["severity"]
    elapsed = w["tick"] - r["since"]
    if level == "grave" and modal(w):
        # AX11 y CR-1: el caso grave termina en el puesto de salud, tras el traslado.
        if r.get("transfer") and hypot(r["x"] - POST[0], r["y"] - POST[1]) <= POST_RADIUS:
            return "Atención completada"
        if r["care"] >= MEDIC_MINUTES[level] and not r.get("transfer"):
            r["transfer"] = True
        return "Sin atención" if elapsed >= DEADLINE[level] else None
    if r["care"] >= MEDIC_MINUTES[level]:
        return "Atención completada"
    if level == "leve":
        if r["firstAid"] >= FIRST_AID_MINUTES:
            return "Auxilio vecinal"
        if elapsed >= DEADLINE[level]:
            return "Recuperación propia"
        return None
    if elapsed >= DEADLINE[level]:
        return "Sin atención"
    return None


def prepare(w, by, s):
    """Antes del paso BESA: cierra casos y arma la percepción de cada persona."""
    b = book(w)
    people = w["lab"]["people"]
    places = b.get("places", {})
    for a in by.values():
        a.pop("aid", None)
        memory = [
            v for x0, y0, d in places.get(a["uid"], []) if w["day"] - d <= MEMORY_DAYS
            for v in (x0, y0, AVOID_RADIUS)
        ]
        if memory:
            a["avoid"] = memory
        else:
            a.pop("avoid", None)
        p = people.get(str(a.get("id")))
        if p and p.get("injury", {}).get("until", 0) >= w["day"]:
            a["energy"] = min(a["energy"], 100 * p["injury"]["capacity"])
    for h in w.get("homes", []):
        for r in h["relatives"]:
            r.pop("aid", None)
            r.pop("aidChoice", None)
    for r in s["alerts"][:]:
        if r["uid"] not in by:
            close(w, by, s, r, "Sin seguimiento")
            continue
        kind = outcome(w, r)
        if kind:
            close(w, by, s, r, kind)
    if not s["alerts"]:
        b["shouts"] = []
        return
    staff = medics(w)
    health_homes = {by[u].get("home") for u in staff if u in by}
    cash = sorted(a.get("cash", 0) for a in by.values())
    sb = w["lab"].get("socialBook", {}).get("people", {})
    reach = light(w["minute"])
    rows = bystanders(w, by)
    homes = {}
    for x in rows:
        if x["farmer"] and x["age"] >= 18:
            homes.setdefault(x["home"], []).append(x["uid"])
    chosen = {}
    for r in s["alerts"]:
        sources = [(sx, sy) for sx, sy, ev in b["shouts"] if ev == r["id"]]
        seen_by = []
        for x in rows:
            if x["uid"] == r["uid"]:
                continue
            d = hypot(x["x"] - r["x"], x["y"] - r["y"])
            seen = x["awake"] and not x["indoors"] and d <= R_NOTICE * reach
            heard = x["awake"] and any(
                hypot(x["x"] - sx, x["y"] - sy)
                <= R_SHOUT * (INDOOR_SHOUT if x["indoors"] else 1)
                for sx, sy in sources
            )
            committed = x["uid"] in r["helpers"] or x["uid"] == r["medic"]
            if seen:
                seen_by.append(x["uid"])
            if seen or heard:
                if x["uid"] not in r["known"]:
                    r["known"].append(x["uid"])
            if seen or heard or committed:
                rank = (0 if committed else 1, d)
                if x["uid"] not in chosen or rank < chosen[x["uid"]][0]:
                    chosen[x["uid"]] = (rank, r, x, d, seen, heard)
        r["witnesses"] = len(seen_by)
        chosen[r["uid"]] = ((-1, 0), r, None, 0, True, False)
    for uid, (_, r, x, d, seen, heard) in chosen.items():
        victim = x is None
        if victim:
            a = by[uid]
            x = dict(uid=uid, x=a["x"], y=a["y"], age=a.get("age", 30),
                     home=a.get("home"), farmer=True, obj=a)
        role = (
            "victim" if victim
            else "medic" if uid == r["medic"]
            else "helper" if uid in r["helpers"]
            else "witness"
        )
        identified = not victim and d <= R_IDENTIFY * reach or uid in r["helpers"]
        if identified and uid not in r["identified"] and not victim:
            r["identified"].append(uid)
        tie = bonds.bond(sb[uid], r["uid"]) if identified and uid in sb else 0
        here = sum(1 for h in r.get("scene", []) if h != uid)
        rank = cash.index(x["obj"].get("cash", 0)) / max(1, len(cash) - 1) if x["farmer"] else 0.5
        has_phone = phone(w, uid, x["age"], rank)
        signal = has_phone and stream(w, "cobertura", uid, w["tick"]).random() < COVERAGE[zone(x["x"], x["y"])]
        contacts = []
        if x["farmer"] and x["age"] >= 18:
            links = sb.get(uid, {}).get("links", {})
            for m in sorted(staff):
                if m != uid and links.get(m, {}).get("strength", 0) > 0:
                    contacts.append(dict(uid=m, tie=links[m]["strength"], medic=True))
            if links and any(m in links for m in staff) or people.get(str(x["obj"].get("id")), {}).get("ill", 0) > 0:
                contacts.append(dict(uid="PUESTO", tie=0, medic=True))
            if victim:
                for kin in homes.get(x["home"], []):
                    if kin != uid:
                        contacts.append(dict(uid=kin, tie=links.get(kin, {}).get("strength", 0.5), medic=False))
        post_empty = waiting(w, r, uid, "puerta", POST_AGAIN)
        contacts = [
            c for c in contacts
            if not waiting(w, r, uid, c["uid"], CALL_AGAIN) and not (c["uid"] == "PUESTO" and post_empty)
        ]
        x["obj"]["aid"] = dict(
            event=r["id"],
            role=role,
            severity=r["severity"] if victim and not r["unconscious"] else judged(w, r, uid, d),
            x=r["x"],
            y=r["y"],
            distance=round(d, 4),
            seen=bool(seen),
            heard=bool(heard),
            identified=bool(identified),
            tie=round(tie, 3),
            witnesses=max(0, r.get("witnesses", 0) - (0 if victim else 1)),
            helpersHere=here,
            medicComing=r["medic"] is not None,
            called=bool(r["notified"]),
            firstAid=first_aid(x["age"], uid, x["home"] in health_homes, staff, b.get("trained", {}).get(uid, 0)),
            phone=has_phone,
            signal=bool(signal),
            contacts=contacts,
            postX=POST[0],
            postY=POST[1],
            postEmpty=post_empty,
            unconscious=victim and r["unconscious"],
            errand=r["helpers"].get(uid) == "avisar en persona",
            transfer=bool(r.get("transfer")),
            carriers=len(r.get("scene", [])),
            age=x["age"],
            selfX=x["x"],
            selfY=x["y"],
        )
    b["shouts"] = []


def waiting(w, r, uid, key, minutes):
    """La persona recuerda sus propios intentos fallidos en este caso. Nadie más los conoce."""
    tick = r.get("tried", {}).get(uid, {}).get(key)
    return tick is not None and w["tick"] - tick < minutes


def bridge(w, data, by):
    """Datos del entorno para el protocolo de llamadas (sin decidir nada)."""
    staff = medics(w)
    data["medics"] = sorted(staff)
    data["postStaff"] = sorted(
        u for u in staff
        if u in by and not by[u].get("absent")
        and by[u].get("action") not in SLEEP
        and hypot(by[u]["x"] - POST[0], by[u]["y"] - POST[1]) <= POST_RADIUS
    )


def settle(w, by, s):
    """Después del paso BESA: aplica lo que cada persona eligió."""
    b = book(w)
    st = b["stats"]
    alerts = {r["id"]: r for r in s["alerts"]}
    staff = medics(w)
    actors = [(a, a.get("aid")) for a in by.values()]
    actors += [
        (r, dict(r["aid"], choice=r.get("aidChoice")))
        for h in w.get("homes", []) for r in h["relatives"]
        if r.get("aid")
    ]
    for a, aid in actors:
        if not aid or aid.get("event") not in alerts:
            continue
        r = alerts[aid["event"]]
        uid = a["uid"]
        choice = aid.get("choice")
        if "x" in a:
            x, y = a["x"], a["y"]
        elif a.get("mapX") is not None:
            x, y = a["mapX"], a["mapY"]
        else:
            x, y = aid["selfX"], aid["selfY"]
        d = hypot(x - r["x"], y - r["y"])
        if choice == "seguir":
            if uid not in r["passed"]:
                r["passed"].append(uid)
            continue
        if choice == "gritar":
            b["shouts"].append((x, y, r["id"]))
        if aid["role"] != "victim" and aid["role"] != "medic" and choice in (
            "acudir", "primeros auxilios", "acompañar", "avisar en persona", "llamar", "gritar"
        ):
            r["helpers"][uid] = choice
        scene = r.setdefault("scene", [])
        if near(aid, d) and aid["role"] != "victim":
            if uid not in scene:
                scene.append(uid)
        elif uid in scene:
            scene.remove(uid)
        if choice in ("primeros auxilios", "acompañar") and near(aid, d):
            if r["firstHelp"] is None:
                r["firstHelp"] = w["tick"] - r["since"]
            if choice == "primeros auxilios":
                if uid in staff:
                    r["care"] += 1
                elif r["severity"] == "leve" or (
                    r["severity"] == "moderado" and aid["firstAid"] >= STABILIZE_SKILL
                ):
                    r["firstAid"] += 1
        if aid["role"] == "medic" and a.get("action") == "Atendiendo accidente" and near(aid, d):
            r["care"] += 1
            if r["firstHelp"] is None:
                r["firstHelp"] = w["tick"] - r["since"]
            if r["medicSince"] is None:
                r["medicSince"] = w["tick"] - r["since"]
        call = aid.get("call")
        if call:
            answer = aid.get("answer") or "sin respuesta"
            callee = aid.get("callee") or call
            channel = aid.get("channel") or "teléfono"
            st["channels"][channel] = st["channels"].get(channel, 0) + 1
            from .transito import record

            record(w, "Llamada", uid, peer=callee, channel=channel, answer=answer)
            event(
                w,
                "auxilio",
                f"{uid} avisa a {callee} por {channel} · {answer}",
                a.get("id", 0),
                a.get("home", 0),
            )
            if answer == "en camino":
                if callee not in r["notified"]:
                    r["notified"].append(callee)
                if callee in staff:
                    if r["medic"] is None:
                        r["medic"] = callee
                    if not r["reported"]:
                        r["reported"] = True
                        st["reported"] += 1
                        st["byZone"][r["zone"]]["reported"] += 1
                elif callee in by:
                    if callee not in r["known"]:
                        r["known"].append(callee)
                    r["helpers"].setdefault(callee, "acudir")
            else:
                key = "puerta" if channel == "en persona" else call
                r.setdefault("tried", {}).setdefault(uid, {})[key] = w["tick"]
    for r in s["alerts"]:
        medic = by.get(r["medic"]) if r.get("transfer") else None
        victim = by.get(r["uid"])
        if medic and victim:
            # El herido avanza cargado en su propia guarda; el caso sigue su posición.
            r.update(x=victim["x"], y=victim["y"])
